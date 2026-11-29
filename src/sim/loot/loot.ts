/**
 * Loot tables: the one owner of "what turns up here". A pool is a list of weighted entries (content/loot.ts, `sim.content.loot` by pool id);
 * `pickLoot` draws one by weight at a danger tier, so richer finds can thicken or appear only with depth. Callers decide how many pools to
 * draw from and where the result goes (lost cargo, a wreck's loose salvage, caches, a nest); none keeps a weight list of its own.
 */
export interface LootEntry {
  item: string;
  /** Weight at tier 0, and its change per tier (the sum never goes below 0). */
  weight: number;
  perTier?: number;
  /** Never drawn below this danger tier. */
  minTier?: number;
  /** Units a draw gives, inclusive (default 1 to 1). A lost cargo load with a count holds that many in one stack instead of filling slots. */
  count?: readonly [number, number];
}

export type LootTable = readonly LootEntry[];
/** Pool id (`cargo`, `wreck.cache`, ...) to its entries. */
export type LootTables = Record<string, LootTable>;

/** An entry's weight at a tier: 0 below its `minTier`, never negative. */
export const lootWeight = (e: LootEntry, tier: number): number => (tier < (e.minTier ?? 0) ? 0 : Math.max(0, e.weight + (e.perTier ?? 0) * tier));

/**
 * One entry of `pool` by weight at `tier`, for `u` in [0, 1). Entries whose item `has` refuses (not in the content, or already taken by the caller) are
 * skipped. Null when nothing is left to draw.
 */
export function pickLoot(pool: LootTable, tier: number, u: number, has: (item: string) => boolean = () => true): LootEntry | null {
  const live = pool.filter((e) => has(e.item)).map((e) => ({ e, w: lootWeight(e, tier) }));
  const total = live.reduce((t, g) => t + g.w, 0);
  if (total <= 0) return null;
  let at = u * total;
  for (const g of live) {
    if (at < g.w) return g.e;
    at -= g.w;
  }
  return live.filter((g) => g.w > 0).pop()?.e ?? null;
}

/** Units of a draw, for `u` in [0, 1) (one draw, like `Rng.int`). */
export function lootCount(e: LootEntry, u: number): number {
  const [lo, hi] = e.count ?? [1, 1];
  return lo + Math.floor(u * (hi - lo + 1));
}
