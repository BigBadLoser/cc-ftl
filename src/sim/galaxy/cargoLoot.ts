import type { Sim } from '../sim';
import { stackSizeOf } from '../items/stacks';
import { lootCount, pickLoot } from '../loot/loot';
import { unit } from './hash';

/**
 * What a lost container holds (node content `structure.lost_cargo`, DESIGN.md "Core loop direction"). A freight load is one kind of goods, as a hold
 * is packed: the kind is picked by weight at the node's danger tier (richer goods deeper out), and the container is filled to a share of its slots.
 * A rare few are contraband instead, from the black-market list. Both lists are loot pools (`cargo`, `contraband`: content/loot.ts, sim/loot).
 * The goods are plain stacks in the container's storage; opening is up to whoever gets it open.
 */

/** Chance a container is contraband: rare, a touch likelier deeper out. */
export const CONTRABAND_CHANCE = { base: 0.05, perTier: 0.008 };
/** Share of a container's slots a load fills, from the least to the most. */
export const FILL: readonly [number, number] = [0.35, 0.9];

/** The stock of one lost container: a function of (seed, tier, capacity). Empty only if the content has none of the goods. */
export function rollCargo(sim: Sim, seed: number, tier: number, capacity: number): { item: string; count: number }[] {
  const has = (item: string) => !!sim.content.items[item];
  const contraband = unit(seed, 201) < CONTRABAND_CHANCE.base + CONTRABAND_CHANCE.perTier * tier;
  const pool = sim.content.loot?.[contraband ? 'contraband' : 'cargo'] ?? [];
  const entry = pickLoot(pool, tier, unit(seed, 202), has);
  if (!entry) return [];
  const item = entry.item;
  // A good with its own count (a few data cores) is one small stack, not a hold full.
  if (entry.count) return [{ item, count: lootCount(entry, unit(seed, 205)) }];
  const size = stackSizeOf(sim, item);
  const slots = Math.max(1, Math.round(capacity * (FILL[0] + (FILL[1] - FILL[0]) * unit(seed, 203))));
  // Whole stacks except the last, which is part full.
  const out: { item: string; count: number }[] = [];
  for (let i = 0; i < slots; i++) out.push({ item, count: i < slots - 1 ? size : Math.max(1, Math.round(size * (0.3 + 0.7 * unit(seed, 204)))) });
  return out;
}
