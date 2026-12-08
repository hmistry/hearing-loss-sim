"""PreToolUse hook (Bash): on `git commit`, run lint and tests; block the commit if one fails.

Usage: ticket_boundary.sh [--cmd "CMD" ...]  (default: flow.config.yaml `commands:`)
Commands run in CLAUDE_PROJECT_DIR without a shell. Register with timeout 300 (Q3).
"""
from __future__ import annotations

import json
import os
import shlex
import subprocess
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I drops the script dir

import guard_bash
import hooklib

DEFAULT_CMDS = ["uv run ruff check .", "uv run pytest -q"]
TAIL_LINES = 20
BUDGET_S = 280  # under the 300 s hook timeout: a Claude Code timeout would let the commit pass
NOTE = ("This is the sw-flow ticket-boundary gate. If a check failed, fix the cause and commit "
        "again; do not skip, weaken or bypass the checks. If the hook itself failed, do not "
        "work around it; ask the user.")


def parse_cmds(argv: list[str]) -> list[str]:
    cmds, it = [], iter(argv)
    for arg in it:
        if arg != "--cmd":
            raise ValueError(f"unknown argument {arg!r}")
        cmds.append(next(it))
    return cmds


FLOW = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "flow")


def config_cmds(project_dir: str) -> list[str]:
    """flow.config.yaml `commands:` read by tools/flow, the same YAML loader and validator as
    every other tool. No flow.config.yaml: DEFAULT_CMDS. Errors raise ValueError (fail closed)."""
    if not os.path.isfile(os.path.join(project_dir, "flow.config.yaml")):
        return list(DEFAULT_CMDS)
    try:
        r = subprocess.run([FLOW, "--root", project_dir, "config", "commands"],
                           capture_output=True, text=True, timeout=60, check=False)
    except (OSError, subprocess.SubprocessError) as e:
        raise ValueError(f"tools/flow could not run ({e})") from e
    if r.returncode != 0:
        raise ValueError((r.stderr.strip() or "tools/flow failed")[-300:])
    try:
        cmds = json.loads(r.stdout)
    except json.JSONDecodeError as e:
        raise ValueError("tools/flow config commands: not JSON") from e
    if not isinstance(cmds, list) or not all(isinstance(c, str) for c in cmds):
        raise ValueError("flow.config.yaml commands: expected a list of strings")
    return cmds


def commands(argv: list[str], project_dir: str) -> list[str]:
    """--cmd arguments win; otherwise flow.config.yaml `commands:`."""
    return parse_cmds(argv) or config_cmds(project_dir)


def is_commit(cmd: str) -> bool:
    """True if any simple command in cmd is `git ... commit`. Unparseable -> substring test."""
    try:
        segs = guard_bash.segments(cmd)
    except ValueError:
        return "git" in cmd and "commit" in cmd
    for seg in segs:
        w = guard_bash.unwrap(seg.words)
        if w[:1] == ["git"] and guard_bash.git_subcommand(w[1:]) == "commit":
            return True
        if w[:1] == ["eval"] and is_commit(" ".join(w[1:])):
            return True
        if w[:1] and w[0] in guard_bash.SHELLS:
            script = guard_bash.shell_script(w[1:])
            if script is not None and is_commit(script):  # -c, -lc, -ec, -c -- ...
                return True
            piped = " ".join(seg.piped_from or [])
            if "git" in piped and "commit" in piped:  # echo git commit | sh (best effort)
                return True
    return False


def run_checks(cmds: list[str], cwd: str, budget: float = BUDGET_S) -> str | None:
    """Run each command (stdout+stderr interleaved); on the first failure return its tail."""
    deadline = time.monotonic() + budget
    for cmd in cmds:
        try:
            r = subprocess.run(shlex.split(cmd), cwd=cwd, stdout=subprocess.PIPE,
                               stderr=subprocess.STDOUT, text=True, check=False,
                               timeout=max(deadline - time.monotonic(), 0.1))
        except subprocess.TimeoutExpired:
            return f"ticket-boundary check `{cmd}` timed out (budget {budget:g} s)"
        except OSError as e:
            return f"ticket-boundary check `{cmd}` could not run ({e})"
        if r.returncode != 0:
            tail = "\n".join(r.stdout.rstrip().splitlines()[-TAIL_LINES:])
            return f"ticket-boundary check `{cmd}` failed (exit {r.returncode}):\n{tail}\n--"
    return None


def decide(payload: dict | None, project_dir: str | None, cmds) -> str | None:
    """cmds: a list, or a callable returning one (read only for commits; ValueError blocks)."""
    if not project_dir:
        return "CLAUDE_PROJECT_DIR is not set"
    if not isinstance(payload, dict) or not isinstance(payload.get("tool_name"), str):
        return "hook input is not a valid JSON object"
    if payload["tool_name"] != "Bash":
        return None
    tool_input = payload.get("tool_input")
    cmd = tool_input.get("command") if isinstance(tool_input, dict) else None
    if not isinstance(cmd, str):
        return "Bash: missing tool_input.command"
    if not is_commit(cmd):
        return None
    if callable(cmds):
        try:
            cmds = cmds()
        except (ValueError, OSError) as e:
            return f"cannot read commit checks ({e})"
    return run_checks(cmds, project_dir)


def main_decide() -> str | None:
    project_dir = os.environ.get("CLAUDE_PROJECT_DIR")
    return decide(hooklib.read_payload(), project_dir,
                  lambda: commands(sys.argv[1:], project_dir))


if __name__ == "__main__":
    hooklib.run(main_decide, NOTE)
