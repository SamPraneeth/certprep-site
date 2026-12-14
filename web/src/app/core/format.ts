/** 23:05 or 1:59:59 */
export function clock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`;
}

/** "under a minute", "1 minute", "10 minutes" */
export function duration(totalSeconds: number): string {
  const m = Math.round(totalSeconds / 60);
  return m < 1 ? 'under a minute' : m === 1 ? '1 minute' : `${m} minutes`;
}
