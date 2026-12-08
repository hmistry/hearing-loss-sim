"""Generate dashboard.html (plan §10): one static, offline, read-only page.

Tickets, test cases and decisions are sortable and filterable by tier, feature, status and
text; docs are shown as rendered Markdown. Data is embedded as JSON and put on the page with
textContent only, so file contents can never inject markup or script. Default order is by
tier (critical first), which doubles as the gate digest view.
"""
import json
import re
from datetime import UTC, datetime
from pathlib import Path
from urllib.parse import quote

import yaml

from flowlib.config import TIER_RANK
from flowlib.fsutil import write_atomic
from flowlib.tickets import TicketError, load_all

MAX_DOC_CHARS = 200_000


def by_tier(rows: list[dict]) -> list[dict]:
    return sorted(rows, key=lambda r: TIER_RANK.get(str(r.get("tier")), len(TIER_RANK)))


def _link(path: Path) -> str:
    return "vscode://file" + quote(str(Path(path).resolve()))


def _state(root: Path) -> dict:
    path = root / "state.md"
    text = path.read_text(errors="replace") if path.is_file() else ""

    def field(key):
        m = re.search(rf"^{key}:\s*(.*)$", text, re.MULTILINE)
        return m.group(1).strip() if m else ""
    return {"phase": field("phase"), "gates": field("gates_approved"),
            "updated": field("updated"), "next": field("Next")}


def _tickets(root: Path) -> list[dict]:
    try:
        tickets = load_all(root)
    except TicketError:
        return []
    return [{"id": t.id, "title": t.title, "feature": t.feature, "tier": t.tier,
             "size": t.size, "status": str(t.status), "depends_on": ", ".join(t.depends_on),
             "note": str(t.note or ""), "link": _link(t.path)} for t in tickets.values()]


def _jsonl(path: Path) -> list[dict]:
    rows = []
    for line in path.read_text(errors="replace").splitlines() if path.is_file() else []:
        try:
            row = json.loads(line)
        except json.JSONDecodeError:
            continue
        if isinstance(row, dict):
            rows.append({k: (", ".join(map(str, v)) if isinstance(v, list) else v)
                         for k, v in row.items()})
    return rows


def _cases(root: Path) -> list[dict]:
    out = []
    for path in sorted((root / "testcases").glob("*.yaml")):
        try:
            data = yaml.safe_load(path.read_text()) or {}
        except (OSError, yaml.YAMLError):
            continue
        cases = data.get("cases") if isinstance(data, dict) else None
        for c in cases if isinstance(cases, list) else []:
            if isinstance(c, dict) and "id" in c:
                out.append({"id": str(c["id"]), "feature": path.stem,
                            "tier": str(c.get("tier", "")), "type": str(c.get("type", "")),
                            "status": str(c.get("status", "")),
                            "traces_to": ", ".join(map(str, c.get("traces_to") or [])),
                            "link": _link(path)})
    return out


def _docs(root: Path) -> list[dict]:
    out = []
    for path in sorted((root / "docs").glob("*.md")):
        text = path.read_text(errors="replace")[:MAX_DOC_CHARS]
        meta = {}
        if text.startswith("---\n") and (end := text.find("\n---\n", 4)) > 0:
            try:
                meta = yaml.safe_load(text[4:end]) or {}
            except yaml.YAMLError:
                meta = {}
            text = text[end + 5:]
        meta = meta if isinstance(meta, dict) else {}
        out.append({"path": path.relative_to(root).as_posix(), "tier": str(meta.get("tier", "")),
                    "status": str(meta.get("status", "")), "text": text, "link": _link(path)})
    return out


def build(root: Path, now: float) -> dict:
    root = Path(root)
    usage = root / ".flow" / "usage.json"
    try:
        usage_data = json.loads(usage.read_text()) if usage.is_file() else {}
    except (OSError, json.JSONDecodeError):
        usage_data = {}
    return {
        "project": root.resolve().name,
        "generated": datetime.fromtimestamp(now, UTC).strftime("%Y-%m-%d %H:%M UTC"),
        "state": _state(root), "usage": usage_data,
        "tickets": by_tier(_tickets(root)), "cases": by_tier(_cases(root)),
        "decisions": by_tier(_jsonl(root / "decisions.jsonl")), "docs": _docs(root),
    }


