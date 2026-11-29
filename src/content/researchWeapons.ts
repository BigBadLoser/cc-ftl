import type { ResearchDef } from '../sim';
import { sized } from './researchPace';

/**
 * Ship weapon projects (DESIGN.md "Research (discussion 1)", issue #380): the burst laser and the mass driver are known from the start; the
 * flak cannon, incendiary launcher, ion cannon and missile launcher each need one of these (or a bought blueprint, `ModuleDef.blueprint`, or a
 * salvaged kit, `ItemDef.kitFor`). Costs are electronics and data cores, work is sized from the Mk II project (researchPace.ts). They hang in the
 * Defence band off the weapon they grow from: light guns from the burst laser, the missile launcher from the mass driver.
 */
const cost = (electronics: number, cores: number) => [{ item: 'item.electronics', count: electronics }, { item: 'item.data_core', count: cores }];

export const weaponResearch = {
  'research.weapon.flak': {
    name: 'Flak cannon', description: 'A gun that fires hull scrap: a spread of weak pellets that each strip a shield layer, and shoot down drones.', category: 'defence',
    cost: cost(14, 3), work: sized(0.75), unlocks: ['module.flakCannon'], requires: ['module.burstLaser'],
  },
  'research.weapon.incendiary': {
    name: 'Incendiary launcher', description: 'A light launcher that throws incendiary rounds: little damage, but the target burns.', category: 'defence',
    cost: cost(14, 3), work: sized(0.75), unlocks: ['module.incendiaryLauncher'], requires: ['module.burstLaser'],
  },
  'research.weapon.ion': {
    name: 'Ion cannon', description: 'A light gun that drains shields and disables the system it hits instead of destroying it.', category: 'defence',
    cost: cost(16, 4), work: sized(0.875), unlocks: ['module.ionCannon'], requires: ['module.burstLaser'],
  },
  'research.weapon.missile': {
    name: 'Missile launcher', description: 'A heavy launcher for guided missiles that ignore shields. Point defence can shoot them down.', category: 'defence',
    cost: cost(18, 4), work: sized(1), unlocks: ['module.missileLauncher'], requires: ['module.massDriver'],
  },
} satisfies Record<string, ResearchDef>;
