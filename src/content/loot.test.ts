import { researchMinutes } from './researchPace';
import { describe, expect, it } from 'vitest';
import { planDerelict } from '../sim/combat/derelict';
import { stockOn } from '../sim/research/research';
import { homeShip } from '../sim/combat/shipQuery';
import { ModuleC } from '../sim/modules/components';
import { salvageExtras, spillScrap } from '../sim/salvage/yield';
import type { RuinMeta } from '../sim/shipgen/ruinTypes';
import { fileCache } from '../../test/support/cache';
import { cachedNewGame, content } from '../../test/support/content';

const items: Record<string, unknown> = content.items;
const MATERIALS = ['item.data_core', 'item.alien_tissue', 'item.artifact'];

/** Every loose item and cache item on a ruined wreck. */
const found = (meta: RuinMeta): { item: string; count: number }[] => [...meta.items, ...meta.caches.flatMap((k) => k.items)];

describe('research materials', () => {
  it('are real items, with art, a price and a tag, that no recipe makes', () => {
    for (const id of MATERIALS) {
      const def = content.items[id as keyof typeof content.items] as { tags: string[]; price?: number; tier?: number; stackSize: number };
      expect(def, id).toBeDefined();
      expect(def.tags).toContain('research');
      expect(def.price).toBeGreaterThan(0);
      expect(def.tier).toBeGreaterThan(0);
      expect(def.stackSize).toBeLessThanOrEqual(10);
      for (const r of Object.values(content.recipes)) expect(r.outputs.map((o) => o.item), id).not.toContain(id);
    }
    const price = (id: string) => (items[id] as { price: number }).price;
    expect(price('item.artifact')).toBeGreaterThan(price('item.alien_tissue'));
    expect(price('item.alien_tissue')).toBeGreaterThan(price('item.data_core'));
  });

  it('every research cost is an item that exists, and no cost is a stand-in', () => {
    for (const [id, p] of Object.entries(content.research)) {
      for (const c of p.cost) {
        expect(items[c.item], `${id} ${c.item}`).toBeDefined();
        expect(['item.parts', 'item.rare_ore'], `${id} still pays a stand-in`).not.toContain(c.item);
      }
    }
    const cost = (id: string, item: string) => content.research[id]?.cost.find((c) => c.item === item)?.count ?? 0;
    for (const fam of ['reactor', 'shieldGen', 'engine']) {
      expect(cost(`research.${fam}.mk2`, 'item.data_core')).toBeGreaterThan(0);
      expect(cost(`research.${fam}.mk3`, 'item.data_core')).toBeGreaterThan(cost(`research.${fam}.mk2`, 'item.data_core'));
      expect(cost(`research.${fam}.mk3`, 'item.artifact')).toBe(2);
    }
    expect(cost('research.drone.medic', 'item.alien_tissue')).toBe(2);
  });

  it('paces one researcher at workSpeed 1 (20 ticks a second) to the design targets', () => {
    const minutes = (id: string) => researchMinutes(content.research[id]?.work ?? 0);
    for (const fam of ['reactor', 'shieldGen', 'engine']) {
      expect(minutes(`research.${fam}.mk2`)).toBeGreaterThanOrEqual(30);
      expect(minutes(`research.${fam}.mk2`)).toBeLessThanOrEqual(45);
      expect(minutes(`research.${fam}.mk3`)).toBeGreaterThanOrEqual(90);
      expect(minutes(`research.${fam}.mk3`)).toBeLessThanOrEqual(120);
    }
    for (const [id, p] of Object.entries(content.research)) {
      if (/\.mk[23]$/.test(id)) continue;
      expect(researchMinutes(p.work), id).toBeGreaterThanOrEqual(20);
      expect(researchMinutes(p.work), id).toBeLessThanOrEqual(45);
    }
  });
});

describe('loot pools', () => {
  it('only name items that exist', () => {
    for (const [pool, entries] of Object.entries(content.loot)) for (const e of entries) expect(items[e.item], `${pool} ${e.item}`).toBeDefined();
  });
});

/** Seeds the fast guard plays; loot.slow.test.ts plays 16. */
const N = 3;
/** Two seeds known to hold an artifact at tier 6 (1185, 1333); the sweep is in the slow file. */
const ART_SEEDS = [1185, 1333];

