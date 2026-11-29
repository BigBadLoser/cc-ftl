import { berthOf, holdBerth } from './berths';
import { performCraft } from '../items/craft';
import { performRefuel } from '../modules/refuel';
import { performFarm } from '../farm/work';
import { performResearch } from '../research/work';
import { performHaul } from '../items/haul';
import { consumeDelivered, needsMaterials } from '../items/materials';
import { evictStack, refundCost, structCostKey } from '../items/stacks';
import { footprintTiles } from '../modules/footprint';
import { ModuleC, type Module } from '../modules/components';
import type { ModuleDef } from '../registry';
import { footprintBlockedByCrew, removeModule, spawnModule } from '../modules/spawn';
import { performSuitJob } from '../eva/jobs';
import { performAssemble } from '../robots/bay';
import { performVehicleAssemble } from '../vehicles/assemble';
import { performHack, performMend, performSalvage } from '../robots/jobs';
import { stripUpgrade } from '../upgrades/loadout';
import { finishFit } from '../upgrades/fit';
import { holdOffline } from '../modules/hold';
import { performSabotage } from '../boarding/sabotage';
import { finishSearch } from '../inspect/search';
import { performStasis } from '../stasis/jobs';
import type { Sim } from '../sim';
import { TICK_HZ } from '../time';
import { DoorJam, Struct, writeStruct } from '../structure';
import { stochasticRound } from '../stochastic';
import { EXTINGUISH_PER_SEC, REPAIR_PER_SEC, XP_PER_WORK_SEC } from '../tuning';
import { grantXp } from './xp';
import { stopBleeding } from './injure';
import { finishSurgery } from './surgeryOutcome';
import { workSkill, workSkillMult } from './workSkill';
import { bedStandTile, bedUseOf, findFreeBed } from './beds';
import { handInPatient, rescueSpot } from '../away/rescue';
import { CarriedC, CrewC, DownedC, PositionC, type Crew, type Job, type Position } from './components';
import { isTileOccupied, origin } from './helpers';
import { shipIdOf, shipGrid } from '../regions';
import { finishDig } from '../rock/dig';
import { bumpStat } from '../story/goals';
import { playerShips } from '../story/world';
import { AsteroidC } from '../asteroids/components';
import { spawnVehicle } from '../vehicles/lifecycle';
import { spillScrap } from '../salvage/yield';
import { dropPlanTile } from '../yard/trussPlan';

/** 'done': the job is finished and removed. 'working': progressing. 'wait': ready but blocked. */
export type WorkResult = 'done' | 'working' | 'wait';

/** Do one tick of work on a job. `speed` is the crew member's resolved workSpeed. */
export function performJob(sim: Sim, crew: number, job: Job, speed: number): WorkResult {
  const result = work(sim, crew, job, speed * workSkillMult(sim, crew, job)); // Construction, Botany, Industry speed their work (TRAITS.md 10.2)
  const skill = result === 'wait' ? undefined : workSkill(sim, job);
  if (skill) grantXp(sim, crew, skill, (XP_PER_WORK_SEC * speed) / TICK_HZ); // docs/TRAITS.md section 3: one XP per work-second at workSpeed 1
  return result;
}

