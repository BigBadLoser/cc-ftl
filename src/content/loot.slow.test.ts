import { describe, expect, it } from 'vitest';
import { planDerelict } from '../sim/combat/derelict';
import type { RuinMeta } from '../sim/shipgen/ruinTypes';
import { fileCache } from '../../test/support/cache';
import { cachedNewGame } from '../../test/support/content';

/** The full seed sweep of the fast guard in loot.test.ts (16 seeds a claim). */
const found = (meta: RuinMeta): { item: string; count: number }[] => [...meta.items, ...meta.caches.flatMap((k) => k.items)];

describe('what wrecks hold (full sweep)', () => {
  const sim = cachedNewGame(1);
  const plans = fileCache<string, ReturnType<typeof planDerelict>>();
  const plan = (faction: string, depth: number, seed: number, cause: 'combat' | 'decay') => {
    const key = `${faction}/${depth}/${seed}/${cause}`;
    let p = plans.get(key);
    if (!p) { p = planDerelict(sim, { faction, depth, seed, intensity: 0.8, cause }); plans.set(key, p); }
    return typeof p === 'string' ? null : p;
  };
  const SEEDS = Array.from({ length: 16 }, (_, i) => 1000 + i * 37);

  it('hold artifacts only from tier 6 up (and do, in deep caches)', () => {
    let deep = 0;
    for (const depth of [5, 6, 9]) {
      for (const seed of SEEDS) {
        const p = plan('faction.civilian', depth, seed, seed % 2 ? 'combat' : 'decay');
        if (!p) continue;
        const n = found(p.meta).filter((i) => i.item === 'item.artifact');
        if (depth < 6) expect(n, `tier ${depth} seed ${seed}`).toHaveLength(0);
        else for (const a of n) { deep++; expect(a.count).toBe(1); }
      }
    }
    expect(deep).toBeGreaterThan(0);
  });

  it('hold data cores from tier 0, in caches', () => {
    let cores = 0;
    for (const seed of SEEDS) {
      const p = plan('faction.scrapper', 0, seed, 'decay');
      if (p) cores += p.meta.caches.flatMap((k) => k.items).filter((i) => i.item === 'item.data_core').length;
    }
    expect(cores).toBeGreaterThan(0);
  });

  it('leave alien tissue only where aliens nested, never on a robot or uninfested wreck', () => {
    let tissue = 0;
    for (const seed of SEEDS) {
      for (const faction of ['faction.civilian', 'faction.scrapper', 'faction.drones']) {
        const p = plan(faction, 0, seed, 'decay');
        if (!p) continue;
        const n = found(p.meta).filter((i) => i.item === 'item.alien_tissue');
        const nested = p.meta.hooks.some((h) => h.kind === 'nest');
        if (n.length) { tissue++; expect(nested, `${faction} ${seed}`).toBe(true); expect(faction).not.toBe('faction.drones'); }
        if (!nested) expect(n).toHaveLength(0);
      }
    }
    expect(tissue).toBeGreaterThan(0);
    for (let i = 0; i < 6; i++) {
      const p = planDerelict(sim, { faction: 'faction.civilian', depth: 3, seed: 500 + i, infest: 'none' });
      if (typeof p !== 'string') expect(found(p.meta).filter((it) => it.item === 'item.alien_tissue')).toHaveLength(0);
    }
  });

  it('is deterministic per seed (sweep)', () => {
    const a = plan('faction.civilian', 7, 4242, 'decay');
    expect(JSON.stringify(plan('faction.civilian', 7, 4242, 'decay')?.meta)).toBe(JSON.stringify(a?.meta));
  });
});
