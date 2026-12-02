from __future__ import annotations

import os
import re
import sqlite3
from pathlib import Path
from typing import Any, Dict, List, Optional

from dotenv import load_dotenv
from google import genai
from google.genai import types

load_dotenv()

DB_PATH = Path(__file__).resolve().parent.parent / "stockswap.db"

# Standard Indian 15-character GSTIN pattern (e.g., 09AABCU9603R1ZM)
GSTIN_PATTERN = re.compile(r"^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$")


def _get_client() -> genai.Client:
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise ValueError("GEMINI_API_KEY environment variable is missing.")
    return genai.Client(api_key=api_key)


def _get_db_connection() -> Optional[sqlite3.Connection]:
    if not DB_PATH.exists():
        return None
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


# ---------------------------------------------------------------------------
# Tool 1: Search Medicines, Salt/Uses & Hospital Instruments in seller_catalog
# ---------------------------------------------------------------------------

def search_medicines_or_instruments(
    query: str,
    city: Optional[str] = None,
    item_type: Optional[str] = None,
) -> Dict[str, Any]:
    """Search medicines by name, uses/salt/details, or batch in seller_catalog."""
    q = (query or "").strip().lower()
    city_filter = (city or "").strip().lower()
    type_filter = (item_type or "").strip().lower()

    conn = _get_db_connection()
    if conn is not None:
        try:
            sql = """
                SELECT
                    id, item_type, name, code_or_batch, mfg_company, mfg_date,
                    expiry_date, days_to_expiry, city, country, qty, rate,
                    details, uses, shelf_life, seller_name, seller_upi_id
                FROM seller_catalog
                WHERE (
                    ? = ''
                    OR LOWER(COALESCE(name, '')) LIKE ?
                    OR LOWER(COALESCE(details, '')) LIKE ?
                    OR LOWER(COALESCE(uses, '')) LIKE ?
                    OR LOWER(COALESCE(code_or_batch, '')) LIKE ?
                    OR LOWER(COALESCE(item_type, '')) LIKE ?
                )
            """
            like_q = f"%{q}%"
            params: List[Any] = [q, like_q, like_q, like_q, like_q, like_q]

            if city_filter:
                sql += " AND LOWER(COALESCE(city, '')) LIKE ?"
                params.append(f"%{city_filter}%")

            if type_filter:
                sql += " AND LOWER(COALESCE(item_type, '')) LIKE ?"
                params.append(f"%{type_filter}%")

            sql += " ORDER BY id DESC LIMIT 25"
            rows = [dict(r) for r in conn.execute(sql, params).fetchall()]
            return {
                "source": "stockswap.db:seller_catalog",
                "query": query,
                "city": city,
                "count": len(rows),
                "results": rows,
            }
        except sqlite3.Error as exc:
            return {"source": "stockswap.db:seller_catalog", "error": str(exc), "results": []}
        finally:
            conn.close()

    return {"source": "stockswap.db:seller_catalog", "error": "stockswap.db not found", "results": []}


# ---------------------------------------------------------------------------
# Tool 2: Check Blood Availability & Requests in blood_requests
# ---------------------------------------------------------------------------

def check_blood_availability(
    blood_group: str = "",
    component_type: str = "",
    city: str = "",
) -> Dict[str, Any]:
    """Check blood group, component type, urgency, and delivery options in blood_requests."""
    bg = (blood_group or "").strip().upper()
    comp = (component_type or "").strip().lower()
    city_filter = (city or "").strip().lower()

    conn = _get_db_connection()
    if conn is not None:
        try:
            sql = """
                SELECT
                    id, request_type, blood_group, component_type, units,
                    city, urgency, contact_name, notes, status,
                    delivery_option, delivery_date, delivery_time,
                    payment_status, payment_method
                FROM blood_requests
                WHERE (
                    ? = '' OR UPPER(COALESCE(blood_group, '')) LIKE ?
                )
                AND (
                    ? = '' OR LOWER(COALESCE(component_type, '')) LIKE ?
                )
                AND (
                    ? = '' OR LOWER(COALESCE(city, '')) LIKE ?
                )
                ORDER BY id DESC LIMIT 25
            """
            params: List[Any] = [
                bg,
                f"%{bg}%",
                comp,
                f"%{comp}%",
                city_filter,
                f"%{city_filter}%",
            ]
            rows = [dict(r) for r in conn.execute(sql, params).fetchall()]
            return {
                "source": "stockswap.db:blood_requests",
                "blood_group": blood_group,
                "component_type": component_type,
                "city": city,
                "count": len(rows),
                "results": rows,
            }
        except sqlite3.Error as exc:
            return {"source": "stockswap.db:blood_requests", "error": str(exc), "results": []}
        finally:
            conn.close()

    return {"source": "stockswap.db:blood_requests", "error": "stockswap.db not found", "results": []}


