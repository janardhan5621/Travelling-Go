"""
Traval Go — SQLite Database Layer & Seed Data
Zero-dependency relational storage designed for easy migration to
PostgreSQL (Supabase / Neon / AWS RDS) or MySQL in cloud deployments.
"""

from __future__ import annotations

import json
import os
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

DB_PATH = Path(os.environ.get("TRAVALGO_DB_PATH", Path(__file__).parent / "travalgo.db"))
_db_lock = threading.Lock()


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def get_connection() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA journal_mode = WAL")
    return conn


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'traveler',
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS destinations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    location TEXT NOT NULL,
    country TEXT NOT NULL,
    categories_json TEXT NOT NULL,
    tag TEXT NOT NULL,
    duration TEXT NOT NULL,
    rating REAL NOT NULL,
    reviews INTEGER NOT NULL,
    price_usd INTEGER NOT NULL,
    image TEXT NOT NULL,
    description TEXT NOT NULL,
    amenities_json TEXT NOT NULL,
    highlights_json TEXT NOT NULL,
    itinerary_json TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS coupons (
    code TEXT PRIMARY KEY,
    discount_percent INTEGER NOT NULL,
    badge TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    theme TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS addons (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    price_usd INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    initials TEXT NOT NULL,
    text TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS wishlist (
    owner_key TEXT NOT NULL,
    destination_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (owner_key, destination_id),
    FOREIGN KEY (destination_id) REFERENCES destinations (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS bookings (
    pnr TEXT PRIMARY KEY,
    owner_key TEXT NOT NULL,
    user_id INTEGER,
    item_id TEXT NOT NULL,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    location TEXT NOT NULL,
    depart_date TEXT NOT NULL,
    return_date TEXT,
    guests INTEGER NOT NULL,
    traveler_name TEXT NOT NULL,
    traveler_email TEXT NOT NULL,
    traveler_phone TEXT,
    special_requests TEXT,
    addons_json TEXT NOT NULL,
    coupon_code TEXT,
    payment_method TEXT NOT NULL,
    base_usd INTEGER NOT NULL,
    addons_usd INTEGER NOT NULL,
    discount_usd INTEGER NOT NULL,
    taxes_usd INTEGER NOT NULL,
    total_usd INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'confirmed',
    booked_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    subscribed_at TEXT NOT NULL
);
"""

SEED_DESTINATIONS: list[dict[str, Any]] = [
    {
        "id": "santorini-greece",
        "name": "Santorini Escape",
        "location": "Santorini, Greece",
        "country": "Greece",
        "categories": ["beach", "honeymoon", "luxury"],
        "tag": "Bestseller",
        "duration": "5 Days · 4 Nights",
        "rating": 4.9,
        "reviews": 418,
        "priceUSD": 1290,
        "image": "assets/santorini.jpg",
        "description": "Cliffside whitewashed villas, caldera sunset cruises, and Aegean dining with private airport transfers.",
        "amenities": ["Flights + Hotel", "Breakfast", "Sunset Cruise", "Free Cancel"],
        "highlights": [
            "Boutique cave suite overlooking Oia caldera",
            "Private catamaran sunset sail with dinner",
            "Guided vineyard tasting in Pyrgos village",
            "24/7 cloud concierge & instant e-tickets",
        ],
        "itinerary": [
            {"day": "Day 1", "text": "Arrival, private transfer to Oia cliffside suite & welcome evening."},
            {"day": "Day 2", "text": "Guided Fira-to-Oia scenic hike and sunset caldera viewpoints."},
            {"day": "Day 3", "text": "Private catamaran cruise past Red Beach & hot springs."},
            {"day": "Day 4", "text": "Traditional Cycladic winery tour & leisure beach afternoon."},
            {"day": "Day 5", "text": "Sunrise breakfast & seamless airport drop-off."},
        ],
    },
    {
        "id": "swiss-alps-interlaken",
        "name": "Alpine Lake Retreat",
        "location": "Interlaken, Switzerland",
        "country": "Switzerland",
        "categories": ["mountain", "luxury"],
        "tag": "Top Rated",
        "duration": "6 Days · 5 Nights",
        "rating": 4.9,
        "reviews": 312,
        "priceUSD": 1680,
        "image": "assets/swiss-alps.jpg",
        "description": "Emerald glacial lakes, Jungfraujoch rail excursions, and cozy lakeside chalets nestled in the Swiss Alps.",
        "amenities": ["Swiss Rail Pass", "Chalet Stay", "Breakfast", "Airport Transfer"],
        "highlights": [
            "Lakeside timber chalet with panoramic peak views",
            "Round-trip Jungfraujoch Top of Europe train",
            "Lake Brienz scenic steamer cruise",
            "Flexible cloud rebooking guarantee",
        ],
        "itinerary": [
            {"day": "Day 1", "text": "Scenic train arrival in Interlaken & lakeside chalet check-in."},
            {"day": "Day 2", "text": "Full-day Jungfraujoch alpine railway & glacier terrace."},
            {"day": "Day 3", "text": "Lake Brienz turquoise cruise & Iseltwald village walk."},
            {"day": "Day 4", "text": "Grindelwald First cliff walk & optional mountain zipline."},
            {"day": "Day 5", "text": "Lauterbrunnen waterfalls tour & Swiss fondue evening."},
            {"day": "Day 6", "text": "Morning coffee by the lake & Zurich airport express."},
        ],
    },
    {
        "id": "kyoto-japan",
        "name": "Kyoto Cultural Trail",
        "location": "Kyoto, Japan",
        "country": "Japan",
        "categories": ["heritage", "city"],
        "tag": "Trending",
        "duration": "5 Days · 4 Nights",
        "rating": 4.8,
        "reviews": 529,
        "priceUSD": 1420,
        "image": "assets/kyoto.jpg",
        "description": "Historic wooden pagodas, serene bamboo groves, traditional ryokan stays, and private tea ceremonies.",
        "amenities": ["Ryokan Stay", "Rail Card", "Tea Ceremony", "Guided Tours"],
        "highlights": [
            "Stay near historic Gion lantern lanes",
            "Early-access Fushimi Inari & Arashiyama walk",
            "Private matcha tea ceremony with local host",
            "Digital JR pass synced directly to your trip",
        ],
        "itinerary": [
            {"day": "Day 1", "text": "Arrive in Kyoto, check into ryokan & Gion evening stroll."},
            {"day": "Day 2", "text": "Fushimi Inari torii gates, Kiyomizu-dera & Higashiyama."},
            {"day": "Day 3", "text": "Arashiyama bamboo forest & Tenryu-ji zen gardens."},
            {"day": "Day 4", "text": "Golden Pavilion, Nishiki Market tasting & tea ceremony."},
            {"day": "Day 5", "text": "Souvenir shopping & bullet train transfer."},
        ],
    },
    {
        "id": "bali-ubud",
        "name": "Ubud & Island Bliss",
        "location": "Ubud, Bali",
        "country": "Indonesia",
        "categories": ["beach", "honeymoon"],
        "tag": "Cloud Deal",
        "duration": "5 Days · 4 Nights",
        "rating": 4.8,
        "reviews": 684,
        "priceUSD": 690,
        "image": "assets/bali.jpg",
        "description": "Emerald rice terraces, private infinity pool villas, waterfall trails, and relaxing Balinese spa rituals.",
        "amenities": ["Pool Villa", "Daily Spa", "Breakfast", "Private Driver"],
        "highlights": [
            "Private jungle villa with floating breakfast",
            "Tegallalang rice terrace sunrise photography",
            "Couples Balinese aromatherapy spa session",
            "Uluwatu cliffside temple sunset experience",
        ],
        "itinerary": [
            {"day": "Day 1", "text": "Denpasar pickup & check-in to Ubud infinity pool villa."},
            {"day": "Day 2", "text": "Sunrise rice terraces, Tirta Empul temple & coffee farm."},
            {"day": "Day 3", "text": "Tukad Cepung waterfall & afternoon spa ritual."},
            {"day": "Day 4", "text": "Uluwatu coastal cliffs, Kecak dance & seafood dinner."},
            {"day": "Day 5", "text": "Leisure morning swim & airport transfer."},
        ],
    },
    {
        "id": "udaipur-india",
        "name": "Royal Udaipur Heritage",
        "location": "Udaipur, India",
        "country": "India",
        "categories": ["heritage", "luxury", "honeymoon"],
        "tag": "Popular",
        "duration": "4 Days · 3 Nights",
        "rating": 4.9,
        "reviews": 391,
        "priceUSD": 440,
        "image": "assets/udaipur.jpg",
        "description": "Regal sandstone palaces on Lake Pichola, private boat rides at dusk, and curated Rajasthani cuisine.",
        "amenities": ["Palace Hotel", "Lake Cruise", "Breakfast", "Heritage Walk"],
        "highlights": [
            "Lake-view heritage suite near City Palace",
            "Private sunset boat ride around Jag Mandir",
            "Curated rooftop dining overlooking illuminated ghats",
            "Seamless mobile check-in via Traval Go Cloud",
        ],
        "itinerary": [
            {"day": "Day 1", "text": "Arrival & sunset boat ride on Lake Pichola."},
            {"day": "Day 2", "text": "City Palace, Jagdish Temple & old bazaar walk."},
            {"day": "Day 3", "text": "Sajjangarh Monsoon Palace & royal cultural dinner."},
            {"day": "Day 4", "text": "Morning lakeside breakfast & airport transfer."},
        ],
    },
    {
        "id": "maldives-horizon",
        "name": "Maldives Lagoon Villas",
        "location": "North Malé Atoll, Maldives",
        "country": "Maldives",
        "categories": ["beach", "honeymoon", "luxury", "city"],
        "tag": "Signature",
        "duration": "4 Days · 3 Nights",
        "rating": 5.0,
        "reviews": 504,
        "priceUSD": 1550,
        "image": "assets/hero.jpg",
        "description": "Overwater sunset villas, crystal coral lagoons, speedboat transfers, and curated oceanfront dining.",
        "amenities": ["Overwater Villa", "All Meals", "Speedboat", "Snorkeling"],
        "highlights": [
            "Direct lagoon access from private sunset deck",
            "Round-trip airport speedboat transfer included",
            "Guided coral reef snorkeling & dolphin cruise",
            "Real-time flight delay rescheduling via cloud",
        ],
        "itinerary": [
            {"day": "Day 1", "text": "Arrival in Malé, speedboat transfer & overwater villa check-in."},
            {"day": "Day 2", "text": "Guided house-reef snorkeling & sunset dolphin cruise."},
            {"day": "Day 3", "text": "Couples spa pavilion & private sandbank twilight dinner."},
            {"day": "Day 4", "text": "Sunrise lagoon swim & return speedboat to airport."},
        ],
    },
]

SEED_COUPONS = [
    ("TRAVAL20", 20, "New Release", "Flat 20% Off Packages", "Save up to 20% on all curated cloud-verified holiday packages worldwide.", "sky", 1),
    ("CLOUDFLY", 15, "Flight Drop", "15% Off Flights & Stays", "Instant edge-synced discount on international flights and boutique hotels.", "violet", 1),
    ("FIRSTTRIP", 10, "Member Perk", "10% Off First Booking", "Welcome bonus for travelers creating their first Traval Go itinerary.", "sunset", 1),
]

SEED_ADDONS = [
    ("insurance", "Cloud Travel Insurance", "Medical & cancellation protection", 28),
    ("transfer", "Private Airport Transfer", "Meet & greet sedan pickup", 35),
    ("priority", "Priority Check-In & Bag", "Fast-track lane + 10kg extra", 22),
]

SEED_REVIEWS = [
    ("Ananya Nair", "Product Designer · Bengaluru", "AN", "Booked our Bali honeymoon in under 3 minutes. The live price breakdown, instant e-ticket, and cloud sync across my phone and laptop felt effortless."),
    ("Marcus Weber", "Cloud Architect · Zurich", "MW", "Clean interface with zero clutter. Switching currencies, applying promo codes, and managing cancellations from the My Trips drawer just works."),
    ("Priya Deshmukh", "Travel Photographer · Mumbai", "PD", "The Udaipur and Santorini packages had clear day-by-day itineraries and transparent pricing. Best travel booking experience I have tried."),
]

CURRENCIES = {
    "USD": {"symbol": "$", "rate": 1, "label": "USD"},
    "INR": {"symbol": "₹", "rate": 84, "label": "INR"},
    "EUR": {"symbol": "€", "rate": 0.92, "label": "EUR"},
    "GBP": {"symbol": "£", "rate": 0.79, "label": "GBP"},
}


def init_db() -> None:
    """Create tables and seed initial catalog data idempotently."""
    with _db_lock:
        conn = get_connection()
        try:
            conn.executescript(SCHEMA_SQL)

            for d in SEED_DESTINATIONS:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO destinations (
                        id, name, location, country, categories_json, tag, duration,
                        rating, reviews, price_usd, image, description,
                        amenities_json, highlights_json, itinerary_json
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        d["id"],
                        d["name"],
                        d["location"],
                        d["country"],
                        json.dumps(d["categories"]),
                        d["tag"],
                        d["duration"],
                        d["rating"],
                        d["reviews"],
                        d["priceUSD"],
                        d["image"],
                        d["description"],
                        json.dumps(d["amenities"]),
                        json.dumps(d["highlights"]),
                        json.dumps(d["itinerary"]),
                    ),
                )

            conn.executemany(
                """
                INSERT OR IGNORE INTO coupons (code, discount_percent, badge, title, description, theme, active)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                SEED_COUPONS,
            )

            conn.executemany(
                """
                INSERT OR IGNORE INTO addons (id, name, description, price_usd)
                VALUES (?, ?, ?, ?)
                """,
                SEED_ADDONS,
            )

            existing_reviews = conn.execute("SELECT COUNT(*) FROM reviews").fetchone()[0]
            if existing_reviews == 0:
                conn.executemany(
                    "INSERT INTO reviews (name, role, initials, text) VALUES (?, ?, ?, ?)",
                    SEED_REVIEWS,
                )

            conn.commit()
        finally:
            conn.close()


def row_to_destination(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "location": row["location"],
        "country": row["country"],
        "category": json.loads(row["categories_json"]),
        "tag": row["tag"],
        "duration": row["duration"],
        "rating": row["rating"],
        "reviews": row["reviews"],
        "priceUSD": row["price_usd"],
        "image": row["image"],
        "description": row["description"],
        "amenities": json.loads(row["amenities_json"]),
        "highlights": json.loads(row["highlights_json"]),
        "itinerary": json.loads(row["itinerary_json"]),
    }


def row_to_booking(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "pnr": row["pnr"],
        "type": row["type"],
        "title": row["title"],
        "location": row["location"],
        "departDate": row["depart_date"],
        "returnDate": row["return_date"],
        "guests": row["guests"],
        "travelerName": row["traveler_name"],
        "travelerEmail": row["traveler_email"],
        "travelerPhone": row["traveler_phone"],
        "specialRequests": row["special_requests"],
        "addons": json.loads(row["addons_json"]),
        "couponCode": row["coupon_code"],
        "paymentMethod": row["payment_method"],
        "baseUSD": row["base_usd"],
        "addonsUSD": row["addons_usd"],
        "discountUSD": row["discount_usd"],
        "taxesUSD": row["taxes_usd"],
        "totalUSD": row["total_usd"],
        "status": row["status"],
        "bookedAt": row["booked_at"],
    }


def with_db_lock():
    return _db_lock
