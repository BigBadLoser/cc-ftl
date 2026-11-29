import type { ModuleDef } from '../sim';

/**
 * Which ship weapons are locked (DESIGN.md "Research (discussion 1)", issue #380). The burst laser and the mass driver are known from the start; these
 * four need a blueprint, from their research project (researchWeapons.ts) or bought at a military station (`ModuleDef.blueprint`: danger tier it sells from,
 * base price). One table, so the gate of every locked weapon reads the same. A starter ship can start knowing one (`ShipTemplate.blueprints`).
 */
const GATES: Record<string, NonNullable<ModuleDef['blueprint']>> = {
  'module.flakCannon': { tier: 1, minDanger: 1, price: 350 },
  'module.incendiaryLauncher': { tier: 1, minDanger: 1, price: 350 },
  'module.ionCannon': { tier: 1, minDanger: 2, price: 450 },
  'module.missileLauncher': { tier: 1, minDanger: 2, price: 500 },
};

/** The module defs with the locked weapons' blueprint added. */
export function lockWeapons<T extends Record<string, ModuleDef>>(base: T): T {
  const out: Record<string, ModuleDef> = { ...base };
  for (const [id, blueprint] of Object.entries(GATES)) {
    const d = base[id];
    if (d) out[id] = { ...d, blueprint };
  }
  return out as T;
}
