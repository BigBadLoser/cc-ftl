import type { LootTables, ModuleDef } from '../sim';

/**
 * Loot pools (sim/loot `pickLoot`): what lost cargo, wrecks and nests hold, by pool id. Weights are shares within a pool at the node's danger
 * tier (0 to 9: core 0-2, frontier 3-5, deep space 6-9). Research materials come from here: data cores from tier 0 (caches, cargo, a stripped
 * console: see `salvageExtra` in modules.ts), alien tissue only from a nest, artifacts only in deep-space caches.
 */
export const loot = {
  /** Ordinary freight (`structure.lost_cargo`): one kind per box, filling it. Staples dominate near the start; parts, electronics and fuel thicken with distance. */
  cargo: [
    { item: 'item.metal', weight: 3 },
    { item: 'item.ration', weight: 2.5, perTier: -0.15 },
    { item: 'item.water', weight: 2, perTier: -0.1 },
    { item: 'item.polymer', weight: 1.5 },
    { item: 'item.cloth', weight: 1.2 },
    { item: 'item.parts', weight: 0.8, perTier: 0.2 },
    { item: 'item.electronics', weight: 0.5, perTier: 0.25 },
    { item: 'item.fuel', weight: 0.5, perTier: 0.1 },
    { item: 'item.energy_crystal', weight: 0.2, perTier: 0.15 },
    { item: 'item.rare_ore', weight: 0, perTier: 0.1 },
    // A few cores, not a hold full: a draw is one small stack. Rarer than every staple, likelier deeper out.
    { item: 'item.data_core', weight: 0, perTier: 0.03, count: [1, 3] },
  ],
  /** Contraband loads: what turns up in a box nobody wants to claim. */
  contraband: [
    { item: 'item.stolen_goods', weight: 3 },
    { item: 'item.looted_goods', weight: 2 },
    { item: 'item.disruptor', weight: 0.5, perTier: 0.1 },
  ],
  /** Loose salvage lying about on a wreck (piles near the blasts of a combat wreck, anywhere on an old one). */
  'wreck.loose': [
    ...['item.scrap_hull', 'item.scrap_tech', 'item.scrap_energy', 'item.scrap_comfort', 'item.metal', 'item.parts', 'item.electronics', 'item.polymer']
      .map((item) => ({ item, weight: 1, count: [2, 12] as const })),
    // Rarely a core lies among the debris; a little likelier deeper out.
    { item: 'item.data_core', weight: 0.12, perTier: 0.02, count: [1, 1] },
  ],
  /** Dropped hand weapons. */
  'wreck.guns': [
    ...['item.sidearm', 'item.rifle', 'item.blade', 'item.ion_pistol'].map((item) => ({ item, weight: 1 })),
    // The better hand weapons (#49) turn up deeper out: tier 2 from danger 2, tier 3 from danger 4, the rail rifle and flamethrower rarest.
    ...['item.laser_pistol', 'item.shotgun', 'item.smg', 'item.shock_baton', 'item.breach_axe'].map((item) => ({ item, weight: 1, minTier: 2 })),
    ...['item.laser_rifle', 'item.heavy_repeater', 'item.plasma_cutter'].map((item) => ({ item, weight: 0.4, minTier: 4 })),
    { item: 'item.rail_rifle', weight: 0.25, minTier: 4 },
    { item: 'item.flamethrower', weight: 0.25, minTier: 5 },
  ],
  /** The sealed rooms deep inside a wreck: each spot is a different entry. */
  'wreck.cache': [
    { item: 'item.rifle', weight: 1, count: [1, 2] },
    { item: 'item.sidearm', weight: 1, count: [1, 2] },
    { item: 'item.missile', weight: 1, count: [6, 20] },
    { item: 'item.electronics', weight: 1, count: [6, 20] },
    { item: 'item.parts', weight: 1, count: [6, 20] },
    { item: 'item.metal', weight: 1, count: [6, 20] },
    // The common research material: a good chance a cache holds some from the first tier.
    { item: 'item.data_core', weight: 1.5, count: [1, 3] },
    // Deep space only, and rare: one at a time.
    { item: 'item.artifact', weight: 0.35, minTier: 6, count: [1, 1] },
  ],
  /** What lies by the nest of an infested derelict (living factions only: robots leave none). */
  'wreck.nest': [{ item: 'item.alien_tissue', weight: 1, count: [1, 3] }],
} satisfies LootTables;

/** What stripping a computer (console, helm, research module) may turn up besides scrap: a data core at `chance`. Used as a module's `salvageExtra`. */
export const cores = (chance: number): NonNullable<ModuleDef['salvageExtra']> => [{ item: 'item.data_core', chance }];
