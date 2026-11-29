import { RogueNestC } from '../nests/components';
import { stepNest } from '../nests/live';
import type { Sim } from '../sim';
import { TICK_HZ } from '../time';

/**
 * Rogue nests in the player's node (#630; sim/nests/live.ts): once a second each claimed wreck plays its stage on (the party crosses, the
 * salvage order, the blueprints, the raise, the fuel supply). Before salvage, so an order it places is planned in the same tick.
 */
export function nestSystem(sim: Sim): void {
  if (sim.tick % TICK_HZ !== 0) return;
  for (const wreck of [...sim.world.query(RogueNestC)].sort((a, b) => a - b)) stepNest(sim, wreck);
}
