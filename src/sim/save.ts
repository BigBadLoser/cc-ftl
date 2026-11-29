import type { QueuedCommand } from './commands';
import type { Sector } from './combat/components';
import { World, type WorldData } from './ecs';
import { restoreTasks } from './ai/task';
import type { ContentRegistry } from './registry';
import { SectorGrid, type SectorGridData } from './sectorGrid';
import type { SectorArchive } from './sector/archive';
import { nodeSize } from './sector/size';
import { Sim } from './sim';
import { newBonds, type BondState } from './crew/bonds';
import { newStory, type StoryState } from './story/state';
import { loadGalaxy, saveGalaxy, type GalaxySave } from './galaxy/state';
import { newTrade, type TradeState } from './trade/types';
import { newYard, type YardState } from './yard/types';

/**
 * Current save format version. Bump it whenever the shape changes. Saves are not migrated (user decision, 2026-10-19:
 * this is a prototype): a save of any other version is refused and the game starts fresh.
 * v13 (sector grid step 2): the sector's tiles are one `SectorGrid` (`sector.grid`, chunks), `grids` keeps only each
 * grid's window rectangle.
 * v14 (step 8): vehicles keep position, heading and altitude in `BodyC`; `VehicleC.homeShip` and `hover` are ShipC ids;
 * `EvaFloatC.sx/sy` is the hatch point in sector tiles.
 * v15 (step 6, the coordinate flip): every component position (crew, paths, modules, jobs, items, ...) is a sector tile;
 * the shape is unchanged but the meaning is not, so v14 saves are refused.
 * v16 (step 7a): `ItemStack` drops `shipId` (the owning ship is read from the `ship` layer at the stack's tile).
 * v17/v18 (steps 7b, 7b2): module, job, drafted and position drop `shipId`.
 * v19 (step 7c): `Target.ship`, `Projectile.fromShip` and `CoreLink.ship` are ShipC entity ids (were grid ids).
 * v20 (step 7d): no grid windows. `grids` (the window rectangles) is gone from the save and `ShipC.gridId` with it: a ship is its
 * ShipC entity id and its rectangle is the ShipC x, y, width, height.
 * v22: cargo containers (`ContainerC`; a detached one is a free BodyC entity with its StorageC and no ModuleC).
 * v23: `ShipC.ruin` (a derelict's dressing data for the renderer: breach, decal and hook art, module art overrides).
 * v25 (step 9a): `sector.node`, `sector.state` ('active' | 'deploying') and `sector.packet` (the player's ship in transit while
 * deploying), plus `archives` (every sector the player left, frozen).
 * v26: stations (`ShipC.immobile`, `ShipC.dormant`, `StationC`, `StationAlarmC`, `StationCrewC`, `WantedC`) and the `patrol`
 * work category in every `PrioritiesC`.
 * v27 (galaxy): `galaxy` (the starmap state; its chunks are listed by key and regenerated from the seed, with the
 * `generatorVersion` they were made under, which must match).
 * v28 (asteroids slices 1-3; earlier numbered v26-v27 on the branch, never shipped): tile fields `ore` and `oreAmt`, struct kinds Rock and CoreRock, and `AsteroidC` regions that own
 * their rock tiles in the `ship` layer.
 *   Then: CoreRock is gone; struct 6 is rock Ground (walkable, airless foundation); `AsteroidC.coverage`
 * replaces `hollow` and `core`.
 * v29: raw ore items (`item.iron_ore`, `item.rare_ore`) and the 3x4 crafting `module.refinery`.
 * v30: one dormancy state: outposts are stamped `immobile` + `dormant` (like dens); `ShipC.outpost.provoked` and `outpost.provoked` are gone.
 * v31: asteroid outposts are real stations (`station.<kind>` outpost tier): crewed, with `StationC`, `StationAlarmC`, a trader and `ShipC.gen`.
 * v32: finished rock walls (Struct.RockWall) and no ore on big asteroids.
 * v33: `MiningPodC.spot` (where a pod hovers to cut its tile, clear of other pods).
 * v34 (base logistics, numbered in parallel with NPC traffic below): `FerryC` (base-logistics runs on shuttles) and `ShipC.outpost.dock` (the outpost's dock airlock).
 * v35 (logistics, likewise): `TransferC` (logistics orders), `SalvageWatchC`, `Ferry.transfer|loaded|left`.
 * v34 (NPC traffic): `galaxy.turnClock`, `galaxy.fleets`, `galaxy.encounters`, `galaxy.nextFleet`.
 * v35 (encounters): `galaxy.event` (the event grid, node id `event:<id>`), `Encounter.strength` / `danger`, `Travel.phase` 'interdicted' | 'event' and `Travel.held`.
 * v36 (stage 1 of the living world): `Combat.pilot` (the helm's piloting skill, for evade odds).
 * v37 (stage 2, persistent population): `galaxy.fleets` are persistent roster fleets (`home` port, `legs`, `synced`, ship `name` / `size`; `ttl` is gone), `galaxy.ports` (replacement queues of ports that lost ships),
 * `Encounter.name`, `EventGrid.fled`. Fleets are created when their chunk is generated and live until destroyed.
 * v38 (stage 3, NPC economy): `galaxy.markets` (port stock that differs from its baseline), `Fleet.cargo` / `Fleet.pick`, `Trader.port` / `Trader.base`
 * (a live station that is a port's market).
 * v39 (node population): `NodeState.populated` (the node's structures were made real; its archive owns them).
 * v40 (stage 4, off-screen life): `galaxy.news` / `galaxy.nextNews` (the bounded news log), `NodeState.wrecks` (ships destroyed in NPC fights, waiting to be found as wrecks).
 * v41: `Combat.cruisePilot` / `Combat.cruiseEvasion` (evade odds outside combat).
 * v42: base logistics and the living world in one save.
 * v43 (story events in transit): no `galaxy.pendingDraw`, no `story.periodicSec` / `nextPeriodic`, `Travel.phase` 'story' and `Travel.held` 'hopEnd'.
 * v44: `Combat.ftlOrder` (the standing `ftl.charge` order and its queued jump).
 * v45: construction hauling carries several item types per trip (bigger carry capacity, chained haul jobs).
 * v46: `powerPriority` rename, Refine/Craft work categories split.
 * v47: art/2x and dual art sets on top of v46: cargo containers are 2x4 and 3x6 (the art's sizes; were 2x3 and 3x5), new def ids, footprints and stock capacity; shipgen frames repacked; mining pod geometry.
 * v48 (danger layers): `GalaxyState.heat` (notoriety, last hunt per faction), `Fleet.hunt` / `standDown`, `Ship.killedBy` / `tallied`.
 * v49 (station jobs): `GalaxyState.jobs`, `jobLog`, `nextJob`.
 * v50 (goal chain): `StoryState.goals` (act, goals done, skipped, home cluster), `stat.*` story flags.
 * v51 (crew for hire): `GalaxyState.recruitLog`, `ForHireC` on station crew who can be hired, `Deal.crew` (a hiring run fetches them by
 *     shuttle).
 * v52 (fuel economy): `GalaxyState.distress` (a pending call for a tug), `item.fuel` in the market goods.
 * v53 (playtest fixes): optional `Module.wrecked` (set at 0 hp, cleared past half hp; a patched wreck is not announced twice).
 * v54 (blueprints): `StoryState.blueprints` (the bought module blueprints), Mk II / III core module defs, research stations.
 * v55 (shield tiers): `module.shieldGenSmall` removed (now `module.shieldGen`, 2x2); Mk II is 2x3, Mk III 3x3.
 * v56 (research): `ResearchC` (a ship's research queue), the `research` work category, the science skill and role.scientist.
 * v57 (tile aim): optional `Target.tile` (a blind aim at one tile of the target ship, on `CombatC.target` and `WeaponC.target`).
 * v58 (per-faction standing): reputation keys `meridian`, `helix`, `vantor` replace the shared `corp`; optional `Trader.owner` and `Ship.gen.owner` (the galaxy faction a trader or fleet ship belongs to).
 * v59 (shipyard): `yard` (hull-expansion orders), `YardCrewC` (the yard shuttle's crew), `Job.yard`, a ship's rectangle that grows with its hull.
 * v60: `HullPlanC` (a ship's planned outer hull), `Job.yardOnly`, `YardOrder.gaps` / `sealed` / `ejected`; the yard sells outer-profile hull tiles.
 * v62: the yard and per-faction standing together (the shipyard branch numbered v58 to v61 before standing took v58; this is the merged line).
 * v63 (pirate factions): new galaxy factions (`raiders`, `cartel`, `zealots`, `mercenaries`) with their own reputation keys, `Contact.hired`, `CoreRaiderC` / `CoreRaidC`, boarder flags `prefer` / `coreRaid`.
 * v64 (black markets): optional `Trader.services` / `Trader.fence`, `NodeState.truce` / `scanned`, `Encounter.scan`, `Ship.banned`, `ForHire.shady` (and `SkillXpC` on shady crew), contraband items (`item.stolen_goods`, `item.looted_goods`, `item.disruptor`, the zealot machine goods).
 * v65 (jobs by station): `GalaxyState.claims` (finished bounties and surveys waiting for hand-in), survey jobs (`StationJob.kind` 'survey', `station`, `feature`), `Deal.handover` (the station shuttle collecting a delivery crate).
 * v66 (combat heat): `Combat.heat` (heat meter, vent, lockout, overcharges), `WeaponDef.heat`, `ModuleDef.radiator`.
 * v67: `Combat.heat.auto` removed (the player's heat is never automatic).
 * v68 (bed owners, merged after combat heat): `BedOwnerC` (the bed a crew member owns and sleeps in).
 * v69 (trade): optional `Deal.getValue` (each get line's agreed share of the escrow, for settling a part-delivered run).
 * v70 (weapon modes, merged after trade): `Weapon.mode` (auto or hold; ammo weapons start on hold), `Weapon.restore` and `Weapon.once`.
 * v71 (boarding, merged after weapon modes): `RecallC` (a player boarding party's recall, on the shuttle), the 'sabotage' job kind and
 *   `SabotageOrderC` (a boarder's sabotage order, kept while a fight pauses it).
 * v72 (crew traits): `TraitsC` and `RolledSkillsC` (a starting crew member's traits and rolled skills), optional `Mood.idle`,
 *   `quiet` and `inside` (trait mood memory).
 * v73 (work xp): `SkillXpC` is on the new curve (level n costs 100 x n^2 xp), so old xp reads as fewer levels; no migration.
 * v74 (crew AI Phase 2): `sector.sched`, and the sector grid's thin-air `watch` count (the job scheduler's pass gate).
 * v75 (salvage items): `item.scrap` is gone; saved stock may hold the new scrap types (hull, tech, energy, weapons, comfort) and cloth; no migration.
 * v76 (salvage orders): `SalvageOrderC` on a derelict, `Job.scrap` (a salvage job's scrap type), and `ModuleDef.scrap`; a stripped wreck leaves the world.
 * v77 (salvage progress): `SalvageOrder.total`.
 * v78 (scrapper 4x2): saved grids hold the old 2x1 scrapper footprint.
 * v79 (salvage teams): `SalvageTripC` (a salvage shift, on its shuttle, with its cargo run), `SalvageCrewC` (its crew), `SalvageOrder.teamAt`,
 *   blocks `noShuttle` / `noCrew`, `VehicleDest.hover.box`.
 * v80 (air stores, #286 slice 0): `Airlock.air`, `Vehicle.air`, `EvaFloat.mode` `'refill'`, job kind `refill`; the airStores system.
 * v81 (crew AI Phase 3): the `eat` and `bedClaim` stores are gone: a meal is the eat task's blackboard and a sleep's bed claim
 *   the sleep task's hold, so `Task` is the saved truth for both; `Intent` gains `latched`, `blocked` and `avoid`; `Mood.relax`.
 * v82 (air drive, #286 slice 1): `Intent.air` (the nearest-source search), the `pickup` store (`PickupC`).
 * v83 (away sites, #286 slice 2a): `AwaySiteC`, `SiteRunC`, `AwayC`; job kind `passage` with `Job.site`; the colonist policy's `return` drive
 *   (`Intent.scores` and `latched` follow the drive list).
 *   Air holds (`AirHoldsC`, the air ledger) on a site's shuttle.
 * v84 (salvage on away sites, #286 slice 3): `SalvageTripC`, `SalvageCrewC` and `SalvageOrder.teamAt` are gone; a salvage order keeps an
 *   `AwaySiteC {owner: 'salvage'}` on its wreck.
 * v85 (staging, #286 slice 3): `StagingC` (an away site's staging zone) on the site's ship; haul refs of kind `zone`; `HaulData.gathered`
 *   (a hauler collecting several stacks on one trip).
 * v86 (boarding on away sites, #287): `RecallC`, `BoardLaunchC` and `BoardHoldC` gone (a boarding is an away site); `AwaySite.fight`,
 *   `standBy`, `dock`, `invited`; `Away.recall`; a passage's `Job.holder`.
 * v87 (physical encounters, #173): `EventGrid` holds a `scene` (SceneSpec) and the observer's `watch`, its `encounter` and `fleet` are optional
 *   and `kind` may be 'scene'; `galaxy.signal`; `story.scene`; `ActiveEvent.done`; `Ship.provoked`; `galaxy.provoked`; `Sector.stations`.
 * v88 (the derelict encounter, #173): `SceneSpec.derelicts`; `SceneWatch.crew`.
 * v89 (drones, #318 slice 1): `DroneC` (on a `BodyC`); `Downed.patched`.
 * v90 (drones in space, #318 slice 2): `Drone.space`, `lift`, `cool`, states 'launch' and 'land'; `Combat.departHold`.
 * v94 (the pirate ambush, #173): `SceneShip.ambush` and `attitude`; `Trader.relation`; `Boarder.visit`; `Ship.provoked` may be 'ambush'.
 * v95 (relationships, #239): `bonds` (the opinion store, keyed by person id), `PersonC` on crew, `InteractionC` while two chat or shout, optional `Mood.grief`, `chat` and `row`.
 * v96 (the distress freighter, #173): `SceneShip` tag, damage, arrivals, prey and `aid`; `SceneTimer` world conditions; `Combat.prey`;
 *     `SceneShip.lacks`; `Combat.threat`; `WorkBlockC` (work a crew member cannot do); `ConsentC` (leave to come aboard) on host ships; away site owner 'aid'.
 * v97 (weapon upgrades, #338): `Module.upgrade`, `Module.offlineUntil` (work hold), job kind 'fit' with `Job.fit`.
 * v98 (passengers, #173 step 6): consent grants by 'passage' and `Grant.lodge` (a lodging guest: bed, meals, no jobs; crew kind 'guest').
 * v99 (the medical pod, #173 step 6): `SceneSpec.pods` (escape pods and their patients); vehicles with an escape def; lodging guests have moods.
 * v100 (carried rules, #173 step 6): `Grant.carry` (a passenger's event, origin, purse and fired rules); `ScenePod.purse`, `handed`.
 * v101 (passage, #173 step 6): `GalaxyState.posted` (passage cards); job kind 'passage' with `StationJob.crew`, `refused`.
 * v102 (asking to join, #173 step 6): `Grant.carry` mood stretch, roll and ask state (`happySince`, `rolled`, `asked`, `asking`).
 * v103 (inspections, #138): `InspectionC` on an inspection's shuttle, consent grants and away sites by 'inspect', job kind 'search' and `Job.party`,
 *     `Trader.barredUntil`.
 * v104 (patrol hails, #138 step 2): `Encounter.scan` is `{ value }` (a hail to stop), `GalaxyState.patrolStop`, `Fleet.chase`, `Inspection.patrol`.
 * v105 (food and farming, #59): `PlotC` on hydroponics beds, the `cooking` skill and `farming` work priority on crew, meal items.
 * v106 (fighting inspectors, #138 step 3): inspection phase 'fight', outcome 'fought'; `Ship.provoked` 'inspection'.
 * v107 (hydroponics art, #59): the large bed is 3x2 (was 2x3), so a saved grid's occupancy for it no longer matches.
 * v108 (vehicle assembly, #387): job kind 'assemble' for vehicles in their bay.
 * v109 (research bench art, #395): `module.research` is 3x2 (was 1x1), so a saved grid's occupancy for it no longer matches.
 * v110 (crew schedules, #412): `ScheduleC` (a crew member's own 24-hour row); the ship clock is read from `tick`.
 *   Then (no bump, #416): `Airlock.suits`, `Vehicle.suits` and `Job.airless` are gone; `deserialize` drops them (`retiredField`).
 * v111 (crew backgrounds, #415): skills 0-10 with `repair` folded into `construction`, `botany` and `industry`; `BackgroundC`,
 *     `InterestsC`, `WontDoC`, `Mood.enjoy`; player crew of kind `role.crew`; no `EmergencyArmC` / `StowOrderC`.
 * v112 (reactor fuel and batteries, #421): `Module.fuel` (reactor store) and `Module.charge` (battery bank), job kind 'refuel', ore code 4 (`ore.crystal`).
 * v113 (room quality, #441): `Mood.relaxPts` / `relaxKey` / `mealTier` / `sleepTier` / `noBreak`.
 * v114 (recovery pod, #319): `RecoveringC` (a crew member lying in a pod), activity 'recovering', the `recover` drive.
 * v115 (freight container art, #443): `module.cargo_container` is 2x3 with its access on the short front end (was 3x2), so saved containers occupy other tiles.
 *   Also v115 (prisoners, #461): `Ship.yielded`, commands 'prisoner.release' and 'ship.settle', and the rescue job's care rank (prisoners after the wounded).
 * v116 (state integrity, #160): `Deal.dock.units` (where a docked station deal's goods are: shelf, hold, floor), `HaulData.deal` and `Carrying.deal` (a haul's or load's deal and direction), `YardOrder.pending` (refund metal waiting for room), `EventGrid.helped` (a rescue the player acted on).
 * v117 (door vents, #393): tile field `vent` (VentState) and command 'door.vent'.
 * v118 (prisoner holding, #116): `StasisWheelC` on stasis wheels, `StasisC` on frozen prisoners (no Position), job kind 'stasis' with `Job.stasis`,
 *   `CartRestC` (where a carrier's hover cart is parked, `at` when parked ahead of their stop).
 * v119 (seal order, #116): `Prisoner.seal` (the player marked them for stasis; command 'prisoner.seal'): crew seal only marked prisoners.
 * v120 (wheel turns, #116): `StasisJob.turns` (Geneva steps before a stow); a stow's job work is the turn plus the load, and the wheel's
 *   slots are a ring with slot 0 at the hatch.
 * v121 (slabs by shuttle, #116): `SlabRackC` on shuttles, `Stasis.at` 'vehicle', `StasisJob.phase` 'ship' with `rack`, slab source 'rack', away site owner
 *   'stasis', and `Prisoner.from` (the galaxy faction a prisoner's release counts with).
 * v122 (prisoner deals, #116): `Deal.handover.prisoner` (a prisoner's slab sold at a station, `job` optional), `StasisJob.phase` 'unstow' with `deliver` and `lifted`.
 * v123: `Prize.hullValue` removed (no hull sale; the value only sizes the loot at capture).
 * v124 (deck finishes and markings, station-generator port): the `floor` grid field (a floor tile's finish: plain deck, heavy plate, clean tile, carpet) and the deck marking masks `markWalkway`, `markApron`, `markKeepClear`, `markHazard` (sim/marks.ts).
 * v125 (player-built windows, #516): the `window` grid field on wall tiles (sim/windows.ts), command 'job.window', and `Job.window` (a window build or deconstruct job).
 * v126 (lost cargo, #503): `Container.faction` (the generator faction whose livery a loose box wears) and `Container.seed` (the id its art was picked by), `Ship.unseen` (a seat ship drawn bare), command 'container.open'; a lost container is marked for opening by standing it on a seat ship.
 * v127 (ground turrets, #514): the `cable` grid field (a power cable laid over rock ground, sim/cable.ts).
 * v128 (prefab base tubes, #508): the `tube` grid field (a tube's floor tile, drawn as a glass tube: sim/tube.ts).
 * v129 (one deal flow, #548): a trader's deal (`Deal.courier` 'them') runs on the station's real shuttle through every phase (no shuttle is made up for it, nor for an inspection or a yard order); `TraderDef.shuttle` removed.
 * v130 (NPC fights in the player's node, #603): `Sector.engagements` (fights between NPC ships: sides, members, who the player joined) and `Sector.met` / `Sector.meetTurn` (the fleets that fought here this turn).
 * v131 (far galaxy, #604): `GalaxyState.control` (sectors whose owner differs from the generated one, and the pressure on them) and `GalaxyState.war` (faction pairs whose stance differs from the relations table).
 * v132 (crew injuries, #601): `InjuriesC` on crew (body-part injuries, crew/injuryTypes.ts), job kind 'aid' (first aid), `debug.setCrew.injuries`.
 * v133 (surgery and implants, #311): `ImplantsC` holds `{ part, item }` fitted implants (was item ids), `OperationsC` (the surgery queue), job kind 'surgery' with `Job.surgery`.
 * v134 (rogue nests, #630): `GalaxyState.nests`, `RogueNestC`, `SalvageOrder.side`, `Hacked` without `hacker` (a hacked core shuts down for good).
 */