def _embed(data: dict) -> str:
    """JSON safe inside <script>: no '<', '>' or '&' survive as raw characters."""
    text = json.dumps(data, ensure_ascii=False)
    return text.replace("<", "\\u003c").replace(">", "\\u003e").replace("&", "\\u0026")


def render(data: dict) -> str:
    return PAGE.replace("@@DATA@@", _embed(data))


def write(root: Path, now: float | None = None) -> Path:
    root = Path(root)
    now = datetime.now(UTC).timestamp() if now is None else now
    path = root / "dashboard.html"
    write_atomic(path, render(build(root, now)))
    return path


PAGE = """<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'">
<title>sw-flow dashboard</title>
<style>
:root { --fg:#1d1d1f; --muted:#6e6e73; --line:#d2d2d7; --bg:#fff; --head:#f5f5f7;
  --critical:#b3261e; --high:#b35c00; --med:#3a5ba0; --low:#5f6b5f; }
@media (prefers-color-scheme: dark) { :root { --fg:#f5f5f7; --muted:#a1a1a6; --line:#3a3a3c;
  --bg:#1c1c1e; --head:#2c2c2e; --critical:#ff6b60; --high:#ffa940; --med:#8fb3ff; --low:#a8b5a8; } }
body { font: 14px/1.45 -apple-system, system-ui, sans-serif; color:var(--fg); background:var(--bg);
  margin:0 auto; max-width:1200px; padding:16px 24px; }
h1 { font-size:20px; margin:0 0 4px; } h2 { font-size:16px; margin:24px 0 8px; }
.muted { color:var(--muted); } nav button { margin-right:6px; }
button, select, input { font:inherit; color:inherit; background:var(--head); border:1px solid var(--line);
  border-radius:6px; padding:3px 8px; }
button[aria-pressed=true] { border-color:var(--fg); }
table { border-collapse:collapse; width:100%; } th, td { text-align:left; padding:5px 8px;
  border-bottom:1px solid var(--line); vertical-align:top; }
th { background:var(--head); cursor:pointer; user-select:none; position:sticky; top:0; }
.tier { font-weight:600; } .tier-critical { color:var(--critical); } .tier-high { color:var(--high); }
.tier-med { color:var(--med); } .tier-low { color:var(--low); }
.filters { display:flex; gap:8px; flex-wrap:wrap; margin:8px 0; }
.doc { border:1px solid var(--line); border-radius:8px; padding:8px 16px; margin:8px 0; }
.doc pre { background:var(--head); padding:8px; overflow:auto; }
a { color:inherit; }
</style></head><body>
<h1 id="title"></h1>
<div class="muted" id="meta"></div>
<nav style="margin:12px 0">
  <button data-view="tickets" aria-pressed="true">Tickets</button>
  <button data-view="cases" aria-pressed="false">Test cases</button>
  <button data-view="decisions" aria-pressed="false">Decisions</button>
  <button data-view="docs" aria-pressed="false">Docs</button>
</nav>
<div class="filters">
  <select data-filter="tier" aria-label="Tier"></select>
  <select data-filter="feature" aria-label="Feature"></select>
  <select data-filter="status" aria-label="Status"></select>
  <input type="search" id="q" placeholder="Filter text" aria-label="Filter text">
</div>
<div id="view"></div>
<script type="application/json" id="data">@@DATA@@</script>
<script>
"use strict";
const DATA = JSON.parse(document.getElementById("data").textContent);
const COLS = {
  tickets: ["id","title","feature","tier","size","status","depends_on","note"],
  cases: ["id","feature","tier","type","status","traces_to"],
  decisions: ["id","ts","feature","step","tier","tags","decision","why"],
};
const TIERS = {critical:0, high:1, med:2, low:3};
let view = "tickets", sortKey = null, sortDir = 1;
function el(tag, text, cls) { const e = document.createElement(tag);
  if (text !== undefined && text !== null) e.textContent = String(text); if (cls) e.className = cls; return e; }
function rows() { return view === "docs" ? DATA.docs : DATA[view]; }
function fillFilters() {
  document.querySelectorAll("[data-filter]").forEach(sel => {
    const key = sel.dataset.filter, cur = sel.value;
    const vals = [...new Set(rows().map(r => r[key]).filter(v => v))].sort();
    sel.replaceChildren(el("option", key + ": all"));
    sel.firstChild.value = "";
    vals.forEach(v => { const o = el("option", v); o.value = v; sel.appendChild(o); });
    sel.value = vals.includes(cur) ? cur : "";
  });
}
function visible() {
  const q = document.getElementById("q").value.toLowerCase();
  const f = {}; document.querySelectorAll("[data-filter]").forEach(s => { if (s.value) f[s.dataset.filter] = s.value; });
  let out = rows().filter(r => Object.entries(f).every(([k, v]) => r[k] === v)
    && (!q || JSON.stringify(r).toLowerCase().includes(q)));
  if (sortKey) out = [...out].sort((a, b) => sortBy(a, b, sortKey) * sortDir);
  return out;
}
function sortBy(a, b, key) {
  if (key === "tier") return (TIERS[a.tier] ?? 9) - (TIERS[b.tier] ?? 9);
  return String(a[key] ?? "").localeCompare(String(b[key] ?? ""), undefined, {numeric: true});
}
function table() {
  const t = el("table"), head = el("tr");
  COLS[view].forEach(c => { const th = el("th", c + (sortKey === c ? (sortDir > 0 ? " \\u25B2" : " \\u25BC") : ""));
    th.addEventListener("click", () => { sortDir = sortKey === c ? -sortDir : 1; sortKey = c; draw(); });
    head.appendChild(th); });
  t.appendChild(el("thead")).appendChild(head);
  const body = t.appendChild(el("tbody"));
  visible().forEach(r => { const tr = el("tr");
    COLS[view].forEach(c => { const td = el("td", c === "id" && r.link ? undefined : r[c],
        c === "tier" ? "tier tier-" + r[c] : "");
      if (c === "id" && r.link) { const a = el("a", r.id); a.href = r.link; a.title = "Open in VS Code"; td.appendChild(a); }
      tr.appendChild(td); });
    body.appendChild(tr); });
  return t;
}
function markdown(text, into) {
  let list = null, pre = null;
  text.split("\\n").forEach(line => {
    if (line.trim().startsWith("```")) { if (pre) { pre = null; } else { pre = into.appendChild(el("pre")); } return; }
    if (pre) { pre.textContent += line + "\\n"; return; }
    const h = line.match(/^(#{1,4})\\s+(.*)$/), li = line.match(/^\\s*(?:[-*]|\\d+\\.)\\s+(.*)$/);
    if (li) { if (!list) list = into.appendChild(el("ul")); list.appendChild(el("li", li[1])); return; }
    list = null;
    if (h) into.appendChild(el("h" + Math.min(h[1].length + 1, 5), h[2]));
    else if (line.trim()) into.appendChild(el("p", line));
  });
}
function docs() {
  const box = el("div");
  visible().forEach(d => { const card = box.appendChild(el("div", undefined, "doc"));
    const top = card.appendChild(el("div")); const a = el("a", d.path); a.href = d.link; top.appendChild(a);
    if (d.tier) top.appendChild(el("span", "  " + d.tier, "tier tier-" + d.tier));
    if (d.status) top.appendChild(el("span", "  " + d.status, "muted"));
    markdown(d.text, card); });
  return box;
}
function draw() { document.getElementById("view").replaceChildren(view === "docs" ? docs() : table()); }
document.getElementById("title").textContent = DATA.project + " \\u2014 sw-flow";
const s = DATA.state, u = DATA.usage || {};
document.getElementById("meta").textContent = "Phase " + (s.phase || "?") + " \\u00B7 gates " + (s.gates || "[]")
  + " \\u00B7 next: " + (s.next || "N/A") + (u.five_hour_pct !== undefined ? " \\u00B7 usage " + u.five_hour_pct + "%" : "")
  + " \\u00B7 generated " + DATA.generated;
document.querySelectorAll("nav button").forEach(b => b.addEventListener("click", () => {
  view = b.dataset.view; sortKey = null;
  document.querySelectorAll("nav button").forEach(x => x.setAttribute("aria-pressed", String(x === b)));
  fillFilters(); draw(); }));
document.querySelectorAll("[data-filter]").forEach(s => s.addEventListener("change", draw));
document.getElementById("q").addEventListener("input", draw);
fillFilters(); draw();
</script></body></html>
"""
