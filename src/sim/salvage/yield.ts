import type { ItemQty, ModuleDef, ScrapType } from '../registry';
import { spillItems } from '../items/stacks';
import { stochasticRound } from '../stochastic';
import { SALVAGE_FRAC } from '../tuning';
import type { Sim } from '../sim';
import { SalvageOrderC } from './components';

/** The item a scrap type is stored as. */
export const scrapItem = (type: ScrapType): string => `item.scrap_${type}`;

/**
 * Scrap units a part of build `cost` gives: its item count x SALVAGE_FRAC, rounded stochastically (sim rng, so a seed always
 * gives the same haul) and held strictly below the count, so stripping never returns what building cost (a 1-item floor gives nothing).
 * A unit of scrap makes about one unit of material at the scrapper, so counting items is counting value.
 */
export function salvageYield(sim: Sim, cost: readonly ItemQty[] | undefined): number {
  const total = (cost ?? []).reduce((n, q) => n + q.count, 0);
  if (total <= 1) return 0;
  return Math.min(stochasticRound(sim, total * SALVAGE_FRAC), total - 1);
}

/** The average of `salvageYield` for `cost` over the rng (what the inspector's estimate sums), without rolling it. */
export function expectedYield(cost: readonly ItemQty[] | undefined): number {
  const total = (cost ?? []).reduce((n, q) => n + q.count, 0);
  return total <= 1 ? 0 : Math.min(total * SALVAGE_FRAC, total - 1);
}

/** What a stripped part's `salvageExtra` turns up: each entry rolls its chance on the sim rng (nothing is rolled when there are none). */
export function salvageExtras(sim: Sim, extra: ModuleDef['salvageExtra']): ItemQty[] {
  const out: ItemQty[] = [];
  for (const e of extra ?? []) {
    if (!sim.rng.chance(e.chance)) continue;
    const [lo, hi] = e.count ?? [1, 1];
    out.push({ item: e.item, count: sim.rng.int(lo, hi) });
  }
  return out;
}

/**
 * Strip a part: drop its scrap (of `type`) on or near a tile, and any `extra` finds (a computer's data core). Returns the scrap units made (lost ones
 * included when the deck has no room).
 */
export function spillScrap(sim: Sim, ship: number, x: number, y: number, type: ScrapType, cost: readonly ItemQty[] | undefined, extra?: ModuleDef['salvageExtra']): number {
  const order = sim.world.get(ship, SalvageOrderC);
  if (order) order.done++; // one stripping job finished (even a floor that yields nothing)
  const n = salvageYield(sim, cost);
  if (n > 0) spillItems(sim, ship, x, y, scrapItem(type), n);
  for (const f of salvageExtras(sim, extra)) spillItems(sim, ship, x, y, f.item, f.count);
  return n;
}
