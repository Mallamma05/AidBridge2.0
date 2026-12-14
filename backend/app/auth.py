"""Accounts: register, login, logout, and each person's saved dashboard data.

Uses only the Python standard library (sqlite3 + hashlib), so there is nothing new to install.
- Passwords are never stored. Only a salted PBKDF2-SHA256 hash is kept.
- A login gives a random token. Only a hash of the token is stored, and it expires after 30 days.
- Each user's dashboard data (profile, saved schemes, tracker, history) is stored as JSON.
"""
import hashlib
import hmac
import json
import re
import secrets
import sqlite3
import time
from contextlib import closing
from pathlib import Path

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field

from .config import env

DB_PATH = Path(env("AIDBRIDGE_DB") or Path(__file__).resolve().parent.parent / "aidbridge.db")
SESSION_DAYS = 30
EMAIL_RE = re.compile(r"^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$")
router = APIRouter(prefix="/api")
_FAILS = {}  # email -> recent failed login times (slows down password guessing)


def db():
    con = sqlite3.connect(DB_PATH, timeout=10)
    con.row_factory = sqlite3.Row
    return con


def init_db():
    with closing(db()) as con, con:
        con.execute("""CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL,
            salt TEXT NOT NULL, pw_hash TEXT NOT NULL, data TEXT NOT NULL DEFAULT '{}', created REAL NOT NULL)""")
        con.execute("""CREATE TABLE IF NOT EXISTS sessions (
            token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL, expires REAL NOT NULL)""")


init_db()


def _hash(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 200_000).hex()


def _token_hash(token):
    return hashlib.sha256(token.encode()).hexdigest()


def _new_session(con, user_id):
    token = secrets.token_urlsafe(32)
    con.execute("DELETE FROM sessions WHERE expires < ?", (time.time(),))
    con.execute("INSERT INTO sessions VALUES (?,?,?)", (_token_hash(token), user_id, time.time() + SESSION_DAYS * 86400))
    return token


def _user_json(row):
    return {"id": row["id"], "name": row["name"], "email": row["email"]}


def _data(row):
    try:
        d = json.loads(row["data"] or "{}")
    except ValueError:
        d = {}
    return {"profile": d.get("profile"), "saved": d.get("saved") or {}, "tracker": d.get("tracker") or {}, "history": d.get("history") or []}


def current_user(authorization: str = Header(default="")):
    """FastAPI dependency: the logged-in user's row, or a 401."""
    token = authorization.removeprefix("Bearer ").strip()
    if token:
        with closing(db()) as con:
            row = con.execute("""SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
                                 WHERE s.token_hash = ? AND s.expires > ?""", (_token_hash(token), time.time())).fetchone()
        if row:
            return row
    raise HTTPException(401, "not_logged_in")


def load_data(user):
    return _data(user)


class RegisterIn(BaseModel):
    name: str = Field(default="", max_length=60)
    email: str = Field(max_length=120)
    password: str = Field(max_length=200)


class LoginIn(BaseModel):
    email: str = Field(max_length=120)
    password: str = Field(max_length=200)


class DataIn(BaseModel):
    profile: dict | None = None
    saved: dict = {}
    tracker: dict = {}
    history: list = []


@router.post("/auth/register")
def register(b: RegisterIn):
    email = b.email.strip().lower()
    if not EMAIL_RE.match(email):
        raise HTTPException(400, "bad_email")
    if len(b.password) < 8:
        raise HTTPException(400, "weak_password")
    salt = secrets.token_hex(16)
    name = b.name.strip() or email.split("@")[0]
    try:
        with closing(db()) as con, con:
            cur = con.execute("INSERT INTO users (email,name,salt,pw_hash,created) VALUES (?,?,?,?,?)",
                              (email, name, salt, _hash(b.password, salt), time.time()))
            token = _new_session(con, cur.lastrowid)
            row = con.execute("SELECT * FROM users WHERE id=?", (cur.lastrowid,)).fetchone()
    except sqlite3.IntegrityError:
        raise HTTPException(409, "email_exists")
    return {"token": token, "user": _user_json(row), "data": _data(row)}


@router.post("/auth/login")
def login(b: LoginIn):
    email = b.email.strip().lower()
    recent = [t for t in _FAILS.get(email, []) if t > time.time() - 600]
    if len(recent) >= 5:
        raise HTTPException(429, "rate_limited")
    with closing(db()) as con, con:
        row = con.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
        # Always do the hashing work, so a wrong email and a wrong password take the same time.
        ok = hmac.compare_digest(_hash(b.password, row["salt"] if row else "00" * 16), row["pw_hash"] if row else "x")
        if not (row and ok):
            _FAILS[email] = recent + [time.time()]
            raise HTTPException(401, "bad_credentials")
        _FAILS.pop(email, None)
        token = _new_session(con, row["id"])
    return {"token": token, "user": _user_json(row), "data": _data(row)}


@router.post("/auth/logout")
def logout(authorization: str = Header(default="")):
    token = authorization.removeprefix("Bearer ").strip()
    if token:
        with closing(db()) as con, con:
            con.execute("DELETE FROM sessions WHERE token_hash=?", (_token_hash(token),))
    return {"ok": True}


@router.get("/me")
def me(user=Depends(current_user)):
    return {"user": _user_json(user), "data": _data(user)}


@router.put("/me/data")
def save_data(b: DataIn, user=Depends(current_user)):
    blob = json.dumps(b.model_dump(), ensure_ascii=False)
    if len(blob) > 1_500_000 or len(b.saved) > 300 or len(b.tracker) > 300:
        raise HTTPException(413, "too_much_data")
    with closing(db()) as con, con:
        con.execute("UPDATE users SET data=? WHERE id=?", (blob, user["id"]))
    return {"ok": True}


@router.delete("/me")
def delete_account(user=Depends(current_user)):
    with closing(db()) as con, con:
        con.execute("DELETE FROM sessions WHERE user_id=?", (user["id"],))
        con.execute("DELETE FROM users WHERE id=?", (user["id"],))
    return {"ok": True}