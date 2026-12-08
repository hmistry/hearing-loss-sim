"""Doc word budgets (plan §11): words outside frontmatter and fenced code. Warn only."""
from flowlib.checks.registry import register
from flowlib.findings import Finding

DOCS = {"prd": "docs/prod_spec.md", "tech_spec": "docs/tech_spec.md",
        "test_plan": "docs/test_plan.md"}


def count_words(text: str) -> int:
    if text.startswith("---\n"):
        end = text.find("\n---\n", 4)
        if end >= 0:
            text = text[end + 5:]
    words, fenced = 0, False
    for line in text.splitlines():
        if line.lstrip().startswith("```"):
            fenced = not fenced
        elif not fenced:
            words += len(line.split())
    return words


@register("budgets")
def check(p) -> list[Finding]:
    budgets = p.cfg["docs"]["budgets_words"]
    targets = [(name, rel) for name, rel in DOCS.items() if (p.root / rel).is_file()]
    targets += [("ticket", t.path.relative_to(p.root).as_posix())
                for _, t in sorted(p.tickets.items())]
    out = []
    for name, rel in targets:
        if name not in budgets:
            continue
        n = count_words((p.root / rel).read_text(errors="replace"))
        if n > budgets[name]:
            out.append(Finding("WARN", "budgets", rel, f"{n} words, budget {budgets[name]} ({name})"))
    return out
