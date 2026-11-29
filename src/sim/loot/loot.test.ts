import { describe, expect, it } from 'vitest';
import { lootCount, lootWeight, pickLoot, type LootTable } from './loot';

const pool: LootTable = [
  { item: 'a', weight: 3 },
  { item: 'b', weight: 1, perTier: 1 },
  { item: 'c', weight: 2, perTier: -1 },
  { item: 'deep', weight: 1, minTier: 5, count: [2, 4] },
];
/** The draw at each of `n` evenly spread points of [0, 1). */
const sweep = (tier: number, n = 1000, has?: (i: string) => boolean): Record<string, number> => {
  const out: Record<string, number> = {};
  for (let k = 0; k < n; k++) {
    const e = pickLoot(pool, tier, (k + 0.5) / n, has);
    if (e) out[e.item] = (out[e.item] ?? 0) + 1;
  }
  return out;
};

describe('pickLoot', () => {
  it('draws by weight', () => {
    // tier 0: a 3, b 1, c 2 (deep is shut): shares 1/2, 1/6, 1/3
    const s = sweep(0);
    expect(s.a).toBe(500);
    expect(s.b).toBeGreaterThanOrEqual(166);
    expect(s.b).toBeLessThanOrEqual(167);
    expect(s.c).toBeGreaterThanOrEqual(333);
    expect(s.deep).toBeUndefined();
  });

  it('moves weights with the tier and never below zero', () => {
    // tier 3: a 3, b 4, c 0 (clamped)
    const s = sweep(3);
    expect(s.c).toBeUndefined();
    expect(s.b! / s.a!).toBeCloseTo(4 / 3, 1);
    expect(lootWeight(pool[2]!, 9)).toBe(0);
  });

  it('opens an entry only from its minTier', () => {
    expect(sweep(4).deep).toBeUndefined();
    expect(sweep(5).deep).toBeGreaterThan(0);
    expect(lootWeight(pool[3]!, 4)).toBe(0);
    expect(lootWeight(pool[3]!, 5)).toBe(1);
  });

  it('skips items the caller refuses, and gives null when nothing is left', () => {
    expect(sweep(0, 200, (i) => i !== 'a').a).toBeUndefined();
    expect(pickLoot(pool, 0, 0.5, () => false)).toBeNull();
    expect(pickLoot([], 0, 0.5)).toBeNull();
    expect(pickLoot([{ item: 'z', weight: 0, perTier: 1 }], 0, 0.5)).toBeNull();
  });

  it('is a pure function of its inputs, and u = 0 and just below 1 land on the first and last live entries', () => {
    expect(pickLoot(pool, 2, 0.37)).toBe(pickLoot(pool, 2, 0.37));
    expect(pickLoot(pool, 0, 0)?.item).toBe('a');
    expect(pickLoot(pool, 0, 0.999999)?.item).toBe('c');
  });
});

describe('lootCount', () => {
  it('spans the count range inclusive and defaults to one', () => {
    const e = pool[3]!;
    expect([0, 0.34, 0.67, 0.999].map((u) => lootCount(e, u))).toEqual([2, 3, 4, 4]);
    expect(lootCount(pool[0]!, 0.9)).toBe(1);
  });
});
