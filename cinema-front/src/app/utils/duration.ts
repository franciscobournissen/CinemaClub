/** Formats minutes as "2 h 28 min", "1 h 30 min", "2 h" or "45 min" (empty when not a positive number). */
export function formatDuration(min: number | null | undefined): string {
  if (typeof min !== 'number' || !Number.isFinite(min) || min <= 0) return '';
  const total = Math.round(min);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