function work(sim: Sim, crew: number, job: Job, speed: number): WorkResult {
  if ((job.kind === 'build' || job.kind === 'module' || job.kind === 'assemble' || job.kind === 'fit') && needsMaterials(job)) return 'wait';
  switch (job.kind) {
    case 'haul': return performHaul(sim, crew, job);
    case 'craft': return performCraft(sim, job, speed, crew);
    case 'plant':
    case 'harvest': return performFarm(sim, job, speed);
    case 'refuel': return performRefuel(sim, job, speed);
    case 'research': return performResearch(sim, crew, job, speed);
    case 'build':
    case 'deconstruct': return timed(job, speed, () => finishStruct(sim, job));
    case 'module': return timed(job, speed, () => finishModule(sim, job));
    case 'moduleDecon': return timed(job, speed, () => {
      const m = sim.world.get(job.target ?? 0, ModuleC);
      const mdef = m && sim.content.modules[m.def];
      const cost = mdef?.cost;
      stripUpgrade(sim, job.target ?? 0); // another ship's weapon: a damaged one may lose its upgrade (the player's own comes out whole)
      removeModule(sim, job.target ?? 0);
      if (m && job.scrap) spillScrap(sim, shipIdOf(sim, job), m.x, m.y, job.scrap, cost, mdef?.salvageExtra); // salvage: scrap and finds, not the refund
      else if (m) refundCost(sim, shipIdOf(sim, job), m.x, m.y, cost); // after the tiles are free
      // Taking a module apart on a ship that is not the player's is salvage (the goal chain counts it).
      if (m && !playerShips(sim).has(shipIdOf(sim, job))) bumpStat(sim, 'gathered');
      return 'done';
    });
    case 'extinguish': return extinguish(sim, job, speed);
    case 'repair': return repair(sim, job, speed);
    case 'rescue': return rescue(sim, crew, job);
    case 'surgery': return timed(job, speed, () => { finishSurgery(sim, crew, job); return 'done'; });
    case 'tend': return 'working'; // held until the patient is out of the bed (autojobs drops it)
    case 'aid': return timed(job, speed, () => { if (stopBleeding(sim, job.target ?? 0)) sim.events.emit({ type: 'crew.patched', crew: job.target ?? 0, by: crew }); return 'done'; });
    case 'operate': return 'working'; // held until the operate-jobs system drops it
    case 'passage': return 'wait'; // the holder waits at the boarding tile until the site's run boards them (away/passage.ts)
    case 'patrol': return timed(job, 1, () => 'done'); // stand watch at the stop, then the director posts the next one
    case 'search': return timed(job, speed, () => { finishSearch(sim, job); return 'done'; });
    case 'stasis': return performStasis(sim, crew, job, speed);
    case 'mend': return performMend(sim, crew, job, speed);
    case 'salvage': return performSalvage(sim, job, speed);
    case 'hack': return performHack(sim, crew, job, speed);
    case 'sabotage': return performSabotage(sim, crew, job);
    case 'fit': holdOffline(sim, job.target ?? 0); return timed(job, speed, () => { finishFit(sim, job); return 'done'; });
    case 'assemble': return job.assemble?.vehicle ? performVehicleAssemble(sim, job, speed) : performAssemble(sim, job, speed);
    case 'suitUp':
    case 'suitOff':
    case 'refill': return performSuitJob(sim, crew, job, speed);
    case 'forceDoor': return timed(job, speed, () => {
      const grid = shipGrid(sim, shipIdOf(sim, job));
      if (grid?.has('jam') && grid.inBounds(job.x, job.y) && grid.get('jam', job.x, job.y) !== DoorJam.None) grid.set('jam', job.x, job.y, DoorJam.None);
      return 'done';
    });
  }
}

/** Accumulate progress; run `finish` when the work is complete. */
function timed(job: Job, speed: number, finish: () => WorkResult): WorkResult {
  job.progress = Math.min(job.work, job.progress + speed);
  return job.progress < job.work ? 'working' : finish();
}

