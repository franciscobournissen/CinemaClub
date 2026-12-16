import { isUpcoming } from './function-time';

describe('isUpcoming', () => {
  const now = new Date('2030-01-01T10:00:00');

  it('is true for a future start', () => {
    expect(isUpcoming('2030-01-01T10:00:01', now)).toBe(true);
  });

  it('is false for exactly now', () => {
    expect(isUpcoming('2030-01-01T10:00:00', now)).toBe(false);
  });

  it('is false for a past start', () => {
    expect(isUpcoming('2029-12-31T23:59:59', now)).toBe(false);
  });
});
