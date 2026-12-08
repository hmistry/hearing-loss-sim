"""Usage level from .flow/usage.json, with metrics.jsonl ticket-count fallback (plan §7)."""
import json
from datetime import datetime
from pathlib import Path

WINDOW_SECONDS = {"five_hour": 5 * 3600, "seven_day": 7 * 86400}
EXIT_CODES = {"ok": 0, "soft": 10, "hard": 20}


def read_snapshot(root: Path) -> dict | None:
    try:
        data = json.loads((Path(root) / ".flow" / "usage.json").read_text())
    except (OSError, ValueError):
        return None
    return data if isinstance(data, dict) else None


def read_metrics(root: Path) -> list[dict]:
    path = Path(root) / "metrics.jsonl"
    if not path.exists():
        return []
    out = []
    for line in path.read_text().splitlines():
        try:
            rec = json.loads(line)
        except ValueError:
            continue
        if isinstance(rec, dict):
            out.append(rec)
    return out


def _epoch(ts) -> float | None:
    try:
        return datetime.fromisoformat(str(ts)).timestamp()
    except ValueError:
        return None


def _level(pct: float, u: dict) -> str:
    if pct >= u["hard_stop_pct"]:
        return "hard"
    return "soft" if pct >= u["soft_stop_pct"] else "ok"


def evaluate(cfg: dict, snap: dict | None, metrics: list[dict], now: float) -> dict:
    u = cfg["usage"]
    window = u["window"]
    prefix = window  # usage.json keys: five_hour_pct, seven_day_pct, ...
    pct = snap.get(f"{prefix}_pct") if snap else None
    fresh = bool(snap) and isinstance(snap.get("ts"), (int, float)) \
        and now - snap["ts"] <= u["stale_minutes"] * 60
    # source "claude-plan-usage" is not implemented (P0); it behaves like "statusline".
    use_snapshot = u["source"] != "tickets_per_session"
    if use_snapshot and isinstance(pct, (int, float)) and fresh:
        resets = snap.get(f"{prefix}_resets_at")
        if isinstance(resets, (int, float)) and resets <= now:
            pct = 0
        return {"pct": pct, "window": window, "level": _level(pct, u), "source": "statusline"}
    since = now - WINDOW_SECONDS[window]
    done = sum(1 for m in metrics if (t := _epoch(m.get("ts"))) is not None and t >= since)
    level = "soft" if done >= u["tickets_per_session"] else "ok"
    return {"pct": None, "window": window, "level": level, "source": "tickets_per_session"}
