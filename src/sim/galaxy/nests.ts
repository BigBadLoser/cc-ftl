import { ShipC } from '../combat/components';
import type { WreckSpec } from '../nests/defs';
import { RogueNestC } from '../nests/components';
import { nestFits } from '../nests/plan';
import { SalvageOrderC } from '../salvage/components';
import type { Sim } from '../sim';
import { sectorNeighbours, sectorOwners, simulatedSectors } from './control';
import { handOver } from './flip';
import { strHash, unit } from './hash';
import { claimLive } from './nestBind';
import { bornNest, seedSpec, structureNestId, structureSpec, wreckNestId } from './nestIndex';
import { report } from './news';
import { portsAt } from './portIndex';
import type { Port } from './ports';
import { atWar } from './relations';
import { scoutContact } from './roster';
import { galaxyIndex, nodeOf, type GalaxyIndex } from './state';
import { COARSE_TURNS } from './tuningCoarse';
import { BUILD_PER_TICK, CLAIM_CHANCE, FIT_TRIES, HUNT_MAX, HUNT_PER_SECTOR, NEST_CAP, SCOUTS_PER_TICK, STRIP_SHARE } from './tuningNests';
import type { NestState } from './types';

/**
 * The rogue AI's nests on the coarse tick (#630; docs/plans/rogue-nests-630.md), every COARSE_TURNS turns after the borders (coarse.ts). Over the
 * simulated area, all rolls hashes of (seed, nest or wreck id, tick):
 * 1. advance: each claim strips (STRIP_SHARE of the template's scrap a tick), then builds (BUILD_PER_TICK parts), then stands as a nest: a port
 *    (nestIndex.ts `withNests`), which owes its roster from then on (flip.ts `handOver`);
 * 2. hunt: the factions at war with it that field patrols clear a claim or nest near their sectors (HUNT_PER_SECTOR each, up to HUNT_MAX);
 * 3. scout: wrecks in rogue sectors, in sectors bordering them and next to a grown nest draw scouts (CLAIM_CHANCE each, at most SCOUTS_PER_TICK a
 *    tick and NEST_CAP a sector), if their hull takes the template. A wreck in the player's node is claimed live: its scout arrives (nestBind.ts).
 * The player's node is the live tier's: its claims are skipped here, and only the live claim reaches it.
 */
export function stepNests(sim: Sim, turn: number): void {
  const def = sim.content.nest;
  if (turn === 0 || turn % COARSE_TURNS !== 0 || !def || !sim.content.galaxy) return;
  const tick = turn / COARSE_TURNS;
  for (const id of Object.keys(sim.galaxy.nests).sort()) {
    const rec = sim.galaxy.nests[id] as NestState;
    if (rec.stage === 'shut' || rec.node === sim.galaxy.current) continue;
    if (hunted(sim, id, rec, tick)) setStage(sim, id, rec, 'shut', turn, 'hunted');
    else advance(sim, id, rec, turn);
  }
  scout(sim, turn, tick);
}

/** The scrap the whole template costs. */
const needOf = (sim: Sim): number => (sim.content.nest?.parts ?? []).reduce((n, p) => n + p.needs.reduce((m, q) => m + q.count, 0), 0);

function advance(sim: Sim, id: string, rec: NestState, turn: number): void {
  const need = needOf(sim);
  const parts = sim.content.nest?.parts.length ?? 0;
  if (rec.stage === 'scouted') return setStage(sim, id, rec, 'stripping', turn);
  if (rec.stage === 'stripping') {
    rec.stock = Math.min(need, rec.stock + Math.ceil(need * STRIP_SHARE));
    if (rec.stock >= need) setStage(sim, id, rec, 'building', turn);
    return;
  }
  if (rec.stage === 'building') {
    rec.built = Math.min(parts, rec.built + BUILD_PER_TICK);
    if (rec.built >= parts) setStage(sim, id, rec, 'nest', turn);
  }
}

