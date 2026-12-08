import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from flowlib import checks, config
from flowlib.cli_common import make_parser


def main(argv=None) -> int:
    parser = make_parser("check", "Traceability and hygiene checks (sw-flow). "
                         "Exit 0 clean, 1 findings, 2 usage or config error.")
    parser.add_argument("names", nargs="*", metavar="NAME",
                        help="checks to run: " + ", ".join(checks.REGISTRY) + " (default all)")
    parser.add_argument("--json", action="store_true", help="print findings as a JSON list")
    parser.add_argument("--strict", action="store_true", help="treat WARN as failure")
    args = parser.parse_args(argv)
    unknown = [n for n in args.names if n not in checks.REGISTRY]
    if unknown:
        parser.error(f"unknown check(s): {', '.join(unknown)}")
    try:
        found = checks.run(args.root, args.names)
    except config.ConfigError as e:
        print(f"check: {e}", file=sys.stderr)
        return 2
    if args.json:
        print(json.dumps([f.to_dict() for f in found]))
    else:
        for f in found:
            print(f.line())
    failing = {"ERROR", "WARN"} if args.strict else {"ERROR"}
    return 1 if any(f.level in failing for f in found) else 0


if __name__ == "__main__":
    sys.exit(main())
