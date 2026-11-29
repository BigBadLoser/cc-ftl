import { asteroidParts, regions } from '../regions';
import type { Sim } from '../sim';
import { strHash, unit } from './hash';
import { SALT } from './derelicts';

/**
 * Where a node's structures go when they are made real (populate.ts, wrecks.ts, nestBind.ts): west to east, each SLOT_GAP east of everything.
 */

/** Tiles kept clear in the west of the node for the player's ship to deploy. */
export const WEST_MARGIN = 70;
/** Tiles of open space between one structure and the next. */
export const SLOT_GAP = 30;
const MID_Y = 60;

/** East edge (tile) of everything in the sector: ships, stations and asteroids. */
export function eastEdge(sim: Sim): number {
  let east = 0;
  for (const r of regions(sim)) east = Math.max(east, r.bbox.x + r.bbox.w);
  for (const p of asteroidParts(sim)) east = Math.max(east, p.x + p.w);
  return east;
}

/** Where the next structure goes: east of everything, centred on the mid line with a hashed offset. */
export function slot(sim: Sim, node: string, index: number): (w: number, h: number) => { x: number; y: number } {
  const x = Math.max(WEST_MARGIN, eastEdge(sim) + SLOT_GAP);
  return (_w, h) => ({ x, y: Math.max(4, Math.round(MID_Y - h / 2 + (unit(sim.seed, strHash(node), index, SALT.place) - 0.5) * 20)) });
}
