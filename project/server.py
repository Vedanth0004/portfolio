"""Private Excel inquiry storage and a small WSGI server for the portfolio."""
import argparse
import json
import os
from collections import deque
from datetime import datetime, timezone
from pathlib import Path
import re
import tempfile
import threading
import time
import webbrowser
from wsgiref.simple_server import make_server

from openpyxl import Workbook, load_workbook

ROOT = Path(__file__).resolve().parent
HEADERS = ('Submitted (UTC)', 'Name', 'Mobile', 'Email', 'Inquiry type', 'Message')
TYPES = {'Project inquiry', 'Collaboration', 'General question', 'Other'}
STATIC = {'/': ('index.html', 'text/html; charset=utf-8'),
          '/index.html': ('index.html', 'text/html; charset=utf-8'),
          '/styles.css': ('styles.css', 'text/css; charset=utf-8'),
          '/script.js': ('script.js', 'text/javascript; charset=utf-8'),
          '/site-config.js': ('site-config.js', 'text/javascript; charset=utf-8')}
write_lock = threading.Lock()
limit_lock = threading.Lock()
recent = {}


def save_inquiry(path, values=None):
    """Use a single server process and atomically replace the private workbook."""
    with write_lock:
        if path.exists() and path.stat().st_size:
            book = load_workbook(path)
            if 'Inquiries' in book.sheetnames:
                sheet = book['Inquiries']
                if tuple(cell.value for cell in sheet[1]) != HEADERS:
                    book.close()
                    raise ValueError('The Inquiries sheet has unexpected headings.')
            else:
                sheet = book.create_sheet('Inquiries')
                sheet.append(HEADERS)
        else:
            book = Workbook()
            sheet = book.active
            sheet.title = 'Inquiries'
            sheet.append(HEADERS)
            sheet.freeze_panes = 'A2'
            for column, width in zip('ABCDEF', (24, 26, 20, 34, 22, 65)):
                sheet.column_dimensions[column].width = width
        if values is not None:
            row = sheet.max_row + 1
            for column, value in enumerate(values, 1):
                cell = sheet.cell(row, column, value)
                # Treat all visitor input as text, including strings starting with '='.
                cell.data_type = 's'
        path.parent.mkdir(parents=True, exist_ok=True)
        temporary = None
        try:
            with tempfile.NamedTemporaryFile(dir=path.parent, suffix='.xlsx', delete=False) as handle:
                temporary = Path(handle.name)
            book.save(temporary)
            book.close()
            os.replace(temporary, path)
        finally:
            book.close()
            if temporary and temporary.exists():
                temporary.unlink()


def validate(data):
    if not isinstance(data, dict):
        raise ValueError('Invalid inquiry.')
    limits = {'name': 100, 'phone': 30, 'email': 254, 'type': 40, 'message': 3000}
    fields = {}
    for key, limit in limits.items():
        value = data.get(key)
        if not isinstance(value, str) or not value.strip() or len(value) > limit:
            raise ValueError('Please complete all fields within their limits.')
        value = value.strip()
        if any(ord(c) < 32 and c not in '\r\n\t' for c in value):
            raise ValueError('Invalid characters in inquiry.')
        fields[key] = value
    phone = fields['phone']
    if not re.fullmatch(r'\+?[\d\s().-]+', phone) or not 7 <= len(re.sub(r'\D', '', phone)) <= 15:
        raise ValueError('Enter a valid mobile number.')
    if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', fields['email']):
        raise ValueError('Enter a valid email address.')
    if fields['type'] not in TYPES:
        raise ValueError('Select a valid inquiry type.')
    return (datetime.now(timezone.utc).isoformat(timespec='seconds'), fields['name'], phone,
            fields['email'], fields['type'], fields['message'])


def allowed_origins():
    return {item.strip().rstrip('/') for item in os.environ.get('INQUIRY_ALLOWED_ORIGINS', '').split(',') if item.strip()}


def rate_allowed(address):
    now = time.monotonic()
    with limit_lock:
        if len(recent) >= 10000:
            for key in list(recent):
                if not recent[key] or now - recent[key][-1] > 60:
                    del recent[key]
            if len(recent) >= 10000 and address not in recent:
                return False
        hits = recent.setdefault(address, deque())
        while hits and now - hits[0] > 60:
            hits.popleft()
        if len(hits) >= 10:
            return False
        hits.append(now)
        return True


