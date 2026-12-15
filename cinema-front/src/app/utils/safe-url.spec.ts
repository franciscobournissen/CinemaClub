import { safeReturnUrl } from './safe-url';

describe('safeReturnUrl', () => {
  it('accepts internal paths', () => {
    expect(safeReturnUrl('/tickets?functionId=3')).toBe('/tickets?functionId=3');
  });

  it('rejects empty, external and protocol-relative urls', () => {
    expect(safeReturnUrl(null)).toBeNull();
    expect(safeReturnUrl('')).toBeNull();
    expect(safeReturnUrl('https://evil.com')).toBeNull();
    expect(safeReturnUrl('//evil.com')).toBeNull();
    expect(safeReturnUrl('/\\evil.com')).toBeNull();
    expect(safeReturnUrl('tickets')).toBeNull();
  });
});
