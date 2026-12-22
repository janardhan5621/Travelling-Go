"""TravelGo Flask application.
The existing API business logic is bridged into Flask while keeping the SQLite layer.
Run from the project root: python backend/app.py
"""
from __future__ import annotations
import io
import sys
from pathlib import Path
from flask import Flask, Response, jsonify, render_template, request, send_from_directory

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
import database
import server as legacy_api

database.init_db( )

app = Flask(__name__, template_folder=str(BASE_DIR / "templates"), static_folder=str(BASE_DIR / "static"), static_url_path="/static")
app.config["MAX_CONTENT_LENGTH"] = 1 * 1024 * 1024

class _FlaskHandlerBridge:
    """Minimal HTTP-handler adapter so existing API routes run under Flask."""
    def __init__(self):
        self.path = request.full_path.rstrip("?")
        self.headers = request.headers
        self.rfile = io.BytesIO(request.get_data(cache=True))
        self.wfile = io.BytesIO()
        self.status = 200
        self.response_headers = {}
        self.client_address = (request.remote_addr or "127.0.0.1", 0)
    def send_response(self, status, message=None): self.status = int(status)
    def send_header(self, key, value): self.response_headers[key] = value
    def end_headers(self): pass
    def address_string(self): return self.client_address[0]

@app.get("/")
def home():
    return render_template("index.html")

@app.get("/assets/<path:filename>")
def legacy_assets(filename):
    """Serve destination images referenced by the existing frontend at /assets/."""
    return send_from_directory(str(BASE_DIR / "static" / "assets"), filename)

@app.route("/api/<path:api_path>", methods=["GET", "POST", "OPTIONS"])
def api_bridge(api_path):
    bridge = _FlaskHandlerBridge()
    handler = object.__new__(legacy_api.TravalGoHandler)
    for name in ("path", "headers", "rfile", "wfile", "status", "response_headers", "client_address"):
        setattr(handler, name, getattr(bridge, name))
    handler.send_response = bridge.send_response
    handler.send_header = bridge.send_header
    handler.end_headers = bridge.end_headers
    handler.address_string = bridge.address_string
    if request.method == "GET": handler.do_GET()
    elif request.method == "POST": handler.do_POST()
    else: handler.do_OPTIONS()
    body = bridge.wfile.getvalue()
    response = Response(body, status=bridge.status)
    for key, value in bridge.response_headers.items(): response.headers[key] = value
    return response

@app.get("/api/aws/status")
def aws_status():
    """Reports configuration only; never returns credentials or secrets."""
    import os
    configured = bool(os.getenv("AWS_REGION") or os.getenv("AWS_DEFAULT_REGION"))
    try:
        import boto3  # noqa: F401
        sdk_installed = True
    except ImportError:
        sdk_installed = False
    return jsonify({"sdkInstalled": sdk_installed, "regionConfigured": configured,
                    "region": os.getenv("AWS_REGION") or os.getenv("AWS_DEFAULT_REGION"),
                    "credentials": "not_checked", "message": "AWS credentials are checked only when a configured AWS operation is performed."})

@app.get("/api/seats/<item_id>")
def seat_map(item_id):
    """Demo seat map for bus/train UI integration; availability is not real inventory."""
    if not (item_id.startswith("bs-") or item_id.startswith("tn-")):
        return jsonify({"error": "Seat selection is available for bus and train demo listings."}), 400
    seats = [{"id": f"{row}{col}", "row": row, "number": col,
              "status": "booked" if (ord(row) + col) % 7 == 0 else "available"}
             for row in "ABCDEF" for col in range(1, 5)]
    return jsonify({"itemId": item_id, "seats": seats, "inventoryType": "demo"})

@app.get("/healthz")
def healthz(): return jsonify({"status": "ok", "application": "TravelGo Flask"})

if __name__ == "__main__":
    database.init_db()
    app.run(host="0.0.0.0", port=int(__import__("os").getenv("PORT", "8000")), debug=False)
