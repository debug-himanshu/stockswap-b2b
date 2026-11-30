from contextlib import contextmanager
from datetime import date, timedelta
import os
from pathlib import Path
import sqlite3
from typing import Any, Iterator, cast

from app.schemas import BatchItem, MatchCard, TallySyncStatus, VoucherItem

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_SQLITE_PATH = BASE_DIR / "stockswap.db"


def _resolve_database_url() -> str:
    raw_url = os.getenv("DATABASE_URL", f"sqlite:///{DEFAULT_SQLITE_PATH}").strip()
    if not raw_url:
        return f"sqlite:///{DEFAULT_SQLITE_PATH}"
    if raw_url.startswith("postgres://"):
        return raw_url.replace("postgres://", "postgresql://", 1)
    return raw_url


DATABASE_URL = _resolve_database_url()
IS_POSTGRES = DATABASE_URL.startswith("postgresql://")


def _sqlite_file_path(url: str) -> Path:
    if url.startswith("sqlite:///"):
        raw_path = url.removeprefix("sqlite:///")
        if raw_path in ("", ":memory:"):
            return DEFAULT_SQLITE_PATH
        p = Path(raw_path)
        return p if p.is_absolute() else (BASE_DIR / p).resolve()
    return DEFAULT_SQLITE_PATH


DB_PATH = _sqlite_file_path(DATABASE_URL)


def _adapt_sql(sql: str, is_postgres: bool) -> str:
    if not is_postgres:
        return sql
    adapted = sql.replace("?", "%s")
    if "INSERT OR IGNORE INTO" in adapted:
        adapted = adapted.replace("INSERT OR IGNORE INTO", "INSERT INTO")
        if "ON CONFLICT" not in adapted.upper():
            adapted = adapted.rstrip().rstrip(";") + " ON CONFLICT DO NOTHING"
    return adapted


class _DBCursorWrapper:
    def __init__(self, cursor: Any, is_postgres: bool):
        self._cursor = cursor
        self._is_postgres = is_postgres

    def fetchone(self) -> dict[str, Any] | None:
        row = self._cursor.fetchone()
        if row is None:
            return None
        if isinstance(row, sqlite3.Row):
            return dict(row)
        if isinstance(row, dict):
            return row
        cols = [desc[0] for desc in (self._cursor.description or [])]
        return dict(zip(cols, row))

    def fetchall(self) -> list[dict[str, Any]]:
        rows = self._cursor.fetchall()
        result: list[dict[str, Any]] = []
        cols = [desc[0] for desc in (self._cursor.description or [])]
        for row in rows:
            if isinstance(row, sqlite3.Row):
                result.append(dict(row))
            elif isinstance(row, dict):
                result.append(row)
            else:
                result.append(dict(zip(cols, row)))
        return result


class _DBConnectionWrapper:
    def __init__(self, raw_conn: Any, is_postgres: bool, pg_dict_row: Any = None):
        self._raw_conn = raw_conn
        self._is_postgres = is_postgres
        self._pg_dict_row = pg_dict_row

    def execute(self, sql: str, params: tuple[Any, ...] | list[Any] = ()) -> _DBCursorWrapper:
        query = _adapt_sql(sql, self._is_postgres)
        if self._is_postgres and self._pg_dict_row is not None:
            cur = self._raw_conn.cursor(row_factory=self._pg_dict_row)
        else:
            cur = self._raw_conn.cursor()
        cur.execute(query, params)
        return _DBCursorWrapper(cur, self._is_postgres)


