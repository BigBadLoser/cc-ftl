import { describe, expect, it } from 'vitest';
import { nestSpread } from '../../test/support/fixtures/nests';

/**
 * The rogue nests' spread over 400 coarse ticks (about 160 game hours) on six seeds, seven by seven chunks around the start (#630). The band, as
 * measured when the loop landed (claims 69, grown 42, hunted 27 in all): the cap is never breached, most seeds see the rogue AI reach out, a
 * grown nest is common but not the rule everywhere, and hunters clear a real share of the claims without wiping them out.
 * The 200-tick guard of the same claims is nests.slow.test.ts.
 */
describe('rogue nest spread, design band (#630)', () => {
  it('six seeds, 400 coarse ticks: cap held, spread on most seeds, hunters clear 15-75% of the claims', () => {
    const r = [1, 2, 3, 4, 5, 7].map((seed) => ({ seed, ...nestSpread(seed, 400) }));
    const why = JSON.stringify(r);
    const sum = (k: 'claimed' | 'grown' | 'hunted'): number => r.reduce((n, s) => n + s[k], 0);
    for (const s of r) expect(s.over, why).toBe(0);
    expect(r.filter((s) => s.claimed > 0).length, why).toBeGreaterThanOrEqual(4);
    expect(sum('grown'), why).toBeGreaterThanOrEqual(10);
    expect(sum('grown'), why).toBeLessThanOrEqual(120);
    expect(sum('hunted') / sum('claimed'), why).toBeGreaterThanOrEqual(0.15);
    expect(sum('hunted') / sum('claimed'), why).toBeLessThanOrEqual(0.75);
  }, 600000);
});
