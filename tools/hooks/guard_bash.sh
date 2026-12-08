#!/bin/bash
# PreToolUse hook (Bash). Fail closed: only exit 0 allows;
# any other status (python missing, crash) becomes 2, the only code Claude Code blocks on.
python3 -I "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/guard_bash.py" "$@"
rc=$?
[ "$rc" -eq 0 ] && exit 0
[ "$rc" -ne 2 ] && echo "blocked by sw-flow hook: guard_bash failed (status $rc); failing closed. This is a project safety rule: do not work around it; ask the user." >&2
exit 2
