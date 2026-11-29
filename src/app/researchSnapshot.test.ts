import { describe, expect, it } from 'vitest';
import type { SimEvent } from '../sim/events';
import { run } from '../../test/support/run';
import { researchLabWorld } from '../../test/support/fixtures/researchLab';
import { buildResearch } from './researchSnapshot';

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
