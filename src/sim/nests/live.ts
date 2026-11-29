import { addCombat } from '../combat/ships';
import { CombatC, ShipC, type Faction } from '../combat/components';
import { JobC, PositionC } from '../crew/components';
import { findJobAt } from '../crew/helpers';
import { destroyJob } from '../crew/jobEnd';
import { postModuleBuild } from '../modules/handlers';
import { placementError, removeModule } from '../modules/spawn';
import type { ScrapType } from '../registry';
import { spillScrap } from '../salvage/yield';
import { shipGrid, shipIdOf } from '../regions';
import { aiCores } from '../robots/core';
import { HackedC } from '../robots/components';
import { SalvageOrderC } from '../salvage/components';
import { placeSalvageOrder } from '../salvage/handlers';
import { hullSum } from '../combat/hull';
import type { Sim } from '../sim';
import { nestSide } from './claim';
import { RogueNestC, type RogueNest } from './components';
import { ablePartyOf, crossParty, relink } from './party';
import { nestPlan, stripped, type NestPlan } from './plan';
import { accessTile, footprintTiles } from '../modules/footprint';
import { ModuleC } from '../modules/components';
import { salvageJobs } from '../salvage/plan';
import { gridStock, partModule, partsStanding } from './stock';
import { supplyFuel } from './supply';

/**
 * The live nest (#630): a claimed wreck in the player's node plays its stage out tick by tick (`nestSystem`, once a second).
 * - scouted: the party crosses from its scout (party.ts); once one robot stands on the wreck, the party strips it.
 * - stripping: an ordinary salvage order of the rogue side (`SalvageOrder.side`) for the template's scrap types; the loot stays aboard as stock.
 *   When it is done the party builds.
 * - building: one blueprint at a time, the template's parts in order (`nestPlan`), paid in scrap from the stock. When the last stands, the
 *   wreck is raised: a rogue ship, active and immobile, its party run by its own core from then on (`raiseNest`).
 * - nest: a port: it refuels its side's ships in the node (`supplyFuel`); its fabricator makes the garrison (fabricatorSystem).
 * A party with nobody able left (its scout gone or its core down, the robots dead), a hacked nest core, or a nest wrecked again shuts it
 * (`shutNest`): the wreck is a plain wreck, and leaving writes that back to the galaxy.
 */
export function stepNest(sim: Sim, wreck: number): void {
  const n = sim.world.get(wreck, RogueNestC);
  const ship = sim.world.get(wreck, ShipC);
  if (!n || !ship || n.stage === 'shut') return;
  const plan = nestPlan(sim, n.wreck);
  if (!plan) return shutNest(sim, wreck, 'cleared');
  if (n.stage === 'nest') return tendNest(sim, wreck);
  if (ship.state !== 'wreck') return; // taken as a prize meanwhile: nothing more happens here
  crossParty(sim, n, wreck);
  const able = ablePartyOf(sim, n);
  if (able.length === 0) return shutNest(sim, wreck, 'cleared');
  const aboard = able.some((id) => shipOf(sim, id) === wreck);
  if (n.stage === 'scouted') {
    if (!aboard) return;
    n.stage = 'stripping';
    sim.events.emit({ type: 'nest.stage', ship: wreck, stage: n.stage });
  }
  refuelParty(sim, wreck, plan);
  if (n.stage === 'stripping') {
    // The order runs until the stock covers the template and the template's room is clear, or nothing of its types is left; then the party builds.
    if (!sim.world.has(wreck, SalvageOrderC)) placeSalvageOrder(sim, wreck, sim.content.nest?.strip ?? [], nestSide(sim));
    if (sim.world.has(wreck, SalvageOrderC) && !(covered(sim, wreck, plan) && roomClear(sim, wreck, plan))) return;
    endOrder(sim, wreck);
    n.stage = 'building';
    sim.events.emit({ type: 'nest.stage', ship: wreck, stage: n.stage });
  }
  build(sim, wreck, n, plan);
}

/** The stock on the wreck covers every item the parts still to stand need. */
function covered(sim: Sim, wreck: number, plan: NestPlan): boolean {
  return Object.entries(stillNeeded(sim, wreck, plan)).every(([item, n]) => gridStock(sim, wreck, item) >= n);
}

/** No module the party strips stands where a part of the template goes (its footprint and access tile). */
function roomClear(sim: Sim, wreck: number, plan: NestPlan): boolean {
  const grid = shipGrid(sim, wreck);
  if (!grid) return false;
  for (const p of plan.parts) {
    const def = sim.content.modules[p.def];
    if (!def) continue;
    const tiles = [...footprintTiles(def, grid.x0 + p.x, grid.y0 + p.y, p.rot)];
    const a = accessTile(def, grid.x0 + p.x, grid.y0 + p.y, p.rot);
    if (a) tiles.push(a);
    for (const t of tiles) {
      const m = sim.world.get(grid.get('module', t.x, t.y), ModuleC);
      if (m && stripped(sim, m.def)) return false;
    }
  }
  return true;
}

