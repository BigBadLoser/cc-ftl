import type { BladeKind, RaiderNose } from '../outlineRecipe';

/**
 * Raider blades (PROTOTYPE, #581): the shapes of the approved mock sheet (raider_kit_v18), as polygons in tiles. A blade
 * is drawn on the hull's upper side with its root at the origin: x runs aft (a fore blade is drawn flipped), y out from
 * the hull's side. Each shape is one or more slabs fused at the root, the last faired into the hull side.
 */

export type Pt = readonly [number, number];
export type Poly = readonly Pt[];

interface SlabOpts { notch?: boolean; fair?: number; faired?: boolean; point?: boolean }

/**
 * A slab: a straight blade at `ang` degrees off the hull's line, `len` long and `w` thick, from `o`. Its tip slants to its
 * trailing edge (a long slant to a point with `point`), a notch cut behind it (`notch`); faired, a triangle sweeps its
 * root into the hull side so it flows into it rather than standing on a square shoulder.
 */
function slab(ang: number, len: number, w: number, o: Pt, { notch = true, fair = 2, faired = true, point = false }: SlabOpts = {}): Poly[] {
  const r = (ang * Math.PI) / 180, d = [Math.cos(r), Math.sin(r)], n = [-Math.sin(r), Math.cos(r)];
  const P = (t: number, q: number): Pt => [o[0] + d[0]! * t + n[0]! * q, o[1] + d[1]! * t + n[1]! * q];
  const h = w / 2, tin = len - (point ? w * 2.4 : w * 0.9);
  const pts: Pt[] = [P(-w * 0.5, h), P(len, h), P(tin, -h)];
  if (notch && !point) {
    const a = tin - w * 0.9, b = a - w * 0.9;
    pts.push(P(a, -h), P(a, -h + w * 0.3), P(b, -h + w * 0.3), P(b, -h));
  }
  pts.push(P(-w * 0.5, -h - 4));
  const [ox, oy] = P(w * 0.6, h);
  return faired ? [pts, [[o[0] - fair * w, -1], [ox, oy], [o[0] + w * 0.5, -1]]] : [pts];
}

/** `layers` slabs fanned out from one root, each shorter and steeper than the one before, the outermost faired. */
function stack(k: number, layers: number, { ang = 8, first = 34, step = 7, spread = 15, notch = true, point = false } = {}): Poly[] {
  const w = 7 * Math.sqrt(k);
  return Array.from({ length: layers }, (_, i) =>
    slab(ang + spread * i, (first - step * i) * k, w, [-i * w * 1.4, w * 0.35], { notch: notch && i === 0, faired: i === layers - 1, point })).flat();
}

/**
 * A blade at the mock's scale `k` (its lead or trail: the length by it, the width by its root), the whole then enlarged by
 * `size` (the body's length over the mock's): a larger hull's blades the mock's shapes, not longer thinner ones.
 */
export function bladeShape(kind: BladeKind, k: number, size = 1): Poly[] {
  return mockShape(kind, k).map((p) => p.map(([x, y]) => [x * size, y * size] as const));
}

function mockShape(kind: BladeKind, k: number): Poly[] {
  const s = Math.sqrt(k);
  switch (kind) {
    case 'slab': return stack(k, 1);
    case 'slabPlain': return stack(k, 1, { notch: false });
    case 'slab2': return stack(k, 2);
    case 'slab3': return stack(k, 3);
    case 'spikes2': return stack(k, 2, { ang: 12, spread: 16, point: true });
    case 'spikes3': return stack(k, 3, { ang: 10, spread: 15, point: true });
    case 'claw': return slab(30, 22 * k, 7 * s, [0, 2.5 * s]);
    case 'claw2': return [...slab(30, 22 * k, 7 * s, [0, 2.5 * s]), ...slab(48, 15 * k, 6 * s, [-7 * s, 2.5 * s], { notch: false, faired: false })];
    case 'horn': return slab(70, 13 * k, 6 * s, [0, 2], { notch: false, fair: 1 });
    case 'kink': {
      // Out steeply, then a hard kink to run along the hull: one fused piece.
      const w = 7 * s;
      return [...slab(55, 13 * k, w, [0, w * 0.35], { notch: false }), ...slab(10, 24 * k, w, [13 * k * 0.57 - 2, 13 * k * 0.82 + w * 0.35], { faired: false })];
    }
  }
}

/** Whether a point is inside a polygon (even-odd). */
export function inPoly(x: number, y: number, p: Poly): boolean {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i] as Pt, [xj, yj] = p[j] as Pt;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/**
 * A raider's nose (the mock's), drawn onto the body's bow: its tip at x = 0, full half-beam `h` (from the axis) where it meets
 * the bow, and a block three tiles on into the body so it fuses with it. Its length in tiles with the block.
 */
export function noseShape(kind: RaiderNose, h: number): { poly: Poly; len: number } {
  const n = kind === 'taper' ? Math.round(1.3 * h) : kind === 'point' ? Math.round(1.6 * h) : kind === 'spike' ? Math.round(h) + 6 : kind === 'ram' ? 3 : 5;
  const tip: Pt[] = kind === 'taper' ? [[0, 0], [0, 3]] : kind === 'point' ? [[0, 0], [0, 2]] : kind === 'spike' ? [[0, 0], [0, 1], [6, 2]]
    : kind === 'ram' ? [[0, 0], [0, h - 3]] : [[0, 0], [0, h - 5], [2, h - 2]];
  return { poly: [...tip, [n, h], [n + 3, h], [n + 3, 0]], len: n };
}

/**
 * The mock's body (raider_kit_v18) in its own tiles, bow tip at x = 0 (a spike's six ahead): its nose to half-beam `h` over
 * `n`, the side to `n + L` with the stern's corners cut, and the drive block five tiles past it, narrower.
 */
export function mockBody(kind: RaiderNose, n: number, L: number, h: number): Poly[] {
  const nose: Pt[] = kind === 'taper' ? [[0, 0], [0, 3], [n, h]] : kind === 'ram' ? [[0, 0], [0, h - 3], [3, h]]
    : kind === 'point' ? [[0, 0], [0, 2], [n, h]] : kind === 'spike' ? [[-6, 0], [-6, 1], [0, 2], [n, h]] : [[0, 0], [0, h - 5], [2, h - 2], [5, h]];
  return [[...nose, [n + L - 4, h], [n + L, h - 3], [n + L, 0]], [[n + L - 3, 0], [n + L - 3, h - 4], [n + L + 5, h - 4], [n + L + 5, 0]]];
}
