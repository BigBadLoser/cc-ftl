import { stageNest } from '../../../sim';
import { definePreset, num, oneOf } from '../types';

/**
 * `?scenario=nest` (#630): a navy battle wreck a rogue scout has just claimed, east of the ship: the scout hovers beside it and its robots float
 * across. `&stage=` starts it further on (`stripping`: the party at work, half the scrap stripped; `building`: two template parts standing;
 * `nest`: the nest raised, its garrison aboard). `&wreckSeed=` picks the hull (the first that takes the template from there).
 */
export default definePreset({
  doc: 'A rogue scout claiming a navy wreck: party floating across, stripping, building or the finished nest.',
  params: { stage: oneOf('scouted', 'stripping', 'building', 'nest'), wreckSeed: num() },
  spec: (p) => ({
    node: { warm: 10 },
    steps: [{
      // The nest's own code (not a command: the galaxy's claim and catch-up themselves), so the scenario shows what play would make.
      run: (ctx) => {
        const stage = (typeof p['stage'] === 'string' ? p['stage'] : 'scouted') as 'scouted' | 'stripping' | 'building' | 'nest';
        stageNest(ctx.sim, stage, typeof p['wreckSeed'] === 'number' ? p['wreckSeed'] : 1);
      },
    }],
  }),
});