export function finishStruct(sim: Sim, job: Job): WorkResult {
  if (job.kind === 'build' && isTileOccupied(sim, shipIdOf(sim, job), job.x, job.y)) return 'wait';
  const grid = shipGrid(sim, shipIdOf(sim, job));
  if (job.window !== undefined) { // a window job only changes the wall's window state (windows.ts); a tile breached meanwhile is left alone
    if (grid?.has('window') && grid.inBounds(job.x, job.y) && grid.get('struct', job.x, job.y) === Struct.Wall) {
      if (job.kind === 'deconstruct') refundCost(sim, shipIdOf(sim, job), job.x, job.y, sim.content.structCosts['window']);
      grid.set('window', job.x, job.y, job.window);
    }
    consumeDelivered(job);
    return 'done';
  }
  if (grid?.has('struct') && grid.inBounds(job.x, job.y)) {
    const next = job.kind === 'build' ? job.struct : job.struct === Struct.Space ? Struct.Space : Struct.Floor; // a truss comes down to open space
    const before = grid.get('struct', job.x, job.y);
    if ((before === Struct.Rock || before === Struct.RockWall) && next === Struct.Floor) finishDig(sim, grid, shipIdOf(sim, job), job.x, job.y);
    else writeStruct(grid, job.x, job.y, next);
    // a shipyard tile belongs to the ship even when it is finished before its neighbours (the owner layer is otherwise inherited from them)
    if (job.yard && job.kind === 'build' && grid.get('ship', job.x, job.y) === 0) grid.set('ship', job.x, job.y, shipIdOf(sim, job));
    // built on an asteroid base: the new tile is the base's, not the asteroid's
    const ship = shipIdOf(sim, job);
    if (next !== Struct.Space && grid.get('ship', job.x, job.y) !== ship && sim.world.has(grid.get('ship', job.x, job.y), AsteroidC)) grid.set('ship', job.x, job.y, ship);
    if (job.kind === 'deconstruct' && before === Struct.Beam) dropPlanTile(sim, shipIdOf(sim, job), job.x, job.y); // the tile leaves the hull plan
    if (job.kind === 'deconstruct') {
      const key = structCostKey(before);
      const cost = key ? sim.content.structCosts[key] : undefined;
      if (job.scrap) spillScrap(sim, shipIdOf(sim, job), job.x, job.y, job.scrap, cost);
      else refundCost(sim, shipIdOf(sim, job), job.x, job.y, cost);
    }
    if (grid.has('item') && next !== Struct.Floor && next !== Struct.Ground) evictStack(sim, shipIdOf(sim, job), job.x, job.y);
  }
  consumeDelivered(job);
  return 'done';
}

function finishModule(sim: Sim, job: Job): WorkResult {
  const bp = job.module;
  const def = bp && sim.content.modules[bp.def];
  const grid = shipGrid(sim, shipIdOf(sim, job));
  if (!bp || !def || !grid?.has('module')) return 'done';
  if (footprintBlockedByCrew(sim, shipIdOf(sim, job), bp.def, job.x, job.y, bp.rot)) return 'wait';
  const tiles = footprintTiles(def, job.x, job.y, bp.rot);
  const base = (k: number) => k === Struct.Floor || k === Struct.Ground || k === Struct.Rock;
  const free = tiles.every((t) => grid.inBounds(t.x, t.y) && base(grid.get('struct', t.x, t.y)) && grid.get('module', t.x, t.y) === 0);
  if (!free) return 'done'; // a blueprint whose site was spoiled is dropped (delivered materials spill)
  // auto-level: the little rock mass the footprint clips becomes ground (its extra work was added to the job)
  for (const t of tiles) if (grid.get('struct', t.x, t.y) === Struct.Rock) writeStruct(grid, t.x, t.y, Struct.Ground);
  const id = spawnModule(sim, bp.def, job.x, job.y, bp.rot);
  const comes = def.vehicleBay?.builtWith;
  if (comes && sim.content.vehicles?.[comes]) spawnVehicle(sim, comes, id); // the pod bay comes with its pod
  consumeDelivered(job);
  if (grid.has('item')) for (const t of footprintTiles(def, job.x, job.y, bp.rot)) evictStack(sim, shipIdOf(sim, job), t.x, t.y);
  if (playerShips(sim).has(shipIdOf(sim, job))) bumpStat(sim, 'built');
  return 'done';
}

function extinguish(sim: Sim, job: Job, speed: number): WorkResult {
  return douseTile(sim, shipIdOf(sim, job), job.x, job.y, EXTINGUISH_PER_SEC * speed);
}

/** One tick of putting out the fire on a tile at `perSec` intensity a second (crew extinguish jobs and drones). 'done' once it is out. */
export function douseTile(sim: Sim, shipId: number, x: number, y: number, perSec: number): WorkResult {
  const grid = shipGrid(sim, shipId);
  if (!grid?.has('fire') || !grid.inBounds(x, y)) return 'done';
  const left = grid.get('fire', x, y) - stochasticRound(sim, perSec / TICK_HZ);
  grid.set('fire', x, y, Math.max(0, left));
  return left <= 0 ? 'done' : 'working';
}

