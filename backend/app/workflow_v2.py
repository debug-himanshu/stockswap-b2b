from __future__ import annotations
import csv
import hashlib
import io
import json
import random
import time
import uuid
from typing import Any
from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel

from .db import get_conn

router = APIRouter(prefix="/api/v1", tags=["workflow-v2"])


class RegisterRequest(BaseModel):
    user_id: str
    company_name: str
    password: str
    role: str  # "BUYER" or "SELLER"
    license_no: str = ""
    gstin: str = ""
    hub_city: str = "Greater Noida"


class LoginRequest(BaseModel):
    user_id: str
    password: str
    role: str  # "BUYER" or "SELLER"


class OtpSendRequest(BaseModel):
    identifier: str  # Phone No. or Email ID
    purpose: str = "LOGIN"  # "LOGIN" or "REGISTER"
    role: str = "BUYER"  # "BUYER" or "SELLER"


class OtpVerifyRequest(BaseModel):
    identifier: str
    otp_code: str
    purpose: str = "LOGIN"
    role: str = "BUYER"
    user_id: str = ""
    company_name: str = ""
    password: str = "otp_verified"
    license_no: str = ""
    gstin: str = ""
    hub_city: str = "Greater Noida"


class PeerItem(BaseModel):
    id: str
    counterparty_name: str
    city: str
    distance_km: float
    fast_sku_name: str
    fast_sku_rate: float


class CustomBatchCreate(BaseModel):
    id: str | None = None
    sku_name: str
    batch_number: str
    expiry_date: str = ""
    days_to_expiry: int
    available_qty: int
    unit_rate: float
    avg_daily_sales_qty: float = 1.0
    city: str = "Greater Noida"
    distance_km: float = 10.0
    is_listed: int = 0


class SellerCatalogPublishRequest(BaseModel):
    id: str | None = None
    item_type: str  # "MEDICINE" or "INSTRUMENT"
    name: str
    code_or_batch: str
    mfg_company: str = ""
    mfg_date: str = ""
    expiry_date: str = ""
    days_to_expiry: int = 60
    city: str = "Greater Noida"
    country: str = "India"
    qty: int
    rate: float
    details: str = ""
    uses: str = ""
    shelf_life: str = ""
    photos: list[str] = []
    seller_name: str = ""
    seller_upi_id: str = ""
    seller_qr_image: str = ""
    seller_account_no: str = ""
    seller_ifsc: str = ""


class SellerCatalogItem(BaseModel):
    id: str
    item_type: str
    name: str
    code_or_batch: str
    mfg_company: str
    mfg_date: str
    expiry_date: str
    days_to_expiry: int
    city: str
    country: str
    qty: int
    rate: float
    details: str
    uses: str
    shelf_life: str
    photos: list[str]
    seller_name: str
    seller_upi_id: str
    seller_qr_image: str
    seller_account_no: str
    seller_ifsc: str


class AiProductInsightRequest(BaseModel):
    sku_name: str = ""
    photo_name: str = ""
    category: str = ""


class BloodRequestCreate(BaseModel):
    request_type: str  # "BUY" or "DONATE"
    blood_group: str
    component_type: str = "Whole Blood"
    units: int
    city: str = "Greater Noida"
    urgency: str = "Standard"
    delivery_option: str = "Express Cold-Chain / Van"
    delivery_date: str = ""
    delivery_time: str = ""
    contact_name: str = ""
    notes: str = ""


class BloodRequestItem(BaseModel):
    id: str
    request_type: str
    blood_group: str
    component_type: str
    units: int
    city: str
    urgency: str
    delivery_option: str
    delivery_date: str
    delivery_time: str
    contact_name: str
    notes: str
    status: str
    payment_status: str = "UNPAID"
    payment_method: str = ""


class MedicalRequirementCreate(BaseModel):
    request_type: str  # "PROCURE" or "SUPPLY"
    item_name: str
    category: str = "Hospital Instrument"
    quantity: int
    city: str = "Greater Noida"
    urgency: str = "Standard"
    delivery_option: str = "Standard Hub Delivery"
    delivery_date: str = ""
    delivery_time: str = ""
    contact_name: str = ""
    specs: str = ""


class MedicalRequirementItem(BaseModel):
    id: str
    request_type: str
    item_name: str
    category: str
    quantity: int
    city: str
    urgency: str
    delivery_option: str
    delivery_date: str
    delivery_time: str
    contact_name: str
    specs: str
    status: str
    payment_status: str = "UNPAID"
    payment_method: str = ""


class PaymentCreate(BaseModel):
    target_type: str  # "CATALOG", "BLOOD", or "MEDICAL"
    target_id: str
    amount: float
    total_amount: float | None = None
    payment_plan: str = "FULL_100"  # "FULL_100" or "ADVANCE_40_DELIVERY_60"
    payment_method: str = "UPI"
    reference_id: str = ""
    payer_id: str = ""
    receiver_name: str = ""
    receiver_account_no: str = ""
    receiver_ifsc: str = ""
    receiver_upi_id: str = ""


class PaymentRecord(BaseModel):
    payment_id: str
    target_type: str
    target_id: str
    amount: float
    total_amount: float
    remaining_at_delivery: float
    payment_plan: str
    payment_method: str
    reference_id: str
    payer_id: str
    receiver_name: str = ""
    receiver_account_no: str = ""
    receiver_ifsc: str = ""
    receiver_upi_id: str = ""
    status: str


class OrderCreateRequest(BaseModel):
    buyer_id: str = ""
    catalog_id: str
    item_type: str = "MEDICINE"
    item_name: str
    code_or_batch: str = ""
    qty: int
    unit_rate: float
    total_amount: float
    paid_amount: float
    remaining_amount: float
    payment_plan: str = "FULL_100"
    payment_method: str = "UPI"
    reference_id: str = ""
    seller_name: str = ""
    seller_upi_id: str = ""
    city: str = "Greater Noida"


class OrderRecord(BaseModel):
    order_id: str
    buyer_id: str
    catalog_id: str
    item_type: str
    item_name: str
    code_or_batch: str
    qty: int
    unit_rate: float
    total_amount: float
    paid_amount: float
    remaining_amount: float
    payment_plan: str
    payment_method: str
    reference_id: str
    seller_name: str
    seller_upi_id: str
    city: str
    delivery_status: str
    payment_status: str


def _hash_password(password: str) -> str:
    return hashlib.sha256(password.encode("utf-8")).hexdigest()


def _normalize_role(role: str) -> str:
    clean = (role or "BUYER").strip().upper()
    return "SELLER" if clean == "SELLER" else "BUYER"


def _extract_scalar_count(row: Any) -> int:
    if row is None:
        return 0
    if isinstance(row, dict):
        first_val = next(iter(row.values()), 0)
        return int(first_val or 0)
    try:
        return int(row[0] or 0)
    except (KeyError, IndexError, TypeError):
        return 0


def _ensure_peers_table_schema(conn: Any) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS peers (
            id TEXT PRIMARY KEY,
            counterparty_name TEXT NOT NULL,
            city TEXT NOT NULL,
            distance_km REAL NOT NULL,
            fast_sku_name TEXT NOT NULL,
            fast_sku_rate REAL NOT NULL
        )
        """
    )

    try:
        cols_info = conn.execute("PRAGMA table_info(peers)").fetchall()
    except Exception:
        cols_info = []

    if cols_info:
        col_names = {
            (c["name"] if isinstance(c, dict) else c[1])
            for c in cols_info
        }
        required_cols = {
            "id",
            "counterparty_name",
            "city",
            "distance_km",
            "fast_sku_name",
            "fast_sku_rate",
        }
        if not required_cols.issubset(col_names):
            conn.execute("DROP TABLE peers")
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS peers (
                    id TEXT PRIMARY KEY,
                    counterparty_name TEXT NOT NULL,
                    city TEXT NOT NULL,
                    distance_km REAL NOT NULL,
                    fast_sku_name TEXT NOT NULL,
                    fast_sku_rate REAL NOT NULL
                )
                """
            )


