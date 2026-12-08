import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from flowlib import config, usage
from flowlib.cli_common import make_parser


def main(argv=None) -> int:
    parser = make_parser("usage_check", "Check plan usage against soft/hard stops (sw-flow). "
                         "Exit 0 ok, 10 soft, 20 hard, 2 config error.")
    args = parser.parse_args(argv)
    try:
        cfg = config.load(args.root)
    except config.ConfigError as e:
        print(f"usage_check: {e}", file=sys.stderr)
        return 2
    result = usage.evaluate(cfg, usage.read_snapshot(args.root), usage.read_metrics(args.root),
                            time.time())
    print(json.dumps(result))
    return usage.EXIT_CODES[result["level"]]


if __name__ == "__main__":
    sys.exit(main())
