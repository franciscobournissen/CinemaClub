import { formatPrice } from './price';
import { PricePipe } from '../pipes/price.pipe';

describe('formatPrice', () => {
  it('uses the es-AR thousands separator', () => {
    expect(formatPrice(3500)).toBe('$3.500');
    expect(formatPrice(1000)).toBe('$1.000');
    expect(formatPrice(999)).toBe('$999');
  });

  it('formats zero', () => {
    expect(formatPrice(0)).toBe('$0');
  });

  it('formats large values', () => {
    expect(formatPrice(1234567)).toBe('$1.234.567');
  });
});

describe('PricePipe', () => {
  const pipe = new PricePipe();
  it('delegates to formatPrice', () => expect(pipe.transform(3500)).toBe('$3.500'));
  it('returns empty for null/undefined', () => {
    expect(pipe.transform(null)).toBe('');
    expect(pipe.transform(undefined)).toBe('');
  });
});
