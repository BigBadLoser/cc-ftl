import { markRaiders } from '../capture/coreRaid';
import { CombatC, ShipC } from '../combat/components';
import { DeadC, PositionC } from '../crew/components';
import { isIncapacitated } from '../crew/helpers';
import { shipById } from '../combat/shipQuery';
import { AllegianceC, EquipC } from '../fight/components';
import { armsAtDanger } from '../fight/npcArms';
import { inEngagement, opposed } from '../galaxy/engagements';
import { ModuleC } from '../modules/components';
import { AirlockC, airlockWorking } from '../modules/airlock';
import { shipIdOf } from '../regions';
import type { Sim } from '../sim';
import { BOARDING_MIN_HOME } from '../tuning';
import { VehicleC, type Boarder } from '../vehicles/components';
import { dockError } from '../vehicles/handlers';
import { vehicleDefOf } from '../vehicles/lifecycle';
import { isPlayers } from '../side';

/**
 * The ships a ship's boarding party goes for, in order: in a fight between NPC ships here, its foes there (the one it is fighting first: NPCs board
 * each other as they board the player, #603); otherwise the live player ships.
 */
export function boardTargets(sim: Sim, shipId: number): number[] {
  const live = (id: number): boolean => {
    const s = sim.world.get(id, ShipC);
    return !!s && (s.state === 'active' || s.state === 'disabled');
  };
  if (!inEngagement(sim, shipId)) return sim.world.query(ShipC).filter((id) => live(id) && isPlayers(sim, id));
  const prey = sim.world.get(shipId, CombatC)?.prey;
  const foes = sim.world.query(ShipC).filter((id) => live(id) && opposed(sim, shipId, id));
  return prey !== undefined && foes.includes(prey) ? [prey, ...foes.filter((id) => id !== prey)] : foes;
}

/** The first free working airlock of the first ship the shuttle's home ship boards (`boardTargets`), or 0. */
export function pickAirlock(sim: Sim, vehicle: number): number {
  for (const sid of boardTargets(sim, sim.world.get(vehicle, VehicleC)?.homeShip ?? 0)) {
    for (const mid of sim.world.query(AirlockC)) {
      if (shipIdOf(sim, sim.world.get(mid, ModuleC)) === sid && airlockWorking(sim, mid) && !dockError(sim, vehicle, mid)) return mid;
    }
  }
  return 0;
}

/**
 * Send a ship's boarding party: the highest-id crew (up to `party`, always leaving BOARDING_MIN_HOME aboard) go to its stowed shuttle (`vehicle.embark`),
 * and `boardingAiSystem` flies it from there. False when there is no shuttle or no airlock to land at yet (the caller tries again); a ship with too few
 * crew to send anyone is finished ('done').
 */
export function startParty(sim: Sim, shipId: number, b: Boarder): boolean {
  const weapon = b.weapon;
  let vehicle = 0;
  for (const vid of sim.world.query(VehicleC)) {
    const v = sim.world.get(vid, VehicleC);
    if (v && v.homeShip === shipId && v.state === 'stowed' && sim.content.vehicles?.[v.def]?.class !== 'pod') {
      vehicle = vid;
      break;
    }
  }
  const v = vehicle ? sim.world.get(vehicle, VehicleC) : undefined;
  if (!v || !pickAirlock(sim, vehicle)) return false; // nothing to fly or nowhere to land yet: try again next tick
  const able = sim.world.query(PositionC).filter((c) =>
    shipIdOf(sim, sim.world.get(c, PositionC)) === shipId && !sim.world.has(c, DeadC) && !isIncapacitated(sim, c));
  const n = Math.min(b.party, (vehicleDefOf(sim, v)?.capacity ?? 0) + 1, able.length - BOARDING_MIN_HOME);
  if (n < 1) {
    b.state = 'done';
    return false;
  }
  b.crew = able.slice(-n);
  if (b.coreRaid) markRaiders(sim, b.crew, shipId);
  b.vehicle = vehicle;
  b.timer = 0;
  b.state = 'loading';
  const gen = shipById(sim, shipId)?.gen;
  for (const [place, crew] of b.crew.entries()) {
    const arms = armsAtDanger(sim, gen, 1000 + place) ?? weapon; // the faction's arms by danger, else the template's weapon
    if (arms) sim.world.add(crew, EquipC, { weapon: arms });
    const a = sim.world.get(crew, AllegianceC);
    if (a) a.ship = shipId; // the party serves its ship wherever it goes (fight/relations.ts `crewShipOf`)
    sim.enqueue({ type: 'vehicle.embark', crew, vehicle });
  }
  return true;
}
