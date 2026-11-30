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
