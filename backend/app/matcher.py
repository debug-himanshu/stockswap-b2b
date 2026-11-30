from __future__ import annotations

from typing import Optional

from app.schemas import BatchItem, ListingMode, MatchCard


def _is_cash_mode(mode: ListingMode) -> bool:
    val = str(getattr(mode, "value", mode)).upper()
    return (
        "CASH" in val
        and "BARTER" not in val
        and "SWAP" not in val
        and "BOTH" not in val
    )


def _is_barter_mode(mode: ListingMode) -> bool:
    val = str(getattr(mode, "value", mode)).upper()
    return "BARTER" in val or "SWAP" in val


def _is_both_mode(mode: ListingMode) -> bool:
    val = str(getattr(mode, "value", mode)).upper()
    return "BOTH" in val


def score_candidate(
    source_batch: BatchItem,
    peer_batch: BatchItem,
    offered_qty: float,
    discount_pct: float,
    mode: ListingMode,
) -> float:
    expiry_bonus = max(0.0, min(50.0, peer_batch.days_to_expiry / 5.0))
    discount_factor = max(0.0, 100.0 - discount_pct) * 0.25
    qty_factor = min(25.0, offered_qty * 0.1)
    mode_bonus = 5.0 if _is_cash_mode(mode) else 10.0
    return round(expiry_bonus + discount_factor + qty_factor + mode_bonus, 2)


def generate_matches_for_listing(
    listing_id: str,
    source_batch: BatchItem,
    peer_pool: list[tuple[str, BatchItem]],
    offered_qty: float,
    discount_pct: float,
    mode: ListingMode,
    desired_sku_name: Optional[str] = None,
    min_score: Optional[float] = None,
    max_cash_delta: Optional[float] = None,
) -> list[MatchCard]:
    matches: list[MatchCard] = []
    out_net_value = round(
        offered_qty * source_batch.unit_rate * (1.0 - discount_pct / 100.0), 2
    )
    outgoing_days_left = int(getattr(source_batch, "days_to_expiry", 0))

    for idx, (partner_name, peer_batch) in enumerate(peer_pool, start=1):
        if peer_batch.days_to_expiry < 30:
            continue

        match_score = score_candidate(
            source_batch, peer_batch, offered_qty, discount_pct, mode
        )
        is_swap = _is_barter_mode(mode) or (
            _is_both_mode(mode) and desired_sku_name is not None
        )
        incoming_sku = (
            (desired_sku_name or peer_batch.sku_name) if is_swap else None
        )
        incoming_qty = offered_qty if is_swap else None
        incoming_net_value = (
            round(
                offered_qty * peer_batch.unit_rate * (1.0 - discount_pct / 100.0),
                2,
            )
            if is_swap
            else 0.0
        )
        net_cash_delta = round(out_net_value - (incoming_net_value or 0.0), 2)

        peer_city = getattr(peer_batch, "city", "Unknown")
        peer_distance = float(getattr(peer_batch, "distance_km", 0.0))

        matches.append(
            MatchCard(
                id=f"{listing_id}-M{idx}",
                listing_id=listing_id,
                counterparty_name=partner_name,
                city=peer_city,
                distance_km=peer_distance,
                match_score=match_score,
                listing_mode=mode,
                outgoing_sku=source_batch.sku_name,
                outgoing_qty=offered_qty,
                outgoing_days_left=outgoing_days_left,
                outgoing_net_value=out_net_value,
                incoming_sku=incoming_sku,
                incoming_qty=incoming_qty,
                incoming_net_value=incoming_net_value,
                net_cash_delta=net_cash_delta,
            )
        )

    return matches