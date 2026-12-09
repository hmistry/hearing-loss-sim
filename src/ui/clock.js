// Clock text for the recorder: 65 -> "1:05"; elapsedOf(75, 180) -> "1:15 / 3:00".
export const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
export const elapsedOf = (seconds, limit) => `${clock(Math.min(seconds, limit))} / ${clock(limit)}`;
