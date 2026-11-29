import { describe, expect, it } from 'vitest';
import { cachedScenario } from '../../test/support/scenario';
import { cachedWorld } from '../../test/support/world';
import { ShipC } from '../sim/combat/components';
import { PositionC } from '../sim/crew/components';
import { sectorNeighbours } from '../sim/galaxy/control';
import { bindNests, liveNest, populateNestHull, unbindNests } from '../sim/galaxy/nestBind';
import { huntersAround, stepNests } from '../sim/galaxy/nests';
import { wreckNestId } from '../sim/galaxy/nestIndex';
import { portsAt } from '../sim/galaxy/portIndex';
import { populateDerelict } from '../sim/galaxy/populateSpawn';
import { scoutContact } from '../sim/galaxy/roster';
import { slot } from '../sim/galaxy/slot';
import { ensureChunk, ensureChunkOf, galaxyIndex, nodeOf } from '../sim/galaxy/state';
import { COARSE_TURNS } from '../sim/galaxy/tuningCoarse';
import type { NestState } from '../sim/galaxy/types';
import type { WreckSpec } from '../sim/nests/defs';
import { RogueNestC } from '../sim/nests/components';
import { nestFits, nestPlan } from '../sim/nests/plan';
import { gathered, partsStanding } from '../sim/nests/stock';
import { newGame } from '../sim/newGame';
import { shipIdOf } from '../sim/regions';
import type { Sim } from '../sim/sim';
import { content } from '.';

/** A galaxy with the chunks around the start generated, no node live (the coarse tier's own ground). */
const world = (): Sim => cachedWorld('nests.world', () => {
  const sim = newGame(1, content);
  for (let cy = -2; cy <= 2; cy++) for (let cx = -2; cx <= 2; cx++) ensureChunk(sim, cx, cy);
  return sim;
});
const need = (sim: Sim): number => sim.content.nest!.parts.reduce((n, p) => n + p.needs.reduce((m, q) => m + q.count, 0), 0);
/** The first navy hull from `seed` on that takes the template. */
function fitting(sim: Sim, seed: number, depth = 2): WreckSpec {
  for (let s = seed; ; s++) {
    const spec: WreckSpec = { shipgen: 'faction.navy', seed: s, depth, intensity: 0.6, cause: 'combat', infest: 'none', name: `Hulk ${s}` };
    if (nestFits(sim, spec)) return spec;
  }
}
/** A node away from the player whose sector `hunters` (true) or no hunter (false) borders. */
function nodeWhere(sim: Sim, hunters: boolean): string {
  const id = [...galaxyIndex(sim.galaxy).nodes.keys()].sort().find((n) => n !== sim.galaxy.current && !sim.galaxy.nodes[n]?.populated && (huntersAround(sim, n) > 0) === hunters);
  return id as string;
}
function claim(sim: Sim, node: string, spec: WreckSpec): string {
  const id = wreckNestId(node, spec.seed);
  sim.galaxy.nests[id] = { node, wreck: spec, stage: 'scouted', since: 0, stock: 0, built: 0, scout: scoutContact(sim, 'rogue', spec.depth, [1])! };
  return id;
}
const tick = (sim: Sim, k: number): void => {
  sim.galaxy.turn = k * COARSE_TURNS;
  stepNests(sim, sim.galaxy.turn);
};

