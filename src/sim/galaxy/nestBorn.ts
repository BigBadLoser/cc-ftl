import type { Sim } from '../sim';
import { nestFits } from '../nests/plan';
import { SALT, derelictSpec, structureSeed } from './derelicts';
import type { NodeData } from './types';

/**
 * Generated nests (#630): which derelicts of the generated rogue territory stand as nests. A low module (no ports, no control), so the fleet roster
 * can ask it while a chunk is made.
 */

export const structureNestId = (node: string, i: number): string => `${node}#${i}`;

/** True when the structure is a derelict of the generated rogue territory: a nest by birth if its hull fits. */
export function bornNest(sim: Sim, node: NodeData, i: number): boolean {
  const s = node.structures[i];
  const g = sim.content.galaxy;
  return !!s && g?.structures[s.def]?.kind === 'derelict' && !!node.genFaction && g.factions[node.genFaction]?.kind === 'rogue';
}

/** A generated nest that stands: born one, its hull takes the template, and nothing has shut it. */
export function generatedNestStands(sim: Sim, node: NodeData, i: number): boolean {
  if (!bornNest(sim, node, i)) return false;
  if (sim.galaxy.nests[structureNestId(node.id, i)]?.stage === 'shut') return false;
  const spec = derelictSpec(sim, node, true, structureSeed(sim, node.id, i, SALT.derelict));
  return !!spec && nestFits(sim, spec);
}