def _ensure_delivery_and_payment_columns(
    conn: Any, table_name: str, default_delivery: str
) -> None:
    try:
        cols = {
            (c["name"] if isinstance(c, dict) else c[1])
            for c in conn.execute(f"PRAGMA table_info({table_name})").fetchall()
        }
        if "delivery_option" not in cols:
            conn.execute(
                f"ALTER TABLE {table_name} ADD COLUMN delivery_option TEXT NOT NULL DEFAULT '{default_delivery}'"
            )
        if "delivery_date" not in cols:
            conn.execute(
                f"ALTER TABLE {table_name} ADD COLUMN delivery_date TEXT NOT NULL DEFAULT ''"
            )
        if "delivery_time" not in cols:
            conn.execute(
                f"ALTER TABLE {table_name} ADD COLUMN delivery_time TEXT NOT NULL DEFAULT ''"
            )
        if "payment_status" not in cols:
            conn.execute(
                f"ALTER TABLE {table_name} ADD COLUMN payment_status TEXT NOT NULL DEFAULT 'UNPAID'"
            )
        if "payment_method" not in cols:
            conn.execute(
                f"ALTER TABLE {table_name} ADD COLUMN payment_method TEXT NOT NULL DEFAULT ''"
            )
    except Exception:
        pass


def _ensure_payments_columns(conn: Any) -> None:
    try:
        cols = {
            (c["name"] if isinstance(c, dict) else c[1])
            for c in conn.execute("PRAGMA table_info(payments)").fetchall()
        }
        for col_name, col_def in [
            ("total_amount", "REAL NOT NULL DEFAULT 0"),
            ("remaining_at_delivery", "REAL NOT NULL DEFAULT 0"),
            ("payment_plan", "TEXT NOT NULL DEFAULT 'FULL_100'"),
            ("receiver_name", "TEXT NOT NULL DEFAULT ''"),
            ("receiver_account_no", "TEXT NOT NULL DEFAULT ''"),
            ("receiver_ifsc", "TEXT NOT NULL DEFAULT ''"),
            ("receiver_upi_id", "TEXT NOT NULL DEFAULT ''"),
        ]:
            if col_name not in cols:
                conn.execute(f"ALTER TABLE payments ADD COLUMN {col_name} {col_def}")
    except Exception:
        pass


def _ensure_orders_table(conn: Any) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS orders (
            order_id TEXT PRIMARY KEY,
            buyer_id TEXT NOT NULL DEFAULT '',
            catalog_id TEXT NOT NULL DEFAULT '',
            item_type TEXT NOT NULL DEFAULT 'MEDICINE',
            item_name TEXT NOT NULL,
            code_or_batch TEXT NOT NULL DEFAULT '',
            qty INTEGER NOT NULL DEFAULT 1,
            unit_rate REAL NOT NULL DEFAULT 0,
            total_amount REAL NOT NULL DEFAULT 0,
            paid_amount REAL NOT NULL DEFAULT 0,
            remaining_amount REAL NOT NULL DEFAULT 0,
            payment_plan TEXT NOT NULL DEFAULT 'FULL_100',
            payment_method TEXT NOT NULL DEFAULT 'UPI',
            reference_id TEXT NOT NULL DEFAULT '',
            seller_name TEXT NOT NULL DEFAULT '',
            seller_upi_id TEXT NOT NULL DEFAULT '',
            city TEXT NOT NULL DEFAULT 'Greater Noida',
            delivery_status TEXT NOT NULL DEFAULT 'DISPATCH_SCHEDULED',
            payment_status TEXT NOT NULL DEFAULT 'PAID'
        )
        """
    )


def _ensure_otp_table(conn: Any) -> None:
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS auth_otps (
            identifier TEXT PRIMARY KEY,
            otp_code TEXT NOT NULL,
            purpose TEXT NOT NULL DEFAULT 'LOGIN',
            role TEXT NOT NULL DEFAULT 'BUYER',
            expires_at REAL NOT NULL
        )
        """
    )


def init_v2_tables() -> None:
    seed_peers = [
        PeerItem(
            id="p1",
            counterparty_name="Verma Medicos",
            city="Noida",
            distance_km=16.0,
            fast_sku_name="Azithral 500 Tab",
            fast_sku_rate=175.0,
        ),
        PeerItem(
            id="p2",
            counterparty_name="Gupta FMCG & Pharma Hub",
            city="Ghaziabad",
            distance_km=19.4,
            fast_sku_name="Cetrizine 10mg Strip",
            fast_sku_rate=95.0,
        ),
        PeerItem(
            id="p3",
            counterparty_name="NCR Healthcare Supply",
            city="Greater Noida",
            distance_km=12.5,
            fast_sku_name="Dolo 650 Strip (15s)",
            fast_sku_rate=34.0,
        ),
    ]

    with get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                user_id TEXT PRIMARY KEY,
                company_name TEXT NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL DEFAULT 'BUYER',
                license_no TEXT NOT NULL DEFAULT '',
                gstin TEXT NOT NULL DEFAULT '',
                hub_city TEXT NOT NULL DEFAULT 'Greater Noida'
            )
            """
        )

        try:
            user_cols = {
                (c["name"] if isinstance(c, dict) else c[1])
                for c in conn.execute("PRAGMA table_info(users)").fetchall()
            }
            if "role" not in user_cols:
                conn.execute("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'BUYER'")
            if "license_no" not in user_cols:
                conn.execute("ALTER TABLE users ADD COLUMN license_no TEXT NOT NULL DEFAULT ''")
            if "gstin" not in user_cols:
                conn.execute("ALTER TABLE users ADD COLUMN gstin TEXT NOT NULL DEFAULT ''")
            if "hub_city" not in user_cols:
                conn.execute(
                    "ALTER TABLE users ADD COLUMN hub_city TEXT NOT NULL DEFAULT 'Greater Noida'"
                )
        except Exception:
            pass

        _ensure_peers_table_schema(conn)

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS batches (
                id TEXT PRIMARY KEY,
                sku_name TEXT NOT NULL,
                batch_number TEXT NOT NULL,
                expiry_date TEXT NOT NULL,
                days_to_expiry INTEGER NOT NULL,
                available_qty INTEGER NOT NULL,
                unit_rate REAL NOT NULL,
                avg_daily_sales_qty REAL NOT NULL DEFAULT 1.0,
                city TEXT NOT NULL DEFAULT 'Greater Noida',
                distance_km REAL NOT NULL DEFAULT 10.0,
                is_listed INTEGER NOT NULL DEFAULT 0
            )
            """
        )

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS seller_catalog (
                id TEXT PRIMARY KEY,
                item_type TEXT NOT NULL,
                name TEXT NOT NULL,
                code_or_batch TEXT NOT NULL,
                mfg_company TEXT NOT NULL DEFAULT '',
                mfg_date TEXT NOT NULL DEFAULT '',
                expiry_date TEXT NOT NULL DEFAULT '',
                days_to_expiry INTEGER NOT NULL DEFAULT 60,
                city TEXT NOT NULL DEFAULT 'Greater Noida',
                country TEXT NOT NULL DEFAULT 'India',
                qty INTEGER NOT NULL,
                rate REAL NOT NULL,
                details TEXT NOT NULL DEFAULT '',
                uses TEXT NOT NULL DEFAULT '',
                shelf_life TEXT NOT NULL DEFAULT '',
                photos_json TEXT NOT NULL DEFAULT '[]',
                seller_name TEXT NOT NULL DEFAULT '',
                seller_upi_id TEXT NOT NULL DEFAULT '',
                seller_qr_image TEXT NOT NULL DEFAULT '',
                seller_account_no TEXT NOT NULL DEFAULT '',
                seller_ifsc TEXT NOT NULL DEFAULT ''
            )
            """
        )

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS blood_requests (
                id TEXT PRIMARY KEY,
                request_type TEXT NOT NULL,
                blood_group TEXT NOT NULL,
                component_type TEXT NOT NULL DEFAULT 'Whole Blood',
                units INTEGER NOT NULL,
                city TEXT NOT NULL DEFAULT 'Greater Noida',
                urgency TEXT NOT NULL DEFAULT 'Standard',
                delivery_option TEXT NOT NULL DEFAULT 'Express Cold-Chain / Van',
                delivery_date TEXT NOT NULL DEFAULT '',
                delivery_time TEXT NOT NULL DEFAULT '',
                contact_name TEXT NOT NULL DEFAULT '',
                notes TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'OPEN',
                payment_status TEXT NOT NULL DEFAULT 'UNPAID',
                payment_method TEXT NOT NULL DEFAULT ''
            )
            """
        )
        _ensure_delivery_and_payment_columns(conn, "blood_requests", "Express Cold-Chain / Van")

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS medical_requirements (
                id TEXT PRIMARY KEY,
                request_type TEXT NOT NULL,
                item_name TEXT NOT NULL,
                category TEXT NOT NULL DEFAULT 'Hospital Instrument',
                quantity INTEGER NOT NULL,
                city TEXT NOT NULL DEFAULT 'Greater Noida',
                urgency TEXT NOT NULL DEFAULT 'Standard',
                delivery_option TEXT NOT NULL DEFAULT 'Standard Hub Delivery',
                delivery_date TEXT NOT NULL DEFAULT '',
                delivery_time TEXT NOT NULL DEFAULT '',
                contact_name TEXT NOT NULL DEFAULT '',
                specs TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'OPEN',
                payment_status TEXT NOT NULL DEFAULT 'UNPAID',
                payment_method TEXT NOT NULL DEFAULT ''
            )
            """
        )
        _ensure_delivery_and_payment_columns(conn, "medical_requirements", "Standard Hub Delivery")

        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS payments (
                payment_id TEXT PRIMARY KEY,
                target_type TEXT NOT NULL,
                target_id TEXT NOT NULL,
                amount REAL NOT NULL,
                total_amount REAL NOT NULL DEFAULT 0,
                remaining_at_delivery REAL NOT NULL DEFAULT 0,
                payment_plan TEXT NOT NULL DEFAULT 'FULL_100',
                payment_method TEXT NOT NULL,
                reference_id TEXT NOT NULL DEFAULT '',
                payer_id TEXT NOT NULL DEFAULT '',
                receiver_name TEXT NOT NULL DEFAULT '',
                receiver_account_no TEXT NOT NULL DEFAULT '',
                receiver_ifsc TEXT NOT NULL DEFAULT '',
                receiver_upi_id TEXT NOT NULL DEFAULT '',
                status TEXT NOT NULL DEFAULT 'PAID'
            )
            """
        )
        _ensure_payments_columns(conn)
        _ensure_orders_table(conn)
        _ensure_otp_table(conn)

        row = conn.execute("SELECT COUNT(*) FROM peers").fetchone()
        peer_count = _extract_scalar_count(row)

        if peer_count == 0:
            for p in seed_peers:
                conn.execute(
                    """
                    INSERT INTO peers (
                        id, counterparty_name, city, distance_km, fast_sku_name, fast_sku_rate
                    ) VALUES (?, ?, ?, ?, ?, ?)
                    """,
                    (
                        p.id,
                        p.counterparty_name,
                        p.city,
                        p.distance_km,
                        p.fast_sku_name,
                        p.fast_sku_rate,
                    ),
                )


