import type { Rng } from '../../rng';
import type { BladeCombo, BladeKind, BladeSpec } from '../outlineRecipe';
import type { RoomSpec } from '../plan';
import type { RoomRole } from '../types';
import { bladeRooms } from './bladeRooms';
import { bladeShape, inPoly, mockBody, noseShape, type Poly } from './bladeShapes';

/**
 * Raider blades (PROTOTYPE, #581): hull added along the body's sides once its rooms are cut, as on the approved mock
 * sheet. The blades are drawn from the palette (bladeShapes.ts), placed at the body's sides and mirrored; the hull rules
 * hold by an opening (every part at least three wide, so a wall a tile thick round floor), and what the opening cuts off
 * the body goes. The blade floor is cut into rooms (bladeRooms.ts), the ship's guns among them. Nothing stands just
 * astern of the engines (their exhaust).
 */

export interface Bladed { rows: string[]; roomOf: Int16Array; width: number; height: number; roles: RoomRole[]; specs: (RoomSpec | undefined)[] }

/** Tiles astern of the engines kept clear for their exhaust. */
const EXHAUST = 4;
/**
 * The mock's roots (raider_kit_v18): the fore blade's this far past the nose, the aft blade's this far ahead of the body's
 * end (its drive block DRIVE beyond); a horn amidships, at its own scale.
 */
const ROOT = { fore: 8, aft: 10 }, DRIVE = 5, HORN = 0.9;

/** The tallest sliver of space between a blade and the body that is closed (two tiles). */
const CLOSE = 2;

/** How far past the beam the hull before an airlock may stand and be flattened to it (else its blades block it). */
const FLAT = 4;

const N8: readonly (readonly [number, number])[] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];

type Body = { rows: string[]; roomOf: Int16Array; width: number; height: number };

/**
 * The blades of one of the spec's combos (drawn by `rng`) added to body `s`. With `budget` (the tiles the ship's engines
 * carry), a combo whose hull comes out bigger gives way to another drawn in turn, the smallest of them where none fits.
 */
export function addBlades(
  rng: Rng, spec: BladeSpec, s: Body, axis: number,
  roles0: readonly RoomRole[], specs0: readonly (RoomSpec | undefined)[], guns: readonly RoomSpec[], budget = Infinity,
): Bladed {
  const left = [...spec.combos];
  let best: Drawn | undefined;
  const rank = (d: Drawn): number => (d.area > budget ? 1 : 0);
  while (left.length > 0) {
    const combo = rng.pick(left), d = drawBlades(combo, s, axis, roles0);
    left.splice(left.indexOf(combo), 1);
    if (!best || rank(d) < rank(best) || (rank(d) === rank(best) && d.area < best.area)) best = d;
    if (rank(d) === 0) { best = d; break; }
  }
  return finish(best as Drawn, roles0, specs0, guns);
}

interface Drawn { cells: string[]; roomOf: Int16Array; body: Uint8Array; keep: Uint8Array; W: number; H: number; A: number; area: number }

