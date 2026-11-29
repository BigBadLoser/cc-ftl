import { describe, expect, it } from 'vitest';
import { ResearchC } from '../sim/research/components';
import { runSim } from '../../test/support/run';
import { researchLabWorld } from '../../test/support/fixtures/researchLab';

/** The real thing: one researcher on the default schedule works a Mk II project, in real minutes at 1x (20 ticks a second). Target 30 to 45 minutes. */
describe('research pace, played out', () => {
  it('a lone researcher finishes a Mk II project in 30 to 45 real minutes', () => {
    const { sim, ship } = researchLabWorld(7, 'research.reactor.mk2');
    const { ticks } = runSim(sim, 70 * 1200, { until: (s) => (s.world.get(ship, ResearchC)?.queue.length ?? 1) === 0 });
    const minutes = ticks / 1200;
    expect(minutes).toBeGreaterThanOrEqual(30);
    expect(minutes).toBeLessThanOrEqual(45);
  }, 900_000);
});
