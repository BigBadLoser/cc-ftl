import { ModuleC } from '../modules/components';
import { placementError, removeModule, spawnModule } from '../modules/spawn';
import { shipGrid, shipIdOf } from '../regions';
import type { ScrapType } from '../registry';
import { spillScrap } from '../salvage/yield';
import type { Sim } from '../sim';
import type { NestStage, WreckSpec } from './defs';
import { RogueNestC, type RogueNest } from './components';
import { makeRobots, placeParty } from './party';
import { nestPlan, stripped, type NestPlan } from './plan';
import { gathered, partModule, partsStanding, takeGridStock } from './stock';
import { raiseNest } from './live';

/**
 * Progress made at once (#630): what the coarse tier did while the player was away, applied to the wreck when they come back (galaxy/nestBind.ts),
 * and a generated nest made as it stands (populate.ts). The same plan, stock and parts as the live stages, so a nest looks and works the same
 * however it got there.
 */

const ORDER: readonly NestStage[] = ['scouted', 'stripping', 'building', 'nest'];
export const stageRank = (s: NestStage): number => (s === 'shut' ? -1 : ORDER.indexOf(s));

/** Strip modules of the template's scrap types at once, nearest the template's room first, until `gathered` reaches `upTo` (Infinity: all). */
export function stripNow(sim: Sim, wreck: number, plan: NestPlan, upTo: number): void {
  const grid = shipGrid(sim, wreck);
  if (!grid) return;
  const first = plan.parts[0];
  const cx = grid.x0 + (first?.x ?? 0), cy = grid.y0 + (first?.y ?? 0);
  const mods = sim.world.query(ModuleC).filter((id) => {
    const m = sim.world.get(id, ModuleC);
    return !!m && shipIdOf(sim, m) === wreck && stripped(sim, m.def);
  }).map((id) => ({ id, m: sim.world.get(id, ModuleC)! })).sort((a, b) => Math.hypot(a.m.x - cx, a.m.y - cy) - Math.hypot(b.m.x - cx, b.m.y - cy) || a.id - b.id);
  for (const { id, m } of mods) {
    if (gathered(sim, wreck, plan) >= upTo) return;
    const def = sim.content.modules[m.def];
    removeModule(sim, id);
    spillScrap(sim, wreck, m.x, m.y, def?.scrap as ScrapType, def?.cost);
  }
}

/** Stand the template's parts at once up to `upTo` (in order), paying their scrap from the stock where it lies. Stops at a part that cannot be placed. */
export function standParts(sim: Sim, wreck: number, plan: NestPlan, upTo: number): void {
  const grid = shipGrid(sim, wreck);
  const parts = sim.content.nest?.parts ?? [];
  if (!grid) return;
  for (let i = partsStanding(sim, wreck, plan); i < Math.min(upTo, plan.parts.length); i++) {
    const p = plan.parts[i] as NestPlan['parts'][number];
    if (partModule(sim, wreck, p)) continue;
    const x = grid.x0 + p.x, y = grid.y0 + p.y;
    if (placementError(sim, wreck, p.def, x, y, p.rot)) return;
    for (const q of parts[i]?.needs ?? []) takeGridStock(sim, wreck, q.item, q.count);
    spawnModule(sim, p.def, x, y, p.rot);
  }
}

/** Tag a wreck as a claimed nest (the live component), at a stage. */
export function tagNest(sim: Sim, wreck: number, id: string, spec: WreckSpec, stage: NestStage, scout = 0): RogueNest {
  const n: RogueNest = { id, wreck: { ...spec }, stage, scout, party: [] };
  sim.world.add(wreck, RogueNestC, n);
  return n;
}

/** The garrison of a standing nest: robots at the ruin pass's robot spots (or by its core), tied to its core. */
function garrison(sim: Sim, wreck: number, n: RogueNest, plan: NestPlan): void {
  const grid = shipGrid(sim, wreck);
  const roles = sim.content.nest?.garrison ?? [];
  if (!grid) return;
  const spots = plan.spots.length ? plan.spots : plan.parts.slice(0, 1).map((p) => ({ x: p.x, y: p.y }));
  roles.forEach((role, i) => {
    const s = spots[i % Math.max(1, spots.length)];
    if (s) n.party.push(...makeRobots(sim, wreck, [role], { x: grid.x0 + s.x, y: grid.y0 + s.y }));
  });
}

/**
 * Bring a tagged wreck up to a stage and progress at once: the party aboard (placed: it was at work when the player arrived), the stock
 * stripped, the parts built, and a nest raised with its garrison. `stock` and `built` are the galaxy record's numbers.
 */
export function catchUp(sim: Sim, wreck: number, to: NestStage, stock: number, built: number): void {
  const n = sim.world.get(wreck, RogueNestC);
  const plan = n && nestPlan(sim, n.wreck);
  if (!n || !plan || n.stage === 'shut' || n.stage === 'nest') return;
  const party = sim.content.nest?.party ?? [];
  const spot = plan.spots[0] ?? plan.parts[0];
  const grid = shipGrid(sim, wreck);
  if (stageRank(to) >= stageRank('stripping') && grid && spot) placeParty(sim, n, wreck, party, { x: grid.x0 + spot.x, y: grid.y0 + spot.y });
  stripNow(sim, wreck, plan, stageRank(to) >= stageRank('building') ? Infinity : stock);
  if (stageRank(to) >= stageRank('building')) standParts(sim, wreck, plan, to === 'nest' ? plan.parts.length : built);
  if (stageRank(to) > stageRank(n.stage)) n.stage = to === 'nest' ? 'building' : to;
  if (to === 'nest' && partsStanding(sim, wreck, plan) >= plan.parts.length) {
    if (n.party.length === 0) garrison(sim, wreck, n, plan);
    raiseNest(sim, wreck, n);
  }
}
