#!/usr/bin/env python3
"""
Global India Education — Web Server & SQLite Enquiry Portal Backend
Zero external dependencies (Python 3 standard library only).

Usage:
    python3 server.py
    # Opens on http://localhost:8080 (override with PORT env var)
"""

import csv
import hashlib
import hmac
import io
import json
import mimetypes
import os
import re
import secrets
import sqlite3
from datetime import datetime, timedelta
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlparse

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
DB_PATH = DATA_DIR / "enquiries.db"
PORT = int(os.environ.get("PORT", "8080"))

# Demo counselor credentials (override via environment variables for production)
ADMIN_USERNAME = os.environ.get("GIE_ADMIN_USER", "karn@globalindiaeducation.com")
ADMIN_PASSWORD = os.environ.get("GIE_ADMIN_PASS", "GIE@2026")
ADMIN_SALT = secrets.token_hex(16)
ADMIN_PASS_HASH = hashlib.pbkdf2_hmac(
    "sha256", ADMIN_PASSWORD.encode("utf-8"), ADMIN_SALT.encode("utf-8"), 100_000
).hex()

# In-memory session store: token -> {"user": str, "expires": datetime}
SESSIONS = {}

VALID_STATUSES = [
    "New",
    "Counseling Scheduled",
    "Follow-Up",
    "Documents Pending",
    "Admission Confirmed",
    "Closed",
]

VALID_MODES = ["Regular / On-Campus", "Online Degree", "Not Sure Yet"]


