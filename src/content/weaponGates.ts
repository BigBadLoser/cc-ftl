import type { ModuleDef } from '../sim';
import { kit } from './loot';

/**
 * Which ship weapons are locked (DESIGN.md "Research (discussion 1)", issue #380). The burst laser and the mass driver are known from the start; these
 * four need a blueprint, from their research project (researchWeapons.ts) or bought at a military station (`ModuleDef.blueprint`: danger tier it sells from,
 * base price). Stripping one on a derelict may also turn up its salvaged kit (`ItemDef.kitFor`, items.ts), which lets crew build that one weapon without
 * the blueprint. One table, so the gate of every locked weapon reads the same.
 */
const GATES: Record<string, { blueprint: NonNullable<ModuleDef['blueprint']>; kit: string }> = {
  'module.flakCannon': { blueprint: { tier: 1, minDanger: 1, price: 350 }, kit: 'item.kit.flakCannon' },
  'module.incendiaryLauncher': { blueprint: { tier: 1, minDanger: 1, price: 350 }, kit: 'item.kit.incendiaryLauncher' },
  'module.ionCannon': { blueprint: { tier: 1, minDanger: 2, price: 450 }, kit: 'item.kit.ionCannon' },
  'module.missileLauncher': { blueprint: { tier: 1, minDanger: 2, price: 500 }, kit: 'item.kit.missileLauncher' },
};

/** The module defs with the locked weapons' blueprint and kit drop added. */
export function lockWeapons<T extends Record<string, ModuleDef>>(base: T): T {
  const out: Record<string, ModuleDef> = { ...base };
  for (const [id, g] of Object.entries(GATES)) {
    const d = base[id];
    if (d) out[id] = { ...d, blueprint: g.blueprint, salvageExtra: kit(g.kit) };
  }
  return out as T;
}
