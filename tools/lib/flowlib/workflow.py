"""Ticket workflow operations behind `tk`: status, notes, done, block/stale, next, locks."""
import re
from collections import deque
from datetime import UTC, datetime
from pathlib import Path

from flowlib import index, jsonl, usage
from flowlib.config import TEMPLATES, TIER_RANK
from flowlib.fsutil import write_atomic
from flowlib.tickets import (
    STATUSES,
    Ticket,
    TicketError,
    TicketNotFound,
    edited_text,
    load_all,
    set_field,
)

SIZE_RANK = {"S": 0, "M": 1, "L": 2}
FEATURE_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_-]*$")


def _get(tickets: dict[str, Ticket], tid: str) -> Ticket:
    if tid not in tickets:
        raise TicketNotFound(tid)
    return tickets[tid]


def dependents(deps: dict[str, list], tid: str) -> list[str]:
    """All tickets that transitively depend on tid (BFS on reverse edges), sorted. O(V+E)."""
    reverse: dict[str, list[str]] = {}
    for child, parents in deps.items():
        for parent in parents:
            reverse.setdefault(parent, []).append(child)
    seen, queue = {tid}, deque([tid])
    while queue:
        for child in reverse.get(queue.popleft(), []):
            if child not in seen:
                seen.add(child)
                queue.append(child)
    return sorted(seen - {tid})


def next_ticket(tickets: dict[str, Ticket], feature: str | None = None) -> Ticket | None:
    """Ready = todo with every dependency done (optionally in one feature); order by tier,
    size, id."""
    ready = [t for t in tickets.values() if t.status == "todo"
             and (feature is None or t.feature == feature) and all(
        d in tickets and tickets[d].status == "done" for d in t.depends_on)]
    if not ready:
        return None
    return min(ready, key=lambda t: (TIER_RANK.get(t.tier, 99), SIZE_RANK.get(t.size, 99), t.id))


def set_status(root: Path, tid: str, status: str) -> None:
    if status not in STATUSES:
        raise TicketError(f"status {status!r} not in {'|'.join(STATUSES)}")
    set_field(_get(load_all(root), tid).path, "status", status)
    index.write(root)


def set_note(root: Path, tid: str, text: str, cfg: dict) -> None:
    limit = cfg["docs"]["note_max_chars"]
    if "\n" in text or len(text) > limit:
        raise TicketError(f"note is {len(text)} chars (max {limit}, single line)")
    set_field(_get(load_all(root), tid).path, "note", text)


def mark_with_dependents(root: Path, tid: str, status: str) -> list[str]:
    tickets = load_all(root)
    _get(tickets, tid)
    ids = [tid] + dependents({k: t.depends_on for k, t in tickets.items()}, tid)
    # Prepare every edit first so one bad file leaves all tickets unchanged.
    edits = [(tickets[i].path, edited_text(tickets[i].path, "status", status)) for i in ids]
    for path, text in edits:
        write_atomic(path, text)
    index.write(root)
    return ids


def update_state(root: Path, nxt: Ticket | None, now: float) -> None:
    path = Path(root) / "state.md"
    text = path.read_text() if path.exists() else (TEMPLATES / "state.md").read_text()
    line = f"Next: {nxt.id} {nxt.title}" if nxt else "Next: N/A"
    text, found = re.subn(r"^Next:.*$", lambda _: line, text, count=1, flags=re.MULTILINE)
    if not found:
        text = text.rstrip("\n") + "\n" + line + "\n"
    day = datetime.fromtimestamp(now, UTC).date().isoformat()
    text = re.sub(r"^updated:.*$", f"updated: {day}", text, count=1, flags=re.MULTILINE)
    write_atomic(path, text)


def complete(root: Path, tid: str, cfg: dict, now: float, *, retries=None, cycles=None,
             model=None, effort=None) -> Ticket | None:
    """Mark done, regenerate index, set state.md Next, append one metrics line."""
    set_status(root, tid, "done")
    tickets = load_all(root)
    t = tickets[tid]
    snap = usage.read_snapshot(root) or {}
    jsonl.append(Path(root) / "metrics.jsonl", {
        "ts": datetime.fromtimestamp(now, UTC).isoformat(timespec="seconds"),
        "ticket": t.id, "feature": t.feature, "tier": t.tier, "size": t.size,
        "model": model, "effort": effort,
        "usage_pct": snap.get(f"{cfg['usage']['window']}_pct"),
        "retries": retries, "review_cycles": cycles,
    })
    nxt = next_ticket(tickets)
    update_state(root, nxt, now)
    return nxt


def _lock_path(root: Path, feature: str) -> Path:
    if not FEATURE_RE.match(feature):
        raise TicketError(f"invalid feature name {feature!r}")
    return Path(root) / "tests" / "acceptance" / feature / ".lock"


def lock(root: Path, feature: str) -> Path:
    path = _lock_path(root, feature)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.touch()
    return path


def unlock(root: Path, feature: str, now: float) -> Path:
    """Move the lock to delete/ (never deleted, per project rules)."""
    src = _lock_path(root, feature)
    if not src.exists():
        raise TicketError(f"{feature}: not locked")
    dest_dir = Path(root) / "delete"
    dest_dir.mkdir(exist_ok=True)
    dest = dest_dir / f"{feature}.lock.{int(now)}"
    n = 1
    while dest.exists():
        dest = dest_dir / f"{feature}.lock.{int(now)}.{n}"
        n += 1
    src.rename(dest)
    return dest
