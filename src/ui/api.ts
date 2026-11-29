import type { CallerInfo, CommsLine, ReadoutRow, UiHolo, UiHoloRequest } from './comms/types';
import type { UiDeploy, UiJumpWarnings, UiSellGood, UiStarArt, UiStarmap, UiStarMarket, UiStarRoute } from './starmapApi';
import type { CreateStarmapGpu } from './starmapGpu';
import type { UiCrewDetail, UiOpinionHover } from './crewDetailApi';
export type * from './crewDetailApi';
import type { Command, SimEvent, WorkCategory } from '../sim';
import type { DoorInfo } from '../sim/doorInfo';

/** Minimal store contract (Svelte-compatible) so ui need not import app internals. */
export interface Subscribable<T> {
  subscribe(run: (value: T) => void): () => void;
}

/** A sim event after a tick, or a command as it is queued (by the UI, input or the sim's own AI): what the lessons engine listens to. */
export type UiSignal = { kind: 'event'; event: SimEvent } | { kind: 'command'; command: Command };

/** A crew figure's look: species and role content ids (the role sets the outfit) and the appearance seed (hair, colours). */
export interface UiLook {
  species: string;
  role: string;
  appearanceSeed: number;
}

export interface UiSnapshot {
  tick: number;
  /** The ship clock (#412): day from 1, hour 0..23, minute. */
  clock: { day: number; hour: number; minute: number };
  /** The starmap turn: what the HUD shows and the save records. */
  turn: number;
  speed: 0 | 1 | 2 | 3;
  paused: boolean;
  entityCount: number;
  fps: number;
  frameMs: number;
  tickMs: number;
  seed: number;
  zoom: number;
  sprites: number;
}

/** The game session: a notice shown once on start (an old save could not be loaded), and why the game was lost (null while it goes on). */
export interface UiSession {
  notice: string | null;
  lost: string | null;
  /** How the run went, filled in with `lost` (the game-over screen). */
  summary?: UiRunSummary | null;
}

/** The game-over screen's numbers: game time survived (seconds), jumps, the most credits held at once and the credits at the end. */
export interface UiRunSummary {
  seconds: number;
  jumps: number;
  bestCredits: number;
  credits: number;
  /** The Load list has a snapshot from before the last fight (offered on the game-over screen). */
  hasPrecombat: boolean;
}

/** The tutorial goal chain: act `act` of `acts`, its title, what finishing it pays (a short line), and its goals. */
export interface UiGoals {
  act: number;
  acts: number;
  title: string;
  reward: string;
  goals: { id: string; title: string; text: string; done: boolean }[];
}

/**
 * The ship cannot pay for any jump (null while it can). `canCall`: no fuel on sale here, so a distress call is allowed; `blocker` otherwise says why not
 * ('fuelOnSale': buy it at the station). `pending`: a tug is on its way, `turnsLeft` turns off. `fuel` / `unit` / `total` is the tug's offer.
 */
export interface UiStranded {
  need: number;
  have: number;
  canCall: boolean;
  blocker: string;
  pending: { turnsLeft: number } | null;
  fuel: number;
  unit: number;
  total: number;
  credits: number;
}

/** A loose stack on a floor tile. */
export interface UiStack {
  item: string;
  name: string;
  count: number;
  /** A delivery crate: its job (for `jobs.openCrate`), what it holds and where it goes. */
  crate: { job: number; title: string; to: string } | null;
}

export interface UiInspect {
  /** The ship (ShipC entity id) the tile belongs to: the `ship` of tile commands. */
  ship: number;
  /** Its grid number, for the readout only. */
  grid: number;
  /** Sector tile (what commands take). */
  x: number;
  y: number;
  /** The same tile in its ship's local tiles (from the grid's top-left), for the readouts. */
  local: { x: number; y: number };
  /** The loose item stack on the tile, or null. */
  stack: UiStack | null;
  structName: string;
  room: number;
  fields: { name: string; value: number }[];
  /** A player job on the tile (forcing a door...), with its progress, or null. */
  job: { kind: string; progress: number; work: number } | null;
  /** True when the tile is a door that can have a vent (the sim's answer; an airlock's door cannot). */
  ventable: boolean;
  /** The door's state and the two sides it joins (the sim's `doorInfo`), or null on a tile that is not a door. */
  door: DoorInfo | null;
  selected: boolean;
}

export interface UiCrew {
  id: number;
  name: string;
  role: string;
  activity: string;
  /** The mental break they are in, in a few words ("Panicking", "Refusing work"), or absent. */
  broke?: string;
  /** 0..100, 100 = fully rested. */
  rest: number;
  /** 0..100, 100 = fed; null for crew that never eat (robots, enemies). */
  hunger: number | null;
  /** Mood 0..100 with its reasons (label and points, biggest first) and what it does to work; null for crew without moods. */
  /** `strain`: what can set off a break now whatever the mood ("the dark"), '' for nothing. */
  mood: { value: number; factors: { label: string; value: number }[]; workMult: number; strain: string } | null;
  drafted: boolean;
  /** A machine (a robot: a mover run by the AI core, not crew proper): the crew bar leaves it out. */
  mechanical: boolean;
  /** Human-readable current job, or null. */
  job: string | null;
  priorities: Record<WorkCategory, number>;
  /** The crew member's 24 schedule blocks, hour 0 first (#412), and the block in force now (Work while on call); null without a schedule. */
  schedule: { hours: ('any' | 'work' | 'sleep' | 'free')[]; now: 'any' | 'work' | 'sleep' | 'free' } | null;
  /** The default priorities (from their skills, or a crew kind's fixed ones), for "differs from default" marks and reset. */
  defaults: Record<WorkCategory, number>;
  /** Work categories they won't do (docs/TRAITS.md 10.10), with the reason: the grid shows the cell locked. */
  wontDo: Partial<Record<WorkCategory, string>>;
  hp: number;
  maxHp: number;
  dead: boolean;
  /** Present while downed: seconds until bleed-out and whether stabilized in a bed. */
  downed: { bleed: number; stabilized: boolean } | null;
  /** Name of the crew member carrying this one, or null. */
  carriedBy: string | null;
  carrying: { item: string; count: number } | null;
  /**
   * Which side: the player's crew, a passenger living aboard (a lodging guest), a visitor aboard by the ship's leave who does not live there (an
   * inspector, a yard contractor: `visit` names them), or another side's crew standing on a grid the player's crew is on.
   */
  side: 'own' | 'guest' | 'visitor' | 'enemy';
  /** For a visitor: what they are aboard as ('Inspector', 'Contractor', 'Visitor'). */
  visit?: string;
  /** Ship they stand on (ShipC entity id; 0 = aboard a shuttle), and a label for where they are. */
  ship: number;
  where: string;
  /** Not on the home ship. */
  away: boolean;
  /** Wielded hand weapon, or null for bare hands. */
  weapon: { item: string; name: string; ranged: boolean; damage: number; range: number } | null;
  /** Hand weapons in storage on their grid that they could fetch. */
  arms: { item: string; name: string; count: number }[];
  surrendered: boolean;
  prisoner: boolean;
  /** A prisoner's seal order (stasis/order.ts): marked for sealing, and why they cannot be (no wheel with room...). Null for anyone else. */
  seal: { marked: boolean; refusal: string | null; wait: string | null } | null;
  /** A frozen prisoner's slab: where it is, who carts it and where to, its reserve. Null for anyone not in stasis. */
  stasis: UiStasis | null;
  inert: boolean;
  fight: UiFight | null;
  /** The EVA suit being worn: seconds of air left of `max`, and whether the tank is low or the wearer is outside on the hull. Null when not suited. */
  /** Needs no air, so never wears a suit (robots). */
  airless: boolean;
  /** The hovering shuttle this suited crew member came out of (they can float back to it), or null. */
  evaShuttle: number | null;
  suit: { air: number; max: number; low: boolean; outside: boolean } | null;
  /** The nearest usable airlock on their grid (to put a suit on: any has one, #416); null when none or they cannot wear one. */
  suitAt: { id: number } | null;
  /** Traits (docs/TRAITS.md): name, kind, flavour and the exact effect (for the hover). */
  traits: UiTrait[];
  /** Skills worth showing (above 0 now, or in the role): current level against the role's baseline. */
  skills: UiSkill[];
}

export interface UiTrait {
  id: string;
  name: string;
  kind: 'behaviour' | 'phobia' | 'habit' | 'tradeoff' | 'texture';
  flavour: string;
  effect: string;
}

export interface UiSkill {
  skill: string;
  /** Current level (rolled start, XP and traits). */
  value: number;
  /** The role's level (0 for an off-role skill). */
  base: number;
}

export interface UiFight {
  mode: 'idle' | 'engage' | 'flee';
  /** Shoots hostiles on its own (drafted crew). */
  engage: boolean;
  target: string | null;
  targetId: number;
  /** The player ordered this target. */
  ordered: boolean;
  /** Seconds until the next attack, and the weapon's cooldown. */
  cooldown: number;
  cooldownMax: number;
  /** Cover against its current target, or null with no target in sight. */
  cover: 'none' | 'partial' | 'full' | null;
}

