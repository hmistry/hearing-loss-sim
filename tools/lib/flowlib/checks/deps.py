"""Dependency audit, offline (plan §8): manifests without a lockfile, unpinned requirements.

A network audit (pip-audit, npm audit) is left to the verify step with the user's OK.
"""
import re

from flowlib.checks.registry import register
from flowlib.findings import Finding

LOCKS = {
    "pyproject.toml": ("uv.lock", "poetry.lock", "pdm.lock", "requirements.lock"),
    "package.json": ("package-lock.json", "pnpm-lock.yaml", "yarn.lock", "bun.lockb"),
    "Cargo.toml": ("Cargo.lock",), "go.mod": ("go.sum",), "Gemfile": ("Gemfile.lock",),
}
REQ_NAME_RE = re.compile(r"^\s*([A-Za-z0-9][A-Za-z0-9._-]*)")


@register("deps")
def check(p) -> list[Finding]:
    out = []
    for manifest, locks in LOCKS.items():
        if (p.root / manifest).is_file() and not any((p.root / lk).exists() for lk in locks):
            out.append(Finding("WARN", "deps", manifest,
                               f"no lockfile ({' or '.join(locks)}); builds are not reproducible"))
    req = p.root / "requirements.txt"
    if req.is_file():
        loose = []
        for line in req.read_text(errors="replace").splitlines():
            line = line.split("#", 1)[0].strip()
            if line and not line.startswith("-") and "==" not in line and "@" not in line:
                m = REQ_NAME_RE.match(line)
                loose.append(m.group(1) if m else line)
        if loose:
            out.append(Finding("WARN", "deps", "requirements.txt",
                               "unpinned: " + ", ".join(loose[:10])))
    return out
