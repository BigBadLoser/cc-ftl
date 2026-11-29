import { createJob, DECONSTRUCT_TICKS } from '../crew/handlers';
import { CrewC, DeadC, JobC, PositionC } from '../crew/components';
import { stackAt } from '../items/stacks';
import { destroyJob } from '../crew/jobEnd';
import { StagingC } from '../items/components';
import { stagedStacks } from '../items/staging';
import { AwaySiteC } from '../away/components';
import { jobGoal } from '../crew/helpers';
import { ModuleC } from '../modules/components';
import { postModuleDecon } from '../modules/handlers';
import { shipGrid, shipIdOf } from '../regions';
import type { ScrapType } from '../registry';
import type { Sim } from '../sim';
import { Struct } from '../structure';
import { SALVAGE_JOBS_OPEN } from '../tuning';
import { strandNobody } from './footing';
import { playerCrewOnShip } from '../away/crew';
import { reachTest } from './reach';
import { PLAYER, sideOf, type Side } from '../side';

interface Tile { x: number; y: number; kind: number }

/**
 * The scrap type a structure tile strips as (#312): doors are tech (their mechanism and controls), walls, beams and floors are hull. The one
 * rule the planner, the job's yield and the inspector's counts all go by.
 */
export function structScrap(kind: number): ScrapType | null {
  if (kind === Struct.Door) return 'tech';
  return kind === Struct.Wall || kind === Struct.Beam || kind === Struct.Floor ? 'hull' : null;
}

/** What an order for `types` would still strip from a wreck, in the order it is stripped: modules, then walls and doors (and beams), then floors. */
export interface Parts {
  modules: number[];
  walls: Tile[];
  floors: Tile[];
}

/** The parts of `ship` that yield one of `types`. Robot modules (no scrap type) never appear. Floors are only those with no module on them. */
export function partsOf(sim: Sim, ship: number, types: readonly ScrapType[]): Parts {
  const parts: Parts = { modules: [], walls: [], floors: [] };
  for (const id of [...sim.world.query(ModuleC)].sort((a, b) => a - b)) {
    const m = sim.world.get(id, ModuleC);
    const scrap = m && sim.content.modules[m.def]?.scrap;
    if (m && scrap && types.includes(scrap) && shipIdOf(sim, m) === ship) parts.modules.push(id);
  }
  const grid = shipGrid(sim, ship);
  if (!grid) return parts;
  const ticked = (kind: number): boolean => types.includes(structScrap(kind) as ScrapType);
  for (let y = grid.y0; y < grid.y0 + grid.height; y++) {
    for (let x = grid.x0; x < grid.x0 + grid.width; x++) {
      if (grid.get('ship', x, y) !== ship) continue;
      const kind = grid.get('struct', x, y);
      if (grid.get('module', x, y) !== 0 && kind !== Struct.Floor) continue; // a wall under a module that stays holds it up
      if (!ticked(kind)) continue;
      if (kind === Struct.Wall || kind === Struct.Door || kind === Struct.Beam) parts.walls.push({ x, y, kind });
      else if (kind === Struct.Floor && grid.get('module', x, y) === 0) parts.floors.push({ x, y, kind });
    }
  }
  return parts;
}

/** How many parts `parts` lists. */
export const partCount = (p: Parts): number => p.modules.length + p.walls.length + p.floors.length;

/** True if a module of the ship has no scrap type, and every module is such (robot hardware only: salvage has nothing to take, now or later). */
export function robotOnly(sim: Sim, ship: number): boolean {
  let any = false;
  for (const id of sim.world.query(ModuleC)) {
    const m = sim.world.get(id, ModuleC);
    if (!m || shipIdOf(sim, m) !== ship) continue;
    if (sim.content.modules[m.def]?.scrap) return false;
    any = true;
  }
  return any;
}

/**
 * The floor tiles to take down next: those farthest (by steps over the remaining deck) from the crew standing on the wreck, so the crew
 * retreat inward and never cut themselves off from the rest. One distance level at a time: tiles of a level only need the nearer ones.
 */
