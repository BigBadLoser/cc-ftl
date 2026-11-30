import type { RoomSpec } from '../plan';
import type { RoomRole } from '../types';
import { bladeCorridor } from './bladeCorridor';
import { compartments, swallow } from './compartments';

/**
 * A raider's blade rooms (PROTOTYPE, #581): rooms only where something stands. The ship's guns stand in the blades' tips,
 * each gun room the tip itself, as far in from its point as the gun needs (upper side, mirrored below); the one airlock
 * stands astern between the engines; the bridge takes the forward compartment. The rest is cut into compartments that
 * follow the blades' line (compartments.ts). Each gets a door to what it joins.
 */

/** The grid the blades were drawn on: cells, rooms, the blade floor still free, the body's tiles, its size and axis row. */
export interface BladeGrid { cells: string[]; roomOf: Int16Array; floor: Uint8Array; body: Uint8Array; W: number; H: number; A: number }

/** Floor steps from the body inside which a gun room may not reach (the blade's root stays crawlway). */
const ROOT = 2;

/** The smallest scrap of floor left a room of its own. */
const SCRAP = 15;

/** The most rooms a blade is walked through before it gets a corridor. */
const DEEP = 2;

/** Steps a gun room grows past where it first holds its gun. */
const SLACK = 1;

export function bladeRooms(g: BladeGrid, roles0: readonly RoomRole[], specs0: readonly (RoomSpec | undefined)[], guns: readonly RoomSpec[]): { roles: RoomRole[]; specs: (RoomSpec | undefined)[] } {
  const { cells, roomOf, floor, body, W, H, A } = g, at = (x: number, y: number): number => y * W + x;
  const roles = [...roles0], specs: (RoomSpec | undefined)[] = [...specs0];
  const mirror = (y: number): number => 2 * A - y;
  const free = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < A && !!floor[at(x, y)];
  const setFloor = (x: number, y: number, r: number): void => { for (const yy of [y, mirror(y)]) { const i = at(x, yy); cells[i] = '_'; roomOf[i] = r; floor[i] = 0; } };
  const setWall = (x: number, y: number): void => { for (const yy of [y, mirror(y)]) { const i = at(x, yy); cells[i] = '#'; floor[i] = 0; } };
  corridorsOut(g, roles0);
  const dock = sternDock(g, roles, specs);
  bridgeForward(g, roles0);
  // How far each free floor tile (upper side) is from the body, walking the floor: the blades' tips are the farthest.
  const far = new Int32Array(W * H).fill(-1), q: number[] = [];
  for (let y = 0; y < A; y++) for (let x = 0; x < W; x++) {
    if (!free(x, y)) continue;
    if ([[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].some(([dx, dy]) => body[at(x + dx!, y + dy!)])) { far[at(x, y)] = 0; q.push(at(x, y)); }
  }
  for (let k = 0; k < q.length; k++) {
    const i = q[k] as number, x = i % W, y = (i - x) / W;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) if (free(nx, ny) && (far[at(nx, ny)] ?? 0) < 0) { far[at(nx, ny)] = (far[i] as number) + 1; q.push(at(nx, ny)); }
  }
  // The guns, two to a tip (upper and its mirror): each gun room the tip itself, grown from its point back along the
  // blade's floor, a whole step at a time, until it holds the gun; a wall across the blade behind it. A tip that would
  // reach the blade's root first holds none.
  const tips = q.filter((i) => (far[i] as number) > 0).sort((a, b) => (far[b] as number) - (far[a] as number));
  const tried = new Set<number>();
  for (let g = 0; g < guns.length; g += 2) {
    const pair = guns.slice(g, g + 2), sp = pair[0] as RoomSpec;
    let room: number[] | null = null;
    for (const t of tips) {
      if (tried.has(t) || !floor[t]) continue;
      room = tipRoom(t, sp);
      if (room) break;
    }
    if (!room) break;
    // (Strips a tile wide and scraps beside it, between its walls and the hull, its own.)
    const inRoom = new Set(room), pool: number[] = [];
    for (let y = 0; y < A; y++) for (let x = 0; x < W; x++) if (free(x, y)) pool.push(at(x, y));
    swallow(inRoom, pool, W, SCRAP);
    room = [...inRoom];
    const top = roles.length, bottom = top + 1;
    roles.push('weapons', pair.length === 2 ? 'weapons' : 'hall');
    specs.push(sp, pair[1]);
    for (const i of room) { const x = i % W; setFloor(x, (i - x) / W, top); roomOf[at(x, mirror((i - x) / W))] = bottom; }
    for (const i of room) {
      const x = i % W, y = (i - x) / W;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1], [x + 1, y + 1], [x - 1, y - 1], [x + 1, y - 1], [x - 1, y + 1]] as const) if (free(nx, ny) && !inRoom.has(at(nx, ny))) setWall(nx, ny);
    }
  }
  /** The tip room grown from `t` (null where it reaches the root before it holds the gun); the tiles it tried are spent as tips. */
  function tipRoom(t: number, sp: RoomSpec): number[] | null {
    const seen = new Map<number, number>([[t, 0]]), order = [t];
    for (let k = 0; k < order.length; k++) {
      const i = order[k] as number, x = i % W, y = (i - x) / W;
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) if (free(nx, ny) && !seen.has(at(nx, ny))) { seen.set(at(nx, ny), (seen.get(i) as number) + 1); order.push(at(nx, ny)); }
    }
    // (SLACK steps past where it first holds the gun: room for its door either side, the mirror's door elsewhere.)
    for (let d = 0, n = 0, fit = -1; n < order.length; d++) {
      while (n < order.length && seen.get(order[n] as number) === d) n++;
      const room = order.slice(0, n);
      room.forEach((i) => tried.add(i));
      if (room.some((i) => (far[i] as number) <= ROOT)) return fit >= 0 ? order.slice(0, fit) : null;
      if (fit < 0 && holds(new Set(room), sp)) fit = n;
      if (fit >= 0 && d >= (seen.get(order[fit - 1] as number) as number) + SLACK) return room;
    }
    return null;
  }
  function holds(room: Set<number>, sp: RoomSpec): boolean {
    for (const [w, h] of [[sp.w, sp.h], [sp.h, sp.w]] as const) for (const i of room) {
      const x = i % W, y = (i - x) / W;
      let ok = true;
      for (let dy = 0; dy < h && ok; dy++) for (let dx = 0; dx < w && ok; dx++) ok = room.has(at(x + dx, y + dy));
      if (ok) return true;
    }
    return false;
  }
  // What is left cut into compartments that follow the blades' line (compartments.ts), a hall each for now.
  for (let y = 0; y < A; y++) for (let x = 0; x < W; x++) {
    if (!free(x, y)) continue;
    const piece = [at(x, y)], seen = new Set(piece);
    for (let n = 0; n < piece.length; n++) {
      const i = piece[n] as number, cx = i % W, cy = (i - cx) / W;
      for (const [nx, ny] of [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]] as const) if (free(nx, ny) && !seen.has(at(nx, ny))) { seen.add(at(nx, ny)); piece.push(at(nx, ny)); }
    }
    // Walked through: each compartment's door to the next, the root's to the corridor across it (connect, below); a blade
    // that would be walked through more than DEEP rooms gets a corridor down its middle (bladeCorridor.ts) instead.
    const hallAt = (i: number): boolean => cells[i] === '_' && roles[roomOf[i] ?? -1] === 'hall' && (roomOf[i] ?? 0) < roles0.length;
    const sources = piece.filter((i) => [1, -1, W, -W].some((d) => cells[i + d] === '#' && hallAt(i + 2 * d)));
    if (chain(compartments(piece, W).rooms, sources, W) > DEEP) {
      const tip = piece.reduce((b, i) => ((far[i] ?? 0) > (far[b] ?? 0) ? i : b), piece[0] as number);
      const inHall = new Set(bladeCorridor(piece, W, sources, tip)), inPiece = new Set(piece);
      if (inHall.size > 0) {
        swallow(inHall, piece, W, SCRAP);
        const top = roles.length, bottom = top + 1;
        roles.push('hall', 'hall');
        for (const i of inHall) { const px = i % W, py = (i - px) / W; setFloor(px, py, top); roomOf[at(px, mirror(py))] = bottom; }
        for (const j of [...inHall].flatMap((i) => [i - 1, i + 1, i - W, i + W, i - W - 1, i - W + 1, i + W - 1, i + W + 1])) if (inPiece.has(j) && free(j % W, (j - (j % W)) / W)) setWall(j % W, (j - (j % W)) / W);
      }
    }
    const { rooms, walls } = compartments(piece.filter((i) => free(i % W, (i - (i % W)) / W)), W);
    for (const i of walls) setWall(i % W, (i - (i % W)) / W);
    for (const room of rooms) {
      // (Each connected part of it its own room.)
      const left = new Set(room);
      while (left.size > 0) {
        const top = roles.length, bottom = top + 1, part = [left.values().next().value as number];
        roles.push('hall', 'hall'); left.delete(part[0] as number);
        for (let n = 0; n < part.length; n++) {
          const i = part[n] as number;
          for (const j of [i + 1, i - 1, i + W, i - W]) if (left.has(j)) { left.delete(j); part.push(j); }
        }
        for (const i of part) { const px = i % W, py = (i - px) / W; setFloor(px, py, top); roomOf[at(px, mirror(py))] = bottom; }
      }
    }
  }
  // (Walls one tile thick: a tile of a blade room's floor with one floor neighbour of its own room or none, a nub in a
  // stair of the hull, wall; a wall tile with one blade room's floor round it and no other, nor space, that room's floor.)
  const N8 = [1, -1, W, -W, W + 1, W - 1, -W + 1, -W - 1];
  for (let changed = true, pass = 0; changed && pass < 8; pass++) {
    changed = false;
    for (let y = 1; y < A; y++) for (let x = 1; x < W - 1; x++) {
      const i = at(x, y), r = roomOf[i] ?? -1;
      if (cells[i] !== '_' || r < roles0.length) continue;
      if ([i + 1, i - 1, i + W, i - W].filter((j) => cells[j] === '_' && roomOf[j] === r).length > 1) continue;
      setWall(x, y); for (const yy of [y, mirror(y)]) roomOf[at(x, yy)] = -1; changed = true;
    }
    for (let y = 1; y < A; y++) for (let x = 1; x < W - 1; x++) {
      const i = at(x, y);
      if (cells[i] !== '#' || N8.some((d) => cells[i + d] === '.' || cells[i + d] === 'D')) continue;
      const near = N8.filter((d) => cells[i + d] === '_').map((d) => i + d), rs = new Set(near.map((j) => roomOf[j]));
      const r = roomOf[near[0] ?? -1] ?? -1;
      if (rs.size !== 1 || r < roles0.length || [i + 1, i - 1, i + W, i - W].filter((j) => roomOf[j] === r && cells[j] === '_').length < 2) continue;
      const j = near[0] as number, jx = j % W, jy = (j - jx) / W;
      setFloor(x, y, r); roomOf[at(x, mirror(y))] = roomOf[at(jx, mirror(jy))] ?? -1; changed = true;
    }
    // (A wall two thick between rooms: its row against one room that room's, two tiles of it or more side by side.)
    const take = new Map<number, number>();
    for (let y = 2; y < A; y++) for (let x = 2; x < W - 2; x++) {
      const i = at(x, y);
      if (cells[i] !== '#' || N8.some((d) => cells[i + d] === '.' || cells[i + d] === 'D')) continue;
      const near = N8.filter((d) => cells[i + d] === '_'), r = roomOf[i + (near[0] ?? 0)] ?? -1;
      if (r < roles0.length || near.some((d) => roomOf[i + d] !== r)) continue;
      const d = [1, -1, W, -W].find((e) => cells[i - e] === '_' && cells[i + e] === '#' && cells[i + 2 * e] === '_');
      if (d !== undefined) take.set(i, d);
    }
    for (const [i, d] of take) {
      const side = Math.abs(d) === 1 ? W : 1;
      if (![i + side, i - side].some((j) => take.get(j) === d || (cells[j] === '_' && roomOf[j] === roomOf[i - d]))) continue;
      const x = i % W, y = (i - x) / W, j = i - d, jx = j % W, jy = (j - jx) / W;
      setFloor(x, y, roomOf[j] as number); roomOf[at(x, mirror(y))] = roomOf[at(jx, mirror(jy))] ?? -1; changed = true;
    }
  }
  connect(cells, roomOf, roles, roles0.length, W, H, body, dock < 0 ? [] : [dock]);
  return { roles, specs };
}

