import { buildSearchIndex, normalizeText, parseQuery, searchIndex } from './movie-search';

const movies = [
  { id: 1, title: 'Interestelar' },
  { id: 2, title: 'El Conjuro' },
  { id: 3, title: 'Intensa-Mente 2' },
  { id: 4, title: 'La La Land' },
  { id: 5, title: 'Gladiator II' },
  { id: 6, title: 'Avengers: Doomsday' },
  { id: 7, title: 'Amélie' }
];
const index = buildSearchIndex(movies, m => m.title);
const ids = (q: string) => searchIndex(index, q).map(m => m.id);

describe('normalizeText', () => {
  it('lowercases, strips accents and collapses whitespace', () => {
    expect(normalizeText('  Amélie   DE  Montmartre ')).toBe('amelie de montmartre');
    expect(normalizeText('Ñandú')).toBe('nandu');
  });

  it('returns an empty string for blanks', () => {
    expect(normalizeText('   ')).toBe('');
  });
});

describe('parseQuery', () => {
  it('splits into normalized tokens and drops empties', () => {
    expect(parseQuery('  El   CONJURO ')).toEqual(['el', 'conjuro']);
    expect(parseQuery('')).toEqual([]);
    expect(parseQuery('   ')).toEqual([]);
  });
});

describe('searchIndex', () => {
  it('returns every item, in the original order, for an empty or blank query', () => {
    expect(ids('')).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(ids('   ')).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('matches parts of the title anywhere, ignoring case and accents', () => {
    expect(ids('conj')).toEqual([2]);
    expect(ids('CONJURO')).toEqual([2]);
    expect(ids('melie')).toEqual([7]);
    expect(ids('amelie')).toEqual([7]);
    expect(ids('tor')).toEqual([5]);
  });

  it('requires every word of the query to match (AND), in any order', () => {
    expect(ids('la land')).toEqual([4]);
    expect(ids('land la')).toEqual([4]);
    expect(ids('el land')).toEqual([]);
  });

  it('ignores punctuation differences only through normalization, not by guessing typos', () => {
    expect(ids('interestelar')).toEqual([1]);
    expect(ids('intersetelar')).toEqual([]); // typo tolerance is a business rule, not implemented
  });

  it('ranks title-start matches first, then word-start matches, then the rest, keeping the original order within a rank', () => {
    // "in": starts Interestelar(1) and Intensa-Mente(3); word-start elsewhere: none; inside words: none else
    expect(ids('in')).toEqual([1, 3]);
    // "la": starts "La La Land"(4) (rank 0); inside "interestelar"(1) and "gladiator"(5) (rank 2)
    expect(ids('la')).toEqual([4, 1, 5]);
    // "e": starts "El Conjuro"(2); word-start none; inside Interestelar, Intensa-Mente, Gladiator? (no e), Avengers, Amélie
    expect(ids('e')).toEqual([2, 1, 3, 6, 7]);
  });

  it('prefers a word-start match over a mid-word match', () => {
    const idx = buildSearchIndex([{ id: 1, title: 'Gladiator II' }, { id: 2, title: 'El Tor' }], m => m.title);
    // "tor": word-start in "El Tor" (rank 1) beats mid-word in "Gladiator" (rank 2) even though it comes later
    expect(searchIndex(idx, 'tor').map(m => m.id)).toEqual([2, 1]);
  });

  it('returns a new empty array when nothing matches and never mutates the input', () => {
    const before = JSON.stringify(movies);
    expect(ids('zzzz')).toEqual([]);
    expect(JSON.stringify(movies)).toBe(before);
  });

  it('handles titles that are empty or missing', () => {
    const idx = buildSearchIndex([{ id: 1, title: '' }, { id: 2, title: 'Dune' }], m => m.title);
    expect(searchIndex(idx, 'dune').map(m => m.id)).toEqual([2]);
    expect(searchIndex(idx, '').map(m => m.id)).toEqual([1, 2]);
  });
});
