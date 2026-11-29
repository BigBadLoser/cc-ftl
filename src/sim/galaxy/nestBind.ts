import { ShipC } from '../combat/components';
import { wreckShip } from '../combat/wreck';
import { CrewC, DeadC } from '../crew/components';
import { killCrew } from '../crew/death';
import type { WreckSpec } from '../nests/defs';
import { RogueNestC, type RogueNest } from '../nests/components';
import { shutNest } from '../nests/live';
import { makeRobots } from '../nests/party';
import { nestPlan } from '../nests/plan';
import { catchUp, stageRank, tagNest } from '../nests/stand';
import { gathered, partsStanding } from '../nests/stock';
import { placementGapError, shipGrid, type Place } from '../regions';
import type { Sim } from '../sim';
import { spawnContact } from './arrivals';
import { structureNestId, structureSpec } from './nestIndex';
import { slot } from './slot';
import { populateDerelict } from './populateSpawn';
import { scoutContact } from './roster';
import type { Contact, NestState, NodeData } from './types';

/**
 * The handover between the coarse nests (`GalaxyState.nests`, galaxy/nests.ts) and the live ones (`RogueNestC`, sim/nests/), as markets bind
 * (marketLive.ts): on a drop the node's records are made real and caught up (`bindNests`), on leaving the live wrecks are written back
 * (`unbindNests`). While the player is in the node the wreck is the only copy.
 */

/** The live wreck tagged with a nest id, or 0. */
export function liveNest(sim: Sim, id: string): number {
  for (const e of sim.world.query(RogueNestC)) if (sim.world.get(e, RogueNestC)?.id === id) return e;
  return 0;
}

/** A ship that is still in play (active or disabled). */
const inPlay = (sim: Sim, id: number): boolean => {
  const s = id ? sim.world.get(id, ShipC) : undefined;
  return !!s && (s.state === 'active' || s.state === 'disabled');
};

/**
 * A generated derelict structure of the node being populated: its hull, from the claim's record if a scout took it while it was data, else as
 * generated. A generated nest whose hull takes the template is made finished at once: template, garrison, raised (sim/nests/stand.ts).
 */
export function populateNestHull(sim: Sim, node: NodeData, i: number, nest: boolean, at: Place): boolean {
  const id = structureNestId(node.id, i);
  const rec = sim.galaxy.nests[id];
  const spec = rec?.wreck ?? structureSpec(sim, node, i);
  if (!spec) return false;
  const ship = populateDerelict(sim, spec, at);
  if (ship === null) return false;
  if (rec && rec.stage !== 'shut') tagNest(sim, ship, id, spec, 'scouted'); // bindNests catches it up
  else if (nest && !rec && nestPlan(sim, spec)) {
    tagNest(sim, ship, id, spec, 'building');
    catchUp(sim, ship, 'nest', Infinity, Infinity);
  }
  return true;
}

