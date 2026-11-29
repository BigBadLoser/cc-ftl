import { factionsHostile, holderOf, homeShip, isOnOurSide, isPlayers, PLAYER } from '../sim/index';
import { shipIdOf } from '../sim/regions';
import { CrewC, ModuleC, PositionC, ShipC, TraderC, nodeOf, type Sim, type SimEvent } from '../sim';
import { moduleNameOf } from '../sim/upgrades/stats';
import { StasisC } from '../sim/stasis/components';
import type { UiLogEntry, UiSubject } from '../ui/api';
import { breakWhat } from './breakText';
import { describeBoarding } from './boardingText';
import { crewSubject, crewTile, enemyShip, roomOf, shipSubject, tileAt } from './subjects';

export type LogEntry = Pick<UiLogEntry, 'kind' | 'tone' | 'text' | 'fold'> & { subject?: UiSubject };

/** Why a prisoner's handover run was called off (galaxy/handover.ts reasons), as the log line says it. */
const SLAB_WHY: Record<string, string> = {
  combat: 'a fight broke out', cancelled: 'you called it off', prisonerGone: 'the prisoner is out of the slab', stationGone: 'the station is gone', lost: 'the shuttle was lost',
  noDock: 'the shuttle could not dock', loadTimeout: 'the crew did not load the slab in time', flightTimeout: 'the shuttle could not reach the station', noCourier: 'no shuttle came',
};
const BLOCKED = { noShuttle: 'no free shuttle', noPilot: 'no free pilot', noAirlock: 'no working airlock', noStock: 'nothing left to take', failed: 'trips keep failing' } as const;

