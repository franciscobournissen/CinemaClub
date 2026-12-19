import { formatFunctionTime, groupFunctionsByDay } from './function-days';

// Local-time ISO strings (no zone) so the tests do not depend on the machine time zone.
const NOW = new Date('2026-12-19T23:30:00');
const fn = (id: number, startTime: string) => ({ id, startTime });

describe('formatFunctionTime', () => {
  it.each([
    ['2026-12-20T21:00:00', '21:00'],
    ['2026-12-20T09:05:00', '09:05'],
    ['2026-12-20T00:00:00', '00:00']
  ])('formats %s as %s', (iso, text) => {
    expect(formatFunctionTime(iso)).toBe(text);
  });
});

describe('groupFunctionsByDay', () => {
  it('returns no groups for no functions', () => {
    expect(groupFunctionsByDay([], NOW)).toEqual([]);
  });

  it('labels the days Hoy, Mañana and then weekday + date capitalized', () => {
    const groups = groupFunctionsByDay([
      fn(1, '2026-12-19T23:45:00'),
      fn(2, '2026-12-20T18:00:00'),
      fn(3, '2026-12-26T21:00:00')
    ], NOW);
    expect(groups.map(g => g.label)).toEqual(['Hoy', 'Mañana', 'Sábado 26 de diciembre']);
    expect(groups.map(g => g.spokenLabel)).toEqual([
      'de hoy', 'de mañana', 'del sábado 26 de diciembre'
    ]);
  });

  it('groups by local calendar day keeping the order of the input within a day', () => {
    const groups = groupFunctionsByDay([
      fn(1, '2026-12-21T15:00:00'),
      fn(2, '2026-12-21T21:30:00'),
      fn(3, '2026-12-22T10:00:00')
    ], NOW);
    expect(groups.map(g => g.functions.map(f => f.id))).toEqual([[1, 2], [3]]);
    expect(groups.map(g => g.key)).toEqual(['2026-12-21', '2026-12-22']);
  });

  it('makes the relative labels depend on now', () => {
    const groups = groupFunctionsByDay([fn(1, '2026-12-20T18:00:00')], new Date('2026-12-20T08:00:00'));
    expect(groups[0].label).toBe('Hoy');
    const later = groupFunctionsByDay([fn(1, '2026-12-20T18:00:00')], new Date('2026-12-18T08:00:00'));
    expect(later[0].label).toBe('Domingo 20 de diciembre');
  });

  it('treats the day after a month end as Mañana', () => {
    const groups = groupFunctionsByDay([fn(1, '2027-01-01T20:00:00')], new Date('2026-12-31T22:00:00'));
    expect(groups[0].label).toBe('Mañana');
  });
});
