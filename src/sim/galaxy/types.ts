import type { NestState } from './nestTypes';
export type { NestState };
import type { ItemQty } from '../registry';
import type { PairState, SectorControl } from './controlTypes';
import type { FleetRole, ShipSize } from './defs';
import type { Vec } from './geometry';
import type { NewsItem } from './newsTypes';
import type { SceneSpec, SceneWatch } from '../scene/types';
export type { PairState, SectorControl };

export type { FleetRole, ShipSize } from './defs';
export type { NewsItem, NewsKind } from './newsTypes';

/**
 * The starmap model. Terms (user decision): a **node** is one playable location (older code says "sector" for it); a
 * **sector** is a group of nodes; sectors are joined by **hyperlanes**. Everything generated (`ChunkData`) is a pure
 * function of (seed, content, chunk); the mutable state is `GalaxyState` minus `chunks`.
 */

/** A structure at a node: its StructureDef id and the faction that owns it (null = nobody, e.g. a derelict). */
export interface StructureRef {
  def: string;
  /** The generated owner. Read the current one through `structureOwner` (control.ts): territory can change hands. */
  genOwner: string | null;
}

/** A ship present at a node when the galaxy was generated (galaxy faction, generator seed, depth). */
export interface ContactSeed {
  faction: string;
  seed: number;
  depth: number;
}

export interface NodeData {
  /** `<sector id>.n<k>`; n0 of the start sector is the start node. */
  id: string;
  sector: string;
  x: number;
  y: number;
  name: string;
  danger: number;
  /** Territory as generated (the sector's faction); null = open space. Read the current owner through `nodeOwner` (control.ts). */
  genFaction: string | null;
  structures: StructureRef[];
  /** Item ids the node can supply (from its structures). */
  resources: string[];
  contacts: ContactSeed[];
}

export interface SectorData {
  /** `s.<gx>.<gy>`: the global site cell it grew from. */
  id: string;
  chunk: string;
  x: number;
  y: number;
  /** Radius of the disc the nodes (plus padding) lie in. */
  r: number;
  name: string;
  /** The generated faction. Read the current owner through `sectorOwner` (control.ts). */
  genFaction: string | null;
  danger: number;
  nodes: string[];
  /** Padded convex hull of the nodes, counter-clockwise. */
  hull: Vec[];
  /** The cluster (province) it belongs to: `g.<rx>.<ry>`. */
  cluster?: string;
  /** Its cluster's hub: the crossroads sector (more nodes, more lanes). */
  hub?: true;
  /** The layout style its nodes were shaped by (layout.ts). */
  layout?: string;
  /** The body at its centre (its landmark): kind, position and drawn radius. */
  body?: { kind: string; x: number; y: number; r: number };
  /** Its cluster's name and type (what to expect there: core, trade, pirate, frontier...). */
  clusterName?: string;
  clusterType?: string;
}

export type EdgeKind = 'route' | 'hyperlane';

/** A jump: a route inside a sector or a hyperlane between two sectors' gateway nodes. Undirected; a < b. */
export interface EdgeData {
  /** `r:<a>|<b>` or `h:<sector a>|<sector b>`. */
  id: string;
  a: string;
  b: string;
  kind: EdgeKind;
  length: number;
  /** Fuel units, FTL charge seconds and travel days. */
  fuel: number;
  charge: number;
  time: number;
  /** A mid-lane anchor: crossing draws from the story's 'transit' pool. */
  anchor?: true;
  /** A hyperlane crossing a cluster border (one of the few gates between two clusters). */
  gate?: true;
  /** A long jump across the void (a rift lane). */
  rift?: true;
}

export interface ChunkData {
  /** `<cx>,<cy>`. */
  key: string;
  cx: number;
  cy: number;
  /** Sectors whose site lies in this chunk, and their nodes and routes. */
  sectors: SectorData[];
  nodes: NodeData[];
  /** Routes of its sectors plus every hyperlane touching one of them (shared hyperlanes appear in both chunks, identical). */
  edges: EdgeData[];
}

