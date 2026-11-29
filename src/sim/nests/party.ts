import { CrewC, DeadC, DraftedC, PositionC, type Crew, type Position } from '../crew/components';
import { isSettled, isTileOccupied, origin } from '../crew/helpers';
import { createCrew } from '../crew/spawn';
import { findPath } from '../crew/pathfind';
import { EvaFloatC } from '../eva/components';
import { floatTicks, nearestExterior } from '../eva/shuttle';
import { suitDef } from '../eva/suit';
import { isTileWalkable } from '../modules/walk';
import { shipGrid, shipIdOf } from '../regions';
import { CoreLinkC, InertC } from '../robots/components';
import { haltCrew } from '../robots/halt';
import type { Sim } from '../sim';
import type { RogueNest } from './components';

/**
 * The party (#630): the robots a scout brings to a wreck. They ride aboard the scout, walk out onto its hull and float across to the wreck's
 * hull (an EVA drift, `EvaFloatC` 'out': robots breathe nothing, so no suit), then walk in and take the stripping and building jobs there.
 * Their AI core stays the scout's (`CoreLinkC`), so killing the scout or taking its core stops them.
 */

/** A party robot that can still act: alive and not inert. */
export const partyAble = (sim: Sim, id: number): boolean => sim.world.has(id, CrewC) && !sim.world.has(id, DeadC) && !sim.world.has(id, InertC);

/** Living, able members of the party. */
export const ablePartyOf = (sim: Sim, n: RogueNest): number[] => n.party.filter((id) => partyAble(sim, id));

/** A free walkable tile of a grid nearest (x, y) (Chebyshev rings up to `reach`), or null. */
export function freeTileNear(sim: Sim, ship: number, x: number, y: number, reach = 12): { x: number; y: number } | null {
  const grid = shipGrid(sim, ship);
  if (!grid?.has('struct')) return null;
  for (let r = 0; r <= reach; r++) {
    for (let ty = y - r; ty <= y + r; ty++) {
      for (let tx = x - r; tx <= x + r; tx++) {
        if (Math.max(Math.abs(tx - x), Math.abs(ty - y)) !== r) continue;
        if (grid.inBounds(tx, ty) && shipIdOf(sim, { x: tx, y: ty }) === ship && isTileWalkable(sim, grid, tx, ty) && !isTileOccupied(sim, ship, tx, ty)) return { x: tx, y: ty };
      }
    }
  }
  return null;
}

/** Robots of `roles` made on a grid near a tile, for the rogue AI (core-linked to that grid's ship). Returns their ids. */
export function makeRobots(sim: Sim, ship: number, roles: readonly string[], near: { x: number; y: number }): number[] {
  const out: number[] = [];
  for (const role of roles) {
    const at = freeTileNear(sim, ship, near.x, near.y);
    if (!at) break;
    const id = createCrew(sim, ship, role, at, { faction: 'rogue', rest: 100 });
    if (id) out.push(id);
  }
  return out;
}

/** Where the party leaves the scout and where it lands on the wreck: the nearest pair of hull tiles within an easy float, or null. */
export function crossing(sim: Sim, scout: number, wreck: number): { launch: { x: number; y: number }; land: { x: number; y: number } } | null {
  const sg = shipGrid(sim, scout);
  const wg = shipGrid(sim, wreck);
  if (!sg || !wg) return null;
  const centre = { x: wg.x0 + wg.width / 2, y: wg.y0 + wg.height / 2 };
  const reach = suitDef(sim).floatRange - 0.75;
  for (const launch of nearestExterior(sim, scout, centre, 6)) {
    const land = nearestExterior(sim, wreck, launch, 1)[0];
    if (land && land.d <= reach) return { launch: { x: launch.x, y: launch.y }, land: { x: land.x, y: land.y } };
  }
  return null;
}

/**
 * Move the party on: a robot still aboard the scout is sent to the launch tile (a draft order, walking the hull as robots do) and, once there,
 * floats across; one that has landed is let go to work. Robots already on the wreck, inert or dead are left alone.
 */
export function crossParty(sim: Sim, n: RogueNest, wreck: number): void {
  const route = n.scout ? crossing(sim, n.scout, wreck) : null;
  for (const id of ablePartyOf(sim, n)) {
    const pos = sim.world.get(id, PositionC);
    if (!pos || sim.world.has(id, EvaFloatC)) continue;
    const on = shipIdOf(sim, pos);
    if (on === wreck) {
      if (sim.world.has(id, DraftedC)) {
        sim.world.remove(id, DraftedC);
        (sim.world.get(id, CrewC) as Crew).activity = 'idle';
      }
      continue;
    }
    if (!route || on !== n.scout) continue;
    const at = origin(pos);
    if (at.x === route.launch.x && at.y === route.launch.y && isSettled(pos)) {
      float(sim, id, pos, route.launch, route.land);
      continue;
    }
    const d = sim.world.get(id, DraftedC);
    if (d?.target?.x === route.launch.x && d.target.y === route.launch.y) continue;
    if (!findPath(sim, n.scout, at, { x: route.launch.x, y: route.launch.y }, { suited: true })) continue;
    sim.world.add(id, DraftedC, { target: { ...route.launch } });
    (sim.world.get(id, CrewC) as Crew).activity = 'drafted';
  }
}

/** The drift itself: the robot stands on the landing tile at once and is drawn along the line from the launch tile while `ticks` run down. */
function float(sim: Sim, id: number, pos: Position, from: { x: number; y: number }, land: { x: number; y: number }): void {
  haltCrew(sim, id);
  Object.assign(pos, { x: land.x, y: land.y, toX: land.x, toY: land.y, progress: 0 });
  sim.world.add(id, DraftedC, { target: null });
  (sim.world.get(id, CrewC) as Crew).activity = 'drafted';
  const ticks = floatTicks(sim, Math.hypot(land.x - from.x, land.y - from.y));
  sim.world.add(id, EvaFloatC, { mode: 'out', vehicle: 0, sx: from.x + 0.5, sy: from.y + 0.5, ticks, total: ticks });
}

/**
 * A party already at work when the player arrives (the catch-up on drop): its robots stand on the wreck near `near`, linked to the scout.
 * Robots of the party still aboard the scout are moved across; with no party, one is made from `roles`.
 */
export function placeParty(sim: Sim, n: RogueNest, wreck: number, roles: readonly string[], near: { x: number; y: number }): void {
  const able = ablePartyOf(sim, n);
  if (able.length === 0) {
    const made = makeRobots(sim, wreck, roles, near);
    for (const id of made) relink(sim, id, n.scout || wreck);
    n.party.push(...made);
    return;
  }
  for (const id of able) {
    const pos = sim.world.get(id, PositionC);
    if (!pos || shipIdOf(sim, pos) === wreck) continue;
    const at = freeTileNear(sim, wreck, near.x, near.y);
    if (!at) continue;
    haltCrew(sim, id);
    sim.world.remove(id, EvaFloatC);
    sim.world.remove(id, DraftedC);
    Object.assign(pos, { x: at.x, y: at.y, toX: at.x, toY: at.y, progress: 0 });
    (sim.world.get(id, CrewC) as Crew).activity = 'idle';
  }
}

/** Tie a rogue robot to another ship's AI core (its party's scout, or the nest once its own core stands). */
export function relink(sim: Sim, robot: number, ship: number): void {
  const link = sim.world.get(robot, CoreLinkC);
  if (link) link.ship = ship;
}
