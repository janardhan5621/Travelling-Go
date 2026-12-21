"""
Traval Go — Cloud-Based Travel Booking Platform (REST API Backend)

Zero-dependency Python 3 HTTP + SQLite server that:
  1. Exposes RESTful JSON APIs under /api/*
  2. Serves the Traval Go frontend static files from the parent directory
  3. Persists users, sessions, wishlist, bookings, and newsletter signups in SQLite

Run the Flask application instead:
    python backend/app.py
Then open:
    http://localhost:8000
"""

from __future__ import annotations

import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import sqlite3
import string
import time
from datetime import datetime
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, unquote, urlparse

from database import (
    CURRENCIES,
    DB_PATH,
    get_connection,
    init_db,
    row_to_booking,
    row_to_destination,
    utc_now_iso,
    with_db_lock,
)

FRONTEND_DIR = Path(__file__).resolve().parent.parent
HOST = os.environ.get("TRAVALGO_HOST", "127.0.0.1")
PORT = int(os.environ.get("TRAVALGO_PORT", "8000"))
CLOUD_REGION = os.environ.get("TRAVALGO_REGION", "ap-south-1")
ALLOWED_ORIGIN = os.environ.get("TRAVALGO_CORS_ORIGIN", "*")
START_TIME = time.time()

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
SAFE_OWNER_RE = re.compile(r"^[a-zA-Z0-9_-]{3,64}$")
ALLOWED_METHODS = {"card", "upi", "wallet"}

# Server-side price lookup for dynamically generated flights/hotels/transfers
LIVE_FLIGHTS = [
    {"id": "fl-tg", "code": "TG", "name": "TravalGo Air", "dep": "06:20", "arr": "11:45", "dur": "5h 25m", "stops": "Non-stop", "base": 245},
    {"id": "fl-sq", "code": "SQ", "name": "SkyLine Cloud", "dep": "09:50", "arr": "16:10", "dur": "6h 20m", "stops": "Non-stop", "base": 289},
    {"id": "fl-em", "code": "EM", "name": "AeroHorizon", "dep": "14:15", "arr": "22:05", "dur": "7h 50m", "stops": "1 Stop", "base": 205},
    {"id": "fl-vs", "code": "VS", "name": "Velocity Jet", "dep": "21:30", "arr": "04:15", "dur": "6h 45m", "stops": "Non-stop", "base": 268},
]

LIVE_HOTELS = [
    {"id": "ht-az", "badge": "5★", "name": "Azure Horizon Resort", "area": "Waterfront District", "rating": "4.9", "base": 165, "note": "Free Breakfast · Pool"},
    {"id": "ht-cs", "badge": "4★", "name": "CloudStay Boutique Hotel", "area": "City Center", "rating": "4.7", "base": 112, "note": "Free Cancel · Wi-Fi"},
    {"id": "ht-gs", "badge": "5★", "name": "Grand Solstice Suites", "area": "Panoramic Cliffside", "rating": "4.9", "base": 215, "note": "Spa Access · Lounge"},
]

LIVE_TRANSFERS = [
    {"id": "tr-ev", "badge": "EV", "name": "CloudEV Sedan", "seats": "Up to 3 guests", "eta": "Instant pickup", "base": 32},
    {"id": "tr-xl", "badge": "XL", "name": "Executive SUV", "seats": "Up to 6 guests", "eta": "Free 60m wait", "base": 54},
    {"id": "tr-rl", "badge": "TR", "name": "Express Rail Transfer", "seats": "Guaranteed seats", "eta": "25 min city link", "base": 21},
]

