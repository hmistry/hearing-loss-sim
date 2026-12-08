"""Deterministic project checks. Each module registers itself in REGISTRY."""
from pathlib import Path

from flowlib.checks import (  # noqa: F401  (registration order = run order)
    budgets,
    copy_catalog,
    coverage,
    cycles,
    deps,
    orphans,
    secrets,
    style,
    tickets_lint,
)
from flowlib.checks.project import Project
from flowlib.checks.registry import REGISTRY
from flowlib.findings import Finding


def run(root: Path, names: list[str] | None = None) -> list[Finding]:
    names = list(names or REGISTRY)
    for name in names:
        if name not in REGISTRY:
            raise KeyError(name)
    project = Project(root)
    out: list[Finding] = []
    for name in names:
        out += REGISTRY[name](project)
    return out
