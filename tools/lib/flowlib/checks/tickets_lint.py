"""Ticket schema lint: load errors plus tickets.validate for each ticket."""
from flowlib.checks.registry import register
from flowlib.findings import Finding
from flowlib.tickets import validate


@register("tickets")
def check(project) -> list[Finding]:
    out = list(project.load_errors)
    for tid in sorted(project.tickets):
        out += validate(project.tickets[tid], project.cfg)
    return out