function farthestFloors(sim: Sim, ship: number, floors: Tile[]): Tile[] {
  const grid = shipGrid(sim, ship);
  if (!grid || floors.length === 0) return floors;
  const dist = new Map<number, number>();
  const key = (x: number, y: number): number => y * 4096 + x;
  let frontier: Tile[] = [];
  for (const id of sim.world.query(CrewC, PositionC)) {
    const p = sim.world.get(id, PositionC)!;
    if (!sim.world.has(id, DeadC) && shipIdOf(sim, p) === ship && !dist.has(key(p.x, p.y))) {
      dist.set(key(p.x, p.y), 0);
      frontier.push({ x: p.x, y: p.y, kind: 0 });
    }
  }
  if (frontier.length === 0) return floors;
  for (let d = 1; frontier.length; d++) {
    const next: Tile[] = [];
    for (const t of frontier) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const x = t.x + dx, y = t.y + dy;
        if (!grid.inBounds(x, y) || dist.has(key(x, y)) || grid.get('ship', x, y) !== ship) continue;
        const kind = grid.get('struct', x, y);
        if (kind !== Struct.Floor && kind !== Struct.Door) continue;
        dist.set(key(x, y), d);
        next.push({ x, y, kind });
      }
    }
    frontier = next;
  }
  // Tiles the crew cannot reach (cut off already) are left to the end; they only wait.
  const reach = floors.filter((t) => dist.has(key(t.x, t.y)));
  if (reach.length === 0) return floors;
  const far = Math.max(...reach.map((t) => dist.get(key(t.x, t.y))!));
  return reach.filter((t) => dist.get(key(t.x, t.y)) === far);
}

/**
 * The floors that may come down now (#286 slice 3): not one with a loose stack on it, nor one the crew cannot reach (`can`), and not one of
 * the site's staging zone (the zone's own `StagingC` tiles) until the site is closing, or the zone is empty and no other floor can come
 * down. Every other floor goes while loot waits elsewhere or the shuttle is away. (A zone tile taken at the end is re-laid by the site's
 * 5 s look, away/haul.ts `keepZone`.)
 */
function strippableFloors(sim: Sim, ship: number, floors: Tile[], can: (t: Tile) => boolean): Tile[] {
  const zone = sim.world.get(ship, StagingC)?.tiles ?? [];
  const inZone = (t: Tile): boolean => zone.some((z) => z.x === t.x && z.y === t.y);
  const free = floors.filter((t) => stackAt(sim, ship, t.x, t.y) === 0 && can(t));
  const others = free.filter((t) => !inZone(t));
  const zoneLast = sim.world.get(ship, AwaySiteC)?.status !== 'open' || (others.length === 0 && stagedStacks(sim, ship).length === 0);
  return zoneLast ? free : others;
}

/** The salvage jobs open on a ship (an order's deconstruct and moduleDecon jobs carry `scrap`). */
export function salvageJobs(sim: Sim, ship: number): number[] {
  return sim.world.query(JobC).filter((id) => {
    const j = sim.world.get(id, JobC);
    return !!j?.scrap && shipIdOf(sim, j) === ship;
  });
}

/**
 * Squared distance from a tile to the nearest crew member of the order's side on the wreck (else to the site's staging zone, where the
 * party lands; else 0 for all): modules and walls are put up for stripping nearest the party first (#408), so the crew work an area
 * through and the loot lies together, instead of crossing the wreck in id order.
 */
