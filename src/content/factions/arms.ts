import type { FactionDef } from '../../sim';

/**
 * Hand weapons by danger (`FactionDef.arms`, sim/fight/npcArms.ts): the armed crew of a generated ship and its boarders may carry these from the
 * given danger up, first hit wins, the best entries first. Danger 0-2 carries the role's loadout as ever; tier 2 mixes in from 3, tier 3 from 5-6,
 * and each entry ramps to its full chance over three levels. Provisional numbers.
 */
type Arms = NonNullable<FactionDef['arms']>;

/** Pirates and scrappers: close-in and crude. */
export const pirateArms: Arms = [
  { item: 'item.flamethrower', minDanger: 6, chance: 0.2 },
  { item: 'item.shotgun', minDanger: 3, chance: 0.3 },
  { item: 'item.smg', minDanger: 3, chance: 0.3 },
  { item: 'item.breach_axe', minDanger: 3, chance: 0.25 },
];

/** The navy and corporations: lasers and rails. */
export const navyArms: Arms = [
  { item: 'item.rail_rifle', minDanger: 6, chance: 0.2 },
  { item: 'item.laser_rifle', minDanger: 5, chance: 0.3 },
  { item: 'item.laser_pistol', minDanger: 3, chance: 0.4 },
];

/** Mercenaries: the heavy kit. */
export const mercenaryArms: Arms = [
  { item: 'item.rail_rifle', minDanger: 6, chance: 0.2 },
  { item: 'item.plasma_cutter', minDanger: 5, chance: 0.25 },
  { item: 'item.heavy_repeater', minDanger: 5, chance: 0.3 },
  { item: 'item.smg', minDanger: 3, chance: 0.3 },
  { item: 'item.shotgun', minDanger: 3, chance: 0.25 },
];

/** Everyone else (cartel, zealots): a general mix. */
export const generalArms: Arms = [
  { item: 'item.laser_rifle', minDanger: 6, chance: 0.15 },
  { item: 'item.plasma_cutter', minDanger: 6, chance: 0.15 },
  { item: 'item.laser_pistol', minDanger: 3, chance: 0.2 },
  { item: 'item.shotgun', minDanger: 3, chance: 0.2 },
  { item: 'item.shock_baton', minDanger: 3, chance: 0.15 },
];
