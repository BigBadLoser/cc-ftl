import { describe, expect, it } from 'vitest';
import { content } from '../content';
import { homeShip } from '../sim/combat/shipQuery';
import { newGame } from '../sim/newGame';
import { buildResearch } from './researchSnapshot';
import { layoutResearch } from '../ui/researchLayout';
import type { SimEvent } from '../sim/events';
import { run } from '../../test/support/run';
import { researchLabWorld } from '../../test/support/fixtures/researchLab';

const ids = (sim: ReturnType<typeof newGame>): string[] => buildResearch(sim).nodes.map((n) => n.id);

describe('research snapshot: hidden projects and studies', () => {
  it('a new game shows no Mk III project, no revealed-only drone and no study', () => {
    const sim = newGame(3, content);
    const nodes = ids(sim);
    expect(nodes).toContain('research.reactor.mk2');
    expect(nodes.filter((n) => /mk3|medic|study/.test(n))).toEqual([]);
    const r = buildResearch(sim);
    const layout = layoutResearch(r.nodes, r.bands);
    expect(layout.bands.map((b) => b.id)).not.toContain('discoveries');
    expect(layout.links.every((l) => nodes.includes(l.from) && nodes.includes(l.to))).toBe(true);
  });

  it('discovering a find shows its study (marked as one); revealing shows the hidden projects', () => {
    const sim = newGame(3, content);
    sim.story.discovered.push('item.artifact');
    const study = buildResearch(sim).nodes.find((n) => n.id === 'research.study.artifact');
    expect(study?.find).toBe('item.artifact');
    expect(study?.status).toBe('open');
    expect(study?.seconds).toBe(40 * 60);
    expect(ids(sim)).not.toContain('research.reactor.mk3');
    sim.story.revealed.push('research.reactor.mk3');
    expect(ids(sim)).toContain('research.reactor.mk3');
    expect(buildResearch(sim).ship).toBe(homeShip(sim));
  });
});

const rejects = (events: SimEvent[]): string[] => events.flatMap((e) => (e.type === 'command.rejected' ? [e.reason] : []));

describe('research snapshot with no research module', () => {
  it('carries the sim\'s refusal on each open project, and the sim refuses the same way', () => {
    const { sim, ship } = researchLabWorld(3, 'r.none', 0);
    const rs = buildResearch(sim);
    expect(rs.labs).toBe(0);
    const open = rs.nodes.filter((n) => n.project && n.status === 'open');
    expect(open.length).toBeGreaterThan(0);
    for (const n of open) expect(n.blocker).toBe('noLab');
    run(sim, 1);
    sim.enqueue({ type: 'research.queue', ship, project: open[0]!.id });
    expect(rejects(run(sim, 1))).toEqual(['noLab']);
  });
});