def now_iso() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def get_db() -> sqlite3.Connection:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    conn = get_db()
    with conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS enquiries (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                ref_id TEXT UNIQUE NOT NULL,
                full_name TEXT NOT NULL,
                gender TEXT DEFAULT '',
                phone TEXT NOT NULL,
                email TEXT,
                city TEXT,
                state TEXT,
                qualification TEXT,
                passing_year TEXT,
                percentage TEXT,
                course TEXT NOT NULL,
                study_mode TEXT NOT NULL DEFAULT 'Regular / On-Campus',
                preferred_session TEXT,
                loan_required INTEGER NOT NULL DEFAULT 0,
                placement_info INTEGER NOT NULL DEFAULT 0,
                preferred_contact TEXT NOT NULL DEFAULT 'Phone Call',
                preferred_time TEXT,
                message TEXT,
                source TEXT NOT NULL DEFAULT 'Enquiry Portal',
                status TEXT NOT NULL DEFAULT 'New',
                counselor_notes TEXT DEFAULT '',
                assigned_to TEXT DEFAULT 'Admission Team',
                follow_up_date TEXT DEFAULT '',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS enquiry_timeline (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                enquiry_id INTEGER NOT NULL,
                status TEXT NOT NULL,
                note TEXT NOT NULL,
                actor TEXT NOT NULL,
                created_at TEXT NOT NULL,
                FOREIGN KEY (enquiry_id) REFERENCES enquiries(id) ON DELETE CASCADE
            )
            """
        )
        # Safe schema migration for existing DBs
        cols = {r[1] for r in conn.execute("PRAGMA table_info(enquiries)").fetchall()}
        if "gender" not in cols:
            conn.execute("ALTER TABLE enquiries ADD COLUMN gender TEXT DEFAULT ''")

        # Seed a few realistic sample enquiries if database is completely empty
        count = conn.execute("SELECT COUNT(*) FROM enquiries").fetchone()[0]
        if count == 0:
            samples = [
                (
                    "GIE-2026-0001",
                    "Aarav Sharma",
                    "9876543210",
                    "aarav.sharma@example.com",
                    "Patna",
                    "Bihar",
                    "12th Passed (PCM)",
                    "2026",
                    "82%",
                    "B.Tech (CSE / Civil / Mechanical / Aero)",
                    "Regular / On-Campus",
                    "2026-27",
                    1,
                    1,
                    "Phone Call",
                    "Morning (10 AM - 1 PM)",
                    "Interested in B.Tech CSE direct admission with education loan guidance.",
                    "Enquiry Portal",
                    "Counseling Scheduled",
                    "Called student. Free counseling session scheduled for CSE college options.",
                    "Admission Team",
                    (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%d"),
                    now_iso(),
                    now_iso(),
                ),
                (
                    "GIE-2026-0002",
                    "Priya Verma",
                    "9123456789",
                    "priya.verma@example.com",
                    "Ranchi",
                    "Jharkhand",
                    "Graduate (BBA)",
                    "2025",
                    "76%",
                    "MBA (Online)",
                    "Online Degree",
                    "2026-27",
                    0,
                    1,
                    "WhatsApp",
                    "Evening (4 PM - 7 PM)",
                    "Working full-time, looking for a flexible online MBA program with placement support.",
                    "Home Quick Form",
                    "New",
                    "",
                    "Admission Team",
                    "",
                    now_iso(),
                    now_iso(),
                ),
                (
                    "GIE-2026-0003",
                    "Rohit Kumar",
                    "9988776655",
                    "rohit.k@example.com",
                    "Lucknow",
                    "Uttar Pradesh",
                    "12th Passed (PCB)",
                    "2026",
                    "78%",
                    "GNM & B.Sc. Nursing",
                    "Regular / On-Campus",
                    "2026-27",
                    1,
                    1,
                    "Phone Call",
                    "Afternoon (1 PM - 4 PM)",
                    "Would like fee structure and hostel details for B.Sc. Nursing.",
                    "Enquiry Portal",
                    "Documents Pending",
                    "Shortlisted 3 colleges. Waiting for 12th marksheet and Aadhaar scan.",
                    "Admission Team",
                    (datetime.now() + timedelta(days=2)).strftime("%Y-%m-%d"),
                    now_iso(),
                    now_iso(),
                ),
            ]
            for s in samples:
                cur = conn.execute(
                    """
                    INSERT INTO enquiries (
                        ref_id, full_name, phone, email, city, state,
                        qualification, passing_year, percentage, course,
                        study_mode, preferred_session, loan_required, placement_info,
                        preferred_contact, preferred_time, message, source,
                        status, counselor_notes, assigned_to, follow_up_date,
                        created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    s,
                )
                eid = cur.lastrowid
                conn.execute(
                    """
                    INSERT INTO enquiry_timeline (enquiry_id, status, note, actor, created_at)
                    VALUES (?, 'New', 'Enquiry submitted by student.', 'Student Portal', ?)
                    """,
                    (eid, s[22]),
                )
                if s[18] != "New":
                    conn.execute(
                        """
                        INSERT INTO enquiry_timeline (enquiry_id, status, note, actor, created_at)
                        VALUES (?, ?, ?, 'Admission Team', ?)
                        """,
                        (eid, s[18], s[19] or f"Status changed to {s[18]}.", s[23]),
                    )
    conn.close()


def generate_ref_id(conn: sqlite3.Connection) -> str:
    year = datetime.now().year
    row = conn.execute(
        "SELECT ref_id FROM enquiries WHERE ref_id LIKE ? ORDER BY id DESC LIMIT 1",
        (f"GIE-{year}-%",),
    ).fetchone()
    if row and row["ref_id"]:
        try:
            seq = int(row["ref_id"].split("-")[-1]) + 1
        except ValueError:
            seq = 1
    else:
        seq = 1
    return f"GIE-{year}-{seq:04d}"


def normalize_phone(phone: str) -> str:
    digits = re.sub(r"\D+", "", phone or "")
    if len(digits) > 10 and digits.startswith("91"):
        digits = digits[2:]
    return digits


def row_to_dict(row: sqlite3.Row, include_private: bool = True) -> dict:
    data = {
        "id": row["id"],
        "ref_id": row["ref_id"],
        "full_name": row["full_name"],
        "gender": (row["gender"] if "gender" in row.keys() else "") or "",
        "phone": row["phone"],
        "email": row["email"] or "",
        "city": row["city"] or "",
        "state": row["state"] or "",
        "qualification": row["qualification"] or "",
        "passing_year": row["passing_year"] or "",
        "percentage": row["percentage"] or "",
        "course": row["course"],
        "study_mode": row["study_mode"],
        "preferred_session": row["preferred_session"] or "",
        "loan_required": bool(row["loan_required"]),
        "placement_info": bool(row["placement_info"]),
        "preferred_contact": row["preferred_contact"],
        "preferred_time": row["preferred_time"] or "",
        "message": row["message"] or "",
        "source": row["source"],
        "status": row["status"],
        "assigned_to": row["assigned_to"] or "Admission Team",
        "follow_up_date": row["follow_up_date"] or "",
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }
    if include_private:
        data["counselor_notes"] = row["counselor_notes"] or ""
    return data


class GIEHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def log_message(self, fmt, *args):
        print(f"[{datetime.now().strftime('%H:%M:%S')}] {self.address_string()} - {fmt % args}")

    def send_json(self, payload: dict, status: int = 200):
        raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def read_json(self) -> dict:
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return {}
        if length <= 0 or length > 200_000:
            return {}
        body = self.rfile.read(length)
        try:
            data = json.loads(body.decode("utf-8"))
            return data if isinstance(data, dict) else {}
        except Exception:
            return {}

    def get_session(self):
        auth = self.headers.get("Authorization", "")
        token = ""
        if auth.startswith("Bearer "):
            token = auth[7:].strip()
        if not token:
            parsed = urlparse(self.path)
            qs = parse_qs(parsed.query)
            token = (qs.get("token") or [""])[0]
        if not token or token not in SESSIONS:
            return None
        sess = SESSIONS[token]
        if datetime.now() > sess["expires"]:
            del SESSIONS[token]
            return None
        return sess

    def require_admin(self):
        sess = self.get_session()
        if not sess:
            self.send_json({"ok": False, "error": "Unauthorized. Please log in."}, 401)
            return None
        return sess

    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path

        if path == "/api/health":
            return self.send_json({"ok": True, "service": "Global India Education Portal", "time": now_iso()})

        if path == "/api/track":
            return self.handle_track(parse_qs(parsed.query))

        if path == "/api/admin/me":
            sess = self.require_admin()
            if not sess:
                return
            return self.send_json({"ok": True, "user": sess["user"], "role": "Admission Counselor"})

        if path == "/api/admin/enquiries":
            sess = self.require_admin()
            if not sess:
                return
            return self.handle_admin_list(parse_qs(parsed.query))

        if path == "/api/admin/export":
            sess = self.require_admin()
            if not sess:
                return
            return self.handle_admin_export(parse_qs(parsed.query))

        m = re.fullmatch(r"/api/admin/enquiries/(\d+)", path)
        if m:
            sess = self.require_admin()
            if not sess:
                return
            return self.handle_admin_detail(int(m.group(1)))

        # Block access to server source & SQLite database files
        normalized = path.lower()
        if normalized.startswith("/data/") or normalized.endswith(".db") or normalized == "/server.py":
            self.send_response(HTTPStatus.FORBIDDEN)
            self.end_headers()
            self.wfile.write(b"Forbidden")
            return

        # Clean route aliases
        if path in ("/enquiry", "/enquiry/"):
            self.path = "/enquiry.html"
        elif path in ("/admin", "/admin/"):
            self.path = "/admin.html"
        elif path == "/":
            self.path = "/index.html"

        return super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path

        if path == "/api/enquiries":
            return self.handle_create_enquiry()
        if path == "/api/admin/login":
            return self.handle_admin_login()
        if path == "/api/admin/logout":
            return self.handle_admin_logout()

        return self.send_json({"ok": False, "error": "Endpoint not found"}, 404)

    def do_PATCH(self):
        parsed = urlparse(self.path)
        m = re.fullmatch(r"/api/admin/enquiries/(\d+)", parsed.path)
        if m:
            sess = self.require_admin()
            if not sess:
                return
            return self.handle_admin_update(int(m.group(1)), sess["user"])
        return self.send_json({"ok": False, "error": "Endpoint not found"}, 404)

    def do_DELETE(self):
        parsed = urlparse(self.path)
        m = re.fullmatch(r"/api/admin/enquiries/(\d+)", parsed.path)
        if m:
            sess = self.require_admin()
            if not sess:
                return
            return self.handle_admin_delete(int(m.group(1)))
        return self.send_json({"ok": False, "error": "Endpoint not found"}, 404)

    def handle_create_enquiry(self):
        data = self.read_json()
        full_name = str(data.get("full_name", "")).strip()[:120]
        gender = str(data.get("gender", "")).strip()[:30]
        raw_phone = str(data.get("phone", "")).strip()[:24]
        phone = normalize_phone(raw_phone)
        email = str(data.get("email", "")).strip()[:160]
        city = str(data.get("city", "")).strip()[:80]
        state = str(data.get("state", "")).strip()[:80]
        qualification = str(data.get("qualification", "")).strip()[:80]
        passing_year = str(data.get("passing_year", "")).strip()[:12]
        percentage = str(data.get("percentage", "")).strip()[:20]
        course = str(data.get("course", "")).strip()[:140]
        study_mode = str(data.get("study_mode", "Regular / On-Campus")).strip()
        preferred_session = str(data.get("preferred_session", "2026-27")).strip()[:30]
        loan_required = 1 if data.get("loan_required") else 0
        placement_info = 1 if data.get("placement_info") else 0
        preferred_contact = str(data.get("preferred_contact", "Phone Call")).strip()[:40]
        preferred_time = str(data.get("preferred_time", "")).strip()[:60]
        message = str(data.get("message", "")).strip()[:1500]
        source = str(data.get("source", "Enquiry Portal")).strip()[:60]

        errors = []
        if len(full_name) < 2:
            errors.append("Please enter your full name.")
        if len(phone) != 10:
            errors.append("Please enter a valid 10-digit mobile number.")
        if email and not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
            errors.append("Please enter a valid email address.")
        if not course:
            errors.append("Please select a course of interest.")
        if study_mode not in VALID_MODES:
            study_mode = "Regular / On-Campus"

        if errors:
            return self.send_json({"ok": False, "error": errors[0], "errors": errors}, 400)

        ts = now_iso()
        conn = get_db()
        try:
            with conn:
                ref_id = generate_ref_id(conn)
                cur = conn.execute(
                    """
                    INSERT INTO enquiries (
                        ref_id, full_name, gender, phone, email, city, state,
                        qualification, passing_year, percentage, course,
                        study_mode, preferred_session, loan_required, placement_info,
                        preferred_contact, preferred_time, message, source,
                        status, counselor_notes, assigned_to, follow_up_date,
                        created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'New', '', 'Admission Team', '', ?, ?)
                    """,
                    (
                        ref_id, full_name, gender, phone, email, city, state,
                        qualification, passing_year, percentage, course,
                        study_mode, preferred_session, loan_required, placement_info,
                        preferred_contact, preferred_time, message, source,
                        ts, ts,
                    ),
                )
                eid = cur.lastrowid
                conn.execute(
                    """
                    INSERT INTO enquiry_timeline (enquiry_id, status, note, actor, created_at)
                    VALUES (?, 'New', ?, 'Student Portal', ?)
                    """,
                    (eid, f"Enquiry received via {source} for {course}.", ts),
                )
                row = conn.execute("SELECT * FROM enquiries WHERE id = ?", (eid,)).fetchone()
        finally:
            conn.close()

        return self.send_json(
            {
                "ok": True,
                "message": "Your enquiry has been submitted! Our counselor will contact you shortly.",
                "enquiry": row_to_dict(row, include_private=False),
            },
            201,
        )

    def handle_track(self, qs: dict):
        ref_id = (qs.get("ref_id") or [""])[0].strip().upper()
        contact = (qs.get("contact") or [""])[0].strip()

        if not ref_id or not contact:
            return self.send_json(
                {"ok": False, "error": "Please enter both your Reference ID and registered phone/email."},
                400,
            )

        norm_phone = normalize_phone(contact)
        contact_lower = contact.lower()

        conn = get_db()
        try:
            row = conn.execute(
                "SELECT * FROM enquiries WHERE UPPER(ref_id) = ?",
                (ref_id,),
            ).fetchone()
            if not row:
                return self.send_json({"ok": False, "error": "No enquiry found with that Reference ID."}, 404)

            phone_match = len(norm_phone) == 10 and normalize_phone(row["phone"]) == norm_phone
            email_match = bool(row["email"]) and row["email"].strip().lower() == contact_lower
            if not (phone_match or email_match):
                return self.send_json(
                    {"ok": False, "error": "The phone number or email does not match this Reference ID."},
                    403,
                )

            timeline_rows = conn.execute(
                "SELECT status, note, actor, created_at FROM enquiry_timeline WHERE enquiry_id = ? ORDER BY id ASC",
                (row["id"],),
            ).fetchall()
            timeline = [dict(t) for t in timeline_rows]
        finally:
            conn.close()

        return self.send_json(
            {
                "ok": True,
                "enquiry": row_to_dict(row, include_private=False),
                "timeline": timeline,
            }
        )

    def handle_admin_login(self):
        data = self.read_json()
        username = str(data.get("username", "")).strip().lower()
        password = str(data.get("password", ""))

        candidate_hash = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), ADMIN_SALT.encode("utf-8"), 100_000
        ).hex()

        if (
            hmac.compare_digest(username, ADMIN_USERNAME.lower())
            and hmac.compare_digest(candidate_hash, ADMIN_PASS_HASH)
        ):
            token = secrets.token_urlsafe(32)
            SESSIONS[token] = {
                "user": "Admission Desk",
                "username": ADMIN_USERNAME,
                "expires": datetime.now() + timedelta(hours=12),
            }
            return self.send_json(
                {
                    "ok": True,
                    "token": token,
                    "user": "Admission Desk",
                    "role": "Admission Counselor",
                }
            )
        return self.send_json({"ok": False, "error": "Invalid email or password."}, 401)

    def handle_admin_logout(self):
        auth = self.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:].strip()
            SESSIONS.pop(token, None)
        return self.send_json({"ok": True})

    def _build_filter_sql(self, qs: dict):
        q = (qs.get("q") or [""])[0].strip()
        status = (qs.get("status") or [""])[0].strip()
        mode = (qs.get("mode") or [""])[0].strip()
        loan = (qs.get("loan") or [""])[0].strip()

        clauses = []
        params = []
        if q:
            like = f"%{q}%"
            clauses.append(
                "(ref_id LIKE ? OR full_name LIKE ? OR phone LIKE ? OR email LIKE ? OR course LIKE ? OR city LIKE ? OR state LIKE ?)"
            )
            params.extend([like] * 7)
        if status and status != "All":
            clauses.append("status = ?")
            params.append(status)
        if mode and mode != "All":
            clauses.append("study_mode = ?")
            params.append(mode)
        if loan == "1":
            clauses.append("loan_required = 1")

        where_sql = ("WHERE " + " AND ".join(clauses)) if clauses else ""
        return where_sql, params

    def handle_admin_list(self, qs: dict):
        where_sql, params = self._build_filter_sql(qs)
        conn = get_db()
        try:
            rows = conn.execute(
                f"SELECT * FROM enquiries {where_sql} ORDER BY id DESC",
                params,
            ).fetchall()
            all_rows = conn.execute("SELECT status, study_mode, loan_required, created_at FROM enquiries").fetchall()
        finally:
            conn.close()

        today = datetime.now().strftime("%Y-%m-%d")
        stats = {
            "total": len(all_rows),
            "new": sum(1 for r in all_rows if r["status"] == "New"),
            "scheduled": sum(1 for r in all_rows if r["status"] == "Counseling Scheduled"),
            "pending_docs": sum(1 for r in all_rows if r["status"] == "Documents Pending"),
            "confirmed": sum(1 for r in all_rows if r["status"] == "Admission Confirmed"),
            "online": sum(1 for r in all_rows if r["study_mode"] == "Online Degree"),
            "loan": sum(1 for r in all_rows if r["loan_required"]),
            "today": sum(1 for r in all_rows if (r["created_at"] or "").startswith(today)),
        }

        return self.send_json(
            {
                "ok": True,
                "stats": stats,
                "statuses": VALID_STATUSES,
                "enquiries": [row_to_dict(r, include_private=True) for r in rows],
            }
        )

    def handle_admin_detail(self, enquiry_id: int):
        conn = get_db()
        try:
            row = conn.execute("SELECT * FROM enquiries WHERE id = ?", (enquiry_id,)).fetchone()
            if not row:
                return self.send_json({"ok": False, "error": "Enquiry not found"}, 404)
            t_rows = conn.execute(
                "SELECT id, status, note, actor, created_at FROM enquiry_timeline WHERE enquiry_id = ? ORDER BY id ASC",
                (enquiry_id,),
            ).fetchall()
        finally:
            conn.close()
        return self.send_json(
            {
                "ok": True,
                "enquiry": row_to_dict(row, include_private=True),
                "timeline": [dict(t) for t in t_rows],
            }
        )

    def handle_admin_update(self, enquiry_id: int, actor: str):
        data = self.read_json()
        conn = get_db()
        try:
            existing = conn.execute("SELECT * FROM enquiries WHERE id = ?", (enquiry_id,)).fetchone()
            if not existing:
                return self.send_json({"ok": False, "error": "Enquiry not found"}, 404)

            new_status = str(data.get("status", existing["status"])).strip()
            if new_status not in VALID_STATUSES:
                return self.send_json({"ok": False, "error": "Invalid status value"}, 400)

            counselor_notes = str(data.get("counselor_notes", existing["counselor_notes"] or "")).strip()[:2000]
            assigned_to = str(data.get("assigned_to", existing["assigned_to"] or "Admission Team")).strip()[:80]
            follow_up_date = str(data.get("follow_up_date", existing["follow_up_date"] or "")).strip()[:20]
            timeline_note = str(data.get("timeline_note", "")).strip()[:500]
            ts = now_iso()

            with conn:
                conn.execute(
                    """
                    UPDATE enquiries
                    SET status = ?, counselor_notes = ?, assigned_to = ?, follow_up_date = ?, updated_at = ?
                    WHERE id = ?
                    """,
                    (new_status, counselor_notes, assigned_to, follow_up_date, ts, enquiry_id),
                )

                note_to_log = timeline_note
                if not note_to_log and new_status != existing["status"]:
                    note_to_log = f"Status updated from {existing['status']} to {new_status}."
                elif not note_to_log and counselor_notes != (existing["counselor_notes"] or ""):
                    note_to_log = "Counselor notes updated."

                if note_to_log:
                    conn.execute(
                        """
                        INSERT INTO enquiry_timeline (enquiry_id, status, note, actor, created_at)
                        VALUES (?, ?, ?, ?, ?)
                        """,
                        (enquiry_id, new_status, note_to_log, actor, ts),
                    )

                updated = conn.execute("SELECT * FROM enquiries WHERE id = ?", (enquiry_id,)).fetchone()
                t_rows = conn.execute(
                    "SELECT id, status, note, actor, created_at FROM enquiry_timeline WHERE enquiry_id = ? ORDER BY id ASC",
                    (enquiry_id,),
                ).fetchall()
        finally:
            conn.close()

        return self.send_json(
            {
                "ok": True,
                "enquiry": row_to_dict(updated, include_private=True),
                "timeline": [dict(t) for t in t_rows],
            }
        )

    def handle_admin_delete(self, enquiry_id: int):
        conn = get_db()
        try:
            with conn:
                conn.execute("DELETE FROM enquiry_timeline WHERE enquiry_id = ?", (enquiry_id,))
                cur = conn.execute("DELETE FROM enquiries WHERE id = ?", (enquiry_id,))
                if cur.rowcount == 0:
                    return self.send_json({"ok": False, "error": "Enquiry not found"}, 404)
        finally:
            conn.close()
        return self.send_json({"ok": True})

    def handle_admin_export(self, qs: dict):
        where_sql, params = self._build_filter_sql(qs)
        conn = get_db()
        try:
            rows = conn.execute(
                f"SELECT * FROM enquiries {where_sql} ORDER BY id DESC",
                params,
            ).fetchall()
        finally:
            conn.close()

        buf = io.StringIO()
        writer = csv.writer(buf)
        writer.writerow([
            "Ref ID", "Full Name", "Gender", "Phone", "Email", "City", "State",
            "Qualification", "Passing Year", "Score", "Course", "Study Mode",
            "Session", "Loan Required", "Placement Info", "Preferred Contact",
            "Preferred Time", "Status", "Assigned To", "Follow-Up Date",
            "Counselor Notes", "Message", "Source", "Created At", "Updated At",
        ])
        for r in rows:
            writer.writerow([
                r["ref_id"], r["full_name"], (r["gender"] if "gender" in r.keys() else ""), r["phone"], r["email"], r["city"], r["state"],
                r["qualification"], r["passing_year"], r["percentage"], r["course"], r["study_mode"],
                r["preferred_session"], "Yes" if r["loan_required"] else "No",
                "Yes" if r["placement_info"] else "No", r["preferred_contact"],
                r["preferred_time"], r["status"], r["assigned_to"], r["follow_up_date"],
                r["counselor_notes"], r["message"], r["source"], r["created_at"], r["updated_at"],
            ])

        payload = buf.getvalue().encode("utf-8-sig")
        self.send_response(200)
        self.send_header("Content-Type", "text/csv; charset=utf-8")
        self.send_header(
            "Content-Disposition",
            f'attachment; filename="gie-enquiries-{datetime.now().strftime("%Y%m%d")}.csv"',
        )
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)


def main():
    init_db()
    mimetypes.add_type("application/javascript", ".js")
    mimetypes.add_type("text/css", ".css")
    server = ThreadingHTTPServer(("0.0.0.0", PORT), GIEHandler)
    print("=" * 60)
    print("  GLOBAL INDIA EDUCATION — Website & Enquiry Portal")
    print("=" * 60)
    print(f"  Website:        http://localhost:{PORT}/")
    print(f"  Enquiry Portal: http://localhost:{PORT}/enquiry.html")
    print(f"  Admin Portal:   http://localhost:{PORT}/admin.html")
    print(f"  Admin Email:    {ADMIN_USERNAME}")
    print(f"  Admin Password: {ADMIN_PASSWORD}")
    print(f"  SQLite DB:      {DB_PATH}")
    print("=" * 60)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down server...")
        server.server_close()


if __name__ == "__main__":
    main()

