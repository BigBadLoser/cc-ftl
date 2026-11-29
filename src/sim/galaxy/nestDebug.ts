import type { NestStage, WreckSpec } from '../nests/defs';
import { nestFits } from '../nests/plan';
import { catchUp } from '../nests/stand';
import type { Sim } from '../sim';
import { strHash } from './hash';
import { claimLive } from './nestBind';
import { wreckNestId } from './nestIndex';
import { slot } from './slot';
import { populateDerelict } from './populateSpawn';
import { currentNode } from './state';

/**
 * A rogue nest at work in the player's node, for the `nest` scenario and tests (#630): a navy battle wreck (the first seed from `seed` whose
 * hull takes the template) east of everything, claimed now (its scout arrives beside it, the party aboard), then brought on to `stage`
 * at once (the party already on the wreck; half the stock stripped; two parts standing; or the nest raised). Returns the wreck, or 0.
 */
export function stageNest(sim: Sim, stage: Exclude<NestStage, 'shut'>, seed = 1): number {
  const node = currentNode(sim);
  if (!node || !sim.content.nest) return 0;
  let spec: WreckSpec | null = null;
  for (let s = seed; s < seed + 40 && !spec; s++) {
    const c: WreckSpec = { shipgen: 'faction.navy', seed: s, depth: Math.max(1, node.danger), intensity: 0.6, cause: 'combat', infest: 'none' };
    if (nestFits(sim, c)) spec = c;
  }
  if (!spec) return 0;
  const wreck = populateDerelict(sim, spec, slot(sim, node.id, 300));
  if (!wreck || !claimLive(sim, wreck, wreckNestId(node.id, spec.seed), spec, [strHash(node.id), spec.seed, 0x6e57], sim.galaxy.turn)) return 0;
  const need = sim.content.nest.parts.reduce((n, p) => n + p.needs.reduce((m, q) => m + q.count, 0), 0);
  if (stage === 'stripping') catchUp(sim, wreck, 'stripping', Math.ceil(need / 2), 0);
  if (stage === 'building') catchUp(sim, wreck, 'building', Infinity, 2);
  if (stage === 'nest') catchUp(sim, wreck, 'nest', Infinity, Infinity);
  return wreck;
}
