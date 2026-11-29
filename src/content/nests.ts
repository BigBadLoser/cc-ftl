import type { NestDef } from '../sim';

/**
 * The rogue AI's nest (#630, docs/DESIGN.md "The rogue AI scavenges: nests"): what its scouts' robots build on a wreck they have stripped,
 * paid in the scrap they stripped. The robot bay comes first (the cheapest part), so the party charges on site from then on.
 * Tuned so a navy, civilian or scrapper wreck of fair size pays for it; small drone wrecks do not (sim/nests/plan.ts).
 */
export const nest = {
  faction: 'rogue',
  parts: [
    { def: 'module.robotBay', needs: [{ item: 'item.scrap_tech', count: 3 }] },
    { def: 'module.reactor', needs: [{ item: 'item.scrap_energy', count: 4 }, { item: 'item.scrap_comfort', count: 2 }] },
    { def: 'module.aiCore', needs: [{ item: 'item.scrap_tech', count: 6 }] },
    { def: 'module.robotFabricator', needs: [{ item: 'item.scrap_tech', count: 4 }, { item: 'item.scrap_comfort', count: 3 }] },
    { def: 'module.robotBay', needs: [{ item: 'item.scrap_tech', count: 3 }] },
  ],
  strip: ['tech', 'energy', 'weapons', 'comfort'],
  minRoom: 20,
  party: ['role.robot_worker', 'role.robot_worker'],
  garrison: ['role.robot_worker', 'role.robot_security'],
  refuels: { item: 'item.scrap_energy', perUnit: 4 },
} satisfies NestDef;