/** A ship at a node (`ship` = its ShipC entity once materialised in the sector). */
export interface Contact {
  id: number;
  faction: string;
  /** Generator faction (content.factions id). */
  shipgen: string;
  seed: number;
  depth: number;
  ship?: number;
  /** Tick it turned up (0 for ships there from the start). */
  since: number;
  /** Fleet ships only: the ship's name ("CNS Valiant") and size class (what its home port rebuilds when it is lost). */
  name?: string;
  size?: ShipSize;
  /** A bounty target (jobs.ts): the id of the job it is wanted by; its ship carries it too (`Ship.bounty`). */
  bounty?: number;
  /** A hired escort (roster.ts `FleetGroupDef.escort`): the faction that pays it. It flies on that faction's side in a fight; `faction` stays its own. */
  hired?: string;
}

export interface NodeState {
  /**
   * Ships at the node that are not in its archive: its generated contacts until the player first enters (then they are
   * materialised as real ships and the archive owns them: this list is emptied when the node is left), and arrivals while the
   * player stays.
   */
  contacts: Contact[];
  /** The player has entered this node: its generated contacts have become ships (owned by the node's archive once left). */
  entered: boolean;
  /** Its structures have been made real (populate.ts); once true they belong to the node's archive. */
  populated?: true;
  /** Ships destroyed here while the player was elsewhere, waiting to be found as wrecks at the next drop (wrecks.ts). */
  wrecks?: WreckSeed[];
  /**
   * Set by a black-market service with a truce (blackmarket/truce.ts): nobody starts a fight at this node. `banUntil` is the turn a breach's ban
   * lasts to (everyone there fires on the player until then; the truce is off meanwhile). Absent = no truce here.
   */
  truce?: { banUntil?: number };
  /** The turn a navy or corporation station last scanned the player here (blackmarket/scan.ts). */
  scanned?: number;
}

/** A destroyed NPC ship's hull: the generator key of the ship it was (so the wreck is that ship, ruined) and when and under what name it fell. */
export interface WreckSeed {
  shipgen: string;
  seed: number;
  depth: number;
  name: string;
  /** The galaxy faction it flew for. */
  faction: string;
  turn: number;
}

/**
 * Hyperspace travel of the player's ship along a route (`sector.state === 'hyperspace'`, the ship waits as the sector's packet).
 * `route[0]` is the node it left; `at` is the index of the node last passed (`galaxy.current` is `route[at]`).
 */
export interface Travel {
  route: string[];
  /** FTL charge seconds paid on entering hyperspace (the largest any hop of the route needs). */
  charge: number;
  at: number;
  /** Ticks into the hop from `route[at]` to `route[at + 1]`, and how many it takes (the edge's days at HYPERSPACE_SEC_PER_DAY). */
  elapsed: number;
  hopTicks: number;
  /**
   * 'hop': under way; 'arrived': at the end of the route; 'noFuel': stopped at `route[at]` for want of fuel for the next hop;
   * 'interdicted': halted at `route[at]` by a pending interdiction (resolved by `galaxy.respond`, the ship stays in hyperspace);
   * 'event': the ship is in an event grid (`GalaxyState.event`) and the trip waits;
   * 'story': a story decision is open (`sim.story.active`) and the trip waits until it is answered;
   * 'adrift': a flee put the ship in hyperspace with no route (`route` is just the node it fled, `galaxy.current`): it stays until a `galaxy.jump`
   * starts a route from there (no charge, normal fuel) or `galaxy.drop` puts it back in that node. Nothing happens while adrift (design hook: drift costs,
   * such as life support or a random event, come later).
   */
  phase: 'hop' | 'arrived' | 'noFuel' | 'interdicted' | 'event' | 'story' | 'adrift';
  /**
   * Set in phase 'event' or 'story': the phase to go back to when the grid is left or the decision answered ('interdicted' resumes the trip after
   * a hop; so does 'hopEnd', a story drawn at the hop just finished; 'hop' goes on with the hop under way).
   */
  held?: 'hop' | 'arrived' | 'noFuel' | 'interdicted' | 'hopEnd' | 'adrift';
  /** A drop was asked for mid-hop: the route was cut after the hop under way and the ship drops out when it gets there. */
  stopping?: true;
}

/**
 * An NPC fleet (user decisions 2026-10-22: a living world). Fleets are created with their home port when its chunk is generated (roster.ts) and live
 * until every ship in them is destroyed; a lost ship is rebuilt by the port, slowly (ports.ts). They move on the starmap one hop per turn along an
 * agenda (agenda.ts), and the same ships become real ones in a node the player is in: `ships` are `Contact`s (the node-contact descriptor),
 * `Contact.ship` is set while the fleet is materialised in the player's active node and unset (descriptors only) everywhere else. A fleet is
 * never in a node archive: its ships are lifted out when the player leaves.
 */
