import type { Faction } from '../combat/components';

import { shipById } from '../combat/shipQuery';
import { CrewC, DeadC, DraftedC, PositionC, type Crew } from '../crew/components';
import { shipIdOf } from '../regions';
import { CoreLinkC, InertC, StunC } from '../robots/components';
import { hasLiveCore } from '../robots/core';
import { haltCrew } from '../robots/halt';
import type { Sim } from '../sim';

/**
 * Robot control, right after power (cores are live only while powered this tick). Stuns run out. Then each core-linked robot
 * (CoreLinkC) acts while its home ship has a live AI core of its own faction (a wrecked home only aboard it); otherwise it goes inert, dropping whatever it was doing,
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
    // A wrecked home's core reaches only its own grid (a derelict's hold robots); robots it sent elsewhere go inert (a rogue party, #630).
    const away = shipById(sim, link.ship)?.state === 'wreck' && shipIdOf(sim, sim.world.get(id, PositionC)) !== link.ship;
    const key = `${link.ship}:${link.faction}`;
    let on = live.get(key);
    if (on === undefined) live.set(key, (on = hasLiveCore(sim, link.ship, link.faction)));
    if (away) on = false;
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
