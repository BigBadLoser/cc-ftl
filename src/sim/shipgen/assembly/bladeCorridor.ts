/**
 * A blade's corridor (PROTOTYPE, #581): from where the blade meets a corridor (`sources`, across one wall) out along its
 * middle toward its tip, three wide, as far as the blade stays wide enough for rooms beside it; past that the blade's
 * compartments are walked through. The path keeps to the blade's widest line (a step costs more the nearer the hull).
 */

/** The least half-width (tiles to the blade's edge, 8 ways) along which the corridor runs: rooms fit beside it. */
const WIDE = 4;
/** The fewest tiles a corridor worth cutting runs. */
const SHORTEST = 4;

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const N8 = [...N4, [1, 1], [-1, -1], [1, -1], [-1, 1]] as const;

/** The corridor's tiles in `piece` (a grid `W` wide), from `sources` toward `tip`; none where the blade is too narrow. */
export function bladeCorridor(piece: readonly number[], W: number, sources: readonly number[], tip: number): number[] {
  const inPiece = new Set(piece), step = (i: number, dx: number, dy: number): number => ((i % W) + dx >= 0 && (i % W) + dx < W ? i + dx + dy * W : -1);
  // Half-width: tiles to the nearest tile off the piece, 8 ways.
  const half = new Map<number, number>(), q: number[] = [];
  for (const i of piece) if (N8.some(([dx, dy]) => !inPiece.has(step(i, dx, dy)))) { half.set(i, 1); q.push(i); }
  for (let n = 0; n < q.length; n++) {
    const i = q[n] as number;
    for (const [dx, dy] of N8) { const j = step(i, dx, dy); if (inPiece.has(j) && !half.has(j)) { half.set(j, (half.get(i) as number) + 1); q.push(j); } }
  }
  // The cheapest way from the sources to the tip, a step dearer the nearer the hull (a simple bucketed Dijkstra).
  const cost = new Map<number, number>(), from = new Map<number, number>(), open: number[][] = [];
  const push = (i: number, c: number, p: number): void => { if ((cost.get(i) ?? Infinity) <= c) return; cost.set(i, c); from.set(i, p); (open[c] ??= []).push(i); };
  for (const s of sources) if (inPiece.has(s)) push(s, 0, -1);
  for (let c = 0; c < open.length && (cost.get(tip) ?? Infinity) > c; c++) for (const i of open[c] ?? []) {
    if (cost.get(i) !== c) continue;
    for (const [dx, dy] of N4) { const j = step(i, dx, dy); if (inPiece.has(j)) push(j, c + 1 + Math.round(8 / (half.get(j) as number)), i); }
  }
  if (!cost.has(tip)) return [];
  const path: number[] = [];
  for (let i = tip; i >= 0; i = from.get(i) as number) path.unshift(i);
  // From the root out (in from the blade's edge there to where it is wide enough), while the blade stays wide enough;
  // three wide about it.
  const run: number[] = [];
  let wide = false;
  for (const i of path) {
    const ok = (half.get(i) as number) >= WIDE;
    if (wide && !ok) break;
    wide ||= ok; run.push(i);
  }
  if (!wide) return [];
  if (run.length < SHORTEST) return [];
  const out = new Set<number>();
  for (const i of run) for (const [dx, dy] of [[0, 0], ...N8] as const) { const j = step(i, dx, dy); if (inPiece.has(j)) out.add(j); }
  return [...out];
}