/**
 * The bridge takes the forward compartment: in its rows, the hull ahead of it (the body's bow wall, the nose's crawlway) to
 * the outer wall becomes bridge floor (a tile off the hull's edge), walled off above and below.
 */
function bridgeForward({ cells, roomOf, floor, W, H }: BladeGrid, roles0: readonly RoomRole[]): void {
  const d = roles0.indexOf('bridge');
  if (d < 0) return;
  const at = (x: number, y: number): number => y * W + x, ok = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H;
  const hull = (x: number, y: number): boolean => ok(x, y) && cells[at(x, y)] !== '.';
  let x0 = W, y0 = H, y1 = -1;
  for (let i = 0; i < W * H; i++) if (roomOf[i] === d && cells[i] === '_') { const x = i % W, y = (i - x) / W; x0 = Math.min(x0, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (y1 < 0) return;
  // (Not into another room's floor.)
  const other = (x: number, y: number): boolean => { const i = at(x, y); return cells[i] === '_' && (roomOf[i] ?? -1) >= 0 && roomOf[i] !== d && !floor[i]; };
  const interior = (x: number, y: number): boolean => [-1, 0, 1].every((dy) => [-1, 0, 1].every((dx) => hull(x + dx, y + dy)));
  let front = x0;
  const grown: number[] = [];
  for (let y = y0; y <= y1; y++) {
    // The bridge's own first tile in this row, then on forward while the hull goes on.
    let x = -1;
    for (let xx = 0; xx < W; xx++) if (roomOf[at(xx, y)] === d && cells[at(xx, y)] === '_') { x = xx; break; }
    if (x < 0) continue;
    for (x--; x >= 0 && interior(x, y) && !other(x, y); x--) { const i = at(x, y); cells[i] = '_'; roomOf[i] = d; floor[i] = 0; front = Math.min(front, x); grown.push(i); }
  }
  // Walled off from the blade floor round what it grew (above and below, and round the bow's curve).
  for (const i of grown) for (const j of [i - 1, i + 1, i - W, i + W, i - W - 1, i - W + 1, i + W - 1, i + W + 1]) if (floor[j]) { cells[j] = '#'; roomOf[j] = -1; floor[j] = 0; }
  // (What it grew narrower than three tiles, a spike into the nose's point, wall again.)
  const mine = (x: number, y: number): boolean => ok(x, y) && roomOf[at(x, y)] === d && cells[at(x, y)] === '_';
  const block = (x: number, y: number): boolean => [-1, 0, 1].every((dy) => [-1, 0, 1].every((dx) => mine(x + dx, y + dy)));
  const thin: number[] = [];
  for (let y = y0; y <= y1; y++) for (let x = front; x < x0; x++) if (mine(x, y) && ![-1, 0, 1].some((dy) => [-1, 0, 1].some((dx) => block(x + dx, y + dy)))) thin.push(at(x, y));
  for (const i of thin) { cells[i] = '#'; roomOf[i] = -1; }
}

/**
 * The cross corridor run on out through the blades: each end (the body's side docks) on through the hull beyond its outer
 * wall, its columns floor and walled either side, while the hull goes on past; the hull's outer wall closes it.
 */
function corridorsOut({ cells, roomOf, floor, W, H, A }: BladeGrid, roles0: readonly RoomRole[]): void {
  const at = (x: number, y: number): number => y * W + x, hull = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H && cells[at(x, y)] !== '.';
  const wall = (x: number, y: number): void => { const i = at(x, y); cells[i] = '#'; roomOf[i] = -1; floor[i] = 0; };
  roles0.forEach((role, d) => {
    if (role !== 'dock') return;
    let x0 = W, x1 = -1, y0 = H, y1 = -1;
    for (let i = 0; i < W * H; i++) if (roomOf[i] === d && cells[i] === '_') { const x = i % W, y = (i - x) / W; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    if (x1 < 0) return;
    const out = y1 < A ? -1 : 1, span = [...Array(x1 - x0 + 3).keys()].map((k) => x0 - 1 + k);
    for (let y = out < 0 ? y0 - 1 : y1 + 1; span.every((x) => hull(x, y + out)); y += out) {
      for (let x = x0; x <= x1; x++) { const i = at(x, y); cells[i] = '_'; roomOf[i] = d; floor[i] = 0; }
      wall(x0 - 1, y); wall(x1 + 1, y);
    }
  });
}

/**
 * A raider's one airlock, astern between its engines: the body's side docks (the cross corridor's ends) become plain
 * corridor, and the spine's last three columns at the stern wall a dock, a door between (the blades keep its stern clear,
 * blades.ts). The dock's room (-1 where the spine does not reach the stern).
 */
function sternDock({ cells, roomOf, W, A }: BladeGrid, roles: RoomRole[], specs: (RoomSpec | undefined)[]): number {
  const at = (x: number, y: number): number => y * W + x;
  roles.forEach((r, d) => { if (r === 'dock') { roles[d] = 'hall'; specs[d] = undefined; } });
  let xe = -1;
  for (let x = W - 1; x >= 0 && xe < 0; x--) if (cells[at(x, A)] === '_') xe = x;
  const spine = roomOf[at(xe, A)] ?? -1;
  if (xe < 3 || roles[spine] !== 'hall' || cells[at(xe + 1, A)] !== '#') return -1;
  for (let y = A - 1; y <= A + 1; y++) for (let x = xe - 3; x <= xe; x++) if (cells[at(x, y)] !== '_' || roomOf[at(x, y)] !== spine) return -1;
  const d = roles.length;
  roles.push('dock'); specs.push({ role: 'dock', mods: ['module.airlock'], w: 3, h: 3 });
  for (let y = A - 1; y <= A + 1; y++) {
    for (let x = xe - 2; x <= xe; x++) roomOf[at(x, y)] = d;
    cells[at(xe - 3, y)] = y === A ? 'D' : '#'; roomOf[at(xe - 3, y)] = -1;
  }
  return d;
}

function connect(cells: string[], roomOf: Int16Array, roles: RoomRole[], first: number, W: number, H: number, body: Uint8Array, also: readonly number[] = []): void {
  const reached = new Set<number>([...Array.from({ length: first }, (_, i) => i), ...also]);
  const fl = (i: number): number => (cells[i] === '_' ? (roomOf[i] as number) : -1);
  const wall = (...is: number[]): boolean => is.every((i) => cells[i] === '#');
  // How many rooms in from the body each reached room is (its rooms 0); doors go breadth first, from the shallowest room
  // (the body's corridors before its rooms), so a blade is walked through as few rooms as its walls allow.
  const depth = new Map<number, number>([...reached].map((r) => [r, 0]));
  const RANK = { any: 1, thick: 2 } as const;
  // A door from a reached room to an unreached one across the wall tiles `ws` (the door first; the rest `to`'s floor).
  const option = (mode: 'any' | 'thick', i: number, s: number, p: number): { score: number; ws: number[]; to: number; from: number } | null => {
    const thick = mode === 'thick', far = thick ? i + 2 * s : i + s, ws = thick ? [i, i + s] : [i];
    if (!wall(...ws, ...ws.map((w) => w - p), ...ws.map((w) => w + p))) return null;
    const ra = fl(i - s), rb = fl(far);
    if (ra < 0 || rb < 0 || ra === rb || reached.has(ra) === reached.has(rb)) return null;
    // (Never into an airlock's dock: its floor by the hull stays clear for the airlock.)
    if (roles[ra] === 'dock' || roles[rb] === 'dock') return null;
    const [from, to] = reached.has(ra) ? [ra, rb] : [rb, ra];
    const hall = from < first && roles[from] === 'hall' ? 0 : 1;
    return { score: (depth.get(from) as number) * 8 + hall * 3 + RANK[mode], ws: reached.has(ra) ? ws : [...ws].reverse(), to, from };
  };
  for (;;) {
    let best: ReturnType<typeof option> = null;
    for (const mode of ['any', 'thick'] as const) for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
      const i = y * W + x;
      for (const o of [option(mode, i, 1, W), option(mode, i, W, 1)]) if (o && (!best || o.score < best.score)) best = o;
    }
    if (!best) break;
    cells[best.ws[0] as number] = 'D';
    for (const w of best.ws.slice(1)) { cells[w] = '_'; roomOf[w] = best.to; }
    reached.add(best.to); depth.set(best.to, (depth.get(best.from) as number) + 1);
  }
  for (let r = first; r < roles.length; r++) if (!reached.has(r) && carve(r)) reached.add(r);
  for (let i = 0; i < W * H; i++) if (cells[i] === '_' && !reached.has(roomOf[i] as number)) { cells[i] = '#'; roomOf[i] = -1; }
  // Blade wall with no floor beside it (8 ways) goes to space: what was walled up, and any wall more than a tile thick.
  const open = (i: number): boolean => cells[i] === '_' || cells[i] === 'D';
  const bare = [...cells.keys()].filter((i) => cells[i] === '#' && !body[i] && ![i - 1, i + 1, i - W, i + W, i - W - 1, i - W + 1, i + W - 1, i + W + 1].some(open));
  for (const i of bare) cells[i] = '.';

  /** A way cut from room `r` through inner wall (none on the hull's edge, none of the body's but the door) to a reached room. */
  function carve(r: number): boolean {
    const edge = (i: number): boolean => [i - 1, i + 1, i - W, i + W, i - W - 1, i - W + 1, i + W - 1, i + W + 1].some((j) => (cells[j] ?? '.') === '.');
    const prev = new Int32Array(W * H).fill(-2), queue: number[] = [];
    for (let i = 0; i < W * H; i++) if (cells[i] === '_' && roomOf[i] === r) { prev[i] = -1; queue.push(i); }
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q] as number;
      for (const j of [i - 1, i + 1, i - W, i + W]) {
        if (j < 0 || j >= W * H || prev[j] !== -2) continue;
        const f = fl(j);
        if (f >= 0 && f !== r && reached.has(f) && cells[i] === '#') {
          cells[i] = 'D';
          for (let k = prev[i] as number; k >= 0 && cells[k] === '#'; k = prev[k] as number) { cells[k] = '_'; roomOf[k] = r; }
          return true;
        }
        if (cells[j] !== '#' || edge(j) || (body[j] && cells[i] === '#')) continue;
        if (body[j] && cells[i] !== '_') continue;
        prev[j] = i; queue.push(j);
      }
    }
    return false;
  }
}

/** How many rooms deep a walk through `rooms` (tile lists on a grid `W` wide, a wall tile between neighbours) goes, from those holding `sources`. */
function chain(rooms: readonly (readonly number[])[], sources: readonly number[], W: number): number {
  const src = new Set(sources), of = new Map<number, number>();
  rooms.forEach((r, k) => r.forEach((i) => of.set(i, k)));
  const depth: number[] = rooms.map((r) => (r.some((i) => src.has(i)) ? 1 : 0)), q = depth.flatMap((d, k) => (d ? [k] : []));
  for (let n = 0; n < q.length; n++) {
    const k = q[n] as number;
    for (const i of rooms[k] as number[]) for (const d of [1, -1, W, -W]) {
      const o = of.get(i + 2 * d);
      if (o !== undefined && !of.has(i + d) && depth[o] === 0) { depth[o] = (depth[k] as number) + 1; q.push(o); }
    }
  }
  return Math.max(0, ...depth);
}
