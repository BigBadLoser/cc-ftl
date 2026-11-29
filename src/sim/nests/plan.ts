import { planDerelict } from '../combat/derelict';
import type { ScrapType } from '../registry';
import { Rng } from '../rng';
import type { Sim } from '../sim';
import { placeOne } from '../shipgen/fit';
import { Layout, type PlacedModule } from '../shipgen/layout';
import { scrapItem, expectedYield } from '../salvage/yield';
import type { NestDef, WreckSpec } from './defs';

/**
 * The nest template's placement on a wreck (#630): the one answer of where each module of `NestDef.parts` stands, and whether the wreck can
 * be a nest at all. Pure and memoised per hull: the coarse tier asks it before a scout claims a wreck, the live tier posts its blueprints from
 * it, a return visit catches up from it, and a generated nest is stamped from it, so all four agree.
 *
 * The hull is the derelict `planDerelict` makes from the spec. The layout is that ruined template with the modules the party strips taken out
 * (`NestDef.strip`); the template goes in the biggest sound room that takes every part (rooms under `minRoom` floor tiles are not tried),
 * each module placed by the station generator's fitting rule (`shipgen/fit.ts` `placeOne`: hugging walls, door approaches and access
 * tiles kept, nothing cut off that was reachable). It is a nest hull only if stripping is expected to give at least what the parts cost.
 */
export interface NestPlan {
  /** The parts in build order, in template tiles (add the wreck grid's origin for sector tiles). */
  parts: PlacedModule[];
  /** Scrap the parts cost, by item. */
  need: Record<string, number>;
  /** Scrap stripping is expected to give, by item. */
  gives: Record<string, number>;
  /** The robot hooks of the ruin pass (template tiles): where a garrison stands. */
  spots: { x: number; y: number }[];
}

const MEMO_MAX = 512;
const memo = new WeakMap<object, Map<string, NestPlan | null>>();

export const wreckKey = (s: WreckSpec): string => `${s.shipgen}|${s.seed}|${s.depth}|${s.intensity.toFixed(4)}|${s.cause ?? ''}|${s.infest ?? ''}`;

/** The plan for a hull, or null when the template does not fit or the wreck would not give enough scrap. */
export function nestPlan(sim: Sim, spec: WreckSpec): NestPlan | null {
  const def = sim.content.nest;
  if (!def) return null;
  let m = memo.get(sim.content);
  if (!m) memo.set(sim.content, (m = new Map()));
  const key = wreckKey(spec);
  const hit = m.get(key);
  if (hit !== undefined) return hit;
  const plan = makePlan(sim, def, spec);
  m.set(key, plan);
  if (m.size > MEMO_MAX) m.delete(m.keys().next().value as string);
  return plan;
}

/** Can this hull be a nest (the template fits and the wreck pays for it)? */
export const nestFits = (sim: Sim, spec: WreckSpec): boolean => nestPlan(sim, spec) !== null;

/** True if the party strips a module of this def (it has a scrap type the template strips). */
export function stripped(sim: Sim, def: string, strip: readonly ScrapType[] = sim.content.nest?.strip ?? []): boolean {
  const scrap = sim.content.modules[def]?.scrap;
  return !!scrap && strip.includes(scrap);
}

function makePlan(sim: Sim, def: NestDef, spec: WreckSpec): NestPlan | null {
  const d = planDerelict(sim, { faction: spec.shipgen, seed: spec.seed, depth: spec.depth, intensity: spec.intensity, ...(spec.cause ? { cause: spec.cause } : {}), ...(spec.infest ? { infest: spec.infest } : {}) });
  if (typeof d === 'string') return null;
  const { template, meta } = d;
  const defs = sim.content.modules;
  const gives: Record<string, number> = {};
  const kept: PlacedModule[] = [];
  for (const t of template.modules ?? []) {
    if (stripped(sim, t.def, def.strip)) {
      const item = scrapItem(defs[t.def]?.scrap as ScrapType);
      gives[item] = (gives[item] ?? 0) + expectedYield(defs[t.def]?.cost);
    } else kept.push({ def: t.def, x: t.x, y: t.y, rot: t.rot ?? 0 });
  }
  const need: Record<string, number> = {};
  for (const p of def.parts) for (const q of p.needs) need[q.item] = (need[q.item] ?? 0) + q.count;
  if (Object.entries(need).some(([item, n]) => (gives[item] ?? 0) < n)) return null;
  const w = Math.max(1, ...template.rows.map((r) => r.length));
  const roomOf = new Int16Array(w * template.rows.length).fill(-1);
  for (const r of meta.rooms) for (const i of r.tiles) roomOf[i] = r.id;
  const rooms = meta.rooms.filter((r) => r.air !== 'vacuum').sort((a, b) => b.tiles.length - a.tiles.length || a.id - b.id);
  const spots = meta.hooks.filter((h) => h.kind === 'robotSpawn').map((h) => ({ x: h.x, y: h.y }));
  for (const room of rooms) {
    const lay = new Layout(template.rows, roomOf, [], defs);
    for (const k of kept) if (defs[k.def]) lay.push(k);
    if (lay.roomTiles(room.id).length < def.minRoom) continue;
    const base = lay.unreached();
    const rng = new Rng(spec.seed ^ 0x6e57);
    const parts: PlacedModule[] = [];
    for (const p of def.parts) {
      const pm = placeOne(lay, rng, p.def, [room.id], { sealed: true, ok: () => lay.unreached() <= base });
      if (!pm) break;
      parts.push(pm);
    }
    if (parts.length === def.parts.length) return { parts, need, gives, spots };
  }
  return null;
}