/** A combo's blades drawn round the body: the grid grown to hold them and what of them stays (`keep`, the body's tiles too). */
function drawBlades(combo: BladeCombo, s: Body, axis: number, roles0: readonly RoomRole[]): Drawn {
  const { fore, aft, lead, horn, nose, n: mn, L: mL, h: mh } = combo;
  // The body: its columns, and its half-beam at each.
  const body0 = (x: number, y: number): boolean => (s.rows[y]?.[x] ?? '.') !== '.';
  const cols = Array.from({ length: s.width }, (_, x) => { let t = -1; for (let y = 0; y < s.height; y++) if (body0(x, y)) t = Math.max(t, Math.abs(y - axis)); return t; });
  const bx0 = cols.findIndex((t) => t >= 0), bx1 = cols.length - 1 - [...cols].reverse().findIndex((t) => t >= 0);
  // The nose on the bow, at the bow's full half-beam; the ship's length from its tip.
  const polys: Poly[] = [], { poly, len: nl } = noseShape(nose, Math.max(...cols.slice(bx0, bx0 + 4)) + 1), tip = bx0 - nl;
  polys.push(poly.map(([u, v]) => [tip + u, v] as const));
  // The mock's ship scaled onto this one, tip to stern (a spike nose's tip six tiles ahead of the mock's bow).
  const tipM = nose === 'spike' ? -6 : 0, sc = (bx1 - tip) / (mn + mL + DRIVE - tipM), toX = (xm: number): number => Math.min(bx1 - 1, Math.max(bx0 + 1, Math.round(tip + (xm - tipM) * sc)));
  // The mock's body as the least outline: where this body is slimmer than the mock's, hull (crawlway round the rooms) fills
  // it out to the mock's beam, so the blades root where the mock's do.
  for (const p of mockBody(nose, mn, mL, mh)) polys.push(p.map(([u, v]) => [tip + (u - tipM) * sc, v * sc] as const));
  const [fk, ak] = lead === 'fore' ? [combo.big, combo.small] : [combo.small, combo.big];
  // Each blade where the mock roots it (on the body's side there), pointing aft (+1) or fore (-1).
  // The airlocks' columns (the body's).
  let dx0 = Infinity, dx1 = -Infinity;
  for (let i = 0; i < s.width * s.height; i++) if (roles0[s.roomOf[i] ?? -1] === 'dock') { const x = i % s.width; dx0 = Math.min(dx0, x); dx1 = Math.max(dx1, x); }
  // Each blade where the mock roots it (on the body's side there), pointing aft (+1) or fore (-1).
  const place = (kind: BladeKind | null, kk: number, xm: number, dir: number): void => {
    if (!kind) return;
    const x = toX(xm), h = Math.max(cols[x] ?? 0, (mh - 1) * sc);
    for (const p of bladeShape(kind, kk, sc)) polys.push(p.map(([u, v]) => [x + dir * u, h + v] as const));
  };
  place(fore, fk, mn + ROOT.fore, -1);
  place(aft, ak, mn + mL - ROOT.aft, 1);
  if (horn) place('horn', HORN, mn + Math.floor(mL / 2), 1);
  // The grid grown to hold them, the axis kept central.
  const xs = polys.flat().map(([x]) => x), ys = polys.flat().map(([, y]) => y);
  const px = Math.max(0, Math.ceil(-Math.min(0, ...xs)) + 2), pr = Math.max(0, Math.ceil(Math.max(0, ...xs)) - s.width + 3);
  const reach = Math.ceil(Math.max(0, ...ys)) + 2, py = Math.max(0, reach - axis, reach - (s.height - 1 - axis));
  const W = s.width + px + pr, H = s.height + 2 * py, A = axis + py, at = (x: number, y: number): number => y * W + x;
  const body = new Uint8Array(W * H), roomOf = new Int16Array(W * H).fill(-1), cells = Array<string>(W * H).fill('.');
  for (let y = 0; y < s.height; y++) for (let x = 0; x < s.width; x++) {
    const i = at(x + px, y + py), c = s.rows[y]?.[x] ?? '.';
    cells[i] = c; roomOf[i] = s.roomOf[y * s.width + x] as number;
    if (c !== '.') body[i] = 1;
  }
  const inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H;
  // Kept clear astern: only the engines' exhaust.
  const forbid = new Uint8Array(W * H);
  // (Astern, only the engines' exhaust: the rows of the engine rooms at the stern wall, a row either side, EXHAUST deep.)
  const stern = bx1 + px;
  for (let y = 0; y < H; y++) {
    if (![y - 1, y, y + 1].some((yy) => roles0[roomOf[at(stern - 1, yy)] ?? -1] === 'engine' || roles0[roomOf[at(stern - 2, yy)] ?? -1] === 'engine')) continue;
    for (let x = stern; x <= stern + EXHAUST && x < W; x++) forbid[at(x, y)] = 1;
  }
  // The hull rastered at tile centres (mirrored about the axis), then opened by 3x3 with the body.
  const shape = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = at(x, y);
    if (body[i]) { shape[i] = 1; continue; }
    if (forbid[i]) continue;
    const u = x - px + 0.5, v = Math.abs(y - A) + 0.5;
    if (polys.some((p) => inPoly(u, v, p))) shape[i] = 1;
  }
  // Before the airlocks (their columns and walls), the hull past the beam there (the body's or the mock's, the wider): a
  // little (FLAT) flattened to it; more, and the blades stand before it (blocked: its dock runs out through them instead,
  // bladeRooms.ts). Either way each airlock stands on the outside.
  let blocked = false;
  const lim = (x: number): number => Math.ceil(Math.max(cols[x - px] ?? 0, mh * sc));
  for (let x = dx0 - 1 + px; x <= dx1 + 1 + px; x++) for (let y = 0; y < H; y++) if (shape[at(x, y)] && !body[at(x, y)] && Math.abs(y - A) - lim(x) > FLAT) blocked = true;
  if (!blocked) for (let x = dx0 - 1 + px; x <= dx1 + 1 + px; x++) for (let y = 0; y < H; y++) if (!body[at(x, y)] && Math.abs(y - A) > lim(x)) { shape[at(x, y)] = 0; forbid[at(x, y)] = 1; }
  // A sliver of space a tile or two tall between a blade and the body (a blade running just off its side) closed, column by
  // column, so the angled space between them keeps its line.
  for (let x = 0; x < W; x++) for (let y = 1; y < H - 1; y++) {
    if (shape[at(x, y)] || !shape[at(x, y - 1)]) continue;
    let e = y;
    while (e < H && !shape[at(x, e)]) e++;
    if (e < H && e - y <= CLOSE) for (let yy = y; yy < e; yy++) if (!forbid[at(x, yy)]) shape[at(x, yy)] = 1;
  }
  const full = (x: number, y: number): boolean => N8.every(([dx, dy]) => inside(x + dx, y + dy) && !!shape[at(x + dx, y + dy)]) && !!shape[at(x, y)];
  const open = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = at(x, y);
    if (body[i]) open[i] = 1;
    else if (shape[i] && (full(x, y) || N8.some(([dx, dy]) => inside(x + dx, y + dy) && full(x + dx, y + dy)))) open[i] = 1;
  }
  // What joins the body (4-ways) stays.
  const keep = new Uint8Array(W * H), todo: number[] = [];
  for (let i = 0; i < W * H; i++) if (body[i]) { keep[i] = 1; todo.push(i); }
  while (todo.length > 0) {
    const i = todo.pop() as number, x = i % W, y = (i - x) / W;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) {
      const j = at(nx, ny);
      if (inside(nx, ny) && open[j] && !keep[j]) { keep[j] = 1; todo.push(j); }
    }
  }
  // Space the hull closes round (a gap between stacked slabs sealed at its mouth) filled: hull, not a pocket of vacuum.
  const outside = new Uint8Array(W * H), sea: number[] = [];
  for (let i = 0; i < W * H; i++) { const x = i % W, y = (i - x) / W; if (!keep[i] && (x === 0 || y === 0 || x === W - 1 || y === H - 1)) { outside[i] = 1; sea.push(i); } }
  while (sea.length > 0) {
    const i = sea.pop() as number, x = i % W, y = (i - x) / W;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as const) if (inside(nx, ny) && !keep[at(nx, ny)] && !outside[at(nx, ny)]) { outside[at(nx, ny)] = 1; sea.push(at(nx, ny)); }
  }
  for (let i = 0; i < W * H; i++) if (!keep[i] && !outside[i]) keep[i] = 1;
  let area = 0;
  for (let i = 0; i < W * H; i++) if (keep[i]) area++;
  return { cells, roomOf, body, keep, W, H, A, area };
}

/** Lay the blade floor and walls into the drawn grid, then cut its rooms. */
function finish({ cells, roomOf, body, keep, W, H, A }: Drawn, roles0: readonly RoomRole[], specs0: readonly (RoomSpec | undefined)[], guns: readonly RoomSpec[]): Bladed {
  const at = (x: number, y: number): number => y * W + x, inside = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < W && y < H;
  // The blades' wall (beside space, 8 ways) and floor.
  const floor = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = at(x, y);
    if (!keep[i] || body[i]) continue;
    const edge = N8.some(([dx, dy]) => !inside(x + dx, y + dy) || !keep[at(x + dx, y + dy)]);
    cells[i] = '#';
    if (!edge) floor[i] = 1;
  }
  // The blade floor cut into rooms, the guns among them.
  const { roles, specs } = bladeRooms({ cells, roomOf, floor, body, W, H, A }, roles0, specs0, guns);
  const rows = Array.from({ length: H }, (_, y) => cells.slice(y * W, (y + 1) * W).join(''));
  return { rows, roomOf, width: W, height: H, roles, specs };
}
