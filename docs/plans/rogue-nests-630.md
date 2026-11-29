# Plan: the rogue AI scavenges wrecks into nests (#630)

Design: DESIGN.md "Robots and the rogue AI", "The rogue AI scavenges: nests" (user decisions 2026-11-27 to 2026-11-29). One PR, branch
`feat/rogue-nests-630`. Replaces #310. This plan only says how; it does not change the design.

## Today (main at e4e1b40)

- Rogue AI off (`content/galaxy.ts` `rogue.ships: []`, no `fleet`, no `traffic`), so `ports.ts` makes no `nest` ports. The only "nest" today is a
  generated derelict in rogue space spawned heavier (`populateDerelict(nest)`); its `robotSpawn` hooks (`shipgen/ruinHooks.ts`) are render dressing only.
- Battle wrecks are `NodeState.wrecks` seeds (`WreckSeed`), placed on the next drop and then owned by the archive; generated derelicts are structures.
- Salvage: `SalvageOrderC` on a wreck, `planJobs` posts scrap-marked deconstructs, `jobWork` spills `item.scrap_*` stacks where the part stood.
  A living hostile aboard blocks it (`hostile`). Crew take any job on the grid they stand on (`jobFits`).
- Generated drone ships (`faction.drones`, looked at 12 seeds at depths 1 and 5 with `npm run shipgen`): all valid, no rejects that matter. Each is
  a small core room (helm, AI core, airlock; 16 to 35 tiles) with sealed pods on struts. **No storage, no robot bay, no shuttle bay**; reactors
  sit in sealed pods (walls round the footprint, no access tile), so the refuel job can never reach them: that is #427.
- Biggest sound room of a combat wreck (ruin 0.6, 12 seeds each): navy 20 to 82 tiles, civilian 28 to 64, scrapper 34 to 91, drones 4 to 35.

## Data model

- **Coarse** (`GalaxyState.nests: Record<NestId, NestState>`, saved; only nests that differ from generated, as `control` does):
  `NestState { node, wreck: { structure: number } | { seed: WreckSeed }, stage: 'scouted' | 'stripping' | 'building' | 'nest' | 'shut',
  since, stock, need, built, scout?: Contact, live?: number }`. `NestId` = `<node>#<structure index>` for a generated derelict, `<node>#w<seed>`
  for a battle wreck, so `portNode` still works. Claiming a battle wreck moves its seed out of `NodeState.wrecks` into the record (it no longer
  ages out). `stock` and `need` are scrap units; `built` counts template modules done. A generated derelict in rogue territory is a nest at
  stage `nest` with no record (today's generated nests stay the rogue AI's starting holdings); a record appears when it changes (shut, hunted).
- **Live**: `NestC { id }` on the wreck's `ShipC` entity while the node is current. The grid is the truth there: stock = the scrap stacks on the
  wreck (`nestStock`), built = template modules standing at full hp (`nestBuilt`), the party = robots `CoreLinkC`-linked to the scout ship.
  One owner per question in `sim/nests/` (`nestStage`, `nestStock`, `nestPortOf`), read by systems, starmap and UI.
- **Handover**, like markets (`bindMarkets` / `unbindMarkets`): `bindNests` on drop, after `populateNode` and `placeWrecks`: tags the wreck,
  materialises the scout beside it, spawns the party or garrison at the `robotSpawn` hooks, and **catches up** what the coarse tier did while the
  player was away (strip k modules into scrap stacks, stand j template modules built), from the record's numbers against the grid's.
  `unbindNests` at the three `unbindMarkets` call sites writes stage, stock, built and whether the scout lives back. The coarse tick skips the
  live node's nests. Save: `SAVE_VERSION` 133 to 134 (`galaxy.nests`, `NestC`, `HackedC` loses `hacker`).

## The coarse tick (`galaxy/nests.ts`, `tuningNests.ts`, from `onTurn` after `stepCoarse`)

