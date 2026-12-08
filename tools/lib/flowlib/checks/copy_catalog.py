"""Copy catalog check for UI projects (plan §9): voice.md and the copy catalog exist, catalog
leaves are strings, and every key is used in UI code. Skipped when project.ui is false.
The judgment part (tone, terminology) is the copy-review agent's job."""
import yaml

from flowlib.checks.files import project_files, read_text
from flowlib.checks.registry import register
from flowlib.checks.style import UI_SUFFIXES
from flowlib.findings import Finding

VOICE = "docs/voice.md"


def leaves(data, prefix=""):
    """(dotted key, value) for each leaf of a nested mapping."""
    for k, v in data.items():
        key = f"{prefix}{k}"
        if isinstance(v, dict):
            yield from leaves(v, key + ".")
        else:
            yield key, v


@register("copy")
def check(p) -> list[Finding]:
    if not p.cfg["project"]["ui"]:
        return []
    catalog = p.cfg["ui"]["copy_catalog"]
    out = []
    if not (p.root / VOICE).is_file():
        out.append(Finding("ERROR", "copy", VOICE, "missing (tone, glossary, error pattern)"))
    path = p.root / catalog
    if not path.is_file():
        return out + [Finding("ERROR", "copy", catalog, "missing (all user-facing strings)")]
    try:
        data = yaml.safe_load(path.read_text()) or {}
    except yaml.YAMLError as e:
        return out + [Finding("ERROR", "copy", catalog, f"invalid YAML ({e.__class__.__name__})")]
    if not isinstance(data, dict):
        return out + [Finding("ERROR", "copy", catalog, "top level must be a mapping")]
    code = "\n".join(read_text(p.root, r) or "" for r in
                     project_files(p.root, suffixes=UI_SUFFIXES, under=p.cfg["ui"]["paths"]))
    for key, value in leaves(data):
        if not isinstance(value, str):
            out.append(Finding("ERROR", "copy", key, "catalog value must be a string"))
        elif key not in code:
            out.append(Finding("WARN", "copy", key, "not used in UI code"))
    return out
