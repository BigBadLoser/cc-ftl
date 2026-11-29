import { describe, expect, it } from 'vitest';
import { homeShip } from '../sim/combat/shipQuery';
import { JobC, PositionC } from '../sim/crew/components';
import { storageAdd } from '../sim/items/storage';
import { isKnown as isBlueprintKnown } from '../sim/modules/blueprints';
import { ModuleC } from '../sim/modules/components';
import { accessTile } from '../sim/modules/footprint';
import { newGame } from '../sim/newGame';
import type { ModuleDef, RecipeDef } from '../sim/registry';
import { ResearchC } from '../sim/research/components';
import { labsOf, stockOn } from '../sim/research/research';
import { deserialize, serialize } from '../sim/save';
import { content } from './index';

const modules: Record<string, ModuleDef> = content.modules;
const items: Record<string, unknown> = content.items;

describe('research content', () => {
  it('every project unlocks a blueprint module (or a recipe blueprint), costs real items and gates Mk III behind Mk II', () => {
    const projects = Object.entries(content.research);
    expect(projects.length).toBe(24);
    const recipeBlueprints = new Set(Object.values(content.recipes as Record<string, RecipeDef>).flatMap((r) => (r.blueprint ? [r.blueprint] : [])));
    for (const [id, p] of projects) {
      expect(p.unlocks.length > 0 || !!p.find, id).toBe(true);
      for (const u of p.unlocks) expect(!!modules[u]?.blueprint || recipeBlueprints.has(u), `${id} ${u}`).toBe(true);
      for (const c of p.cost) expect(items[c.item], `${id} ${c.item}`).toBeDefined();
      for (const r of p.requires ?? []) expect(modules[r], `${id} ${r}`).toBeDefined();
      expect(p.work, id).toBeGreaterThan(0);
    }
    for (const fam of ['reactor', 'shieldGen', 'engine']) {
      const mk2 = content.research[`research.${fam}.mk2`];
      const mk3 = content.research[`research.${fam}.mk3`];
      expect(mk2?.requires).toEqual([`module.${fam}`]);
      expect(mk3?.requires).toEqual([`module.${fam}.mk2`]);
      expect(mk3?.cost.length).toBeGreaterThan(mk2?.cost.length ?? 99);
    }
  });

  it('every find and reveal names something real, and every hidden project is revealed by some project', () => {
    const all = Object.entries(content.research);
    const revealed = new Set(all.flatMap(([, p]) => p.reveals ?? []));
    for (const [id, p] of all) {
      if (p.find) {
        expect(items[p.find], id).toBeDefined();
        expect(p.cost.some((c) => c.item === p.find), `${id} consumes its find`).toBe(true);
        expect(p.reveals?.length, id).toBeGreaterThan(0);
      }
      for (const r of p.reveals ?? []) expect(content.research[r]?.hidden, `${id} reveals ${r}`).toBe(true);
      if (p.hidden) expect(revealed.has(id), `${id} is never revealed`).toBe(true);
      expect((content.researchBands ?? []).some((b) => b.id === p.category), id).toBe(true);
    }
  });

  it('the research module is a basic blueprint, so research is reachable on day one', () => {
    const def = modules['module.research'];
    expect(def?.research).toBe(true);
    expect(def?.blueprint).toBeUndefined();
    expect(isBlueprintKnown(newGame(1, content), 'module.research')).toBe(true);
  });

  it('every role can work research but the creatures and the security bot; the scientist has science', () => {
    for (const [id, role] of Object.entries(content.roles)) {
      const none = id.startsWith('role.alien') || id === 'role.robot_security';
      expect(role.priorities.research > 0, id).toBe(!none);
    }
    expect(content.roles['role.scientist']?.skills?.science).toBe(6);
  });

  it('queues Mk II on the starter ship, pays it from stock and survives a save', () => {
    const sim = newGame(7, content);
    const ship = homeShip(sim);
    const store = sim.world.query(ModuleC).find((id) => sim.content.modules[sim.world.get(id, ModuleC)?.def ?? '']?.storage) as number;
    const s = sim.world.get(store, ModuleC);
    // Drop the 3x2 research bench on free floor near the first storage module.
    for (let dy = -6; dy <= 6 && labsOf(sim, ship).length === 0; dy++) {
      for (let dx = -8; dx <= 8 && labsOf(sim, ship).length === 0; dx++) {
        sim.enqueue({ type: 'debug.spawnModule', ship, x: (s?.x ?? 0) + dx, y: (s?.y ?? 0) + dy, def: 'module.research', rot: 0 });
        sim.step();
      }
    }
    expect(labsOf(sim, ship)).toHaveLength(1);
    const before = { e: stockOn(sim, ship, 'item.electronics'), c: stockOn(sim, ship, 'item.data_core') };
    storageAdd(sim, store, 'item.electronics', 60);
    storageAdd(sim, store, 'item.data_core', 10);
    sim.events.drain();
    sim.enqueue({ type: 'research.queue', ship, project: 'research.reactor.mk3' });
    sim.step();
    expect(sim.events.drain().map((e) => (e.type === 'command.rejected' ? e.reason : ''))).toContain('hidden');
    sim.enqueue({ type: 'research.queue', ship, project: 'research.reactor.mk2' });
    for (let i = 0; i < 20; i++) sim.step();
    expect(sim.world.get(ship, ResearchC)?.paid).toBe(true);
    expect(stockOn(sim, ship, 'item.electronics')).toBe(before.e + 60 - 20);
    expect(stockOn(sim, ship, 'item.data_core')).toBe(before.c + 10 - 4);
    // The research job is worked from the bench's chair: its access tile, inside the footprint.
    const lab = labsOf(sim, ship)[0] as number;
    const lm = sim.world.get(lab, ModuleC);
    const at = lm && accessTile(modules['module.research'] as ModuleDef, lm.x, lm.y, lm.rot);
    const job = sim.world.query(JobC).map((id) => sim.world.get(id, JobC)).find((j) => j?.kind === 'research' && j.target === lab);
    expect(at).toBeTruthy();
    expect(job && { x: job.x, y: job.y }).toEqual(at);
    expect(job?.size).toBeUndefined();
    // A crew member walks into the chair and works from it.
    let worker = 0;
    for (let i = 0; i < 4000 && !worker; i++) {
      sim.step();
      const j = sim.world.query(JobC).map((id) => sim.world.get(id, JobC)).find((x) => x?.kind === 'research' && x.target === lab);
      const pos = j?.reservedBy ? sim.world.get(j.reservedBy, PositionC) : undefined;
      if (j && pos && pos.x === j.x && pos.y === j.y) worker = j.reservedBy;
    }
    expect(worker).not.toBe(0);
    const copy = deserialize(serialize(sim), content);
    expect(copy.world.get(ship, ResearchC)).toEqual(sim.world.get(ship, ResearchC));
  });
});
