"""PreToolUse guard for file edits: block writes outside the project or into locked dirs.

Usage: guard_paths.sh [--allow DIR ...] [--allow-project-memory]
  --allow DIR             extra writable root outside the project
  --allow-project-memory  this project's Claude Code memory dir (from CLAUDE_PROJECT_DIR)
"""
from __future__ import annotations

import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir

import hooklib

PATH_KEYS = {"Write": "file_path", "Edit": "file_path", "MultiEdit": "file_path",
             "NotebookEdit": "notebook_path"}


def decide(payload: dict | None, project_dir: str | None,
           allow: list[str] | None = None) -> str | None:
    """Return a block reason, or None to allow. Fails closed on bad input."""
    if not project_dir:
        return "CLAUDE_PROJECT_DIR is not set"
    if not isinstance(payload, dict):
        return "hook input is not a JSON object"
    tool = payload.get("tool_name")
    if not isinstance(tool, str):
        return "hook input has no tool_name"
    key = PATH_KEYS.get(tool)
    if key is None:
        return None
    tool_input = payload.get("tool_input")
    path = tool_input.get(key) if isinstance(tool_input, dict) else None
    if not isinstance(path, str) or not path:
        return f"{tool}: missing tool_input.{key}"
    resolved = hooklib.resolve(path, hooklib.base_dir(payload, project_dir))
    if hooklib.is_inside(resolved, project_dir):
        locked = hooklib.locked_dir(resolved, project_dir)
        if locked:
            return f"{path} is in a locked directory ({locked}); acceptance tests are locked"
        return None
    for extra in allow or []:
        if hooklib.is_inside(resolved, hooklib.resolve(extra, project_dir)):
            return None
    return f"{path} is outside the project ({project_dir})"


def project_memory_dir(project_dir: str) -> str:
    """~/.claude/projects/<slug>/memory; Claude Code's slug maps non-alphanumerics to '-'."""
    slug = re.sub(r"[^A-Za-z0-9]", "-", project_dir)
    return os.path.join(os.path.expanduser("~"), ".claude", "projects", slug, "memory")


def parse_allow(argv: list[str], project_dir: str | None = None) -> list[str]:
    allow, it = [], iter(argv)
    for arg in it:
        if arg == "--allow":
            allow.append(next(it))
        elif arg == "--allow-project-memory" and project_dir:
            allow.append(project_memory_dir(project_dir))
        else:
            raise ValueError(f"unknown argument {arg}")
    return allow


if __name__ == "__main__":
    hooklib.run(lambda: decide(hooklib.read_payload(), os.environ.get("CLAUDE_PROJECT_DIR"),
                               parse_allow(sys.argv[1:], os.environ.get("CLAUDE_PROJECT_DIR"))))