def _row_to_catalog_item(r: Any) -> SellerCatalogItem:
    if isinstance(r, dict):
        photos_raw = r.get("photos_json") or "[]"
        try:
            photos_list = json.loads(photos_raw) if isinstance(photos_raw, str) else list(photos_raw)
        except Exception:
            photos_list = []
        return SellerCatalogItem(
            id=str(r["id"]),
            item_type=str(r["item_type"]),
            name=str(r["name"]),
            code_or_batch=str(r["code_or_batch"]),
            mfg_company=str(r.get("mfg_company") or ""),
            mfg_date=str(r.get("mfg_date") or ""),
            expiry_date=str(r.get("expiry_date") or ""),
            days_to_expiry=int(r.get("days_to_expiry") or 60),
            city=str(r.get("city") or "Greater Noida"),
            country=str(r.get("country") or "India"),
            qty=int(r["qty"]),
            rate=float(r["rate"]),
            details=str(r.get("details") or ""),
            uses=str(r.get("uses") or ""),
            shelf_life=str(r.get("shelf_life") or ""),
            photos=[str(p) for p in photos_list if isinstance(p, str)],
            seller_name=str(r.get("seller_name") or ""),
            seller_upi_id=str(r.get("seller_upi_id") or ""),
            seller_qr_image=str(r.get("seller_qr_image") or ""),
            seller_account_no=str(r.get("seller_account_no") or ""),
            seller_ifsc=str(r.get("seller_ifsc") or ""),
        )

    photos_raw = r[15] or "[]"
    try:
        photos_list = json.loads(photos_raw)
    except Exception:
        photos_list = []

    return SellerCatalogItem(
        id=str(r[0]),
        item_type=str(r[1]),
        name=str(r[2]),
        code_or_batch=str(r[3]),
        mfg_company=str(r[4] or ""),
        mfg_date=str(r[5] or ""),
        expiry_date=str(r[6] or ""),
        days_to_expiry=int(r[7] or 60),
        city=str(r[8] or "Greater Noida"),
        country=str(r[9] or "India"),
        qty=int(r[10]),
        rate=float(r[11]),
        details=str(r[12] or ""),
        uses=str(r[13] or ""),
        shelf_life=str(r[14] or ""),
        photos=[str(p) for p in photos_list if isinstance(p, str)],
        seller_name=str(r[16] or ""),
        seller_upi_id=str(r[17] or ""),
        seller_qr_image=str(r[18] or ""),
        seller_account_no=str(r[19] or ""),
        seller_ifsc=str(r[20] or ""),
    )


def _row_to_order(r: Any) -> OrderRecord:
    if isinstance(r, dict):
        return OrderRecord(
            order_id=str(r["order_id"]),
            buyer_id=str(r.get("buyer_id") or ""),
            catalog_id=str(r.get("catalog_id") or ""),
            item_type=str(r.get("item_type") or "MEDICINE"),
            item_name=str(r["item_name"]),
            code_or_batch=str(r.get("code_or_batch") or ""),
            qty=int(r.get("qty") or 1),
            unit_rate=float(r.get("unit_rate") or 0),
            total_amount=float(r.get("total_amount") or 0),
            paid_amount=float(r.get("paid_amount") or 0),
            remaining_amount=float(r.get("remaining_amount") or 0),
            payment_plan=str(r.get("payment_plan") or "FULL_100"),
            payment_method=str(r.get("payment_method") or "UPI"),
            reference_id=str(r.get("reference_id") or ""),
            seller_name=str(r.get("seller_name") or ""),
            seller_upi_id=str(r.get("seller_upi_id") or ""),
            city=str(r.get("city") or "Greater Noida"),
            delivery_status=str(r.get("delivery_status") or "DISPATCH_SCHEDULED"),
            payment_status=str(r.get("payment_status") or "PAID"),
        )

    return OrderRecord(
        order_id=str(r[0]),
        buyer_id=str(r[1] or ""),
        catalog_id=str(r[2] or ""),
        item_type=str(r[3] or "MEDICINE"),
        item_name=str(r[4]),
        code_or_batch=str(r[5] or ""),
        qty=int(r[6] or 1),
        unit_rate=float(r[7] or 0),
        total_amount=float(r[8] or 0),
        paid_amount=float(r[9] or 0),
        remaining_amount=float(r[10] or 0),
        payment_plan=str(r[11] or "FULL_100"),
        payment_method=str(r[12] or "UPI"),
        reference_id=str(r[13] or ""),
        seller_name=str(r[14] or ""),
        seller_upi_id=str(r[15] or ""),
        city=str(r[16] or "Greater Noida"),
        delivery_status=str(r[17] or "DISPATCH_SCHEDULED"),
        payment_status=str(r[18] or "PAID"),
    )


