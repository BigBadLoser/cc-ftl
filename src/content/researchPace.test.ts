import { describe, expect, it } from 'vitest';
import { PrioritiesC } from '../sim/crew/components';
import { ResearchC } from '../sim/research/components';
import { run } from '../../test/support/sim';
import { researchLabWorld } from '../../test/support/fixtures/researchLab';
import { content } from './index';
import { RESEARCH_DUTY, TICKS_PER_MINUTE, researchMinutes, workFor } from './researchPace';

const MK2 = 'research.reactor.mk2';

describe('research pace', () => {
  it('turns minutes into work and back, with the measured duty', () => {
    expect(workFor(37.5)).toBe(Math.round(37.5 * TICKS_PER_MINUTE * RESEARCH_DUTY));
    expect(researchMinutes(workFor(37.5))).toBeCloseTo(37.5, 1);
    expect(researchMinutes(content.research[MK2]?.work ?? 0)).toBeCloseTo(37.5, 1);
    expect(researchMinutes(content.research['research.reactor.mk3']?.work ?? 0)).toBeCloseTo(105, 1);
  });

  it('a lone researcher on the default schedule is working the project within the first minutes (the 30 to 45 minute full run is in the slow file)', () => {
    const { sim, ship, researcher } = researchLabWorld(7, MK2);
    expect(sim.world.get(researcher, PrioritiesC)?.research).toBe(1);
    run(sim, 2400);
    const progress = sim.world.get(ship, ResearchC)?.progress ?? 0;
    expect(progress).toBeGreaterThan(1200); // it starts in work hours: the lab is worked most of those first two minutes
    expect(progress).toBeLessThan(2400 * 1.3);
  });
});