/** The ship's log wording for sim events: every notable event, with the subject a click jumps to. Read-only. */
export function createDescriber(sim: Sim) {
  const home = () => homeShip(sim);
  const crewName = (id: number) => sim.world.get(id, CrewC)?.name ?? 'Crew';
  const ours = (crew: number) => isPlayers(sim, crew) || shipIdOf(sim, sim.world.get(crew, PositionC)) === home();
  // The prisoner lines are the player's own business: a prisoner an NPC captor holds (#615) posts nothing (`holderOf`).
  const mine = (crew: number): boolean => holderOf(sim, crew) === PLAYER;
  const side = (crew: number): 'good' | 'bad' => (isOnOurSide(sim, crew) ? 'bad' : 'good'); // a loss on our side, a win on theirs
  const ship = (id: number) => sim.world.get(id, ShipC);
  const shipName = (id: number) => ship(id)?.name ?? 'Ship';
  const hireOf = (deal: number) => sim.trade.deals.find((d) => d.id === deal)?.crew?.[0];
  const trader = (id: number) => sim.world.get(id, TraderC)?.name ?? 'trader';
  const handoverOf = (deal: number) => sim.trade.deals.find((d) => d.id === deal)?.handover;
  const factionName = (id: string) => sim.content.galaxy?.factions[id]?.name ?? id;
  const item = (id: string) => sim.content.items[id]?.name ?? id;
  const partName = (id: string) => (sim.content.injuries?.parts[id]?.name ?? id).toLowerCase();
  const kindName = (id: string) => sim.content.injuries?.kinds[id]?.name ?? id;
  const injuryLine = (e: Extract<SimEvent, { type: 'crew.injured' }>) => e.severity === 'destroyed'
    ? sim.content.injuries?.parts[e.part]?.vital ? `${crewName(e.crew)}: the ${partName(e.part)} gave out` : `${crewName(e.crew)} lost the ${partName(e.part)}`
    : `${crewName(e.crew)}: ${kindName(e.kind).toLowerCase()} on the ${partName(e.part)}, needs a medic`;
  const sub = (s: UiSubject | null): { subject?: UiSubject } => (s ? { subject: s } : {});
  const onShip = (id: number) => sub(shipSubject(sim, id));
  const node = (id: string) => sub({ kind: 'node', id });
  const here = () => node(sim.galaxy.current);
  const who = (faction: string, role: string) => `${sim.content.galaxy?.factions[faction]?.name ?? faction} ${role}`;

  return function describe(e: SimEvent): LogEntry | null {
    switch (e.type) {
      case 'fire.started': return e.ship === home() ? { kind: 'fire', tone: 'bad', text: 'Fire broke out', subject: tileAt(e.x, e.y) } : null;
      case 'hull.breach': return e.ship === home() ? { kind: 'breach', tone: 'bad', text: 'Hull breached', ...sub(roomOf(sim, e.ship, e.room)) } : null;
      case 'power.shortage': return e.ship === home() ? { kind: 'warning', tone: 'warn', text: `Power shortage (${Math.round(e.supply)}/${Math.round(e.demand)})` } : null;
      case 'o2.low': return e.ship === home() ? { kind: 'warning', tone: 'warn', text: 'Low oxygen', ...sub(roomOf(sim, e.ship, e.room)) } : null;
      case 'crew.downed': return isOnOurSide(sim, e.crew) ? { kind: e.type, tone: 'bad', text: `${crewName(e.crew)} went down`, ...sub(crewSubject(sim, e.crew)) } : null;
      case 'crew.died':
        // A death is a loss on our side and a kill on theirs.
        return ours(e.crew)
          ? { kind: e.type, tone: 'bad', text: `${crewName(e.crew)} died`, ...sub(crewTile(sim, e.crew)) }
          : { kind: 'kill', tone: 'good', text: `${crewName(e.crew)} killed`, ...sub(crewTile(sim, e.crew)) };
      case 'crew.rescued': return ours(e.crew) ? { kind: e.type, tone: 'good', text: `${crewName(e.crew)} was rescued`, ...sub(crewSubject(sim, e.crew)) } : null;
      case 'crew.starving': return isPlayers(sim, e.crew) ? { kind: 'warning', tone: 'warn', text: `${crewName(e.crew)} is starving`, ...sub(crewSubject(sim, e.crew)) } : null;
      case 'crew.break': return isPlayers(sim, e.crew) ? { kind: 'warning', tone: e.tier === 'severe' ? 'bad' : 'warn', text: `${crewName(e.crew)} ${breakWhat(e.kind, e.context)}`, ...sub(crewSubject(sim, e.crew)) } : null;
      case 'crew.befriended': return isPlayers(sim, e.crew) ? { kind: 'crew', tone: 'good', text: `${crewName(e.crew)} and ${crewName(e.other)} have become friends`, ...sub(crewSubject(sim, e.crew)) } : null;
      case 'crew.rivalry': return isPlayers(sim, e.crew) ? { kind: 'crew', tone: 'warn', text: `${crewName(e.crew)} and ${crewName(e.other)} are now rivals`, ...sub(crewSubject(sim, e.crew)) } : null;
      case 'crew.grieving': return isPlayers(sim, e.crew) ? { kind: 'crew', tone: 'warn', text: `${crewName(e.crew)} is grieving for ${crewName(e.lost)}`, ...sub(crewSubject(sim, e.crew)) } : null;
      case 'crew.interaction': return isPlayers(sim, e.crew) ? { kind: 'crew', tone: 'warn', text: `${crewName(e.crew)} and ${crewName(e.other)} had a shouting match`, ...sub(crewSubject(sim, e.crew)) } : null;
      case 'crew.moodLow': return isPlayers(sim, e.crew) ? { kind: 'warning', tone: 'warn', text: `${crewName(e.crew)} is very unhappy`, ...sub(crewSubject(sim, e.crew)) } : null;
      case 'suit.airLow': return isPlayers(sim, e.crew) ? { kind: 'warning', tone: 'warn', text: `${crewName(e.crew)}: suit air low`, ...sub(crewSubject(sim, e.crew)) } : null;
      case 'crew.airUnreachable': return isPlayers(sim, e.crew) ? { kind: 'warning', tone: 'bad', text: `${crewName(e.crew)}: no air source in reach`, ...sub(crewSubject(sim, e.crew)) } : null;
      case 'away.homeEmpty': return { kind: 'warning', tone: 'warn', text: `Nobody able is left aboard ${sim.world.get(e.ship, ShipC)?.name ?? 'the ship'}: all hands are away` };
      case 'away.stranded': return { kind: 'warning', tone: 'bad', text: e.noHome ? `The shuttle from ${sim.world.get(e.ship, ShipC)?.name ?? 'an away site'} cannot get home: the bay is down and no airlock is free` : `Crew stranded on ${sim.world.get(e.ship, ShipC)?.name ?? 'an away site'}: no shuttle can come`, ...sub(e.crew[0] ? crewSubject(sim, e.crew[0]) : null) };
      case 'suit.airOut': return isPlayers(sim, e.crew) ? { kind: 'warning', tone: 'bad', text: `${crewName(e.crew)}: suit out of air`, ...sub(crewSubject(sim, e.crew)) } : null;
      case 'module.destroyed': {
        const name = sim.world.has(e.moduleId, ModuleC) ? moduleNameOf(sim, e.moduleId) : (sim.content.modules[e.def]?.name ?? 'Module');
        const m = sim.world.get(e.moduleId, ModuleC);
        const at = m ? sub(tileAt(m.x, m.y)) : onShip(e.ship); // an own module jumps to its tile; folded lines keep the first one
        return isPlayers(sim, e.ship)
          ? { kind: e.type, tone: 'bad', text: `${name} destroyed`, ...at, fold: { ship: e.ship, enemy: false, names: [name] } }
          : { kind: e.type, tone: 'good', text: `Enemy ${name} destroyed`, ...onShip(e.ship), fold: { ship: e.ship, enemy: true, names: [name] } };
      }
      case 'drone.recall': return isPlayers(sim, e.ship) ? { kind: 'warning', tone: 'info', text: `Waiting for ${e.drones === 1 ? 'a drone' : `${e.drones} drones`} to dock before leaving` } : null;
      case 'drone.lost': return isPlayers(sim, e.ship) ? { kind: 'warning', tone: 'bad', text: `${sim.content.drones?.[e.def]?.name ?? 'Drone'} left behind and lost` } : null;
      case 'drone.wrecked': {
        const name = sim.content.drones?.[e.def]?.name ?? 'Drone';
        return isPlayers(sim, e.ship) ? { kind: 'warning', tone: 'bad', text: `${name} destroyed`, ...(e.space ? {} : sub(tileAt(e.x, e.y))) } : { kind: 'kill', tone: 'good', text: `Enemy ${name.toLowerCase()} destroyed` };
      }
      case 'combat.started': return { kind: 'combat', tone: 'warn', text: 'Combat started', ...sub(enemyShip(sim, home())) };
      case 'combat.ended': return { kind: 'combat', tone: 'info', text: 'Combat over' };
      case 'ship.surrendered': return { kind: 'ship.disabled', tone: 'good', text: `${shipName(e.ship)} surrenders`, ...onShip(e.ship) };
      case 'ship.disabled': return { kind: e.type, tone: isPlayers(sim, e.ship) ? 'bad' : 'good', text: `${shipName(e.ship)} disabled`, ...onShip(e.ship) };
      case 'vehicle.destroyed': {
        const lost = e.aboard.length + e.away.length;
        return e.faction === PLAYER
          ? { kind: 'warning', tone: 'bad', text: `Shuttle destroyed${lost ? `: ${lost} crew aboard or away` : ''}`, subject: tileAt(e.x, e.y) }
          : { kind: 'kill', tone: 'good', text: 'Enemy shuttle destroyed' };
      }
      case 'core.torn': return { kind: 'warning', tone: isPlayers(sim, e.ship) ? 'bad' : 'good', text: isPlayers(sim, e.ship) ? 'Your AI core was torn out: robots shut down' : `${shipName(e.ship)} lost its AI core`, ...onShip(e.ship) };
      case 'core.hacked': return { kind: 'warning', tone: isPlayers(sim, e.ship) ? (e.by === PLAYER ? 'good' : 'bad') : 'good', text: isPlayers(sim, e.ship) ? (e.by === PLAYER ? 'AI core hacked' : 'Your AI core was hacked: robots shut down') : `${shipName(e.ship)}'s AI core hacked`, ...onShip(e.ship) };
      case 'research.done': return { kind: 'production', tone: 'good', text: `Research finished: ${sim.content.research?.[e.project]?.name ?? 'a project'}` };
      case 'research.found': return { kind: 'production', tone: 'good', text: `New research: ${sim.content.research?.[e.project]?.name ?? 'a project'}` };
      case 'research.revealed': return { kind: 'production', tone: 'good', text: `Research revealed: ${e.projects.map((p) => sim.content.research?.[p]?.name ?? 'a project').join(', ')}` };
      case 'goal.done': return { kind: 'story', tone: 'good', text: `Goal done: ${e.title}` };
      case 'goal.actDone': return { kind: 'story', tone: 'good', text: `Chapter done: ${e.title}` };
      case 'combat.vented': return isPlayers(sim, e.ship) ? { kind: 'warning', tone: 'info', text: 'Weapons vented their heat' } : null;
      case 'combat.overheated': return isPlayers(sim, e.ship) ? { kind: 'warning', tone: 'bad', text: 'Weapons overheated: offline until they cool' } : { kind: 'combat', tone: 'good', text: `${shipName(e.ship)}'s weapons overheated` };
      case 'combat.overcharged': return isPlayers(sim, e.ship) ? { kind: 'warning', tone: 'warn', text: `Overcharged ${e.system}` } : null;
      case 'ftl.overcharged': {
        const hurt = [e.damaged ? `${e.damaged} damaged` : '', e.destroyed ? `${e.destroyed} destroyed` : '', e.fires ? `${e.fires} fire${e.fires === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ');
        return isPlayers(sim, e.ship) ? { kind: 'warning', tone: hurt ? 'bad' : 'warn', text: `Overcharged jump${hurt ? `: ${hurt}` : ''}` } : null;
      }
      case 'crew.injured': return isOnOurSide(sim, e.crew) && e.severity !== 'minor' ? { kind: 'crew', tone: e.severity === 'destroyed' ? 'bad' : 'warn', text: injuryLine(e), ...sub(crewSubject(sim, e.crew)) } : null;
      case 'crew.scarred': return isOnOurSide(sim, e.crew) ? { kind: 'crew', tone: 'warn', text: `${crewName(e.crew)}: the ${kindName(e.kind).toLowerCase()} on the ${partName(e.part)} healed badly and left a scar`, ...sub(crewSubject(sim, e.crew)) } : null;
      case 'crew.knockedDown': return { kind: 'crew', tone: side(e.crew), text: `${crewName(e.crew)} was knocked down`, ...sub(crewSubject(sim, e.crew)) };
      case 'crew.imprisoned': return mine(e.crew) ? { kind: 'crew', tone: side(e.crew), text: `${crewName(e.crew)} locked up aboard ${shipName(e.ship)}`, ...sub(crewSubject(sim, e.crew)) } : null;
      case 'crew.surrendered': return { kind: 'crew', tone: side(e.crew), text: `${crewName(e.crew)} surrenders`, ...sub(crewSubject(sim, e.crew)) };
      case 'robot.wrecked': return { kind: isOnOurSide(sim, e.crew) ? 'crew.died' : 'kill', tone: side(e.crew), text: `${crewName(e.crew)} wrecked`, ...sub(crewTile(sim, e.crew)) };
      case 'engagement.started': return e.kind === 'aid'
        ? { kind: 'combat', tone: 'good', text: `${e.who} comes to your aid against ${e.foe}`, ...(e.ship ? onShip(e.ship) : here()) }
        : { kind: 'combat', tone: 'warn', text: `Fight: ${e.who} (${factionName(e.faction)}) attacks ${e.foe} (${factionName(e.foeFaction)})`, ...(e.ship ? onShip(e.ship) : here()) };
      case 'engagement.ended': {
        const [won, lost] = e.winner === 1 ? [e.foe, e.who] : [e.who, e.foe];
        const end = e.winner === null ? `${e.who} and ${e.foe} ${e.stats ? 'broke off' : 'both left the fight'}` : e.taken ? `${won} took ${lost}` : `${won} won the fight against ${lost}`;
        if (!e.standing || !e.faction || e.joined === undefined) return { kind: 'combat', tone: 'info', text: end, ...here() };
        const [helped, fought] = e.joined === 0 ? [e.who, e.foe] : [e.foe, e.who];
        const deed = e.winner === e.joined ? 'drive off' : 'stand against';
        return { kind: 'combat', tone: 'good', text: `${end}. ${helped}'s crew saw you ${deed} ${fought}: +${e.standing} standing with ${factionName(e.faction)}`, ...here() };
      }
      case 'galaxy.hunt': return { kind: 'galaxy', tone: 'bad', text: `${factionName(e.faction)} hunters are on your trail (${e.ships} ship${e.ships === 1 ? '' : 's'})`, ...node(e.node) };
      case 'galaxy.distressSent': return { kind: 'galaxy', tone: 'info', text: 'Distress call sent: help is on its way', ...node(e.node) };
      case 'galaxy.towArrived': return { kind: 'galaxy', tone: 'good', text: `A tug brought ${e.fuel} fuel${e.paid ? `, ${e.paid} ₵ paid` : ''}${e.owed ? `, ${e.owed} ₵ owed` : ''}`, ...here() };
      case 'galaxy.stalled': return { kind: 'galaxy', tone: 'bad', text: `Stalled in hyperspace: ${e.need} fuel needed for the next hop`, ...node(e.node) };
      case 'galaxy.notoriety': return e.delta > 0 ? { kind: 'galaxy', tone: 'warn', text: `Notoriety rises to ${Math.round(e.value)}${e.faction ? ` (${factionName(e.faction)} noticed)` : ''}` } : null;
      case 'eggsac.disturbed': return isPlayers(sim, e.ship) ? { kind: 'creatures', tone: 'warn', text: `An egg sac is stirring aboard ${shipName(e.ship)}` } : null;
      case 'ship.destroyed': return isPlayers(sim, e.ship) ? { kind: 'lost', tone: 'bad', text: 'Your ship was destroyed' } : { kind: e.type, tone: 'good', text: `${shipName(e.ship)} destroyed` };
      case 'ship.fled': return { kind: e.type, tone: 'info', text: `${shipName(e.ship)} jumped away` };
      case 'station.alarm': return { kind: 'combat', tone: 'bad', text: `Alarm on ${shipName(e.ship)}: ${e.reason}`, ...onShip(e.ship) };
      case 'station.calm': return { kind: 'combat', tone: 'info', text: `${shipName(e.ship)} stands down its alarm`, ...onShip(e.ship) };
      case 'ship.provoked': return { kind: 'combat', tone: 'bad', text: e.reason === 'fired' ? `${shipName(e.ship)} was fired on: it turns hostile` : e.reason === 'boarded' ? `${shipName(e.ship)} was boarded: it turns hostile` : e.reason === 'ambush' ? `${shipName(e.ship)} drops the act: its boarders turn on you` : `${shipName(e.ship)} is roused: its guns turn on you`, ...onShip(e.ship) };
      case 'ship.captured': return { kind: e.type, tone: e.by === PLAYER ? 'good' : 'bad', text: e.by === PLAYER ? `${shipName(e.ship)} captured` : `${shipName(e.ship)} was captured`, ...onShip(e.ship) };
      case 'eggsac.hatched': return { kind: 'creatures', tone: 'bad', text: `Hostile creatures aboard ${shipName(e.ship)}`, subject: tileAt(e.x, e.y) };
      case 'container.detached': return { kind: 'container', tone: 'info', text: 'A cargo container broke loose', subject: tileAt(e.x, e.y) };
      case 'production.done': return { kind: 'production', tone: 'good', text: `${sim.content.recipes[e.recipe]?.name ?? 'Batch'} finished`, subject: tileAt(e.x, e.y) };
      case 'job.missingMaterials': return { kind: 'job', tone: 'warn', text: `Missing ${item(e.item)}`, subject: tileAt(e.x, e.y) };
      case 'storage.full': return { kind: 'job', tone: 'warn', text: `Storage full (${item(e.item)})`, subject: tileAt(e.x, e.y) };
      case 'mining.waiting': return { kind: 'mining', tone: 'warn', text: 'Mining pod waits for a free pilot' };
      case 'mining.done': return { kind: 'mining', tone: 'info', text: e.reason === 'exhausted' ? `Mining done: ore used up (${e.trips} trips)` : e.reason === 'recalled' ? 'Mining pod recalled' : 'Mining pod lost its bay' };
      case 'transfer.queued': return e.auto ? { kind: 'transfer', tone: 'info', text: `Salvage from ${shipName(e.from)} queued for transfer`, ...onShip(e.from) } : null;
      case 'transfer.delivered': return e.final ? { kind: 'transfer', tone: 'good', text: `Transfer delivered to ${shipName(e.to)}`, ...onShip(e.to) } : null;
      case 'transfer.blocked': return { kind: 'transfer', tone: 'warn', text: `Transfer blocked: ${BLOCKED[e.reason]}` };
      case 'outpost.discovered': return { kind: 'outpost', tone: 'warn', text: 'Hidden base discovered', ...onShip(e.ship) };
      case 'ship.arrived': // a hostile ship turning up is worth a line (an alert only comes when it attacks: combat.started)
        return e.ship !== null && sim.sector.state === 'active' && factionsHostile(PLAYER, e.faction)
          ? { kind: 'combat', tone: 'warn', text: `${e.name} ${e.reason === 'jump-in' ? 'jumped in' : 'arrived'}: hostile`, ...onShip(e.ship) }
          : null;
      case 'trade.hailAnswered': return { kind: 'hail', tone: 'info', text: `${e.name} answered the hail`, ...onShip(e.ship) };
      case 'trade.hailRefused': return { kind: 'hail', tone: 'warn', text: `${e.name} refused to talk`, ...onShip(e.ship) };
      case 'trade.dealMade': {
        const hire = hireOf(e.deal);
        return { kind: 'trade', tone: 'good', text: hire ? `${crewName(hire)} hired: your shuttle is on its way to pick them up` : `Deal made with ${trader(e.ship)}` };
      }
      case 'crew.asksToJoin': return { kind: 'trade', tone: 'info', text: `${e.name || crewName(e.crew)} asks to join the crew`, ...sub(crewSubject(sim, e.crew)) };
      case 'crew.joined': return { kind: 'trade', tone: 'good', text: `${e.name || crewName(e.crew)} joins the crew`, ...sub(crewSubject(sim, e.crew)) };
      case 'crew.hired': return { kind: 'trade', tone: 'good', text: `${crewName(e.crew)} joins the crew`, ...sub(crewSubject(sim, e.crew)) };
      case 'trade.delivered': return { kind: 'trade', tone: 'good', text: e.to === PLAYER ? `Cargo from ${trader(e.ship)} arrived` : `Cargo delivered to ${trader(e.ship)}` };
      // A payment to the player is the credit-gain entry (see eventLog.ts); one the player made is logged here.
      case 'trade.settled': return e.credits > 0 ? { kind: 'trade', tone: 'info', text: `Paid ${e.credits} ₵ to ${trader(e.ship)}` } : e.credits === 0 ? { kind: 'trade', tone: 'good', text: `Trade with ${trader(e.ship)} completed` } : null;
      case 'trade.rerouted': return { kind: 'trade', tone: 'warn', text: `${trader(e.ship)}'s dock crew never loaded your shuttle: it trades from alongside instead` };
      case 'trade.failed': {
        const hire = hireOf(e.deal);
        const slab = handoverOf(e.deal)?.prisoner;
        if (slab) {
          // A prisoner's handover fell through: say why and where the slab is (capture/delivery.ts); a slab lost with a shuttle logs stasis.lost.
          const why = SLAB_WHY[e.reason ?? ''] ?? 'the shuttle could not take the slab';
          const where = !sim.world.has(slab.crew, StasisC) ? '' : sim.world.get(slab.crew, StasisC)?.at === 'vehicle' ? ': the slab rides home in your shuttle' : ': the slab stays aboard';
          return { kind: 'trade', tone: 'warn', text: `The hand-over of ${slab.name} to ${trader(e.ship)} fell through (${why})${where}` };
        }
        if (handoverOf(e.deal)) {
          const why = e.reason === 'combat' ? 'combat' : e.reason === 'asking' ? 'your passenger asked to join' : 'it could not collect the crate';
          return { kind: 'trade', tone: 'warn', text: `${trader(e.ship)} called its shuttle back (${why})` };
        }
        return { kind: 'trade', tone: 'warn', text: hire ? `The hire of ${crewName(hire)} fell through: fee refunded` : `Deal with ${trader(e.ship)} called off` };
      }
      case 'job.completed': return { kind: 'trade', tone: 'good', text: e.kind === 'bounty' ? `Bounty done: hand it in at a ${factionName(e.issuer)} military station (${e.reward} ₵)` : `Survey done: hand it in at a ${factionName(e.issuer)} research station (${e.reward} ₵)` };
      case 'job.shuttleSent': {
        // A passage hands a person over, not a crate.
        const p = [...sim.galaxy.jobs, ...(sim.galaxy.posted ?? [])].find((j) => j.id === e.id && j.kind === 'passage');
        const what = p ? crewName(p.crew ?? 0) : 'the crate';
        return { kind: 'trade', tone: 'info', text: e.via === 'own' ? `Your shuttle takes ${what} over to ${trader(e.station)}` : `${trader(e.station)} sends a shuttle for ${what}`, ...onShip(e.station) };
      }
      case 'job.posted': return e.to
        ? { kind: 'trade', tone: 'info', text: `${e.name || 'Your passenger'} asks for passage to ${nodeOf(sim, e.to)?.name ?? 'a port'} (${e.reward} ₵): see Jobs`, ...node(e.to) }
        : { kind: 'trade', tone: 'info', text: `${e.name || 'Your passenger'} has no port of theirs in reach: they will get off at the next one` };
      case 'job.alighted': return { kind: 'trade', tone: 'info', text: `${e.name || 'Your passenger'} got off at ${nodeOf(sim, e.node)?.name ?? 'the port'}`, ...node(e.node) };
      // job.handedIn and job.handedOver pay out: the credit-gain entry (eventLog.ts) carries them, named after the job.
      case 'story.started': {
        const def = sim.content.events?.[e.event];
        return def ? { kind: 'story', tone: 'info', text: def.title } : null;
      }
      case 'story.effect': return e.text ? { kind: 'story', tone: 'info', text: e.text } : null;
      case 'galaxy.jumped': return { kind: 'galaxy', tone: 'info', text: 'Jumped to a new node', ...node(e.to) };
      case 'galaxy.encounter': {
        const w = who(e.faction, e.role);
        const text = e.kind === 'interdict' ? `Interdicted by a ${w}: dropped out of hyperspace` : e.kind === 'hail' ? `A ${w} hails you in passing`
          : e.kind === 'scan' ? `A ${w} scans you` : `Distress call from a ${w}`;
        return { kind: 'galaxy', tone: e.kind === 'interdict' ? 'bad' : 'warn', text, ...node(e.node) };
      }
      case 'galaxy.evadeRoll': return { kind: 'galaxy', tone: e.success ? 'good' : 'bad', text: `${e.success ? 'Evaded' : 'Evade failed'}: rolled ${Math.round(e.roll * 100)}% against ${Math.round(e.odds * 100)}%`, ...here() };
      case 'patrol.complied': return { kind: 'galaxy', tone: 'warn', text: `Stopped for the ${factionName(e.faction)} patrol: its inspectors will come aboard`, ...node(e.node) };
      case 'patrol.ran': return { kind: 'galaxy', tone: 'bad', text: `Ran from the ${factionName(e.faction)} patrol${e.chased ? ': it gives chase' : ''}`, ...here() };
      case 'inspect.started': return { kind: 'galaxy', tone: 'warn', text: `${e.name} sends inspectors aboard to search for contraband`, ...here() };
      case 'inspect.waiting': return { kind: 'galaxy', tone: 'warn', text: `The inspectors found contraband worth ${e.value} ₵: fine ${e.fine} ₵, or a bribe of ${e.bribe} ₵`, ...here() };
      case 'inspect.bribeRefused': return { kind: 'galaxy', tone: 'bad', text: 'The inspector turned your bribe down', ...here() };
      case 'inspect.fought': return { kind: 'galaxy', tone: 'bad', text: `You attacked the ${factionName(e.faction)} inspectors: ${e.patrol ? 'their patrol' : 'the station'} turns on you`, ...here() };
      case 'inspect.settled': {
        const text = { fined: `Contraband seized and a ${e.cost} ₵ fine paid`, bribed: `Paid a ${e.cost} ₵ bribe: the inspectors hand the goods back`, refused: e.patrol ? 'You refused the patrol\'s inspectors: they will remember it' : 'You refused the inspectors: the station will not deal with you',
          clean: 'The inspectors found nothing and leave', fled: e.patrol ? 'You left before the patrol\'s inspection was done: they will remember it' : 'You left before the inspection was done: the station will not deal with you' }[e.outcome];
        return { kind: 'galaxy', tone: e.outcome === 'clean' || e.outcome === 'bribed' ? 'info' : 'bad', text, ...here() };
      }
      case 'galaxy.bribed': return { kind: 'galaxy', tone: 'warn', text: `Paid ${e.cost} ₵ to pass`, ...here() };
      case 'truce.breached': return { kind: 'galaxy', tone: 'bad', text: 'Truce broken: everyone here is hostile to you for 30 turns', ...node(e.node) };
      case 'galaxy.eventEntered': return { kind: 'galaxy', tone: 'warn', text: e.kind === 'fight' ? 'Dropped into deep space: fight' : e.kind === 'rescue' ? 'Dropped into deep space to help' : 'Dropped out of the lane to look', ...here() };
      case 'scene.aid': return { kind: 'story', tone: e.state === 'broken' ? 'bad' : 'good', text: e.state === 'agreed' ? `${shipName(e.ship)} accepts your help: a repair party can go aboard` : e.state === 'done' ? `The repairs on ${shipName(e.ship)} are done: your party comes home` : `${shipName(e.ship)} calls off your help`, ...onShip(e.ship) };
      case 'scene.observed': return e.text ? { kind: 'story', tone: e.tone, text: e.text, ...(e.ship ? onShip(e.ship) : {}) } : null;
      case 'game.lost': return { kind: 'lost', tone: 'bad', text: 'Game over' };
      case 'stasis.sealed': return mine(e.crew) ? { kind: 'crew', tone: 'info', text: `${crewName(e.by)} sealed ${crewName(e.crew)} in a stasis slab`, ...sub(crewSubject(sim, e.by)) } : null;
      case 'stasis.stowed': {
        const m = sim.world.get(e.wheel, ModuleC);
        return !mine(e.crew) ? null : { kind: 'crew', tone: 'good', text: `${crewName(e.crew)} is held in the stasis wheel`, ...(m ? { subject: tileAt(m.x, m.y) } : {}) };
      }
      case 'stasis.shipped': return mine(e.crew) ? { kind: 'crew', tone: 'info', text: `${crewName(e.crew)}'s stasis slab is aboard the shuttle for home` } : null;
      case 'stasis.unloaded': return e.crew.some(mine) ? { kind: 'crew', tone: 'info', text: `${e.crew.length === 1 ? 'A stasis slab' : `${e.crew.length} stasis slabs`} unloaded from the shuttle, to be carted to a wheel` } : null;
      case 'prisoner.collecting': return { kind: 'trade', tone: 'info', text: e.via === 'own' ? `Your shuttle takes ${e.name} over to ${trader(e.station)}, sealed in stasis` : `${trader(e.station)} sends a shuttle for ${e.name}'s stasis slab`, ...onShip(e.station) };
      case 'prisoner.handedOver': return { kind: 'crew', tone: 'good', text: `${e.name} ${e.kind === 'ransom' ? 'ransomed to' : e.kind === 'bounty' ? 'handed over for the bounty to' : 'sold on the black market to'} ${trader(e.station)}: +${e.credits} credits` };
      case 'stasis.lost': return e.holder === PLAYER ? { kind: 'crew', tone: 'bad', text: `${e.name} was lost with the shuttle, sealed in stasis` } : null;
      case 'stasis.thawed': return e.holder === PLAYER ? { kind: 'crew', tone: 'bad', text: `${crewName(e.crew)} thawed out of stasis and is loose aboard`, subject: tileAt(e.x, e.y) } : null;
      case 'ship.letGo': return { kind: 'ship.captured', tone: 'warn', text: `${shipName(e.ship)}: ${e.crew} crew let go, the ship is left a derelict`, ...onShip(e.ship) };
      case 'crew.released': return { kind: 'crew', tone: 'good', text: `${e.name} released${e.faction ? `: ${factionName(e.faction)} thinks better of you` : ''}` };
      default: return describeBoarding(sim, e);
    }
  };
}
