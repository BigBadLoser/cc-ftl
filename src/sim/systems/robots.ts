import type { Faction } from '../combat/components';

import { CrewC, DeadC, DraftedC, type Crew } from '../crew/components';
import { CoreLinkC, InertC, StunC } from '../robots/components';
import { hasLiveCore } from '../robots/core';
import { haltCrew } from '../robots/halt';
import type { Sim } from '../sim';

/**
 * Robot control, right after power (cores are live only while powered this tick). Stuns run out. Then each core-linked robot
 * (CoreLinkC) acts while its home ship has a live AI core of its own faction; otherwise it goes inert, dropping whatever it was doing,
 * and counts as subdued (fight/relations), so a ship whose cores are down can be captured. A hacked core is shut down for good (#630):
 * robots never switch sides.
 */
export function robotsSystem(sim: Sim): void {
  for (const id of [...sim.world.query(StunC)]) {
    const until = sim.world.get(id, StunC)?.until ?? 0;
    if (until > sim.tick && !sim.world.has(id, DeadC)) continue;
    sim.world.remove(id, StunC);
    const crew = sim.world.get(id, CrewC);
    if (crew && !sim.world.has(id, InertC) && !sim.world.has(id, DeadC)) crew.activity = 'idle';
  }
  const live = new Map<string, boolean>();
  for (const id of sim.world.query(CoreLinkC, CrewC)) {
    if (sim.world.has(id, DeadC)) {
      sim.world.remove(id, InertC);
      continue;
    }
    const link = sim.world.get(id, CoreLinkC) as { ship: number; faction: Faction };
    const key = `${link.ship}:${link.faction}`;
    let on = live.get(key);
    if (on === undefined) live.set(key, (on = hasLiveCore(sim, link.ship, link.faction)));
    const inert = sim.world.has(id, InertC);
    if (!on) {
      if (inert) continue;
      sim.world.add(id, InertC, { tick: sim.tick });
      sim.world.remove(id, DraftedC);
      haltCrew(sim, id);
      sim.events.emit({ type: 'robot.inert', crew: id });
      continue;
    }
    if (inert || (sim.world.get(id, CrewC) as Crew).activity === 'inert') {
      sim.world.remove(id, InertC);
      if (!sim.world.has(id, StunC)) (sim.world.get(id, CrewC) as Crew).activity = 'idle';
      if (inert) sim.events.emit({ type: 'robot.active', crew: id });
    }
  }
}