@router.get("/seller/catalog", response_model=list[SellerCatalogItem])
def list_seller_catalog() -> list[SellerCatalogItem]:
    init_v2_tables()
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT id, item_type, name, code_or_batch, mfg_company, mfg_date,
                   expiry_date, days_to_expiry, city, country, qty, rate,
                   details, uses, shelf_life, photos_json,
                   seller_name, seller_upi_id, seller_qr_image, seller_account_no, seller_ifsc
            FROM seller_catalog
            ORDER BY rowid DESC
            """
        ).fetchall()
    return [_row_to_catalog_item(r) for r in rows]


@router.post("/seller/catalog", response_model=SellerCatalogItem)
def publish_seller_catalog_item(payload: SellerCatalogPublishRequest) -> SellerCatalogItem:
    init_v2_tables()
    clean_name = payload.name.strip()
    if not clean_name:
        raise HTTPException(status_code=400, detail="Product name is required.")
    if payload.qty <= 0 or payload.rate <= 0:
        raise HTTPException(status_code=400, detail="Quantity and rate must be greater than 0.")

    i_type = "INSTRUMENT" if payload.item_type.strip().upper() == "INSTRUMENT" else "MEDICINE"
    item_id = (payload.id or f"cat-{uuid.uuid4().hex[:8]}").strip()
    code_val = payload.code_or_batch.strip() or ("INST-01" if i_type == "INSTRUMENT" else "MED-01")
    days_val = max(1, int(payload.days_to_expiry or 60))
    expiry_val = payload.expiry_date.strip() or f"{days_val} days remaining"

    item = SellerCatalogItem(
        id=item_id,
        item_type=i_type,
        name=clean_name,
        code_or_batch=code_val,
        mfg_company=payload.mfg_company.strip() or "Not specified",
        mfg_date=payload.mfg_date.strip() or "Not specified",
        expiry_date=expiry_val,
        days_to_expiry=days_val,
        city=payload.city.strip() or "Greater Noida",
        country=payload.country.strip() or "India",
        qty=int(payload.qty),
        rate=float(payload.rate),
        details=payload.details.strip(),
        uses=payload.uses.strip(),
        shelf_life=payload.shelf_life.strip(),
        photos=[p for p in payload.photos if isinstance(p, str) and p.strip()],
        seller_name=payload.seller_name.strip(),
        seller_upi_id=payload.seller_upi_id.strip(),
        seller_qr_image=payload.seller_qr_image.strip(),
        seller_account_no=payload.seller_account_no.strip(),
        seller_ifsc=payload.seller_ifsc.strip().upper(),
    )

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO seller_catalog (
                id, item_type, name, code_or_batch, mfg_company, mfg_date,
                expiry_date, days_to_expiry, city, country, qty, rate,
                details, uses, shelf_life, photos_json,
                seller_name, seller_upi_id, seller_qr_image, seller_account_no, seller_ifsc
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                item_type = excluded.item_type,
                name = excluded.name,
                code_or_batch = excluded.code_or_batch,
                mfg_company = excluded.mfg_company,
                mfg_date = excluded.mfg_date,
                expiry_date = excluded.expiry_date,
                days_to_expiry = excluded.days_to_expiry,
                city = excluded.city,
                country = excluded.country,
                qty = excluded.qty,
                rate = excluded.rate,
                details = excluded.details,
                uses = excluded.uses,
                shelf_life = excluded.shelf_life,
                photos_json = excluded.photos_json,
                seller_name = excluded.seller_name,
                seller_upi_id = excluded.seller_upi_id,
                seller_qr_image = excluded.seller_qr_image,
                seller_account_no = excluded.seller_account_no,
                seller_ifsc = excluded.seller_ifsc
            """,
            (
                item.id,
                item.item_type,
                item.name,
                item.code_or_batch,
                item.mfg_company,
                item.mfg_date,
                item.expiry_date,
                item.days_to_expiry,
                item.city,
                item.country,
                item.qty,
                item.rate,
                item.details,
                item.uses,
                item.shelf_life,
                json.dumps(item.photos),
                item.seller_name,
                item.seller_upi_id,
                item.seller_qr_image,
                item.seller_account_no,
                item.seller_ifsc,
            ),
        )

    return item


@router.delete("/seller/catalog/{item_id}")
def delete_seller_catalog_item(item_id: str) -> dict[str, str]:
    init_v2_tables()
    with get_conn() as conn:
        conn.execute("DELETE FROM seller_catalog WHERE id = ?", (item_id,))
    return {"id": item_id, "status": "DELETED"}


