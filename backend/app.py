"""
QR Studio — Flask Backend
Generates crisp PNG QR codes using the Python `qrcode` and `Pillow` libraries.
Organized with cross-platform paths so it runs cleanly on Windows, macOS, and Linux.
"""

from __future__ import annotations

import base64
import io
import os
import re
from pathlib import Path
from typing import Any

from flask import Flask, jsonify, render_template, request, send_file
from PIL import Image
import qrcode
from qrcode.constants import (
    ERROR_CORRECT_H,
    ERROR_CORRECT_L,
    ERROR_CORRECT_M,
    ERROR_CORRECT_Q,
)
from qrcode.exceptions import DataOverflowError

BASE_DIR = Path(__file__).resolve().parent.parent
TEMPLATE_DIR = BASE_DIR / "templates"
STATIC_DIR = BASE_DIR / "static"

app = Flask(
    __name__,
    template_folder=str(TEMPLATE_DIR),
    static_folder=str(STATIC_DIR),
    static_url_path="/static",
)

# Limit request body size to 64 KB
app.config["MAX_CONTENT_LENGTH"] = 64 * 1024

MAX_TEXT_LENGTH = 2953

SIZE_PRESETS: dict[str, int] = {
    "small": 256,
    "medium": 384,
    "large": 512,
}

ERROR_LEVELS: dict[str, int] = {
    "L": ERROR_CORRECT_L,
    "M": ERROR_CORRECT_M,
    "Q": ERROR_CORRECT_Q,
    "H": ERROR_CORRECT_H,
}

HEX_COLOR_RE = re.compile(r"^#[0-9A-Fa-f]{6}$")

try:
    RESAMPLE_NEAREST = Image.Resampling.NEAREST
except AttributeError:  # Pillow < 9.1 compatibility
    RESAMPLE_NEAREST = Image.NEAREST  # type: ignore[attr-defined]


class ValidationError(ValueError):
    """Raised when user input fails validation."""


def parse_and_validate_payload(payload: Any) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise ValidationError("Request body must be a JSON object.")

    raw_text = payload.get("text")
    if not isinstance(raw_text, str):
        raise ValidationError("Please enter text or a URL to generate a QR code.")

    text = raw_text.strip()
    if not text:
        raise ValidationError("Input cannot be empty. Please enter text or a URL.")

    if len(text) > MAX_TEXT_LENGTH:
        raise ValidationError(
            f"Input exceeds the maximum length of {MAX_TEXT_LENGTH} characters."
        )

    size_key = payload.get("size", "medium")
    if not isinstance(size_key, str) or size_key not in SIZE_PRESETS:
        raise ValidationError("Invalid size option. Choose small, medium, or large.")
    target_px = SIZE_PRESETS[size_key]

    ec_key = payload.get("error_correction", "M")
    if not isinstance(ec_key, str) or ec_key.upper() not in ERROR_LEVELS:
        raise ValidationError("Invalid error correction level. Choose L, M, Q, or H.")
    ec_level = ec_key.upper()

    fill_color = payload.get("fill_color", "#0F172A")
    back_color = payload.get("back_color", "#FFFFFF")
    if not isinstance(fill_color, str) or not HEX_COLOR_RE.match(fill_color):
        raise ValidationError("Foreground color must be a valid 6-digit hex code.")
    if not isinstance(back_color, str) or not HEX_COLOR_RE.match(back_color):
        raise ValidationError("Background color must be a valid 6-digit hex code.")

    if fill_color.lower() == back_color.lower():
        raise ValidationError(
            "Foreground and background colors must be different so the QR code can be scanned."
        )

    return {
        "text": text,
        "size_key": size_key,
        "target_px": target_px,
        "ec_level": ec_level,
        "fill_color": fill_color,
        "back_color": back_color,
    }


def render_qr_png(params: dict[str, Any]) -> bytes:
    qr = qrcode.QRCode(
        version=None,
        error_correction=ERROR_LEVELS[params["ec_level"]],
        box_size=10,
        border=3,
    )
    qr.add_data(params["text"])
    qr.make(fit=True)

    pil_img = qr.make_image(
        fill_color=params["fill_color"],
        back_color=params["back_color"],
    ).convert("RGB")

    target_px = params["target_px"]
    resized = pil_img.resize((target_px, target_px), resample=RESAMPLE_NEAREST)

    buffer = io.BytesIO()
    resized.save(buffer, format="PNG", optimize=True)
    buffer.seek(0)
    return buffer.getvalue()


@app.get("/")
def index():
    return render_template("index.html")


@app.get("/api/health")
def health():
    return jsonify({"status": "ok"})


@app.post("/api/generate")
def generate_qr():
    try:
        payload = request.get_json(silent=True)
        params = parse_and_validate_payload(payload)
        png_bytes = render_qr_png(params)
        encoded = base64.b64encode(png_bytes).decode("ascii")

        return jsonify(
            {
                "success": True,
                "image": f"data:image/png;base64,{encoded}",
                "filename": "qrcode.png",
                "meta": {
                    "width": params["target_px"],
                    "height": params["target_px"],
                    "error_correction": params["ec_level"],
                    "length": len(params["text"]),
                },
            }
        )
    except ValidationError as exc:
        return jsonify({"success": False, "error": str(exc)}), 400
    except DataOverflowError:
        return (
            jsonify(
                {
                    "success": False,
                    "error": "Content is too dense for the selected error correction level. Try shorter text or a lower level.",
                }
            ),
            400,
        )
    except Exception:
        return (
            jsonify(
                {
                    "success": False,
                    "error": "Unable to generate QR code. Please check your input and try again.",
                }
            ),
            500,
        )


@app.post("/api/download")
def download_qr():
    try:
        payload = request.get_json(silent=True)
        params = parse_and_validate_payload(payload)
        png_bytes = render_qr_png(params)

        return send_file(
            io.BytesIO(png_bytes),
            mimetype="image/png",
            as_attachment=True,
            download_name="qrcode.png",
        )
    except ValidationError as exc:
        return jsonify({"success": False, "error": str(exc)}), 400
    except DataOverflowError:
        return (
            jsonify(
                {
                    "success": False,
                    "error": "Content is too dense for the selected error correction level.",
                }
            ),
            400,
        )
    except Exception:
        return (
            jsonify(
                {
                    "success": False,
                    "error": "Unable to export PNG right now. Please try again.",
                }
            ),
            500,
        )


@app.errorhandler(413)
def payload_too_large(_err):
    return jsonify({"success": False, "error": "Request payload is too large."}), 413


if __name__ == "__main__":
    host = os.environ.get("HOST", "127.0.0.1")
    port = int(os.environ.get("PORT", "5000"))
    debug = os.environ.get("FLASK_DEBUG", "false").lower() == "true"
    app.run(host=host, port=port, debug=debug)
