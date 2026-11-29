/**
 * The rogue nests' spread on the coarse tier (#630), measured on a fixed patch of generated map (no node live): shared by the slow guard and the
 * soak band. Counts records by stage at the end, and checks the per-sector cap after every tick.
 */
import { stepCoarse } from '../../../src/sim/galaxy/coarse';
import { bornNest, structureNestId } from '../../../src/sim/galaxy/nestIndex';
import { stepNests } from '../../../src/sim/galaxy/nests';
import { ensureChunk, galaxyIndex, nodeOf } from '../../../src/sim/galaxy/state';
import { COARSE_TURNS } from '../../../src/sim/galaxy/tuningCoarse';
import { NEST_CAP } from '../../../src/sim/galaxy/tuningNests';
import { newGame } from '../../../src/sim/newGame';
import type { Sim } from '../../../src/sim/sim';
import { content } from '../../../src/content';

export interface Spread {
  claimed: number;
  grown: number;
  hunted: number;
  /** Sector-ticks where scouts' claims pushed a sector past NEST_CAP (generated nests count toward it, but a sector born over it is no breach on its own). */
  over: number;
  ms: number;
}

/** Sectors where claims (records not shut) and generated nests together pass the cap, the claims being part of it. */
function overCap(sim: Sim): number {
  const claims = new Map<string, number>(), born = new Map<string, number>();
  const add = (m: Map<string, number>, node: string): void => {
    const s = nodeOf(sim, node)?.sector;
    if (s) m.set(s, (m.get(s) ?? 0) + 1);
  };
  for (const r of Object.values(sim.galaxy.nests)) if (r.stage !== 'shut') add(claims, r.node);
  for (const [id, node] of galaxyIndex(sim.galaxy).nodes) node.structures.forEach((_, i) => {
    if (bornNest(sim, node, i) && !sim.galaxy.nests[structureNestId(id, i)]) add(born, id);
  });
  return [...claims].filter(([s, n]) => n + (born.get(s) ?? 0) > NEST_CAP).length;
}

export function nestSpread(seed: number, ticks: number, ring = 3): Spread {
  const sim = newGame(seed, content);
  for (let cy = -ring; cy <= ring; cy++) for (let cx = -ring; cx <= ring; cx++) ensureChunk(sim, cx, cy);
  let over = 0;
  const t0 = performance.now();
  for (let k = 1; k <= ticks; k++) {
    sim.galaxy.turn = k * COARSE_TURNS;
    stepCoarse(sim, sim.galaxy.turn);
    stepNests(sim, sim.galaxy.turn);
    over += overCap(sim);
  }
  const recs = Object.values(sim.galaxy.nests);
  return {
    claimed: recs.length,
    grown: recs.filter((r) => r.stage === 'nest').length,
    hunted: recs.filter((r) => r.shut === 'hunted').length,
    over,
    ms: performance.now() - t0,
  };
}

