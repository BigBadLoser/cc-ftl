import { describe, expect, it } from 'vitest';
import { content } from './index';
import type { ItemDef } from '../sim/registry';
import type { FactionDef } from '../sim/shipgen/types';
import { CrewC, PositionC } from '../sim/crew/components';
import { EquipC } from '../sim/fight/components';
import { armsAtDanger } from '../sim/fight/npcArms';
import { newGame } from '../sim/newGame';
import { shipIdOf } from '../sim/regions';
import type { Sim } from '../sim/sim';
import { nth, run } from '../../test/support/sim';

const FACTIONS = ['faction.scrapper', 'faction.raider', 'faction.cartel', 'faction.mercenary', 'faction.zealot', 'faction.navy', 'faction.civilian'];
const SEEDS = Array.from({ length: 300 }, (_, i) => i + 1);
const sim = newGame(1, content);
const items: Record<string, ItemDef> = content.items;
const factions: Record<string, FactionDef> = content.factions;

/** The share of (seed, place) rolls at this danger that carry anything. */
const share = (faction: string, depth: number): { any: number; items: Set<string> } => {
  let hit = 0;
  const items = new Set<string>();
  for (const seed of SEEDS) for (let place = 0; place < 4; place++) {
    const a = armsAtDanger(sim, { faction, seed, depth }, place);
    if (a) { hit++; items.add(a); }
  }
  return { any: hit / (SEEDS.length * 4), items };
};

describe('arms by danger (#49)', () => {
  it('danger 0-2 rolls nothing for any faction: the role loadout stands', () => {
    for (const f of FACTIONS) for (const d of [0, 1, 2]) expect(share(f, d).any, `${f} ${d}`).toBe(0);
  });

  it('every table entry is a hand weapon and a faction flavours its own', () => {
    for (const f of FACTIONS) for (const e of factions[f]?.arms ?? []) expect(items[e.item]?.hand, e.item).toBeTruthy();
    expect([...share('faction.raider', 9).items].sort()).toEqual(['item.breach_axe', 'item.flamethrower', 'item.shotgun', 'item.smg']);
    expect([...share('faction.navy', 9).items].sort()).toEqual(['item.laser_pistol', 'item.laser_rifle', 'item.rail_rifle']);
    expect([...share('faction.mercenary', 9).items].sort()).toEqual(['item.heavy_repeater', 'item.plasma_cutter', 'item.rail_rifle', 'item.shotgun', 'item.smg']);
  });

  it('the share rises with danger and stays sane', () => {
    for (const f of FACTIONS) {
      const [d3, d6, d9] = [3, 6, 9].map((d) => share(f, d).any) as [number, number, number];
      expect(d3, f).toBeGreaterThan(0);
      expect(d3, f).toBeLessThan(d9 + 1e-9);
      expect(d6, f).toBeGreaterThan(d3 * 0.9);
      expect(d9, f).toBeGreaterThan(0.3);
      expect(d9, f).toBeLessThan(0.95);
    }
  });

  it('is deterministic: the same seed carries the same arms', () => {
    for (const f of FACTIONS) for (const seed of SEEDS.slice(0, 40)) for (let p = 0; p < 4; p++) {
      expect(armsAtDanger(sim, { faction: f, seed, depth: 8 }, p)).toBe(armsAtDanger(sim, { faction: f, seed, depth: 8 }, p));
    }
  });

  it('a generated ship spawned deep carries rolled weapons on its armed crew, and a shallow one only what it did', () => {
    const arms = (s: Sim): (string | null | undefined)[] => {
      const ship = nth(s, 2);
      return s.world.query(CrewC, PositionC).filter((c) => shipIdOf(s, s.world.get(c, PositionC)) === ship).map((c) => s.world.get(c, EquipC)?.weapon);
    };
    const spawn = (depth: number, seed: number): Sim => {
      const s = newGame(1, content);
      s.enqueue({ type: 'debug.spawnGenerated', faction: 'faction.raider', seed, depth, cx: 130, cy: 70 });
      run(s, 2);
      return s;
    };
    const deep = SEEDS.slice(0, 30).flatMap((seed) => arms(spawn(9, seed))).filter((w): w is string => !!w);
    expect(deep.length).toBeGreaterThan(0);
    for (const w of deep) expect(items[w]?.hand).toBeTruthy();
    expect(SEEDS.slice(0, 10).flatMap((seed) => arms(spawn(1, seed))).filter(Boolean)).toEqual([]);
    expect(arms(spawn(9, 7))).toEqual(arms(spawn(9, 7)));
  });
});
