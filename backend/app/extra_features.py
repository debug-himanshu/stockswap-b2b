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
