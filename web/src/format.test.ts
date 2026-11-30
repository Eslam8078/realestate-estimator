import { describe, expect, it } from 'vitest';
import { egp, pricePerSqm, toQuery } from './format';

describe('format', () => {
  it('formats prices', () => { expect(egp(1234567)).toBe('1,234,567 EGP'); expect(egp(null)).toBe('-'); });
  it('computes price per sqm', () => { expect(pricePerSqm(3000000, 100)).toBe(30000); });
  it('builds query strings and skips empties', () => {
    expect(toQuery({ city: 'Cairo', min_price: '', max_price: 5 })).toBe('?city=Cairo&max_price=5');
    expect(toQuery({})).toBe('');
  });
});
