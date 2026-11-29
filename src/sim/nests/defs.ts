import type { ItemQty, ScrapType } from '../registry';
import type { RuinCause } from '../shipgen/ruinTypes';

/**
 * Rogue nests (#630, docs/DESIGN.md "The rogue AI scavenges: nests"; plan in docs/plans/rogue-nests-630.md). Content: `content/nests.ts`,
 * `satisfies NestDef`. Types only: no sim imports beyond types, so content and the galaxy state can name them.
 */

/** One module of the nest template, built in template order, paid in scrap (the party's stock). */
export interface NestPart {
  def: string;
  needs: ItemQty[];
}

/** A supply of fuel a port gives the ships of its own side in its node: `perUnit` units of each ship's fuel item per unit of `item` taken from its stock. */
export interface FuelSupply {
  item: string;
  perUnit: number;
}

export interface NestDef {
  /** The galaxy faction that grows nests (its ships scout, its robots strip and build). */
  faction: string;
  /** The template, in build order: the robot bay first (the cheapest, from the first stock), so the party charges on site after that. */
  parts: NestPart[];
  /** Scrap types the party strips. Never hull: the nest stands in it. */
  strip: ScrapType[];
  /** Floor tiles the room the template goes in needs at least (smaller rooms are not tried). */
  minRoom: number;
  /** The robots a scout brings (roles), and the nest's garrison where it was generated finished. */
  party: string[];
  garrison: string[];
  /** The nest refuels its own side's ships in the node from its stock. */
  refuels: FuelSupply;
}

/** The stages of a claimed wreck. `shut`: hunted, hacked or cleared; the wreck is a plain wreck again. */
export type NestStage = 'scouted' | 'stripping' | 'building' | 'nest' | 'shut';

/** Everything that makes a wreck's hull (the generator key and the ruin pass), so its template plan can be made anywhere. */
export interface WreckSpec {
  shipgen: string;
  seed: number;
  depth: number;
  intensity: number;
  /** Forced cause of the ruin (absent: rolled from the seed, as the ruin pass does). */
  cause?: RuinCause;
  /** Who moved in: nobody (a fresh battle wreck, no hooks), robots (a nest's hull: robot hooks), else by the faction. */
  infest?: 'none' | 'robot';
  name?: string;
}
