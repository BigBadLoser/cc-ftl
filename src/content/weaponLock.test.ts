import { describe, expect, it } from 'vitest';
import { homeShip } from '../sim/combat/shipQuery';
import { JobC } from '../sim/crew/components';
import { spillItems } from '../sim/items/stacks';
import { canBuild, isKnown, kitNeeded } from '../sim/modules/blueprints';
import { ModuleC } from '../sim/modules/components';
import { placementError } from '../sim/modules/spawn';
import { newGame } from '../sim/newGame';
import { shipGrid } from '../sim/regions';
import type { ItemDef, ModuleDef } from '../sim/registry';
import type { Sim } from '../sim/sim';
import { content } from '.';
import { factions } from './factions';
import { starterShips } from './ships/starterShips';
import { factionIds, gen } from '../../test/support/fixtures/shipgen';
import { step } from '../../test/support/sim';

/** Ship weapons (#380): two are known from the start, four are researched. */
const KNOWN = ['module.burstLaser', 'module.massDriver'];
const LOCKED = ['module.flakCannon', 'module.incendiaryLauncher', 'module.ionCannon', 'module.missileLauncher'];
const mods: Record<string, ModuleDef> = content.modules;
const items: Record<string, ItemDef> = content.items;

const weaponDefs = Object.entries(mods).filter(([, d]) => d.weapon && d.upgradeSlot === 'weapon' && !d.groundMount).map(([id]) => id);

describe('locked ship weapons', () => {
  it('a new game knows only the burst laser and the mass driver among the ship weapons', () => {
    expect([...weaponDefs].sort()).toEqual([...KNOWN, ...LOCKED].sort());
    for (const s of starterShips) {
      const sim = newGame(3, content, s.id);
      expect(weaponDefs.filter((d) => isKnown(sim, d)).sort(), s.name).toEqual([...KNOWN].sort());
    }
  });

  it('the starter ships carry only known weapons', () => {
    for (const s of starterShips) {
      const guns = (s.template.modules ?? []).map((m) => m.def).filter((d) => weaponDefs.includes(d));
      expect(guns.length, s.name).toBeGreaterThan(0);
      expect(guns.filter((d) => LOCKED.includes(d)), s.name).toEqual([]);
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

  it('every locked weapon has a salvaged kit that names it, dropped when it is stripped', () => {
    for (const def of LOCKED) {
      const kits = Object.entries(items).filter(([, i]) => i.kitFor === def).map(([id]) => id);
      expect(kits, def).toHaveLength(1);
      expect((mods[def]!.salvageExtra ?? []).map((e) => e.item), def).toEqual(kits);
    }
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
    const raider = carried('faction.raider', [1, 3, 6]);
    expect(raider.has('module.ionCannon') || raider.has('module.missileLauncher')).toBe(false);
    expect(raider.has('module.flakCannon') && raider.has('module.incendiaryLauncher')).toBe(true);
    for (const id of ['faction.navy', 'faction.mercenary'] as const) {
      expect(listed(id), id).toContain('module.missileLauncher');
      expect(listed(id), id).toContain('module.ionCannon');
      expect(listed(id).filter((d) => ['module.flakCannon', 'module.incendiaryLauncher'].includes(d)), id).toEqual([]);
    }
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
    expect(mix(factions['faction.raider'].weapons.light)).toBeLessThanOrEqual(before);
    expect(factions['faction.raider'].weapons.heavy).toEqual([{ value: 'module.massDriver', weight: 1 }]);
  });
});

describe('salvaged weapons can be built without the blueprint', () => {
  const KIT = 'item.kit.ionCannon';
  const ion = 'module.ionCannon';

  /** Orders `def` at the first tile that takes it; the rejection reasons, or the job's needs. */
  function place(sim: Sim, def: string): { reasons: string[]; needs?: { item: string; count: number }[] } {
    const ship = homeShip(sim);
    const g = shipGrid(sim, ship)!;
    for (let y = g.y0; y < g.y0 + g.height; y++) {
      for (let x = g.x0; x < g.x0 + g.width; x++) {
        if (placementError(sim, ship, def, x, y, 0)) continue; // found without time passing, so no crew moves the kit meanwhile
        sim.events.drain();
        sim.enqueue({ type: 'job.buildModule', ship, x, y, def, rot: 0 });
        sim.step();
        const reasons = sim.events.drain().flatMap((e) => (e.type === 'command.rejected' && e.command === 'job.buildModule' ? [e.reason] : []));
        return { reasons, needs: sim.world.query(JobC).map((j) => sim.world.get(j, JobC)!).find((j) => j.module?.def === def)?.needs };
      }
    }
    return { reasons: ['nowhere'] };
  }

  const home = (): Sim => {
    const sim = newGame(7, content);
    step(sim, 2);
    return sim;
  };
  /** One unit of `item` on the first free deck tile. */
  const spill = (sim: Sim, item: string): void => {
    const ship = homeShip(sim);
    const g = shipGrid(sim, ship)!;
    expect(spillItems(sim, ship, g.x0 + Math.floor(g.width / 2), g.y0 + Math.floor(g.height / 2), item, 1)).toBe(0);
  };

  it('is refused without the blueprint or a kit, and a kit lets through only its own weapon', () => {
    const sim = home();
    expect(canBuild(sim, homeShip(sim), ion)).toBe(false);
    expect(place(sim, ion).reasons).toEqual(['unknownBlueprint']);
    spill(sim, KIT);
    expect(kitNeeded(sim, homeShip(sim), ion)).toBe(KIT);
    expect(canBuild(sim, homeShip(sim), ion)).toBe(true);
    expect(canBuild(sim, homeShip(sim), 'module.missileLauncher')).toBe(false);
    expect(canBuild(sim, homeShip(sim), 'module.reactor.mk2')).toBe(false);
  });

  it('a kit adds one salvaged weapon to the job on top of its cost; a known blueprint needs none', () => {
    const sim = home();
    spill(sim, KIT);
    const r = place(sim, ion);
    expect(r.reasons).toEqual([]);
    expect(r.needs).toEqual([...mods[ion]!.cost!, { item: KIT, count: 1 }]);
    const known = home();
    known.story.blueprints.push(ion);
    spill(known, KIT);
    expect(kitNeeded(known, homeShip(known), ion)).toBeUndefined();
    expect(place(known, ion).needs).toEqual(mods[ion]!.cost);
  });

  it('the crew build it from the kit and use the kit up, without learning the blueprint', () => {
    const sim = home();
    spill(sim, KIT);
    const ship = homeShip(sim);
    const count = (): number => sim.world.query(ModuleC).filter((id) => sim.world.get(id, ModuleC)?.def === ion).length;
    expect(place(sim, ion).reasons).toEqual([]);
    step(sim, 20 * 60 * 6);
    expect(count()).toBe(1);
    expect(sim.story.blueprints.includes(ion)).toBe(false);
    spill(sim, 'item.kit.flakCannon');
    expect(kitNeeded(sim, ship, ion)).toBeUndefined();
  });
});
