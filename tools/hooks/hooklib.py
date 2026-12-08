"""Stdlib-only helpers shared by Claude Code hooks (no venv needed in other projects).

Fail closed: Claude Code only blocks on exit 2, so every error path must exit 2.
Python 3.9 compatible (macOS /usr/bin/python3), hence the __future__ import.
"""
from __future__ import annotations

import json
import os
import sys

LOCK_NAME = ".lock"


def resolve(path: str, base: str) -> str:
    """Absolute, symlink-resolved path: expands ~, joins relative paths to base, handles '..'."""
    path = os.path.expanduser(path)
    if not os.path.isabs(path):
        path = os.path.join(base, path)
    return os.path.realpath(path)


def is_inside(path: str, root: str) -> bool:
    root = os.path.realpath(root)
    return path == root or path.startswith(root.rstrip(os.sep) + os.sep)


def locked_dir(path: str, root: str) -> str | None:
    """Nearest dir from path's parent up to root that holds a .lock file, else None."""
    root = os.path.realpath(root)
    d = os.path.dirname(path)
    while is_inside(d, root):
        if os.path.isfile(os.path.join(d, LOCK_NAME)):
            return d
        if d == root:
            break
        d = os.path.dirname(d)
    return None


def base_dir(payload: dict, project_dir: str) -> str:
    """Directory relative paths are resolved against: the payload cwd if absolute, else root."""
    cwd = payload.get("cwd")
    return cwd if isinstance(cwd, str) and os.path.isabs(cwd) else project_dir


def read_payload() -> dict | None:
    try:
        data = json.loads(sys.stdin.read())
    except ValueError:
        return None
    return data if isinstance(data, dict) else None


RULE_NOTE = ("This is a project safety rule, not an error. Do not work around it (no "
             "rewording, other tools or scripts). If the action is needed, stop and ask the "
             "user, and note it in the ticket.")


def finish(reason: str | None, note: str = RULE_NOTE) -> None:
    """Exit 0 to allow, or print the reason and exit 2 to block (Claude Code hook protocol)."""
    if reason:
        print(f"blocked by sw-flow hook: {reason}. {note}", file=sys.stderr)
        sys.exit(2)
    sys.exit(0)


def run(decide_fn, note: str = RULE_NOTE) -> None:
    """Call decide_fn() -> reason|None and exit; any exception blocks (fail closed)."""
    try:
        reason = decide_fn()
    except Exception as e:  # noqa: BLE001  fail closed on any bug or bad input
        reason = f"hook error ({e.__class__.__name__}); failing closed"
    finish(reason, note)