/** A placed module, for the inspector and the debug panel. */
/** A reactor's fuel store or a battery bank's charge (app/reserveSnapshot.ts). */
export interface UiReserve {
  kind: 'fuel' | 'charge';
  /** What is held: the fuel's name, or 'Charge'. */
  label: string;
  have: number;
  max: number;
  /** One line on what it is doing / what is wrong. */
  note: string;
  /** Under the refill line (fuel) or empty (charge): shown as a warning. */
  low: boolean;
}

/** A stasis wheel slot: no slab, an empty slab ready for sealing, or a prisoner's full slab (their name and the slab's reserve, 0..100). */
export type UiWheelSlot =
  | { kind: 'none' }
  | { kind: 'empty' }
  | { kind: 'full'; crew: number; name: string; reserve: number; draining: boolean };

/** A frozen prisoner's slab for their inspector: where it is (text), the wheel or carrier to jump to, where a cart is taking it, its reserve (0..100). */
export interface UiStasis {
  where: string;
  wheel: number | null;
  carrier: { id: number; name: string } | null;
  to: string | null;
  reserve: number;
  draining: boolean;
  /** On its way (on a hover cart or in a shuttle): a release waits until it is set down. */
  inTransit: boolean;
}

export interface UiModule {
  id: number;
  /** The ship it is on (ShipC entity id): the `ship` of module commands. */
  ship: number;
  def: string;
  name: string;
  /** Sector tile of the top-left footprint tile (what commands take). */
  x: number;
  y: number;
  /** The same tile in its ship's local tiles, for the readouts. */
  local: { x: number; y: number };
  hp: number;
  maxHp: number;
  /** Ordered to the top of the repair queue (module.priorityRepair). */
  repairFirst: boolean;
  powerPriority: number;
  enabled: boolean;
  powered: boolean;
  /** Units per second: positive supplies, negative draws. */
  power: number;
  /** A reactor's fuel store or a battery bank's charge (null for other modules). */
  reserve: UiReserve | null;
  /** A stasis wheel's slots in order, slot 0 at the hatch (null for other modules). */
  wheel: UiWheelSlot[] | null;
  /** Holds items (has a storage panel). */
  storage: boolean;
  /** Crafts recipes (has a production panel). */
  crafting: boolean;
  /** A research module (the inspector opens the research panel). */
  research: boolean;
  /** A hydroponics bed's crop and growth (null for other modules). */
  plot: UiPlot | null;
  /** Draws no power right now by its own rule (a bed with nothing growing): shown as idle, not as unpowered. */
  idle: boolean;
  /** Robot bay state (null for other modules). */
  bay: UiRobotBay | null;
  /** Drone bay state (null for other modules). */
  droneBay: UiDroneBay | null;
  /** The upgrade slot (null for a module with none). */
  upgradeSlot: UiUpgradeSlot | null;
}

/** A foe's weapon module as the read-only combat inspector shows it (no controls). */
export interface UiFoeModule {
  id: number;
  name: string;
  /** The ship it is on. */
  ship: string;
  hp: number;
  maxHp: number;
  powered: boolean;
  /** Its upgrade slot kind (null = no slot) and what is fitted in it. */
  slot: string | null;
  upgrade: { item: string; name: string; effects: string[]; renames: boolean } | null;
}

/** An upgrade item as the slot panel lists it. */
export interface UiUpgradeItem {
  item: string;
  name: string;
  /** What it does, one line each. */
  effects: string[];
  /** Units in cargo (a fitted one counts none). */
  count: number;
}

/** A module's upgrade slot: what is fitted, what the crew are doing about it, and what cargo could go in. */
export interface UiUpgradeSlot {
  fitted: UiUpgradeItem | null;
  /** A fit or remove job is posted: the item going in (null = a removal), `working` once an engineer is at it (the module is offline). */
  job: { item: UiUpgradeItem | null; working: boolean } | null;
  /** Upgrades in cargo that fit this module. */
  options: UiUpgradeItem[];
}

/** A stat line of a module in the research panel; `delta` is against the tier below ("+2", "-2 s"), `good` when that is an improvement. */
export interface UiResearchStat {
  label: string;
  value: string;
  delta: string | null;
  good: boolean;
}

/**
 * One node of the research tree: a module the ship starts with (a root, `project` false) or a project unlocking one. `parents` are node ids
 * (prerequisites, drawn to its left). Status: known; open (every prerequisite known or queued: the only nodes that can be picked);
 * queued / active (`pos` is its place in the queue); locked.
 */
export interface UiResearchNode {
  id: string;
  name: string;
  band: string;
  parents: string[];
  project: boolean; find?: string; // the find item of a study (`ResearchDef.find`): labelled "study" instead of "research", its icon shown
  status: 'known' | 'open' | 'queued' | 'active' | 'locked';
  pos: number | null; blocker: string | null; /* `queueBlocker`'s reason the sim would refuse it now */
  /** The module def the node is about (its art, footprint, stats). */
  module: string;
  /** "Power · 2x3". */
  sub: string;
  stats: UiResearchStat[];
  cost: (UiCost & { have: number })[];
  /** Work time at one worker with no science. */
  seconds: number;
  progress: number;
  /** Placement overrides from the project (see `ResearchDef.col`). */
  col?: number;
  row?: number;
}

export interface UiResearch {
  /** The ship the commands take. */
  ship: number;
  /** Research modules that can work, and crew standing at them now. */
  labs: number;
  workers: number;
  bands: { id: string; name: string }[];
  nodes: UiResearchNode[];
  /** Project ids in queue order (the first is the active one once paid). */
  queue: string[];
}

/** A drone bay for its panel: each slot's drone, and how many of the ship's drones its AI core lets out at once. */
export interface UiDroneBay {
  slots: ({ id: number; name: string; state: 'docked' | 'launch' | 'out' | 'home' | 'land' | 'down'; doing: string; charge: number; hp: number; maxHp: number; /** What it carries (its supply item's name) and how much, or null for a drone with no supply. */ supply: { name: string; have: number; cap: number } | null } | null)[];
  /** Drones of this ship out of their bays now, and the core's cap (0: no live AI core, drones are inert). */
  out: number;
  cap: number;
}

export interface UiRobotBay {
  /** The robot that calls this bay home. */
  occupant: { id: number; name: string; role: string; charging: boolean; charge: number; hp: number; maxHp: number } | null;
  /** Assembly under way: progress 0..1, and whether it still waits for materials. */
  assembling: { role: string; name: string; progress: number; waiting: boolean; cost: UiCost[] } | null;
  /** Robot types this bay can build. */
  options: { role: string; name: string; seconds: number; cost: (UiCost & { have: number })[] }[];
}

/** An item amount with its display name. */
/** A module under construction (a blueprint job): what it needs, who works on it, and why it is stuck (if it is). */
export interface UiSite {
  /** The job entity id (selection key). */
  id: number;
  ship: number;
  def: string;
  name: string;
  /** Sector tile of the top-left footprint tile (what commands take), and the same in the ship's local tiles. */
  x: number;
  y: number;
  local: { x: number; y: number };
  w: number;
  h: number;
  /** 0..1 */
  frac: number;
  /** Seconds of work left at the builder's speed (hauling not counted), or null with nobody able to build. */
  etaSec: number | null;
  state: 'blocked' | 'waiting' | 'building';
  /** Why it is stuck ('' when it is not): "Missing 6 metal", "Nobody can reach the site". */
  reason: string;
  materials: { item: string; name: string; need: number; delivered: number; inTransit: number; missing: number }[];
  builders: { id: number; name: string }[];
  haulers: { id: number; name: string }[];
}

export interface UiCost {
  item: string;
  name: string;
  count: number;
}

export interface UiItemDef {
  id: string;
  name: string;
  stackSize: number;
  /** Crew can eat it. */
  food: boolean;
}

export interface UiRecipe {
  id: string;
  name: string;
  /** Module def id of the station. */
  station: string;
  inputs: UiCost[];
  outputs: UiCost[];
  /** Seconds of work at work speed 1. */
  seconds: number;
  /** The cook's skill sets the output's quality: the tiers (item names, worst first) and the skill level each needs (meals). */
  quality?: { skill: string; tiers: { minSkill: number; name: string }[] };
}

/** Where an item sprite sits in a sheet, for CSS icons. */
export interface UiIcon {
  src: string;
  x: number;
  y: number;
  w: number;
  h: number;
  sheetW: number;
  sheetH: number;
  /** A UI icon (`<item>.icon`): pixel art drawn at a whole-number scale only, 1x in its 40 px box. */
  ui?: boolean;
  /** For a UI icon: the item's floor-stack frame, shown instead in a box too small for the icon at 1x. */
  floor?: UiIcon;
}

/** Ship-wide totals of one item. */
export interface UiStock {
  item: string;
  name: string;
  floor: number;
  stored: number;
  carried: number;
}

