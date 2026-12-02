from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import sqlite3
import time
from pathlib import Path
from typing import Any, Literal, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

BASE_DIR = Path(__file__).resolve().parents[1]
DB_PATH = Path(os.getenv("STOCKSWAP_DB_PATH", str(BASE_DIR / "stockswap.db")))

AUTH_SECRET_KEY = os.getenv(
    "AUTH_SECRET_KEY", "dev-only-change-in-production-stockswap-secret"
)
TOKEN_TTL_SECONDS = int(os.getenv("TOKEN_TTL_SECONDS", "86400"))

DEFAULT_UPI_ID = "kushwaha36@ptyes"
DEFAULT_PAYEE_NAME = "Himanshu Kushwaha"
DEFAULT_QR_PATH = "/himanshu-paytm-qr.jpg"

raw_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173",
)
allowed_origins = [o.strip() for o in raw_origins.split(",") if o.strip()]

app = FastAPI(title="StockSwap B2B API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


def get_conn() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def _hash_password(password: str, salt_hex: Optional[str] = None) -> str:
    salt = bytes.fromhex(salt_hex) if salt_hex else os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 120_000)
    return f"{salt.hex()}${dk.hex()}"


def _verify_password(password: str, stored_hash: str) -> bool:
    if "$" not in stored_hash:
        return False
    salt_hex, digest_hex = stored_hash.split("$", 1)
    computed = _hash_password(password, salt_hex).split("$", 1)[1]
    return hmac.compare_digest(computed, digest_hex)


def _sign_token(payload: dict[str, Any]) -> str:
    body = base64.urlsafe_b64encode(
        json.dumps(payload, separators=(",", ":")).encode("utf-8")
    ).decode("ascii")
    sig = hmac.new(
        AUTH_SECRET_KEY.encode("utf-8"),
        body.encode("ascii"),
        hashlib.sha256,
    ).digest()
    sig_b64 = base64.urlsafe_b64encode(sig).decode("ascii")
    return f"{body}.{sig_b64}"


def _decode_token(token: str) -> dict[str, Any]:
    if "." not in token:
        raise HTTPException(status_code=401, detail="Invalid token format.")
    body, sig_b64 = token.split(".", 1)
    expected_sig = hmac.new(
        AUTH_SECRET_KEY.encode("utf-8"),
        body.encode("ascii"),
        hashlib.sha256,
    ).digest()
    try:
        actual_sig = base64.urlsafe_b64decode(sig_b64.encode("ascii"))
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Invalid token signature.") from exc

    if not hmac.compare_digest(expected_sig, actual_sig):
        raise HTTPException(status_code=401, detail="Token signature mismatch.")

    try:
        padded = body + "=" * (-len(body) % 4)
        payload = json.loads(
            base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8")
        )
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Malformed token payload.") from exc

    exp = payload.get("exp")
    if not isinstance(exp, (int, float)) or time.time() > float(exp):
        raise HTTPException(status_code=401, detail="Token expired.")
    return payload


def _ensure_column(
    conn: sqlite3.Connection, table: str, column: str, col_def: str
) -> None:
    cols = {
        row["name"]
        for row in conn.execute(f"PRAGMA table_info({table})").fetchall()
    }
    if column not in cols:
        conn.execute(f"ALTER TABLE {table} ADD COLUMN {column} {col_def}")


