import type { BayPart, DockSite } from './part';

/** Where a raider's cross corridor stands: about halfway along the body, where its fore and aft blades root (assembly/blades.ts). */
const JUNCTION = 0.5;

/**
 * A raider's blades (PROTOTYPE, #581): its cross corridor where the fore and aft blades meet. (Its ends are plain corridor:
 * a raider's one airlock stands astern between its engines, bladeRooms.ts.)
 */
export const BLADES: BayPart = {
  dock: ({ xBand, xS, CW, flat }: DockSite): number => {
    const want = Math.round(JUNCTION * xS), xs = [...Array(xS).keys()].filter((x) => x > xBand + 1 && x + CW + 2 < xS && flat(x));
    return xs.sort((a, b) => Math.abs(a - want) - Math.abs(b - want))[0] ?? -1;
  },
};