On each coarse tick over the simulated area, hashed on (seed, nest id, tick), no Rng:
1. **Scout**: each live nest (and each rogue-held sector's generated nest) may claim one wreck within `NEST_REACH` lanes: wrecks in
   rogue sectors, sectors bordering them (`sectorNeighbours`), or within reach of a nest. Skipped: the player's node, a sector at `NEST_CAP`,
   a wreck already claimed, a wreck whose biggest sound room cannot take the template (answered by `nestFits`, memoised per generator key).
2. **Advance**: `stripping` adds `STRIP_PER_TICK` to stock until `need` (the template's scrap cost), `building` adds modules per tick, then `nest`.
3. **Hunt**: a nest or party in a sector where navy or Helix strength (coarse.ts `strength`) is enough rolls to be cleared (record `shut`,
   the wreck is a plain wreck again; the port goes). Inside the fleet area hunting is real: `agenda.ts` `hunt` also targets nodes with a nest of
   a faction at war, and a meeting there is settled by `clash` against the nest's power (template plus garrison).
News items: `nestClaimed`, `nestBuilt`, `nestCleared`.

## Who carries each step live

- **Drop**: the scout (one rogue ship, its own `Contact`) sits beside the wreck; the party (one or two workers, maybe a security bot) is placed
  on the wreck at its `robotSpawn` hooks, linked to the scout's core. Drone ships have no shuttle bay, so the drop is a placement with an event,
  not an away site (risk 1). Kill the scout or take its core and the party goes inert: the existing core rule.
- **Strip**: a `SalvageOrderC` with a side (`order.side = 'rogue'`, default the player) and types tech, energy, weapons, comfort (never hull:
  the nest needs it). `planJobs` posts the ordinary jobs; `Job.side` keeps a side's jobs its own (`jobFits`, the one answer, extended); the
  scrap stays aboard as stacks. The player's order on the same wreck is blocked `hostile` by the existing check while the party lives.
- **Build**: `nestSystem` (once a second; its own system in `pipeline.ts`) posts `buildModule` blueprints for the template once stock reaches
  `need`, with `needs` in scrap (the assemble job's precedent), hauled from the floor stacks. The `wreck` guard on build jobs stays for commands.
- **Nest**: when the template stands, the wreck becomes a rogue ship (faction `rogue`, `state: 'active'`, `immobile`, the outposts'
  precedent), the party relinks to its core, the fabricator makes the garrison (existing `fabricatorSystem`, cap 4) and the scout leaves.
- **Port**: `portsAt` adds nest records at stage `nest` (kind `nest`, owner `rogue`), so `roster`, `rebuild` and fleets work unchanged.

## The template and its placement

Content `content/nests.ts` (`satisfies NestDef`): AI core 2x2, reactor 2x2, robot fabricator 2x1, one or two robot bays 1x2, each with a scrap
cost. Placement is pure, from `planDerelict`'s template and ruin meta: the biggest sound room, modules placed with `shipgen/fit.ts`
`placeOne` on a `Layout` rebuilt from the template rows (wall hugging, door approach kept), in template order. The same plan serves the coarse
`nestFits`, the live blueprints and the catch-up, so the three agree. Rooms under `NEST_MIN_ROOM` (about 24 tiles) are skipped: most drone
wrecks, few others.

## Fuel

Coarse fleets carry no fuel; the tether is the rule instead: a rogue fleet always ends an outing at a nest, and one whose nest is gone rehomes
to another within reach or is disbanded (the flip path). Live: a rogue ship materialises with full reactor stores (it last refuelled at its
nest), and `nestRefuel` (one owner, from `nestSystem`) tops up the internal store of the nest's own reactor and of every rogue ship in the node,
paid from the nest's energy scrap (`CRYSTALS_PER_SCRAP`); no crew walk, so the sealed pods stay sealed. A rogue ship far from any nest still
runs dry, which is the design's leash.

## Hacking

`HackedC` becomes `{ by, tick }`; a hacked core is shut down for good. `robotsSystem`: a core-linked robot acts while its home has a live core
of its faction, else it is inert (no lending, no `robot.flipped`, `HACK_HOLD_RADIUS` and `holding` go). The hack job lasts while its hacker
holds it and the core is not hacked. A hacked nest core sets the record `shut` on unbind (the port goes, its fleets rehome or disband).

## Tests

Fast, near the moment: `nests.test.ts` (stage tick on a hand-made `GalaxyState`; cap; reach; claim moves the seed), `nestPlan.test.ts`
(template fits on two wreck seeds, refuses a small room), `nestLive.test.ts` from the scenario preset at each stage (party strips into stock;
full stock posts blueprints; last module flips the wreck to a rogue port; scout destroyed makes the party inert; player salvage blocked while the
party lives), `nestBind.test.ts` (leave and return round trip, catch-up applies coarse progress; `expectReplayable`), `robots` hack tests
rewritten (inert for good, nothing flips), `nestRefuel` test, ports and hunting tests. Slow: template fit over 40 seeds per faction;
200 coarse ticks on one seed: nests appear, never over the cap, only in or next to rogue space plus reach, and some get hunted. Soak: the
same over 8 seeds and 600 ticks, rogue nest count stays in a band (neither extinct nor everywhere).
Scenario preset `?scenario=nest` (`content/scenario/`): the player beside a navy wreck at stage `stripping` with its scout and party.

## Risks

1. **No ferry.** Drone ships have no shuttle bay, so the party is placed, not flown. An away site (owner `nest`, the yard precedent) would
   need a rogue shuttle and bay in the drone generator; out of scope unless the user wants it.
2. **Batteries.** No bay on the wreck until the template stands: a party robot with no reachable bay carries on (`chargeTurn` returns false), so it
   works flat. Acceptable, but it reads oddly.
3. **Restoring rogue fleets** changes population and traffic everywhere in rogue space: pinned counts and hashes in galaxy tests will move.
4. **Catch-up on an archived grid** (stripping and building applied to a node left long ago) is the trickiest code; kept to whole modules.
5. **Cost**: `nestFits` generates and ruins a hull; memoised per generator key and capped per tick, else the coarse tick slows.
6. **A wreck that becomes an active ship**: systems that special-case `state: 'wreck'` or mobile ships may misbehave; outposts are the model.
Nothing found forces a redesign.

## Open questions

- Is energy scrap into crystals at the nest acceptable as the fuel answer, or should a nest need a refinery?
- Party by placement (no shuttle) acceptable for this PR?
- Scout as part of the nest record (a `Contact`), not a galaxy `Fleet`: fine? It keeps the coarse tier cheap outside the fleet area.