@router.post("/auth/register")
def register_user(payload: RegisterRequest) -> dict[str, str]:
    init_v2_tables()
    uid = payload.user_id.strip()
    company = payload.company_name.strip() or "Distributor Pvt Ltd"
    pwd = payload.password.strip()
    role = _normalize_role(payload.role)
    lic = payload.license_no.strip()
    gst = payload.gstin.strip()
    city = payload.hub_city.strip() or "Greater Noida"

    if not uid or not pwd:
        raise HTTPException(status_code=400, detail="User ID and password are required.")
    if len(pwd) < 4:
        raise HTTPException(status_code=400, detail="Password must be at least 4 characters.")

    with get_conn() as conn:
        existing = conn.execute(
            "SELECT user_id FROM users WHERE user_id = ?",
            (uid,),
        ).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="User ID already exists. Please Sign In.")

        conn.execute(
            """
            INSERT INTO users (
                user_id, company_name, password_hash, role, license_no, gstin, hub_city
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (uid, company, _hash_password(pwd), role, lic, gst, city),
        )

    return {
        "user_id": uid,
        "company_name": company,
        "role": role,
        "hub_city": city,
        "message": f"{role} account created successfully.",
    }


@router.post("/auth/login")
def login_user(payload: LoginRequest) -> dict[str, str]:
    init_v2_tables()
    uid = payload.user_id.strip()
    pwd = payload.password.strip()
    selected_role = _normalize_role(payload.role)

    if not uid or not pwd:
        raise HTTPException(status_code=400, detail="User ID and password are required.")

    with get_conn() as conn:
        row = conn.execute(
            "SELECT user_id, company_name, password_hash, role, hub_city FROM users WHERE user_id = ?",
            (uid,),
        ).fetchone()

    if not row:
        raise HTTPException(
            status_code=404,
            detail="Account not found. Create a Buyer/Seller account first or use Sample Login.",
        )

    stored_hash = row["password_hash"] if isinstance(row, dict) else row[2]
    company = row["company_name"] if isinstance(row, dict) else row[1]
    stored_role = _normalize_role(row["role"] if isinstance(row, dict) else row[3])
    city = (row["hub_city"] if isinstance(row, dict) else row[4]) or "Greater Noida"

    if stored_hash != _hash_password(pwd):
        raise HTTPException(status_code=401, detail="Invalid password.")

    if stored_role != selected_role:
        raise HTTPException(
            status_code=403,
            detail=f"This account is registered as {stored_role}. Please open {stored_role} Login page.",
        )

    return {
        "user_id": uid,
        "company_name": company,
        "role": stored_role,
        "hub_city": city,
        "message": f"Logged in as {stored_role}.",
    }


@router.post("/auth/send-otp")
def send_auth_otp(payload: OtpSendRequest) -> dict[str, Any]:
    init_v2_tables()
    ident = payload.identifier.strip()
    if not ident or len(ident) < 5:
        raise HTTPException(status_code=400, detail="Please enter a valid Phone No. or Email ID.")

    role = _normalize_role(payload.role)
    purpose = "REGISTER" if payload.purpose.strip().upper() == "REGISTER" else "LOGIN"
    otp_val = f"{random.randint(100000, 999999)}"
    expiry_ts = time.time() + 300.0

    with get_conn() as conn:
        _ensure_otp_table(conn)
        conn.execute(
            """
            INSERT INTO auth_otps (identifier, otp_code, purpose, role, expires_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(identifier) DO UPDATE SET
                otp_code = excluded.otp_code,
                purpose = excluded.purpose,
                role = excluded.role,
                expires_at = excluded.expires_at
            """,
            (ident.lower(), otp_val, purpose, role, expiry_ts),
        )

    return {
        "identifier": ident,
        "purpose": purpose,
        "role": role,
        "expires_in_seconds": 300,
        "dev_otp": otp_val,
        "message": f"OTP sent to {ident}.",
    }


@router.post("/auth/verify-otp")
def verify_auth_otp(payload: OtpVerifyRequest) -> dict[str, str]:
    init_v2_tables()
    ident = payload.identifier.strip()
    ident_key = ident.lower()
    code = payload.otp_code.strip()
    role = _normalize_role(payload.role)
    purpose = "REGISTER" if payload.purpose.strip().upper() == "REGISTER" else "LOGIN"

    if not ident or not code:
        raise HTTPException(status_code=400, detail="Phone/Email and 6-digit OTP are required.")

    with get_conn() as conn:
        _ensure_otp_table(conn)
        otp_row = conn.execute(
            """
            SELECT otp_code, purpose, role, expires_at
            FROM auth_otps
            WHERE identifier = ?
            """,
            (ident_key,),
        ).fetchone()

        if not otp_row:
            raise HTTPException(status_code=400, detail="OTP not found. Please click Send OTP first.")

        stored_otp = str(otp_row["otp_code"] if isinstance(otp_row, dict) else otp_row[0])
        expires_at = float(otp_row["expires_at"] if isinstance(otp_row, dict) else otp_row[3])

        if time.time() > expires_at:
            conn.execute("DELETE FROM auth_otps WHERE identifier = ?", (ident_key,))
            raise HTTPException(status_code=400, detail="OTP expired. Please request a new OTP.")

        if code != stored_otp:
            raise HTTPException(status_code=401, detail="Invalid OTP code.")

        conn.execute("DELETE FROM auth_otps WHERE identifier = ?", (ident_key,))

        if purpose == "REGISTER":
            created_uid = (payload.user_id.strip() or ident).strip()
            company = (
                payload.company_name.strip()
                or f"{ident} {'Buyer' if role == 'BUYER' else 'Seller'}"
            )
            pwd_hash = _hash_password((payload.password or "otp_verified").strip() or "otp_verified")
            city = payload.hub_city.strip() or "Greater Noida"

            existing = conn.execute(
                "SELECT user_id FROM users WHERE user_id = ? OR lower(user_id) = ?",
                (created_uid, ident_key),
            ).fetchone()
            if existing:
                raise HTTPException(
                    status_code=409,
                    detail="Account with this User ID / Phone / Email already exists. Please Login.",
                )

            conn.execute(
                """
                INSERT INTO users (
                    user_id, company_name, password_hash, role, license_no, gstin, hub_city
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    created_uid,
                    company,
                    pwd_hash,
                    role,
                    payload.license_no.strip(),
                    payload.gstin.strip(),
                    city,
                ),
            )
            return {
                "user_id": created_uid,
                "company_name": company,
                "role": role,
                "hub_city": city,
                "message": f"{role} account created & verified via OTP.",
            }

        user_row = conn.execute(
            """
            SELECT user_id, company_name, role, hub_city
            FROM users
            WHERE user_id = ? OR lower(user_id) = ?
            """,
            (ident, ident_key),
        ).fetchone()

        if user_row:
            uid_val = str(user_row["user_id"] if isinstance(user_row, dict) else user_row[0])
            comp_val = str(user_row["company_name"] if isinstance(user_row, dict) else user_row[1])
            role_val = _normalize_role(
                str(user_row["role"] if isinstance(user_row, dict) else user_row[2])
            )
            city_val = str(
                (user_row["hub_city"] if isinstance(user_row, dict) else user_row[3])
                or "Greater Noida"
            )
            return {
                "user_id": uid_val,
                "company_name": comp_val,
                "role": role_val,
                "hub_city": city_val,
                "message": f"Logged in via OTP as {role_val}.",
            }

        auto_company = f"{ident} {'Buyer' if role == 'BUYER' else 'Seller'}"
        conn.execute(
            """
            INSERT INTO users (
                user_id, company_name, password_hash, role, license_no, gstin, hub_city
            )
            VALUES (?, ?, ?, ?, '', '', 'Greater Noida')
            """,
            (ident, auto_company, _hash_password("otp_verified"), role),
        )
        return {
            "user_id": ident,
            "company_name": auto_company,
            "role": role,
            "hub_city": "Greater Noida",
            "message": f"Verified via OTP and logged in as {role}.",
        }


@router.post("/ai/product-insights")
def generate_ai_product_insights(payload: AiProductInsightRequest) -> dict[str, str]:
    raw_text = f"{payload.sku_name} {payload.photo_name} {payload.category}".strip().lower()

    if any(k in raw_text for k in ["paracetamol", "dolo", "fever", "analgesic", "ibuprofen"]):
        return {
            "uses": "Antipyretic and analgesic relief for fever, body ache, headache, and mild-to-moderate pain.",
            "shelf_life": "24–36 months from manufacturing (store below 25°C in a dry place).",
        }
    if any(k in raw_text for k in ["azithro", "amoxicillin", "antibiotic", "cef", "augmentin"]):
        return {
            "uses": "Broad-spectrum antibacterial therapy for respiratory, throat, skin, and soft-tissue infections under medical guidance.",
            "shelf_life": "24 months from manufacturing (keep sealed away from direct sunlight and moisture).",
        }
    if any(k in raw_text for k in ["oximeter", "ecg", "monitor", "stethoscope", "instrument", "syringe", "bp"]):
        return {
            "uses": "Clinical monitoring, diagnostic assessment, and hospital patient-care procedures.",
            "shelf_life": "36–60 months device/sterile life (inspect calibration and sterile seal before use).",
        }
    if any(k in raw_text for k in ["insulin", "vaccine", "cold", "injection", "inj"]):
        return {
            "uses": "Targeted clinical administration for acute or chronic hospital treatment protocols.",
            "shelf_life": "18–24 months under uninterrupted cold-chain refrigeration (2°C–8°C).",
        }

    item_label = payload.sku_name.strip() or payload.photo_name.strip() or "Medical Stock Item"
    return {
        "uses": f"General pharmaceutical / hospital supply use for {item_label}; verify clinical indication and batch label prior to dispensing.",
        "shelf_life": "24 months from manufacturing date (store in a cool, dry, ventilated hub).",
    }


@router.get("/peers", response_model=list[PeerItem])
def get_peers() -> list[PeerItem]:
    init_v2_tables()
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT id, counterparty_name, city, distance_km, fast_sku_name, fast_sku_rate
            FROM peers
            ORDER BY distance_km ASC
            """
        ).fetchall()

    results: list[PeerItem] = []
    for r in rows:
        if isinstance(r, dict):
            results.append(PeerItem(**r))
        else:
            results.append(
                PeerItem(
                    id=r[0],
                    counterparty_name=r[1],
                    city=r[2],
                    distance_km=float(r[3]),
                    fast_sku_name=r[4],
                    fast_sku_rate=float(r[5]),
                )
            )
    return results


@router.post("/peers", response_model=PeerItem)
def add_peer(peer: PeerItem) -> PeerItem:
    init_v2_tables()
    if not peer.counterparty_name.strip():
        raise HTTPException(status_code=400, detail="Counterparty name is required")

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO peers (
                id, counterparty_name, city, distance_km, fast_sku_name, fast_sku_rate
            ) VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                counterparty_name = excluded.counterparty_name,
                city = excluded.city,
                distance_km = excluded.distance_km,
                fast_sku_name = excluded.fast_sku_name,
                fast_sku_rate = excluded.fast_sku_rate
            """,
            (
                peer.id,
                peer.counterparty_name.strip(),
                peer.city.strip(),
                peer.distance_km,
                peer.fast_sku_name.strip(),
                peer.fast_sku_rate,
            ),
        )
    return peer


