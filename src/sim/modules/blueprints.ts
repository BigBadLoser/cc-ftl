import type { Sim } from '../sim';
import type { ModuleDef } from '../registry';
import { sourcesOf } from '../items/stock';

/**
 * Blueprints. A module def with `ModuleDef.blueprint` can only be built once its blueprint is known; every other def is a basic one,
 * known from the start. Buying one at a station (galaxy/blueprintShop.ts) adds its id to `sim.story.blueprints` at once. Not items.
 */
export function isKnown(sim: Sim, def: string): boolean {
  const d = sim.content.modules[def];
  if (!d) return sim.story.blueprints.includes(def); // a blueprint that is not a module (`blueprint.*`: a recipe's, such as a drone's)
  return !d.blueprint || sim.story.blueprints.includes(def);
}

/**
 * The salvaged kit a build of `def` on `ship` must use up: the item (`ItemDef.kitFor`) when the blueprint is not known but the ship holds a kit of it;
 * undefined when the blueprint is known (nothing extra is needed) or there is no kit. A salvaged weapon can be built without research; new ones need it.
 */
export function kitNeeded(sim: Sim, ship: number, def: string): string | undefined {
  if (isKnown(sim, def)) return undefined;
  // Held, not free: a kit crew are carrying to storage still counts. An order for more builds than there are kits waits for materials like any short build.
  const res = { out: new Map<string, number>(), incoming: new Map<string, number>() };
  return Object.entries(sim.content.items).find(([id, i]) => i.kitFor === def && sourcesOf(sim, ship, id, res).some((s) => s.avail > 0))?.[0];
}

/** The owner of "may this module be placed": its blueprint is known, or the ship holds a salvaged kit for it (`kitNeeded`). */
export const canBuild = (sim: Sim, ship: number, def: string): boolean => isKnown(sim, def) || kitNeeded(sim, ship, def) !== undefined;

/** The player may build this def at all (the owner of that question; `ModuleDef.buildable: false` is found/spawned only). */
export function isBuildable(sim: Sim, def: string): boolean {
  const d = sim.content.modules[def];
  return !!d && d.buildable !== false;
}

/** A recipe can be ordered: it needs no blueprint, or its blueprint is known. */
export function recipeKnown(sim: Sim, recipe: string): boolean {
  const bp = sim.content.recipes[recipe]?.blueprint;
  return !bp || isKnown(sim, bp);
}

/** Learn a blueprint (idempotent). */
export function learn(sim: Sim, def: string): void {
  if (!sim.story.blueprints.includes(def)) sim.story.blueprints.push(def);
}

/** Which station type sells a blueprint: military stations sell defence modules (weapons, shields), research stations the rest. */
export function blueprintVenue(d: ModuleDef): 'research' | 'military' {
  return d.category === 'defence' ? 'military' : 'research';
}
