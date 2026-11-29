import { describe, expect, it } from 'vitest';
import { cachedScenario } from '../../test/support/scenario';
import { run } from '../../test/support/run';
import { expectReplayable } from '../../test/support/world';
import { ShipC } from '../sim/combat/components';
import { wreckShip } from '../sim/combat/wreck';
import { PositionC } from '../sim/crew/components';
import { EvaFloatC } from '../sim/eva/components';
import { spillItems } from '../sim/items/stacks';
import { ModuleC } from '../sim/modules/components';
import { RogueNestC, type RogueNest } from '../sim/nests/components';
import { ablePartyOf } from '../sim/nests/party';
import { nestPlan } from '../sim/nests/plan';
import { gridStock, partsStanding } from '../sim/nests/stock';
import { supplyFuel } from '../sim/nests/supply';
import { shipGrid, shipIdOf } from '../sim/regions';
import { HackedC, InertC } from '../sim/robots/components';
import { aiCores } from '../sim/robots/core';
import { hostilesAboard } from '../sim/salvage/counts';
import { placeSalvageOrder } from '../sim/salvage/handlers';
import type { Sim } from '../sim/sim';

type Stage = 'scouted' | 'stripping' | 'building' | 'nest';
const staged = (stage: Stage): Sim => cachedScenario('nest', { seed: 3, params: { stage } }).sim;
const nestOf = (sim: Sim): { wreck: number; n: RogueNest } => {
  const wreck = sim.world.query(RogueNestC)[0] ?? 0;
  return { wreck, n: sim.world.get(wreck, RogueNestC) as RogueNest };
};
const shipOf = (sim: Sim, crew: number): number => shipIdOf(sim, sim.world.get(crew, PositionC));

describe('a live rogue nest (#630)', () => {
  it('a claimed wreck has its scout hovering beside it, the party aboard the scout', () => {
    const sim = staged('scouted');
    const { wreck, n } = nestOf(sim);
    const scout = sim.world.get(n.scout, ShipC);
    expect(scout?.state).toBe('active');
    expect(scout?.faction).toBe('rogue');
    const a = shipGrid(sim, wreck)!.rect, b = shipGrid(sim, n.scout)!.rect;
    const gap = Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w), a.y - (b.y + b.h), b.y - (a.y + a.h));
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThanOrEqual(3);
    expect(n.party.length).toBe(sim.content.nest!.party.length);
    expect(n.party.every((id) => shipOf(sim, id) === n.scout)).toBe(true);
  });

  it('the party floats across by EVA and the claim moves to stripping', () => {
    const sim = staged('scouted');
    const { wreck, n } = nestOf(sim);
    let floated = false;
    for (let t = 0; t < 120 && n.stage === 'scouted'; t++) {
      run(sim, 20);
      floated ||= n.party.some((id) => sim.world.get(id, EvaFloatC)?.mode === 'out');
    }
    expect(floated).toBe(true);
    expect(n.stage).toBe('stripping');
    expect(n.party.some((id) => shipOf(sim, id) === wreck)).toBe(true);
  });

  it('while the party lives the wreck is theirs: the player cannot order it stripped, and the robots count as hostiles aboard', () => {
    const sim = staged('stripping');
    const { wreck } = nestOf(sim);
    expect(placeSalvageOrder(sim, wreck, ['tech'])).toBe('claimed');
    expect(hostilesAboard(sim, wreck).crew).toBeGreaterThan(0);
  });

  it('building: the template stands part by part and the wreck is raised as an active, immobile rogue nest', () => {
    const sim = staged('building');
    const { wreck, n } = nestOf(sim);
    const plan = nestPlan(sim, n.wreck)!;
    const before = partsStanding(sim, wreck, plan);
    for (let t = 0; t < 40 && n.stage === 'building'; t++) run(sim, 600);
    expect(before).toBeLessThan(plan.parts.length);
    expect(n.stage).toBe('nest');
    expect(partsStanding(sim, wreck, plan)).toBe(plan.parts.length);
    const ship = sim.world.get(wreck, ShipC)!;
    expect([ship.state, ship.faction]).toEqual(['active', 'rogue']);
  });

  it('the scout destroyed before the nest stands: the party goes inert and the claim shuts', () => {
    const sim = staged('stripping');
    const { n } = nestOf(sim);
    wreckShip(sim, n.scout);
    run(sim, 40);
    expect(ablePartyOf(sim, n)).toEqual([]);
    expect([n.stage, n.shut]).toEqual(['shut', 'cleared']);
  });

  it('hacking the nest core shuts the nest down for good, its robots inert', () => {
    const sim = staged('nest');
    const { wreck, n } = nestOf(sim);
    const core = aiCores(sim, wreck)[0] as number;
    sim.world.add(core, HackedC, { by: 'player', tick: sim.tick });
    run(sim, 40);
    expect([n.stage, n.shut]).toEqual(['shut', 'hacked']);
    expect(n.party.every((id) => sim.world.has(id, InertC))).toBe(true);
  });

  it('a nest refuels the ships of its side from its energy scrap, perUnit fuel a unit', () => {
    const sim = staged('nest');
    const { wreck, n } = nestOf(sim);
    const supply = sim.content.nest!.refuels;
    const plan = nestPlan(sim, n.wreck)!;
    const grid = shipGrid(sim, wreck)!;
    const p = plan.parts[0]!;
    spillItems(sim, wreck, grid.x0 + p.x, grid.y0 + p.y, supply.item, 5);
    const rogue = sim.world.query(ShipC).filter((id) => id !== wreck && sim.world.get(id, ShipC)?.faction === 'rogue' && sim.world.get(id, ShipC)?.state === 'active');
    const tanks = sim.world.query(ModuleC).filter((id) => {
      const m = sim.world.get(id, ModuleC)!;
      return rogue.includes(shipIdOf(sim, m)) && !!sim.content.modules[m.def]?.fuel;
    });
    expect(tanks.length).toBeGreaterThan(0);
    for (const id of tanks) sim.world.get(id, ModuleC)!.fuel = 0;
    const stock = gridStock(sim, wreck, supply.item);
    const given = supplyFuel(sim, wreck, supply);
    expect(given).toBeGreaterThan(0);
    expect(stock - gridStock(sim, wreck, supply.item)).toBe(Math.ceil(given / supply.perUnit));
    expect(supplyFuel(sim, wreck, supply, { side: 'navy' })).toBe(0);
  });

  it('replays: the live stages are deterministic', () => {
    expectReplayable(() => staged('stripping'), 1200);
  });
});
