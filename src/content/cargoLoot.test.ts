import { describe, expect, it } from 'vitest';
import { rollCargo } from '../sim/galaxy/cargoLoot';
import { cachedNewGame } from '../../test/support/content';

/** Seeds 1 to 12 at capacity 4, pinned before the pools moved into content (loot.ts): the move must not change a roll. Keyed by tier. */
const PINNED: Record<number, string[]> = {
  0: [
    'item.metalx100,item.metalx91',
    'item.electronicsx50,item.electronicsx42',
    'item.rationx22',
    'item.rationx50,item.rationx24',
    'item.waterx50,item.waterx34',
    'item.partsx50,item.partsx28',
    'item.polymerx50,item.polymerx16',
    'item.looted_goodsx50,item.looted_goodsx50,item.looted_goodsx49',
    'item.partsx50,item.partsx50',
    'item.metalx100,item.metalx100,item.metalx97',
    'item.rationx50,item.rationx50,item.rationx34',
    'item.metalx100,item.metalx37',
  ],
  4: [
    'item.metalx100,item.metalx91',
    'item.fuelx50,item.fuelx42',
    'item.waterx22',
    'item.stolen_goodsx50,item.stolen_goodsx24',
    'item.polymerx50,item.polymerx34',
    'item.fuelx50,item.fuelx28',
    'item.partsx50,item.partsx16',
    'item.looted_goodsx50,item.looted_goodsx50,item.looted_goodsx49',
    'item.electronicsx50,item.electronicsx50',
    'item.metalx100,item.metalx100,item.metalx97',
    'item.rationx50,item.rationx50,item.rationx34',
    'item.metalx100,item.metalx37',
  ],
};

describe('rollCargo', () => {
  for (const tier of [0, 4]) {
    it(`rolls the same loads as before the loot pools moved (tier ${tier})`, () => {
      const sim = cachedNewGame(1);
      const got = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((seed) => rollCargo(sim, seed, tier, 4).map((s) => `${s.item}x${s.count}`).join(','));
      expect(got).toEqual(PINNED[tier]);
    });
  }

  it('can hold a few data cores deeper out, as one small stack, and none at tier 0', () => {
    const sim = cachedNewGame(1);
    const at = (tier: number) => Array.from({ length: 3000 }, (_, seed) => rollCargo(sim, seed + 100, tier, 6)).filter((l) => l[0]?.item === 'item.data_core');
    expect(at(0)).toHaveLength(0);
    const deep = at(9);
    expect(deep.length).toBeGreaterThan(0);
    for (const l of deep) {
      expect(l).toHaveLength(1);
      expect(l[0]?.count).toBeGreaterThanOrEqual(1);
      expect(l[0]?.count).toBeLessThanOrEqual(3);
    }
  });
});
