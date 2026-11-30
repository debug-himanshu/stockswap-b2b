from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from app.db import ensure_tables, get_conn, get_voucher

router = APIRouter()


class CompanyProfile(BaseModel):
    company_name: str = Field(default="Sharma Distributors Pvt Ltd", min_length=1)
    gstin: str = Field(default="09AABCS1429B1Z5", min_length=5)
    warehouse_city: str = Field(default="Greater Noida, UP", min_length=1)
    drug_license_no: str = Field(default="DL-UP16-20B-4491", min_length=1)
    contact_phone: str = Field(default="+91-98110-44210", min_length=5)


def init_profile_table() -> None:
    ensure_tables()
    with get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS company_profile (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                payload_json TEXT NOT NULL
            )
            """
        )
        row = conn.execute("SELECT payload_json FROM company_profile WHERE id = 1").fetchone()
        if not row:
            default_profile = CompanyProfile()
            conn.execute(
                "INSERT INTO company_profile (id, payload_json) VALUES (1, ?)",
                (default_profile.model_dump_json(),),
            )


@router.get("/api/v1/company-profile", response_model=CompanyProfile)
def get_company_profile():
    init_profile_table()
    with get_conn() as conn:
        row = conn.execute("SELECT payload_json FROM company_profile WHERE id = 1").fetchone()
    return CompanyProfile.model_validate_json(row["payload_json"])


@router.put("/api/v1/company-profile", response_model=CompanyProfile)
def update_company_profile(profile: CompanyProfile):
    init_profile_table()
    cleaned = CompanyProfile(
        company_name=profile.company_name.strip(),
        gstin=profile.gstin.strip().upper(),
        warehouse_city=profile.warehouse_city.strip(),
        drug_license_no=profile.drug_license_no.strip().upper(),
        contact_phone=profile.contact_phone.strip(),
    )
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO company_profile (id, payload_json) VALUES (1, ?)
            ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json
            """,
            (cleaned.model_dump_json(),),
        )
        conn.execute(
            """
            INSERT INTO meta (key, value) VALUES ('company_name', ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value
            """,
            (cleaned.company_name,),
        )
    return cleaned


@router.get("/api/v1/tally/vouchers/{deal_id}/memo")
def get_deal_memo(deal_id: str):
    init_profile_table()
    voucher = get_voucher(deal_id)
    if not voucher:
        raise HTTPException(status_code=404, detail="Voucher not found")

    profile = get_company_profile()
    total_with_gst = round(voucher.net_amount + voucher.gst_amount, 2)
    return {
        "seller": profile.model_dump(),
        "voucher": voucher.model_dump(),
        "total_invoice_value": total_with_gst,
        "terms": [
            "Goods transferred under B2B near-expiry barter/liquidation agreement.",
            "Batch expiry and cold-chain/storage compliance verified at dispatch.",
            "Import attached Tally XML into Tally Prime (Gateway -> Import -> Vouchers).",
        ],
    }
