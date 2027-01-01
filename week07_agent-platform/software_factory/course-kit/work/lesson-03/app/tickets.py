"""C0: list API. Lesson 3 adds priority validation and filtering here."""
import json
from pathlib import Path

DATA = Path(__file__).resolve().parents[1] / "fixtures" / "tickets.json"


def list_tickets(params, tenant):
    try:
        page = int(params.get("page", "1"))
        page_size = int(params.get("page_size", "20"))
        if page < 1 or not 1 <= page_size <= 100:
            raise ValueError("pagination")
    except (ValueError, TypeError):
        return 400, {"error": {"code": "INVALID_PAGINATION"}}
    priority = params.get("priority")
    if priority is not None and priority not in {"low", "medium", "high"}:
        return 400, {"error": {"code": "INVALID_PRIORITY"}}
    rows = [row for row in json.loads(DATA.read_text(encoding="utf-8")) if row["tenant_id"] == tenant]
    if priority is not None:
        rows = [row for row in rows if row["priority"] == priority]
    rows.sort(key=lambda row: (-row["created_at"], row["id"]))
    total = len(rows)
    begin = (page - 1) * page_size
    return 200, {"items": rows[begin:begin + page_size], "total": total, "page": page, "page_size": page_size}