@router.post("/batches")
def create_custom_batch(payload: CustomBatchCreate) -> dict[str, Any]:
    init_v2_tables()
    sku = payload.sku_name.strip()
    batch_no = payload.batch_number.strip()
    if not sku or not batch_no:
        raise HTTPException(status_code=400, detail="Medicine / SKU name and batch number are required.")
    if payload.available_qty <= 0 or payload.unit_rate <= 0:
        raise HTTPException(status_code=400, detail="Quantity and unit rate must be greater than 0.")

    batch_id = (payload.id or f"med-{batch_no.lower()}-{abs(hash(sku)) % 10000}").strip()
    expiry_val = payload.expiry_date.strip() or f"{max(1, payload.days_to_expiry)} days remaining"

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO batches (
                id, sku_name, batch_number, expiry_date, days_to_expiry,
                available_qty, unit_rate, avg_daily_sales_qty, city, distance_km, is_listed
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                sku_name = excluded.sku_name,
                batch_number = excluded.batch_number,
                expiry_date = excluded.expiry_date,
                days_to_expiry = excluded.days_to_expiry,
                available_qty = excluded.available_qty,
                unit_rate = excluded.unit_rate,
                avg_daily_sales_qty = excluded.avg_daily_sales_qty,
                city = excluded.city,
                distance_km = excluded.distance_km,
                is_listed = excluded.is_listed
            """,
            (
                batch_id,
                sku,
                batch_no,
                expiry_val,
                int(payload.days_to_expiry),
                int(payload.available_qty),
                float(payload.unit_rate),
                float(payload.avg_daily_sales_qty),
                payload.city.strip() or "Greater Noida",
                float(payload.distance_km),
                int(payload.is_listed),
            ),
        )

    return {
        "id": batch_id,
        "sku_name": sku,
        "batch_number": batch_no,
        "expiry_date": expiry_val,
        "days_to_expiry": int(payload.days_to_expiry),
        "available_qty": int(payload.available_qty),
        "unit_rate": float(payload.unit_rate),
        "city": payload.city.strip() or "Greater Noida",
        "distance_km": float(payload.distance_km),
    }


@router.get("/products/sample-csv")
def download_sample_products_csv() -> Response:
    sample_content = (
        "sku_name,batch_number,days_to_expiry,available_qty,unit_rate,city,distance_km\n"
        "Paracetamol 650mg Strip,PCM-2026A,45,300,32.50,Greater Noida,8.5\n"
        "Amoxicillin 500mg Cap,AMX-8841,60,150,118.00,Noida,14.0\n"
        "Digital Pulse Oximeter,OXY-901,365,40,850.00,Delhi NCR,22.0\n"
    )
    return Response(
        content=sample_content,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=stockswap_products_template.csv"},
    )


@router.post("/products/upload-csv")
async def upload_products_csv(file: UploadFile = File(...)) -> dict[str, Any]:
    init_v2_tables()
    if not file.filename or not file.filename.lower().endswith(".csv"):
        raise HTTPException(status_code=400, detail="Please upload a valid .csv file.")

    raw_bytes = await file.read()
    try:
        decoded = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        decoded = raw_bytes.decode("latin-1")

    reader = csv.DictReader(io.StringIO(decoded))
    if not reader.fieldnames:
        raise HTTPException(status_code=400, detail="CSV file is empty or missing headers.")

    inserted_count = 0
    skipped_rows = 0

    with get_conn() as conn:
        for idx, row in enumerate(reader, start=1):
            norm = {(k or "").strip().lower(): (v or "").strip() for k, v in row.items()}
            sku = (
                norm.get("sku_name")
                or norm.get("product_name")
                or norm.get("medicine_name")
                or ""
            )
            batch_no = norm.get("batch_number") or norm.get("batch_no") or f"BATCH-{idx}"

            if not sku:
                skipped_rows += 1
                continue

            try:
                days = int(float(norm.get("days_to_expiry") or norm.get("expiry_days") or 60))
                qty = int(
                    float(
                        norm.get("available_qty")
                        or norm.get("qty")
                        or norm.get("quantity")
                        or 0
                    )
                )
                rate = float(norm.get("unit_rate") or norm.get("rate") or norm.get("price") or 0)
                dist = float(norm.get("distance_km") or 10.0)
            except ValueError:
                skipped_rows += 1
                continue

            if qty <= 0 or rate <= 0:
                skipped_rows += 1
                continue

            city = norm.get("city") or norm.get("hub") or "Greater Noida"
            batch_id = f"csv-{batch_no.lower()}-{uuid.uuid4().hex[:6]}"
            expiry_val = f"{max(1, days)} days remaining"

            conn.execute(
                """
                INSERT INTO batches (
                    id, sku_name, batch_number, expiry_date, days_to_expiry,
                    available_qty, unit_rate, avg_daily_sales_qty, city, distance_km, is_listed
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
                """,
                (
                    batch_id,
                    sku,
                    batch_no,
                    expiry_val,
                    max(1, days),
                    qty,
                    rate,
                    1.0,
                    city,
                    max(0.0, dist),
                ),
            )
            inserted_count += 1

    if inserted_count == 0:
        raise HTTPException(
            status_code=400,
            detail="No valid product rows found. Ensure columns: sku_name, batch_number, days_to_expiry, available_qty, unit_rate.",
        )

    return {
        "uploaded_count": inserted_count,
        "skipped_rows": skipped_rows,
        "message": f"Successfully uploaded {inserted_count} products for sale.",
    }


@router.get("/blood/requests", response_model=list[BloodRequestItem])
def list_blood_requests() -> list[BloodRequestItem]:
    init_v2_tables()
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT id, request_type, blood_group, component_type, units,
                   city, urgency, delivery_option, delivery_date, delivery_time,
                   contact_name, notes, status, payment_status, payment_method
            FROM blood_requests
            ORDER BY rowid DESC
            """
        ).fetchall()

    items: list[BloodRequestItem] = []
    for r in rows:
        if isinstance(r, dict):
            items.append(BloodRequestItem(**r))
        else:
            items.append(
                BloodRequestItem(
                    id=r[0],
                    request_type=r[1],
                    blood_group=r[2],
                    component_type=r[3],
                    units=int(r[4]),
                    city=r[5],
                    urgency=r[6],
                    delivery_option=r[7] or "Express Cold-Chain / Van",
                    delivery_date=r[8] or "",
                    delivery_time=r[9] or "",
                    contact_name=r[10] or "",
                    notes=r[11] or "",
                    status=r[12],
                    payment_status=r[13] or "UNPAID",
                    payment_method=r[14] or "",
                )
            )
    return items


@router.post("/blood/requests", response_model=BloodRequestItem)
def create_blood_request(payload: BloodRequestCreate) -> BloodRequestItem:
    init_v2_tables()
    req_type = payload.request_type.strip().upper()
    if req_type not in {"BUY", "DONATE"}:
        raise HTTPException(status_code=400, detail="request_type must be BUY or DONATE.")

    bg = payload.blood_group.strip().upper()
    valid_groups = {"A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"}
    if bg not in valid_groups:
        raise HTTPException(status_code=400, detail="Invalid blood group.")

    if payload.units <= 0:
        raise HTTPException(status_code=400, detail="Units must be greater than 0.")

    new_id = f"bld-{uuid.uuid4().hex[:8]}"
    item = BloodRequestItem(
        id=new_id,
        request_type=req_type,
        blood_group=bg,
        component_type=payload.component_type.strip() or "Whole Blood",
        units=int(payload.units),
        city=payload.city.strip() or "Greater Noida",
        urgency=payload.urgency.strip() or "Standard",
        delivery_option=payload.delivery_option.strip() or "Express Cold-Chain / Van",
        delivery_date=payload.delivery_date.strip(),
        delivery_time=payload.delivery_time.strip(),
        contact_name=payload.contact_name.strip(),
        notes=payload.notes.strip(),
        status="OPEN",
        payment_status="NOT_APPLICABLE" if req_type == "DONATE" else "UNPAID",
        payment_method="",
    )

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO blood_requests (
                id, request_type, blood_group, component_type, units,
                city, urgency, delivery_option, delivery_date, delivery_time,
                contact_name, notes, status, payment_status, payment_method
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                item.id,
                item.request_type,
                item.blood_group,
                item.component_type,
                item.units,
                item.city,
                item.urgency,
                item.delivery_option,
                item.delivery_date,
                item.delivery_time,
                item.contact_name,
                item.notes,
                item.status,
                item.payment_status,
                item.payment_method,
            ),
        )
    return item


