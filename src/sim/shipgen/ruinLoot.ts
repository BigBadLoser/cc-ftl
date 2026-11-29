import { hash32 } from '../galaxy/hash';
import { lootCount, pickLoot } from '../loot/loot';
import { Rng } from '../rng';
import { bfs, modTiles, moduleMap, N4, shuffle, solidMap, touchesSpace, walkable } from './ruinGrid';
import type { RuinCache, RuinCtx, RuinItem, RuinRoom } from './ruinTypes';

/**
 * Loot: storage keeps part of its stock (a fresh wreck more, an old derelict was picked over), loose salvage and dropped
 * hand weapons lie about (near the blasts on a combat wreck), and one or two caches sit deep inside, in sealed rooms
 * whose doors are jammed shut. Each cache records how a boarding party reaches it (see `cacheAccess`).
 */
export function lootStage(c: RuinCtx): void {
  const combat = c.meta.cause === 'combat';
  c.modules.forEach((m, i) => {
    const def = c.defs[m.def];
    if (!def?.storage) return;
    const state = c.meta.modules.find((r) => r.index === i)?.state;
    const keep = state === 'destroyed' ? 0 : combat ? 0.3 + c.rng.next() * 0.5 : c.rng.next() * 0.35;
    const stock = (m.stock ?? [{ item: 'item.scrap_hull', count: 6 }, { item: 'item.scrap_tech', count: 4 }, { item: 'item.metal', count: 6 }, { item: 'item.parts', count: 3 }])
      .map((s) => ({ item: s.item, count: Math.floor(s.count * keep) })).filter((s) => s.count > 0);
    if (stock.length) m.stock = stock;
    else delete m.stock;
  });
  const used = new Set<number>();
  const mods = moduleMap(c);
  const free = (i: number): boolean => c.cells[i] === '_' && (mods[i] as number) < 0 && !used.has(i);
  const floor = shuffle(c, c.cells.map((_, i) => i).filter(free));
  const drop = (i: number, item: string, count: number, into: RuinItem[]): void => {
    used.add(i);
    into.push({ x: i % c.width, y: Math.floor(i / c.width), item, count });
  };
  // Loose salvage: debris near blasts on a combat wreck, anywhere on an old one.
  const near = (i: number): number => Math.min(99, ...c.meta.impacts.map((p) => Math.hypot((i % c.width) - p.x, Math.floor(i / c.width) - p.y) - p.r));
  const piles = combat ? floor.filter((i) => near(i) < 4) : floor;
  const n = Math.round(3 + c.intensity * 6);
  for (const i of piles.slice(0, n)) {
    if (!free(i)) continue;
    const e = pickLoot(c.loot['wreck.loose'] ?? [], c.tier, c.rng.next());
    const u = c.rng.next();
    if (e) drop(i, e.item, lootCount(e, u), c.meta.items);
  }
  const guns = combat ? c.rng.int(1, 3) : c.rng.int(0, 1);
  for (const i of floor.filter(free).slice(0, guns)) {
    const e = pickLoot(c.loot['wreck.guns'] ?? [], c.tier, c.rng.next());
    if (e) drop(i, e.item, lootCount(e, 0), c.meta.items);
  }
  caches(c, free, drop);
  debris(c, free);
  // A weapon upgrade now and then among the debris (a gun bay thrown clear), more often on a combat wreck. Last, and on an rng of its own (seeded
  // from the wreck's shape), so it moves nothing else in the layout.
  const own = new Rng(hash32(c.width, c.height, c.modules.length, Math.round(c.intensity * 1000), 0x7e57));
  if (own.chance(combat ? 0.3 : 0.12)) for (const i of floor.filter(free).slice(0, 1)) drop(i, own.pick(['item.upg_coolant', 'item.upg_capacitor', 'item.upg_housing']), 1, c.meta.items);
}

/** Walkable for a boarding party: floor or door, not under a solid module. */
function walker(c: RuinCtx): (i: number) => boolean {
  const solid = solidMap(c);
  return (i) => walkable(c.cells[i] ?? '.') && !solid[i];
}

function entries(c: RuinCtx): { dock: number[]; breach: number[] } {
  const walk = walker(c);
  const dock: number[] = [];
  c.modules.forEach((m, i) => {
    if (!c.defs[m.def]?.airlock) return;
    for (const t of modTiles(c, i)) for (const [dx, dy] of N4) {
      const j = (t.y + dy) * c.width + t.x + dx;
      if (t.x + dx >= 0 && t.x + dx < c.width && walk(j)) dock.push(j);
    }
  });
  const breach = c.cells.map((_, i) => i).filter((i) => walk(i) && touchesSpace(c, i % c.width, Math.floor(i / c.width)));
  return { dock, breach };
}