describe('rogue nests on the coarse tick (#630)', () => {
  it('a claim strips, builds and stands as a nest, a rogue port from then on', () => {
    const sim = world();
    const node = nodeWhere(sim, false);
    const id = claim(sim, node, fitting(sim, 1));
    const rec = sim.galaxy.nests[id] as NestState;
    const seen: string[] = [];
    for (let k = 1; k <= 8 && rec.stage !== 'nest'; k++) {
      expect(portsAt(sim, node).some((p) => p.id === id)).toBe(false);
      tick(sim, k);
      seen.push(`${rec.stage}:${rec.stock}:${rec.built}`);
    }
    const n = need(sim), parts = sim.content.nest!.parts.length;
    expect(seen).toEqual(['stripping:0:0', `stripping:${Math.ceil(n / 2)}:0`, `building:${n}:0`, `building:${n}:2`, `building:${n}:4`, `nest:${n}:${parts}`]);
    expect(rec.scout).toBeUndefined();
    const port = portsAt(sim, node).find((p) => p.id === id);
    expect(port).toMatchObject({ kind: 'nest', owner: 'rogue' });
    expect(sim.galaxy.news.some((x) => x.kind === 'nestBuilt' && x.node === node)).toBe(true);
  });

  it('factions at war with the rogue AI clear claims near their sectors: the record shuts as hunted, with the news', () => {
    const sim = world();
    const node = nodeWhere(sim, true);
    const id = claim(sim, node, fitting(sim, 1));
    const rec: NestState = Object.assign(sim.galaxy.nests[id]!, { stage: 'nest' as NestState['stage'] });
    for (let k = 1; k <= 200 && rec.stage !== 'shut'; k++) tick(sim, k);
    expect([rec.stage, rec.shut]).toEqual(['shut', 'hunted']);
    expect(portsAt(sim, node).some((p) => p.id === id)).toBe(false);
    expect(sim.galaxy.news.some((x) => x.kind === 'nestCleared' && x.node === node)).toBe(true);
  });

  it("a nest in reach sends a scout to a wreck in the player's node live: it arrives through the arrivals path and its party boards", () => {
    const sim = cachedScenario('start', { seed: 1, params: { populate: true } }).sim;
    const here = sim.galaxy.current;
    const sector = nodeOf(sim, here)!.sector;
    const index = galaxyIndex(sim.galaxy);
    // A grown nest next door puts this sector in reach.
    const next = (sectorNeighbours(index).get(sector) ?? [])[0] as string;
    const away = index.sectors.get(next)!.nodes[0] as string;
    sim.galaxy.nests[`${away}#w0`] = { node: away, wreck: fitting(sim, 1), stage: 'nest', since: 0, stock: 0, built: 0 };
    const spec = fitting(sim, 1, Math.max(1, nodeOf(sim, here)!.danger));
    const wreck = populateDerelict(sim, spec, slot(sim, here, 300))!;
    let k = 1;
    for (; k <= 60 && !sim.world.has(wreck, RogueNestC); k++) {
      sim.events.drain();
      tick(sim, k);
    }
    const n = sim.world.get(wreck, RogueNestC)!;
    expect(n?.stage).toBe('scouted');
    const arrived = sim.events.drain().find((e) => e.type === 'ship.arrived' && e.reason === 'scout');
    expect(arrived).toMatchObject({ ship: n.scout, faction: 'rogue', node: here });
    expect(sim.galaxy.nests[wreckNestId(here, spec.seed)]?.stage).toBe('scouted');
    expect(n.party.every((id) => shipIdOf(sim, sim.world.get(id, PositionC)) === n.scout)).toBe(true);
  });

  it('dropping in catches a battle-wreck claim up (placed, its scout back, parts standing), and leaving writes the same back', () => {
    const sim = cachedScenario('start', { seed: 1, params: { populate: true } }).sim;
    const here = sim.galaxy.current;
    const spec = fitting(sim, 1, Math.max(1, nodeOf(sim, here)!.danger));
    const id = claim(sim, here, spec);
    Object.assign(sim.galaxy.nests[id]!, { stage: 'building', stock: need(sim), built: 2 });
    bindNests(sim);
    const wreck = liveNest(sim, id);
    const n = sim.world.get(wreck, RogueNestC)!;
    const plan = nestPlan(sim, spec)!;
    expect(n.stage).toBe('building');
    expect(partsStanding(sim, wreck, plan)).toBe(2);
    expect(sim.world.get(n.scout, ShipC)).toMatchObject({ state: 'active', faction: 'rogue' });
    expect(n.party.every((r) => shipIdOf(sim, sim.world.get(r, PositionC)) === wreck)).toBe(true);
    const stock = gathered(sim, wreck, plan);
    unbindNests(sim);
    expect(sim.galaxy.nests[id]).toMatchObject({ stage: 'building', built: 2, stock, scout: { ship: n.scout } });
  });

  it('a record shut while the player was away makes its live nest fall when they come back', () => {
    const sim = cachedScenario('nest', { seed: 3, params: { stage: 'nest' } }).sim;
    const wreck = sim.world.query(RogueNestC)[0]!;
    const n = sim.world.get(wreck, RogueNestC)!;
    unbindNests(sim);
    Object.assign(sim.galaxy.nests[n.id]!, { stage: 'shut', shut: 'hunted' });
    bindNests(sim);
    expect([n.stage, n.shut]).toEqual(['shut', 'hunted']);
    expect(sim.world.get(wreck, ShipC)?.state).toBe('wreck');
  });
});

describe('generated nests (#630)', () => {
  // Seed 1's rogue territory at s.-15.4: n0's derelict takes the template, n4's does not.
  const born = (): { sim: Sim; node: (id: string) => NonNullable<ReturnType<typeof nodeOf>> } => {
    const sim = cachedScenario('start', { seed: 1, params: { populate: true } }).sim;
    ensureChunkOf(sim, 's.-15.4.n0');
    return { sim, node: (id) => nodeOf(sim, id)! };
  };

  it('a derelict of rogue territory whose hull takes the template stands finished: raised, garrisoned, a nest port', () => {
    const { sim, node } = born();
    expect(populateNestHull(sim, node('s.-15.4.n0'), 0, true, slot(sim, sim.galaxy.current, 300))).toBe(true);
    const wreck = liveNest(sim, 's.-15.4.n0#0');
    const n = sim.world.get(wreck, RogueNestC)!;
    expect(n.stage).toBe('nest');
    expect(sim.world.get(wreck, ShipC)).toMatchObject({ state: 'active', faction: 'rogue', immobile: true });
    expect(partsStanding(sim, wreck, nestPlan(sim, n.wreck)!)).toBe(sim.content.nest!.parts.length);
    expect(n.party.length).toBe(sim.content.nest!.garrison.length);
    expect(n.party.every((r) => shipIdOf(sim, sim.world.get(r, PositionC)) === wreck)).toBe(true);
    expect(portsAt(sim, 's.-15.4.n0').some((p) => p.kind === 'nest')).toBe(true);
  });

  it('one whose hull does not take it stays a plain wreck, and is no port', () => {
    const { sim, node } = born();
    expect(populateNestHull(sim, node('s.-15.4.n4'), 0, true, slot(sim, sim.galaxy.current, 300))).toBe(true);
    expect(liveNest(sim, 's.-15.4.n4#0')).toBe(0);
    expect(portsAt(sim, 's.-15.4.n4').some((p) => p.kind === 'nest')).toBe(false);
  });
});
