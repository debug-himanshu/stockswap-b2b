import sqlite3
from datetime import date, timedelta
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from app.db import DB_PATH, get_batch, init_db, list_batches, set_meta

router = APIRouter()


class UpdateBatchRequest(BaseModel):
    sku_name: str = Field(..., min_length=1)
    batch_number: str = Field(..., min_length=1)
    days_to_expiry: int = Field(..., ge=1, le=3650)
    available_qty: float = Field(..., gt=0)
    unit_rate: float = Field(..., gt=0)
    avg_daily_sales_qty: float = Field(..., gt=0)
    city: str = Field(..., min_length=1)


@router.put("/api/v1/batches/{batch_id}")
def update_batch_endpoint(batch_id: str, req: UpdateBatchRequest):
    existing = get_batch(batch_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Batch not found")

    updated = existing.model_copy(
        update={
            "sku_name": req.sku_name.strip(),
            "batch_number": req.batch_number.strip(),
            "expiry_date": date.today() + timedelta(days=int(req.days_to_expiry)),
            "days_to_expiry": int(req.days_to_expiry),
            "available_qty": float(req.available_qty),
            "unit_rate": float(req.unit_rate),
            "avg_daily_sales_qty": float(req.avg_daily_sales_qty),
            "city": req.city.strip(),
        }
    )

    conn = sqlite3.connect(DB_PATH)
    try:
        with conn:
            conn.execute(
                "UPDATE batches SET payload_json = ? WHERE id = ?",
                (updated.model_dump_json(), batch_id),
            )
    finally:
        conn.close()

    return {"batch": updated, "batches": list_batches()}


@router.post("/api/v1/admin/reset-demo")
def reset_demo_data():
    conn = sqlite3.connect(DB_PATH)
    try:
        with conn:
            conn.execute("DROP TABLE IF EXISTS batches")
            conn.execute("DROP TABLE IF EXISTS matches")
            conn.execute("DROP TABLE IF EXISTS vouchers")
            conn.execute("DROP TABLE IF EXISTS meta")
    finally:
        conn.close()

    init_db()
    set_meta("Sharma Distributors Pvt Ltd", "Reset to Demo Seed")
    return {"status": "reset_ok", "batches": list_batches()}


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


BLOOD_SOURCES_SEED = [
    {
        "id": "bld-01",
        "center_name": "Greater Noida Blood Bank & Trauma Hub",
        "city": "Greater Noida",
        "distance_km": 4.2,
        "blood_groups": ["O+", "A+", "B+", "AB+"],
        "mode": "BOTH",
        "units_available": 18,
        "quick_delivery_eta_mins": 25,
        "cold_chain_ready": True,
        "contact": "+91-98100-11201",
    },
    {
        "id": "bld-02",
        "center_name": "Metro LifeCare Hospital Blood Center",
        "city": "Greater Noida West",
        "distance_km": 11.8,
        "blood_groups": ["O-", "O+", "B-", "AB-"],
        "mode": "ORDER_AND_DONATION",
        "units_available": 9,
        "quick_delivery_eta_mins": 35,
        "cold_chain_ready": True,
        "contact": "+91-98100-11202",
    },
    {
        "id": "bld-03",
        "center_name": "Noida Sector 18 RedCross Component Unit",
        "city": "Noida",
        "distance_km": 22.5,
        "blood_groups": ["A+", "A-", "B+", "O+"],
        "mode": "BOTH",
        "units_available": 14,
        "quick_delivery_eta_mins": 45,
        "cold_chain_ready": True,
        "contact": "+91-98100-11203",
    },
    {
        "id": "bld-04",
        "center_name": "Ghaziabad Emergency Plasma & Blood Depot",
        "city": "Ghaziabad",
        "distance_km": 28.4,
        "blood_groups": ["B+", "O+", "AB+"],
        "mode": "ORDER_ONLY",
        "units_available": 6,
        "quick_delivery_eta_mins": 55,
        "cold_chain_ready": True,
        "contact": "+91-98100-11204",
    },
]


def get_blood_options_within_radius(
    radius_km: float = 30.0,
    blood_group: str | None = None,
    flow_type: str | None = None,
) -> list[dict]:
    max_r = max(1.0, float(radius_km))
    bg = (blood_group or "").strip().upper()
    ft = (flow_type or "").strip().upper()
    results = []
    for item in BLOOD_SOURCES_SEED:
        if item["distance_km"] > max_r:
            continue
        if bg and bg != "ALL" and bg not in item["blood_groups"]:
            continue
        if ft == "DONATE" and item["mode"] == "ORDER_ONLY":
            continue
        results.append({**item, "within_radius_km": max_r})
    results.sort(key=lambda x: (x["distance_km"], x["quick_delivery_eta_mins"]))
    return results
