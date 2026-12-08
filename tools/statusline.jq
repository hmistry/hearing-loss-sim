# Claude Code statusline JSON -> .flow/usage.json snapshot. Absent fields become null.
{
  five_hour_pct: .rate_limits.five_hour.used_percentage,
  seven_day_pct: .rate_limits.seven_day.used_percentage,
  five_hour_resets_at: .rate_limits.five_hour.resets_at,
  seven_day_resets_at: .rate_limits.seven_day.resets_at,
  ts: $now
}
