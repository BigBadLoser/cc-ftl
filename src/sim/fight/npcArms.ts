import { CrewC, PositionC } from '../crew/components';
import { strHash, unit } from '../galaxy/hash';
import { shipById } from '../combat/shipQuery';
import { shipIdOf } from '../regions';
import type { GenOrigin } from '../shipgen/types';
import { isPlayers } from '../side';
import type { Sim } from '../sim';
import { EquipC } from './components';

/** An entry reaches full strength this many danger levels after its `minDanger`; before that it ramps up from a third. */
const RAMP = 3;

/**
 * The one owner of "what does this NPC fighter carry beyond its role's loadout" (`FactionDef.arms`, mirroring `FactionDef.upgrades` in
 * upgrades/loadout.ts). Each entry, in order, hits with its `chance` scaled by how far the ship's danger (`GenOrigin.depth`) is past its
 * `minDanger`; the first hit wins. The roll is a hash of the ship's seed, the fighter's place in the crew and the entry, so the same seed always
 * carries the same arms and the sim's rng stream is untouched. Below every entry's `minDanger` nothing is rolled: the role's loadout stays the fallback.
 */
export function armsAtDanger(sim: Sim, gen: GenOrigin | undefined, place: number): string | undefined {
  const table = gen && sim.content.factions?.[gen.faction]?.arms;
  if (!gen || !table?.length) return undefined;
  const key = strHash(gen.faction);
  return table.find((e, k) => gen.depth >= e.minDanger && !!sim.content.items[e.item]?.hand
    && unit(gen.seed, key, place * 64 + k, 0xa4d5) < e.chance * Math.min(1, (gen.depth - e.minDanger + 1) / RAMP))?.item;
}

/** A new generated ship's armed crew (roles with a loadout) take their rolled arms; the rest keep the role's loadout (fetched from storage). */
export function armCrew(sim: Sim, shipId: number): void {
  const gen = shipById(sim, shipId)?.gen;
  if (!gen || isPlayers(sim, shipId)) return;
  let place = 0;
  for (const id of sim.world.query(CrewC, PositionC)) {
    if (shipIdOf(sim, sim.world.get(id, PositionC)) !== shipId || !sim.content.roles[sim.world.get(id, CrewC)?.role ?? '']?.loadout?.length) continue;
    const item = armsAtDanger(sim, gen, place++);
    if (item) sim.world.add(id, EquipC, { weapon: item });
  }
}