export interface UiStorage {
  id: number;
  capacity: number;
  /** Accepted item ids, or null for everything. */
  filter: string[] | null;
  stacks: { item: string; count: number }[];
}

export interface UiOrder {
  recipe: string;
  name: string;
  mode: 'count' | 'keep';
  target: number;
  done: number;
  /** 'keep' orders: units in stock of the first output. */
  have: number;
  /** Inputs of one batch that are not in stock in the needed amount (item names). */
  missing: string[];
  /** The order the station is working on now. */
  active: boolean;
}

/** A crop a hydroponics bed can be set to. */
export interface UiCrop {
  id: string;
  name: string;
  /** The item a harvest yields, and its name. */
  item: string;
  itemName: string;
  yield: number;
  growSec: number;
  water: number;
  blurb: string;
}

/** A hydroponics bed: what it is set to sow, what is in the soil and how far it has grown. */
export interface UiPlot {
  /** The crop id the bed sows next, or null. */
  crop: string | null;
  /** The crop id in the soil, or null. */
  planted: string | null;
  plantedName: string | null;
  state: 'fallow' | 'growing' | 'ready';
  /** 0..1, 1 once ready. */
  progress: number;
  /** One line on what the bed is waiting for. */
  note: string;
  /** Ship stock of the sown crop's item. */
  stock: number;
  crops: UiCrop[];
}

export interface UiFab {
  id: number;
  orders: UiOrder[];
  /** Craft job now, or null. */
  job: { name: string; progress: number; phase: 'materials' | 'power' | 'crafting' | 'ready' } | null;
  /** Recipe ids of this station whose blueprint is not known yet (research it first); the picker shows them locked. */
  locked: string[];
}

/** A module the build menu offers. */
export interface UiModuleDef {
  id: string;
  name: string;
  w: number;
  h: number;
  power: number;
  cost: UiCost[];
  /** Build catalog tab. */
  category: 'structure' | 'power' | 'systems' | 'life' | 'furniture' | 'production' | 'storage' | 'defence' | 'utility';
  description: string;
  /** Access tiles (offsets from the footprint's top-left at rotation 0): `access` then `extraAccess`, empty for none. */
  access: [number, number][];
  /** Facts for the popover besides cost: power, operator, shield layers, capacity... */
  facts: { label: string; value: string; tone?: 'warn' }[];
  /** Tier name ("Mk I", "Mk II", "Mk III") of a module that comes in tiers, else null. */
  tier: string | null;
  /** The build card group the module folds into (a tier family's Mk I id, or a content `buildGroup`), else null: one card per group. */
  group: string | null;
  /** The short chip label of the module in its group's popover (content `variantLabel`), else null (tiers use their Mk name). */
  variantLabel: string | null;
  /** Locked: its blueprint is not known yet. */
  locked?: boolean;
  /** Where to get the blueprint ("Blueprint: research stations"), or null for a basic module. */
  lockHint: string | null;
}

/** A module's art rendered to an image (see render/moduleThumb). */
export interface UiThumb {
  url: string;
  w: number;
  h: number;
  /** Centre of the footprint's front tile inside the image. */
  ax: number;
  ay: number;
}

/** Crew food: units of food in stock, how many crew eat, rations used per hour at the current rate and hours left (null with no eaters). */
export interface UiFood {
  units: number;
  eaters: number;
  perHour: number;
  hours: number | null;
}

/** The player's notoriety (sim galaxy/heat.ts): wanted by the law from `wantedAt`; `hunters` names the factions with a hunter fleet out; clearing it at a pirate den costs `clearCost` (`clearBlocker` says why not, when not). */
export interface UiHeat {
  notoriety: number;
  wanted: boolean;
  wantedAt: number;
  hunters: string[];
  clearCost: number;
  clearBlocker: string | null;
}

/**
 * A station job (sim galaxy/jobs.ts) as the board shows it: an offer (`id` null) or one the player holds. `where` is the delivery's destination or the
 * bounty target's node, `hops` how many jumps away it is (null when out of the known map), `here` that the player is there; `ready` that a delivery's crate is aboard.
 */
/** A ship's fighting strength as the job card shows it: working guns, shield layers, size (interior area). */
export interface UiStrength {
  guns: number;
  shields: number;
  hull: number;
}
/** How a target compares with the player's ship. */
export type UiStrengthRead = 'outmatched' | 'even' | 'weaker';

export interface UiJob {
  key: string;
  id: number | null;
  kind: 'delivery' | 'bounty' | 'survey' | 'passage';
  issuer: string;
  title: string;
  detail: string;
  reward: number;
  turnsLeft: number;
  where: string;
  hops: number | null;
  here: boolean;
  ready: boolean;
  /** Bounty only: the target ship's strength (what it is generated with when you arrive) and how it compares with yours. */
  target: { strength: UiStrength; read: UiStrengthRead | null } | null;
}

/** A finished bounty or survey that can be handed in at the station the player is at. */
export interface UiClaim {
  id: number;
  kind: 'bounty' | 'survey';
  issuer: string;
  title: string;
  reward: number;
  here: boolean;
}

/** The job board: offers at the node the player is at (`here` its name, null when jobs cannot be taken now: in hyperspace or an event grid), and the jobs they hold (at most `max`). */
export interface UiJobs {
  here: string | null;
  offers: UiJob[];
  active: UiJob[];
  /** Finished bounties and surveys the station here takes in (never kept on screen anywhere else). */
  handIn: UiClaim[];
  /** Passage cards passengers aboard have posted (galaxy/passage.ts), to accept or refuse wherever the ship is. */
  asked: UiJob[];
  max: number;
  /** The player's own ship, for comparing with a bounty target. */
  mine: UiStrength | null;
}

export interface UiStats {
  supply: number;
  demand: number;
  /** Reactor fuel in the stores of all reactors / what they hold full, and the battery banks' charge / capacity; null when the ship has none. */
  fuel: { have: number; max: number } | null;
  battery: { have: number; max: number } | null;
  food: UiFood;
  heat: UiHeat;
  /** Average O2 (kPa) of rooms with crew in them, or null when nobody is inside one. */
  o2: number | null;
  /** Ship size (interior area) against what the working engines carry: the ship panel's "Size N / M" (interior area). */
  hull: { tiles: number; capacity: number };
}

/** One option of an open decision. `reasons` explain why it is greyed out; `odds` is the skill check, if any. */
export interface UiStoryChoice {
  id: string;
  label: string;
  hint: string | null;
  enabled: boolean;
  reasons: string[];
  odds: { pct: number; label: string } | null;
  /** Items it spends, e.g. "20x Scrap". */
  cost: string[];
  /** A remote action already taken (scan, hail): shown as done, not as a locked choice. */
  done?: boolean;
  /** Set on a remote action (hail, scan, probe): the signal window gives it a header button instead of a footer one. */
  remote?: 'hail' | 'scan' | 'probe';
}

/**
 * A signal's comms window as plain data (src/ui/comms): the caller, the transcript so far, the scan's callouts and readout, and the ship to draw.
 * Built in app/comms/storyComms.ts from the open signal; null for a decision with no scene behind it.
 */
export interface UiComms {
  /** The caller's card (before a hail: "Unknown skiff" and a transponder line), the portrait look (null before a hail or for a scene with no ship) and the stutter flag. */
  caller: CallerInfo | null;
  look: UiLook | null;
  stutter: boolean;
  hailed: boolean;
  scanned: boolean;
  /** The remote choices that raise them (null: this signal has none, or it was done). */
  hailChoice: string | null;
  scanChoice: string | null;
  /** What the next sensor action is ('scan', or 'probe' once scanned): the sensor header's button label. */
  scanKind: 'scan' | 'probe' | null;
  transcript: CommsLine[];
  hint: string | null;
  goods: { item: string; name: string; count: number }[];
  credits?: number;
  /** The ship to draw as the hologram (null: a scene with no ship, a derelict), the screen's corner tag, the callouts (anchor kind, label, value) and the readout. */
  holo: UiHoloRequest | null;
  hullTitle: string | null;
  scanHint: string | null;
  callouts: { id: string; label: string; value: string }[];
  readout: ReadoutRow[];
}

/** What a remote action revealed about one ship of a signal's scene. */
export interface UiIntel {
  kind: 'scan' | 'hail';
  ship: string;
  /** A scan: labelled readings (transponder, hull, crew aboard). */
  rows: { label: string; value: string }[];
  /** A hail: what they say, the goods they offer and the credits they have to buy with. */
  quote?: string;
  stock?: { item: string; name: string; count: number }[];
  credits?: number;
}

/** The event system as the UI sees it: the open decision (the game pauses on it) and the last result. */
export interface UiStory {
  /** `intel`: what remote actions (a scan, a hail) have revealed about the signal's scene so far. */
  active: { event: string; title: string; text: string; choices: UiStoryChoice[]; intel: UiIntel[]; comms: UiComms | null } | null;
  last: { tick: number; title: string; choice: string; success: boolean | null; text: string; lines: string[] } | null;
}