# ---------------------------------------------------------------------------
# Tool 3: Near-Expiry Seller Deadstock Alerts in seller_catalog
# ---------------------------------------------------------------------------

def get_seller_deadstock_alerts(
    max_days_to_expiry: int = 60,
    city: str = "",
) -> Dict[str, Any]:
    """Find near-expiry items in seller_catalog and calculate suggested discount prices."""
    city_filter = (city or "").strip().lower()
    conn = _get_db_connection()
    if conn is not None:
        try:
            sql = """
                SELECT
                    id, item_type, name, code_or_batch, expiry_date,
                    days_to_expiry, city, qty, rate, seller_name
                FROM seller_catalog
                WHERE days_to_expiry IS NOT NULL
                  AND days_to_expiry <= ?
            """
            params: List[Any] = [max_days_to_expiry]
            if city_filter:
                sql += " AND LOWER(COALESCE(city, '')) LIKE ?"
                params.append(f"%{city_filter}%")

            sql += " ORDER BY days_to_expiry ASC LIMIT 25"
            raw_rows = [dict(r) for r in conn.execute(sql, params).fetchall()]

            alerts: List[Dict[str, Any]] = []
            for item in raw_rows:
                days_left = item.get("days_to_expiry")
                rate_val = float(item.get("rate") or 0.0)
                if isinstance(days_left, (int, float)) and days_left <= 30:
                    discount_pct = 35
                elif isinstance(days_left, (int, float)) and days_left <= 60:
                    discount_pct = 25
                else:
                    discount_pct = 15

                suggested_rate = round(rate_val * (1.0 - discount_pct / 100.0), 2)
                alerts.append({
                    **item,
                    "recommended_discount_pct": discount_pct,
                    "suggested_clearance_rate": suggested_rate,
                })

            return {
                "source": "stockswap.db:seller_catalog",
                "max_days_to_expiry": max_days_to_expiry,
                "alert_count": len(alerts),
                "items": alerts,
            }
        except sqlite3.Error as exc:
            return {"source": "stockswap.db:seller_catalog", "error": str(exc), "items": []}
        finally:
            conn.close()

    return {"source": "stockswap.db:seller_catalog", "error": "stockswap.db not found", "items": []}


# ---------------------------------------------------------------------------
# Tool 4: Order / Payment Status & 40% Advance Calculator
# ---------------------------------------------------------------------------

def get_order_and_payment_summary(
    order_id: Optional[str] = None,
    unit_rate: Optional[float] = None,
    qty: Optional[int] = None,
) -> Dict[str, Any]:
    """Check order/payment records in DB or compute 40% advance vs remaining balance."""
    result: Dict[str, Any] = {}

    if unit_rate is not None and qty is not None and unit_rate > 0 and qty > 0:
        total_amount = round(float(unit_rate) * int(qty), 2)
        advance_40 = round(total_amount * 0.40, 2)
        remaining_60 = round(total_amount - advance_40, 2)
        result["advance_calculation"] = {
            "unit_rate": float(unit_rate),
            "qty": int(qty),
            "total_amount": total_amount,
            "advance_40_pct": advance_40,
            "remaining_60_pct": remaining_60,
            "payment_plan": "ADVANCE_40_DELIVERY_60",
        }

    conn = _get_db_connection()
    if conn is not None:
        try:
            if order_id:
                row = conn.execute(
                    """
                    SELECT
                        order_id, buyer_id, catalog_id, item_type, item_name,
                        code_or_batch, qty, unit_rate, total_amount, paid_amount,
                        remaining_amount, payment_plan, payment_method, reference_id,
                        seller_name, seller_upi_id, city, delivery_status, payment_status
                    FROM orders
                    WHERE LOWER(order_id) = LOWER(?)
                    """,
                    (order_id.strip(),),
                ).fetchone()
                result["order"] = dict(row) if row else None
            else:
                recent_orders = [
                    dict(r)
                    for r in conn.execute(
                        """
                        SELECT order_id, item_name, qty, total_amount, paid_amount,
                               remaining_amount, payment_plan, payment_status, delivery_status
                        FROM orders
                        ORDER BY rowid DESC LIMIT 5
                        """
                    ).fetchall()
                ]
                result["recent_orders"] = recent_orders
        except sqlite3.Error as exc:
            result["db_error"] = str(exc)
        finally:
            conn.close()

    return result


