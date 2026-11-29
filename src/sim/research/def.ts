import type { ItemQty } from '../registry';

/**
 * A research project (sim/research): crew work it at a research module until `work` is done, which unlocks the blueprints of `unlocks`
 * (module def ids, as buying them at a station does). `cost` is taken from the ship's stock when the project becomes the active one.
 * `requires`: module ids that must be known, or unlocked by a project queued ahead of it, before it can be queued (Mk III needs Mk II); it only starts once they are known.
 */
export interface ResearchDef {
  name: string;
  description?: string;
  cost: ItemQty[];
  /** Ticks of work at workSpeed 1 and science 0. */
  work: number;
  unlocks: string[];
  requires?: string[];
  /**
   * Further prerequisites as OR groups: each inner list is "any one of these modules", and every group must hold. Not read yet; it is
   * here so the data model has a place for "either of two weapon techs" without a rewrite.
   */
  requiresAny?: string[][];
  /** The research tree band it sits in (content/research.ts researchBands). */
  category: string;
  /** Tree placement overrides: column (default: one right of the furthest prerequisite) and row within the band (default: stacked by the tree). */
  col?: number;
  row?: number;
  /** Not shown and not queueable until another project's `reveals` names it (sim/research `projectVisible`). */
  hidden?: true;
  /** Finishing this project reveals these project ids. A project with no `unlocks` is done once everything it reveals is revealed. */
  reveals?: string[];
  /**
   * An item id: this is a study of a find. The project is invisible until the player's ship has held that item once (then it stays visible);
   * its `cost` consumes the item as usual, `find` only drives the discovery and the "Study" label.
   */
  find?: string;
}
