from __future__ import annotations

import importlib
import json
import os
import sqlite3
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

try:
    from dotenv import load_dotenv  # type: ignore

    app_dir = Path(__file__).resolve().parent
    load_dotenv(app_dir / ".env", override=True)
    load_dotenv(app_dir.parent / ".env", override=False)
except Exception:
    pass


def _try_import(module_name: str) -> Any:
    for candidate in (module_name, f"app.{module_name}"):
        try:
            return importlib.import_module(candidate)
        except Exception:
            continue
    return None


extra_features_mod = _try_import("extra_features")
delete_route_mod = _try_import("delete_route")

app = FastAPI(
    title="StockSwap B2B API",
    version="1.1.0",
    description="B2B medical deadstock exchange, 30-40km blood dispatch, UPI/40% advance & AI copilot",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DEFAULT_UPI_ID = "kushwaha36@ptyes"
DEFAULT_PAYEE_NAME = "Himanshu Kushwaha"
DEFAULT_QR_PATH = "/himanshu-paytm-qr.jpg"
DB_PATH = Path(__file__).resolve().parent.parent / "stockswap.db"

SEED_LISTINGS: List[Dict[str, Any]] = [
    {
        "id": "MED-101",
        "item_type": "MEDICINE",
        "name": "Cefotaxime Sodium Injection 1g",
        "code_or_batch": "CTX-2608A",
        "mfg_company": "Apex Pharma Labs",
        "expiry_date": "2027-02-15",
        "days_to_expiry": 42,
        "city": "Greater Noida",
        "qty": 180,
        "rate": 64,
        "details": "Third-generation cephalosporin antibiotic vial · Cold chain 2°C–8°C",
        "uses": "Severe bacterial infections, respiratory & surgical prophylaxis",
        "cold_chain": True,
        "seller_name": DEFAULT_PAYEE_NAME,
        "seller_upi_id": DEFAULT_UPI_ID,
        "seller_qr_url": DEFAULT_QR_PATH,
    },
    {
        "id": "MED-102",
        "item_type": "MEDICINE",
        "name": "Pantoprazole IV 40mg + Domperidone",
        "code_or_batch": "PNT-2609B",
        "mfg_company": "CureWell Formulations",
        "expiry_date": "2027-01-20",
        "days_to_expiry": 24,
        "city": "Prayagraj",
        "qty": 320,
        "rate": 38,
        "details": "Intravenous proton pump inhibitor & antiemetic combo",
        "uses": "Acute acid reflux, ICU gastroprotection, nausea control",
        "cold_chain": False,
        "seller_name": DEFAULT_PAYEE_NAME,
        "seller_upi_id": DEFAULT_UPI_ID,
        "seller_qr_url": DEFAULT_QR_PATH,
    },
    {
        "id": "INST-201",
        "item_type": "INSTRUMENT",
        "name": "Portable Pulse Oximeter & Patient Monitor",
        "code_or_batch": "MED-OX-902",
        "mfg_company": "BioPulse Devices",
        "expiry_date": "N/A",
        "days_to_expiry": None,
        "city": "Greater Noida",
        "qty": 14,
        "rate": 4850,
        "details": "SpO2 + PR + perfusion index clinical monitor with rechargeable battery",
        "uses": "Ward monitoring, ambulance & emergency triage",
        "cold_chain": False,
        "seller_name": DEFAULT_PAYEE_NAME,
        "seller_upi_id": DEFAULT_UPI_ID,
        "seller_qr_url": DEFAULT_QR_PATH,
    },
    {
        "id": "BLD-301",
        "item_type": "BLOOD",
        "name": "O+ Packed Red Blood Cells (350ml)",
        "code_or_batch": "BLD-OP-350",
        "mfg_company": "NCR Regional Blood Bank",
        "expiry_date": "2027-01-05",
        "days_to_expiry": 18,
        "city": "Greater Noida",
        "qty": 12,
        "rate": 1450,
        "details": "Screened PRBC unit · Within 30–40 km dispatch zone · Pickup/Drop OTP",
        "uses": "Trauma, surgical blood loss, acute anemia",
        "cold_chain": True,
        "seller_name": DEFAULT_PAYEE_NAME,
        "seller_upi_id": DEFAULT_UPI_ID,
        "seller_qr_url": DEFAULT_QR_PATH,
    },
]

USERS_STORE: List[Dict[str, Any]] = [
    {
        "name": "Himanshu Kushwaha (Demo Buyer)",
        "email": "buyer.demo@stockswap.in",
        "phone": "+91 98110 00001",
        "role": "buyer",
        "city": "Greater Noida",
        "upi_id": DEFAULT_UPI_ID,
    },
    {
        "name": "Himanshu Kushwaha (Demo Seller)",
        "email": "seller.demo@stockswap.in",
        "phone": "+91 98110 00002",
        "role": "seller",
        "city": "Greater Noida",
        "upi_id": DEFAULT_UPI_ID,
    },
]


def _get_conn() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


def _init_db() -> None:
    conn = _get_conn()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS listings (
                id TEXT PRIMARY KEY,
                item_type TEXT NOT NULL,
                name TEXT NOT NULL,
                city TEXT NOT NULL,
                qty INTEGER NOT NULL,
                rate REAL NOT NULL,
                payload_json TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        cur.execute(
            """
            CREATE TABLE IF NOT EXISTS orders (
                id TEXT PRIMARY KEY,
                item_id TEXT,
                item_name TEXT,
                qty INTEGER NOT NULL,
                total_amount REAL NOT NULL,
                paid_amount REAL NOT NULL,
                remaining_amount REAL NOT NULL,
                payment_plan TEXT NOT NULL,
                upi_id TEXT NOT NULL,
                upi_app TEXT NOT NULL,
                otp TEXT NOT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        cur.execute("SELECT COUNT(*) AS cnt FROM listings")
        cnt_row = cur.fetchone()
        if cnt_row and int(cnt_row["cnt"]) == 0:
            for item in SEED_LISTINGS:
                cur.execute(
                    """
                    INSERT OR IGNORE INTO listings (id, item_type, name, city, qty, rate, payload_json)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        str(item["id"]),
                        str(item.get("item_type") or "MEDICINE").upper(),
                        str(item["name"]),
                        str(item.get("city") or "Greater Noida"),
                        int(item.get("qty") or 1),
                        float(item.get("rate") or 100),
                        json.dumps(item),
                    ),
                )
        conn.commit()
    finally:
        conn.close()


_init_db()


class ListingCreatePayload(BaseModel):
    id: Optional[str] = None
    item_type: str = "MEDICINE"
    name: str
    code_or_batch: Optional[str] = "BATCH-01"
    mfg_company: Optional[str] = "Verified B2B Supplier"
    expiry_date: Optional[str] = "2027-06-30"
    days_to_expiry: Optional[int] = 45
    city: Optional[str] = "Greater Noida"
    qty: int = Field(default=10, ge=1)
    rate: float = Field(default=100, gt=0)
    details: Optional[str] = ""
    uses: Optional[str] = "Clinical B2B inventory"
    cold_chain: Optional[bool] = False
    seller_name: Optional[str] = DEFAULT_PAYEE_NAME
    seller_upi_id: Optional[str] = DEFAULT_UPI_ID
    seller_qr_url: Optional[str] = DEFAULT_QR_PATH


class OrderCreatePayload(BaseModel):
    item_id: Optional[Any] = None
    item_name: Optional[str] = "Medical Item"
    qty: int = Field(default=1, ge=1)
    total_amount: Optional[float] = None
    paid_amount: Optional[float] = None
    remaining_amount: Optional[float] = None
    payment_plan: Optional[str] = "ADVANCE_40_DELIVERY_60"
    upi_id: Optional[str] = DEFAULT_UPI_ID
    upi_app: Optional[str] = "paytm"
    otp: Optional[str] = "4829"


class AuthLoginPayload(BaseModel):
    identifier: Optional[str] = None
    email: Optional[str] = None
    password: Optional[str] = None
    role: Optional[str] = "buyer"


class AuthRegisterPayload(BaseModel):
    full_name: Optional[str] = None
    name: Optional[str] = None
    phone: Optional[str] = ""
    email: Optional[str] = ""
    password: Optional[str] = ""
    role: Optional[str] = "buyer"
    city: Optional[str] = "Greater Noida"
    drug_license: Optional[str] = ""
    gstin: Optional[str] = ""
    upi_id: Optional[str] = DEFAULT_UPI_ID


class AgentChatPayload(BaseModel):
    message: str
    role: Optional[str] = "buyer"
    history: Optional[List[Dict[str, Any]]] = None


def _query_listings(
    q: str = "", city: str = "", item_type: str = ""
) -> List[Dict[str, Any]]:
    _init_db()
    conn = _get_conn()
    try:
        cur = conn.cursor()
        cur.execute("SELECT payload_json FROM listings ORDER BY rowid DESC")
        db_rows: List[Dict[str, Any]] = []
        for r in cur.fetchall():
            try:
                parsed = json.loads(r["payload_json"])
                if isinstance(parsed, dict):
                    db_rows.append(parsed)
            except Exception:
                continue
    finally:
        conn.close()

    q_clean = q.strip().lower()
    city_clean = city.strip().lower()
    type_clean = item_type.strip().upper()

    result: List[Dict[str, Any]] = []
    for row in db_rows:
        if type_clean and str(row.get("item_type", "")).upper() != type_clean:
            continue
        if city_clean and city_clean not in str(row.get("city", "")).lower():
            continue
        if q_clean:
            blob = " ".join(
                str(row.get(k, ""))
                for k in (
                    "name",
                    "uses",
                    "details",
                    "code_or_batch",
                    "mfg_company",
                    "item_type",
                )
            ).lower()
            if q_clean not in blob:
                continue
        result.append(row)

    return result


@app.get("/")
@app.get("/health")
@app.get("/api/health")
def health_check() -> Dict[str, Any]:
    return {
        "status": "ok",
        "service": "StockSwap B2B Backend",
        "default_upi": DEFAULT_UPI_ID,
        "db_path": str(DB_PATH),
    }


@app.get("/api/listings")
@app.get("/listings")
@app.get("/api/v1/listings")
def api_get_listings(
    q: str = Query(default=""),
    city: str = Query(default=""),
    item_type: str = Query(default=""),
) -> Dict[str, Any]:
    rows = _query_listings(q=q, city=city, item_type=item_type)
    return {"items": rows, "data": rows, "count": len(rows)}


@app.post("/api/listings")
@app.post("/listings")
@app.post("/api/v1/listings")
def api_create_listing(payload: ListingCreatePayload) -> Dict[str, Any]:
    _init_db()
    record: Dict[str, Any] = payload.model_dump()
    if not record.get("id"):
        record["id"] = f"LST-{os.urandom(2).hex().upper()}"
    record["item_type"] = (record.get("item_type") or "MEDICINE").upper()
    record["seller_upi_id"] = (
        record.get("seller_upi_id") or ""
    ).strip() or DEFAULT_UPI_ID
    record["seller_name"] = (
        record.get("seller_name") or ""
    ).strip() or DEFAULT_PAYEE_NAME
    record["seller_qr_url"] = (
        record.get("seller_qr_url") or ""
    ).strip() or DEFAULT_QR_PATH

    conn = _get_conn()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            INSERT OR REPLACE INTO listings (id, item_type, name, city, qty, rate, payload_json)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                str(record["id"]),
                str(record["item_type"]),
                str(record["name"]),
                str(record.get("city") or "Greater Noida"),
                int(record.get("qty") or 1),
                float(record.get("rate") or 100),
                json.dumps(record),
            ),
        )
        conn.commit()
    finally:
        conn.close()

    return {"ok": True, "item": record, "data": record}