/** What a log entry or an alert is about, so a click can jump to it. A node is a starmap node id. */
export type UiSubject =
  | { kind: 'tile'; x: number; y: number }
  | { kind: 'crew'; id: number }
  | { kind: 'ship'; id: number }
  | { kind: 'node'; id: string };

/** Alerts are urgent things only (see EVENT_ROUTE in app/eventRoute.ts); everything else is log-only. */
export type UiAlertKind =
  | 'fire.started' | 'hull.breach' | 'power.shortage' | 'o2.low' | 'crew.downed' | 'suit.airLow' | 'suit.airOut' | 'crew.airUnreachable' | 'away.stranded' | 'crew.starving' | 'crew.break'
  | 'combat.started' | 'creatures.aboard' | 'galaxy.incomingHostile' | 'story.lead' | 'fight.report' | 'boarders.stranded' | 'save.failed' | 'crew.asksToJoin'
  | 'inspect.waiting' | 'inspect.blocked' | 'ship.disabled' | 'fuel.low' | 'fuel.out' | 'core.lost' | 'vehicle.lost' | 'ship.yielded' | 'stasis.failing' | 'hunters.here' | 'fight.nearby';

export type UiLogKind =
  | 'fire' | 'breach' | 'crew.downed' | 'crew.died' | 'crew.rescued' | 'module.destroyed' | 'combat' | 'ship.disabled' | 'ship.destroyed'
  | 'ship.fled' | 'ship.captured' | 'hail' | 'trade' | 'production' | 'container' | 'story' | 'lost'
  | 'payout' | 'kill' | 'warning' | 'job' | 'mining' | 'transfer' | 'galaxy' | 'outpost' | 'creatures' | 'crew' | 'boarding';

/** One happening in the ship's log (the full record, not an ongoing state like an alert). */
export interface UiLogEntry {
  id: number;
  /** Sim tick it happened on. */
  tick: number;
  kind: UiLogKind;
  tone: 'info' | 'good' | 'warn' | 'bad';
  text: string;
  /** How many times in a row this happened (same text as the entry before). */
  count: number;
  /** Where a click on the entry goes, when the event has a subject. */
  subject?: UiSubject;
  /** Credits gained (a payout, sale or bounty): the entry shows `+N ₵` and pulses briefly. */
  amount?: number;
  /** Wall-clock ms when the entry was added or last folded into; drives the brief highlight. */
  born: number;
  /** Destructions on one ship that fold into this line (module names), so more can join while the window is open. */
  fold?: { ship: number; enemy: boolean; names: string[] };
}

/** A weapon module of the player's ship. */
export interface UiWeapon {
  id: number;
  /** The module's full name (the card's tooltip). */
  name: string;
  /** One-line display name for the card (WeaponDef.shortName, else the module name). */
  short: string;
  /** 0..1. */
  charge: number;
  /** Missiles in stock for ammo weapons, null for weapons that use none. */
  ammo: number | null;
  ion: boolean;
  powered: boolean;
  /** `auto` fires when charged; `hold` waits for a volley or for the player to aim it (then it fires once and stays on hold). */
  mode: 'auto' | 'hold';
  /** Own target label, or null when it uses the ship-wide one. */
  target: string | null;
  /** Module id of the own target (0 = whole ship or none). */
  targetModuleId: number;
  /** A blind tile aim (sector tile), or null. */
  targetTile: { x: number; y: number } | null;
  /** The upgrade fitted in its slot (item id, name, what it does), or null. */
  upgrade: UiUpgradeInfo | null;
  /** An engineer is fitting or removing its upgrade: it is offline. */
  fitting: boolean;
  /** Its upgrade slot kind (null = no slot). */
  slot: string | null;
}

/** A console of the player's ship and who runs it. */
export interface UiConsole {
  id: number;
  kind: 'weapons' | 'shields' | 'helm';
  name: string;
  operator: string | null;
  /** Crew member who took the console job and is walking there (null when nobody is on the way). */
  enRoute: string | null;
  /** Why an empty console stays empty ("nobody has Operating priority 1 or 2"), when there is a reason worth saying. */
  why?: string | null;
  powered: boolean;
}

/** A module of a ship in combat, for target lists. */
export interface UiShipModule {
  id: number;
  name: string;
  kind: 'weapon' | 'shield' | 'engine' | 'other';
  hp: number;
  maxHp: number;
  ion: boolean;
  /** Has power (an engine module counts as online when it is powered and intact). */
  powered: boolean;
}

/** An enemy shot aimed at your ship: the weapon's name and the seconds until it lands (charge left plus flight). */
export interface UiIncoming {
  /** The firing weapon's entity id (stable while the shot lives). */
  id: number;
  /** Its colour (0xRRGGBB), the same in the timeline and in the world. */
  color: number;
  name: string;
  eta: number;
  flying: boolean;
}

/** An enemy weapon's charge, for the telegraph on the enemy panel. */
export interface UiEnemyWeapon {
  id: number;
  name: string;
  /** 0..1. */
  charge: number;
  /** 0..1: the charge at which it commits its aim (the last seconds before it can fire). */
  commitAt: number;
  /** It has committed an aim at the player's ship: a marker shows where. */
  committed: boolean;
  /** It is not charging (unpowered, ion-struck, destroyed or its console unmanned). */
  stalled: boolean;
  /** The module is destroyed. */
  destroyed: boolean;
  /** Its ship has yielded (`shipCanAct`): nothing charges or fires until the player answers. */
  standDown: boolean;
  /** Seconds until its committed shot lands on your ship (charge left plus flight), or null while it has none. */
  eta: number | null;
  /** One of its shots is in flight to your ship and it has no new aim yet. */
  fired: boolean;
  /** Its shot colour (0xRRGGBB), the same as its line in the world and its marker on the incoming timeline. */
  color: number;
  /** The upgrade fitted in the weapon (a scan reads it off the card), or null. */
  upgrade: UiUpgradeInfo | null;
}

export interface UiShipCombat {
  /** ShipC entity id: the key of the ship everywhere in the UI and in commands. */
  ship: number;
  name: string;
  /** Faction display name (the galaxy faction that fields it, else its combat side) and its role as a class label (null when it has none). */
  faction: string;
  klass: string | null;
  /** Sector tile of the ship's top-left corner (a tile aim is shown relative to it). */
  x: number;
  y: number;
  state: 'active' | 'disabled' | 'wreck' | 'fled' | 'prize';
  /** A dormant hostile (pirate den) not yet provoked: listed (it can be targeted) but it does not light the hostiles button. */
  dormant?: boolean;
  /** Not hostile to the player (listed at battle stations): aiming at it does nothing, a shot fired at it turns it hostile. */
  neutral?: boolean;
  /** Allied to the player: the card tags it Friendly and drops the red hostile frame. Nothing sets it yet (no allied ships are listed). */
  friendly?: boolean;
  /** 0..1 hull and module integrity. */
  integrity: number;
  shield: { layers: number; max: number; /** 0..1 toward the next layer. */ progress: number };
  /**
   * Combat heat: 0..max. `lockout` and `venting` are seconds left (0 = not). Heat falls only while the shields are down, so `cooling` says whether it does now.
   * `overcharge` per system: seconds active (`left`) and seconds until it can start again (`cooldown`).
   */
  heat: {
    value: number; max: number; lockout: number; venting: number; cooling: boolean;
    overcharge: Record<'weapons' | 'shields' | 'engines', { left: number; cooldown: number }>;
  };
  /** 0..1 chance a shot misses. */
  evasion: number;
  hold: boolean;
  /** FTL charge seconds and the seconds needed to flee. */
  ftl: number;
  ftlMax: number;
  /** Ship-wide target, with a label. */
  target: { ship: number; moduleId: number; label: string; tile?: { x: number; y: number } } | null;
  modules: UiShipModule[];
  /** Weapon charges of a hostile ship (absent on the player's). */
  charges?: UiEnemyWeapon[];
}

/** The player's boarding parties on one hostile ship: who is aboard, the sabotage under way, and what would hurt them. */
export interface UiBoarding {
  /** The hostile ShipC entity the party is on. */
  ship: number;
  /** That ship's name, for the card's legend when parties are aboard more than one ship. */
  shipName: string;
  party: { id: number; name: string; /** 0..1 */ hp: number; state: 'sabotage' | 'paused' | 'fighting' | 'holding' | 'returning' | 'down'; /** The module they were ordered to wreck (0 = none). */ module: number }[];
  /** One row per module being wrecked: 'active' while a boarder works on it, 'paused' once every one of them has broken off to fight. */
  sabotage: { module: number; name: string; hp: number; maxHp: number; state: 'active' | 'paused'; crew: string[]; crewIds: number[] }[];
  /** Friendly fire: your aims (ship-wide or per weapon) that land on a room where your own crew stand. */
  fireOn: { by: string; at: string; crew: string[] }[];
  /** A shuttle of yours is docked here and someone can still be sent back to it. */
  canRecall: boolean;
}