export interface Fleet {
  id: number;
  faction: string;
  role: FleetRole;
  ships: Contact[];
  /** Its home port (`<node id>#<structure index>`, ports.ts). */
  home: string;
  /** The node it is at (or has just reached this turn). */
  node: string;
  /** The node it was at before this turn's move; equals `node` when it did not move. */
  from: string;
  /** The turn of its last move (-1 never). */
  moved: number;
  /** Nodes still to visit, the next first. Empty = at its destination. */
  route: string[];
  /** Where it is heading (last of the route, or `node`). */
  dest: string;
  /** Turns left idle (resting at home, working at a destination) before it plans its next leg; while stranded, turns left to repair. */
  dwell: number;
  /** Stops left on this outing before it heads home (0 = going home, or at home). */
  legs: number;
  /** The turn its agenda has been played up to. Fleets away from the player are not stepped; `catchUp` plays them forward on approach. */
  synced: number;
  /** Stranded (broke down, or badly damaged in a fight): it does not move and calls for help until it is repaired (`dwell` turns) or helped. */
  damaged?: true;
  /** Turn of its last encounter with the player (a cooldown against repeats). */
  met?: number;
  /** What it carries (traders and miners; market.ts, dock.ts): plain item counts, capped by its hulls (`CARGO_BY_SIZE`). */
  cargo?: ItemQty[];
  /** The node a trader bought its cargo for: its next stop, if that is still a valid stop (agenda.ts). */
  pick?: string;
  /** A hunter (hunters.ts): it follows the player until turn `until`, then stands down. */
  hunt?: { until: number };
  /** A hunter that has stood down: it heads home and is disbanded when it gets there. */
  standDown?: true;
  /** A patrol the player ran from (inspect/patrol.ts): its `hunt` is a chase; when it ends the patrol goes back to its rounds instead of disbanding. */
  chase?: true;
}

/**
 * A port's market where it differs from the world's: `stock` holds the items whose level is not the port's baseline (market.ts `baselineOf`), as of
 * `turn`; everything else sits at the baseline. No entry = baseline at turn 0. Ports in the player's live node keep their stock on the station's
 * trader instead (`Trader.port`) and the entry waits until the player leaves.
 */
export interface MarketState {
  turn: number;
  stock: Record<string, number>;
}

/** A port that lost ships: the replacements it owes (in build order) and the turn the first is done; one is built every `PortKindDef.rebuildTurns`. */
export interface PortState {
  queue: { faction: string; role: FleetRole; size: ShipSize }[];
  next: number;
  /** Ships built here so far (keeps replacement seeds apart). */
  built: number;
}

/** What a crossing with a fleet turns into. 'interdict' halts the player's travel; the others are alerts for now. */
export type EncounterKind = 'interdict' | 'hail' | 'scan' | 'distress';
/** How the player and the fleet met in a turn: opposite directions on one lane, the same direction on one lane, or ending in the same node. */
export type CrossingHow = 'pass' | 'overlap' | 'node';

/**
 * An encounter waiting to be resolved (slice (c): evade, bribe or fight on a deep-space event grid). Stored when a crossing is
 * detected; it expires at turn `expires` if nothing resolved it. Fleet facts are copied: the fleet may be gone by then.
 */
export interface Encounter {
  id: number;
  kind: EncounterKind;
  fleet: number;
  faction: string;
  role: FleetRole;
  /** The fleet's display name (its first ship, "+n" for the rest). */
  name: string;
  ships: number;
  /** Fleet strength (`fleetStrength`) and the node's danger when it was met: the odds and the bribe are computed from these. */
  strength: number;
  danger: number;
  how: CrossingHow;
  /** The node the player was at when it happened (where travel halts for an interdiction). */
  node: string;
  turn: number;
  expires: number;
  /**
   * A patrol's scan that read contraband aboard (blackmarket/scan.ts): `value` is what the goods are worth at base prices. The patrol hails the player
   * to stop (inspect/patrol.ts): the trip halts until they 'comply' or 'run'. It does not expire.
   */
  scan?: { value: number };
}

