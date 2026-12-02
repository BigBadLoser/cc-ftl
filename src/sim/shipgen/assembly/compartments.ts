/**
 * A free stretch of hull floor cut into compartments (PROTOTYPE, #581): while a part is bigger than `MAX` tiles, the
 * shortest straight wall (a column or a row of it) that splits it into parts of at least `MIN` each, the evener split
 * between equals. The walls are straight; the compartments keep the stretch's outline, not rectangles.
 */

/** Floor tiles past which a compartment is split, and the least a split may leave a part. */
const MAX = 140, MIN = 30;

/** `piece` (tile indices on a grid `W` wide, 4-connected) cut into compartments past `max` tiles, none under `min`: their tiles, and the tiles that become wall. */
export function compartments(piece: readonly number[], W: number, max = MAX, min = MIN): { rooms: number[][]; walls: number[] } {
  const rooms: number[][] = [], walls: number[] = [], todo = [[...piece]];
  while (todo.length > 0) {
    const part = todo.pop() as number[];
    const cut = part.length > max ? bestCut(part, W, min) : null;
    if (!cut) { rooms.push(part); continue; }
    walls.push(...cut.line);
    todo.push(...cut.parts);
  }
  return { rooms, walls };
}

/** The shortest straight cut through `part` that leaves only parts of `MIN` or more (null: none does). */
function bestCut(part: readonly number[], W: number, min: number): { line: number[]; parts: number[][] } | null {
  const xs = part.map((i) => i % W), ys = part.map((i) => (i - (i % W)) / W);
  let best: { line: number[]; parts: number[][]; score: number } | null = null;
  const thinNow = thin(part, W).length;
  for (const [axis, lo, hi] of [[0, Math.min(...xs), Math.max(...xs)], [1, Math.min(...ys), Math.max(...ys)]] as const) {
    for (let c = lo + 2; c <= hi - 2; c++) {
      const line = part.filter((_, k) => (axis === 0 ? xs[k] : ys[k]) === c);
      if (line.length === 0) continue;
      const on = new Set(line), split = parts(part.filter((i) => !on.has(i)), W);
      if (split.length < 2 || split.some((p) => p.length < min)) continue;
      // (Never a cut that leaves a strip a tile wide.)
      if (split.reduce((t, p) => t + thin(p, W).length, 0) > thinNow) continue;
      const big = Math.max(...split.map((p) => p.length)), score = line.length * 4 + big / 4;
      if (!best || score < best.score) best = { line, parts: split, score };
    }
  }
  return best;
}

/** `tiles` split into their 4-connected parts. */
export function parts(tiles: readonly number[], W: number): number[][] {
  const left = new Set(tiles), out: number[][] = [];
  for (const t of tiles) {
    if (!left.has(t)) continue;
    const p = [t];
    left.delete(t);
    for (let n = 0; n < p.length; n++) {
      const i = p[n] as number, x = i % W;
      for (const j of [x + 1 < W ? i + 1 : -1, x > 0 ? i - 1 : -1, i + W, i - W]) if (left.has(j)) { left.delete(j); p.push(j); }
    }
    out.push(p);
  }
  return out;
}

/** The tiles of `tiles` in no 2x2 block of them: a strip a tile wide. */
export function thin(tiles: readonly number[], W: number): number[] {
  const has = new Set(tiles);
  const block = (i: number): boolean => i % W < W - 1 && has.has(i) && has.has(i + 1) && has.has(i + W) && has.has(i + W + 1);
  return tiles.filter((i) => ![i, i - 1, i - W, i - W - 1].some((c) => (c % W) !== W - 1 && block(c)));
}

/**
 * Room `set` (in `piece`, a grid `W` wide) given the floor round it that would be no room: beyond the wall a tile thick
 * round it, scraps under `scrap` tiles and strips a tile wide that touch it (followed out to their ends), and any of
 * that wall left standing alone in it.
 */
export function swallow(set: Set<number>, piece: readonly number[], W: number, scrap: number): void {
  const inPiece = new Set(piece);
  const ring = (): number[] => [...set].flatMap((i) => [i - 1, i + 1, i - W, i + W, i - W - 1, i - W + 1, i + W - 1, i + W + 1]).filter((j) => inPiece.has(j) && !set.has(j));
  for (let pass = 0; pass < 3; pass++) {
    const wall = new Set(ring());
    const left = piece.filter((i) => !set.has(i) && !wall.has(i)), strip = new Set(thin(left, W));
    const take = (i: number): void => { set.add(i); for (const j of [i - 1, i + 1, i - W, i + W]) if (wall.has(j)) set.add(j); };
    const touches = (i: number): boolean => [i - 1, i + 1, i - W, i + W].some((j) => set.has(j) || (wall.has(j) && [j - 1, j + 1, j - W, j + W].some((k) => set.has(k))));
    for (const p of parts(left, W)) if (p.length < scrap && p.some(touches)) p.forEach(take);
    for (let grew = true; grew;) { grew = false; for (const i of strip) if (!set.has(i) && touches(i)) { take(i); grew = true; } }
    for (const j of ring()) if ([j - 1, j + 1, j - W, j + W].filter((k) => set.has(k)).length >= 3) set.add(j);
  }
}
