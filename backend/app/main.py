from app.extra_features import get_blood_options_within_radius
from datetime import date, timedelta
import hmac
import os
from typing import Optional
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from .db import (
    get_batch,
    get_conn,
    get_voucher,
    list_batches,
    set_meta,
    update_voucher,
    upsert_batches,
)
from .matcher import generate_matches_for_listing
from .schemas import (
    BatchItem,
    CreateListingRequest,
    ListingMode,
    MatchCard,
    TallySyncPayload,
    TallySyncStatus,
    VoucherItem,
)
from .xml_builder import build_tally_voucher_xml
from .company_profile import router as company_profile_router
from .workflow_v2 import router as workflow_v2_router
from .extra_features import router as extra_features_router
from .delete_route import router as delete_batch_router
from .scheme_guard import router as schemeguard_router

APP_ENV = os.getenv("APP_ENV", "development").strip()
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./stockswap.db").strip()

DEFAULT_API_KEY = "AQ.Ab8RN6L_haaxIhmfegWuEND5eUed1GGPZazL9cBXTSCbV9eZbA"
API_KEY = os.getenv("API_KEY", DEFAULT_API_KEY).strip()

raw_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173",
)
allowed_origins = [origin.strip() for origin in raw_origins.split(",") if origin.strip()]

app = FastAPI(title="Dead-Stock Barter & Liquidation API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def verify_api_key(
    x_api_key: Optional[str] = Header(default=None, alias="X-API-Key"),
) -> None:
    if not API_KEY:
        return
    if not x_api_key or not hmac.compare_digest(x_api_key, API_KEY):
        raise HTTPException(status_code=401, detail="Invalid or missing API key")


app.include_router(company_profile_router)
app.include_router(workflow_v2_router)
app.include_router(extra_features_router)
app.include_router(delete_batch_router)
app.include_router(schemeguard_router)

today = date.today()

BATCHES: dict[str, BatchItem] = {
    "b1": BatchItem(
        id="b1",
        sku_name="Augmentin 625 Duo (10s)",
        batch_number="B9042",
        expiry_date=today + timedelta(days=42),
        days_to_expiry=42,
        available_qty=420,
        unit_rate=180.0,
        avg_daily_sales_qty=1.2,
        city="Noida",
        distance_km=14.5,
    ),
    "b2": BatchItem(
        id="b2",
        sku_name="Pan-D Capsule (15s)",
        batch_number="PD310",
        expiry_date=today + timedelta(days=26),
        days_to_expiry=26,
        available_qty=600,
        unit_rate=110.0,
        avg_daily_sales_qty=2.0,
        city="Ghaziabad",
        distance_km=21.0,
    ),
    "b3": BatchItem(
        id="b3",
        sku_name="Dettol Antiseptic 1L",
        batch_number="DT778",
        expiry_date=today + timedelta(days=58),
        days_to_expiry=58,
        available_qty=180,
        unit_rate=240.0,
        avg_daily_sales_qty=0.8,
        city="Greater Noida",
        distance_km=11.2,
    ),
}

PEER_POOL: list[tuple[str, BatchItem]] = [
    (
        "Verma Medicos",
        BatchItem(
            id="p1",
            sku_name="Azithral 500 Tab",
            batch_number="AZ109",
            expiry_date=today + timedelta(days=210),
            days_to_expiry=210,
            available_qty=500,
            unit_rate=175.0,
            avg_daily_sales_qty=18.0,
            city="Noida",
            distance_km=16.0,
        ),
    ),
    (
        "Gupta FMCG & Pharma Hub",
        BatchItem(
            id="p2",
            sku_name="Cetrizine 10mg Strip",
            batch_number="CZ552",
            expiry_date=today + timedelta(days=165),
            days_to_expiry=165,
            available_qty=900,
            unit_rate=95.0,
            avg_daily_sales_qty=24.0,
            city="Ghaziabad",
            distance_km=19.4,
        ),
    ),
]

MATCHES: dict[str, MatchCard] = {}
VOUCHERS: list[VoucherItem] = [
    VoucherItem(
        deal_id="DL-8821",
        counterparty_name="Verma Medicos",
        voucher_type="STOCK_JOURNAL",
        net_amount=45900.0,
        gst_amount=5508.0,
        tally_sync_status=TallySyncStatus.SYNCED,
        tally_voucher_no="SJ-2026-419",
    ),
    VoucherItem(
        deal_id="DL-8825",
        counterparty_name="Gupta FMCG & Pharma Hub",
        voucher_type="SALES_VOUCHER",
        net_amount=20400.0,
        gst_amount=2448.0,
        tally_sync_status=TallySyncStatus.XML_READY,
    ),
]

TALLY_META = {
    "company_name": "Sharma Distributors Pvt Ltd",
    "last_synced_at": "Just now",
}


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "environment": APP_ENV,
        "database_configured": bool(DATABASE_URL),
        "auth_enabled": bool(API_KEY),
        "allowed_origins": allowed_origins,
    }


@app.get("/api/v1/health")
def health():
    return {"status": "ok", "environment": APP_ENV, **TALLY_META}


