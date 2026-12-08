"""Coverage: FR -> ticket -> test case, with test depth by ticket tier."""
from flowlib.checks.registry import register
from flowlib.findings import Finding


def _fr_findings(p) -> list[Finding]:
    out: list[Finding] = []
    implemented: set[str] = set()
    for tid in sorted(p.tickets):
        frs_of = p.tickets[tid].fr if isinstance(p.tickets[tid].fr, list) else []
        for fr in frs_of:
            if isinstance(fr, str) and fr in p.frs:
                implemented.add(fr)
            else:
                out.append(Finding("ERROR", "coverage", tid,
                                   f"fr {fr} not defined in {p.fr_source}"))
    for fr in sorted(p.frs):
        if fr not in implemented:
            out.append(Finding("ERROR", "coverage", fr, f"no ticket implements {fr}"))
        if fr not in p.traced:
            out.append(Finding("ERROR", "coverage", fr, f"no test case traces to {fr}"))
    return out


@register("coverage")
def check(p) -> list[Finding]:
    if p.frs is None:
        out = [Finding("WARN", "coverage", p.fr_source, "FR source not found; FR checks skipped")]
    else:
        out = _fr_findings(p)
    depth = p.cfg["tests"]["depth_by_tier"]
    for ac in sorted(p.acs):
        tier = p.tickets[ac.split("#", 1)[0]].tier
        required = depth.get(tier, []) if isinstance(tier, str) else []
        missing = [kind for kind in required if kind not in p.traced.get(ac, set())]
        if missing:
            out.append(Finding("ERROR", "coverage", ac,
                               "missing test case type(s): " + ", ".join(missing)))
    return out