/** What the player does about an encounter (`galaxy.respond`): interdictions take evade / bribe / fight, a distress call respond / ignore, hails and scans acknowledge, a patrol's hail to stop comply / run. */
export type EncounterChoice = 'evade' | 'bribe' | 'fight' | 'respond' | 'ignore' | 'acknowledge' | 'comply' | 'run';

/**
 * A deep-space pocket (node id `event:<encounter id>`, never in the galaxy index, never archived) the player's packet was deployed into
 * to settle an encounter. The fleet is out of `GalaxyState.fleets` while the grid exists. Leaving it discards the sector.
 */
export interface EventGrid {
  /** Its id (an encounter's, or a fresh one for a story scene); the grid's node id is `eventNodeId(id)`. */
  id: number;
  /** 'fight': an interdiction (the fleet is hostile); 'rescue': a distress call (the fleet's ships are neutral); 'scene': a story encounter. */
  kind: 'fight' | 'rescue' | 'scene';
  /** What the pocket holds (scene/types.ts). A fleet encounter's spec names its fleet. */
  scene: SceneSpec;
  /** What the outcome observer has seen so far (scene/observer.ts). */
  watch: SceneWatch;
  /** Fleet encounters: the encounter, and the fleet while inside the grid (its ships are real ones here). */
  encounter?: Encounter;
  fleet?: Fleet;
  /** Ships that escaped from the grid (jumped away); a fleet's rejoin it when the grid is left. */
  fled: Contact[];
  /** Rescue: the player has done something for the damaged ship (a deal with it settled). Leaving early is free, but only a helped rescue pays (`settleFleet`). */
  helped?: boolean;
}

/** How the last encounter ended, for the view's outcome line (`GalaxyState.lastResult`). `odds` and `roll` for an evade, `cost` for a bribe. */
export interface EncounterResult {
  id: number;
  kind: EncounterKind;
  faction: string;
  role: FleetRole;
  /** 'evaded' | 'evadeFailed' | 'bribed' | 'fought' | 'cleared' | 'escaped' | 'left' | 'responded' | 'helped' | 'acknowledged' | 'ignored' | 'gone' | 'expired'. */
  outcome: string;
  turn: number;
  odds?: number;
  roll?: number;
  cost?: number;
}

/**
 * A station job the player took (jobs.ts). `key` is the offer it came from (jobOffers.ts); `issuer` the galaxy faction that pays; `from` the port.
 * A delivery carries `count` of `item` to `to` (a node). A bounty is for one ship named `target` of `targetFaction` (generator `shipgen`, `seed`, `depth`),
 * placed at node `node` (one the player has not entered yet) when the job is taken. A survey is for entering node `node`, which has `feature`.
 * A finished bounty or survey becomes a claim (`GalaxyState.claims`, `done` true): paid by `jobs.handIn` at a port of the issuing station class.
 */
export type StationJobKind = 'delivery' | 'bounty' | 'survey' | 'passage';

export interface StationJob {
  id: number;
  key: string;
  kind: StationJobKind;
  issuer: string;
  from: string;
  /** The issuing port's `stationClass` (ports.ts): a finished bounty or survey is handed in at a port of this class owned by `issuer`. */
  station?: string;
  reward: number;
  /** The turn it must be done by. */
  due: number;
  to?: string;
  item?: string;
  count?: number;
  target?: string;
  targetFaction?: string;
  shipgen?: string;
  seed?: number;
  depth?: number;
  /** A bounty's node (its target waits there) or a survey's node (entering it completes the survey). */
  node?: string;
  /** A survey's feature, what the node has to survey: a body kind ('nebula', 'black_hole', 'blue_giant') or 'asteroids'. */
  feature?: string;
  /** A delivery: the station's shuttle took the crate from the airlock, or the player's own shuttle dropped it at the station (galaxy/handover.ts); the next `tendJobs` pays it. */
  collected?: 'shuttle' | 'own';
  /** A delivery: handover runs called off so far, by the station's shuttle and by the player's own (the crate is handed across by hand once both are used up). */
  handoverTries?: number;
  ownTries?: number;
  /** A passage (galaxy/passage.ts): the passenger it carries (their crew entity); `to` is where they want to go (absent: anywhere, they get off at the next port). */
  crew?: number;
  /** A passage card the player turned down (or a passage failed): the passenger gets off at the next port the ship is at, no fare. */
  refused?: true;
}

