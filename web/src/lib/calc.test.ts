import { describe, expect, it } from 'vitest';
import { monthlyPayment, niceMax, pctDiff, rangePosition, toCsv } from './calc';
import { coordOf, project, REGIONS } from './geo';
import { compact, monthLabel } from './format';

describe('monthlyPayment', () => {
  it('matches the annuity formula', () => {
    // 1,000,000 principal, 12% annual, 10 years -> 14,347.09
    expect(monthlyPayment(1_250_000, 20, 12, 10)).toBeCloseTo(14347.09, 1);
  });
  it('handles 0% interest and bad input', () => {
    expect(monthlyPayment(1_200_000, 0, 0, 10)).toBe(10000);
    expect(monthlyPayment(0, 20, 10, 10)).toBe(0);
    expect(monthlyPayment(1_000_000, 100, 10, 10)).toBe(0);
    expect(monthlyPayment(1_000_000, 20, 10, 0)).toBe(0);
  });
});

describe('helpers', () => {
  it('rangePosition clamps', () => {
    expect(rangePosition(5, 0, 10)).toBe(50);
    expect(rangePosition(-5, 0, 10)).toBe(0);
    expect(rangePosition(50, 0, 10)).toBe(100);
    expect(rangePosition(1, 5, 5)).toBe(50);
  });
  it('pctDiff', () => { expect(pctDiff(110, 100)).toBeCloseTo(10); expect(pctDiff(1, 0)).toBe(0); });
  it('niceMax', () => { expect(niceMax(37)).toBe(50); expect(niceMax(1230)).toBe(2000); expect(niceMax(0)).toBe(1); expect(niceMax(8)).toBe(10); });
  it('toCsv quotes commas, quotes and newlines', () => {
    expect(toCsv(['a', 'b'], [{ a: 'x,1', b: 'say "hi"' }, { a: null, b: 'l1\nl2' }])).toBe('a,b\n"x,1","say ""hi"""\n,"l1\nl2"\n');
  });
  it('compact and monthLabel', () => { expect(compact(2_500_000)).toBe('2.5M'); expect(compact(45_000)).toBe('45K'); expect(monthLabel('2026-03')).toBe('Mar 26'); });
});

describe('geo', () => {
  it('finds known districts case-insensitively and rejects unknown', () => {
    expect(coordOf('Cairo', 'Maadi')).toBeTruthy();
    expect(coordOf('Cairo', 'Atlantis')).toBeUndefined();
  });
  it('projects inside a region only', () => {
    const [lat, lon] = coordOf('Cairo', 'Maadi')!;
    const p = project(lat, lon, REGIONS[0], 400, 300)!;
    expect(p.x).toBeGreaterThan(0); expect(p.x).toBeLessThan(400);
    expect(project(lat, lon, REGIONS[1], 400, 300)).toBeNull();
  });
  it('north is up (higher latitude has smaller y)', () => {
    const a = project(30.1, 31.3, REGIONS[0], 400, 300)!, b = project(29.95, 31.3, REGIONS[0], 400, 300)!;
    expect(a.y).toBeLessThan(b.y);
  });
});
