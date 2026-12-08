"""tools/flow: deterministic helpers for the sw-run orchestrator (no LLM work).

  model ROLE [--tier T] [--size S] [--attempt N]  model alias, effort, reviewers (JSON)
  gate NAME                                        gate mode from flow.config.yaml
  config KEY                                       any config value (dot path)
  state [--phase P] [--approve GATE] [--next T]    update state.md
  decide --step S --tier T --decision D --why W    append a decisions.jsonl line
  version [--changed]                              installed bundle version; edited files
Exit 0 ok, 1 validation error, 2 usage error or unknown name.
"""
import hashlib
import json
import re
import sys
import time
from datetime import UTC, datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from flowlib import config, jsonl, models
from flowlib.cli_common import make_parser
from flowlib.config import TEMPLATES, TIER_RANK
from flowlib.fsutil import write_atomic

RECORD = Path(".claude") / "sw-flow-manifest.json"
SOURCE_VERSION = Path(__file__).resolve().parents[3] / "bundle" / "VERSION"
NOT_INSTALLED = {"install.sh", "README.md", "VERSION"}  # bundle-only files
PHASES = ("interview", "proposal", "prd", "spec_tests", "tickets", "build", "done")
GATES = ("prd", "spec_tests", "tickets", "feature", "copy_review")
MSG_MAX = 120


def build_parser():
    p = make_parser("flow", __doc__.splitlines()[0])
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("model", help="resolve a role to model alias, effort, reviewers")
    s.add_argument("role")
    s.add_argument("--tier", choices=sorted(TIER_RANK))
    s.add_argument("--size", choices=("S", "M", "L"))
    s.add_argument("--attempt", type=int, default=1)
    sub.add_parser("gate", help="print a gate mode").add_argument("name")
    sub.add_parser("config", help="print a config value").add_argument("key")
    s = sub.add_parser("state", help="update state.md")
    s.add_argument("--phase", choices=PHASES)
    s.add_argument("--approve", metavar="GATE")
    s.add_argument("--next", dest="next_action")
    s = sub.add_parser("decide", help="append one decisions.jsonl line")
    s.add_argument("--step", required=True)
    s.add_argument("--tier", required=True, choices=sorted(TIER_RANK))
    s.add_argument("--decision", required=True)
    s.add_argument("--why", required=True)
    s.add_argument("--feature", default="N/A")
    s.add_argument("--tags", default="", help="comma-separated")
    s = sub.add_parser("version", help="installed sw-flow version")
    s.add_argument("--changed", action="store_true", help="list files edited since install")
    return p


def gate(cfg: dict, name: str) -> str:
    if name == "copy_review":
        return cfg["copy_review"] if cfg["project"]["ui"] else "off"
    return cfg["gates"][name]


def _sub(text: str, key: str, value: str) -> str:
    line = f"{key}: {value}"
    new, n = re.subn(rf"^{key}:.*$", lambda _: line, text, count=1, flags=re.MULTILINE)
    return new if n else text.replace("---\n", f"---\n{line}\n", 1)


def update_state(root: Path, phase=None, approve=None, next_action=None, now=None) -> None:
    path = root / "state.md"
    text = path.read_text() if path.exists() else (TEMPLATES / "state.md").read_text()
    if phase:
        text = _sub(text, "phase", phase)
    if approve:
        m = re.search(r"^gates_approved:\s*\[(.*)\]\s*$", text, re.MULTILINE)
        gates = [g.strip() for g in (m.group(1) if m else "").split(",") if g.strip()]
        if approve not in gates:
            gates.append(approve)
        text = _sub(text, "gates_approved", "[" + ", ".join(gates) + "]")
    if next_action:
        line = f"Next: {next_action}"
        text, n = re.subn(r"^Next:.*$", lambda _: line, text, count=1, flags=re.MULTILINE)
        text = text if n else text.rstrip("\n") + f"\n{line}\n"
    day = datetime.fromtimestamp(now or time.time(), UTC).date().isoformat()
    write_atomic(path, _sub(text, "updated", day))


def next_decision_id(path: Path) -> str:
    nums = [int(m.group(1)) for m in re.finditer(r'"id":\s*"D-(\d+)"',
                                                   path.read_text() if path.exists() else "")]
    return f"D-{max(nums, default=0) + 1:03d}"


def decide(root: Path, args) -> str:
    for name in ("decision", "why"):
        if len(getattr(args, name)) > MSG_MAX:
            raise ValueError(f"--{name}: max {MSG_MAX} chars (plan §11)")
    path = root / "decisions.jsonl"
    rid = next_decision_id(path)
    jsonl.append(path, {
        "id": rid, "ts": datetime.now(UTC).strftime("%Y-%m-%dT%H:%M"), "feature": args.feature,
        "step": args.step, "tier": args.tier,
        "tags": [t.strip() for t in args.tags.split(",") if t.strip()],
        "decision": args.decision, "why": args.why})
    return rid


def version(root: Path, changed: bool) -> list[str]:
    record = root / RECORD
    if not record.is_file():
        v = SOURCE_VERSION.read_text().strip() if SOURCE_VERSION.is_file() else "unknown"
        return [f"sw-flow {v} (source tree, no install record)"]
    data = json.loads(record.read_text())
    out = [f"sw-flow {data.get('version', 'unknown')}"]
    if changed:
        for rel, digest in sorted(data.get("files", {}).items()):
            if rel in NOT_INSTALLED:
                continue
            path = root / rel
            if not path.is_file():
                out.append(f"missing {rel}")
            elif hashlib.sha256(path.read_bytes()).hexdigest() != digest:
                out.append(f"modified {rel}")
    return out


def run(args) -> int:
    root = Path(args.root)
    if args.cmd == "version":
        print("\n".join(version(root, args.changed)))
        return 0
    if args.cmd == "state":
        update_state(root, args.phase, args.approve, args.next_action)
        return 0
    if args.cmd == "decide":
        print(decide(root, args))
        return 0
    cfg = config.load(root)
    if args.cmd == "model":
        print(json.dumps(models.resolve(cfg, args.role, args.tier, args.size, args.attempt)))
    elif args.cmd == "gate":
        if args.name not in GATES:
            print(f"flow: unknown gate {args.name} ({'|'.join(GATES)})", file=sys.stderr)
            return 2
        print(gate(cfg, args.name))
    elif args.cmd == "config":
        value = cfg
        for part in args.key.split("."):
            if not isinstance(value, dict) or part not in value:
                print(f"flow: unknown config key {args.key}", file=sys.stderr)
                return 2
            value = value[part]
        print(json.dumps(value) if isinstance(value, (dict, list, bool)) else value)
    return 0


def main(argv=None) -> int:
    args = build_parser().parse_args(argv)
    try:
        return run(args)
    except (config.ConfigError, ValueError) as e:
        print(f"flow: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