export const SAVE_VERSION = 134;

/** The persisted shape. Content is never saved, only referenced by ID inside components. */
export interface SaveData {
  version: number;
  seed: number;
  tick: number;
  rng: number;
  world: WorldData;
  sector: Omit<Sector, 'grid'> & { grid: SectorGridData };
  /** Event system state. Optional: saves from before it existed load with a fresh one (no version bump needed). */
  story?: StoryState;
  /** Crew opinions (crew/bonds.ts). Optional: older saves of the same version start empty. */
  bonds?: BondState;
  /** Trade state. Optional like `story`: older saves load with an empty one. */
  trade?: TradeState;
  /** Shipyard orders. Optional like `trade`. */
  yard?: YardState;
  /** Starmap state, chunks as keys (see galaxy/state.ts). */
  galaxy: GalaxySave;
  pending: QueuedCommand[];
  /** Sectors the player left (see sector/archive.ts). */
  archives: SectorArchive[];
}

/** Serialize the sim to a JSON string. */
export function serialize(sim: Sim): string {
  const data: SaveData = {
    version: SAVE_VERSION,
    seed: sim.seed,
    tick: sim.tick,
    rng: sim.rng.getState(),
    world: sim.world.serialize(),
    sector: { ...sim.sector, grid: sim.sector.grid.serialize() },
    story: sim.story,
    trade: sim.trade,
    bonds: sim.bonds,
    yard: sim.yard,
    galaxy: saveGalaxy(sim.galaxy),
    pending: [...sim.commands.getPending()],
    archives: sim.archives,
  };
  return JSON.stringify(data);
}

