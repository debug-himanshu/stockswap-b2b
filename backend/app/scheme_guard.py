from fastapi import APIRouter
from pydantic import BaseModel, Field

router = APIRouter()


class SchemeQuoteRequest(BaseModel):
    sku_name: str = Field(..., min_length=1)
    paid_qty: int = Field(..., ge=1)
    bonus_qty: int = Field(default=0, ge=0)
    ptr_rate: float = Field(..., gt=0)
    mrp_rate: float = Field(..., gt=0)
    gst_pct: float = Field(default=12.0, ge=0, le=28)


class SchemeQuoteResponse(BaseModel):
    sku_name: str
    paid_qty: int
    bonus_qty: int
    total_dispatched_qty: int
    effective_discount_pct: float
    effective_unit_rate: float
    taxable_amount: float
    gst_amount: float
    total_invoice_amount: float
    mrp_ceiling_status: str
    retailer_margin_pct: float


@router.post("/api/v1/schemes/calculate", response_model=SchemeQuoteResponse)
def calculate_scheme_quote(req: SchemeQuoteRequest):
    total_qty = req.paid_qty + req.bonus_qty
    taxable = round(req.paid_qty * req.ptr_rate, 2)
    effective_unit = round(taxable / total_qty, 2)
    effective_disc = round((req.bonus_qty / total_qty) * 100, 2)
    gst_amt = round(taxable * (req.gst_pct / 100.0), 2)
    total_amt = round(taxable + gst_amt, 2)

    if req.ptr_rate > req.mrp_rate:
        ceiling_status = "VIOLATION: PTR exceeds MRP"
    elif effective_unit >= req.mrp_rate * 0.92:
        ceiling_status = "TIGHT MARGIN: Near MRP"
    else:
        ceiling_status = "SAFE: Within DPCO / MRP Guard"

    retailer_margin = round(((req.mrp_rate - effective_unit) / req.mrp_rate) * 100, 2)

    return SchemeQuoteResponse(
        sku_name=req.sku_name.strip(),
        paid_qty=req.paid_qty,
        bonus_qty=req.bonus_qty,
        total_dispatched_qty=total_qty,
        effective_discount_pct=effective_disc,
        effective_unit_rate=effective_unit,
        taxable_amount=taxable,
        gst_amount=gst_amt,
        total_invoice_amount=total_amt,
        mrp_ceiling_status=ceiling_status,
        retailer_margin_pct=retailer_margin,
    )