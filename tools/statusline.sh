#!/bin/bash
# Claude Code statusline: writes $CLAUDE_PROJECT_DIR/.flow/usage.json, prints "Model | 5h N% | 7d N%".
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="${CLAUDE_PROJECT_DIR:-$PWD}"
input="$(cat)"
if ! usage="$(jq -c --argjson now "$(date +%s)" -f "$here/statusline.jq" <<<"$input" 2>/dev/null)" \
   || [ -z "$usage" ]; then
  echo "statusline: no data"
  exit 0
fi
mkdir -p "$root/.flow"
tmp="$root/.flow/usage.json.$$"
printf '%s\n' "$usage" > "$tmp" && mv -f "$tmp" "$root/.flow/usage.json"
jq -r '[.model.display_name // "?"]
  + (if .rate_limits then
       ["5h \(.rate_limits.five_hour.used_percentage // "?")%",
        "7d \(.rate_limits.seven_day.used_percentage // "?")%"]
     else [] end)
  | join(" | ")' <<<"$input"
exit 0
