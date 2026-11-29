import { describe, expect, it } from 'vitest';
import { spawnCrew } from '../../sim/combat/ships';
import { homeShip } from '../../sim/combat/shipQuery';
import { ShipC } from '../../sim/combat/components';
import { CrewC, PositionC } from '../../sim/crew/components';
import { killCrew } from '../../sim/crew/death';
import { EquipC } from '../../sim/fight/components';
import { ItemStackC } from '../../sim/items/components';
import { newGame } from '../../sim/newGame';
import { shipIdAt, shipIdOf } from '../../sim/regions';
import { nth, run as runTicks } from '../../../test/support/sim';
import { done, outpostRegion, run, stockOn } from '../../../test/support/fixtures/ferry';
import { content } from '../index';
import { spillItems } from '../../sim/items/stacks';
import type { Sim } from '../../sim/sim';

const stacksOf = (sim: Sim, ship: number, item: string): number =>
  sim.world.query(ItemStackC).filter((i) => sim.world.get(i, ItemStackC)?.item === item && shipIdAt(sim, sim.world.get(i, ItemStackC)!.x, sim.world.get(i, ItemStackC)!.y) === ship).length;

const playerCrew = (sim: Sim): number =>
  sim.world.query(CrewC, PositionC).find((c) => shipIdOf(sim, sim.world.get(c, PositionC)) === nth(sim, 1)) as number;

describe('a weapon dropped by an enemy reaches the player (#49)', () => {
  it('a boarder killed on the player ship drops a floor stack that ordinary hauling stores and a crew member takes up', () => {
    const sim = newGame(3, content);
    const home = homeShip(sim);
    runTicks(sim, 3);
    const [boarder] = spawnCrew(sim, home, ['role.security']) as [number];
    sim.world.add(boarder, EquipC, { weapon: 'item.shotgun' });
    killCrew(sim, boarder);
    expect(sim.world.get(boarder, EquipC)?.weapon).toBeNull();
    expect(stacksOf(sim, home, 'item.shotgun')).toBe(1); // (1) the death leaves a floor stack on that ship
    runTicks(sim, 20 * 240);
    expect(stacksOf(sim, home, 'item.shotgun')).toBe(0);
    // (2) hauling stored it, and the unarmed-or-outgunned (a sidearm carrier) crew member's auto loadout then took it: it is the player's.
    const holders = sim.world.query(CrewC).filter((c) => sim.world.get(c, EquipC)?.weapon === 'item.shotgun');
    expect(stockOn(sim, home, 'item.shotgun') + holders.length).toBe(1);
    expect(holders.every((c) => shipIdOf(sim, sim.world.get(c, PositionC)) === home)).toBe(true);
  });

  it('a stack left on a prize is fetched home by a shuttle run (ferry.order from the prize), then equips', () => {
    const sim = newGame(3, content);
    const home = homeShip(sim);
    const prize = outpostRegion(sim, 70, 30, false);
    (sim.world.get(prize, ShipC) as { state: string }).state = 'prize';
    run(sim, 5);
    expect(spillItems(sim, prize, 76, 36, 'item.shotgun', 1)).toBe(0);
    expect(stacksOf(sim, prize, 'item.shotgun')).toBe(1);
    sim.enqueue({ type: 'ferry.order', from: prize, to: home, items: [{ item: 'item.shotgun', count: 1 }] });
    expect(run(sim, 8000, done)).toContain('ferry.delivered');
    expect(stockOn(sim, home, 'item.shotgun')).toBe(1);
    const me = playerCrew(sim);
    sim.enqueue({ type: 'crew.equip', id: me, item: 'item.shotgun' });
    run(sim, 20 * 30);
    expect(sim.world.get(me, EquipC)?.weapon).toBe('item.shotgun');
  });
});
