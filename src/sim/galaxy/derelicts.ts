import type { Sim } from '../sim';
import type { WreckSpec } from '../nests/defs';
import { hash32, strHash, unit } from './hash';
import { pickWeighted } from './sector';
import type { NodeData } from './types';

/**
 * The hulls of a node's generated derelicts (a low module: populating, the nest index and the coarse tier all read it, and it reads no ports).
 */

/** Salts of the structure seeds (populatePlan.ts). */
export const SALT = { place: 81, station: 91, field: 92, outpost: 93, derelict: 94, dug: 95, cargo: 96 } as const;

export const structureSeed = (sim: Sim, node: string, index: number, salt: number): number => hash32(sim.seed, strHash(node), index, salt);

/** How ruined a nest's hull is: a fair wreck, so the template has a sound room to stand in. */
const NEST_HULL_INTENSITY = 0.5;

/**
 * The generator faction (`faction.*`) a derelict was built by: the node's own faction's ships, else any non-rogue faction's, picked by hash. A nest's hull
 * (`scavenged`) is always another faction's: the rogue AI builds its nests in the wrecks it feeds on.
 */
export function derelictShipgen(sim: Sim, owner: string | null, seed: number, scavenged = false): string | null {
  const factions = sim.content.galaxy?.factions ?? {};
  const here = scavenged ? null : owner;
  const own = here ? factions[here]?.ships : undefined;
  const pool = own?.length
    ? own
    : Object.keys(factions).sort().filter((id) => factions[id]?.kind !== 'rogue').flatMap((id) => factions[id]?.ships ?? []);
  return pickWeighted(pool, unit(seed, 83));
}

/**
 * The hull of a generated derelict: the one answer populating, the nest index and the coarse tier share. A nest's is another faction's wreck the
 * robots moved into; a plain one is its node owner's (`owner`, control.ts `nodeOwner`, which a nest does not need).
 */
export function derelictSpec(sim: Sim, node: NodeData, nest: boolean, seed: number, owner: string | null = null): WreckSpec | null {
  const shipgen = derelictShipgen(sim, owner, seed, nest);
  if (!shipgen) return null;
  if (nest) return { shipgen, seed, depth: node.danger, intensity: NEST_HULL_INTENSITY, cause: 'combat', infest: 'robot' };
  return { shipgen, seed, depth: node.danger, intensity: 0.3 + 0.45 * unit(seed, 84), cause: unit(seed, 85) < 0.5 ? 'combat' : 'decay' };
}

