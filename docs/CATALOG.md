# Game catalog: what exists and how far it is wired

This catalog lists everything in the game and says, for each thing, how far it actually goes: a content def, the system that uses it, whether it can appear or be built in play,
and whether it has art or UI. It exists because people and agents kept mistaking a sprite or a design note for a feature (cryo pods are the standing example: the sprite exists,
`DESIGN.md` says "already in the game", and there is no module def or system). When in doubt, trust this catalog over `DESIGN.md`, and trust the code over both.
It was built on 2026-11-11 from the code at `main` (a read-only survey with ripgrep and a registry dump), not from the docs; statuses were spot-checked against the code, and audited again on 2026-11-21.
Entries cite `file:line` of the def plus the system or render file that uses it; line numbers drift, ids do not.

## Status legend

Every entry has exactly one status.

- **In game:** a content def exists, the sim uses it, it can actually appear or be built in play, and it has art or UI where that applies.
- **Partial:** some of that holds; the status text says what is missing (for example "buildable only", "tag only", "never spawned").
- **Art only:** a sprite or manifest entry with no def and no system.
- **Defined, unused:** a def or component that nothing references.
- **Debug only:** reachable only through debug commands, scenarios or dev tools.
- **Planned:** only in docs or open issues. Listed briefly at the end of an area, with the issue number.

## Areas

Counts are table rows per status (each row is one entry, so a row that groups several things counts once).

| Area | Covers | In game | Partial | Art only | Defined, unused | Debug only | Planned |
|---|---|---|---|---|---|---|---|
| [modules](catalog/modules.md) | Modules, furniture, containers, tiers; module art with no def | 49 | 21 | 5 | 2 | 0 | 0 |
| [items](catalog/items.md) | Items, recipes, ship weapons, hand weapons, crops, ores; item sprites with no def | 75 | 20 | 31 | 0 | 0 | 0 |
| [crew](catalog/crew.md) | Species, roles, skills, backgrounds, traits, needs, mood, breaks, bonds, schedules, injuries, surgery, implants | 100 | 8 | 0 | 0 | 0 | 3 |
| [ships-factions](catalog/ships-factions.md) | Ship templates, generator styles, galaxy factions, hull families, derelicts | 36 | 5 | 0 | 0 | 5 | 2 |
| [stations](catalog/stations.md) | Station kinds, services, shipyard, black markets | 17 | 5 | 0 | 0 | 0 | 1 |
| [combat](catalog/combat.md) | Ship combat, boarding, capture, hand weapons, cover | 30 | 12 | 1 | 0 | 0 | 0 |
| [drones-vehicles-robots](catalog/drones-vehicles-robots.md) | Drones, shuttles, pods, robots | 14 | 1 | 0 | 0 | 0 | 4 |
| [research-upgrades](catalog/research-upgrades.md) | Research, blueprints, weapon upgrades | 31 | 2 | 0 | 0 | 0 | 1 |
| [economy](catalog/economy.md) | Trade, traders, jobs, contraband, hauling, production | 38 | 0 | 0 | 1 | 0 | 2 |
| [events-story](catalog/events-story.md) | Events, scenes, goals, lessons, story engine | 27 | 0 | 0 | 0 | 0 | 5 |
| [galaxy-starmap](catalog/galaxy-starmap.md) | Map generator, structures, jumps, fleets, wars, heat, starmap UI | 25 | 2 | 0 | 0 | 0 | 2 |
| [environment](catalog/environment.md) | Air, power, fire, heat, light, rooms, hull, roof | 26 | 4 | 0 | 0 | 0 | 1 |
| [ui](catalog/ui.md) | Windows, panels, menus, kit | 29 | 4 | 0 | 1 | 1 | 1 |
| [dev-tools](catalog/dev-tools.md) | Scenarios, debug commands, labs, profilers, test tools | 0 | 0 | 0 | 0 | 44 | 0 |
| [art](catalog/art.md) | Manifest families, art-only sprites, render systems | 16 | 2 | 11 | 0 | 0 | 3 |
| **Total** | | 508 | 65 | 58 | 4 | 50 | 25 |

## Commonly confused

Things people believe exist and do not (or only partly), and the reverse.