/**
 * How a party gets to tile `i`: walking in from the airlock, cutting a jammed door on the way, or only in suits via a breach.
 * Solid modules block, as in the walk rules.
 */
export function cacheAccess(c: RuinCtx, i: number): RuinCache['access'] | null {
  const shut = new Set(c.meta.doors.filter((d) => d.state === 'stuckShut').map((d) => d.y * c.width + d.x));
  const { dock, breach } = entries(c);
  const walk = walker(c);
  if (dock.length && (bfs(c, dock, (k) => walk(k) && !shut.has(k))[i] as number) >= 0) return 'open';
  if (dock.length && (bfs(c, dock, walk)[i] as number) >= 0) return 'forceDoor';
  if ((bfs(c, breach, walk)[i] as number) >= 0) return 'eva';
  return null;
}

function caches(c: RuinCtx, free: (i: number) => boolean, drop: (i: number, item: string, count: number, into: RuinItem[]) => void): void {
  const { dock, breach } = entries(c);
  const all = bfs(c, [...dock, ...breach], walker(c));
  const depth = (r: RuinRoom): number => Math.min(...r.tiles.map((i) => (all[i] as number) < 0 ? 1e9 : (all[i] as number)));
  const rooms = c.meta.rooms
    .filter((r) => r.tiles.filter((i) => c.cells[i] === '_').length >= 4 && r.tiles.some((i) => free(i) && (all[i] as number) >= 0))
    .sort((a, b) => (a.air === 'vacuum' ? 1 : 0) - (b.air === 'vacuum' ? 1 : 0) || depth(b) - depth(a) || a.id - b.id);
  const want = c.intensity > 0.5 || c.cells.length > 1500 ? 2 : 1;
  for (const r of rooms.slice(0, want)) {
    const inRoom = new Set(r.tiles);
    for (const d of c.meta.doors) {
      const k = d.y * c.width + d.x;
      if (inRoom.has(k) || [k - 1, k + 1, k - c.width, k + c.width].some((j) => inRoom.has(j) && c.cells[j] === '_')) d.state = 'stuckShut';
    }
    const spots = r.tiles.filter((i) => free(i) && (all[i] as number) >= 0);
    if (!spots.length) continue;
    const items: RuinItem[] = [];
    const k = c.rng.int(2, 3);
    const taken = new Set<string>(); // each spot of a cache holds a different item
    for (const i of spots.slice(0, k)) {
      const e = pickLoot(c.loot['wreck.cache'] ?? [], c.tier, c.rng.next(), (item) => !taken.has(item));
      const n = c.rng.next();
      if (!e) break;
      taken.add(e.item);
      drop(i, e.item, lootCount(e, n), items);
    }
    if (!items.length) continue;
    const at = items[0] as RuinItem;
    const access = cacheAccess(c, at.y * c.width + at.x) ?? 'eva';
    c.meta.caches.push({ room: r.id, x: at.x, y: at.y, items, access });
  }
}

/** Debris props by the breaches and impacts. */
function debris(c: RuinCtx, free: (i: number) => boolean): void {
  const kinds = ['plates', 'cables', 'pipe', 'chunks', 'crate', 'junction'];
  for (const b of c.meta.breaches) {
    if (!c.rng.chance(0.3)) continue;
    for (const [dx, dy] of N4) {
      const i = (b.y + dy) * c.width + b.x + dx;
      if (b.x + dx < 0 || b.x + dx >= c.width || !free(i)) continue;
      c.meta.decals.push({ x: b.x + dx, y: b.y + dy, art: `decay.debris.${c.rng.pick(kinds)}` });
      break;
    }
  }
  for (const p of c.meta.impacts) {
    if (c.meta.cause !== 'combat') break;
    const R = Math.ceil(p.r + 1);
    for (let y = p.y - R; y <= p.y + R; y++) for (let x = p.x - R; x <= p.x + R; x++) {
      if (x < 0 || x >= c.width || c.cells[y * c.width + x] !== '_' || Math.hypot(x - p.x, y - p.y) > p.r + 1 || !c.rng.chance(0.5)) continue;
      c.meta.decals.push({ x, y, art: c.rng.chance(0.3) ? 'decay.breach.roof' : `decay.scorch.floor.v${c.rng.int(0, 2)}` });
    }
  }
}
