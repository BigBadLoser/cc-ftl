import { describe, expect, it } from 'vitest';
import { isKnown } from '../sim/modules/blueprints';
import { newGame } from '../sim/newGame';
import type { ItemDef, ModuleDef } from '../sim/registry';
import { content } from '.';
import { factions } from './factions';
import { starterShips } from './ships/starterShips';
import { factionIds, gen } from '../../test/support/fixtures/shipgen';

/** Ship weapons (#380): two are known from the start, four are researched. */
const KNOWN = ['module.burstLaser', 'module.massDriver'];
const LOCKED = ['module.flakCannon', 'module.incendiaryLauncher', 'module.ionCannon', 'module.missileLauncher'];
const mods: Record<string, ModuleDef> = content.modules;
const items: Record<string, ItemDef> = content.items;

const weaponDefs = Object.entries(mods).filter(([, d]) => d.weapon && d.upgradeSlot === 'weapon' && !d.groundMount).map(([id]) => id);

describe('locked ship weapons', () => {
  it('a new game knows only the burst laser and the mass driver among the ship weapons; the Lancer also knows missiles', () => {
    expect([...weaponDefs].sort()).toEqual([...KNOWN, ...LOCKED].sort());
    for (const s of starterShips) {
      const sim = newGame(3, content, s.id);
      const extra = s.name === 'Lancer' ? ['module.missileLauncher'] : [];
      expect(weaponDefs.filter((d) => isKnown(sim, d)).sort(), s.name).toEqual([...KNOWN, ...extra].sort());
    }
  });

  it('the starter ships carry only weapons their game knows', () => {
    for (const s of starterShips) {
      const sim = newGame(3, content, s.id);
      const guns = (s.template.modules ?? []).map((m) => m.def).filter((d) => weaponDefs.includes(d));
      expect(guns.length, s.name).toBeGreaterThan(0);
      expect(guns.filter((d) => !isKnown(sim, d)), s.name).toEqual([]);
    }
  });

  it('each locked weapon has one research project, paid in existing items (data cores among them), that unlocks it', () => {
    for (const def of LOCKED) {
      const projects = Object.values(content.research).filter((r) => r.unlocks.includes(def));
      expect(projects, def).toHaveLength(1);
      const p = projects[0]!;
      expect(p.cost.some((c) => c.item === 'item.data_core'), def).toBe(true);
      for (const c of p.cost) expect(items[c.item], `${def} cost ${c.item}`).toBeDefined();
      expect(p.work).toBeGreaterThan(0);
      for (const r of p.requires ?? []) expect(mods[r], `${def} requires ${r}`).toBeDefined();
      // The same second gate as every other locked module: a blueprint a military station sells.
      expect(mods[def]!.blueprint, def).toBeDefined();
    }
    for (const def of KNOWN) expect(mods[def]!.blueprint, def).toBeUndefined();
  });
});

/** The guns a faction's generated ships carry, over a seed sweep at the given depths. */
function carried(id: (typeof factionIds)[number], depths: number[], seeds = 12): Set<string> {
  const out = new Set<string>();
  for (const depth of depths) {
    for (let seed = 1; seed <= seeds; seed++) {
      for (const m of gen(id, seed, depth).template.modules ?? []) if (weaponDefs.includes(m.def)) out.add(m.def);
    }
  }
  return out;
}

describe('faction weapons', () => {
  const listed = (id: keyof typeof factions): string[] => [...factions[id].weapons.light, ...factions[id].weapons.heavy].map((w) => w.value);

  it('pirate raiders carry flak and incendiary launchers (no ion, no missiles); navy and mercenaries carry missiles and ion', () => {
    const raider = carried('faction.raider', [3, 4, 6]);
    expect(raider.has('module.ionCannon') || raider.has('module.missileLauncher')).toBe(false);
    expect(raider.has('module.flakCannon') && raider.has('module.incendiaryLauncher')).toBe(true);
    for (const id of ['faction.navy', 'faction.mercenary'] as const) {
      expect(listed(id), id).toContain('module.missileLauncher');
      expect(listed(id), id).toContain('module.ionCannon');
      expect(listed(id).filter((d) => ['module.flakCannon', 'module.incendiaryLauncher'].includes(d)), id).toEqual([]);
    }
    expect(listed('faction.cartel')).toContain('module.missileLauncher');
  });

  it('no raider carries an incendiary launcher below danger 3, and they do from danger 3', () => {
    expect(carried('faction.raider', [0, 1, 2], 20).has('module.incendiaryLauncher')).toBe(false);
    expect(carried('faction.raider', [0, 1, 2], 20).has('module.flakCannon')).toBe(true);
    expect(carried('faction.raider', [3, 4, 5], 20).has('module.incendiaryLauncher')).toBe(true);
  });

  it('every faction weapon is a real ship weapon', () => {
    for (const id of factionIds) for (const d of listed(id)) expect(weaponDefs, `${id} ${d}`).toContain(d);
  });

  it('start-area raiders (danger 0 to 2) are no harder than before: their light guns hit the hull no harder, the heavy gun is unchanged', () => {
    // Expected hull damage per second of one gun: shots x hull damage over the charge time (weapons.ts). Before, the raider's lights were ion 3 and
    // burst laser 2 (ion does no hull damage) and its heavy gun the mass driver alone.
    const dps = (def: string): number => {
      const w = content.weapons[mods[def]!.weapon as keyof typeof content.weapons];
      const hull = w.effects.find((e) => e.type === 'hullDamage');
      return hull && 'amount' in hull ? (w.shots * hull.amount) / w.chargeSec : 0;
    };
    const mix = (list: readonly { value: string; weight: number }[]): number => list.reduce((t, w) => t + w.weight * dps(w.value), 0) / list.reduce((t, w) => t + w.weight, 0);
    const before = mix([{ value: 'module.ionCannon', weight: 3 }, { value: 'module.burstLaser', weight: 2 }]);
    const startArea = factions['faction.raider'].weapons.light.filter((l) => (('minDanger' in l ? l.minDanger : 0) ?? 0) <= 2);
    expect(mix(startArea)).toBeLessThanOrEqual(before);
    expect(factions['faction.raider'].weapons.heavy).toEqual([{ value: 'module.massDriver', weight: 1 }]);
  });
});
