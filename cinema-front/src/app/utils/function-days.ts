const LOCALE = 'es-AR';

const dateFormat = new Intl.DateTimeFormat(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
const timeFormat = new Intl.DateTimeFormat(LOCALE, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export interface FunctionDayGroup<T> {
  /** Local calendar day, "2026-12-21". */
  key: string;
  /** Heading: "Hoy", "Mañana" or "Sábado 21 de diciembre". */
  label: string;
  /** Phrase that follows "Función " for screen readers: "de hoy", "de mañana", "del sábado 21 de diciembre". */
  spokenLabel: string;
  functions: T[];
}

/** "21:00" (24 h, es-AR, no seconds). */
export function formatFunctionTime(startTime: string): string {
  return timeFormat.format(new Date(startTime));
}

function dayKey(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function fullDate(d: Date): string {
  return dateFormat.format(d).replace(',', '').trim();
}

/** Groups functions by local calendar day, preserving input order (sort beforehand). */
export function groupFunctionsByDay<T extends { startTime: string }>(functions: T[], now: Date): FunctionDayGroup<T>[] {
  const todayKey = dayKey(now);
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const tomorrowKey = dayKey(tomorrow);
  const groups: FunctionDayGroup<T>[] = [];
  for (const f of functions) {
    const date = new Date(f.startTime);
    const key = dayKey(date);
    let group = groups.find(g => g.key === key);
    if (!group) {
      const spoken = fullDate(date);
      const label = key === todayKey ? 'Hoy'
        : key === tomorrowKey ? 'Mañana'
        : spoken.charAt(0).toUpperCase() + spoken.slice(1);
      const spokenLabel = key === todayKey ? 'de hoy' : key === tomorrowKey ? 'de mañana' : `del ${spoken}`;
      group = { key, label, spokenLabel, functions: [] };
      groups.push(group);
    }
    group.functions.push(f);
  }
  return groups;
}
