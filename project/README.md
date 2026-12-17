# Vedanth G. portfolio

The portfolio includes a contact form that sends inquiries to a Python backend. The backend saves each submission as a row in a private Excel workbook. The form reports success only after the workbook is saved.

For online Google Sheets storage, follow [Google Sheets setup](GOOGLE-SHEETS-SETUP.md). Once configured, the website sends inquiries to the deployed Google web app without the local Python server.

## Run locally on Windows

For the prepared local checkout, double-click `start-inquiries.cmd`. It starts the server and opens the browser. Keep its window open. The private `.inquiry-workbook-path` file contains the workbook location and is excluded from Git. If it is missing, create it in this folder with the full workbook path on one line. The launcher installs dependencies on first use.

Alternatively, use PowerShell as follows.

Install Python 3, then open PowerShell in this folder. Run the following commands, replacing the workbook path with your private file's full path.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
$env:INQUIRY_WORKBOOK = 'C:\\path\\to\\private\\dats.xlsx'
.\.venv\Scripts\python.exe server.py
```

Open http://127.0.0.1:8000 in your browser. Submit a test inquiry and open the workbook to see the new row on the `Inquiries` sheet. Close Excel before submitting another inquiry so the server can replace the file. Keep PowerShell running while using the site. Press Ctrl+C to stop the server.

An absent or empty workbook is initialized on the first submission. To initialize an empty file without a submission, run ` .\.venv\Scripts\python.exe server.py --init ` with the same environment variable set. Existing nonempty files are left unchanged by `--init`.

## Publish the inquiry feature

GitHub Pages serves static files only. A publicly reachable HTTPS backend with persistent private storage is required. Opening `index.html` directly or uploading only the HTML files to GitHub Pages cannot save inquiries.

1. Host `server.py` and install `requirements.txt` on a Python host with persistent storage. Set `INQUIRY_WORKBOOK` to the private workbook path on that host. If you need the exact file on your PC updated, the host must have access to that file or a separately configured private sync mechanism. A remote host cannot access a Windows file path on your PC by itself.
2. Set `INQUIRY_ALLOWED_ORIGINS` to your website origin, such as `https://vedanth0004.github.io` (no `/portfolio/`). Run `python server.py --production --host 0.0.0.0 --port 8000` behind an HTTPS reverse proxy. Use one server process per workbook and configure persistent storage, backups, access controls and appropriate abuse protection before accepting public submissions.
3. In `site-config.js`, set `inquiryEndpoint` to the public HTTPS URL ending in `/api/inquiries`. Publish `index.html`, `styles.css`, `script.js` and `site-config.js` to GitHub Pages. The default relative endpoint is for local use.
4. Test a submission from the published website and check the private workbook on the backend host. Never upload the workbook to the public repository.

The backend accepts only the configured browser origins, validates fields and limits repeated requests. Origin checks are not authentication. For a public site, add host-level rate limiting and monitoring. Collect only information needed to respond and keep it private. This project does not include visitor analytics.

## Files

- `index.html`, `styles.css`, `script.js` — portfolio and inquiry form
- `site-config.js` — public API address
- `server.py`, `requirements.txt` — private Excel storage backend
- `.gitignore` — excludes local workbooks and environment files