/** The player's FTL drive and its charge order (the starmap's and the ship panel's Charge FTL button). */
export interface UiFtl {
  /** ShipC entity id: the `ship` of `ftl.charge`. */
  ship: number;
  /** idle, ordered but nobody seated yet, a crew member walking to the helm, charging at the helm, or full. */
  state: 'idle' | 'waiting' | 'heading' | 'charging' | 'ready';
  /** Why the drive cannot charge now (null = it can). */
  blocker: 'noShip' | 'notActive' | 'noHelm' | 'helmOffline' | 'noEngines' | 'noCrewAboard' | null;
  charge: number;
  max: number;
  /** A charge order stands, and a jump is queued behind it. */
  ordered: boolean;
  queued: boolean;
  /** The crew member heading to or sitting at the helm. */
  pilot: string | null;
}

/** "Target in view" is armed: the next left-click on an enemy ship in the main view aims `weapon` (a weapon module id; null = every weapon). */
export interface UiAiming {
  weapon: number | null;
}

export interface UiCombat {
  inCombat: boolean;
  /** Battle stations (`combat.battleStations`): the combat view is up with no fight on (or kept up through one). */
  stations?: boolean;
  player: (UiShipCombat & { weapons: UiWeapon[]; consoles: UiConsole[]; /** Why the weapons are not firing ("No targets", "Weapons console unmanned"), null while they are. */ holdAll: boolean; idle: string | null; /** Enemy shots committed to or flying at your ship, soonest first. */ incoming: UiIncoming[] }) | null;
  /** Hostile ships (not fled), nearest first; at battle stations the other ships in play follow them (`neutral`). */
  enemies: UiShipCombat[];
}

/** A crew member as the shuttle panel lists them. `boarding` is the vehicle they are walking to (0 = none). */
export interface UiShuttleCrew {
  id: number;
  name: string;
  role: string;
  boarding: number;
  /** The ship (ShipC entity) the crew member stands on, 0 while aboard a vehicle. */
  ship: number;
  /** Health 0..1. */
  hp: number;
  /** Downed, stunned, carried or otherwise unable to act. */
  down: boolean;
}

export interface UiShuttle {
  id: number;
  name: string;
  state: 'stowed' | 'flying' | 'docked';
  hp: number;
  maxHp: number;
  /** Passenger seats (the pilot is extra). */
  capacity: number;
  pilot: UiShuttleCrew | null;
  passengers: UiShuttleCrew[];
  destination: 'dock' | 'bay' | 'hover' | null;
  /** Name of the ship it hovers beside, or null. */
  hoverShip: string | null;
  /** Whether crew can go out now (hovering, passengers aboard; the shuttle has a suit for each, #416). */
  canEva: boolean;
  /** Name of the ship it is docked at, or null. */
  dockShip: string | null;
  /** The trade run it is on (status text and the partner's name), or null. */
  trade: { status: string; partner: string } | null;
  /**
   * The base-logistics or away site run it is on (status text and the destination region's name), or null. `cancel` is what its Call off
   * sends (a ferry run comes home; a salvage site's order ends; another site calls its party home), `cancelLabel` the button's words.
   */
  ferry: { status: string; to: string; cancel: Command; cancelLabel: string } | null;
  /** Units its hold takes. */
  cargo: number;
  /** Free for a new base run (idle, not a pod, no trade run). */
  ferryFree: boolean;
  /** Module id of its home bay. */
  bay: number;
  /** Its home is an open landing pad (a surface base's), not a hangar bay. */
  pad: boolean;
  /** Crew can climb in or out here right now (stowed in the bay, or docked). */
  boardable: boolean;
  /** The ship whose floor crew board from (the boarding tile's): the home ship's bay, or the ship it is docked at. 0 if not boardable. */
  boardShip: number;
}

export interface UiShuttleAirlock {
  id: number;
  /** ShipC entity id of the ship it is on, and that ship's name. */
  shipId: number;
  ship: string;
  working: boolean;
  /** Another shuttle is docked or headed there. */
  busy: boolean;
  /** The airlock's tile in its ship's local tiles (readout only). */
  x: number;
  y: number;
}

/** A captured ship. `crewAboard` counts the player's crew still on it (scuttling needs none). */
export interface UiPrize {
  /** ShipC entity id. */
  ship: number;
  name: string;
  from: string;
  prisoners: { id: number; name: string; role: string; hp: number; maxHp: number; state: 'downed' | 'surrendered'; seal: { marked: boolean; refusal: string | null; wait: string | null } }[];
  crewAboard: number;
}

/** One item row of the trade window: stock on both sides and the unit prices. */
export interface UiTradeLine {
  item: string;
  name: string;
  /** Units in the trader's stock / in the player's storage. */
  theirs: number;
  mine: number;
  /** The part of each not already promised to a deal that waits (what a new order may use). */
  theirsFree?: number;
  mineFree?: number;
  /** Credits per unit: what they charge the player, and what they pay the player. */
  sell: number;
  buy: number;
  /** Sold as surplus (older, middle-grade gear: a military depot's). */
  surplus?: boolean;
  /** Contraband: only a black market takes it, and navy and corporation scans confiscate it. */
  contraband?: boolean; /** Named cyberware: its name shows in the named colour. */ named?: true;
}

/** A station's black-market services (sim blackmarket/): shown at the top of its trade window. */
export interface UiMarketServices {
  /** The set names ("Back-room dealer"), the share of value it pays for contraband (0.7 = 70%) and the fence rate when it has a fence (else null). */
  names: string[];
  contrabandRate: number;
  fence: number | null;
  /** Nobody starts a fight at its node, until someone breaks the truce. */
  truce: boolean;
  /** The truce is broken and the player is banned here. */
  banned: boolean;
  /** It has shady crew for hire. */
  shadyCrew: boolean;
}

export interface UiTradeOffer {
  id: number;
  give: { item: string; count: number }[];
  get: { item: string; count: number }[];
  barter: boolean;
  /** > 0 the player pays, < 0 they pay. */
  balance: number;
}

/** A person for hire aboard a station (sim galaxy/recruit.ts): `skills` are the role's, `cost` in credits, `coming` while the player's shuttle is fetching them. */
export interface UiRecruit {
  key: string;
  name: string;
  species: string;
  role: string;
  skills: string[];
  cost: number;
  coming: boolean;
  /** A black market's shady crew: the extra levels (already in `skills`) over the role's own. */
  shady?: number;
}

/** A module blueprint a station sells (sim galaxy/blueprintShop.ts). */
export interface UiBlueprint {
  def: string;
  name: string;
  tier: number;
  price: number;
  known: boolean;
  w: number;
  h: number;
  /** One line of what it does better than Mk I. */
  blurb: string;
}

/** A ship or station the player can hail. */
/** What a player wants to know about a station before dealing with it (stations only). */
export interface UiStationInfo {
  /** Owning faction and the player's standing with it; null for a station without a port. */
  owner: { name: string; tier: 'friendly' | 'neutral' | 'hostile' } | null;
  /** Plain services ('Trade', 'Fuel', 'Repair'). */
  services: string[];
  jobs: number;
  hire: number;
  /** Blueprints on sale here (empty without the service). */
  blueprints: UiBlueprint[];
  /** The port id `blueprint.buy` takes (empty without a port). */
  blueprintPort: string;
  market: UiStarMarket | null;
  /**
   * The port's price list (issue #222): each good it trades, what it pays for one ('buy') and asks for one ('sell'), and whether that is cheap or
   * dear for it now. Empty without a trading port.
   */
  prices: { name: string; buy: number; sell: number; tone: 'cheap' | 'dear' | '' }[];
  /** Notable stock in a few words ("Mk II shield gens", "Cheap fuel"). */
  hints: string[];
  /** Working airlocks to dock at. */
  docks: number;
  guns: number;
  /** Shield layers. */
  shields: number;
  /** Why the alarm is up, or null while calm. */
  alarm: string | null;
  /** The shipyard this station runs (hull expansion), or null. */
  yard: UiYardService | null;
  /** The starmap sprite of its type (`starmap.struct.*`). */
  sprite?: string;
  /** Its sensors: ships near it and a short log of the deals running with it. */
  traffic?: UiStationTraffic;
}

/** What a station's sensors show: contacts (positions in tiles from the station) and the newest deal lines. */
export interface UiStationTraffic {
  /** `fleet`: the starmap fleet sprite family ('player', 'trader', 'patrol', 'raider', 'miner'); `dir` its 0..7 facing (45 degree steps, as the starmap uses). */
  contacts: { id: number; kind: 'you' | 'shuttle' | 'ship'; dx: number; dy: number; label: string; fleet: string; dir: number }[];
  /** Docks not taken by a docked or reserved shuttle, of `docks`. */
  docksFree: number;
  /** Newest first, each stamped with the game clock as the top bar shows it. */
  log: { at: string; who: string; what: string }[];
}

/** What a station's shipyard offers. `price` is per tile now (the node's danger and the tier's multiplier included). */
export interface UiYardService {
  /** 'station' or 'hub'. */
  size: string;
  /** Hull tiles one visit builds. */
  cap: number;
  price: { credits: number; metal: number };
  /** The ship's size (interior area) against what its engines carry. */
  hull: { tiles: number; capacity: number };
}