function nearCrew(sim: Sim, ship: number, side: Side): (t: { x: number; y: number }) => number {
  const crew = side === PLAYER ? playerCrewOnShip(sim, ship) : sim.world.query(CrewC, PositionC).filter((id) => sideOf(sim, id) === side && !sim.world.has(id, DeadC) && shipIdOf(sim, sim.world.get(id, PositionC)) === ship);
  const at: { x: number; y: number }[] = crew.map((id) => sim.world.get(id, PositionC)!);
  if (at.length === 0) at.push(...(sim.world.get(ship, StagingC)?.tiles.slice(0, 1) ?? []));
  return (t) => (at.length === 0 ? 0 : Math.min(...at.map((p) => (p.x - t.x) ** 2 + (p.y - t.y) ** 2)));
}

/**
 * Keep the order's stripping jobs topped up (at most SALVAGE_JOBS_OPEN open on the wreck), nearest the party first (`nearCrew`). Modules go first; walls and doors once no
 * module of a ticked type is left; floors last, farthest from the crew first among those that strand nobody (`strandNobody`), never one under a loose stack and the staging zone's last
 * (`strippableFloors`). While crew stand on the wreck, a part none of them can reach is skipped and an open job nobody holds
 * that none of them can reach is dropped, so it never holds a place under the cap; a stage whose parts are all out of reach lets the
 * next one start (an outer wall coming down opens a sealed hall). Returns how many parts the order still has to strip (0 = done).
 */
export function planJobs(sim: Sim, ship: number, types: readonly ScrapType[], side: Side = PLAYER): number {
  const parts = partsOf(sim, ship, types);
  const remaining = partCount(parts);
  const reach = reachTest(sim, ship, side);
  const can = (g: Parameters<NonNullable<typeof reach>>[0]): boolean => !reach || reach(g);
  for (const id of salvageJobs(sim, ship)) {
    const j = sim.world.get(id, JobC)!;
    if (j.reservedBy === 0 && !can(jobGoal(j))) destroyJob(sim, id);
  }
  const open = salvageJobs(sim, ship).map((id) => sim.world.get(id, JobC)!);
  let room = SALVAGE_JOBS_OPEN - open.length;
  if (room <= 0 || remaining === 0) return remaining;
  const taken = new Set(open.map((j) => (j.kind === 'moduleDecon' ? `m${j.target}` : `${j.x},${j.y}`)));
  const post = (list: Tile[], struct: (t: Tile) => number): void => {
    for (const t of list) {
      if (room <= 0) return;
      if (taken.has(`${t.x},${t.y}`)) continue;
      createJob(sim, 'deconstruct', ship, t.x, t.y, struct(t), DECONSTRUCT_TICKS, false, { scrap: structScrap(t.kind) ?? 'hull' });
      room--;
    }
  };
  const near = nearCrew(sim, ship, side);
  const modules = parts.modules.filter((id) => {
    const m = sim.world.get(id, ModuleC)!;
    return can(jobGoal({ kind: 'moduleDecon', x: m.x, y: m.y }));
  }).map((id) => ({ id, d: near(sim.world.get(id, ModuleC)!) })).sort((a, b) => a.d - b.d || a.id - b.id).map((e) => e.id);
  const walls = parts.walls.filter((t) => can(jobGoal({ kind: 'deconstruct', x: t.x, y: t.y }))).map((t) => ({ t, d: near(t) }))
    .sort((a, b) => a.d - b.d || a.t.y - b.t.y || a.t.x - b.t.x).map((e) => e.t);
  if (modules.length) {
    for (const id of modules) {
      if (room <= 0) break;
      if (taken.has(`m${id}`)) continue;
      const scrap = sim.content.modules[sim.world.get(id, ModuleC)!.def]?.scrap;
      postModuleDecon(sim, id, { scrap: scrap as ScrapType });
      room--;
    }
  } else if (walls.length) {
    post(walls, (t) => (t.kind === Struct.Beam ? Struct.Space : Struct.Floor));
  } else {
    const reachable = (t: Tile): boolean => can(jobGoal({ kind: 'deconstruct', x: t.x, y: t.y }));
    post(farthestFloors(sim, ship, strandNobody(sim, ship, strippableFloors(sim, ship, parts.floors, reachable))), () => Struct.Space);
  }
  return remaining;
}