/** The player's notoriety and who last sent hunters after them (heat.ts, hunters.ts). */
export interface HeatState {
  notoriety: number;
  /** Turn each faction last sent hunters, by galaxy faction id. */
  hunted: Record<string, number>;
}

/** Mutable starmap state on the Sim (`sim.galaxy`), saved with the game. */
/** A call for a tug from a stranded ship: where, the turn it was sent and the turn the tug arrives. */
export interface Distress {
  node: string;
  sent: number;
  due: number;
}

export interface GalaxyState {
  current: string;
  /** A patrol the player stopped for (inspect/patrol.ts): it sends its inspectors once the ship is deployed in the node. */
  patrolStop?: { fleet: number; faction: string; name: string };
  /** Generated chunks by key. Saved as keys only and rebuilt from the seed on load. */
  chunks: Record<string, ChunkData>;
  /** Node id -> tick it was first seen by sensors / first visited. */
  discovered: Record<string, number>;
  visited: Record<string, number>;
  /** Per-node changes (contacts), created on first visit or arrival. */
  nodes: Record<string, NodeState>;
  /** Own Rng state (arrival rolls), so the galaxy never disturbs `sim.rng`. */
  rng: number;
  /** Tick of the next arrival roll at the current node. */
  nextArrival: number;
  nextId: number;
  jumps: number;
  /** The starmap turn: one per hop entered, and one per TURN_SEC of game time at a node (see turn.ts). */
  turn: number;
  /** Ticks of active game time since the last turn (reset by a hop's turn and at `sector.deploy`). */
  turnClock: number;
  /** NPC fleets on the map, ascending id (fleets.ts). */
  fleets: Fleet[];
  /** Encounters waiting to be resolved, ascending id (encounters.ts). */
  encounters: Encounter[];
  /** The event grid the player is in, or null (eventGrid.ts). `sim.sector.node` is its node id while it exists; `current` stays the real node. */
  event: EventGrid | null;
  /** The scene a story signal open right now is about (built when the decision opens, so remote actions read it), or null. */
  signal: SceneSpec | null;
  /** The groups of ships the player provoked (galaxy/groups.ts keys: `fleet:<id>`, `scene:<key>`, `contact:<id>`): they come in hostile. */
  provoked: string[];
  /** How the last encounter was settled, or null. */
  lastResult: EncounterResult | null;
  /** Ids for fleets, their ships and encounters (apart from `nextId`, so node contacts keep their ids). */
  nextFleet: number;
  /** Ports that owe replacement ships, by port id (ports.ts). Ports with nothing owed have no entry. */
  ports: Record<string, PortState>;
  /** Port markets that differ from their baseline, by port id (market.ts). */
  markets: Record<string, MarketState>;
  /** What happened in the world lately, oldest first, at most NEWS_MAX (news.ts). */
  news: NewsItem[];
  /** Ids for news items (apart from `nextFleet`, so a log entry never shifts the ids fleets are made with). */
  nextNews: number;
  /** Travel days spent in jumps. */
  days: number;
  heat: HeatState;
  /** Jobs the player holds (jobs.ts), and the offer keys already taken or finished (newest last). */
  jobs: StationJob[];
  /** Passage cards passengers have posted (galaxy/passage.ts): asked (to accept or refuse) or refused (they get off at the next port). Absent: none yet. */
  posted?: StationJob[];
  /** Finished bounties and surveys not yet handed in (jobs.ts): they never expire and are not shown as tasks. */
  claims: StationJob[];
  jobLog: string[];
  /** Crew-for-hire keys already hired (recruit.ts), newest last. */ recruitLog: string[];
  nextJob: number;
  /** The hyperspace trip in progress, or null. */
  travel: Travel | null;
  /** A distress call waiting for its tug, or null (stranded.ts). */ distress: Distress | null;
  /** Sectors whose control differs from their generated state, by sector id (control.ts). No entry = the generated owner, no pressure. */
  control: Record<string, SectorControl>;
  /** Faction pairs whose stance differs from the relations table's baseline, or that carry war weariness or friction, by sorted pair key (relations.ts, war.ts). */
  war: Record<string, PairState>;
  /** Claimed wrecks and changed generated nests, by nest id (nestTypes.ts, #630). */ nests: Record<string, NestState>;
  /** Bumped on every change the starmap view shows. */ rev: number;
}