@app.get("/api/orders")
@app.get("/api/v1/orders")
def api_get_orders() -> Dict[str, Any]:
    _init_db()
    conn = _get_conn()
    try:
        cur = conn.cursor()
        cur.execute("SELECT * FROM orders ORDER BY rowid DESC")
        rows = [dict(r) for r in cur.fetchall()]
    finally:
        conn.close()
    return {"orders": rows, "count": len(rows)}


@app.post("/api/orders")
@app.post("/api/v1/orders")
def api_create_order(payload: OrderCreatePayload) -> Dict[str, Any]:
    _init_db()
    order = payload.model_dump()
    order["id"] = f"ORD-{os.urandom(3).hex().upper()}"
    order["upi_id"] = (order.get("upi_id") or "").strip() or DEFAULT_UPI_ID
    total_amt = float(order.get("total_amount") or 0)
    paid_amt = float(order.get("paid_amount") or 0)
    rem_amt = (
        float(order["remaining_amount"])
        if order.get("remaining_amount") is not None
        else round(max(0.0, total_amt - paid_amt), 2)
    )
    order["total_amount"] = total_amt
    order["paid_amount"] = paid_amt
    order["remaining_amount"] = rem_amt

    conn = _get_conn()
    try:
        cur = conn.cursor()
        cur.execute(
            """
            INSERT INTO orders (
                id, item_id, item_name, qty, total_amount, paid_amount,
                remaining_amount, payment_plan, upi_id, upi_app, otp
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                str(order["id"]),
                str(order.get("item_id") or ""),
                str(order.get("item_name") or "Medical Item"),
                int(order.get("qty") or 1),
                total_amt,
                paid_amt,
                rem_amt,
                str(order.get("payment_plan") or "ADVANCE_40_DELIVERY_60"),
                str(order["upi_id"]),
                str(order.get("upi_app") or "paytm"),
                str(order.get("otp") or "4829"),
            ),
        )
        conn.commit()
    finally:
        conn.close()

    return {"ok": True, "order": order, "data": order}


@app.get("/api/blood")
@app.get("/api/v1/blood")
def api_get_blood(
    city: str = Query(default=""),
    group: str = Query(default=""),
    radius_km: int = Query(default=35),
) -> Dict[str, Any]:
    blood_units = [
        {
            "id": "BLD-301",
            "group": "O+",
            "component": "PRBC (350ml)",
            "city": "Greater Noida",
            "distance_km": 14,
            "units_available": 12,
            "pickup_point": "Knowledge Park II Blood Desk",
            "drop_point": "Partner Hospital Emergency Bay",
            "cold_chain": "2°C–6°C",
            "upi_id": DEFAULT_UPI_ID,
        },
        {
            "id": "BLD-302",
            "group": "A+",
            "component": "FFP / Platelets",
            "city": "Greater Noida",
            "distance_km": 28,
            "units_available": 8,
            "pickup_point": "Alpha I Medical Hub",
            "drop_point": "Verified ICU Dispatch",
            "cold_chain": "2°C–6°C",
            "upi_id": DEFAULT_UPI_ID,
        },
        {
            "id": "BLD-303",
            "group": "B+",
            "component": "Whole Blood (450ml)",
            "city": "Prayagraj",
            "distance_km": 34,
            "units_available": 6,
            "pickup_point": "Phoolpur / Sahson Regional Point",
            "drop_point": "Emergency Trauma Desk",
            "cold_chain": "2°C–6°C",
            "upi_id": DEFAULT_UPI_ID,
        },
    ]
    max_r = max(30, min(40, radius_km))
    filtered = [
        u
        for u in blood_units
        if u["distance_km"] <= max_r
        and (not city.strip() or city.strip().lower() in u["city"].lower())
        and (not group.strip() or group.strip().lower() in u["group"].lower())
    ]
    return {"units": filtered, "data": filtered, "radius_km": max_r}


@app.post("/api/auth/login")
@app.post("/api/v1/auth/login")
def api_auth_login(payload: AuthLoginPayload) -> Dict[str, Any]:
    ident = (payload.identifier or payload.email or "Himanshu Kushwaha").strip()
    role = (payload.role or "buyer").lower()
    if role not in ("buyer", "seller"):
        role = "buyer"

    user = {
        "name": ident,
        "email": ident if "@" in ident else "user@stockswap.in",
        "role": role,
        "city": "Greater Noida",
        "upi_id": DEFAULT_UPI_ID,
    }
    return {"ok": True, "token": "stockswap-local-token", "user": user}


@app.post("/api/auth/register")
@app.post("/api/v1/auth/register")
def api_auth_register(payload: AuthRegisterPayload) -> Dict[str, Any]:
    role = (payload.role or "buyer").lower()
    if role not in ("buyer", "seller"):
        role = "buyer"

    user = {
        "name": (payload.full_name or payload.name or "Himanshu Kushwaha").strip(),
        "email": (payload.email or "").strip(),
        "phone": (payload.phone or "").strip(),
        "role": role,
        "city": (payload.city or "Greater Noida").strip(),
        "drug_license": (payload.drug_license or "").strip(),
        "gstin": (payload.gstin or "").strip(),
        "upi_id": (payload.upi_id or "").strip() or DEFAULT_UPI_ID,
    }
    USERS_STORE.append(user)
    return {"ok": True, "token": "stockswap-registered-token", "user": user}


def _generate_agent_reply(message: str, role: str) -> Dict[str, Any]:
    api_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    if api_key.startswith("GEMINI_API_KEY="):
        api_key = api_key.split("=", 1)[1].strip()

    prompt = (
        f"You are StockSwap B2B AI Copilot for a {role} in India. "
        f"Help with B2B medicine deadstock search by name/formula/salt, hospital instruments, "
        f"30-40 km blood availability with pickup/drop OTP, and 40% advance / UPI ({DEFAULT_UPI_ID}) settlement. "
        f"Keep answers concise, practical, and clear. User query: {message}"
    )

    if api_key and not api_key.startswith("AQ."):
        try:
            from google import genai  # type: ignore

            client = genai.Client(api_key=api_key)
            resp = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=prompt,
            )
            text_out = (getattr(resp, "text", None) or "").strip()
            if text_out:
                return {
                    "reply": text_out,
                    "text": text_out,
                    "message": text_out,
                    "response": text_out,
                    "tools_used": [{"tool": "gemini_copilot"}],
                    "toolsUsed": [{"tool": "gemini_copilot"}],
                }
        except Exception:
            pass

    q_low = message.lower()
    if "blood" in q_low:
        fallback_text = (
            f"Blood dispatch (30–40 km): O+, A+, aur B+ units Greater Noida & Prayagraj zones mein available hain. "
            f"Pickup/Drop OTP ke saath 40% advance ya UPI ({DEFAULT_UPI_ID}) se settle kar sakte hain."
        )
    elif "upi" in q_low or "pay" in q_low or "40%" in q_low:
        fallback_text = (
            f"Payment & Settlement: Default UPI ID {DEFAULT_UPI_ID} (Paytm / Google Pay / PhonePe) aur QR supported hain. "
            f"Aap 40% Advance + 60% Delivery ya 100% Upfront plan chun sakte hain."
        )
    else:
        matches = _query_listings(q=message)
        if matches:
            names = ", ".join(str(m.get("name")) for m in matches[:3])
            fallback_text = (
                f"StockSwap ({role.upper()}) matches: {names}. "
                f"Batch, expiry, aur 40% advance UPI ({DEFAULT_UPI_ID}) ke liye card par Order / UPI click karein."
            )
        else:
            fallback_text = (
                f"StockSwap B2B Copilot ({role.upper()}): Aap medicine name, salt/formula, hospital instrument, "
                f"30–40 km blood stock, ya UPI ({DEFAULT_UPI_ID}) payment ke baare mein pooch sakte hain."
            )

    return {
        "reply": fallback_text,
        "text": fallback_text,
        "message": fallback_text,
        "response": fallback_text,
        "tools_used": [{"tool": "stockswap_catalog_engine"}],
        "toolsUsed": [{"tool": "stockswap_catalog_engine"}],
    }


@app.post("/api/agent/chat")
@app.post("/api/v1/agent/chat")
def api_agent_chat(payload: AgentChatPayload) -> Dict[str, Any]:
    if not payload.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty")
    role = (payload.role or "buyer").lower()
    return _generate_agent_reply(message=payload.message.strip(), role=role)


for mod in (extra_features_mod, delete_route_mod):
    if mod and hasattr(mod, "router"):
        try:
            app.include_router(mod.router)
        except Exception:
            pass