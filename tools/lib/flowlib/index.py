"""Generate tickets/index.json and tickets/index.md from ticket YAML (plan §10)."""
import json
import time
from collections import Counter
from datetime import UTC, datetime
from pathlib import Path

from flowlib.fsutil import write_atomic
from flowlib.tickets import Ticket, load_all

FIELDS = ("id", "title", "feature", "tier", "size", "status", "depends_on")


def _iso(epoch: float) -> str:
    return datetime.fromtimestamp(epoch, UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def build(root: Path, tickets: dict[str, Ticket], now: float) -> dict:
    rows = []
    for tid in sorted(tickets):
        t = tickets[tid]
        row = {k: getattr(t, k) for k in FIELDS}
        row["path"] = t.path.relative_to(root).as_posix()
        rows.append(row)
    return {
        "generated": _iso(now),
        "tickets": rows,
        "counts": {
            "status": dict(sorted(Counter(str(r["status"]) for r in rows).items())),
            "feature": dict(sorted(Counter(r["feature"] for r in rows).items())),
        },
    }


def _cell(value) -> str:
    return str(value).replace("|", "\\|")


def render_md(data: dict) -> str:
    out = ["# Tickets Index", "", f"Generated: {data['generated']}"]
    by_feature: dict[str, list[dict]] = {}
    for r in data["tickets"]:
        by_feature.setdefault(r["feature"], []).append(r)
    for feature in sorted(by_feature):
        out += ["", f"## {feature}", "",
                "| ID | Title | Tier | Size | Status | Depends on |", "|---|---|---|---|---|---|"]
        for r in by_feature[feature]:
            deps = ", ".join(r["depends_on"]) or "N/A"
            out.append("| " + " | ".join(_cell(v) for v in (
                r["id"], r["title"], r["tier"], r["size"], r["status"], deps)) + " |")
    return "\n".join(out) + "\n"


def write(root: Path, now: float | None = None) -> dict:
    root = Path(root)
    data = build(root, load_all(root), time.time() if now is None else now)
    (root / "tickets").mkdir(exist_ok=True)
    write_atomic(root / "tickets" / "index.json", json.dumps(data, indent=1, sort_keys=True) + "\n")
    write_atomic(root / "tickets" / "index.md", render_md(data))
    return data
