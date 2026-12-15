import { describe, expect, it } from 'vitest';
import { formatCount } from '../lib/numbers';

describe('formatCount', () => {
  it('keeps small counts whole and groups thousands', () => {
    expect(formatCount(8, 'fr')).toBe('8');
    expect(formatCount(1240, 'en')).toBe('1,240');
    expect(formatCount(9999, 'fr').replace(/\s/g, ' ')).toBe('9 999');
  });
  it('switches to thousands from 10 000 so that 100 000 games fit a narrow card', () => {
    expect(formatCount(10000, 'fr')).toBe('10 k');
    expect(formatCount(52400, 'en')).toBe('52 k');
    expect(formatCount(100000, 'fr')).toBe('100 k');
  });
});
