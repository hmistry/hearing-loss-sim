"""Project snapshot shared by checks: config plus tickets, with load errors as findings."""
import re
from functools import cached_property
from pathlib import Path

import yaml

from flowlib import config
from flowlib.findings import Finding
from flowlib.tickets import Ticket, TicketError, load, ticket_files

# One character class (no nested quantifiers) keeps matching linear per line.
FR_DEF_RE = re.compile(r"^[ \t|#*>-]*(FR-\d+)\b", re.MULTILINE)


class _Cases:
    """Test cases from testcases/*.yaml, keyed by id, with load errors as findings."""

    def __init__(self, root: Path):
        self.by_id: dict[str, dict] = {}
        self.source: dict[str, str] = {}
        self.errors: list[Finding] = []
        for path in sorted((root / "testcases").glob("*.yaml")):
            rel = path.relative_to(root).as_posix()
            try:
                data = yaml.safe_load(path.read_text())
            except (OSError, UnicodeDecodeError, yaml.YAMLError) as e:
                self.errors.append(Finding("ERROR", "orphans", rel,
                                           f"unreadable ({e.__class__.__name__})"))
                continue
            cases = data.get("cases") if isinstance(data, dict) else None
            if not isinstance(cases, list):
                self.errors.append(Finding("ERROR", "orphans", rel, "expected a cases list"))
                continue
            for case in cases:
                cid = case.get("id") if isinstance(case, dict) else None
                if not isinstance(cid, str):
                    self.errors.append(Finding("ERROR", "orphans", rel, "case without id"))
                elif cid in self.by_id:
                    self.errors.append(Finding("ERROR", "orphans", cid,
                                               f"duplicate test case id (also in {self.source[cid]})"))
                else:
                    self.by_id[cid] = case
                    self.source[cid] = rel


class Project:
    def __init__(self, root: Path):
        self.root = Path(root)
        self.cfg = config.load(self.root)
        self.tickets: dict[str, Ticket] = {}
        self.load_errors: list[Finding] = []
        for path in ticket_files(self.root):
            rel = path.relative_to(self.root).as_posix()
            try:
                t = load(path)
            except TicketError as e:
                self.load_errors.append(Finding("ERROR", "tickets", rel, _strip_path(e)))
                continue
            if t.id in self.tickets:
                self.load_errors.append(Finding("ERROR", "tickets", rel, f"duplicate id {t.id}"))
                continue
            self.tickets[t.id] = t

    @cached_property
    def fr_source(self) -> str:
        return self.cfg["trace"]["fr_source"]

    @cached_property
    def frs(self) -> set[str] | None:
        """FR ids defined in the PRD, or None when the PRD is missing."""
        path = self.root / self.fr_source
        if not path.is_file():
            return None
        return set(FR_DEF_RE.findall(path.read_text(errors="replace")))

    @cached_property
    def acs(self) -> set[str]:
        """Acceptance criterion ids as T-NNN#AC-n."""
        out = set()
        for tid, t in self.tickets.items():
            items = t.data.get("acceptance")
            for ac in items if isinstance(items, list) else []:
                if isinstance(ac, dict) and "id" in ac:
                    out.add(f"{tid}#{ac['id']}")
        return out

    @cached_property
    def cases(self) -> _Cases:
        return _Cases(self.root)

    @cached_property
    def traced(self) -> dict[str, set[str]]:
        """Trace target -> set of test case types that trace to it."""
        out: dict[str, set[str]] = {}
        for case in self.cases.by_id.values():
            traces = case.get("traces_to")
            for target in traces if isinstance(traces, list) else []:
                out.setdefault(str(target), set()).add(str(case.get("type")))
        return out


def _strip_path(err: Exception) -> str:
    return str(err).split(": ", 1)[-1]