# ---------------------------------------------------------------------------
# Tool 5: Seller Auto-Listing Draft & Drug License / GSTIN KYC Check
# ---------------------------------------------------------------------------

def prepare_seller_listing_and_kyc(
    name: str,
    item_type: str = "MEDICINE",
    code_or_batch: str = "",
    mfg_company: str = "",
    expiry_date: str = "",
    days_to_expiry: Optional[int] = None,
    city: str = "",
    qty: int = 1,
    rate: float = 0.0,
    uses_or_formula: str = "",
    license_no: str = "",
    gstin: str = "",
    company_name: str = "",
) -> Dict[str, Any]:
    """Validate Drug License & GSTIN (and check users table) and generate a seller_catalog listing draft."""
    clean_license = (license_no or "").strip()
    clean_gstin = (gstin or "").strip().upper()
    clean_company = (company_name or "").strip()

    db_user_match: Optional[Dict[str, Any]] = None
    conn = _get_db_connection()
    if conn is not None:
        try:
            if clean_gstin or clean_company:
                row = conn.execute(
                    """
                    SELECT user_id, company_name, license_no, gstin, hub_city, role
                    FROM users
                    WHERE (? != '' AND UPPER(COALESCE(gstin, '')) = ?)
                       OR (? != '' AND LOWER(COALESCE(company_name, '')) LIKE ?)
                    LIMIT 1
                    """,
                    (clean_gstin, clean_gstin, clean_company, f"%{clean_company.lower()}%"),
                ).fetchone()
                if row:
                    db_user_match = dict(row)
                    if not clean_license and db_user_match.get("license_no"):
                        clean_license = str(db_user_match["license_no"]).strip()
                    if not clean_gstin and db_user_match.get("gstin"):
                        clean_gstin = str(db_user_match["gstin"]).strip().upper()
        except sqlite3.Error:
            pass
        finally:
            conn.close()

    license_valid = len(clean_license) >= 5
    gstin_format_valid = bool(GSTIN_PATTERN.match(clean_gstin)) if clean_gstin else False

    missing_kyc: List[str] = []
    if not license_valid:
        missing_kyc.append("Valid Drug License Number (min 5 characters)")
    if not gstin_format_valid:
        missing_kyc.append("Valid 15-character GSTIN (e.g., 09AABCU9603R1ZM)")

    requires_cold_chain = any(
        token in f"{name} {uses_or_formula}".lower()
        for token in ("insulin", "vaccine", "inject", "vial", "cold", "biologic", "serum")
    )

    total_value = round(max(0, qty) * max(0.0, float(rate)), 2)
    advance_40 = round(total_value * 0.40, 2)

    listing_draft = {
        "item_type": (item_type or "MEDICINE").strip().upper(),
        "name": (name or "").strip(),
        "code_or_batch": (code_or_batch or "BATCH-PENDING").strip(),
        "mfg_company": (mfg_company or "Not specified").strip(),
        "expiry_date": (expiry_date or "Not specified").strip(),
        "days_to_expiry": days_to_expiry,
        "city": (city or (db_user_match.get("hub_city") if db_user_match else "") or "Not specified").strip(),
        "qty": max(1, int(qty)),
        "rate": float(rate),
        "uses": (uses_or_formula or "General clinical / B2B stock").strip(),
        "cold_chain_recommended": requires_cold_chain,
        "estimated_total_inr": total_value,
        "recommended_40_pct_advance_inr": advance_40,
    }

    return {
        "kyc_status": {
            "matched_db_user": db_user_match,
            "license_no": clean_license or None,
            "license_ok": license_valid,
            "gstin": clean_gstin or None,
            "gstin_format_ok": gstin_format_valid,
            "ready_to_publish": len(missing_kyc) == 0,
            "missing_requirements": missing_kyc,
        },
        "listing_draft": listing_draft,
    }


