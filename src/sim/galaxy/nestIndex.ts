import type { Sim } from '../sim';
import type { WreckSpec } from '../nests/defs';
import { nodeOwner } from './control';
import { bornNest, generatedNestStands } from './nestBorn';
import { SALT, derelictSpec, structureSeed } from './derelicts';
import type { Port } from './ports';
import { nodeOf } from './state';
import type { NestState, NodeData, WreckSeed } from './types';

/**
 * Where the rogue AI's nests are (#630; docs/plans/rogue-nests-630.md). Two kinds, one id space (`<node>#<structure>` or `<node>#w<seed>`):
 * - a generated nest: a derelict of the generated rogue territory (ports.ts makes it a `nest` port), standing finished from the start, if its
 *   hull takes the template (`nestFits`); otherwise it is a plain wreck and no port;
 * - a grown nest: a wreck a scout claimed (`GalaxyState.nests`), a port once it reaches the `nest` stage.
 * A generated nest gets a record only when something changes it (shut, or written back after a visit).
 */

export { structureNestId, bornNest, generatedNestStands } from './nestBorn';
export const wreckNestId = (node: string, seed: number): string => `${node}#w${seed}`;

/** The hull of a wreck seed (a battle wreck, galaxy/wrecks.ts): as `placeWrecks` ruins it. */
export const seedSpec = (w: WreckSeed): WreckSpec => ({ shipgen: w.shipgen, seed: w.seed, depth: w.depth, intensity: 0.6, cause: 'combat', infest: 'none', name: w.name });

/** The hull a generated derelict structure has: a nest's (another faction's wreck, robots moved in) or a plain derelict's (its node owner's). */
export function structureSpec(sim: Sim, node: NodeData, i: number): WreckSpec | null {
  return derelictSpec(sim, node, bornNest(sim, node, i), structureSeed(sim, node.id, i, SALT.derelict), nodeOwner(sim, node));
}

/** The port a grown nest is, at the `nest` stage. */
function nestPort(id: string, rec: NestState, owner: string): Port {
  return { id, node: rec.node, kind: 'nest', size: 1, owner, role: 'raider', trade: false };
}

/**
 * The node's ports with the nests settled: generated nest ports only where the nest stands (`generatedNestStands`), plus the grown nests
 * at the `nest` stage. `ports` is what ports.ts derives from the structures.
 */
export function withNests(sim: Sim, nodeId: string, ports: Port[]): Port[] {
  const node = nodeOf(sim, nodeId);
  const out = ports.filter((p) => p.kind !== 'nest' || (!!node && generatedNestStands(sim, node, Number(p.id.slice(p.id.indexOf('#') + 1)))));
  const owner = sim.content.nest?.faction;
  if (!owner) return out;
  for (const [id, rec] of Object.entries(sim.galaxy.nests)) {
    if (rec.node === nodeId && rec.stage === 'nest' && !out.some((p) => p.id === id)) out.push(nestPort(id, rec, owner));
  }
  return out;
}
