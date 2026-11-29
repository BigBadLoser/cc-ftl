/**
 * A free stretch of hull floor cut into compartments (PROTOTYPE, #581): while a part is bigger than `MAX` tiles, the
 * shortest straight wall (a column or a row of it) that splits it into parts of at least `MIN` each, the evener split
 * between equals. The walls are straight; the compartments keep the stretch's outline, not rectangles.
 */

/** Floor tiles past which a compartment is split, and the least a split may leave a part. */
const MAX = 80, MIN = 20;

/** `piece` (tile indices on a grid `W` wide, 4-connected) cut into compartments: their tiles, and the tiles that become wall. */
export function compartments(piece: readonly number[], W: number): { rooms: number[][]; walls: number[] } {
  const rooms: number[][] = [], walls: number[] = [], todo = [[...piece]];
  while (todo.length > 0) {
    const part = todo.pop() as number[];
    const cut = part.length > MAX ? bestCut(part, W) : null;
    if (!cut) { rooms.push(part); continue; }
    walls.push(...cut.line);
    todo.push(...cut.parts);
  }
  return { rooms, walls };
}

/** The shortest straight cut through `part` that leaves only parts of `MIN` or more (null: none does). */
function bestCut(part: readonly number[], W: number): { line: number[]; parts: number[][] } | null {
  const xs = part.map((i) => i % W), ys = part.map((i) => (i - (i % W)) / W);
  let best: { line: number[]; parts: number[][]; score: number } | null = null;
  for (const [axis, lo, hi] of [[0, Math.min(...xs), Math.max(...xs)], [1, Math.min(...ys), Math.max(...ys)]] as const) {
    for (let c = lo + 2; c <= hi - 2; c++) {
      const line = part.filter((_, k) => (axis === 0 ? xs[k] : ys[k]) === c);
      if (line.length === 0) continue;
      const on = new Set(line), split = parts(part.filter((i) => !on.has(i)), W);
      if (split.length < 2 || split.some((p) => p.length < MIN)) continue;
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