/** Where a scout hovers: beside the wreck's rectangle, `gap` tiles clear of it, so its robots can float across (an easy EVA drift). */
export function besideSpot(sim: Sim, wreck: number, w: number, h: number): { x: number; y: number } | null {
  const g = shipGrid(sim, wreck);
  if (!g) return null;
  const r = g.rect;
  for (const gap of [2, 3, 1]) {
    for (let k = 0; k <= 12; k++) {
      const off = (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 2;
      const tries = [
        { x: r.x - gap - w, y: r.y + Math.round((r.h - h) / 2) + off },
        { x: r.x + r.w + gap, y: r.y + Math.round((r.h - h) / 2) + off },
        { x: r.x + Math.round((r.w - w) / 2) + off, y: r.y - gap - h },
        { x: r.x + Math.round((r.w - w) / 2) + off, y: r.y + r.h + gap },
      ];
      for (const t of tries) {
        if (t.x < 0 || t.y < 0 || t.x + w > sim.sector.width || t.y + h > sim.sector.height) continue;
        if (!placementOk(sim, t.x, t.y, w, h)) continue;
        return t;
      }
    }
  }
  return null;
}

/**
 * A scout of the nest faction arrives beside the wreck (through the arrivals path, `ship.arrived` reason 'scout') with its party aboard.
 * Returns the scout's ship id, or 0 when it could not be made or placed.
 */
export function sendScout(sim: Sim, wreck: number, c: Contact): number {
  if (!spawnContact(sim, sim.galaxy.current, c, { reason: 'scout', spot: (w, h) => besideSpot(sim, wreck, w, h) }) || c.ship === undefined) return 0;
  return c.ship;
}

/** Claim a wreck in the player's node now (the coarse tier chose it): the scout arrives, its party aboard, and the record is made. */
export function claimLive(sim: Sim, wreck: number, id: string, spec: WreckSpec, key: readonly number[], turn: number): boolean {
  const def = sim.content.nest;
  const c = def ? scoutContact(sim, def.faction, spec.depth, key) : null;
  const scout = c ? sendScout(sim, wreck, c) : 0;
  if (!def || !c || !scout) return false;
  const n = tagNest(sim, wreck, id, spec, 'scouted', scout);
  const sg = shipGrid(sim, scout);
  if (sg) n.party.push(...makeRobots(sim, scout, def.party, { x: sg.x0 + Math.floor(sg.width / 2), y: sg.y0 + Math.floor(sg.height / 2) }));
  sim.galaxy.nests[id] = record(sim, n, wreck, turn, c);
  sim.galaxy.rev++;
  sim.events.emit({ type: 'nest.claimed', ship: wreck, scout });
  return true;
}

/** The record of a live nest, as it stands now. */
function record(sim: Sim, n: RogueNest, wreck: number, turn: number, scout?: Contact): NestState {
  const plan = nestPlan(sim, n.wreck);
  const node = sim.galaxy.current;
  const i = n.id.slice(n.id.indexOf('#') + 1);
  return {
    node, wreck: { ...n.wreck }, stage: n.stage, since: turn,
    stock: plan ? gathered(sim, wreck, plan) : 0, built: plan ? partsStanding(sim, wreck, plan) : 0,
    ...(i.startsWith('w') ? {} : { structure: Number(i) }),
    ...(scout ? { scout } : {}),
    ...(n.shut ? { shut: n.shut } : {}),
  };
}

/** A nest the coarse tier shut while the player was away: whatever stands of it falls (a raised nest is a wreck again, its party and scout are dead). */
function fall(sim: Sim, wreck: number, n: RogueNest, why: NonNullable<NestState['shut']>): void {
  const ship = sim.world.get(wreck, ShipC);
  if (ship && ship.state !== 'wreck') wreckShip(sim, wreck);
  for (const id of n.party) if (sim.world.has(id, CrewC) && !sim.world.has(id, DeadC)) killCrew(sim, id);
  if (inPlay(sim, n.scout)) wreckShip(sim, n.scout);
  shutNest(sim, wreck, why);
}

/** The player has dropped into the node: its claimed wrecks become real (a battle wreck a scout took is placed now) and catch up with their records. */
export function bindNests(sim: Sim): void {
  const g = sim.galaxy;
  let k = 0;
  for (const [id, rec] of Object.entries(g.nests).sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (rec.node !== g.current) continue;
    let wreck = liveNest(sim, id);
    if (!wreck && rec.stage !== 'shut' && rec.structure === undefined) {
      wreck = populateDerelict(sim, rec.wreck, slot(sim, rec.node, 200 + k++)) ?? 0;
      if (wreck) tagNest(sim, wreck, id, rec.wreck, 'scouted');
    }
    const n = wreck ? sim.world.get(wreck, RogueNestC) : undefined;
    if (!n || n.stage === 'shut') continue;
    if (rec.stage === 'shut') {
      fall(sim, wreck, n, rec.shut ?? 'cleared');
      continue;
    }
    if (rec.stage !== 'nest' && rec.scout && !inPlay(sim, n.scout)) {
      const scout = rec.scout.ship !== undefined && inPlay(sim, rec.scout.ship) ? rec.scout.ship : sendScout(sim, wreck, { ...rec.scout, ship: undefined } as Contact);
      n.scout = scout;
      if (scout) rec.scout.ship = scout;
    }
    if (rec.stage !== 'nest' && !inPlay(sim, n.scout) && stageRank(rec.stage) < stageRank('building')) {
      fall(sim, wreck, n, 'cleared'); // its scout could not come back: the claim lapses
      continue;
    }
    catchUp(sim, wreck, rec.stage, rec.stock, rec.built);
  }
}

/** The player leaves the node: every live nest writes its stage, stock and parts back to its record. */
export function unbindNests(sim: Sim): void {
  const g = sim.galaxy;
  for (const wreck of [...sim.world.query(RogueNestC)].sort((a, b) => a - b)) {
    const n = sim.world.get(wreck, RogueNestC) as RogueNest;
    const old = g.nests[n.id];
    const scout = old?.scout && inPlay(sim, n.scout) ? { ...old.scout, ship: n.scout } : undefined;
    const rec = record(sim, n, wreck, old && old.stage === n.stage ? old.since : g.turn, scout);
    g.nests[n.id] = rec;
  }
  g.rev++;
}

/** The gap rule a hovering scout keeps: no overlap, but close is allowed (`crowd`). */
const placementOk = (sim: Sim, x: number, y: number, w: number, h: number): boolean => !placementGapError(sim, { x, y, w, h }, { crowd: true });
