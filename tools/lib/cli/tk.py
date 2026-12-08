import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from flowlib import config, dashboard, index, tickets, workflow
from flowlib.cli_common import make_parser


def build_parser():
    p = make_parser("tk", "Ticket status, index and locks (sw-flow). "
                    "Exit 0 ok, 1 validation error, 2 unknown id or usage error.")
    sub = p.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("status", help="set ticket status")
    s.add_argument("id")
    s.add_argument("status", help="|".join(tickets.STATUSES))
    s = sub.add_parser("note", help="replace ticket note")
    s.add_argument("id")
    s.add_argument("text")
    s = sub.add_parser("done", help="mark done, update index, state.md, metrics.jsonl")
    s.add_argument("id")
    s.add_argument("--retries", type=int)
    s.add_argument("--cycles", type=int)
    s.add_argument("--model")
    s.add_argument("--effort")
    for name in ("block", "stale"):
        sub.add_parser(name, help=f"mark ticket and all dependents {name}").add_argument("id")
    sub.add_parser("next", help="print next ready ticket id").add_argument(
        "--feature", help="only tickets of this feature")
    sub.add_parser("index", help="write tickets/index.json and index.md")
    sub.add_parser("render", help="write the index and dashboard.html")
    for name in ("lock", "unlock"):
        sub.add_parser(name, help=f"{name} acceptance tests of a feature").add_argument("feature")
    return p


def run(args) -> int:
    root, cmd = args.root, args.cmd
    if cmd == "status":
        workflow.set_status(root, args.id, args.status)
    elif cmd == "note":
        workflow.set_note(root, args.id, args.text, config.load(root))
    elif cmd == "done":
        workflow.complete(root, args.id, config.load(root), time.time(), retries=args.retries,
                          cycles=args.cycles, model=args.model, effort=args.effort)
    elif cmd in ("block", "stale"):
        status = "blocked" if cmd == "block" else "stale"
        print(" ".join(workflow.mark_with_dependents(root, args.id, status)))
    elif cmd == "next":
        t = workflow.next_ticket(tickets.load_all(root), args.feature)
        if t:
            print(t.id)
    elif cmd == "index":
        index.write(root)
    elif cmd == "render":
        index.write(root)
        print(dashboard.write(root))
    elif cmd == "lock":
        workflow.lock(root, args.feature)
    elif cmd == "unlock":
        print(workflow.unlock(root, args.feature, time.time()))
    return 0


def main(argv=None) -> int:
    args = build_parser().parse_args(argv)
    try:
        return run(args)
    except tickets.TicketNotFound as e:
        print(f"tk: unknown ticket {e.args[0]}", file=sys.stderr)
        return 2
    except (tickets.TicketError, config.ConfigError) as e:
        print(f"tk: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
