"""Style budget for UI projects (plan §9): distinct font sizes, colors and input styles in UI
code, against ui.style_budget. Warn only; skipped when project.ui is false."""
import re

from flowlib.checks.files import project_files, read_text
from flowlib.checks.registry import register
from flowlib.findings import Finding

UI_SUFFIXES = {".css", ".scss", ".sass", ".less", ".html", ".htm", ".jsx", ".tsx", ".js",
               ".ts", ".vue", ".svelte"}
FONT_RE = re.compile(r"font-?size\s*:\s*([^;}\"'\n]+)", re.IGNORECASE)
TW_FONT_RE = re.compile(r"\btext-(xs|sm|base|lg|[2-9]?xl)\b")
COLOR_RE = re.compile(r"#[0-9a-fA-F]{3,8}\b|\b(?:rgb|rgba|hsl|hsla)\([^)]*\)")
INPUT_RE = re.compile(r"<(?:input|select|textarea)\b[^>]*?\bclass(?:Name)?\s*=\s*[\"'{]([^\"'}]*)",
                      re.IGNORECASE)


def collect(texts: list[str]) -> dict[str, set[str]]:
    seen = {"font_sizes": set(), "colors": set(), "input_styles": set()}
    for t in texts:
        seen["font_sizes"] |= {v.strip().lower() for v in FONT_RE.findall(t)}
        seen["font_sizes"] |= {f"text-{v}" for v in TW_FONT_RE.findall(t)}
        seen["colors"] |= {c.lower().replace(" ", "") for c in COLOR_RE.findall(t)}
        seen["input_styles"] |= {" ".join(sorted(c.split())) for c in INPUT_RE.findall(t)}
    return seen


@register("style")
def check(p) -> list[Finding]:
    if not p.cfg["project"]["ui"]:
        return []
    ui = p.cfg["ui"]
    rels = project_files(p.root, suffixes=UI_SUFFIXES, under=ui["paths"])
    seen = collect([read_text(p.root, r) or "" for r in rels])
    out = []
    for key, limit in ui["style_budget"].items():
        n = len(seen.get(key, ()))
        if n > limit:
            sample = ", ".join(sorted(seen[key])[:8])
            out.append(Finding("WARN", "style", key, f"{n} distinct, budget {limit}: {sample}"))
    return out
