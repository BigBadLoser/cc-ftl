/** A fair Wayfarer with a working research module, for tests that play research in real time (researchPace tests). */
import { homeShip } from '../../../src/sim/combat/shipQuery';
import { CrewC, PositionC } from '../../../src/sim/crew/components';
import { findPath } from '../../../src/sim/crew/pathfind';
import { storageAdd } from '../../../src/sim/items/storage';
import { accessTile } from '../../../src/sim/modules/footprint';
import type { ModuleDef } from '../../../src/sim/registry';
import { ModuleC } from '../../../src/sim/modules/components';
import { newGame } from '../../../src/sim/newGame';
import { shipIdOf } from '../../../src/sim/regions';
import { labsOf } from '../../../src/sim/research/research';
import type { Sim } from '../../../src/sim/sim';
import { content } from '../content';

const CATEGORIES = ['firefighting', 'medical', 'operating', 'repair', 'construction', 'hauling', 'refining', 'crafting', 'research', 'cooking', 'farming', 'patrol'] as const;

export interface LabWorld { sim: Sim; ship: number; researcher: number; store: number }

/**
 * A new game with `labs` research modules on free floor that leaves every crew member a way to every storage module (a lab dropped in a corridor
 * starved the crew: they could not reach the rations), the project's materials plus fuel and food for hours in storage, and ONE researcher (the medic) with research as the only
 * work enabled; everyone else has research off. The default schedule and priorities are otherwise untouched.
 */
export function researchLabWorld(seed: number, project: string, labs = 1): LabWorld {
  for (let attempt = 0; attempt < 40; attempt++) {
    const sim = newGame(seed, content);
    const ship = homeShip(sim);
    const store = sim.world.query(ModuleC).find((id) => sim.content.modules[sim.world.get(id, ModuleC)?.def ?? '']?.storage) as number;
    const s = sim.world.get(store, ModuleC);
    const spots: [number, number][] = [];
    for (let dy = -8; dy <= 8; dy++) for (let dx = -10; dx <= 10; dx++) spots.push([(s?.x ?? 0) + dx, (s?.y ?? 0) + dy]);
    let from = attempt * 7;
    for (let placed = 0; placed < labs && from < spots.length; from++) {
      const [x, y] = spots[from] as [number, number];
      sim.enqueue({ type: 'debug.spawnModule', ship, x, y, def: 'module.research', rot: 0 });
      sim.step();
      placed = labsOf(sim, ship).length;
    }
    if (labsOf(sim, ship).length < labs) continue;
    const crew = sim.world.query(CrewC).filter((id) => shipIdOf(sim, sim.world.get(id, PositionC)) === ship);
    const at = sim.world.get(store, ModuleC);
    const seats = labsOf(sim, ship).map((id) => {
      const m = sim.world.get(id, ModuleC);
      return m && accessTile(sim.content.modules['module.research'] as ModuleDef, m.x, m.y, m.rot);
    });
    const reach = crew.every((id) => {
      const p = sim.world.get(id, PositionC);
      const from = p && { x: Math.round(p.x), y: Math.round(p.y) };
      return !!from && !!at && findPath(sim, ship, from, { x: at.x, y: at.y, adjacent: true, w: 1, h: 1 }) !== null
        && seats.every((t) => !!t && findPath(sim, ship, from, t) !== null);
    });
    if (!reach) continue;
    const need = sim.content.research?.[project]?.cost ?? [];
    for (const c of need) storageAdd(sim, store, c.item, c.count);
    // The bare start has about 15 minutes of reactor fuel and 50 of rations: past that power fails and the crew starve. Stock for hours.
    for (const [item, count] of [['item.energy_crystal', 400], ['item.ration', 300], ['item.water', 300]] as const) storageAdd(sim, store, item, count);
    const researcher = crew.find((id) => (sim.world.get(id, CrewC) as unknown as { role?: string }).role === 'role.medic') as number;
    for (const id of crew) {
      if (id !== researcher) sim.enqueue({ type: 'crew.setPriority', id, category: 'research', value: 0 });
      else for (const category of CATEGORIES) sim.enqueue({ type: 'crew.setPriority', id, category, value: category === 'research' ? 1 : 0 });
    }
    sim.step();
    sim.enqueue({ type: 'research.queue', ship, project });
    return { sim, ship, researcher, store };
  }
  throw new Error('no fair lab spot');
}
