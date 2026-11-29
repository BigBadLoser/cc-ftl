import type { Job } from '../crew/components';
import { shipIdOf } from '../regions';
import type { Sim } from '../sim';
import { sideOf, type Side } from '../side';
import { RogueNestC } from './components';

/** The side the rogue AI's robots are on (its galaxy faction's combat side). */
export function nestSide(sim: Sim): Side {
  const f = sim.content.nest?.faction ?? 'rogue';
  return sim.content.galaxy?.factions[f]?.combatFaction ?? f;
}

/**
 * The side whose crew work a wreck's jobs, or null for anyone (#630): a wreck a rogue party is stripping or building on is the party's
 * while it works there. The one answer `jobFits` and the salvage order read, so the player's crew never pick up the party's jobs and the
 * player cannot order the wreck stripped from under it.
 */
export function claimedBy(sim: Sim, ship: number): Side | null {
  const n = ship ? sim.world.get(ship, RogueNestC) : undefined;
  return n && (n.stage === 'scouted' || n.stage === 'stripping' || n.stage === 'building') ? nestSide(sim) : null;
}

/** May this crew member take a job on the job's grid, as far as a claim goes? */
export function claimFits(sim: Sim, crew: number, job: Job): boolean {
  const claim = claimedBy(sim, shipIdOf(sim, job));
  return !claim || sideOf(sim, crew) === claim;
}