/** The ship's planned outer hull (the build tools' Hull plan), checked: what can be built from the ship, what floats, what is in the way, the floor it shuts in. */
export interface UiHullPlan {
  /** The ship the plan belongs to (the `ship` of `hull.plan`), 0 when there is none. */
  ship: number;
  tiles: { x: number; y: number }[];
  connected: { x: number; y: number }[];
  loose: { x: number; y: number }[];
  blocked: { x: number; y: number }[];
  floor: { x: number; y: number }[];
  /** Tiles of the plan (with the floor it shuts in) that would leave part of the ship narrower than 3 tiles; empty when the plan is fine. */
  bad: { x: number; y: number }[];
  /** Hull tiles now and with every reachable planned tile built, against the engines' capacity. */
  hull: { now: number; afterAll: number; capacity: number };
}

/** What a yard would build of the plan on this visit, and for how much. `error` is the sim's reason code, `errorText` the sentence. */
export interface UiYardQuote {
  station: number;
  error: string | null;
  errorText: string;
  /** Tiles turned into hull now (outline plus floor), the floor they enclose, tiles planned in all, and tiles left for a later yard. */
  buy: number;
  floor: number;
  /** Tiles the quick planning pass trusses (outside the cap), and its fee in credits (part of `price`). */
  truss: number;
  fee: number;
  planned: number;
  rest: number;
  price: { credits: number; metal: number };
  afford: { credits: boolean; metal: boolean };
  cap: number;
  hull: { before: number; after: number; capacity: number };
}

/** The player's yard order: running, or just ended. `status` says what is happening. */
export interface UiYardOrder {
  id: number;
  station: number;
  live: boolean;
  phase: string;
  status: string;
  built: number;
  total: number;
  price: { credits: number; metal: number };
  /** Why it ended early, in words, or ''. */
  reason: string;
  /** The floor and wall tiles still to build (empty once the order has ended), for the overlay. */
  floor: { x: number; y: number }[];
  walls: { x: number; y: number }[];
}

/** The hull plan, a yard's quote for it (for the station panel that is open: null otherwise) and the order under way. */
export interface UiYard {
  plan: UiHullPlan;
  quote: UiYardQuote | null;
  order: UiYardOrder | null;
}

/** A held prisoner and what a station offers for them (the channel's Prisoners service; capture/offers.ts). */
export interface UiPrisonerDeal {
  id: number;
  name: string;
  /** The faction they were taken from, and how it regards the player (colours the name). */
  faction: string;
  tier: 'friendly' | 'neutral' | 'hostile';
  frozen: boolean;
  where: string;
  /** This station makes a deal for them (now, or once they are sealed and aboard), or has one under way: the Prisoners service shows only then. */
  wanted: boolean;
  /**
   * The station's offer: the button's label ("Ransom ₵240") and the line under it ("+2 Free Traders"); when not `ok`, no button (empty label) and one
   * line of where to take them or what has to happen first. `status`: a handover under way ("Loading your shuttle…" or, the station's shuttle, "Collecting…"; then "On the way to the station") in place of the
   * button, with `cancel` the deal to call off while it still can be.
   */
  offer: { ok: boolean; label: string; note: string; status?: string; cancel?: number };
}

export interface UiTradePartner {
  /** The trader entity: the ShipC entity of a ship, a plain trader entity for a station (no ship). Also the UI key of the node. */
  id: number;
  name: string;
  kind: 'ship' | 'station';
  /** A station (an immobile ship with a trader): it gets its own panel. */
  station: boolean;
  /** Trader kind ('Freighter'), or '' if it has no trade profile. */
  role: string;
  trades: boolean;
  hail: 'none' | 'answered' | 'refused';
  /** Why a refused hail was refused ('hostile', 'weaponsHot', 'silent', 'noTrade'). */
  reason: string;
  wallet: number;
  /** Their credits not already promised to a deal that waits. */
  walletFree?: number;
  rep: number;
  lines: UiTradeLine[];
  /** How a delivery would go: who flies ('them' | 'you') or the reject code that stops it, for goods going out / coming in. */
  out: { courier: string; error: string; cap: number };
  in: { courier: string; error: string; cap: number };
  offer: UiTradeOffer | null;
  distance: number;
  /** People for hire aboard (stations only), and the reject code that would stop a hiring run now ('' if it can go). */
  recruits: UiRecruit[];
  hireError: string;
  /** Stations only. */
  info?: UiStationInfo;
  /** Black-market services the station carries, or absent. */
  market?: UiMarketServices;
  /** Stations only: every prisoner the player holds and this station's offer for each. */
  prisoners?: UiPrisonerDeal[];
}

export interface UiTradeDeal {
  id: number;
  ship: number;
  partner: string;
  phase: string;
  status: string;
  courier: string;
  give: string;
  get: string;
  balance: number;
  barter: boolean;
  vehicle: number;
  live: boolean;
  cancellable: boolean;
  flying: boolean;
  /** A multi-trip order: the trip now running, how many there are, and the trips already settled ('' if none stopped early). */
  trip: { n: number; of: number; stopped: string } | null;
}

export interface UiTrade {
  credits: number;
  /** Credits not already promised to deals that wait (what a new order may spend). */
  free?: number;
  partners: UiTradePartner[];
  deals: UiTradeDeal[];
}

/** A derelict (a ruined wreck with no crew), for its panel and node tile. */
export interface UiDerelict {
  /** Where it came from: its faction, e.g. 'scrapper'. */
  kind: string;
  cause: 'combat' | 'decay';
  /** 0..1 overall integrity. */
  hull: number;
  /** Average air on its decks: vacuum, thin or breathable. */
  air: 'vacuum' | 'thin' | 'breathable';
  /** A power source still running (emergency lights) or nothing. */
  power: 'emergency' | 'off';
  /** Doors still jammed. */
  jammed: number;
  /** The salvage panel's data. */
  salvage: UiSalvage;
  /** Who is aboard that is not a derelict's crew: the player's crew standing on it. */
  crewAboard: number;
}

export type UiScrapType = 'hull' | 'tech' | 'energy' | 'weapons' | 'comfort';

/** One scrap type of a wreck: the parts left and what they would make at a scrapper (averages). */
export interface UiSalvageType {
  type: UiScrapType; parts: number;
  /** Item display names and counts, e.g. electronics 30; `finds`: names of items some parts may also hold (a computer's data core). */
  materials: { name: string; count: number }[];
  finds: string[];
}

/** A wreck's salvage panel: what can be stripped, and the running order, if any. */
export interface UiSalvage {
  types: UiSalvageType[];
  order: null | {
    types: UiScrapType[];
    status: 'running' | 'blocked';
    /** The block, in words ("hostiles aboard"); '' while running. */
    block: string;
    done: number;
    total: number;
  };
}

export interface UiShuttles {
  shuttles: UiShuttle[];
  /** Airlocks of other ships a shuttle can dock at. */
  airlocks: UiShuttleAirlock[];
  /** Ships a shuttle can hover beside: ShipC entity id (the UI key and the `vehicle.hover` command's `ship`) and name. */
  targets: { ship: number; name: string; derelict?: UiDerelict }[];
  /** Crew on the player's ship who could climb in. */
  roster: UiShuttleCrew[];
  /**
   * The player's vehicle bays (module ids) and whether each is empty. `build`: what an empty bay can build in place (`vehicle.build`) and its cost with
   * the stock on hand; `building`: a build is under way there (progress 0..1, materials still to come in `waiting`).
   */
  bays: { id: number; empty: boolean; build?: { name: string; cost: (UiCost & { have: number })[]; seconds: number } | null; building?: { progress: number; waiting: boolean } | null }[];
  /** The player's regions shuttles can run cargo and crew between (the home ship first, then claimed bases), with the stock in each region's storage. Empty with only the home ship. */
  regions: { id: number; name: string; home: boolean; stock: { item: string; name: string; count: number }[] }[];
  /** Logistics transfer orders, oldest first. */
  transfers: UiTransfer[];
  /** A shuttle is free to take a "go to base" order right now. */
  ferryReady: boolean;
}

/** One logistics order: what is left to move between two regions, and what it is doing. */
export interface UiTransfer {
  id: number;
  from: string;
  to: string;
  items: { item: string; name: string; count: number }[];
  total: number;
  moved: number;
  trips: number;
  /** 'queued' | 'boarding' | 'underway' | 'blocked' (blocked is shown in the warning colour). */
  state: string;
  status: string;
  /** Queued by the game (salvage), not by the player. */
  auto: boolean;
}

