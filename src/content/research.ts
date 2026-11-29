import type { ResearchDef } from '../sim';
import { upgradeResearch } from './upgrades';
import { weaponResearch } from './researchWeapons';
import { MK2_WORK, MK3_WORK, sized } from './researchPace';

/**
 * Research projects: the Mk II and Mk III core modules, the alternative to buying their blueprints at a station. Costs are taken from the
 * ship's stock when the project becomes the active one; `work` is ticks at workSpeed 1 (20 per second), sped up by science and by a second
 * research module (pace and targets in researchPace.ts). All the numbers are here, provisional.
 *
 * The materials are found out in the world, not made: Mk II needs electronics and data cores, Mk III more of both and artifacts (deep space
 * only), the medic drone alien tissue (infested derelicts). See content/loot.ts for where each comes from.
 */
const DATA_CORE = 'item.data_core';

interface Family { base: string; name: string; band: string }
const FAMILIES: Family[] = [
  { base: 'module.reactor', name: 'Reactor', band: 'power' },
  { base: 'module.shieldGen', name: 'Shield gen', band: 'defence' },
  { base: 'module.engine', name: 'Engine', band: 'propulsion' },
];

function project(f: Family, n: 2 | 3): [string, ResearchDef] {
  const id = `research.${f.base.slice('module.'.length)}.mk${n}`;
  const cost = n === 2
    ? [{ item: 'item.electronics', count: 20 }, { item: DATA_CORE, count: 4 }]
    : [{ item: 'item.electronics', count: 40 }, { item: DATA_CORE, count: 8 }, { item: 'item.artifact', count: 2 }];
  return [id, {
    name: `${f.name} Mk ${n === 2 ? 'II' : 'III'}`,
    cost,
    work: n === 2 ? MK2_WORK : MK3_WORK,
    category: f.band,
    unlocks: [`${f.base}.mk${n}`],
    requires: [n === 2 ? f.base : `${f.base}.mk2`],
  }];
}

/** The tree's bands, top to bottom (ids are `ResearchDef.category`). */
export const researchBands = [
  { id: 'power', name: 'Power' },
  { id: 'defence', name: 'Defence' },
  { id: 'propulsion', name: 'Propulsion' },
  { id: 'automation', name: 'Automation' },
] as const;

/** Drone blueprints (DESIGN.md "Drones"): each unlocks its fabricator recipe. They grow from the AI core, which runs them. */
const DRONES: Record<string, ResearchDef> = {
  'research.drone.repair': {
    name: 'Repair drone', description: 'A drone that repairs modules and puts out small fires on its own.', category: 'automation',
    cost: [{ item: 'item.electronics', count: 12 }, { item: DATA_CORE, count: 3 }], work: sized(0.75),
    unlocks: ['blueprint.drone_repair'], requires: ['module.aiCore'],
  },
  'research.drone.medic': {
    name: 'Medic drone', description: 'A drone that stops the downed bleeding and heals the wounded slowly.', category: 'automation',
    cost: [{ item: 'item.electronics', count: 14 }, { item: DATA_CORE, count: 3 }, { item: 'item.alien_tissue', count: 2 }], work: sized(0.75),
    unlocks: ['blueprint.drone_medic'], requires: ['module.aiCore'],
  },
  'research.drone.defence': {
    name: 'Defence drone', description: 'A drone that guards the ship in a fight: it shoots down missiles, enemy drones and shuttles.', category: 'automation',
    cost: [{ item: 'item.electronics', count: 16 }, { item: DATA_CORE, count: 4 }], work: sized(0.875),
    unlocks: ['blueprint.drone_defence'], requires: ['module.aiCore'],
  },
};

export const research: Record<string, ResearchDef> = { ...Object.fromEntries(FAMILIES.flatMap((f) => [project(f, 2), project(f, 3)])), ...DRONES, ...weaponResearch, ...upgradeResearch };