# Demonstration inventory only. Connect an authorised transport provider API for real schedules and availability.
LIVE_BUSES = [
    {"id": "bs-01", "badge": "AC", "name": "TravelGo Express AC Sleeper", "dep": "21:30", "arr": "06:15", "dur": "8h 45m", "base": 18},
    {"id": "bs-02", "badge": "VOLVO", "name": "Coastal Comfort Volvo", "dep": "22:15", "arr": "07:00", "dur": "8h 45m", "base": 22},
]
LIVE_TRAINS = [
    {"id": "tn-01", "badge": "EXP", "name": "Intercity Express (Demo)", "dep": "06:10", "arr": "12:40", "dur": "6h 30m", "base": 12},
    {"id": "tn-02", "badge": "SF", "name": "Superfast Passenger (Demo)", "dep": "14:20", "arr": "20:05", "dur": "5h 45m", "base": 16},
]

CABIN_MULT = {"Economy": 1.0, "Premium": 1.45, "Business": 2.15}


def hash_password(password: str, salt: str | None = None) -> tuple[str, str]:
    if salt is None:
        salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120_000)
    return dk.hex(), salt


def verify_password(password: str, expected_hash: str, salt: str) -> bool:
    computed, _ = hash_password(password, salt)
    return hmac.compare_digest(computed, expected_hash)


def generate_pnr() -> str:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return "TG" + "".join(secrets.choice(alphabet) for _ in range(6))


def compute_live_unit_price(item_id: str, cabin: str = "Economy") -> tuple[str, int] | None:
    mult = CABIN_MULT.get(cabin, 1.0)
    for f in LIVE_FLIGHTS:
        if f["id"] == item_id:
            return ("Flight", round(f["base"] * mult))
    for h in LIVE_HOTELS:
        if h["id"] == item_id:
            return ("Hotel", round(h["base"] * mult))
    for r in LIVE_TRANSFERS:
        if r["id"] == item_id:
            return ("Transfer", round(r["base"] * (1.35 if mult > 1.5 else 1.0)))
    for r in LIVE_BUSES:
        if r["id"] == item_id:
            return ("Bus", round(r["base"] * mult))
    for r in LIVE_TRAINS:
        if r["id"] == item_id:
            return ("Train", round(r["base"] * mult))
    return None


def generate_live_results(mode: str, origin: str, dest: str, cabin: str) -> list[dict[str, Any]]:
    origin = (origin or "Bengaluru (BLR)").strip()
    dest = (dest or "Santorini, Greece").strip()
    cabin = cabin if cabin in CABIN_MULT else "Economy"
    mult = CABIN_MULT[cabin]

    if mode == "flights":
        return [
            {
                "id": f["id"],
                "type": "Flight",
                "badge": f["code"],
                "title": f"{f['name']} · {cabin}",
                "subtitle": f"{origin} → {dest}",
                "leftTime": f["dep"],
                "leftCode": origin[:3].upper(),
                "rightTime": f["arr"],
                "rightCode": dest[:3].upper(),
                "midTop": f["dur"],
                "midBottom": f["stops"],
                "priceUSD": round(f["base"] * mult),
                "cabin": cabin,
                "perLabel": "per traveler",
                "location": f"{origin} to {dest}",
            }
            for f in LIVE_FLIGHTS
        ]

    if mode == "hotels":
        return [
            {
                "id": h["id"],
                "type": "Hotel",
                "badge": h["badge"],
                "title": h["name"],
                "subtitle": f"{dest} · {h['area']}",
                "leftTime": "14:00",
                "leftCode": "Check-in",
                "rightTime": "11:00",
                "rightCode": "Check-out",
                "midTop": f"★ {h['rating']}",
                "midBottom": h["note"],
                "priceUSD": round(h["base"] * mult),
                "cabin": cabin,
                "perLabel": "per night",
                "location": dest,
            }
            for h in LIVE_HOTELS
        ]

    if mode in {"buses", "trains"}:
        inventory = LIVE_BUSES if mode == "buses" else LIVE_TRAINS
        label = "Bus" if mode == "buses" else "Train"
        return [
            {"id": item["id"], "type": label, "badge": item["badge"],
             "title": item["name"], "subtitle": f"{origin} → {dest}",
             "leftTime": item["dep"], "leftCode": origin[:3].upper(),
             "rightTime": item["arr"], "rightCode": dest[:3].upper(),
             "midTop": item["dur"], "midBottom": "Seat selection available",
             "priceUSD": round(item["base"] * mult), "cabin": cabin,
             "perLabel": "per traveler", "location": f"{origin} to {dest}"}
            for item in inventory
        ]

    if mode == "transfers":
        return [
            {
                "id": r["id"],
                "type": "Transfer",
                "badge": r["badge"],
                "title": r["name"],
                "subtitle": f"{origin} → {dest}",
                "leftTime": "Door",
                "leftCode": origin[:10],
                "rightTime": "Door",
                "rightCode": dest[:10],
                "midTop": r["seats"],
                "midBottom": r["eta"],
                "priceUSD": round(r["base"] * (1.35 if mult > 1.5 else 1.0)),
                "cabin": cabin,
                "perLabel": "per vehicle",
                "location": f"{origin} to {dest}",
            }
            for r in LIVE_TRANSFERS
        ]

    return []


