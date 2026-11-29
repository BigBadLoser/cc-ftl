import type { ContentRegistry } from '../sim';
import { structCosts } from './costs';
import { items } from './items';
import { crewNames } from './names';
import { modules as baseModules } from './modules';
import { tierModules } from './tiers';
import { lockWeapons } from './weaponGates';
import { groundMounts } from './groundMounts';
import { landingPads } from './landingPads';
import { research, researchBands } from './research';
import { loot } from './loot';
import { recipes } from './recipes';
import { crops } from './crops';
import { roles } from './roles';
import { traits } from './traits';
import { careers, upbringings } from './backgrounds';
import { policies } from './policies';
import { schedules } from './schedules';
import { interactions } from './interactions';
import { weapons } from './weapons';
import { vehicles } from './vehicles';
import { drones } from './drones';
import { species } from './species';
import { suit } from './suit';
import { factions } from './factions';
import { raiderBoarder, raiderBoarderId, raiderShip, raiderShipId } from './ships/raider';
import { events } from './events';
import { sceneRules } from './sceneRules';
import { goals } from './goals';
import { galaxy } from './galaxy';
import { trade } from './trade';
import { stations } from './stations';
import { yard } from './yard';
import { blackMarkets } from './blackMarkets';
import { creatures } from './creatures';
import { ores } from './ores';
import { injuries } from './injuries';
import { starterShip, starterShipId } from './ships/starter';
import { starterShips } from './ships/starterShips';
import { rogueShipyard, rogueShipyardId } from './ships/rogue';
import { debugShip, debugShipId } from './ships/debugShip';

const weaponMods = lockWeapons(baseModules);
const modules = { ...weaponMods, ...tierModules, ...groundMounts(weaponMods), ...landingPads };

export const content = {
  ships: { [starterShipId]: starterShip, [raiderShipId]: raiderShip, [raiderBoarderId]: raiderBoarder, [rogueShipyardId]: rogueShipyard, [debugShipId]: debugShip, ...Object.fromEntries(starterShips.map((s) => [s.id, s.template])) },
  roles,
  modules,
  species,
  crewNames,
  traits,
  upbringings,
  careers,
  policies,
  schedules,
  interactions,
  items,
  recipes,
  crops,
  structCosts,
  weapons,
  vehicles,
  drones,
  suit,
  events,
  sceneRules,
  goals,
  factions,
  galaxy,
  stations,
  yard,
  blackMarkets,
  trade,
  creatures,
  ores,
  injuries,
  loot,
  research,
  researchBands: [...researchBands],
} satisfies ContentRegistry;
