"""tools/cleanup: list session temp dirs and delete/ contents; remove them only on user OK.

Agents may `add` and `list`. `apply` is for the user in their own terminal: it refuses
inside Claude Code (CLAUDECODE set, or a `claude` parent process), without a TTY, or
without the typed word `delete`;
guard_bash also blocks it for agents (CLAUDE.md: agents never delete).
"""
from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from flowlib.cli_common import make_parser
from flowlib.fsutil import write_atomic

REGISTRY = Path(".flow") / "tmp-paths.txt"
CONFIRM_WORD = "delete"
# the `claude` binary (any path, any args) or the npm package entry point
CLAUDE_PROC_RE = re.compile(r"(?:^|/)claude(?:\s|$)|claude-code/cli")
HINT = ("To remove them, run `cd {root} && tools/cleanup apply` in your own terminal "
        "(not inside Claude Code).")


def temp_roots() -> list[str]:
    """/tmp and the user's $TMPDIR; not all of /var/folders (it also holds system caches)."""
    roots = {"/tmp", "/private/tmp", tempfile.gettempdir()}
    return sorted({os.path.realpath(r) for r in roots})


def _under(real: str, base: str) -> bool:
    return real.startswith(base.rstrip("/") + "/")


def is_temp(path: Path) -> bool:
    """True if path resolves strictly inside a temp root and contains no temp root."""
    real = os.path.realpath(path)
    roots = temp_roots()
    if any(r == real or _under(r, real) for r in roots):
        return False
    return any(_under(real, r) for r in roots)


def _inside(path: Path, root: Path) -> bool:
    real, base = os.path.realpath(path), os.path.realpath(root)
    return real == base or _under(real, base)


def _temp_outside_project(path: Path, root: Path) -> bool:
    """Registry rule: absolute, no '..', a temp path, and nothing to do with the project."""
    if not path.is_absolute() or ".." in path.parts:
        return False
    real = os.path.realpath(path)
    project = os.path.realpath(root)
    return is_temp(path) and not _inside(path, root) and not _under(project, real)


def validate_add(path: Path, root: Path) -> Path:
    if not path.exists():
        raise ValueError(f"{path}: does not exist")
    if _inside(path, root):
        raise ValueError(f"{path}: inside the project; use delete/ instead")
    real = Path(os.path.realpath(path))
    if not _temp_outside_project(real, root):
        raise ValueError(f"{path}: not under a temp root ({', '.join(temp_roots())})")
    return real


def _registry_lines(root: Path) -> list[str]:
    reg = Path(root) / REGISTRY
    if not reg.is_file():
        return []
    return [ln.strip() for ln in reg.read_text().splitlines() if ln.strip()]


def registered(root: Path) -> list[Path]:
    """Valid registry entries; hand-edited bad lines are ignored (see rejected())."""
    return [Path(ln) for ln in _registry_lines(root) if _temp_outside_project(Path(ln), root)]


def rejected(root: Path) -> list[str]:
    return [ln for ln in _registry_lines(root) if not _temp_outside_project(Path(ln), root)]


def register(root: Path, paths: list[Path]) -> None:
    current = registered(root)
    for p in paths:
        real = Path(os.path.realpath(p))
        if real not in current:
            current.append(real)
    reg = Path(root) / REGISTRY
    reg.parent.mkdir(parents=True, exist_ok=True)
    write_atomic(reg, "".join(f"{p}\n" for p in current))


def clear_registry(root: Path) -> None:
    if (Path(root) / REGISTRY).is_file():
        write_atomic(Path(root) / REGISTRY, "")


def size_of(path: Path) -> int:
    """Disk use like du: allocated blocks, hardlinks counted once, symlinks not followed."""
    seen: set[tuple[int, int]] = set()

    def used(p: str) -> int:
        try:
            st = os.lstat(p)
        except OSError:
            return 0
        if (st.st_dev, st.st_ino) in seen:
            return 0
        seen.add((st.st_dev, st.st_ino))
        return st.st_blocks * 512

    total = used(str(path))
    if path.is_dir() and not path.is_symlink():
        for dirpath, dirs, files in os.walk(path):
            total += sum(used(os.path.join(dirpath, n)) for n in dirs + files)
    return total


def human_size(n: float) -> str:
    for unit in ("B", "K", "M", "G"):
        if n < 1024 or unit == "G":
            return f"{int(n)}B" if unit == "B" else f"{n:.1f}{unit}"
        n /= 1024
    return f"{n:.1f}G"


def delete_dir_ok(root: Path) -> bool:
    d = Path(root) / "delete"
    return d.is_dir() and not d.is_symlink()


def _delete_children(root: Path) -> list[Path]:
    return sorted((Path(root) / "delete").iterdir()) if delete_dir_ok(root) else []


def _remove(path: Path) -> None:
    if path.is_dir() and not path.is_symlink():
        shutil.rmtree(path)  # does not follow symlinks inside the tree
    else:
        path.unlink()


