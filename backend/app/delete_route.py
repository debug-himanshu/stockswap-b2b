import sqlite3
from fastapi import APIRouter, HTTPException
from .db import DB_PATH, get_batch, list_batches

router = APIRouter()


@router.delete("/api/v1/batches/{batch_id}")
def delete_batch(batch_id: str):
    existing = get_batch(batch_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Batch not found")

    conn = sqlite3.connect(DB_PATH)
    try:
        with conn:
            conn.execute("DELETE FROM batches WHERE id = ?", (batch_id,))
    finally:
        conn.close()

    return {"deleted_id": batch_id, "batches": list_batches()}