@app.delete("/api/v1/batches/{batch_id}", dependencies=[Depends(verify_api_key)])
def delete_batch_endpoint(batch_id: str):
    existing = get_batch(batch_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Batch not found")

    with get_conn() as conn:
        conn.execute("DELETE FROM batches WHERE id = ?", (batch_id,))

    return {"deleted_id": batch_id, "batches": list_batches()}


@app.get("/api/v1/batches/at-risk", response_model=list[BatchItem])
def get_at_risk_batches():
    return sorted(BATCHES.values(), key=lambda b: b.days_to_expiry)


@app.post("/api/v1/tally/sync", dependencies=[Depends(verify_api_key)])
def sync_tally_batches(payload: TallySyncPayload):
    TALLY_META["company_name"] = payload.company_name
    TALLY_META["last_synced_at"] = "Synced via Tally Agent"
    for item in payload.batches:
        BATCHES[item.id] = item
    return {"synced_count": len(payload.batches), "batches": list(BATCHES.values())}


@app.post(
    "/api/v1/listings",
    response_model=list[MatchCard],
    dependencies=[Depends(verify_api_key)],
)
def create_listing_and_match(req: CreateListingRequest):
    batch = BATCHES.get(req.batch_id)
    if not batch:
        raise HTTPException(status_code=404, detail="Batch not found")
    if req.offered_qty > batch.available_qty:
        raise HTTPException(status_code=400, detail="Offered qty exceeds available qty")

    batch.is_listed = True
    listing_id = f"lst-{len(MATCHES) + 1}"
    generated = generate_matches_for_listing(
        listing_id=listing_id,
        source_batch=batch,
        peer_pool=PEER_POOL,
        offered_qty=req.offered_qty,
        discount_pct=req.discount_pct,
        mode=req.listing_mode,
        desired_sku_name=req.desired_sku_name,
    )
    for m in generated:
        MATCHES[m.id] = m
    return generated


@app.get("/api/v1/matches", response_model=list[MatchCard])
def list_matches():
    return sorted(MATCHES.values(), key=lambda m: m.match_score, reverse=True)


@app.post(
    "/api/v1/matches/{match_id}/accept",
    response_model=VoucherItem,
    dependencies=[Depends(verify_api_key)],
)
def accept_match(match_id: str):
    match = MATCHES.get(match_id)
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")

    match.status = "ACCEPTED"
    gst_amt = round(match.outgoing_net_value * 0.12, 2)
    voucher = VoucherItem(
        deal_id=f"DL-{9000 + len(VOUCHERS) + 1}",
        counterparty_name=match.counterparty_name,
        voucher_type=(
            "STOCK_JOURNAL"
            if match.listing_mode == ListingMode.BARTER_SWAP
            else "SALES_VOUCHER"
        ),
        net_amount=match.outgoing_net_value,
        gst_amount=gst_amt,
        tally_sync_status=TallySyncStatus.XML_READY,
    )
    VOUCHERS.insert(0, voucher)
    return voucher


@app.get("/api/v1/tally/vouchers", response_model=list[VoucherItem])
def list_vouchers():
    return VOUCHERS


@app.get("/api/v1/tally/vouchers/{deal_id}/xml")
def download_voucher_xml(deal_id: str):
    voucher = next((v for v in VOUCHERS if v.deal_id == deal_id), None)
    if not voucher:
        raise HTTPException(status_code=404, detail="Voucher not found")

    xml_content = build_tally_voucher_xml(voucher, TALLY_META["company_name"])
    return Response(
        content=xml_content,
        media_type="application/xml",
        headers={"Content-Disposition": f'attachment; filename="{deal_id}_tally.xml"'},
    )


@app.post("/api/v1/tally/simulate-sync", dependencies=[Depends(verify_api_key)])
def simulate_tally_sync_route():
    incoming_batches = [
        BatchItem(
            id="b4",
            sku_name="Montair LC Tab (10s)",
            batch_number="ML601",
            expiry_date=date.today() + timedelta(days=29),
            days_to_expiry=29,
            available_qty=350,
            unit_rate=195.0,
            avg_daily_sales_qty=1.5,
            city="Noida",
            distance_km=12.8,
        ),
        BatchItem(
            id="b5",
            sku_name="Surf Excel Matic 2L",
            batch_number="SE884",
            expiry_date=date.today() + timedelta(days=49),
            days_to_expiry=49,
            available_qty=120,
            unit_rate=310.0,
            avg_daily_sales_qty=0.9,
            city="Ghaziabad",
            distance_km=17.5,
        ),
    ]
    set_meta("Sharma Distributors Pvt Ltd", "Simulated Tally Sync")
    upsert_batches(incoming_batches)
    return {"synced_count": len(incoming_batches), "batches": list_batches()}


@app.post(
    "/api/v1/tally/vouchers/{deal_id}/mark-synced",
    response_model=VoucherItem,
    dependencies=[Depends(verify_api_key)],
)
def mark_voucher_synced_route(deal_id: str):
    clean_id = (deal_id or "").strip()
    if not clean_id:
        raise HTTPException(status_code=400, detail="Invalid deal_id")
    voucher = get_voucher(clean_id)
    if not voucher:
        raise HTTPException(status_code=404, detail="Voucher not found")

    voucher.tally_sync_status = TallySyncStatus.SYNCED
    voucher.tally_voucher_no = f"TLY-{deal_id}"
    update_voucher(voucher)
    return voucher

@app.get("/api/blood/nearby")
def nearby_blood_options(
    radius_km: float = 30.0,
    blood_group: Optional[str] = None,
    flow_type: Optional[str] = None,
):
    options = get_blood_options_within_radius(
        radius_km=radius_km,
        blood_group=blood_group,
        flow_type=flow_type,
    )
    return {
        "radius_km": max(1.0, float(radius_km)),
        "quick_delivery_supported": True,
        "count": len(options),
        "options": options,
    }