def application(environ, start_response):
    path = environ.get('PATH_INFO', '/')
    method = environ.get('REQUEST_METHOD', 'GET')
    origin = environ.get('HTTP_ORIGIN', '').rstrip('/')
    cors = [('Access-Control-Allow-Origin', origin), ('Vary', 'Origin')] if origin in allowed_origins() else []

    def respond(status, body, content_type='application/json; charset=utf-8', extra=()):
        headers = [('Content-Type', content_type), ('Content-Length', str(len(body))),
                   ('X-Content-Type-Options', 'nosniff'), ('Cache-Control', 'no-store'), *cors, *extra]
        start_response(status, headers)
        return [body]

    def result(status, message):
        return respond(status, json.dumps({'message': message}).encode('utf-8'))

    if path in STATIC and method in ('GET', 'HEAD'):
        filename, content_type = STATIC[path]
        body = (ROOT / filename).read_bytes()
        return respond('200 OK', b'' if method == 'HEAD' else body, content_type)
    if path != '/api/inquiries':
        return result('404 Not Found', 'Not found.')
    if not origin or origin not in allowed_origins():
        return result('403 Forbidden', 'This website is not allowed to submit inquiries.')
    if method == 'OPTIONS':
        return respond('204 No Content', b'', extra=[('Access-Control-Allow-Methods', 'POST, OPTIONS'),
                       ('Access-Control-Allow-Headers', 'Content-Type')])
    if method != 'POST':
        return result('405 Method Not Allowed', 'Use POST to submit an inquiry.')
    if not rate_allowed(environ.get('REMOTE_ADDR', 'unknown')):
        return result('429 Too Many Requests', 'Too many requests. Please try again later.')
    if environ.get('CONTENT_TYPE', '').split(';')[0].strip().lower() != 'application/json':
        return result('415 Unsupported Media Type', 'Send JSON data.')
    try:
        size = int(environ.get('CONTENT_LENGTH') or 0)
        if size <= 0 or size > 16000:
            return result('413 Payload Too Large', 'Inquiry is too large or empty.')
        data = json.loads(environ['wsgi.input'].read(size).decode('utf-8'))
        values = validate(data)
    except (ValueError, UnicodeError, json.JSONDecodeError) as error:
        return result('400 Bad Request', str(error) if isinstance(error, ValueError) and not isinstance(error, json.JSONDecodeError) else 'Invalid inquiry.')
    try:
        save_inquiry(Path(os.environ['INQUIRY_WORKBOOK']), values)
    except PermissionError:
        return result('409 Conflict', 'The Excel file is busy or read-only. Close it in Excel, then try again.')
    except Exception:
        return result('503 Service Unavailable', 'Could not save your inquiry. Please try again later.')
    return result('201 Created', 'Your inquiry has been saved. Thank you!')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--init', action='store_true', help='Initialize the workbook and exit')
    parser.add_argument('--host', default='127.0.0.1')
    parser.add_argument('--port', type=int, default=8000)
    parser.add_argument('--production', action='store_true', help='Use Waitress for a hosted backend')
    parser.add_argument('--open', action='store_true', help='Open the local site after the server starts')
    args = parser.parse_args()
    if not os.environ.get('INQUIRY_WORKBOOK'):
        parser.error('Set INQUIRY_WORKBOOK to the private .xlsx file path first.')
    if args.init:
        workbook = Path(os.environ['INQUIRY_WORKBOOK'])
        if workbook.exists() and workbook.stat().st_size:
            parser.error('Workbook already exists; it was left unchanged.')
        save_inquiry(workbook)
        print('Workbook initialized.')
    else:
        if not args.production:
            os.environ.setdefault('INQUIRY_ALLOWED_ORIGINS', f'http://127.0.0.1:{args.port},http://localhost:{args.port}')
        elif not allowed_origins():
            parser.error('Set INQUIRY_ALLOWED_ORIGINS to your website origin.')
        print(f'Portfolio server listening on {args.host}:{args.port}')
        if args.production:
            from waitress import serve
            serve(application, host=args.host, port=args.port, threads=4)
        else:
            with make_server(args.host, args.port, application) as server:
                if args.open:
                    webbrowser.open(f'http://{args.host}:{args.port}/')
                server.serve_forever()
