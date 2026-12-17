@echo off
setlocal
cd /d "%~dp0"
if not exist ".inquiry-workbook-path" (
  echo Missing private workbook path. Create .inquiry-workbook-path with the full path to your Excel file.
  goto :failed
)
set /p "INQUIRY_WORKBOOK=" < ".inquiry-workbook-path"
if not defined INQUIRY_WORKBOOK goto :failed
if not exist ".venv\Scripts\python.exe" (
  python -m venv .venv
  if errorlevel 1 goto :failed
  ".venv\Scripts\python.exe" -m pip install -r requirements.txt
  if errorlevel 1 goto :failed
)
".venv\Scripts\python.exe" server.py --open
if errorlevel 1 goto :failed
exit /b
:failed
echo Could not start the portfolio. Check Python and the workbook path.
pause
exit /b 1