/** The party's salvage order ends (its open jobs go): the parts it builds next are not to be stripped again. */
function endOrder(sim: Sim, wreck: number): void {
  if (sim.world.get(wreck, SalvageOrderC)?.side !== nestSide(sim)) return;
  sim.world.remove(wreck, SalvageOrderC);
  for (const id of salvageJobs(sim, wreck)) destroyJob(sim, id);
}

/** Scrap the parts not yet standing still cost, by item. */
function stillNeeded(sim: Sim, wreck: number, plan: NestPlan): Record<string, number> {
  const out: Record<string, number> = {};
  const parts = sim.content.nest?.parts ?? [];
  for (let i = partsStanding(sim, wreck, plan); i < parts.length; i++) for (const q of parts[i]?.needs ?? []) out[q.item] = (out[q.item] ?? 0) + q.count;
  return out;
}

/** Before the nest stands, the wreck's stock keeps its side's ships lit (the scout above all), from what the parts do not need. */
function refuelParty(sim: Sim, wreck: number, plan: NestPlan): void {
  const supply = sim.content.nest?.refuels;
  if (supply) supplyFuel(sim, wreck, supply, { side: nestSide(sim), keep: stillNeeded(sim, wreck, plan)[supply.item] ?? 0 });
}

/** Post the next part's blueprint (one at a time), or raise the nest when every part stands. */
function build(sim: Sim, wreck: number, n: RogueNest, plan: NestPlan): void {
  const done = partsStanding(sim, wreck, plan);
  if (done >= plan.parts.length) return raiseNest(sim, wreck, n);
  const part = plan.parts[done] as NestPlan['parts'][number];
  const grid = shipGrid(sim, wreck);
  if (!grid) return;
  const x = grid.x0 + part.x, y = grid.y0 + part.y;
  if (findJobAt(sim, wreck, x, y)) return;
  if (placementError(sim, wreck, part.def, x, y, part.rot)) return; // something stands in the way: try again next second
  postModuleBuild(sim, wreck, part.def, x, y, part.rot, sim.content.nest?.parts[done]?.needs);
}

const shipOf = (sim: Sim, id: number): number => shipIdOf(sim, sim.world.get(id, PositionC));

/**
 * The template stands: the wreck becomes a rogue ship, active and immobile (as stations are), with combat state; its party answers to its own
 * core now (the hull's own cores come out), and the scout is free. Emits `nest.built`.
 */
export function raiseNest(sim: Sim, wreck: number, n: RogueNest): void {
  const ship = sim.world.get(wreck, ShipC);
  if (!ship) return;
  const side = nestSide(sim) as Faction;
  ship.faction = side;
  ship.state = 'active';
  ship.immobile = true;
  if (ship.gen) ship.gen.owner = sim.content.nest?.faction ?? side;
  delete ship.ruin;
  const grid = shipGrid(sim, wreck);
  if (grid) ship.hullMax = Math.max(ship.hullMax, hullSum(grid));
  if (!sim.world.has(wreck, CombatC)) addCombat(sim, wreck);
  endOrder(sim, wreck);
  dropHullCores(sim, wreck, n);
  for (const id of n.party) relink(sim, id, wreck);
  n.stage = 'nest';
  n.scout = 0;
  sim.events.emit({ type: 'nest.built', ship: wreck });
}

/** The hull's own AI cores come out as the nest stands (their scrap spilt): the template's core is the one the nest runs on, and the one to hack. */
function dropHullCores(sim: Sim, wreck: number, n: RogueNest): void {
  const plan = nestPlan(sim, n.wreck);
  const own = new Set(plan ? plan.parts.map((p) => partModule(sim, wreck, p)) : []);
  for (const id of aiCores(sim, wreck)) {
    const m = sim.world.get(id, ModuleC);
    if (!m || own.has(id)) continue;
    const def = sim.content.modules[m.def];
    removeModule(sim, id);
    spillScrap(sim, wreck, m.x, m.y, def?.scrap as ScrapType, def?.cost);
  }
}

/** A standing nest: refuel its side, and shut it once its core is hacked or it is a wreck again. */
function tendNest(sim: Sim, wreck: number): void {
  const ship = sim.world.get(wreck, ShipC);
  if (!ship) return;
  if (aiCores(sim, wreck).some((id) => sim.world.has(id, HackedC))) return shutNest(sim, wreck, 'hacked');
  if (ship.state === 'wreck' || ship.state === 'prize') return shutNest(sim, wreck, 'cleared');
  const supply = sim.content.nest?.refuels;
  if (supply) supplyFuel(sim, wreck, supply);
}

/** The nest is over: its order and blueprints go, and the stage says why (written back to the galaxy when the player leaves). */
export function shutNest(sim: Sim, wreck: number, why: 'hunted' | 'hacked' | 'cleared'): void {
  const n = sim.world.get(wreck, RogueNestC);
  if (!n || n.stage === 'shut') return;
  endOrder(sim, wreck);
  for (const id of [...sim.world.query(JobC)]) {
    const j = sim.world.get(id, JobC);
    if (j && j.kind === 'module' && shipIdOf(sim, j) === wreck && j.reservedBy === 0) destroyJob(sim, id);
  }
  n.stage = 'shut';
  n.shut = why;
  sim.events.emit({ type: 'nest.shut', ship: wreck, why });
}
