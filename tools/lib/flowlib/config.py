"""Load and validate flow.config.yaml and tier-rules.yaml (template defaults + project overrides)."""
from pathlib import Path

import yaml

TEMPLATES = Path(__file__).resolve().parents[2] / "templates"
TIER_RANK = {"critical": 0, "high": 1, "med": 2, "low": 3}
MODELS = {"strongest", "mid", "fast"}
EFFORTS = {"low", "medium", "high", "xhigh", "max"}
AGENT_MODELS = {"opus", "sonnet", "haiku", "fable"}  # Agent tool aliases (track new versions)
GATE = {"enforce", "skip"}


class ConfigError(ValueError):
    pass


def _int(lo, hi=None):
    def ok(v):
        return isinstance(v, int) and not isinstance(v, bool) and v >= lo and (hi is None or v <= hi)
    ok.desc = f"int >= {lo}" + (f" and <= {hi}" if hi is not None else "")
    return ok


def _bool(v):
    return isinstance(v, bool)


_bool.desc = "bool"

# key path -> allowed set or predicate
RULES = {
    "gates.prd": GATE, "gates.spec_tests": GATE, "gates.tickets": GATE,
    "gates.feature": {"off", "per_feature", "every_n_percent", "at_completion"},
    "gates.feature_every_pct": _int(1, 100),
    "copy_review": {"off", "auto", "gate"},
    "usage.window": {"five_hour", "seven_day"},
    "usage.soft_stop_pct": _int(0, 100), "usage.hard_stop_pct": _int(0, 100),
    "usage.source": {"statusline", "claude-plan-usage", "tickets_per_session"},
    "usage.tickets_per_session": _int(1), "usage.stale_minutes": _int(1),
    "loops.test_retries": _int(1), "loops.review_cycles": _int(1),
    "loops.stop_on_same_error": _bool,
    "models.escalate_on_retry": _bool,
    "docs.note_max_chars": _int(1),
}


def load_file(path: Path) -> dict:
    data = yaml.safe_load(Path(path).read_text()) or {}
    if not isinstance(data, dict):
        raise ConfigError(f"{path}: top level must be a mapping")
    return data


def _merge(base: dict, over: dict) -> dict:
    out = dict(base)
    for k, v in over.items():
        out[k] = _merge(out[k], v) if isinstance(v, dict) and isinstance(out.get(k), dict) else v
    return out


def _get(cfg: dict, path: str):
    for part in path.split("."):
        if not isinstance(cfg, dict) or part not in cfg:
            raise ConfigError(f"{path}: missing")
        cfg = cfg[part]
    return cfg


def _check(key: str, value, rule) -> None:
    ok = value in rule if isinstance(rule, set) else rule(value)
    if not ok:
        allowed = "|".join(sorted(rule)) if isinstance(rule, set) else rule.desc
        raise ConfigError(f"{key}: invalid value {value!r} (expected {allowed})")


def _check_model_spec(key: str, spec) -> None:
    if spec == "script_only":
        return
    if not isinstance(spec, dict):
        raise ConfigError(f"{key}: expected mapping or script_only")
    _check(f"{key}.model", spec.get("model"), MODELS)
    _check(f"{key}.effort", spec.get("effort"), EFFORTS)
    if "reviewers" in spec:
        _check(f"{key}.reviewers", spec["reviewers"], _int(1))


def validate(cfg: dict) -> None:
    for key, rule in RULES.items():
        _check(key, _get(cfg, key), rule)
    if cfg["usage"]["soft_stop_pct"] >= cfg["usage"]["hard_stop_pct"]:
        raise ConfigError("usage.soft_stop_pct: must be below usage.hard_stop_pct")
    for role, spec in _get(cfg, "models.roles").items():
        _check_model_spec(f"models.roles.{role}", spec)
    for role, variants in _get(cfg, "models.overrides").items():
        for name, spec in variants.items():
            _check_model_spec(f"models.overrides.{role}.{name}", spec)
    for name, words in _get(cfg, "docs.budgets_words").items():
        _check(f"docs.budgets_words.{name}", words, _int(1))
    aliases = _get(cfg, "models.aliases")
    for name in MODELS:
        _check(f"models.aliases.{name}", aliases.get(name) if isinstance(aliases, dict)
               else None, AGENT_MODELS)
    _check("project.ui", _get(cfg, "project.ui"), _bool)
    cmds = _get(cfg, "commands")
    if not isinstance(cmds, list) or not all(isinstance(c, str) and c.strip() for c in cmds):
        raise ConfigError("commands: expected a list of command strings")


def load(root: Path) -> dict:
    """Template defaults deep-merged with root/flow.config.yaml; adds _source."""
    cfg = load_file(TEMPLATES / "flow.config.yaml")
    project = Path(root) / "flow.config.yaml"
    source = "defaults"
    if project.exists():
        cfg = _merge(cfg, load_file(project))
        source = "project"
    validate(cfg)
    cfg["_source"] = source
    return cfg


def load_tier_rules(root: Path) -> dict:
    project = Path(root) / "tier-rules.yaml"
    return load_file(project if project.exists() else TEMPLATES / "tier-rules.yaml")