/** Where the combat overlay shows the enemy ship, in CSS px relative to the page. */
export interface UiRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface UiAlert {
  id: number;
  kind: UiAlertKind;
  text: string;
  /** Where a click goes. Every urgent alert has one. */
  subject: UiSubject | null;
  /** Event notices: the sim notice id (tap opens its lead when `lead`), and a title shown above the text. */
  notice?: { id: number; lead: boolean; title: string };
  /** A click opens the fight breakdown card (api.openFightReport) instead of moving the camera. */
  report?: boolean;
  /** A click opens the Esc menu on this page (the save-failed alert opens Save game). */
  menu?: 'save';
  /** Answers the alert takes itself (a passenger asking to join: Accept, Decline), primary first; each sends its command. */
  actions?: UiAlertAction[];
  /** A decision the game waits on (an inspector waiting for an answer): no close X, and a dismissal is ignored; it goes once answered. */
  sticky?: true;
}

/** One answer on an alert: its label, good (the yes) or bad (the no), and the command it sends. */
export interface UiAlertAction {
  label: string;
  tone: 'good' | 'bad';
  command: Command;
}

/** One module or crew member in a fight report; a click jumps to `subject` when it has one. */
export interface UiFightLine { name: string; subject: UiSubject | null }

/** What a finished fight cost, collected from its events (see app/fightReport.ts). Hull figures are 0..1 integrity. */
export interface UiFightReport {
  outcome: 'destroyed' | 'fled' | 'youFled' | 'captured' | 'disabled' | 'lost' | 'ended';
  enemy: string;
  seconds: number;
  hullBefore: number;
  hullAfter: number;
  /** The enemy's hull as of the last tick it was seen (0..1), or null when it was never seen. */
  enemyHull: number | null;
  /** Enemy crew killed (deaths off your ship). */
  enemyCrew: number;
  lost: UiFightLine[];
  /** Hit but still standing. */
  damaged: UiFightLine[];
  down: UiFightLine[];
  dead: UiFightLine[];
  enemyLost: UiFightLine[];
  ammo: { name: string; n: number }[];
  /** The captured ship's name, when the fight ended in a capture. */
  prize: string | null;
}

export interface UiLegend {
  label: string;
  minLabel: string;
  maxLabel: string;
  /** CSS colours, low to high. */
  gradient: string[];
}

export type UiTool = 'select' | 'build' | 'deconstruct' | 'cancel';
/** 'dig' / 'level' / 'finish' work rock mass (dig: Floor, level: Ground, finish: RockWall); 'claim' drags a base rectangle onto an asteroid; 'mine' drags a rectangle over ore (the ore tiles in it go to the mining pods in `pods`, or every pod when empty). */
export type UiBuildKind = 'wall' | 'floor' | 'door' | 'module' | 'dig' | 'level' | 'finish' | 'claim' | 'mine' | 'hull' | 'window';
/** A mining pod of the player's (VehicleC with a mining laser). */
export interface UiPod {
  id: number;
  name: string;
  state: 'stowed' | 'flying' | 'docked';
  /** Mining order phase ('waiting' = no free pilot yet), or null with no order. */
  phase: 'launching' | 'outbound' | 'mining' | 'returning' | 'unloading' | 'waiting' | null;
  /** Asteroid it mines (0 = none). */
  asteroid: number;
  pilot: string | null;
  hold: number;
  cap: number;
  trips: number;
  /** Based on the player's home ship (not a claimed base). */
  home: boolean;
}

/** An asteroid or asteroid field in the node, with the ore left in it. */
export interface UiAsteroid {
  id: number;
  kind: 'big' | 'field';
  coverage: 'open' | 'mixed' | 'dense';
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  ore: { name: string; item: string; units: number; color: string }[];
  /** Pods mining it now. */
  pods: number;
}

/** A lost container in the node: loose and sealed, or being cut open by a crew member. `id` is the box's art seed (it keeps it when marked for opening). */
export interface UiContainer {
  id: number;
  /** The entity `container.open` takes (the loose box). */
  entity: number;
  name: string;
  /** The faction whose livery it wears, or null. */
  faction: string | null;
  state: 'drifting' | 'cutting';
  /** Why it cannot be marked for opening now (the sim's `openRefusal`), or null when it can. */
  refusal: string | null;
}

export interface UiMining {
  asteroids: UiAsteroid[];
  pods: UiPod[];
  containers: UiContainer[];
}

export interface UiToolState {
  tool: UiTool;
  build: UiBuildKind;
  /** Module def chosen in the Modules build tab, or null. */
  moduleDef: string | null;
  /** Quarter turns clockwise for module placement. */
  rot: number;
  /** The 'window' tool: tiles in the run (2, 3 or 4; 3 by default). */
  windowSize?: number;
  /** The 'mine' tool: pod ids the painted ore is ordered to (empty = every pod). */
  pods?: number[];
  /** The 'hull' tool (the outer hull plan's brushes). */
  hull?: {
    /** The brush: a rectangle (dragged out, at least 3x3) or a straight line (0, 45 or 90 degrees) that cuts the plan. */
    brush: 'rect' | 'line';
    /** Take planned tiles out instead of putting them in. */
    erase: boolean;
    /** Mirror every stroke across the ship's long axis. */
    mirror: boolean;
    /** The tool's report for the bar while dragging: why the stroke would not apply, or ''. */
    note?: string;
  };
}

export type UiCutaway = 'auto' | 'up' | 'down';

export interface UiError {
  message: string;
  stack: string;
  time: number;
}

/** A save in the Save / Load list: the autosave or a named slot, with its label (null: the slot is empty). */
export interface UiSaveSlot {
  id: string;
  /** Not a named slot: an autosave or the pre-combat snapshot (the game writes these, the player cannot save or delete them). */
  auto: boolean;
  /** 'auto' (rotating autosaves), 'precombat' (as the last fight started) or 'slot'. */
  kind: 'auto' | 'precombat' | 'slot';
  meta: { name: string; savedAt: number; turn: number; node: string; fight?: boolean } | null;
  /** False for a save from another version of the game: it is listed but cannot be loaded. */
  loadable: boolean;
}

