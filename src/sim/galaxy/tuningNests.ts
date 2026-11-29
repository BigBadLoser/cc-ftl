/** Tuning of the rogue AI's nests on the coarse tick (nests.ts, #630). */

/** At most this many claimed or standing nests in one sector (generated ones count too). */
export const NEST_CAP = 2;
/** Claims a coarse tick makes at most, galaxy-wide (the simulated area). */
export const SCOUTS_PER_TICK = 2;
/** Chance a candidate wreck draws a scout on a tick, before the cap and the fit. */
export const CLAIM_CHANCE = 0.3;
/** Hulls a tick plans at most to see whether the template fits (each plan costs a hull generation, about 50 ms; memoised after). */
export const FIT_TRIES = 4;
/** Share of the template's scrap a party strips per coarse tick, and parts it builds per tick. */
export const STRIP_SHARE = 0.5;
export const BUILD_PER_TICK = 2;
/** Chance per tick a claim or nest is cleared, per sector next to it (its own included) held by a faction at war with the rogue AI that fields patrols; capped. */
export const HUNT_PER_SECTOR = 0.05;
export const HUNT_MAX = 0.35;
