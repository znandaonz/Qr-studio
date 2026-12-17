# QR Studio — QR Code Generator

A responsive QR Code Generator web application built with a **Python / Flask** backend (`qrcode` + `Pillow`) and an **HTML / CSS / JavaScript** frontend.

## Project Structure

```text
├── backend/
│   └── app.py              # Flask API & server (/api/generate, /api/download)
├── templates/
│   └── index.html          # Main HTML page served by Flask
├── static/
│   ├── css/
│   │   └── style.css       # Responsive stylesheet
│   └── js/
│       └── app.js          # Frontend validation, API calls, PNG download & reset
├── requirements.txt        # Python dependencies (Flask, qrcode, Pillow)
└── run_windows.bat         # One-click Windows setup & start script
```

## Quick Start on Windows

### Option 1: One-Click Script
Double-click `run_windows.bat` or run it from Command Prompt:
```cmd
run_windows.bat
```
Then open **http://127.0.0.1:5000** in your browser.

### Option 2: Manual Setup (Command Prompt / PowerShell)
1. Ensure **Python 3.10+** is installed (`python --version`).
2. Create and activate a virtual environment:
   ```cmd
   python -m venv .venv
   .venv\Scripts\activate
   ```
3. Install dependencies:
   ```cmd
   pip install -r requirements.txt
   ```
4. Start the Flask server:
   ```cmd
   python backend\app.py
   ```
5. Open **http://127.0.0.1:5000** in your browser.

## API Endpoints

- `GET /` — Serves the web interface (`templates/index.html`)
- `POST /api/generate` — Validates input and returns a base64 PNG QR code + metadata
- `POST /api/download` — Validates input and streams a downloadable `qrcode.png` file
- `GET /api/health` — Returns `{ "status": "ok" }`
# Refresh GitHub language statistics
