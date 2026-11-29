/**
 * The translation table: how each component's coordinates move when an entity changes frame (sector tiles to a packet's
 * ship-local tiles on lift, and back at a new offset on stamp). One entry per component name, `null` for components with no
 * coordinates. `translate.test.ts` fails when a declared component has no entry, so a new component must be classified here.
 * Velocities (`ContainerC.vx`), headings and ship-local art data (`ShipC.ruin`) are not positions and do not move.
 */

type Xy = { x: number; y: number };
type Shift = (c: Record<string, unknown>, dx: number, dy: number) => void;

const keys = (...pairs: [string, string][]): Shift => (c, dx, dy) => {
  for (const [kx, ky] of pairs) {
    if (typeof c[kx] === 'number') c[kx] = (c[kx] as number) + dx;
    if (typeof c[ky] === 'number') c[ky] = (c[ky] as number) + dy;
  }
};
const xy = keys(['x', 'y']);
const point = (p: Xy | null | undefined, dx: number, dy: number): void => {
  if (p) {
    p.x += dx;
    p.y += dy;
  }
};

export const TRANSLATE: Record<string, Shift | null> = {
  position: keys(['x', 'y'], ['toX', 'toY']),
  path: (c, dx, dy) => (c.steps as Xy[]).forEach((s) => point(s, dx, dy)),
  module: xy,
  job: xy,
  itemStack: xy,
  drafted: (c, dx, dy) => {
    point(c.target as Xy | null, dx, dy);
    point(c.planned as Xy | undefined, dx, dy);
  },
  body: xy,
  drone: (c, dx, dy) => {
    (c.steps as Xy[]).forEach((s) => point(s, dx, dy));
    point(c.target as Xy | null, dx, dy);
  },
  evaFloat: keys(['sx', 'sy']),
  ship: xy,
  projectile: keys(['x0', 'y0'], ['x1', 'y1'], ['x', 'y']),
  eat: xy,
  fighter: (c, dx, dy) => point(c.goal as Xy | undefined, dx, dy),
  // Crew AI (sim/ai): a task's blackboards hold tiles, its own and those of the frames it set aside.
  task: (c, dx, dy) => {
    for (const bb of [c.bb, ...(c.stack as { bb: unknown }[]).map((f) => f.bb)] as { tile?: Xy; tile2?: Xy }[]) {
      point(bb.tile, dx, dy);
      point(bb.tile2, dx, dy);
    }
  },
  eggSac: xy,
  nest: xy,
  alien: keys(['homeX', 'homeY']),
  marker: xy,
  yardCrew: null,
  inspection: null,
  shuttleCall: null,
  consent: null,
  hullPlan: (c, dx, dy) => (c.tiles as Xy[]).forEach((t) => point(t, dx, dy)),
  staging: (c, dx, dy) => (c.tiles as Xy[]).forEach((t) => point(t, dx, dy)),
  miningPod: (c, dx, dy) => {
    point(c.target as Xy | null, dx, dy);
    (c.tiles as Xy[] | null)?.forEach((t) => point(t, dx, dy));
  },
  breakdown: (c, dx, dy) => point(c.src as Xy | undefined, dx, dy), // the stressor's focus is a sector tile
  asteroid: (c, dx, dy) => {
    xy(c, dx, dy);
    (c.parts as Xy[]).forEach((r) => point(r, dx, dy));
  },
  station: (c, dx, dy) => [...(c.courts as Xy[]), ...(c.posts as Xy[])].forEach((t) => point(t, dx, dy)),
  stasis: xy, // a frozen prisoner's slab: its last tile (floor head, carrier or wheel hatch)
  cartRest: xy, // where a stopped carrier's hover cart is parked
  // No coordinates:
  airlock: null, deploy: null, combat: null, weapon: null, pointDefense: null, ion: null, captureProgress: null, prize: null,
  container: null, allegiance: null, equip: null, equipOrder: null, background: null, interests: null, wontDo: null, surrendered: null, prisoner: null, skillXp: null, traits: null, rolledSkills: null,
  implants: null, storage: null, carrying: null, production: null, plot: null, crew: null, priorities: null, workBlock: null, schedule: null, needs: null,
  assignment: null, health: null, downed: null, dead: null, carried: null, recovering: null, injuries: null, operations: null, bedClaim: null, bedOwner: null, mood: null, suit: null,
  intent: null, interrupt: null, pickup: null, breakMemory: null, person: null, interaction: null, stasisWheel: null, slabRack: null,
  trader: null, coreRaider: null, coreRaid: null, coreLink: null, inert: null, stun: null, wreck: null, hacked: null, robotBay: null, fabricator: null, rogueNest: null,
  vehicle: null, ferry: null, transfer: null, salvageWatch: null, salvageOrder: null, awaySite: null, siteRun: null, away: null, airHolds: null, vehicleBay: null, aboard: null, embarkOrder: null, boarder: null, recall: null, boardLaunch: null, boardHold: null, sabotageOrder: null, stationCrew: null, forHire: null, stationAlarm: null, wanted: null, research: null,
};

/** A deep copy of one entity's components with every coordinate moved by (dx, dy). Components are plain JSON data. */
export function translated(data: Record<string, unknown>, dx: number, dy: number): Record<string, unknown> {
  const out = JSON.parse(JSON.stringify(data)) as Record<string, Record<string, unknown>>;
  if (dx === 0 && dy === 0) return out;
  for (const [name, c] of Object.entries(out)) {
    const shift = TRANSLATE[name];
    if (shift === undefined) throw new Error(`translated: component "${name}" has no translation table entry`);
    if (shift) shift(c, dx, dy);
  }
  return out;
}
