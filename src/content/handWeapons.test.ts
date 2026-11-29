import { describe, expect, it } from 'vitest';
import { content } from './index';
import type { ItemDef, RoleDef } from '../sim/registry';
import { CrewC } from '../sim/crew/components';
import { EquipC } from '../sim/fight/components';
import { armsFor } from '../sim/fight/arms';
import { newGame } from '../sim/newGame';
import { StorageC } from '../sim/items/components';
import { accepts, storageAdd } from '../sim/items/storage';
import { crewOn, run } from '../../test/support/sim';
import { shippedManifest } from '../../test/support/manifest';

const NEW = ['breach_axe', 'flamethrower', 'heavy_repeater', 'laser_pistol', 'laser_rifle', 'plasma_cutter', 'rail_rifle', 'shock_baton', 'shotgun', 'smg'];
const items: Record<string, ItemDef> = content.items;
const TIER_2 = ['breach_axe', 'laser_pistol', 'shock_baton', 'shotgun', 'smg'];

describe('the ten hand weapons with art (#49)', () => {
  it('each is a tiered, priced weapon item whose holster, hand and item sprites are in the manifest', () => {
    const assets = shippedManifest().assets;
    for (const id of NEW) {
      const def = items[`item.${id}`];
      expect(def?.hand, id).toBeTruthy();
      expect(def?.hand?.art?.id, id).toBe(id);
      expect(def?.tags, id).toContain('weapon');
      expect(def?.tier, id).toBe(TIER_2.includes(id) ? 2 : 3);
      expect(def?.price, id).toBeGreaterThan(0);
      for (const layer of [`crew.human.gear.holster.${id}`, `crew.human.gear.hand.${id}`]) expect(assets[layer], `${id} ${layer}`).toBeTruthy();
      // Its own item sprites: one lying loose (the UI icon too) and the crate; no borrowed icon.
      expect(def?.art, `${id} borrows no icon`).toBeUndefined();
      for (const size of ['s', 'l']) expect(assets[`item.${id}.${size}`], `${id} .${size}`).toBeTruthy();
    }
  });

  it('the armory locker takes them', () => {
    const filter = content.modules['module.storage_armory']?.storageAccepts;
    for (const id of NEW) expect(accepts(filter ? [...filter] : null, `item.${id}`), id).toBe(true);
  });

  it('armed NPC kinds and the starter ships keep the old kit: no new weapon in a role loadout or starting stock', () => {
    const added = NEW.map((n) => `item.${n}`);
    for (const [id, role] of Object.entries<RoleDef>(content.roles)) for (const item of role.loadout ?? []) expect(added, id).not.toContain(item);
    for (const [id, ship] of Object.entries(content.ships)) {
      const stock = JSON.stringify(ship.modules ?? []);
      for (const item of added) expect(stock, `${id} stocks ${item}`).not.toContain(item);
    }
    const sim = newGame(1, content);
    run(sim, 3);
    for (const id of crewOn(sim, 1)) expect(['item.sidearm', 'item.rifle', 'item.blade']).toContain(sim.world.get(id, EquipC)?.weapon);
  });

  it('a crew member fetches a new weapon from storage with crew.equip', () => {
    const sim = newGame(1, content);
    run(sim, 3);
    const store = sim.world.query(StorageC).find((s) => accepts(sim.world.get(s, StorageC)?.filter ?? null, 'item.shotgun')) as number;
    expect(storageAdd(sim, store, 'item.shotgun', 1)).toBe(1);
    const crew = crewOn(sim, 1).find((c) => sim.world.has(c, CrewC)) as number;
    sim.enqueue({ type: 'crew.equip', id: crew, item: 'item.shotgun' });
    run(sim, 20 * 30);
    expect(sim.world.get(crew, EquipC)?.weapon).toBe('item.shotgun');
    expect(armsFor(sim, crew)).toContain('item.shotgun');
  });
});
