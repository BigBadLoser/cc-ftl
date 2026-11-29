import { ShipC } from '../combat/components';
import { ModuleC } from '../modules/components';
import { shipIdOf } from '../regions';
import type { Sim } from '../sim';
import type { FuelSupply } from './defs';
import { gridStock, takeGridStock } from './stock';

/**
 * A port's fuel supply (#630): the supplier tops up the fuel store of every fuelled module (reactors) on the ships of its own side in the node,
 * itself included, straight into the store: no crew walk to it, so a sealed reactor pod is refuelled too. One unit of `supply.item` from the
 * supplier's stock (`gridStock`) buys `perUnit` units of fuel, rounded down to whole units taken. A nest supplies its rogue ships this way;
 * the field is content (`NestDef.refuels`), so a station could carry one later. A wreck a party is working supplies its side (`side`) before it is
 * raised, from the stock above what its parts still need (`keep`): the scout's sealed reactors stay lit while the party works. Returns the units of fuel put in.
 */
export function supplyFuel(sim: Sim, supplier: number, supply: FuelSupply, opts: { side?: string; keep?: number } = {}): number {
  const side = opts.side ?? sim.world.get(supplier, ShipC)?.faction;
  const keep = opts.keep ?? 0;
  if (!side || supply.perUnit <= 0) return 0;
  let credit = 0;
  let given = 0;
  for (const id of sim.world.query(ModuleC)) {
    const m = sim.world.get(id, ModuleC);
    const fuel = m && sim.content.modules[m.def]?.fuel;
    if (!m || !fuel || m.hp <= 0) continue;
    const ship = sim.world.get(shipIdOf(sim, m), ShipC);
    if (!ship || ship.faction !== side || (ship.state !== 'active' && ship.state !== 'disabled')) continue;
    let want = fuel.store - (m.fuel ?? 0);
    while (want > 0) {
      if (credit <= 0) {
        if (gridStock(sim, supplier, supply.item) <= keep || takeGridStock(sim, supplier, supply.item, 1) < 1) return given;
        credit += supply.perUnit;
      }
      const put = Math.min(want, credit);
      m.fuel = (m.fuel ?? 0) + put;
      credit -= put;
      want -= put;
      given += put;
    }
  }
  return given;
}
