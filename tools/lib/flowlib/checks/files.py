"""Project file listing shared by content checks: git-aware, skips tool and vendor dirs."""
import fnmatch
import os
import subprocess
from pathlib import Path

SKIP_DIRS = {".git", ".venv", "venv", "node_modules", "delete", ".flow", "__pycache__",
             "dist", "build", ".pytest_cache", ".ruff_cache", ".mypy_cache"}
MAX_BYTES = 1_000_000


def _git_files(root: Path) -> list[str] | None:
    if not (root / ".git").exists():
        return None
    try:
        r = subprocess.run(["git", "ls-files", "-co", "--exclude-standard", "-z"], cwd=root,
                           capture_output=True, text=True, timeout=30, check=False)
    except (OSError, subprocess.SubprocessError):
        return None
    return [p for p in r.stdout.split("\0") if p] if r.returncode == 0 else None


def _walk(root: Path) -> list[str]:
    out = []
    for dirpath, dirs, names in os.walk(root):
        dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS)
        rel = Path(dirpath).relative_to(root)
        out += [(rel / n).as_posix() for n in sorted(names)]
    return out


def project_files(root: Path, ignore: list[str] = (), suffixes: set[str] | None = None,
                  under: list[str] | None = None) -> list[str]:
    """Relative POSIX paths, sorted. ignore: glob patterns; under: top-level dirs to keep."""
    root = Path(root)
    paths = _git_files(root)
    paths = _walk(root) if paths is None else paths
    out = []
    for rel in sorted(set(paths)):
        parts = rel.split("/")
        if any(p in SKIP_DIRS for p in parts[:-1]):
            continue
        if under is not None and not any(rel == u or rel.startswith(u.rstrip("/") + "/")
                                         for u in under):
            continue
        if suffixes is not None and Path(rel).suffix.lower() not in suffixes:
            continue
        if any(fnmatch.fnmatch(rel, g) for g in ignore):
            continue
        out.append(rel)
    return out


def read_text(root: Path, rel: str) -> str | None:
    """File text, or None for missing, large or binary files."""
    path = Path(root) / rel
    try:
        if not path.is_file() or path.is_symlink() or path.stat().st_size > MAX_BYTES:
            return None
        data = path.read_bytes()
    except OSError:
        return None
    if b"\0" in data[:4096]:
        return None
    return data.decode("utf-8", errors="replace")
