"""Ticket YAML model: load, validate, and minimal-diff field edits (plan §10, §11)."""
import json
import re
from dataclasses import dataclass, field
from pathlib import Path

import yaml

from flowlib.config import TIER_RANK
from flowlib.findings import Finding
from flowlib.fsutil import write_atomic

REQUIRED = ("id", "title", "feature", "tier", "size", "depends_on", "status", "note", "fr",
            "spec_ref", "description", "acceptance", "test_requirements", "technical_notes",
            "out_of_scope")
STATUSES = ("todo", "doing", "review", "done", "blocked", "stale")
SIZES = ("S", "M", "L")
EDITABLE = ("status", "note")


class TicketError(ValueError):
    pass


class TicketNotFound(KeyError):
    pass


@dataclass
class Ticket:
    id: str
    title: str
    feature: str
    tier: str
    size: str
    status: object
    note: object
    depends_on: list
    fr: list
    path: Path
    data: dict = field(repr=False)


def _parse(text: str, path: Path) -> dict:
    try:
        data = yaml.safe_load(text)
    except yaml.YAMLError as e:
        raise TicketError(f"{path}: invalid YAML ({e.__class__.__name__})") from e
    if not isinstance(data, dict):
        raise TicketError(f"{path}: top level must be a mapping")
    return data


def load(path: Path) -> Ticket:
    path = Path(path)
    try:
        text = path.read_text()
    except (OSError, UnicodeDecodeError) as e:
        raise TicketError(f"{path}: unreadable ({e.__class__.__name__})") from e
    data = _parse(text, path)
    for key in REQUIRED:
        if key not in data:
            raise TicketError(f"{path}: missing field {key}")
    return Ticket(id=str(data["id"]), title=data["title"], feature=data["feature"],
                  tier=data["tier"], size=data["size"], status=data["status"],
                  note=data["note"], depends_on=data["depends_on"] or [], fr=data["fr"] or [],
                  path=path, data=data)


def ticket_files(root: Path) -> list[Path]:
    return sorted(Path(root).glob("tickets/*/T-*.yaml"))


def load_all(root: Path) -> dict[str, Ticket]:
    out: dict[str, Ticket] = {}
    for path in ticket_files(root):
        t = load(path)
        if t.id in out:
            raise TicketError(f"{path}: duplicate id {t.id} (also {out[t.id].path})")
        out[t.id] = t
    return out


def find(root: Path, ticket_id: str) -> Ticket:
    try:
        return load_all(root)[ticket_id]
    except KeyError:
        raise TicketNotFound(ticket_id) from None


def validate(t: Ticket, cfg: dict) -> list[Finding]:
    errs = []

    def bad(msg):
        errs.append(Finding("ERROR", "tickets", t.id, msg))

    if not _one_of(t.status, STATUSES):
        bad(f"status {t.status!r} not in {'|'.join(STATUSES)}")
    if not _one_of(t.tier, TIER_RANK):
        bad(f"tier {t.tier!r} not in {'|'.join(TIER_RANK)}")
    if not _one_of(t.size, SIZES):
        bad(f"size {t.size!r} not in {'|'.join(SIZES)}")
    if not isinstance(t.note, str) or "\n" in t.note:
        bad("note must be a single-line string")
    elif len(t.note) > cfg["docs"]["note_max_chars"]:
        bad(f"note is {len(t.note)} chars, max {cfg['docs']['note_max_chars']}")
    for key in ("depends_on", "fr"):
        if not isinstance(getattr(t, key), list):
            bad(f"{key} must be a list")
    acs = t.data["acceptance"]
    if not isinstance(acs, list) or not all(isinstance(a, dict) and "id" in a for a in acs):
        bad("acceptance must be a list of {id, text}")
    text = t.path.read_text()
    for key in EDITABLE:
        if len(_line_re(key).findall(text)) != 1:
            bad(f"{key} must be one top-level single-line scalar")
    return errs


def _one_of(value, allowed) -> bool:
    return isinstance(value, str) and value in allowed


def _line_re(key: str) -> re.Pattern:
    return re.compile(rf"^{key}:(?:[ \t].*)?$", re.MULTILINE)


def _scalar(key: str, value: str) -> str:
    return json.dumps(value, ensure_ascii=False) if key == "note" else value


def edited_text(path: Path, key: str, value: str) -> str:
    """New file text with one top-level scalar line replaced; raises TicketError, writes nothing."""
    if key not in EDITABLE:
        raise TicketError(f"{key}: not editable (only {', '.join(EDITABLE)})")
    path = Path(path)
    text = path.read_text()
    pattern = _line_re(key)
    if len(pattern.findall(text)) != 1:
        raise TicketError(f"{path}: {key} is not a single top-level line")
    new = pattern.sub(lambda _: f"{key}: {_scalar(key, value)}", text, count=1)
    data = _parse(new, path)
    if data.get(key) != value:
        raise TicketError(f"{path}: {key} edit did not round-trip (multi-line value?)")
    return new


def set_field(path: Path, key: str, value: str) -> None:
    """Replace one top-level scalar line; re-parse; write atomically. File unchanged on error."""
    write_atomic(path, edited_text(path, key, value))
