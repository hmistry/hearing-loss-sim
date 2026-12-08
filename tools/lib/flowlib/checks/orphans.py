"""Orphans: test cases without valid traces, test files without TC ids, undefined TC refs."""
import re
from pathlib import Path

from flowlib.checks.registry import register
from flowlib.findings import Finding

TC_RE = re.compile(r"\bTC-\d+\b")
FR_RE = re.compile(r"^FR-\d+$")
SKIP_DIRS = {"fixtures", "__pycache__"}


def is_test_file(path: Path) -> bool:
    n = path.name
    return n.startswith("test_") or "_test." in n or ".test." in n or ".spec." in n


def test_files(tests_dir: Path) -> list[Path]:
    if not tests_dir.is_dir():
        return []
    return sorted(f for f in tests_dir.rglob("*") if f.is_file() and is_test_file(f)
                  and not SKIP_DIRS & set(f.relative_to(tests_dir).parts[:-1]))


@register("orphans")
def check(p) -> list[Finding]:
    out = list(p.cases.errors)
    known = (p.frs or set()) | p.acs
    for cid in sorted(p.cases.by_id):
        traces = p.cases.by_id[cid].get("traces_to")
        if not traces or not isinstance(traces, list):
            out.append(Finding("ERROR", "orphans", cid, "traces_to is empty"))
            continue
        for target in traces:
            if p.frs is None and FR_RE.match(str(target)):
                continue  # PRD missing: coverage already warns; FR traces cannot be checked
            if str(target) not in known:
                out.append(Finding("ERROR", "orphans", cid, f"unknown trace {target}"))
    referenced: set[str] = set()
    for f in test_files(p.root / p.cfg["trace"]["tests_dir"]):
        rel = f.relative_to(p.root).as_posix()
        ids = set(TC_RE.findall(f.read_text(errors="ignore")))
        if not ids:
            out.append(Finding("ERROR", "orphans", rel, "test file references no TC id"))
        for cid in sorted(ids - p.cases.by_id.keys()):
            out.append(Finding("ERROR", "orphans", cid, f"referenced in {rel} but not defined"))
        referenced |= ids
    for cid in sorted(p.cases.by_id.keys() - referenced):
        out.append(Finding("WARN", "orphans", cid, "no test references it"))
    return out