function repair(sim: Sim, job: Job, speed: number): WorkResult {
  return repairModule(sim, job.target ?? 0, REPAIR_PER_SEC * speed);
}

/** One tick of repairing a module at `perSec` hp a second (crew repair jobs and drones). 'done' once it is whole or gone. */
export function repairModule(sim: Sim, id: number, perSec: number): WorkResult {
  const m = sim.world.get(id, ModuleC);
  const def = m && sim.content.modules[m.def];
  if (!m || !def) return 'done';
  m.hp = Math.min(def.maxHp, m.hp + perSec / TICK_HZ);
  if (m.wrecked && m.hp >= def.maxHp / 2) delete m.wrecked;
  if (m.hp < def.maxHp) return 'working';
  if (playerShips(sim).has(shipIdOf(sim, m))) bumpStat(sim, 'repaired');
  return 'done';
}

/**
 * Two phases, told apart by whether the patient is already carried. Pickup (rescuer next to the
 * patient): reserve a free bed, lift the patient, aim the job at the bed. Delivery (rescuer next to
 * the bed): lay the patient on it and stabilize them. The sim never lets two carriers share a patient.
 */
function rescue(sim: Sim, crew: number, job: Job): WorkResult {
  const patient = job.target ?? 0;
  const downed = sim.world.get(patient, DownedC);
  const patientPos = sim.world.get(patient, PositionC);
  const me = sim.world.get(crew, PositionC);
  if (!downed || !patientPos || !me) return 'done';
  const carried = sim.world.get(patient, CarriedC);

  if (!carried) {
    const held = sim.world.get(job.bed ?? 0, ModuleC);
    let bed = held && berthOf(sim.content.modules[held.def], held, patient) >= 0 ? (job.bed as number) : 0;
    if (!bed) {
      const plan = findFreeBed(sim, shipIdOf(sim, me), crew, origin(me), false, undefined, bedUseOf(sim, patient));
      const spot = plan ? null : rescueSpot(sim, patient);
      if (spot) {
        // An away site with no bed: carried to the shuttle (away/rescue.ts).
        job.bed = 0;
        job.x = spot.x;
        job.y = spot.y;
        sim.world.add(patient, CarriedC, { carrier: crew });
        (sim.world.get(patient, CrewC) as Crew).activity = 'carried';
        return 'working';
      }
      if (!plan) return 'wait';
      bed = plan.bed;
      const taken = sim.world.get(bed, ModuleC) as Module;
      holdBerth(sim.content.modules[taken.def], taken, patient);
    }
    const bedMod = sim.world.get(bed, ModuleC) as Module;
    const target = bedStandTile(sim.content.modules[bedMod.def] as ModuleDef, bedMod); // a pod is entered from its access tile
    job.bed = bed;
    job.x = target.x;
    job.y = target.y;
    downed.bed = bed;
    sim.world.add(patient, CarriedC, { carrier: crew });
    (sim.world.get(patient, CrewC) as Crew).activity = 'carried';
    return 'working';
  }
  if (carried.carrier !== crew) return 'wait';

  const bedModule = sim.world.get(job.bed ?? 0, ModuleC);
  if (!bedModule) {
    if (!handInPatient(sim, crew, patient)) return 'wait';
    sim.events.emit({ type: 'crew.rescued', crew: patient, by: crew });
    return 'done';
  }
  const pos = patientPos as Position;
  pos.x = pos.toX = bedModule.x;
  pos.y = pos.toY = bedModule.y;
  pos.progress = 0;
  sim.world.remove(patient, CarriedC);
  downed.stabilized = true;
  (sim.world.get(patient, CrewC) as Crew).activity = 'downed';
  sim.events.emit({ type: 'crew.rescued', crew: patient, by: crew });
  return 'done';
}
