import { ItemStackC } from '../items/components';
import { takeFromStack } from '../items/stacks';
import { storageCount, storageTake } from '../items/storage';
import { storagesOn } from '../combat/ammo';
import { ModuleC } from '../modules/components';
import { shipGrid, shipIdAt } from '../regions';
import type { Sim } from '../sim';
import type { NestPlan } from './plan';

/**
 * A nest's stock and what of its template stands (#630). The stock is what lies on the wreck: loose stacks and anything in its storage, the
 * one answer the live stages, the fuel supply and the write-back to the galaxy all read.
 */

/** Units of `item` on a grid: loose stacks and storage modules. */
export function gridStock(sim: Sim, ship: number, item: string): number {
  let n = 0;
  for (const id of sim.world.query(ItemStackC)) {
    const s = sim.world.get(id, ItemStackC);
    if (s && s.item === item && shipIdAt(sim, s.x, s.y) === ship) n += s.count;
  }
  for (const id of storagesOn(sim, ship)) n += storageCount(sim, id, item);
  return n;
}

/** Take up to `count` units of `item` from a grid (loose stacks first, ascending ids, then storage). Returns how many it took. */
export function takeGridStock(sim: Sim, ship: number, item: string, count: number): number {
  let got = 0;
  for (const id of [...sim.world.query(ItemStackC)]) {
    if (got >= count) return got;
    const s = sim.world.get(id, ItemStackC);
    if (s && s.item === item && shipIdAt(sim, s.x, s.y) === ship) got += takeFromStack(sim, id, count - got);
  }
  for (const id of storagesOn(sim, ship)) {
    if (got >= count) break;
    got += storageTake(sim, id, item, count - got);
  }
  return got;
}

/** The nest's stock: scrap units on the wreck, summed over the items the template is paid in and the supply's item. */
export function nestStock(sim: Sim, ship: number, plan: NestPlan): number {
  const items = new Set([...Object.keys(plan.need), sim.content.nest?.refuels.item ?? '']);
  let n = 0;
  for (const item of items) if (item) n += gridStock(sim, ship, item);
  return n;
}

/** The module standing at a plan part's place on the wreck (its def, at its tile, with hp left), or 0. */
export function partModule(sim: Sim, ship: number, part: NestPlan['parts'][number]): number {
  const grid = shipGrid(sim, ship);
  if (!grid?.has('module')) return 0;
  const x = grid.x0 + part.x, y = grid.y0 + part.y;
  if (!grid.inBounds(x, y)) return 0;
  const id = grid.get('module', x, y);
  const m = sim.world.get(id, ModuleC);
  return m && m.def === part.def && m.x === x && m.y === y && m.hp > 0 ? id : 0;
}

/** How many of the template's parts stand, in build order (the first missing one stops the count). */
export function partsStanding(sim: Sim, ship: number, plan: NestPlan): number {
  let n = 0;
  for (const p of plan.parts) {
    if (!partModule(sim, ship, p)) break;
    n++;
  }
  return n;
}

/** Scrap gathered so far: the stock on the wreck plus what the standing parts cost (the galaxy's `NestState.stock`). */
export function gathered(sim: Sim, ship: number, plan: NestPlan): number {
  const parts = sim.content.nest?.parts ?? [];
  let spent = 0;
  for (let i = 0; i < partsStanding(sim, ship, plan); i++) for (const q of parts[i]?.needs ?? []) spent += q.count;
  return nestStock(sim, ship, plan) + spent;
}