TOOL_REGISTRY: Dict[str, Any] = {
    "search_medicines_or_instruments": search_medicines_or_instruments,
    "check_blood_availability": check_blood_availability,
    "get_seller_deadstock_alerts": get_seller_deadstock_alerts,
    "get_order_and_payment_summary": get_order_and_payment_summary,
    "prepare_seller_listing_and_kyc": prepare_seller_listing_and_kyc,
}

AGENT_TOOLS = [
    search_medicines_or_instruments,
    check_blood_availability,
    get_seller_deadstock_alerts,
    get_order_and_payment_summary,
    prepare_seller_listing_and_kyc,
]


def _build_system_instruction(role: str) -> str:
    normalized_role = (role or "buyer").strip().lower()
    base = (
        "You are StockSwap B2B AI Copilot connected to the StockSwap SQLite database (seller_catalog, blood_requests, orders, payments, users). "
        "Reply in clear, practical Hinglish matching the user's tone while keeping data accurate. "
        "Always call the appropriate tools for inventory/medicine/salt/batch queries, blood availability/requests, near-expiry deadstock alerts, order/40% advance calculations, and seller listing + Drug License/GSTIN checks. "
        "Whenever items are found, cite batch (code_or_batch), expiry_date / days_to_expiry, city, available qty, rate, and seller/UPI details where available. If DB returns empty, clearly state that no matching record was found in stockswap.db right now."
    )
    if normalized_role == "seller":
        return (
            base
            + " Active role: SELLER. Help with near-expiry deadstock clearance, batch/expiry tracking, pricing discounts, auto-listing drafts, Drug License & GSTIN verification, and order/payment status."
        )
    return (
        base
        + " Active role: BUYER / CUSTOMER. Help find medicines/uses/batches, blood availability/requests, and 40% advance / order status."
    )


def run_stockswap_agent(
    message: str,
    role: str = "buyer",
    history: Optional[List[Dict[str, str]]] = None,
) -> Dict[str, Any]:
    """Run Gemini tool-calling loop against real StockSwap B2B SQLite data."""
    client = _get_client()

    contents: List[types.Content] = []
    if history:
        for turn in history[-10:]:
            msg_role = "model" if turn.get("role") in ("assistant", "model") else "user"
            text = (turn.get("content") or "").strip()
            if text:
                contents.append(
                    types.Content(
                        role=msg_role,
                        parts=[types.Part.from_text(text=text)],
                    )
                )

    contents.append(
        types.Content(
            role="user",
            parts=[types.Part.from_text(text=message)],
        )
    )

    config = types.GenerateContentConfig(
        system_instruction=_build_system_instruction(role),
        tools=AGENT_TOOLS,
        temperature=0.25,
    )

    tools_used: List[Dict[str, Any]] = []
    model_name = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")

    for _ in range(5):
        response = client.models.generate_content(
            model=model_name,
            contents=contents,
            config=config,
        )

        function_calls = response.function_calls or []
        if not function_calls:
            return {
                "reply": response.text or "Mujhe is query ka response nahi mil paya, kripya thoda aur detail dein.",
                "role": role,
                "tools_used": tools_used,
            }

        if response.candidates and response.candidates[0].content:
            contents.append(response.candidates[0].content)

        tool_response_parts: List[types.Part] = []
        for call in function_calls:
            fn_name: Optional[str] = call.name
            if not fn_name:
                continue

            fn_args = dict(call.args or {})
            handler = TOOL_REGISTRY.get(fn_name)

            if handler is None:
                tool_result = {"error": f"Unknown tool: {fn_name}"}
            else:
                try:
                    tool_result = handler(**fn_args)
                except Exception as exc:
                    tool_result = {"error": f"Tool execution failed: {exc}"}

            tools_used.append({
                "tool": fn_name,
                "args": fn_args,
                "result": tool_result,
            })

            tool_response_parts.append(
                types.Part.from_function_response(
                    name=fn_name,
                    response={"result": tool_result},
                )
            )

        contents.append(
            types.Content(
                role="user",
                parts=tool_response_parts,
            )
        )

    return {
        "reply": "Database aur listing checks poore ho gaye hain, lekin final summary generate karte waqt step limit reach ho gayi.",
        "role": role,
        "tools_used": tools_used,
    }