- **Stasis slab face (UV pass)** (`<family>.uv.png` sheets of `stasis` and `stasisload`, `render/slabPress.ts` `pressSlabUv`, `slabFace.ts`, lab panel `slabuv`, #481): the prisoner is pressed into the slab's face by its Blender UV pass on the cart (all headings), the wheel's slot layers, floor slabs and the loading patches; a sprite with no UV entry falls back to the colour key.
- **Cryo pods** (`module.cryo_pod`): sprite only. No def, no system, and not the prisoner holding: prisoners go in stasis slabs and the stasis wheel (#116).
- **Stasis loading animation** (`stasisload` sprite family, `render/stasisLoad.ts`, lab panel `stasisload`): a stow into slot 0 plays 63 patch frames over the wheel (cradle, cart, slab run-in, star step); the slab in the patches carries the prisoner being stowed (pressed through the UV pass, like the slot layers).
- **Prisoners:** captured crew get a `PrisonerC` (`sim/capture/prize.ts`); downed ones are rescued after our own crew (`sim/crew/care.ts`). A fully subdued ship waits for "take prisoners / let them go" (`ship.settle`, `sim/capture/settle.ts`); a prisoner can be released for a little standing (`prisoner.release`). The player marks a prisoner for sealing (`prisoner.seal`, `sim/stasis/order.ts`; "Seal in stasis" on the crew inspector, "Seal" and "Seal all" on the prize panel); crew seal only marked prisoners into stasis slabs and hold them in a stasis wheel (`sim/stasis/`, #116). On a prize with no wheel a shuttle run fetches them (`sim/stasis/shuttle.ts`, away site owner 'stasis'): empty slabs out in its rack, sealed on the prize, full slabs home to the wheel (`?scenario=prisoners&taken&seal`). A frozen prisoner can be released too (the slab is opened). Stations buy sealed prisoners (ransom, bounty, black market: `sim/capture/offers.ts`, the station's Prisoners service, `ui/PrisonerDeals.svelte`, `?scenario=stasis&deals`); the slab goes by shuttle and is paid on arrival (`sim/capture/delivery.ts`). There is no recruiting.
- **Workbench, comms console, medical console, sensor console:** sprites only (workbench is issue #320; `workbench` in code is a work-priority label). The armory locker, cold store and storage tank have defs (buildable; cold stores are also placed on stations).
- **Rogue AI faction:** the faction, its ship generator (`faction.drones`), a shipyard template and a terminal event exist, but the galaxy fields no rogue ships (`ships: []`, issue #427). You do not meet machine fleets in a normal game.
- **Black markets:** only `bm.lesser` is ever attached to a station. The cartel market, machine bazaar and hiring hall are defined and tested but never spawned. `item.ai_core`, `item.robot_parts`, `item.drone_tech` are sold there and consumed by nothing.
- **Station fuel and repair services:** listed as tags on trade and military stations; no code implements a repair service, and fuel is simply bought as an item.
- **Agri station:** greenhouses with hydroponics beds; an asteroid outpost's beds are set to a crop and its crew farm them (detached greenhouses by EVA); on a space station the beds start unset.
- **Ten hand weapons** (laser pistol, shotgun, SMG, plasma cutter...) now have defs (issue #49): stocked, built and carried by NPC crews from danger 3, but no loot or icon of their own yet. Likewise about 32 goods with item sprites (copper, nanites, stim, torpedo, artifact...). Research costs use `item.parts` and `item.rare_ore` as stand-ins for data cores and artifacts.
- **Cover in combat:** targets do get cover from solid modules, but crew never seek it (issue #50).
- **Lessons:** the engine is general, but only two lessons exist (combat, hail).
- **Research module:** no ship template or ship generator places one, so research on a ship needs the player to build one first (research stations and breaker shops on stations do carry the research module and scrapper). Same for the radiator, large hydroponics bed, bunk, scrap bin and armory/tank storage ("buildable only").
- **Zealot "augmented" crews:** a stand-in body; implants exist now (#311 slice 2a), zealots spawning with them is slice 2b.
- **Recovery pod:** built as a first pass (#319): buildable, heals HP to full and speeds the healing of treated injuries (#601), but does not treat them; no ship starts with one; surgery is at a medical bed, safer with a surgical rig.
- **Water purifier:** in game (`module.waterPurifier`, #321): buildable, `recipe.purify_ice` turns ice into water; art from `purifier_g1` (family `purifier_module`, four rotations).
- **Construction pods and drones, logistics robot:** planned only, even though `module.pod_bay` text mentions construction pods.
- **Leisure furniture** (art in `tools/blender/sprites/leisure.py`, four rotations each; #441). Buildable from the Life tab, in game:
  `module.bench` 2x1 (three seat positions in its def, `sim/modules/seats.ts`, and the `sit_bench` crew clip
  and front overlays are ready; nothing sends crew to sit yet; front tiles kept clear), `module.bunk` 1x2 (a bed like `module.bed` with `berths: 2`: two crew sleep in it, lower deck and upper deck; `crew/berths.ts` owns who holds which berth,
  bed ownership is per berth, the upper sleeper is drawn a deck higher), `module.bar_counter` 3x1, `module.bar_counter_short` 2x1, `module.bar_corner` 1x1 (solid, art `bar_module`: the 1x2 arm is the 2x1 turned) and `module.bar_stool` (walkable seat; furniture only, no drinking or sitting yet; no damaged art, like the mess table), `module.exercise` sparring droid, `module.planter`, `module.vending` and `module.vending_red` (decor only,
  no effect; the vending machines draw 1 power). Comfort values on modules and decor are the next step of #441. The single bed
  (`module.bed`) uses the same family's matching art (four rotations, damaged and destroyed per rotation).
- **Trader profile `trader.corp`:** matches `faction.corp`, which nothing uses. The corporations trade through navy and civilian profiles.
- **Starter ships:** the picker offers Wayfarer, Prospector and Lancer. `ship.starter`, `ship.debug` (a roomy hull; `?scenario=stasis` and `?starter=debug` start on it), `ship.raider` and `ship.rogueShipyard` are test or debug hulls; real enemies are generated.
- **Hyperlane gates, mining/farming/pirate "structures":** the map has gateway nodes and port kinds, not separate gate or structure objects for these.
- **Engine Mk II and III:** work in play but use a tinted outline as placeholder art (issue #105). Reactor and shield Mk II/III have real art.
- **Habit traits** (drinker, stim-hooked) and the three phobias (fire, dark, spacewalk): defined but not rollable; only the phobias have effect code.

## Keeping it current

A PR that adds, removes or changes the wiring of content (a module, item, weapon, species, trait, faction, station kind, event, UI window, scenario, or the art that backs one)
updates its line in the matching `docs/catalog/<area>.md` in the same PR, including the status when it changes (a sprite getting a def moves it from "Art only" to "Partial" or "In game").
New areas get a file here and a row in the table above. Counts in the table above are row counts; recount when rows change. Docs-only fixes to this catalog go straight to `main`.
If a statement here disagrees with the code, the code wins: fix the catalog.
