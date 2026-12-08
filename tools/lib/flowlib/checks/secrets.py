"""Secrets scan (plan §8): key-shaped strings in project files. Never prints the value.

Secret files themselves (.env, credentials, .ssh) are flagged by name and never read.
"""
import re
from pathlib import PurePosixPath

from flowlib.checks.files import project_files, read_text
from flowlib.checks.registry import register
from flowlib.findings import Finding

PATTERNS = {
    "AWS access key": re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    "private key": re.compile(r"-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY"),
    "GitHub token": re.compile(r"\bgh[pousr]_[A-Za-z0-9]{36,}\b"),
    "Slack token": re.compile(r"\bxox[abprs]-[A-Za-z0-9-]{10,}"),
    "Anthropic key": re.compile(r"\bsk-ant-[A-Za-z0-9_-]{20,}"),
    "OpenAI-style key": re.compile(r"\bsk-(?:proj-)?[A-Za-z0-9]{32,}\b"),
    "assigned secret": re.compile(
        r"(?i)\b(?:api[_-]?key|secret|token|passw(?:or)?d)\b[\"']?\s*[:=]\s*[\"'][^\"'\s]{12,}[\"']"),
}
CREDENTIALS_RE = re.compile(r"(?i)^\.?credentials(?:\.[a-z0-9]+)?$")
SAFE_ENV = {".env.example", ".env.sample", ".env.template", ".env.dist"}


def _secret_file(rel: str) -> bool:
    p = PurePosixPath(rel)
    return (".ssh" in p.parts or CREDENTIALS_RE.match(p.name) is not None
            or (p.name.startswith(".env") and p.name not in SAFE_ENV))


@register("secrets")
def check(p) -> list[Finding]:
    out = []
    for rel in project_files(p.root, p.cfg.get("checks", {}).get("secrets_ignore", [])):
        if _secret_file(rel):
            out.append(Finding("ERROR", "secrets", rel,
                               "secret file in the project (not read); keep it untracked"))
            continue
        text = read_text(p.root, rel)
        for n, line in enumerate((text or "").splitlines(), 1):
            for name, rx in PATTERNS.items():
                if rx.search(line):
                    out.append(Finding("ERROR", "secrets", f"{rel}:{n}", f"looks like {name}"))
                    break
    return out