/** Move a record to a stage; a nest standing up or falling changes the node's ports (fleets, roster). */
function setStage(sim: Sim, id: string, rec: NestState, to: NestState['stage'], turn: number, why?: NestState['shut']): void {
  const ports = (): Map<string, Port> => new Map(portsAt(sim, rec.node).filter((p) => p.id === id).map((p) => [p.id, p]));
  const before = ports();
  const was = rec.stage;
  rec.stage = to;
  rec.since = turn;
  if (why) rec.shut = why;
  if (to === 'nest' || to === 'shut') delete rec.scout;
  handOver(sim, before, ports(), turn);
  const faction = sim.content.nest?.faction ?? 'rogue';
  const who = rec.wreck.name ?? 'a wreck';
  if (to === 'nest') report(sim, { kind: 'nestBuilt', node: rec.node, who, faction }, turn);
  if (to === 'shut' && why === 'hunted') report(sim, { kind: 'nestCleared', node: rec.node, who, faction, foeFaction: hunterNear(sim, rec.node) ?? faction }, turn);
  if (was !== to) sim.galaxy.rev++;
}

/** Factions at war with the nest faction that field patrols: the hunters. */
function hunters(sim: Sim): string[] {
  const g = sim.content.galaxy;
  const nest = sim.content.nest?.faction ?? 'rogue';
  return Object.keys(g?.factions ?? {}).sort().filter((f) => f !== nest && !!g?.factions[f]?.fleet?.groups.patrol && atWar(sim, f, nest));
}

/** The hunter holding the most sectors next to `node`'s (its own included), or null. */
function hunterNear(sim: Sim, node: string): string | null {
  const counts = hunterCounts(sim, node);
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0]?.[0] ?? null;
}

function hunterCounts(sim: Sim, node: string): Map<string, number> {
  const sector = nodeOf(sim, node)?.sector;
  const out = new Map<string, number>();
  if (!sector) return out;
  const owners = sectorOwners(sim);
  const near = [sector, ...(sectorNeighbours(galaxyIndex(sim.galaxy)).get(sector) ?? [])];
  const hunt = new Set(hunters(sim));
  for (const s of near) {
    const o = owners.get(s);
    if (o && hunt.has(o)) out.set(o, (out.get(o) ?? 0) + 1);
  }
  return out;
}

/** Sectors held by hunters around `node`'s sector (its own included): what the hunt chance scales with. */
export function huntersAround(sim: Sim, node: string): number {
  let n = 0;
  for (const c of hunterCounts(sim, node).values()) n += c;
  return n;
}

function hunted(sim: Sim, id: string, rec: NestState, tick: number): boolean {
  const n = huntersAround(sim, rec.node);
  return n > 0 && unit(sim.seed, strHash(id), tick, 0x4e57) < Math.min(HUNT_MAX, HUNT_PER_SECTOR * n);
}

/** One candidate wreck for a scout. */
interface Candidate {
  id: string;
  node: string;
  spec: () => WreckSpec | null;
  claim: (spec: WreckSpec) => boolean;
}

/** The sectors scouts reach: rogue ones, those bordering them, and those next to a grown nest. */
function reach(sim: Sim, index: GalaxyIndex): string[] {
  const faction = sim.content.nest?.faction ?? 'rogue';
  const owners = sectorOwners(sim);
  const lanes = sectorNeighbours(index);
  const simulated = simulatedSectors(sim);
  const seeds = [...simulated].filter((s) => owners.get(s) === faction);
  for (const rec of Object.values(sim.galaxy.nests)) {
    const s = rec.stage === 'nest' ? nodeOf(sim, rec.node)?.sector : undefined;
    if (s) seeds.push(s);
  }
  const out = new Set<string>();
  for (const s of seeds) for (const t of [s, ...(lanes.get(s) ?? [])]) if (simulated.has(t)) out.add(t);
  return [...out].sort();
}

/** Nests and claims in a sector: records not shut, and generated nests (born ones, counted without planning their hulls). */
function nestsIn(sim: Sim, index: GalaxyIndex, sector: string): number {
  let n = 0;
  for (const rec of Object.values(sim.galaxy.nests)) if (rec.stage !== 'shut' && nodeOf(sim, rec.node)?.sector === sector) n++;
  for (const id of index.sectors.get(sector)?.nodes ?? []) {
    const node = nodeOf(sim, id);
    node?.structures.forEach((_, i) => {
      if (bornNest(sim, node, i) && !sim.galaxy.nests[structureNestId(id, i)]) n++;
    });
  }
  return n;
}

