from datetime import date
from enum import Enum
from typing import Literal, Optional
from pydantic import BaseModel, Field


class ListingMode(str, Enum):
    BARTER_SWAP = "BARTER_SWAP"
    FLASH_LIQUIDATION = "FLASH_LIQUIDATION"
    BOTH = "BOTH"


class TallySyncStatus(str, Enum):
    PENDING_ERP_SYNC = "PENDING_ERP_SYNC"
    XML_READY = "XML_READY"
    SYNCED = "SYNCED"
    FAILED = "FAILED"


class BatchItem(BaseModel):
    id: str
    sku_name: str
    batch_number: str
    expiry_date: date
    days_to_expiry: int
    available_qty: float
    unit_rate: float
    avg_daily_sales_qty: float
    city: str
    distance_km: float = 0.0
    is_listed: bool = False


class CreateListingRequest(BaseModel):
    batch_id: str
    listing_mode: ListingMode
    offered_qty: float = Field(gt=0)
    discount_pct: float = Field(ge=0, le=60, default=15.0)
    desired_sku_name: Optional[str] = None


class MatchCard(BaseModel):
    id: str
    listing_id: str
    counterparty_name: str
    city: str
    distance_km: float
    match_score: float
    listing_mode: ListingMode
    outgoing_sku: str
    outgoing_qty: float
    outgoing_days_left: int
    outgoing_net_value: float
    incoming_sku: Optional[str] = None
    incoming_qty: Optional[float] = None
    incoming_net_value: Optional[float] = None
    net_cash_delta: float
    status: Literal["PROPOSED", "ACCEPTED", "REJECTED"] = "PROPOSED"


class VoucherItem(BaseModel):
    deal_id: str
    counterparty_name: str
    voucher_type: Literal["STOCK_JOURNAL", "SALES_VOUCHER"]
    net_amount: float
    gst_amount: float
    tally_sync_status: TallySyncStatus
    tally_voucher_no: Optional[str] = None


class TallySyncPayload(BaseModel):
    company_name: str
    batches: list[BatchItem]
