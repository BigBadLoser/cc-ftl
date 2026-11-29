/**
 * Research pace (DESIGN.md "Core loop direction", Research pace; issue #380). `ResearchDef.work` is ticks at workSpeed 1 (20 per second, one researcher
 * at one lab); science adds 5% a level and every extra worker at a lab module adds its own. Targets at 1x for one unskilled researcher: tier 2
 * (Mk II) about 35-40 minutes, tier 3 (Mk III) about 1.75 hours. Smaller projects are sized from the Mk II one by their old relative sizes.
 */
export const TICKS_PER_MINUTE = 20 * 60;
export const MK2_WORK = Math.round(37.5 * TICKS_PER_MINUTE);
export const MK3_WORK = Math.round(105 * TICKS_PER_MINUTE);
/** Work for a project a `share` of a Mk II project's size. */
export const sized = (share: number): number => Math.round(MK2_WORK * share);
