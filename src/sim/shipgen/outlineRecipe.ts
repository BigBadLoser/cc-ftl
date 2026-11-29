import type { Filler } from './assembly/roomSize';
import type { Profile } from './hull/silhouette';
import type { RoomRole } from './types';

/**
 * Outline ship recipes (SHIPGEN_V4, "Ship recipes and layout parts"): what a ship type is, as data on its faction
 * (`FactionDef.outline`, keyed by type id). The outline pipeline runs a recipe's layout and asks nothing about its type.
 */

/**
 * Rooms a ship may have past its plan's: a med bay with its trauma room, a sick bay (one room), a brig, a farm, the mess's
 * pantry, a lounge.
 */
export type ShipRoom = 'medbay' | 'sickbay' | 'ward' | 'brig' | 'farm' | 'pantry' | 'lounge';

/** How a ship's people sleep: barracks of bunks, barracks of single beds, or every bed a cabin. */
export type Sleep = 'bunks' | 'beds' | 'cabins';

/** The small hulls' layout: blocks cut by one splitter (blockLayout.ts), the guns forward or spread down the hull. */
export interface BlocksLayout { kind: 'blocks'; guns: 'forward' | 'spread' }

/**
 * Rooms on bays (bayRooms.ts), and the layout parts it takes (PROTOTYPE, #581):
 * - `battery`: gun rooms in blisters along a maintenance corridor, the airlock between them; else the airlocks at the
 *   cross corridor.
 * - `lane`: a launch lane open out of the stern (the profile's split): a hangar at its head, the spine ending at the
 *   cross corridor ahead of it, a corridor down each side hull. The lane narrows where a side hull is too shallow.
 * - `decks`: passenger decks aft of the airlocks: single cabins both sides of the spine (its shallow bays), the commons
 *   in its deep ones; command, stores and systems forward.
 * - `drum`: a liner's drum amidships, its own rooms (parts/drum.ts): a garden, a ring corridor, cabins outboard.
 */
export interface BaysLayout { kind: 'bays'; battery?: boolean; lane?: boolean; decks?: boolean; drum?: boolean; /** A pusher's bridge in a pod on a front corner (PROTOTYPE). */ cockpit?: boolean; /** A raider's airlocks where its blades meet (PROTOTYPE). */ blades?: boolean; program?: ProgramRules }

/** A bay ship's room program past its plan (bayRooms.ts), each set by its parts and over them by the recipe. */
export interface ProgramRules {
  /** Escape pods in place of the plan's hangars (the frame has the hangar). */
  pods?: boolean;
  /**
   * Mirrored sides: the guns and the point-defence pair fixed (the plan's point-defence room dropped), life support a
   * room a side, the mess 9x4.
   */
  mirror?: boolean;
  /** An annex (the pantry) cut beside its host, not behind it (the med bay keeps its trauma room behind). */
  beside?: boolean;
  /** With `beside`, the med bay's trauma room beside it too, a tile wider than a pantry (a ward two bays long). */
  trauma?: boolean;
  /** A hold may take all its bays: spare floor is storage. */
  holds?: boolean;
  /** Floor a small room may take, as a multiple of its plan. */
  grow?: number;
  /** Floor any room may take whatever its plan (a bay's worth: the small machinery rooms of a single-tier hull). */
  least?: number;
  /** A point-defence turret a side, a pair of 4x4 rooms (where the sides do not mirror: mirrored, the part fixes it). */
  pd?: boolean;
  /** Cabin blocks for the beds where the part's cabin strip is too short for them (else the layout fails). */
  blocks?: boolean;
}

/**
 * A bay ship's departments (zones.ts), each its own run of bays: command, systems and stores forward, hab, and on a lane
 * hull flight ops and the guns outboard.
 */
export type ShipDept = 'command' | 'systems' | 'hab' | 'stores' | 'flight' | 'weapons';

/** What goes where on a bay ship, past the defaults (`deptsOf`): each part a recipe may set. */
export interface DeptRules {
  /** A room role's department, where not its default (on passenger decks the guns go with the systems). */
  of?: Partial<Record<RoomRole, ShipDept>>;
  /** A department's own rooms for spare floor, taken in turn. */
  fill?: Partial<Record<ShipDept, readonly Filler[]>>;
  /** Spare-floor rooms the ship has one of at most. */
  once?: readonly Filler[];
  /** Spare-floor rooms where bays have no department (a cruiser), in order. */
  spare?: readonly Filler[];
  /** The forward section's departments, bow to aft, in each order it may take (the best cut of them all). */
  forward?: readonly (readonly ShipDept[])[];
}

/**
 * A pusher's truss (PROTOTYPE, #581): frame and sealed containers ahead of the hull, no floor (assembly/truss.ts). `banks`
 * the large containers along each side, a draw, `perDepth` more a depth, `max` at most; `layers` the banks either side of
 * the spine, out from it.
 */