@router.post("/blood/requests/{request_id}/fulfill")
def fulfill_blood_request(request_id: str) -> dict[str, str]:
    init_v2_tables()
    with get_conn() as conn:
        row = conn.execute(
            "SELECT id FROM blood_requests WHERE id = ?",
            (request_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Blood request not found.")
        conn.execute(
            "UPDATE blood_requests SET status = 'COORDINATED' WHERE id = ?",
            (request_id,),
        )
    return {"id": request_id, "status": "COORDINATED"}


@router.get("/medical/requirements", response_model=list[MedicalRequirementItem])
def list_medical_requirements() -> list[MedicalRequirementItem]:
    init_v2_tables()
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT id, request_type, item_name, category, quantity,
                   city, urgency, delivery_option, delivery_date, delivery_time,
                   contact_name, specs, status, payment_status, payment_method
            FROM medical_requirements
            ORDER BY rowid DESC
            """
        ).fetchall()

    items: list[MedicalRequirementItem] = []
    for r in rows:
        if isinstance(r, dict):
            items.append(MedicalRequirementItem(**r))
        else:
            items.append(
                MedicalRequirementItem(
                    id=r[0],
                    request_type=r[1],
                    item_name=r[2],
                    category=r[3],
                    quantity=int(r[4]),
                    city=r[5],
                    urgency=r[6],
                    delivery_option=r[7] or "Standard Hub Delivery",
                    delivery_date=r[8] or "",
                    delivery_time=r[9] or "",
                    contact_name=r[10] or "",
                    specs=r[11] or "",
                    status=r[12],
                    payment_status=r[13] or "UNPAID",
                    payment_method=r[14] or "",
                )
            )
    return items


@router.post("/medical/requirements", response_model=MedicalRequirementItem)
def create_medical_requirement(payload: MedicalRequirementCreate) -> MedicalRequirementItem:
    init_v2_tables()
    req_type = payload.request_type.strip().upper()
    if req_type not in {"PROCURE", "SUPPLY"}:
        raise HTTPException(status_code=400, detail="request_type must be PROCURE or SUPPLY.")

    name = payload.item_name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Instrument or medical item name is required.")
    if payload.quantity <= 0:
        raise HTTPException(status_code=400, detail="Quantity must be greater than 0.")

    new_id = f"medreq-{uuid.uuid4().hex[:8]}"
    item = MedicalRequirementItem(
        id=new_id,
        request_type=req_type,
        item_name=name,
        category=payload.category.strip() or "Hospital Instrument",
        quantity=int(payload.quantity),
        city=payload.city.strip() or "Greater Noida",
        urgency=payload.urgency.strip() or "Standard",
        delivery_option=payload.delivery_option.strip() or "Standard Hub Delivery",
        delivery_date=payload.delivery_date.strip(),
        delivery_time=payload.delivery_time.strip(),
        contact_name=payload.contact_name.strip(),
        specs=payload.specs.strip(),
        status="OPEN",
        payment_status="UNPAID",
        payment_method="",
    )

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO medical_requirements (
                id, request_type, item_name, category, quantity,
                city, urgency, delivery_option, delivery_date, delivery_time,
                contact_name, specs, status, payment_status, payment_method
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                item.id,
                item.request_type,
                item.item_name,
                item.category,
                item.quantity,
                item.city,
                item.urgency,
                item.delivery_option,
                item.delivery_date,
                item.delivery_time,
                item.contact_name,
                item.specs,
                item.status,
                item.payment_status,
                item.payment_method,
            ),
        )
    return item


@router.post("/medical/requirements/{req_id}/fulfill")
def fulfill_medical_requirement(req_id: str) -> dict[str, str]:
    init_v2_tables()
    with get_conn() as conn:
        row = conn.execute(
            "SELECT id FROM medical_requirements WHERE id = ?",
            (req_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Medical requirement not found.")
        conn.execute(
            "UPDATE medical_requirements SET status = 'FULFILLED' WHERE id = ?",
            (req_id,),
        )
    return {"id": req_id, "status": "FULFILLED"}


@router.get("/payments", response_model=list[PaymentRecord])
def list_payments() -> list[PaymentRecord]:
    init_v2_tables()
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT payment_id, target_type, target_id, amount,
                   total_amount, remaining_at_delivery, payment_plan,
                   payment_method, reference_id, payer_id,
                   receiver_name, receiver_account_no, receiver_ifsc, receiver_upi_id, status
            FROM payments
            ORDER BY rowid DESC
            """
        ).fetchall()

    records: list[PaymentRecord] = []
    for r in rows:
        if isinstance(r, dict):
            records.append(PaymentRecord(**r))
        else:
            records.append(
                PaymentRecord(
                    payment_id=str(r[0]),
                    target_type=str(r[1]),
                    target_id=str(r[2]),
                    amount=float(r[3]),
                    total_amount=float(r[4] or r[3]),
                    remaining_at_delivery=float(r[5] or 0),
                    payment_plan=str(r[6] or "FULL_100"),
                    payment_method=str(r[7]),
                    reference_id=str(r[8] or ""),
                    payer_id=str(r[9] or ""),
                    receiver_name=str(r[10] or ""),
                    receiver_account_no=str(r[11] or ""),
                    receiver_ifsc=str(r[12] or ""),
                    receiver_upi_id=str(r[13] or ""),
                    status=str(r[14] or "PAID"),
                )
            )
    return records


@router.post("/payments", response_model=PaymentRecord)
def create_payment(payload: PaymentCreate) -> PaymentRecord:
    init_v2_tables()
    t_type = payload.target_type.strip().upper()
    if t_type not in {"CATALOG", "BLOOD", "MEDICAL"}:
        raise HTTPException(status_code=400, detail="target_type must be CATALOG, BLOOD, or MEDICAL.")
    if payload.amount <= 0:
        raise HTTPException(status_code=400, detail="Payment amount must be greater than 0.")

    plan = (
        "ADVANCE_40_DELIVERY_60"
        if payload.payment_plan.strip().upper() == "ADVANCE_40_DELIVERY_60"
        else "FULL_100"
    )
    total_amt = float(
        payload.total_amount if payload.total_amount and payload.total_amount > 0 else payload.amount
    )
    rem_amt = (
        round(max(0.0, total_amt - float(payload.amount)), 2)
        if plan == "ADVANCE_40_DELIVERY_60"
        else 0.0
    )

    method = payload.payment_method.strip() or "UPI"
    ref_id = payload.reference_id.strip() or f"TXN-{uuid.uuid4().hex[:8].upper()}"
    pay_id = f"pay-{uuid.uuid4().hex[:8]}"

    rec = PaymentRecord(
        payment_id=pay_id,
        target_type=t_type,
        target_id=payload.target_id.strip(),
        amount=float(payload.amount),
        total_amount=total_amt,
        remaining_at_delivery=rem_amt,
        payment_plan=plan,
        payment_method=method,
        reference_id=ref_id,
        payer_id=payload.payer_id.strip(),
        receiver_name=payload.receiver_name.strip(),
        receiver_account_no=payload.receiver_account_no.strip(),
        receiver_ifsc=payload.receiver_ifsc.strip().upper(),
        receiver_upi_id=payload.receiver_upi_id.strip(),
        status="PARTIAL_40_PAID" if plan == "ADVANCE_40_DELIVERY_60" else "PAID",
    )

    with get_conn() as conn:
        if t_type == "BLOOD":
            conn.execute(
                """
                UPDATE blood_requests
                SET payment_status = ?, payment_method = ?
                WHERE id = ?
                """,
                (rec.status, method, rec.target_id),
            )
        elif t_type == "MEDICAL":
            conn.execute(
                """
                UPDATE medical_requirements
                SET payment_status = ?, payment_method = ?
                WHERE id = ?
                """,
                (rec.status, method, rec.target_id),
            )

        conn.execute(
            """
            INSERT INTO payments (
                payment_id, target_type, target_id, amount,
                total_amount, remaining_at_delivery, payment_plan,
                payment_method, reference_id, payer_id,
                receiver_name, receiver_account_no, receiver_ifsc, receiver_upi_id, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                rec.payment_id,
                rec.target_type,
                rec.target_id,
                rec.amount,
                rec.total_amount,
                rec.remaining_at_delivery,
                rec.payment_plan,
                rec.payment_method,
                rec.reference_id,
                rec.payer_id,
                rec.receiver_name,
                rec.receiver_account_no,
                rec.receiver_ifsc,
                rec.receiver_upi_id,
                rec.status,
            ),
        )

    return rec


@router.get("/orders", response_model=list[OrderRecord])
def list_orders(buyer_id: str | None = None) -> list[OrderRecord]:
    init_v2_tables()
    with get_conn() as conn:
        _ensure_orders_table(conn)
        if buyer_id and buyer_id.strip():
            rows = conn.execute(
                """
                SELECT order_id, buyer_id, catalog_id, item_type, item_name, code_or_batch,
                       qty, unit_rate, total_amount, paid_amount, remaining_amount,
                       payment_plan, payment_method, reference_id, seller_name, seller_upi_id,
                       city, delivery_status, payment_status
                FROM orders
                WHERE buyer_id = ? OR buyer_id = ''
                ORDER BY rowid DESC
                """,
                (buyer_id.strip(),),
            ).fetchall()
        else:
            rows = conn.execute(
                """
                SELECT order_id, buyer_id, catalog_id, item_type, item_name, code_or_batch,
                       qty, unit_rate, total_amount, paid_amount, remaining_amount,
                       payment_plan, payment_method, reference_id, seller_name, seller_upi_id,
                       city, delivery_status, payment_status
                FROM orders
                ORDER BY rowid DESC
                """
            ).fetchall()
    return [_row_to_order(r) for r in rows]


@router.post("/orders", response_model=OrderRecord)
def create_order(payload: OrderCreateRequest) -> OrderRecord:
    init_v2_tables()
    if payload.qty <= 0 or payload.total_amount <= 0:
        raise HTTPException(status_code=400, detail="Order quantity and total amount must be > 0.")

    plan = (
        "ADVANCE_40_DELIVERY_60"
        if payload.payment_plan.strip().upper() == "ADVANCE_40_DELIVERY_60"
        else "FULL_100"
    )
    total_amt = round(float(payload.total_amount), 2)
    paid_amt = round(float(payload.paid_amount), 2)
    rem_amt = (
        round(max(0.0, total_amt - paid_amt), 2)
        if plan == "ADVANCE_40_DELIVERY_60"
        else 0.0
    )
    ref_id = payload.reference_id.strip() or f"ORD-TXN-{uuid.uuid4().hex[:8].upper()}"
    new_order_id = f"ord-{uuid.uuid4().hex[:8]}"
    pay_status = "ADVANCE_40_PAID" if rem_amt > 0 else "PAID"
    deliv_status = "AWAITING_DELIVERY_SETTLEMENT" if rem_amt > 0 else "OUT_FOR_DELIVERY"

    order = OrderRecord(
        order_id=new_order_id,
        buyer_id=payload.buyer_id.strip(),
        catalog_id=payload.catalog_id.strip(),
        item_type="INSTRUMENT" if payload.item_type.strip().upper() == "INSTRUMENT" else "MEDICINE",
        item_name=payload.item_name.strip(),
        code_or_batch=payload.code_or_batch.strip(),
        qty=int(payload.qty),
        unit_rate=float(payload.unit_rate),
        total_amount=total_amt,
        paid_amount=paid_amt,
        remaining_amount=rem_amt,
        payment_plan=plan,
        payment_method=payload.payment_method.strip() or "UPI",
        reference_id=ref_id,
        seller_name=payload.seller_name.strip(),
        seller_upi_id=payload.seller_upi_id.strip(),
        city=payload.city.strip() or "Greater Noida",
        delivery_status=deliv_status,
        payment_status=pay_status,
    )

    with get_conn() as conn:
        _ensure_orders_table(conn)
        conn.execute(
            """
            INSERT INTO orders (
                order_id, buyer_id, catalog_id, item_type, item_name, code_or_batch,
                qty, unit_rate, total_amount, paid_amount, remaining_amount,
                payment_plan, payment_method, reference_id, seller_name, seller_upi_id,
                city, delivery_status, payment_status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                order.order_id,
                order.buyer_id,
                order.catalog_id,
                order.item_type,
                order.item_name,
                order.code_or_batch,
                order.qty,
                order.unit_rate,
                order.total_amount,
                order.paid_amount,
                order.remaining_amount,
                order.payment_plan,
                order.payment_method,
                order.reference_id,
                order.seller_name,
                order.seller_upi_id,
                order.city,
                order.delivery_status,
                order.payment_status,
            ),
        )

    return order


@router.post("/orders/{order_id}/settle-remaining", response_model=OrderRecord)
def settle_remaining_order_payment(order_id: str) -> OrderRecord:
    init_v2_tables()
    with get_conn() as conn:
        _ensure_orders_table(conn)
        row = conn.execute(
            """
            SELECT order_id, buyer_id, catalog_id, item_type, item_name, code_or_batch,
                   qty, unit_rate, total_amount, paid_amount, remaining_amount,
                   payment_plan, payment_method, reference_id, seller_name, seller_upi_id,
                   city, delivery_status, payment_status
            FROM orders
            WHERE order_id = ?
            """,
            (order_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Order not found.")

        existing = _row_to_order(row)
        conn.execute(
            """
            UPDATE orders
            SET paid_amount = total_amount,
                remaining_amount = 0,
                payment_status = 'PAID',
                delivery_status = 'DELIVERED_AND_SETTLED'
            WHERE order_id = ?
            """,
            (order_id,),
        )

    return OrderRecord(
        **{
            **existing.model_dump(),
            "paid_amount": existing.total_amount,
            "remaining_amount": 0.0,
            "payment_status": "PAID",
            "delivery_status": "DELIVERED_AND_SETTLED",
        }
    )

def validate_medical_batch(item_type: str, days_to_expiry: int, batch_no: str | None = None) -> dict:
    norm_type = (item_type or "general").strip().lower()
    if norm_type in {"medicine", "medicines", "pharma", "blood"} and days_to_expiry <= 0:
        raise ValueError("Expired medical/blood batch cannot be listed")
    if norm_type in {"instrument", "hospital_instrument"} and not (batch_no and batch_no.strip()):
        raise ValueError("Batch or serial number is required for hospital instruments")
    return {"item_type": norm_type, "days_to_expiry": days_to_expiry, "valid": True}


def calculate_payment_and_delivery(
    total_amount: float,
    payment_method: str = "UPI",
    advance_pct: float = 40.0,
    delivery_slot: str = "Morning (9 AM - 12 PM)",
    is_blood_donation: bool = False,
) -> dict:
    if is_blood_donation:
        return {
            "mode": "BLOOD_DONATION",
            "total_amount": 0.0,
            "advance_due": 0.0,
            "balance_due": 0.0,
            "payment_method": "NONE_DONATION",
            "delivery_slot": delivery_slot,
        }
    adv = round(max(0.0, float(total_amount)) * (float(advance_pct) / 100.0), 2)
    bal = round(max(0.0, float(total_amount)) - adv, 2)
    method = (payment_method or "UPI").upper()
    if method not in {"UPI", "QR", "BANK_TRANSFER", "CASH"}:
        method = "UPI"
    return {
        "mode": "COMMERCIAL_ORDER",
        "total_amount": round(float(total_amount), 2),
        "advance_pct": float(advance_pct),
        "advance_due": adv,
        "balance_due": bal,
        "payment_method": method,
        "delivery_slot": delivery_slot,
    }
