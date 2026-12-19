import { formatDuration } from './duration';

describe('formatDuration', () => {
  it.each([
    [90, '1 h 30 min'],
    [148, '2 h 28 min'],
    [45, '45 min'],
    [120, '2 h'],
    [60, '1 h'],
    [1, '1 min']
  ])('formats %i minutes as %j', (min, text) => {
    expect(formatDuration(min)).toBe(text);
  });

  it.each([[0], [-5], [NaN], [null], [undefined]])('returns an empty string for %j', v => {
    expect(formatDuration(v as number)).toBe('');
  });
});
