"""Resolve a role to a model alias, effort and reviewer count from flow.config.yaml (plan §12).

Order: role default, then the size override, then the tier override (risk wins over size).
On attempt 3+ with escalate_on_retry, step effort up one level; if effort is already high or
above, step the model up instead (fast -> mid -> strongest); at the strongest model, step
effort up past high.
"""
from flowlib.config import ConfigError

LADDER = ("fast", "mid", "strongest")
EFFORT_LADDER = ("low", "medium", "high", "xhigh", "max")


def _escalate(spec: dict) -> dict:
    spec = dict(spec)
    effort = EFFORT_LADDER.index(spec["effort"])
    if effort < EFFORT_LADDER.index("high"):
        spec["effort"] = EFFORT_LADDER[effort + 1]
    elif spec["model"] != LADDER[-1]:
        spec["model"] = LADDER[LADDER.index(spec["model"]) + 1]
    elif effort < len(EFFORT_LADDER) - 1:
        spec["effort"] = EFFORT_LADDER[effort + 1]
    return spec


def resolve(cfg: dict, role: str, tier: str | None = None, size: str | None = None,
            attempt: int = 1) -> dict:
    models = cfg["models"]
    overrides = models.get("overrides", {}).get(role, {})
    if role not in models["roles"] and not overrides:
        raise ConfigError(f"models.roles.{role}: unknown role")
    spec = models["roles"].get(role, {"model": "mid", "effort": "medium"})
    for key in (f"size_{size}" if size else None, f"tier_{tier}" if tier else None):
        if key and key in overrides:
            spec = overrides[key]
    out = {"role": role, "tier": tier, "size": size, "attempt": attempt}
    if spec == "script_only":
        return {**out, "script_only": True, "model": None, "effort": None, "reviewers": 0}
    if attempt >= 3 and models.get("escalate_on_retry"):
        spec = _escalate(spec)
    return {**out, "script_only": False, "tier_model": spec["model"],
            "model": models["aliases"][spec["model"]], "effort": spec["effort"],
            "reviewers": spec.get("reviewers", 1)}