/** Check raw save data is of SAVE_VERSION. Older and newer saves are refused: there are no migrations. */
export function migrate(raw: Record<string, unknown>): Record<string, unknown> {
  const version = raw['version'];
  if (version !== SAVE_VERSION) throw new Error(`Save version ${String(version)} is not ${SAVE_VERSION}; old saves are not migrated`);
  return raw;
}

/**
 * Fields a save of this version may still hold that the sim no longer has, dropped wherever they sit (the live world, archives, ships in
 * transit) as the JSON is read: the suit counts of airlocks and shuttles and the `airless` passage seat (#416, no suit limit).
 */
function retiredField(this: unknown, key: string, value: unknown): unknown {
  if (key !== 'suits' && key !== 'airless') return value;
  const o = this as Record<string, unknown>;
  if (key === 'suits' && (('request' in o && 'timer' in o) || 'passengers' in o)) return undefined; // an airlock, a vehicle
  if (key === 'airless' && o['kind'] === 'passage') return undefined;
  return value;
}

/** Rebuild a Sim from a JSON save. Throws on a save of another version. */
export function deserialize(json: string, content: ContentRegistry): Sim {
  const data = migrate(JSON.parse(json, retiredField) as Record<string, unknown>) as unknown as SaveData;
  const sim = new Sim(data.seed, content);
  sim.tick = data.tick;
  sim.rng.setState(data.rng);
  sim.world = World.deserialize(data.world);
  sim.sector = { ...data.sector, ...nodeSize(data.sector), grid: SectorGrid.deserialize(0, data.sector.grid) };
  sim.story = { ...newStory(data.seed), ...data.story };
  sim.trade = { ...newTrade(), ...data.trade };
  sim.yard = { ...newYard(), ...data.yard };
  sim.bonds = { ...newBonds(), ...data.bonds };
  sim.galaxy = loadGalaxy(sim, data.galaxy);
  sim.commands.setPending(data.pending);
  sim.archives = data.archives;
  restoreTasks(sim); // a save from before the crew-AI task mirror (Phase 1) has none
  return sim;
}
