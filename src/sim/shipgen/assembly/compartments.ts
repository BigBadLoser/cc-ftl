/**
 * A free stretch of hull floor cut into compartments that follow its outline (PROTOTYPE, #581): seeds spread through it
 * by walking distance (the first its farthest tile from `start`, each next the tile farthest from those before), every
 * tile to its nearest seed by walking, and a wall where two meet. The walls cut across the stretch's line, not into
 * rectangles.
 */

/** Floor tiles a compartment is cut to (about). */
export const COMPARTMENT = 30;

const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const N8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]] as const;

/**
 * `piece` (tile indices on a grid `W` wide, 4-connected) cut into compartments of about `size` tiles, seeded first at its
 * farthest tile from `start`: the compartments' tiles, and the tiles that become wall between them.
 */
export function compartments(piece: readonly number[], W: number, start: number, size = COMPARTMENT): { rooms: number[][]; walls: number[] } {
  const inPiece = new Set(piece), k = Math.max(1, Math.round(piece.length / size));
  // Walking distance through the piece from a set of sources.
  const walk = (from: readonly number[]): Map<number, number> => {
    const d = new Map<number, number>(from.map((i) => [i, 0])), q = [...from];
    for (let n = 0; n < q.length; n++) {
      const i = q[n] as number, x = i % W;
      for (const [dx, dy] of N4) {
        const j = i + dx + dy * W;
        if (Math.abs((j % W) - x) > 1 || !inPiece.has(j) || d.has(j)) continue;
        d.set(j, (d.get(i) as number) + 1); q.push(j);
      }
    }
    return d;
  };
  const farthest = (d: Map<number, number>): number => [...d].reduce((b, e) => (e[1] > b[1] ? e : b), [start, -1])[0];
  const seeds = [farthest(walk([start]))];
  while (seeds.length < k) seeds.push(farthest(walk(seeds)));
  // Each tile to its nearest seed (a wavefront from all at once).
  const label = new Map<number, number>(seeds.map((s, i) => [s, i])), q = [...seeds];
  for (let n = 0; n < q.length; n++) {
    const i = q[n] as number, x = i % W;
    for (const [dx, dy] of N4) {
      const j = i + dx + dy * W;
      if (Math.abs((j % W) - x) > 1 || !inPiece.has(j) || label.has(j)) continue;
      label.set(j, label.get(i) as number); q.push(j);
    }
  }
  // A wall on the later compartment's side wherever two touch (8 ways, so no floor meets across a corner).
  const walls = piece.filter((i) => N8.some(([dx, dy]) => { const l = label.get(i + dx + dy * W); return l !== undefined && l < (label.get(i) as number); }));
  const wall = new Set(walls);
  const rooms = seeds.map((_, s) => piece.filter((i) => label.get(i) === s && !wall.has(i)));
  return { rooms: rooms.filter((r) => r.length > 0), walls };
}