class TravalGoHandler(BaseHTTPRequestHandler):
    server_version = "TravalGoCloudAPI/1.0"

    def log_message(self, format: str, *args: Any) -> None:
        print(f"[{datetime.now().strftime('%H:%M:%S')}] {self.address_string()} - {format % args}")

    # ---------------- Response helpers ----------------
    def _set_cors(self) -> None:
        self.send_header("Access-Control-Allow-Origin", ALLOWED_ORIGIN)
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Client-Id")

    def _send_json(self, payload: Any, status: int = HTTPStatus.OK) -> None:
        data = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self._set_cors()
        self.end_headers()
        self.wfile.write(data)

    def _send_error_json(self, message: str, status: int = HTTPStatus.BAD_REQUEST) -> None:
        self._send_json({"error": message}, status=status)

    def _read_json(self) -> dict[str, Any] | None:
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length > 1_048_576:
                self._send_error_json("Payload too large", HTTPStatus.REQUEST_ENTITY_TOO_LARGE)
                return None
            raw = self.rfile.read(length) if length > 0 else b"{}"
            parsed = json.loads(raw.decode("utf-8"))
            if not isinstance(parsed, dict):
                self._send_error_json("JSON body must be an object")
                return None
            return parsed
        except (ValueError, json.JSONDecodeError):
            self._send_error_json("Invalid JSON payload")
            return None

    def _get_auth_user(self, conn: sqlite3.Connection) -> dict[str, Any] | None:
        auth = self.headers.get("Authorization", "")
        if not auth.startswith("Bearer "):
            return None
        token = auth[7:].strip()
        if not token:
            return None
        row = conn.execute(
            """
            SELECT u.id, u.name, u.email, u.role, u.created_at
            FROM sessions s
            JOIN users u ON u.id = s.user_id
            WHERE s.token = ?
            """,
            (token,),
        ).fetchone()
        return dict(row) if row else None

    def _resolve_owner_key(self, conn: sqlite3.Connection) -> tuple[str, dict[str, Any] | None]:
        """Returns (owner_key, user_dict_or_none). Supports signed-in users & guest device IDs."""
        user = self._get_auth_user(conn)
        if user:
            return (f"user_{user['id']}", user)
        client_id = self.headers.get("X-Client-Id", "").strip()
        if client_id and SAFE_OWNER_RE.match(client_id):
            return (f"guest_{client_id}", None)
        return ("guest_default", None)

    # ---------------- Static file serving ----------------
    def _serve_static(self, raw_path: str) -> None:
        clean = unquote(raw_path).lstrip("/")
        if clean == "":
            clean = "index.html"
        target = (FRONTEND_DIR / clean).resolve()

        # Prevent directory traversal and hide backend/DB files from static serving
        if not str(target).startswith(str(FRONTEND_DIR)):
            self._send_error_json("Forbidden", HTTPStatus.FORBIDDEN)
            return
        if "backend" in target.relative_to(FRONTEND_DIR).parts:
            self._send_error_json("Not found", HTTPStatus.NOT_FOUND)
            return
        if not target.is_file():
            self._send_error_json("Not found", HTTPStatus.NOT_FOUND)
            return

        content_type, _ = mimetypes.guess_type(str(target))
        if not content_type:
            content_type = "application/octet-stream"
        data = target.read_bytes()
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        if target.suffix in {".jpg", ".jpeg", ".png", ".webp", ".svg"}:
            self.send_header("Cache-Control", "public, max-age=86400")
        self.end_headers()
        self.wfile.write(data)

    # ---------------- HTTP verbs ----------------
    def do_OPTIONS(self) -> None:
        self.send_response(HTTPStatus.NO_CONTENT)
        self._set_cors()
        self.end_headers()

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        qs = parse_qs(parsed.query)

        if not path.startswith("/api/"):
            self._serve_static(path)
            return

        conn = get_connection()
        try:
            # GET /api/health
            if path == "/api/health":
                dest_count = conn.execute("SELECT COUNT(*) FROM destinations").fetchone()[0]
                booking_count = conn.execute("SELECT COUNT(*) FROM bookings").fetchone()[0]
                user_count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
                self._send_json({
                    "status": "ok",
                    "service": "traval-go-api",
                    "region": CLOUD_REGION,
                    "database": "sqlite",
                    "dbPath": DB_PATH.name,
                    "uptimeSeconds": round(time.time() - START_TIME, 1),
                    "stats": {
                        "destinations": dest_count,
                        "bookings": booking_count,
                        "users": user_count,
                    },
                })
                return

            # GET /api/catalog
            if path == "/api/catalog":
                dest_rows = conn.execute("SELECT * FROM destinations ORDER BY rowid").fetchall()
                coupon_rows = conn.execute("SELECT * FROM coupons WHERE active = 1").fetchall()
                addon_rows = conn.execute("SELECT * FROM addons ORDER BY rowid").fetchall()
                review_rows = conn.execute("SELECT name, role, initials, text FROM reviews ORDER BY id").fetchall()
                self._send_json({
                    "currencies": CURRENCIES,
                    "destinations": [row_to_destination(r) for r in dest_rows],
                    "coupons": [
                        {
                            "code": r["code"],
                            "discountPercent": r["discount_percent"],
                            "badge": r["badge"],
                            "title": r["title"],
                            "description": r["description"],
                            "theme": r["theme"],
                        }
                        for r in coupon_rows
                    ],
                    "addons": [
                        {
                            "id": r["id"],
                            "name": r["name"],
                            "desc": r["description"],
                            "priceUSD": r["price_usd"],
                        }
                        for r in addon_rows
                    ],
                    "reviews": [dict(r) for r in review_rows],
                })
                return

            # GET /api/destinations
            if path == "/api/destinations":
                q = (qs.get("q", [""])[0]).strip().lower()
                category = (qs.get("category", ["all"])[0]).strip().lower()
                sort_by = (qs.get("sort", ["recommended"])[0]).strip()
                try:
                    max_price = int(qs.get("maxPrice", ["100000"])[0])
                except ValueError:
                    max_price = 100000

                rows = conn.execute("SELECT * FROM destinations WHERE price_usd <= ?", (max_price,)).fetchall()
                items = [row_to_destination(r) for r in rows]

                if category and category != "all":
                    items = [d for d in items if category in d["category"]]
                if q:
                    items = [
                        d for d in items
                        if q in d["name"].lower()
                        or q in d["location"].lower()
                        or q in d["country"].lower()
                        or q in d["description"].lower()
                        or any(q in c for c in d["category"])
                    ]

                if sort_by == "price-asc":
                    items.sort(key=lambda d: d["priceUSD"])
                elif sort_by == "price-desc":
                    items.sort(key=lambda d: d["priceUSD"], reverse=True)
                elif sort_by == "rating-desc":
                    items.sort(key=lambda d: (d["rating"], d["reviews"]), reverse=True)

                self._send_json({"count": len(items), "destinations": items})
                return

            # GET /api/destinations/<id>
            if path.startswith("/api/destinations/"):
                dest_id = path.split("/api/destinations/", 1)[1].strip("/")
                row = conn.execute("SELECT * FROM destinations WHERE id = ?", (dest_id,)).fetchone()
                if not row:
                    self._send_error_json("Destination not found", HTTPStatus.NOT_FOUND)
                    return
                self._send_json(row_to_destination(row))
                return

            # GET /api/search?mode=flights|hotels|transfers&origin=&dest=&cabin=
            if path == "/api/search":
                mode = (qs.get("mode", ["flights"])[0]).strip().lower()
                if mode not in {"flights", "hotels", "transfers", "buses", "trains"}:
                    self._send_error_json("mode must be flights, hotels, transfers, buses, or trains")
                    return
                origin = qs.get("origin", ["Bengaluru (BLR)"])[0]
                dest = qs.get("dest", ["Santorini, Greece"])[0]
                cabin = qs.get("cabin", ["Economy"])[0]
                results = generate_live_results(mode, origin, dest, cabin)
                self._send_json({"mode": mode, "count": len(results), "results": results})
                return

            # GET /api/auth/me
            if path == "/api/auth/me":
                user = self._get_auth_user(conn)
                if not user:
                    self._send_error_json("Not authenticated", HTTPStatus.UNAUTHORIZED)
                    return
                self._send_json({"user": user})
                return

            # GET /api/wishlist
            if path == "/api/wishlist":
                owner_key, _ = self._resolve_owner_key(conn)
                rows = conn.execute(
                    "SELECT destination_id FROM wishlist WHERE owner_key = ? ORDER BY created_at DESC",
                    (owner_key,),
                ).fetchall()
                self._send_json({"items": [r["destination_id"] for r in rows]})
                return

            # GET /api/bookings
            if path == "/api/bookings":
                owner_key, _ = self._resolve_owner_key(conn)
                status_filter = (qs.get("status", ["all"])[0]).strip().lower()
                if status_filter in {"confirmed", "cancelled"}:
                    rows = conn.execute(
                        "SELECT * FROM bookings WHERE owner_key = ? AND status = ? ORDER BY created_at DESC",
                        (owner_key, status_filter),
                    ).fetchall()
                else:
                    rows = conn.execute(
                        "SELECT * FROM bookings WHERE owner_key = ? ORDER BY created_at DESC",
                        (owner_key,),
                    ).fetchall()
                self._send_json({"bookings": [row_to_booking(r) for r in rows]})
                return

            # GET /api/bookings/<pnr>
            if path.startswith("/api/bookings/"):
                pnr = path.split("/api/bookings/", 1)[1].strip("/").upper()
                owner_key, _ = self._resolve_owner_key(conn)
                row = conn.execute(
                    "SELECT * FROM bookings WHERE pnr = ? AND owner_key = ?",
                    (pnr, owner_key),
                ).fetchone()
                if not row:
                    self._send_error_json("Booking not found", HTTPStatus.NOT_FOUND)
                    return
                self._send_json({"booking": row_to_booking(row)})
                return

            self._send_error_json("API endpoint not found", HTTPStatus.NOT_FOUND)
        finally:
            conn.close()

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        path = parsed.path
        if not path.startswith("/api/"):
            self._send_error_json("Method not allowed", HTTPStatus.METHOD_NOT_ALLOWED)
            return

        body = self._read_json()
        if body is None:
            return

        conn = get_connection()
        try:
            # POST /api/coupons/validate
            if path == "/api/coupons/validate":
                code = str(body.get("code", "")).strip().upper()
                row = conn.execute(
                    "SELECT code, discount_percent, title FROM coupons WHERE code = ? AND active = 1",
                    (code,),
                ).fetchone()
                if not row:
                    self._send_error_json("Invalid or expired promo code", HTTPStatus.NOT_FOUND)
                    return
                self._send_json({
                    "valid": True,
                    "coupon": {
                        "code": row["code"],
                        "discountPercent": row["discount_percent"],
                        "title": row["title"],
                    },
                })
                return

            # POST /api/auth/signup
            if path == "/api/auth/signup":
                name = str(body.get("name", "")).strip()
                email = str(body.get("email", "")).strip().lower()
                password = str(body.get("password", ""))
                if not EMAIL_RE.match(email):
                    self._send_error_json("Please enter a valid email address")
                    return
                if len(password) < 6:
                    self._send_error_json("Password must be at least 6 characters")
                    return
                if not name:
                    name = email.split("@")[0].replace(".", " ").title()

                pw_hash, pw_salt = hash_password(password)
                token = secrets.token_urlsafe(32)
                now = utc_now_iso()

                with with_db_lock():
                    try:
                        cur = conn.execute(
                            "INSERT INTO users (name, email, password_hash, password_salt, created_at) VALUES (?, ?, ?, ?, ?)",
                            (name, email, pw_hash, pw_salt, now),
                        )
                        user_id = cur.lastrowid
                        conn.execute(
                            "INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)",
                            (token, user_id, now),
                        )
                        conn.commit()
                    except sqlite3.IntegrityError:
                        self._send_error_json("An account with this email already exists", HTTPStatus.CONFLICT)
                        return

                self._send_json(
                    {
                        "token": token,
                        "user": {"id": user_id, "name": name, "email": email, "role": "traveler"},
                    },
                    status=HTTPStatus.CREATED,
                )
                return

            # POST /api/auth/signin
            if path == "/api/auth/signin":
                email = str(body.get("email", "")).strip().lower()
                password = str(body.get("password", ""))
                row = conn.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()
                if not row or not verify_password(password, row["password_hash"], row["password_salt"]):
                    self._send_error_json("Invalid email or password", HTTPStatus.UNAUTHORIZED)
                    return
                token = secrets.token_urlsafe(32)
                with with_db_lock():
                    conn.execute(
                        "INSERT INTO sessions (token, user_id, created_at) VALUES (?, ?, ?)",
                        (token, row["id"], utc_now_iso()),
                    )
                    conn.commit()
                self._send_json({
                    "token": token,
                    "user": {
                        "id": row["id"],
                        "name": row["name"],
                        "email": row["email"],
                        "role": row["role"],
                    },
                })
                return

            # POST /api/auth/signout
            if path == "/api/auth/signout":
                auth = self.headers.get("Authorization", "")
                if auth.startswith("Bearer "):
                    token = auth[7:].strip()
                    with with_db_lock():
                        conn.execute("DELETE FROM sessions WHERE token = ?", (token,))
                        conn.commit()
                self._send_json({"ok": True})
                return

            # POST /api/wishlist/toggle
            if path == "/api/wishlist/toggle":
                dest_id = str(body.get("destinationId", "")).strip()
                exists_dest = conn.execute("SELECT id FROM destinations WHERE id = ?", (dest_id,)).fetchone()
                if not exists_dest:
                    self._send_error_json("Destination not found", HTTPStatus.NOT_FOUND)
                    return
                owner_key, _ = self._resolve_owner_key(conn)
                with with_db_lock():
                    cur_row = conn.execute(
                        "SELECT 1 FROM wishlist WHERE owner_key = ? AND destination_id = ?",
                        (owner_key, dest_id),
                    ).fetchone()
                    if cur_row:
                        conn.execute(
                            "DELETE FROM wishlist WHERE owner_key = ? AND destination_id = ?",
                            (owner_key, dest_id),
                        )
                        saved = False
                    else:
                        conn.execute(
                            "INSERT INTO wishlist (owner_key, destination_id, created_at) VALUES (?, ?, ?)",
                            (owner_key, dest_id, utc_now_iso()),
                        )
                        saved = True
                    conn.commit()
                    items = [
                        r["destination_id"]
                        for r in conn.execute(
                            "SELECT destination_id FROM wishlist WHERE owner_key = ? ORDER BY created_at DESC",
                            (owner_key,),
                        ).fetchall()
                    ]
                self._send_json({"saved": saved, "items": items})
                return

            # POST /api/bookings
            if path == "/api/bookings":
                owner_key, user = self._resolve_owner_key(conn)
                item_id = str(body.get("itemId", "")).strip()
                cabin = str(body.get("cabin", "Economy")).strip()
                traveler_name = str(body.get("travelerName", "")).strip()
                traveler_email = str(body.get("travelerEmail", "")).strip().lower()
                traveler_phone = str(body.get("travelerPhone", "")).strip()
                special_requests = str(body.get("specialRequests", "")).strip()
                depart_date = str(body.get("departDate", "")).strip()
                return_date = str(body.get("returnDate", "")).strip() or None
                payment_method = str(body.get("paymentMethod", "card")).strip().lower()
                addon_ids = body.get("addons", [])
                coupon_code = str(body.get("couponCode") or "").strip().upper() or None

                try:
                    guests = int(body.get("guests", 1))
                except (TypeError, ValueError):
                    guests = 0

                if not traveler_name:
                    self._send_error_json("Lead traveler name is required")
                    return
                if not EMAIL_RE.match(traveler_email):
                    self._send_error_json("A valid traveler email is required")
                    return
                if guests < 1 or guests > 12:
                    self._send_error_json("Guests must be between 1 and 12")
                    return
                if not depart_date:
                    self._send_error_json("Departure date is required")
                    return
                if payment_method not in ALLOWED_METHODS:
                    payment_method = "card"
                if not isinstance(addon_ids, list):
                    addon_ids = []

                # Authoritative server-side pricing (never trust client-submitted totals)
                dest_row = conn.execute("SELECT * FROM destinations WHERE id = ?", (item_id,)).fetchone()
                if dest_row:
                    booking_type = "Package"
                    title = dest_row["name"]
                    location = dest_row["location"]
                    unit_price = int(dest_row["price_usd"])
                else:
                    live = compute_live_unit_price(item_id, cabin)
                    if not live:
                        self._send_error_json("Selected travel item was not found", HTTPStatus.NOT_FOUND)
                        return
                    booking_type, unit_price = live
                    title = str(body.get("title", "")).strip() or f"{booking_type} Booking"
                    location = str(body.get("location", "")).strip() or "Cloud Route"

                base_usd = unit_price * guests
                valid_addons: list[str] = []
                addons_usd = 0
                for aid in addon_ids:
                    a_row = conn.execute("SELECT id, price_usd FROM addons WHERE id = ?", (str(aid),)).fetchone()
                    if a_row and a_row["id"] not in valid_addons:
                        valid_addons.append(a_row["id"])
                        addons_usd += int(a_row["price_usd"])

                subtotal = base_usd + addons_usd
                discount_usd = 0
                applied_coupon = None
                if coupon_code:
                    c_row = conn.execute(
                        "SELECT code, discount_percent FROM coupons WHERE code = ? AND active = 1",
                        (coupon_code,),
                    ).fetchone()
                    if c_row:
                        applied_coupon = c_row["code"]
                        discount_usd = round((subtotal * int(c_row["discount_percent"])) / 100)

                taxes_usd = round((subtotal - discount_usd) * 0.08)
                total_usd = max(0, subtotal - discount_usd + taxes_usd)

                booked_at = datetime.now().strftime("%b %d, %Y")
                created_at = utc_now_iso()

                with with_db_lock():
                    pnr = generate_pnr()
                    while conn.execute("SELECT 1 FROM bookings WHERE pnr = ?", (pnr,)).fetchone():
                        pnr = generate_pnr()

                    conn.execute(
                        """
                        INSERT INTO bookings (
                            pnr, owner_key, user_id, item_id, type, title, location,
                            depart_date, return_date, guests, traveler_name, traveler_email,
                            traveler_phone, special_requests, addons_json, coupon_code,
                            payment_method, base_usd, addons_usd, discount_usd, taxes_usd,
                            total_usd, status, booked_at, created_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            pnr,
                            owner_key,
                            user["id"] if user else None,
                            item_id,
                            booking_type,
                            title,
                            location,
                            depart_date,
                            return_date,
                            guests,
                            traveler_name,
                            traveler_email,
                            traveler_phone,
                            special_requests,
                            json.dumps(valid_addons),
                            applied_coupon,
                            payment_method,
                            base_usd,
                            addons_usd,
                            discount_usd,
                            taxes_usd,
                            total_usd,
                            "confirmed",
                            booked_at,
                            created_at,
                        ),
                    )
                    conn.commit()
                    row = conn.execute("SELECT * FROM bookings WHERE pnr = ?", (pnr,)).fetchone()

                self._send_json({"booking": row_to_booking(row)}, status=HTTPStatus.CREATED)
                return

            # POST /api/bookings/<pnr>/cancel
            if path.startswith("/api/bookings/") and path.endswith("/cancel"):
                pnr = path[len("/api/bookings/") : -len("/cancel")].strip("/").upper()
                owner_key, _ = self._resolve_owner_key(conn)
                with with_db_lock():
                    row = conn.execute(
                        "SELECT * FROM bookings WHERE pnr = ? AND owner_key = ?",
                        (pnr, owner_key),
                    ).fetchone()
                    if not row:
                        self._send_error_json("Booking not found", HTTPStatus.NOT_FOUND)
                        return
                    conn.execute(
                        "UPDATE bookings SET status = 'cancelled' WHERE pnr = ? AND owner_key = ?",
                        (pnr, owner_key),
                    )
                    conn.commit()
                    updated = conn.execute("SELECT * FROM bookings WHERE pnr = ?", (pnr,)).fetchone()
                self._send_json({"booking": row_to_booking(updated)})
                return

            # POST /api/newsletter
            if path == "/api/newsletter":
                email = str(body.get("email", "")).strip().lower()
                if not EMAIL_RE.match(email):
                    self._send_error_json("Please enter a valid email address")
                    return
                with with_db_lock():
                    try:
                        conn.execute(
                            "INSERT INTO newsletter_subscribers (email, subscribed_at) VALUES (?, ?)",
                            (email, utc_now_iso()),
                        )
                        conn.commit()
                        already = False
                    except sqlite3.IntegrityError:
                        already = True
                self._send_json(
                    {
                        "subscribed": True,
                        "alreadySubscribed": already,
                        "email": email,
                    },
                    status=HTTPStatus.OK if already else HTTPStatus.CREATED,
                )
                return

            self._send_error_json("API endpoint not found", HTTPStatus.NOT_FOUND)
        finally:
            conn.close()


def run_server() -> None:
    init_db()
    server = ThreadingHTTPServer((HOST, PORT), TravalGoHandler)
    print(f"========================================================")
    print(f"  Traval Go Cloud Backend running")
    print(f"  URL:    http://{HOST}:{PORT}")
    print(f"  Health: http://{HOST}:{PORT}/api/health")
    print(f"  DB:     {DB_PATH}")
    print(f"  Region: {CLOUD_REGION}")
    print(f"========================================================")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down Traval Go server...")
    finally:
        server.server_close()


if __name__ == "__main__":
    run_server()
