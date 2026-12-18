import { MAX_GENRES, MAX_GENRE_LENGTH, SUGGESTED_GENRES, formatGenres } from './genres';

describe('genres utils', () => {
  it('joins genres with " · "', () => {
    expect(formatGenres({ genres: ['Acción', 'Ciencia ficción'] })).toBe('Acción · Ciencia ficción');
    expect(formatGenres({ genres: ['Drama'] })).toBe('Drama');
  });
  it('returns "" when there are none', () => {
    expect(formatGenres({ genres: [] })).toBe('');
    expect(formatGenres({})).toBe('');
    expect(formatGenres(null)).toBe('');
  });
  it('exposes the limits and suggestions', () => {
    expect(MAX_GENRES).toBe(5);
    expect(MAX_GENRE_LENGTH).toBe(50);
    expect(SUGGESTED_GENRES).toHaveLength(12);
    expect(SUGGESTED_GENRES).toContain('Terror');
  });
});
