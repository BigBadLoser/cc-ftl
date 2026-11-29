/**
 * Research pace (DESIGN.md "Core loop direction", Research pace; issue #380). `ResearchDef.work` is progress, added every tick a worker is at the lab:
 * workSpeed per tick (about 0.96), plus 5% a science level, and every extra worker at a lab module adds its own. A researcher is not at the lab all
 * the time, so the targets below are REAL minutes at 1x for one researcher on the default schedule, and `work` is derived from them with the duty.
 * Targets: tier 2 (Mk II) 37.5 minutes, tier 3 (Mk III) 105 minutes (1.75 hours). Smaller projects are sized from the Mk II one by their old relative sizes.
 */
export const TICKS_PER_MINUTE = 20 * 60;
/**
 * Progress a lone researcher makes per real tick, sleep, free hours and meals included. Measured (issue #380) with one medic, research top priority and
 * everything else off, on the default schedule (8 sleep + 2 free hours a day; a game hour is 40 real seconds): about 54% of ticks researching at about
 * 0.96 speed, so 0.565 a tick (27.6% of a 45,000 project after 20 minutes, 60.3% after 40).
 */
export const RESEARCH_DUTY = 0.565;
/** Work of a project that takes `minutes` real minutes for one researcher on the default schedule. */
export const workFor = (minutes: number): number => Math.round(minutes * TICKS_PER_MINUTE * RESEARCH_DUTY);
/** The estimate the research UI shows: real minutes one researcher on the default schedule takes for `work` (the inverse of `workFor`). */
export const researchMinutes = (work: number): number => work / (TICKS_PER_MINUTE * RESEARCH_DUTY);
export const MK2_WORK = workFor(37.5);
export const MK3_WORK = workFor(105);
/** Work for a project a `share` of a Mk II project's size. */
export const sized = (share: number): number => Math.round(MK2_WORK * share);
/** Studying a find (DESIGN.md "Research (discussion 1)"): 20 minutes for tissue, 40 for an artifact, real minutes for one researcher. */
export const STUDY_TISSUE_WORK = workFor(20);
export const STUDY_ARTIFACT_WORK = workFor(40);