function scout(sim: Sim, turn: number, tick: number): void {
  const g = sim.galaxy;
  const index = galaxyIndex(g);
  let claims = 0;
  let tries = 0;
  for (const sector of reach(sim, index)) {
    let room = NEST_CAP - nestsIn(sim, index, sector);
    if (room <= 0) continue;
    for (const c of candidates(sim, index, sector, turn)) {
      if (claims >= SCOUTS_PER_TICK || tries >= FIT_TRIES || room <= 0) return;
      if (unit(sim.seed, strHash(c.id), tick, 0x5c07) >= CLAIM_CHANCE) continue;
      tries++;
      const spec = c.spec();
      if (!spec || !nestFits(sim, spec) || !c.claim(spec)) continue;
      claims++;
      room--;
      report(sim, { kind: 'nestClaimed', node: c.node, who: spec.name ?? 'a wreck', faction: sim.content.nest?.faction ?? 'rogue' }, turn);
    }
  }
}

/** The wrecks of a sector a scout could take: generated derelicts of nodes not yet visited, battle wrecks waiting to be found, and wrecks in the player's node. */
function candidates(sim: Sim, index: GalaxyIndex, sector: string, turn: number): Candidate[] {
  const g = sim.galaxy;
  const out: Candidate[] = [];
  for (const nodeId of index.sectors.get(sector)?.nodes ?? []) {
    const node = nodeOf(sim, nodeId);
    const st = g.nodes[nodeId];
    if (!node) continue;
    if (nodeId === g.current) {
      out.push(...liveCandidates(sim, nodeId, turn));
      continue;
    }
    if (!st?.populated) {
      node.structures.forEach((s, i) => {
        const id = structureNestId(nodeId, i);
        if (sim.content.galaxy?.structures[s.def]?.kind !== 'derelict' || bornNest(sim, node, i) || g.nests[id]) return;
        out.push({ id, node: nodeId, spec: () => structureSpec(sim, node, i), claim: (spec) => record(sim, id, nodeId, spec, turn, i) });
      });
    }
    for (const w of st ? st.wrecks ?? [] : []) {
      if (!st) break;
      const id = wreckNestId(nodeId, w.seed);
      if (g.nests[id]) continue;
      out.push({ id, node: nodeId, spec: () => seedSpec(w), claim: (spec) => {
        if (!record(sim, id, nodeId, spec, turn)) return false;
        st.wrecks = (st.wrecks ?? []).filter((x) => x !== w);
        return true;
      } });
    }
  }
  return out;
}

/** A coarse claim: the record, its scout a contact of the nest faction's raider table. */
function record(sim: Sim, id: string, node: string, spec: WreckSpec, turn: number, structure?: number): boolean {
  const c = scoutContact(sim, sim.content.nest?.faction ?? 'rogue', spec.depth, [strHash(id), turn, 0x5c07]);
  if (!c) return false;
  sim.galaxy.nests[id] = { node, wreck: { ...spec }, stage: 'scouted', since: turn, stock: 0, built: 0, scout: c, ...(structure !== undefined ? { structure } : {}) };
  sim.galaxy.rev++;
  return true;
}

/** Wrecks in the player's node a scout could take now: ruined hulls (their ruin pass known), not claimed, not being salvaged. */
function liveCandidates(sim: Sim, node: string, turn: number): Candidate[] {
  const out: Candidate[] = [];
  for (const id of [...sim.world.query(ShipC)].sort((a, b) => a - b)) {
    const s = sim.world.get(id, ShipC);
    const r = s?.gen?.ruin;
    if (!s || !r || s.state !== 'wreck' || sim.world.has(id, RogueNestC) || sim.world.has(id, SalvageOrderC) || !s.gen) continue;
    const gen = s.gen;
    const nid = wreckNestId(node, gen.seed);
    if (sim.galaxy.nests[nid]) continue;
    const spec: WreckSpec = { shipgen: gen.faction, seed: gen.seed, depth: gen.depth, intensity: r.intensity, ...(r.cause ? { cause: r.cause } : {}), ...(r.infest ? { infest: r.infest } : {}), name: s.name };
    out.push({ id: nid, node, spec: () => spec, claim: (sp) => claimLive(sim, id, nid, sp, [strHash(nid), turn, 0x5c07], turn) });
  }
  return out;
}
