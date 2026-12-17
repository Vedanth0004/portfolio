import io
import json
import os
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import patch
from urllib.request import Request, urlopen
from wsgiref.simple_server import make_server

from openpyxl import load_workbook
import server


class InquiryTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.path = Path(self.directory.name) / 'inquiries.xlsx'
        self.env = patch.dict(os.environ, {'INQUIRY_WORKBOOK': str(self.path),
                                          'INQUIRY_ALLOWED_ORIGINS': 'https://example.com'})
        self.env.start()
        server.recent.clear()

    def tearDown(self):
        self.env.stop()
        self.directory.cleanup()

    def request(self, data, origin='https://example.com', method='POST', path='/api/inquiries'):
        body = json.dumps(data).encode()
        environ = {'REQUEST_METHOD': method, 'PATH_INFO': path, 'HTTP_ORIGIN': origin,
                   'CONTENT_TYPE': 'application/json', 'CONTENT_LENGTH': str(len(body)),
                   'wsgi.input': io.BytesIO(body), 'REMOTE_ADDR': 'test'}
        response = []
        output = b''.join(server.application(environ, lambda status, headers: response.append((status, headers))))
        return response[0], output

    def test_saves_rows_as_text(self):
        data = {'name': '=1+1', 'phone': '+911234567890', 'email': 'client@example.com',
                'type': 'Project inquiry', 'message': 'A project request'}
        self.assertTrue(self.request(data)[0][0].startswith('201'))
        self.assertTrue(self.request(data)[0][0].startswith('201'))
        book = load_workbook(self.path)
        try:
            sheet = book['Inquiries']
            self.assertEqual(sheet.max_row, 3)
            self.assertEqual(sheet['B2'].value, '=1+1')
            self.assertEqual(sheet['B2'].data_type, 's')
            self.assertEqual(sheet['C2'].value, '+911234567890')
        finally:
            book.close()

    def test_rejects_untrusted_and_invalid_requests(self):
        self.assertTrue(self.request({}, origin='https://other.example')[0][0].startswith('403'))
        self.assertTrue(self.request({})[0][0].startswith('400'))
        self.assertTrue(self.request({}, path='/inquiries.xlsx')[0][0].startswith('404'))
        self.assertFalse(self.path.exists())

    def test_preflight(self):
        response, _ = self.request({}, method='OPTIONS')
        self.assertTrue(response[0].startswith('204'))
        self.assertIn(('Access-Control-Allow-Origin', 'https://example.com'), response[1])

    def test_busy_workbook_reports_action(self):
        data = {'name': 'Test Client', 'phone': '+911234567890', 'email': 'test@example.com',
                'type': 'General question', 'message': 'Test message'}
        with patch.object(server, 'save_inquiry', side_effect=PermissionError):
            response, body = self.request(data)
        self.assertTrue(response[0].startswith('409'))
        self.assertIn(b'Close it in Excel', body)

    def test_http_submission(self):
        data = {'name': 'Test Client', 'phone': '+911234567890', 'email': 'test@example.com',
                'type': 'General question', 'message': 'Test message'}
        with make_server('127.0.0.1', 0, server.application) as http:
            thread = threading.Thread(target=http.serve_forever, daemon=True)
            thread.start()
            try:
                base = f'http://127.0.0.1:{http.server_port}'
                with urlopen(base + '/') as page:
                    self.assertIn(b'inquiry-form', page.read())
                request = Request(base + '/api/inquiries', data=json.dumps(data).encode(),
                                  headers={'Content-Type': 'application/json', 'Origin': 'https://example.com'})
                with urlopen(request) as response:
                    self.assertEqual(response.status, 201)
                book = load_workbook(self.path)
                try:
                    self.assertEqual(book['Inquiries']['B2'].value, 'Test Client')
                finally:
                    book.close()
            finally:
                http.shutdown()
                thread.join()


if __name__ == '__main__':
    unittest.main()
