"""Append-only JSONL helper (one object per line)."""
import json
from pathlib import Path


def append(path: Path, record: dict) -> None:
    with Path(path).open("a") as f:
        f.write(json.dumps(record, ensure_ascii=False, separators=(",", ":")) + "\n")