/** Everything the UI may call or observe; built in main.ts. */
export interface UiApi {
  /** The saves: the rotating autosaves, the pre-combat snapshot and the named slots. `save` writes this game to a slot (resolves false: the browser refused); `load` reloads the page into one. */
  saves: {
    list(): UiSaveSlot[];
    save(id: string, name: string): Promise<boolean>;
    load(id: string): void;
    remove(id: string): Promise<boolean>;
  };
  /** Esc: close the order menu, drop the tool or aim, or clear the selection. False when there was nothing to cancel. */
  cancel(): boolean;
  session: Subscribable<UiSession>;
  /** Open the new-game flow on the title screen (the game in play stays the autosave until the new one starts). */
  newGame: () => void;
  /** Go back to the last save, from before the loss (reloads the page). */
  loadLastSave: () => void;
  dismissNotice: () => void;
  snapshot: Subscribable<UiSnapshot>;
  errors: Subscribable<UiError[]>;
  inspect: Subscribable<UiInspect | null>;
  crew: Subscribable<UiCrew[]>;
  /** Passengers living aboard the player's ship (lodging guests: they are not crew, and cannot be drafted). */
  guests: Subscribable<UiCrew[]>;
  /** Hostile crew on grids the player's crew stand on. */
  hostiles: Subscribable<UiCrew[]>;
  /** The inspector's Status, Skills and Gear tabs for the selected crew member of the player's (null otherwise). */
  crewDetail: Subscribable<UiCrewDetail | null>;
  /** Hovering a crewmate with another selected: what the selected one thinks of them ("Friend: fought together at Ithra"). Null otherwise. */
  opinionHover: Subscribable<UiOpinionHover | null>;
  /** Center the camera on a crew member wherever they are. */
  focusCrew(id: number): void;
  /** Order the selected drafted crew to attack a hostile crew member. */
  attack(target: number): void;
  /** Selected crew id, or null (tile selection is reported through `inspect`). With several selected it is null: see `selectedGroup`. */
  selectedCrew: Subscribable<number | null>;
  /** Every selected crew member (click, box, shift-add). */
  selectedGroup: Subscribable<number[]>;
  /** The player's shuttle picked in the world, or null. */
  selectedShuttle: Subscribable<number | null>;
  /** The selection box being dragged (canvas px), or null. */
  selectBox: Subscribable<{ x0: number; y0: number; x1: number; y1: number } | null>;
  /** The order menu open at a canvas position, or null; `pickContext` runs a choice (null closes). */
  contextMenu: Subscribable<{ x: number; y: number; items: { id: string; label: string }[] } | null>;
  pickContext(id: string | null): void;
  tool: Subscribable<UiToolState>;
  modules: Subscribable<UiModule[]>;
  moduleDefs: Subscribable<UiModuleDef[]>;
  items: UiItemDef[];
  recipes: UiRecipe[];
  /** Build cost per struct kind ('floor', 'wall', 'door'). */
  structCosts: Record<string, UiCost[]>;
  /** Icon frames by item id; fills in once the asset manifest is loaded. */
  itemIcons: Subscribable<Record<string, UiIcon>>;
  /** The starmap's sprites, once loaded (null until then, or without the sheet: the map draws its code shapes). */
  starmapArt: Subscribable<UiStarArt | null>;
  /** Make the starmap's GPU view (Pixi) inside an element: the map content is drawn by it, the screen keeps the camera and panels. */
  createStarmapGpu: CreateStarmapGpu;
  stock: Subscribable<UiStock[]>;
  storages: Subscribable<UiStorage[]>;
  fabs: Subscribable<UiFab[]>;
  research: Subscribable<UiResearch>;
  selectedModule: Subscribable<number | null>;
  selectModule(id: number | null): void;
  /** Module construction sites, and the selected one (a job id). */
  sites: Subscribable<UiSite[]>;
  jobs: Subscribable<UiJobs>;
  /** The tutorial goal chain (null when finished or skipped). */
  goals: Subscribable<UiGoals | null>;
  /** Stranded without fuel (null when the ship can jump). */
  stranded: Subscribable<UiStranded | null>;
  selectedSite: Subscribable<number | null>;
  selectSite(id: number | null): void;
  /** Another ship or station picked from the node strip; the selection panel drills into it. */
  selectedShip: Subscribable<number | null>;
  /** Select another ship (ShipC entity id) or station (its trader entity id) and move the camera to a ship (null clears). A station has no ship, so no camera move. */
  selectShip(ship: number | null): void;
  stats: Subscribable<UiStats>;
  alerts: Subscribable<UiAlert[]>;
  /** Recent happenings, newest first. */
  log: Subscribable<UiLogEntry[]>;
  /** The open event decision and the last result. */
  story: Subscribable<UiStory>;
  /** The starmap view's data, and a route preview to a node (path, fuel, next jump's charge, blocker). */
  starmap: Subscribable<UiStarmap>;
  planRoute(to: string): UiStarRoute | null;
  /** The route the player has plotted on the starmap (null: none), so the nodes on it are prepared first (a background hint; it changes nothing in the game). */
  plotRoute(path: readonly string[] | null): void;
  /** Where the goods aboard sell best: per good, the known ports in sensor range that pay most now (the starmap's Sell panel). */
  whereToSell(): UiSellGood[];
  /** The starmap screen opened or closed: it builds its data then, and the world view stops rendering behind it. */
  setStarmapOpen(open: boolean): void;
  /** The deploy picker's data while the ship waits to be placed, a spot's gap-rule error (null = valid), and what a jump would leave behind. */
  deploy: Subscribable<UiDeploy | null>;
  deployCheck(x: number, y: number): string | null;
  jumpWarnings(ship: number): UiJumpWarnings;
  /** Pick an option of the open decision and resume play. */
  chooseStory(choice: string): void;
  combat: Subscribable<UiCombat>;
  /** Boarding parties on hostile ships (empty when none). */
  boarding: Subscribable<UiBoarding[]>;
  /** The FTL drive and its charge order (null when the ship is not on the map). */
  ftl: Subscribable<UiFtl | null>;
  /** Credits, hailable ships and stations, and the running deliveries. */
  trade: Subscribable<UiTrade>;
  /** The hull plan, the quote of the station whose panel is open (see `watchYard`) and the player's yard order. */
  yard: Subscribable<UiYard>;
  /** Quote this station's yard in `yard` (0 stops). */
  watchYard(station: number): void;
  shuttles: Subscribable<UiShuttles>;
  prizes: Subscribable<UiPrize[]>;
  /** Asteroids in the node and the player's mining pods. */
  mining: Subscribable<UiMining>;
  /** Asteroid picked by clicking its rock or from the node strip (null = none). */
  selectedAsteroid: Subscribable<number | null>;
  /** Select an asteroid and move the camera to it (null clears). */
  selectAsteroid(id: number | null): void;
  /** Lost container picked by clicking it (a `UiContainer` id), or null. */
  selectedContainer: Subscribable<number | null>;
  selectContainer(id: number | null): void;
  /** Order the selected container opened (the `container.open` command by its entity id). */
  openContainer(id: number): void;
  /** Center the camera on a shuttle (any state). */
  focusShuttle(id: number): void;
  /** The armed "Target in view" aim, or null. */
  aiming: Subscribable<UiAiming | null>;
  setAiming(a: UiAiming | null): void;
  /** Roof hostile ships (default) or show their interior. */
  setRoofEnemies(on: boolean): void;
  /** Show the player's ship with its roof on (view from outside). */
  setRoofPlayer(on: boolean): void;
  /** Frame the player's ship and a hostile ship (or only the player's ship) in the camera. */
  focusFight(ship: number | null): void;
  /** Show a ship in the combat inset's window, a page element (null hides it): the renderer draws a second camera there every frame. */
  setInset(view: { ship: number; view: HTMLElement } | null): void;
  /** The inset window's size in CSS px for a ship (the renderer sizes it to the ship at a pixel-perfect zoom), or null. */
  insetSize(ship: number): { w: number; h: number } | null;
  /** A module's on-screen bounds in viewport CSS px (read every frame, it follows pan and zoom), or null when it is not drawn. */
  /** Viewport CSS px of the centre of a ship or station (its ShipC entity), or null when it has no ship or the view is not ready. */
  shipScreen(ship: number): { x: number; y: number } | null;
  /** A foe's weapon module for the read-only combat inspector (null when it is not one, or may not be shown). */
  foeModule(id: number | null): UiFoeModule | null;
  moduleScreenRect(id: number): { x0: number; y0: number; x1: number; y1: number } | null;
  /** Spawn a raider about 30 tiles from the player's ship. */
  spawnRaider(boarders?: boolean): void;
  /** Spawn a procedurally generated enemy of a faction id (random faction if omitted) where a raider would go. */
  spawnGenerated(faction?: string): void;
  /** Generate a station of a kind ('station.trading'...) and size east of everything in the node, and frame it. */
  spawnStation(kind: string, size: 'outpost' | 'station' | 'hub'): void;
  /** Overlay ids offered by the picker, in order. */
  overlayList: { id: string; label: string }[];
  overlayLegend(id: string): UiLegend | null;
  dismissAlert(id: number): void;
  /** The open post-fight breakdown card's data (null while closed). Opening it clears its alert; the next fight starting closes it. */
  fightReport: Subscribable<UiFightReport | null>;
  openFightReport(alertId?: number): void;
  closeFightReport(): void;
  /** Move the camera to an alert's location. */
  focusAlert(id: number): void;
  /** Jump to a log entry's subject: a tile, crew member or ship (a node is the UI's to open on the starmap). */
  focusSubject(subject: UiSubject): void;
  /** Brief message (e.g. a rejected command), or null. */
  toast: Subscribable<string | null>;
  setTool(state: Partial<UiToolState>): void;
  /** Portrait (PNG data URL, whole art px: show it pixelated) of a crew member, or null while their sheets load. */
  portrait(id: number): string | null;
  /** The same portrait drawn from a look (species and role ids, appearance seed) with no crew member behind it: a lesson's instructor. */
  lookPortrait(look: UiLook): string | null;
  /** A generated ship drawn as a hologram before it exists (cached; null when it cannot be drawn): the signal window's sensor screen. */
  shipHolo(req: UiHoloRequest): Promise<UiHolo | null>;
  /** A dedicated portrait asset (manifest key: an instructor's own art), or null while it loads or if there is none. */
  portraitArt(key: string): string | null;
  /** A module def's game art at a rotation, or null while its sheets load (`w` 0: no art). */
  moduleThumb(def: string, rot: number): UiThumb | null;
  /** Why the module being placed cannot go at the cursor (a placement error), with its screen position near the ghost, or null. */
  placeHint: Subscribable<{ x: number; y: number; text: string; ok?: boolean } | null>;
  /** Select a crew member (null clears) and optionally center the camera on them. */
  selectCrew(id: number | null, focus?: boolean): void;
  setCutaway(mode: UiCutaway): void;
  setOverlay(field: string | null): void;
  dispatch(cmd: Command): void;
  /** Listen to sim events and issued commands (see UiSignal); returns the unsubscribe. */
  onSignal(fn: (s: UiSignal) => void): () => void;
  setSpeed(speed: 0 | 1 | 2 | 3): void;
  togglePause(): void;
  clearErrors(): void;
  buildRepro(): string;
  /** The in-game bug report: the context shown in the dialog, the pre-filled GitHub issue link, and the save and screenshot files. */
  bugReport: {
    context(): string;
    issue(draft: { title: string; what: string; expected: string }): { url: string; trimmed: boolean };
    saveJson(): string;
    screenshot(): Promise<Blob | null>;
  };
  /** Called once with the game canvas so the app layer can attach the renderer. */
  attachCanvas(canvas: HTMLCanvasElement): void;
  /** Resolves when the first scene's sprites are in (the loading screen waits on it). Absent in test stubs. */
  artReady?: Promise<void>;
  throwTestError(): void;
}

/** A fitted upgrade as the combat rows show it: the item, its name and what it does (one line each). */
export interface UiUpgradeInfo {
  item: string;
  name: string;
  effects: string[];
  /** The upgrade renames its weapon (a behaviour upgrade): the name marks it, so the row shows no symbol and the name opens the card. */
  renames: boolean;
}
