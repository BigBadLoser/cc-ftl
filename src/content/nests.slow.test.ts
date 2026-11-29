import { describe, expect, it } from 'vitest';
import { nestSpread } from '../../test/support/fixtures/nests';

describe('rogue nests spread and are held back (#630)', () => {
  it('over 200 coarse ticks scouts claim wrecks, nests grow, hunters clear some, and no sector passes the cap', () => {
    const r = [nestSpread(1, 200), nestSpread(7, 200)];
    const why = JSON.stringify(r);
    for (const s of r) expect(s.over, why).toBe(0);
    expect(r.every((s) => s.claimed > 0), why).toBe(true);
    expect(r.some((s) => s.grown > 0), why).toBe(true);
    expect(r.some((s) => s.hunted > 0), why).toBe(true);
  }, 120000);
});