def _exists(p: Path) -> bool:
    return p.exists() or p.is_symlink()


def show(root: Path) -> None:
    total, present = 0, 0
    sections = (("Temp paths (registered with `tools/cleanup add`):", registered(root)),
                (f"Project {Path(root) / 'delete'}/:", _delete_children(root)))
    for title, paths in sections:
        print(title)
        for p in paths:
            if not _exists(p):
                print(f"  gone   {p}")
                continue
            n = size_of(p)
            total += n
            present += 1
            print(f"  {human_size(n):>6} {p}")
        if not paths:
            print("  (none)")
    for line in rejected(root):
        print(f"  ignored (not a valid temp path) {line}", file=sys.stderr)
    if (Path(root) / "delete").is_symlink():
        print("  ignored: delete/ is a symlink", file=sys.stderr)
    print(f"  {human_size(total):>6} total")
    print(HINT.format(root=os.path.realpath(root)) if present else "Nothing to remove.")


def _ps_parent(pid: int) -> tuple[int, str] | None:
    """(parent pid, command line) of pid, or None if it is gone. Raises if ps fails."""
    try:
        out = subprocess.run(["ps", "-o", "ppid=", "-o", "args=", "-p", str(pid)],
                             capture_output=True, text=True, timeout=5, check=False).stdout
    except (OSError, subprocess.SubprocessError) as e:
        raise RuntimeError(f"ps failed: {e}") from e
    parts = out.strip().split(None, 1)
    if not parts or not parts[0].isdigit():
        return None
    return int(parts[0]), parts[1] if len(parts) > 1 else ""


def ancestors(pid: int | None = None, parent=_ps_parent) -> list[str]:
    """Command lines of pid's ancestors, nearest first (stops at pid 1, a loop, or 64)."""
    chain, seen = [], set()
    pid = os.getppid() if pid is None else pid
    while pid > 1 and pid not in seen and len(chain) < 64:
        seen.add(pid)
        info = parent(pid)
        if info is None:
            break
        pid, args = info
        chain.append(args)
    return chain


def in_claude_code(chain: list[str] | None = None) -> bool:
    """CLAUDECODE set (even empty), or a Claude Code process among the parents. Unsetting
    the variable does not change the parents. Fails closed if ps cannot be run."""
    if "CLAUDECODE" in os.environ:
        return True
    try:
        chain = ancestors() if chain is None else chain
    except RuntimeError:
        return True
    if not chain:  # our parent always exists: an empty chain means ps told us nothing
        return True
    return any(CLAUDE_PROC_RE.search(a) for a in chain)


def apply(root: Path, isatty, ask) -> int:
    if in_claude_code():
        print("cleanup apply: refused inside Claude Code. "
              + HINT.format(root=os.path.realpath(root)), file=sys.stderr)
        return 2
    show(root)
    if not isatty():
        print("cleanup apply: needs an interactive terminal (user only)", file=sys.stderr)
        return 2
    reply = ask(f"Type '{CONFIRM_WORD}' to remove the paths above: ")
    if (reply or "").strip() != CONFIRM_WORD:
        print("cleanup apply: not confirmed; nothing removed", file=sys.stderr)
        return 2
    delete_real = os.path.realpath(Path(root) / "delete")
    for p in registered(root):  # validated on load; checked again right before removal
        if _exists(p) and _temp_outside_project(p, root):
            _remove(p)
            print(f"  removed {p}")
    for p in _delete_children(root):
        if delete_dir_ok(root) and os.path.realpath(p.parent) == delete_real:
            _remove(p)
            print(f"  removed {p}")
    clear_registry(root)
    return 0


def main(argv=None, *, isatty=None, ask=None) -> int:
    parser = make_parser("cleanup", "List session temp dirs and delete/ contents (sw-flow). "
                         "`apply` removes them after typed confirmation (user's own terminal).")
    sub = parser.add_subparsers(dest="cmd")
    sub.add_parser("list", help="show registered temp paths and delete/ contents (default)")
    add = sub.add_parser("add", help="register temp paths created outside the project")
    add.add_argument("paths", nargs="+", type=Path)
    sub.add_parser("apply", help="remove listed paths after typing 'delete' (user only)")
    try:
        args = parser.parse_args(argv)
    except SystemExit as e:  # in-process callers get the code
        return e.code if isinstance(e.code, int) else 2
    root = args.root
    if args.cmd == "add":
        try:
            valid = [validate_add(p, root) for p in args.paths]
        except ValueError as e:
            print(f"cleanup add: {e}", file=sys.stderr)
            return 2
        register(root, valid)
        return 0
    if args.cmd == "apply":
        return apply(root, isatty or sys.stdin.isatty, ask or input)
    show(root)
    return 0


if __name__ == "__main__":
    sys.exit(main())