describe('what wrecks hold', () => {
  const sim = cachedNewGame(1);
  const plans = fileCache<string, ReturnType<typeof planDerelict>>();
  const plan = (faction: string, depth: number, seed: number, cause: 'combat' | 'decay') => {
    const key = `${faction}/${depth}/${seed}/${cause}`;
    let p = plans.get(key);
    if (!p) { p = planDerelict(sim, { faction, depth, seed, intensity: 0.8, cause }); plans.set(key, p); }
    return typeof p === 'string' ? null : p;
  };
  const SEEDS = Array.from({ length: 16 }, (_, i) => 1000 + i * 37).slice(0, N);

  it('hold artifacts only from tier 6 up (and do, in deep caches)', () => {
    let deep = 0;
    for (const depth of [5, 6, 9]) {
      for (const seed of ART_SEEDS) {
        const p = plan('faction.civilian', depth, seed, seed % 2 ? 'combat' : 'decay');
        if (!p) continue;
        const n = found(p.meta).filter((i) => i.item === 'item.artifact');
        if (depth < 6) expect(n, `tier ${depth} seed ${seed}`).toHaveLength(0);
        else for (const a of n) { deep++; expect(a.count).toBe(1); }
      }
    }
    expect(deep).toBeGreaterThan(0);
  });

  it('hold data cores from tier 0, in caches', () => {
    let cores = 0;
    for (const seed of SEEDS) {
      const p = plan('faction.scrapper', 0, seed, 'decay');
      if (p) cores += p.meta.caches.flatMap((k) => k.items).filter((i) => i.item === 'item.data_core').length;
    }
    expect(cores).toBeGreaterThan(0);
  });

  it('leave alien tissue only where aliens nested, never on a robot or uninfested wreck', () => {
    let tissue = 0;
    for (const seed of SEEDS) {
      for (const faction of ['faction.civilian', 'faction.scrapper', 'faction.drones']) {
        const p = plan(faction, 0, seed, 'decay');
        if (!p) continue;
        const n = found(p.meta).filter((i) => i.item === 'item.alien_tissue');
        const nested = p.meta.hooks.some((h) => h.kind === 'nest');
        if (n.length) { tissue++; expect(nested, `${faction} ${seed}`).toBe(true); expect(faction).not.toBe('faction.drones'); }
        if (!nested) expect(n).toHaveLength(0);
      }
    }
    expect(tissue).toBeGreaterThan(0);
    for (let i = 0; i < 6; i++) {
      const p = planDerelict(sim, { faction: 'faction.civilian', depth: 3, seed: 500 + i, infest: 'none' });
      if (typeof p !== 'string') expect(found(p.meta).filter((it) => it.item === 'item.alien_tissue')).toHaveLength(0);
    }
  });

  it('is deterministic per seed', () => {
    const a = plan('faction.civilian', 7, 4242, 'decay');
    expect(JSON.stringify(plan('faction.civilian', 7, 4242, 'decay')?.meta)).toBe(JSON.stringify(a?.meta));
  });
});

describe('stripping a computer', () => {
  const extra = (id: string) => (content.modules[id as keyof typeof content.modules] as { salvageExtra?: { item: string; chance: number }[] }).salvageExtra;

  it('is data on the module defs: the consoles, helm and research module, never the plain parts', () => {
    for (const id of ['module.console', 'module.research', 'module.helm', 'module.weaponsConsole', 'module.shieldConsole']) expect(extra(id)?.[0]?.item, id).toBe('item.data_core');
    for (const id of ['module.reactor', 'module.bed', 'module.engine', 'module.storage']) expect(extra(id), id).toBeUndefined();
  });

  it('rolls a data core at the def chance on the sim rng, deterministically', () => {
    const e = extra('module.research')!;
    const sim = cachedNewGame(1);
    const roll = (state: number) => { sim.rng.setState(state); return salvageExtras(sim, e as never); };
    let cores = 0;
    const N = 2000;
    for (let i = 0; i < N; i++) cores += roll(i * 7919 + 1).length;
    expect(cores / N).toBeGreaterThan(e[0]!.chance - 0.05);
    expect(cores / N).toBeLessThan(e[0]!.chance + 0.05);
    expect(roll(77)).toEqual(roll(77));
  });

  it('spills the find on the deck next to the scrap', () => {
    const sim = cachedNewGame(1);
    const ship = homeShip(sim);
    const at = sim.world.query(ModuleC).map((id) => sim.world.get(id, ModuleC)).find((m) => m && sim.content.modules[m.def]?.storage);
    const before = stockOn(sim, ship, 'item.data_core');
    spillScrap(sim, ship, at?.x ?? 0, (at?.y ?? 0) + 1, 'tech', [{ item: 'item.metal', count: 6 }], [{ item: 'item.data_core', chance: 1, count: [2, 2] }]);
    expect(stockOn(sim, ship, 'item.data_core')).toBe(before + 2);
  });

  it('rolls nothing, and leaves the sim rng alone, when a module has no extras', () => {
    const sim = cachedNewGame(1);
    const ship = homeShip(sim);
    spillScrap(sim, ship, 3, 3, 'hull', [{ item: 'item.metal', count: 1 }], undefined);
    const state = sim.rng.getState();
    spillScrap(sim, ship, 3, 3, 'hull', [{ item: 'item.metal', count: 1 }], []);
    expect(sim.rng.getState()).toBe(state);
  });
});
