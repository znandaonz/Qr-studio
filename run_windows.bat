@echo off
setlocal
cd /d "%~dp0"

if not exist ".venv" (
    echo Creating Python virtual environment...
    python -m venv .venv
    if errorlevel 1 (
        echo Failed to create virtual environment. Ensure Python 3.10+ is installed and on PATH.
        pause
        exit /b 1
    )
)

call ".venv\Scripts\activate.bat"

echo Installing Python dependencies...
pip install -r requirements.txt
if errorlevel 1 (
    echo Failed to install dependencies.
    pause
    exit /b 1
)

echo.
echo Starting QR Studio Flask server at http://127.0.0.1:5000
echo Press Ctrl+C to stop.
echo.
python backend\app.py