@contextmanager
def get_conn() -> Iterator[_DBConnectionWrapper]:
    if IS_POSTGRES:
        try:
            import psycopg  # type: ignore
            from psycopg.rows import dict_row  # type: ignore

            raw_conn = psycopg.connect(DATABASE_URL)
            try:
                yield _DBConnectionWrapper(raw_conn, True, cast(Any, dict_row))
                raw_conn.commit()
            except Exception:
                raw_conn.rollback()
                raise
            finally:
                raw_conn.close()
            return
        except ImportError:
            import psycopg2  # type: ignore
            from psycopg2.extras import RealDictCursor  # type: ignore

            raw_conn = psycopg2.connect(DATABASE_URL, cursor_factory=RealDictCursor)
            try:
                yield _DBConnectionWrapper(raw_conn, True, None)
                raw_conn.commit()
            except Exception:
                raw_conn.rollback()
                raise
            finally:
                raw_conn.close()
            return

    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        yield _DBConnectionWrapper(conn, False, None)
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    today = date.today()
    with get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS batches (
                id TEXT PRIMARY KEY,
                payload_json TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS matches (
                id TEXT PRIMARY KEY,
                match_score REAL NOT NULL,
                payload_json TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS vouchers (
                deal_id TEXT PRIMARY KEY,
                position INTEGER NOT NULL,
                payload_json TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS meta (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            )
            """
        )

        batch_count_row = conn.execute("SELECT COUNT(*) AS cnt FROM batches").fetchone()
        if (batch_count_row or {}).get("cnt", 0) == 0:
            seed_batches = [
                BatchItem(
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
                BatchItem(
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
                BatchItem(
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
            ]
            for b in seed_batches:
                conn.execute(
                    "INSERT INTO batches (id, payload_json) VALUES (?, ?)",
                    (b.id, b.model_dump_json()),
                )

        voucher_count_row = conn.execute("SELECT COUNT(*) AS cnt FROM vouchers").fetchone()
        if (voucher_count_row or {}).get("cnt", 0) == 0:
            seed_vouchers = [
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
            for idx, v in enumerate(seed_vouchers):
                conn.execute(
                    "INSERT INTO vouchers (deal_id, position, payload_json) VALUES (?, ?, ?)",
                    (v.deal_id, idx, v.model_dump_json()),
                )

        if IS_POSTGRES:
            conn.execute(
                """
                INSERT INTO meta (key, value) VALUES (?, ?)
                ON CONFLICT (key) DO NOTHING
                """,
                ("company_name", "Sharma Distributors Pvt Ltd"),
            )
            conn.execute(
                """
                INSERT INTO meta (key, value) VALUES (?, ?)
                ON CONFLICT (key) DO NOTHING
                """,
                ("last_synced_at", "Just now"),
            )
        else:
            conn.execute(
                "INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)",
                ("company_name", "Sharma Distributors Pvt Ltd"),
            )
            conn.execute(
                "INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)",
                ("last_synced_at", "Just now"),
            )


def list_batches() -> list[BatchItem]:
    ensure_tables()
    with get_conn() as conn:
        rows = conn.execute("SELECT payload_json FROM batches").fetchall()
    items = [BatchItem.model_validate_json(r["payload_json"]) for r in rows]
    return sorted(items, key=lambda b: b.days_to_expiry)


def ensure_tables() -> None:
    if IS_POSTGRES:
        with get_conn() as conn:
            row = conn.execute(
                """
                SELECT table_name
                FROM information_schema.tables
                WHERE table_schema = 'public' AND table_name = 'batches'
                """
            ).fetchone()
        if not row:
            init_db()
        return

    with get_conn() as conn:
        row = conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name='batches'"
        ).fetchone()
    if not row:
        init_db()


def get_batch(batch_id: str) -> BatchItem | None:
    ensure_tables()
    with get_conn() as conn:
        row = conn.execute(
            "SELECT payload_json FROM batches WHERE id = ?", (batch_id,)
        ).fetchone()
    return BatchItem.model_validate_json(row["payload_json"]) if row else None


def upsert_batches(batches: list[BatchItem]) -> None:
    ensure_tables()
    with get_conn() as conn:
        for b in batches:
            conn.execute(
                """
                INSERT INTO batches (id, payload_json) VALUES (?, ?)
                ON CONFLICT(id) DO UPDATE SET payload_json = excluded.payload_json
                """,
                (b.id, b.model_dump_json()),
            )


def list_matches() -> list[MatchCard]:
    ensure_tables()
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT payload_json FROM matches ORDER BY match_score DESC"
        ).fetchall()
    return [MatchCard.model_validate_json(r["payload_json"]) for r in rows]


def get_match(match_id: str) -> MatchCard | None:
    ensure_tables()
    with get_conn() as conn:
        row = conn.execute(
            "SELECT payload_json FROM matches WHERE id = ?", (match_id,)
        ).fetchone()
    return MatchCard.model_validate_json(row["payload_json"]) if row else None


def save_matches(matches: list[MatchCard]) -> None:
    ensure_tables()
    with get_conn() as conn:
        for m in matches:
            conn.execute(
                """
                INSERT INTO matches (id, match_score, payload_json) VALUES (?, ?, ?)
                ON CONFLICT(id) DO UPDATE SET
                    match_score = excluded.match_score,
                    payload_json = excluded.payload_json
                """,
                (m.id, m.match_score, m.model_dump_json()),
            )


def list_vouchers() -> list[VoucherItem]:
    ensure_tables()
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT payload_json FROM vouchers ORDER BY position ASC"
        ).fetchall()
    return [VoucherItem.model_validate_json(r["payload_json"]) for r in rows]


def get_voucher(deal_id: str) -> VoucherItem | None:
    ensure_tables()
    with get_conn() as conn:
        row = conn.execute(
            "SELECT payload_json FROM vouchers WHERE deal_id = ?", (deal_id,)
        ).fetchone()
    return VoucherItem.model_validate_json(row["payload_json"]) if row else None


def prepend_voucher(voucher: VoucherItem) -> None:
    ensure_tables()
    with get_conn() as conn:
        conn.execute("UPDATE vouchers SET position = position + 1")
        conn.execute(
            "INSERT INTO vouchers (deal_id, position, payload_json) VALUES (?, 0, ?)",
            (voucher.deal_id, voucher.model_dump_json()),
        )


def update_voucher(voucher: VoucherItem) -> None:
    ensure_tables()
    with get_conn() as conn:
        conn.execute(
            "UPDATE vouchers SET payload_json = ? WHERE deal_id = ?",
            (voucher.model_dump_json(), voucher.deal_id),
        )


def get_meta() -> dict[str, str]:
    ensure_tables()
    with get_conn() as conn:
        rows = conn.execute("SELECT key, value FROM meta").fetchall()
    data = {r["key"]: r["value"] for r in rows}
    return {
        "company_name": data.get("company_name", "Sharma Distributors Pvt Ltd"),
        "last_synced_at": data.get("last_synced_at", "Just now"),
    }


def set_meta(company_name: str, last_synced_at: str) -> None:
    ensure_tables()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO meta (key, value) VALUES ('company_name', ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value
            """,
            (company_name,),
        )
        conn.execute(
            """
            INSERT INTO meta (key, value) VALUES ('last_synced_at', ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value
            """,
            (last_synced_at,),
        )


def json_count_matches() -> int:
    ensure_tables()
    with get_conn() as conn:
        row = conn.execute("SELECT COUNT(*) AS cnt FROM matches").fetchone()
        return int((row or {}).get("cnt", 0))


def json_count_vouchers() -> int:
    ensure_tables()
    with get_conn() as conn:
        row = conn.execute("SELECT COUNT(*) AS cnt FROM vouchers").fetchone()
        return int((row or {}).get("cnt", 0))

def apply_sqlite_hardening(conn) -> None:
    try:
        conn.execute("PRAGMA busy_timeout=30000;")
        conn.execute("PRAGMA journal_mode=WAL;")
    except Exception:
        pass
