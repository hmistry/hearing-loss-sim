"""Dependency cycles and unknown dependencies (iterative 3-color DFS, O(V+E))."""
from flowlib.checks.registry import register
from flowlib.findings import Finding

GRAY, BLACK = 1, 2


def find(deps: dict[str, list]) -> list[Finding]:
    out: list[Finding] = []
    color: dict[str, int] = {}
    for start in sorted(deps):
        if start in color:
            continue
        color[start] = GRAY
        path = [start]
        stack = [(start, iter(sorted(deps[start])))]
        while stack:
            node, children = stack[-1]
            child = next(children, None)
            if child is None:
                color[node] = BLACK
                stack.pop()
                path.pop()
            elif child not in deps:
                out.append(Finding("ERROR", "cycles", node, f"unknown dependency {child}"))
            elif child not in color:
                color[child] = GRAY
                path.append(child)
                stack.append((child, iter(sorted(deps[child]))))
            elif color[child] == GRAY:
                loop = path[path.index(child):] + [child]
                out.append(Finding("ERROR", "cycles", child, "cycle " + " -> ".join(loop)))
    return out


@register("cycles")
def check(project) -> list[Finding]:
    return find({tid: [str(d) for d in t.depends_on] if isinstance(t.depends_on, list) else []
                 for tid, t in project.tickets.items()})