export interface TrussSpec { banks: [number, number]; perDepth?: number; max?: number; layers: 1 | 2 }

/** A raider blade of the palette (assembly/bladeShapes.ts). */
export type BladeKind = 'slab' | 'slabPlain' | 'slab2' | 'slab3' | 'spikes2' | 'spikes3' | 'claw' | 'claw2' | 'horn' | 'kink';

/**
 * Raider blades (PROTOTYPE, #581): hull along the sides of the body, its rooms cut after the body's (assembly/blades.ts).
 * Each ship draws one of the hand-picked combinations: the approved mock sheet's ships, each scaled onto the hull from
 * nose tip to stern. With `guns`, the ship's gun rooms stand in the blades, not the body; its airlocks always move out to
 * them.
 */
export interface BladeSpec { combos: readonly BladeCombo[]; guns?: boolean }

/**
 * A mock ship (raider_kit_v18): its fore and aft blade (null for none), which end leads (its blade at `big`, the other at
 * `small`), whether a horn stands amidships, its nose, and the mock body's nose length, body length and half-beam (where its blades root, and the body's least outline).
 */
export interface BladeCombo {
  fore: BladeKind | null; aft: BladeKind | null; lead: 'fore' | 'aft'; horn: boolean; nose: RaiderNose;
  n: number; L: number; h: number; big: number; small: number;
}

/** A raider's nose (bladeShapes.ts): a long taper to a narrow prow, a fine point, a point on a spike, a blunt ram, a rounded bow. */
export type RaiderNose = 'taper' | 'point' | 'spike' | 'ram' | 'round';

export interface OutlineRecipe {
  /** A raider's blades, past its body (PROTOTYPE). */
  blades?: BladeSpec;
  /** The hull family whose budget it plans with. */
  family: string;
  /** Takes its family's even seeds (a destroyer: every other frigate). */
  evenSeeds?: boolean;
  /** Its silhouettes, one picked a seed. */
  profiles: readonly Profile[];
  /** The widest its hull grows, in tiles with its hull walls: past it, a hull grows longer instead. */
  maxBeam: number;
  /** The hull's least length in tiles. */
  minLength?: number;
  /**
   * How far past its drawn length a hull may stretch to fit its rooms (a scale): past it, the attempt fails and the next
   * draws again. Unset, as far as the search goes.
   */
  maxStretch?: number;
  /** Engines every ship of the type plans (more where an attempt adds them), in place of its budget's. */
  engines?: number;
  /** Shuttle bays, where the type's size calls for one (over its hull family's). */
  bays?: number;
  /** Guns every ship of the type carries, one to a room, in pairs (`ShipRoleDef.guns`). */
  gunRooms?: number;
  /** Guns in matched pairs, one to a room: as many as its budget's weapons, rounded up to even (in place of `gunRooms`). */
  gunPairs?: boolean;
  bonus?: Bonus;
  /** From `from` deep, `bonus` over the type's own (a deep liner's shields and point defence). */
  deep?: { from: number; bonus: Bonus };
  /** How the crew sleeps; `rooms`: its barracks that many rooms (pieces along two walls), not the plan's. */
  crew: { sleep: Sleep; rooms?: number };
  /** Passenger beds past the crew's, single cabins: a base and more a depth. */
  passengers?: { base: number; perDepth: number };
  /** Rooms past the plan's (a pantry comes off the mess). */
  rooms?: readonly ShipRoom[];
  layout: BlocksLayout | BaysLayout;
  depts?: DeptRules;
  /** A pusher: the hull behind a truss of containers it pushes. */
  truss?: TrussSpec;
  /**
   * Through this depth the type is lean, a small working ship: its mess (the galley) its only commons, no gun room, its
   * crates in one hold (a miner none: its ore store is its hold).
   */
  lean?: number;
  /** The beam's growth a depth over `maxBeam`, up to `most` (a deep miner broader, not only longer). */
  wider?: { perDepth: number; most: number };
  /** A miner: its pod deck, the ore store beside it, and from some depth a refinery aboard. */
  mining?: MiningSpec;
}

/** Loadout counts over a hull family's. */
export type Bonus = Partial<Record<'weapons' | 'engines' | 'crew' | 'crates' | 'shields' | 'pointDefense' | 'reactors', number>>;

/**
 * A miner's works (#581): mining pods (a pod deck of their bays, which they leave and enter through the floor) and an
 * ore store of two bins a pod; from `refinery.from` deep a refinery room (one machine, a second `refinery.second` deep).
 */
export interface MiningSpec {
  pods: { base: number; perDepth: number; max: number };
  refinery?: { from: number; second: number };
}