def init_db() -> None:
    with get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'buyer',
                city TEXT NOT NULL DEFAULT 'Greater Noida',
                created_at INTEGER NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS listings (
                id TEXT PRIMARY KEY,
                seller_id TEXT,
                seller_name TEXT NOT NULL DEFAULT 'Himanshu Kushwaha',
                item_type TEXT NOT NULL DEFAULT 'MEDICINE',
                name TEXT NOT NULL,
                code_or_batch TEXT NOT NULL DEFAULT 'BATCH-01',
                mfg_company TEXT NOT NULL DEFAULT 'StockSwap Verified',
                expiry_date TEXT NOT NULL DEFAULT '2027-06-30',
                days_to_expiry INTEGER,
                city TEXT NOT NULL DEFAULT 'Greater Noida',
                qty INTEGER NOT NULL DEFAULT 1,
                rate REAL NOT NULL DEFAULT 100,
                details TEXT NOT NULL DEFAULT '',
                uses TEXT NOT NULL DEFAULT '',
                cold_chain INTEGER NOT NULL DEFAULT 0,
                seller_upi_id TEXT NOT NULL DEFAULT 'kushwaha36@ptyes',
                seller_qr_url TEXT NOT NULL DEFAULT '/himanshu-paytm-qr.jpg',
                created_at INTEGER NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS orders (
                id TEXT PRIMARY KEY,
                buyer_id TEXT,
                item_id TEXT NOT NULL,
                item_name TEXT NOT NULL,
                qty INTEGER NOT NULL DEFAULT 1,
                total_amount REAL NOT NULL DEFAULT 0,
                paid_amount REAL NOT NULL DEFAULT 0,
                balance_due REAL NOT NULL DEFAULT 0,
                payment_plan TEXT NOT NULL DEFAULT 'ADVANCE_40_DELIVERY_60',
                payment_status TEXT NOT NULL DEFAULT 'ADVANCE_PAID_60_DUE',
                upi_id TEXT NOT NULL DEFAULT 'kushwaha36@ptyes',
                upi_app TEXT NOT NULL DEFAULT 'paytm',
                utr_ref TEXT NOT NULL DEFAULT '',
                otp TEXT NOT NULL DEFAULT '4829',
                recipient_name TEXT NOT NULL DEFAULT '',
                phone TEXT NOT NULL DEFAULT '',
                delivery_address TEXT NOT NULL DEFAULT '',
                idempotency_key TEXT UNIQUE,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
            )
            """
        )

        _ensure_column(conn, "listings", "seller_id", "TEXT")
        _ensure_column(conn, "orders", "buyer_id", "TEXT")
        _ensure_column(conn, "orders", "balance_due", "REAL NOT NULL DEFAULT 0")
        _ensure_column(
            conn,
            "orders",
            "payment_status",
            "TEXT NOT NULL DEFAULT 'ADVANCE_PAID_60_DUE'",
        )
        _ensure_column(conn, "orders", "utr_ref", "TEXT NOT NULL DEFAULT ''")
        _ensure_column(conn, "orders", "idempotency_key", "TEXT")
        _ensure_column(conn, "orders", "updated_at", "INTEGER NOT NULL DEFAULT 0")

        # Seed default demo users once if not present
        now_ts = int(time.time())
        seed_users = [
            (
                "USR-BUYER-1",
                "Demo Buyer",
                "buyer@stockswap.in",
                _hash_password("Buyer@123"),
                "buyer",
                "Greater Noida",
                now_ts,
            ),
            (
                "USR-SELLER-1",
                "Himanshu Kushwaha",
                "seller@stockswap.in",
                _hash_password("Seller@123"),
                "seller",
                "Greater Noida",
                now_ts,
            ),
        ]
        for u in seed_users:
            conn.execute(
                """
                INSERT OR IGNORE INTO users
                (id, name, email, password_hash, role, city, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                u,
            )

        count_row = conn.execute("SELECT COUNT(*) AS cnt FROM listings").fetchone()
        if count_row and int(count_row["cnt"]) == 0:
            seed_listings = [
                (
                    "MED-101",
                    "USR-SELLER-1",
                    DEFAULT_PAYEE_NAME,
                    "MEDICINE",
                    "Cefotaxime Sodium Injection 1g",
                    "CTX-2608A",
                    "Apex Pharma Labs",
                    "2027-02-15",
                    42,
                    "Greater Noida",
                    180,
                    64.0,
                    "Third-generation cephalosporin antibiotic vial · Cold chain 2°C–8°C",
                    "Severe bacterial infections, respiratory & surgical prophylaxis",
                    1,
                    DEFAULT_UPI_ID,
                    DEFAULT_QR_PATH,
                    now_ts,
                ),
                (
                    "MED-102",
                    "USR-SELLER-1",
                    DEFAULT_PAYEE_NAME,
                    "MEDICINE",
                    "Pantoprazole IV 40mg + Domperidone",
                    "PNT-2609B",
                    "CureWell Formulations",
                    "2027-01-20",
                    24,
                    "Prayagraj",
                    320,
                    38.0,
                    "Intravenous proton pump inhibitor & antiemetic combo",
                    "Acute acid reflux, ICU gastroprotection, nausea control",
                    0,
                    DEFAULT_UPI_ID,
                    DEFAULT_QR_PATH,
                    now_ts,
                ),
                (
                    "INST-201",
                    "USR-SELLER-1",
                    DEFAULT_PAYEE_NAME,
                    "INSTRUMENT",
                    "Portable Pulse Oximeter & Patient Monitor",
                    "MED-OX-902",
                    "BioPulse Devices",
                    "N/A",
                    None,
                    "Greater Noida",
                    14,
                    4850.0,
                    "SpO2 + PR + perfusion index clinical monitor with rechargeable battery",
                    "Ward monitoring, ambulance & emergency triage",
                    0,
                    DEFAULT_UPI_ID,
                    DEFAULT_QR_PATH,
                    now_ts,
                ),
                (
                    "BLD-301",
                    "USR-SELLER-1",
                    DEFAULT_PAYEE_NAME,
                    "BLOOD",
                    "O+ Packed Red Blood Cells (350ml)",
                    "BLD-OP-350",
                    "NCR Regional Blood Bank",
                    "2027-01-05",
                    18,
                    "Greater Noida",
                    12,
                    1450.0,
                    "Screened PRBC unit · Within 30–40 km dispatch zone · Pickup/Drop OTP",
                    "Trauma, surgical blood loss, acute anemia",
                    1,
                    DEFAULT_UPI_ID,
                    DEFAULT_QR_PATH,
                    now_ts,
                ),
            ]
            for row in seed_listings:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO listings
                    (id, seller_id, seller_name, item_type, name, code_or_batch,
                     mfg_company, expiry_date, days_to_expiry, city, qty, rate,
                     details, uses, cold_chain, seller_upi_id, seller_qr_url, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    row,
                )


init_db()


def get_current_user(
    authorization: Optional[str] = Header(default=None),
) -> dict[str, Any]:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(
            status_code=401,
            detail="Missing or invalid Bearer token.",
        )
    token = authorization.split(" ", 1)[1].strip()
    claims = _decode_token(token)
    user_id = str(claims.get("sub") or "")
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid token subject.")

    with get_conn() as conn:
        user = conn.execute(
            "SELECT id, name, email, role, city FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()
    if not user:
        raise HTTPException(status_code=401, detail="User not found.")

    return {
        "id": user["id"],
        "name": user["name"],
        "email": user["email"],
        "role": user["role"],
        "city": user["city"],
    }


def require_role(*allowed_roles: str):
    def _dep(current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
        if current_user.get("role") not in allowed_roles:
            raise HTTPException(
                status_code=403,
                detail=f"Role '{current_user.get('role')}' is not authorized for this action.",
            )
        return current_user

    return _dep


class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: str = Field(min_length=3, max_length=160)
    password: str = Field(min_length=4, max_length=128)
    role: Literal["buyer", "seller"] = "buyer"
    city: str = "Greater Noida"


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=160)
    password: str = Field(min_length=1, max_length=128)


class ListingInput(BaseModel):
    id: Optional[str] = None
    item_type: str = "MEDICINE"
    name: str = Field(min_length=1, max_length=200)
    code_or_batch: str = "BATCH-01"
    mfg_company: str = "StockSwap Verified"
    expiry_date: str = "2027-06-30"
    days_to_expiry: Optional[int] = 45
    city: str = "Greater Noida"
    qty: int = Field(ge=0, default=1)
    rate: float = Field(ge=0, default=100)
    details: str = ""
    uses: str = ""
    cold_chain: bool = False


class OrderCreateInput(BaseModel):
    item_id: str = "MED-101"
    item_name: str = Field(min_length=1, max_length=500)
    qty: int = Field(ge=1, default=1)
    total_amount: float = Field(ge=0)
    payment_plan: Literal["FULL_100", "ADVANCE_40_DELIVERY_60"] = (
        "ADVANCE_40_DELIVERY_60"
    )
    upi_id: str = DEFAULT_UPI_ID
    upi_app: str = "paytm"
    utr_ref: str = ""
    otp: str = "4829"
    recipient_name: str = ""
    phone: str = ""
    delivery_address: str = ""
    idempotency_key: Optional[str] = None


class SettleBalanceInput(BaseModel):
    otp: str = Field(min_length=1, max_length=20)
    utr_ref: str = ""


def _compute_payment_split(
    total_amount: float, plan: Literal["FULL_100", "ADVANCE_40_DELIVERY_60"]
) -> tuple[float, float, str]:
    total = round(float(total_amount), 2)
    if plan == "ADVANCE_40_DELIVERY_60":
        paid_now = round(total * 0.4, 2)
        balance_due = round(total - paid_now, 2)
        status = "ADVANCE_PAID_60_DUE" if balance_due > 0 else "PAID_IN_FULL"
        return paid_now, balance_due, status
    return total, 0.0, "PAID_IN_FULL"


def _issue_session(user_row: dict[str, Any]) -> dict[str, Any]:
    now_ts = int(time.time())
    token = _sign_token(
        {
            "sub": user_row["id"],
            "role": user_row["role"],
            "iat": now_ts,
            "exp": now_ts + TOKEN_TTL_SECONDS,
        }
    )
    return {
        "access_token": token,
        "token_type": "bearer",
        "user": {
            "id": user_row["id"],
            "name": user_row["name"],
            "email": user_row["email"],
            "role": user_row["role"],
            "city": user_row["city"],
        },
    }


@app.get("/health")
def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "service": "stockswap-b2b",
        "db": str(DB_PATH),
    }


@app.post("/api/auth/register")
def register(req: RegisterRequest) -> dict[str, Any]:
    email_norm = req.email.strip().lower()
    now_ts = int(time.time())
    user_id = f"USR-{int(time.time() * 1000)}"
    pw_hash = _hash_password(req.password)

    with get_conn() as conn:
        existing = conn.execute(
            "SELECT id FROM users WHERE email = ?", (email_norm,)
        ).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="Email already registered.")

        conn.execute(
            """
            INSERT INTO users (id, name, email, password_hash, role, city, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                user_id,
                req.name.strip(),
                email_norm,
                pw_hash,
                req.role,
                req.city.strip() or "Greater Noida",
                now_ts,
            ),
        )
        row = conn.execute(
            "SELECT id, name, email, role, city FROM users WHERE id = ?",
            (user_id,),
        ).fetchone()

    assert row is not None
    return _issue_session(dict(row))


@app.post("/api/auth/login")
def login(req: LoginRequest) -> dict[str, Any]:
    email_norm = req.email.strip().lower()
    with get_conn() as conn:
        row = conn.execute(
            "SELECT id, name, email, password_hash, role, city FROM users WHERE email = ?",
            (email_norm,),
        ).fetchone()

    if not row or not _verify_password(req.password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    return _issue_session(dict(row))


@app.get("/api/listings")
def get_listings(
    q: str = Query(default=""),
    city: str = Query(default=""),
) -> dict[str, Any]:
    q_norm = q.strip().lower()
    c_norm = city.strip().lower()

    with get_conn() as conn:
        rows = conn.execute(
            "SELECT * FROM listings ORDER BY created_at DESC, rowid DESC"
        ).fetchall()

    items: list[dict[str, Any]] = []
    for r in rows:
        item = dict(r)
        item["cold_chain"] = bool(item.get("cold_chain"))
        if c_norm and c_norm not in str(item.get("city") or "").lower():
            continue
        if q_norm:
            hay = " ".join(
                str(item.get(k) or "")
                for k in ("name", "uses", "details", "code_or_batch", "mfg_company")
            ).lower()
            if q_norm not in hay:
                continue
        items.append(item)

    return {"items": items, "count": len(items)}


@app.post("/api/listings")
def create_or_update_listing(
    payload: ListingInput,
    current_user: dict[str, Any] = Depends(require_role("seller")),
) -> dict[str, Any]:
    now_ts = int(time.time())
    listing_id = (payload.id or "").strip() or f"LST-{int(time.time() * 1000) % 100000}"

    with get_conn() as conn:
        existing = conn.execute(
            "SELECT id, seller_id, created_at FROM listings WHERE id = ?",
            (listing_id,),
        ).fetchone()
        if existing and existing["seller_id"] and existing["seller_id"] != current_user["id"]:
            raise HTTPException(
                status_code=403,
                detail="Cannot modify another seller's listing.",
            )

        created_at = int(existing["created_at"]) if existing else now_ts
        conn.execute(
            """
            INSERT INTO listings (
                id, seller_id, seller_name, item_type, name, code_or_batch,
                mfg_company, expiry_date, days_to_expiry, city, qty, rate,
                details, uses, cold_chain, seller_upi_id, seller_qr_url, created_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                item_type=excluded.item_type,
                name=excluded.name,
                code_or_batch=excluded.code_or_batch,
                mfg_company=excluded.mfg_company,
                expiry_date=excluded.expiry_date,
                days_to_expiry=excluded.days_to_expiry,
                city=excluded.city,
                qty=excluded.qty,
                rate=excluded.rate,
                details=excluded.details,
                uses=excluded.uses,
                cold_chain=excluded.cold_chain
            """,
            (
                listing_id,
                current_user["id"],
                current_user["name"],
                payload.item_type.upper(),
                payload.name.strip(),
                payload.code_or_batch.strip() or "BATCH-01",
                payload.mfg_company.strip() or "StockSwap Verified",
                payload.expiry_date.strip() or "2027-06-30",
                payload.days_to_expiry,
                payload.city.strip() or "Greater Noida",
                int(payload.qty),
                float(payload.rate),
                payload.details.strip(),
                payload.uses.strip(),
                1 if payload.cold_chain else 0,
                DEFAULT_UPI_ID,
                DEFAULT_QR_PATH,
                created_at,
            ),
        )
        saved = conn.execute(
            "SELECT * FROM listings WHERE id = ?", (listing_id,)
        ).fetchone()

    assert saved is not None
    item = dict(saved)
    item["cold_chain"] = bool(item.get("cold_chain"))
    return {"item": item, "status": "saved"}


@app.delete("/api/listings/{listing_id}")
def delete_listing(
    listing_id: str,
    current_user: dict[str, Any] = Depends(require_role("seller")),
) -> dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT id, seller_id FROM listings WHERE id = ?", (listing_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Listing not found.")
        if row["seller_id"] and row["seller_id"] != current_user["id"]:
            raise HTTPException(
                status_code=403,
                detail="Cannot delete another seller's listing.",
            )
        conn.execute("DELETE FROM listings WHERE id = ?", (listing_id,))
    return {"deleted": True, "id": listing_id}


@app.post("/api/orders")
def create_order(
    payload: OrderCreateInput,
    current_user: dict[str, Any] = Depends(require_role("buyer")),
    x_idempotency_key: Optional[str] = Header(default=None),
) -> dict[str, Any]:
    idem_key = (x_idempotency_key or payload.idempotency_key or "").strip() or None
    now_ts = int(time.time())

    with get_conn() as conn:
        if idem_key:
            dup = conn.execute(
                "SELECT * FROM orders WHERE idempotency_key = ?", (idem_key,)
            ).fetchone()
            if dup:
                return {"order": dict(dup), "status": "idempotent_replay"}

        paid_now, balance_due, payment_status = _compute_payment_split(
            payload.total_amount, payload.payment_plan
        )
        order_id = f"ORD-{int(time.time() * 1000) % 1000000}"

        conn.execute(
            """
            INSERT INTO orders (
                id, buyer_id, item_id, item_name, qty, total_amount, paid_amount,
                balance_due, payment_plan, payment_status, upi_id, upi_app,
                utr_ref, otp, recipient_name, phone, delivery_address,
                idempotency_key, created_at, updated_at
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                order_id,
                current_user["id"],
                payload.item_id,
                payload.item_name.strip(),
                int(payload.qty),
                round(float(payload.total_amount), 2),
                paid_now,
                balance_due,
                payload.payment_plan,
                payment_status,
                payload.upi_id.strip() or DEFAULT_UPI_ID,
                payload.upi_app.strip() or "paytm",
                payload.utr_ref.strip(),
                payload.otp.strip() or "4829",
                payload.recipient_name.strip() or current_user["name"],
                payload.phone.strip(),
                payload.delivery_address.strip(),
                idem_key,
                now_ts,
                now_ts,
            ),
        )
        saved = conn.execute(
            "SELECT * FROM orders WHERE id = ?", (order_id,)
        ).fetchone()

    assert saved is not None
    return {"order": dict(saved), "status": "created"}


@app.get("/api/orders")
def list_orders(
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    with get_conn() as conn:
        if current_user.get("role") == "seller":
            rows = conn.execute(
                "SELECT * FROM orders ORDER BY created_at DESC, rowid DESC"
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM orders WHERE buyer_id = ? ORDER BY created_at DESC, rowid DESC",
                (current_user["id"],),
            ).fetchall()

    orders = [dict(r) for r in rows]
    return {"orders": orders, "count": len(orders)}


@app.post("/api/orders/{order_id}/settle-balance")
def settle_order_balance(
    order_id: str,
    req: SettleBalanceInput,
    current_user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM orders WHERE id = ?", (order_id,)
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Order not found.")

        is_owner = row["buyer_id"] == current_user["id"]
        is_seller = current_user.get("role") == "seller"
        if not (is_owner or is_seller):
            raise HTTPException(status_code=403, detail="Not allowed to settle this order.")

        if req.otp.strip() != str(row["otp"]).strip():
            raise HTTPException(status_code=400, detail="Invalid pickup/drop OTP.")

        total = round(float(row["total_amount"]), 2)
        next_utr = req.utr_ref.strip() or str(row["utr_ref"] or "")
        now_ts = int(time.time())

        conn.execute(
            """
            UPDATE orders
            SET paid_amount = ?,
                balance_due = 0.0,
                payment_status = 'DELIVERED_SETTLED',
                utr_ref = ?,
                updated_at = ?
            WHERE id = ?
            """,
            (total, next_utr, now_ts, order_id),
        )
        updated = conn.execute(
            "SELECT * FROM orders WHERE id = ?", (order_id,)
        ).fetchone()

    assert updated is not None
    return {"order": dict(updated), "status": "settled"}