import type { BladeSpec, OutlineRecipe, Profile } from '../../sim';

/**
 * Raider clan outline recipes (SHIPGEN_V4, "Ship recipes and layout parts"). PROTOTYPE (#581). Small, fast boarders built
 * for the job, not taken from anyone: drives large for the hull, bunks for a big crew, a shuttle bay for the boarding
 * party, guns forward.
 */
const RAIDER: readonly Profile[] = [
  // A wide blunt body: its nose and blades are drawn onto it once its rooms are cut (BLADES).
  { id: 'raider.body', nose: { style: 'stepped', len: [3, 4], front: [5, 6] }, sections: [{ len: [14, 18], half: [10, 11] }], stern: { kind: 'bank', len: [3, 4], out: [0, 0] } },
];

/** The ships of the approved mock sheet (raider_kit_v18), one a raider: its blades, nose and proportions. */
const BLADES: BladeSpec = {
  combos: [
    { fore: null, aft: 'slab2', lead: 'aft', horn: false, nose: 'taper', n: 10, L: 16, h: 10, big: 0.9, small: 1.0 },
    { fore: 'claw', aft: 'slab', lead: 'aft', horn: false, nose: 'taper', n: 8, L: 18, h: 10, big: 1.0, small: 0.85 },
    { fore: 'slab2', aft: null, lead: 'fore', horn: false, nose: 'ram', n: 6, L: 18, h: 10, big: 0.9, small: 1.0 },
    { fore: null, aft: 'spikes2', lead: 'aft', horn: false, nose: 'taper', n: 10, L: 16, h: 10, big: 0.9, small: 1.0 },
    { fore: 'claw', aft: 'slab2', lead: 'aft', horn: true, nose: 'taper', n: 12, L: 22, h: 13, big: 1.2, small: 1.0 },
    { fore: 'claw2', aft: 'spikes3', lead: 'aft', horn: false, nose: 'taper', n: 14, L: 22, h: 13, big: 1.0, small: 1.0 },
    { fore: 'kink', aft: 'slab', lead: 'fore', horn: false, nose: 'spike', n: 6, L: 26, h: 13, big: 1.1, small: 0.9 },
    { fore: 'spikes2', aft: 'slabPlain', lead: 'fore', horn: true, nose: 'point', n: 6, L: 26, h: 13, big: 1.1, small: 0.85 },
    { fore: 'claw', aft: 'slab3', lead: 'aft', horn: true, nose: 'taper', n: 16, L: 28, h: 16, big: 1.3, small: 1.1 },
    { fore: 'claw2', aft: 'spikes3', lead: 'aft', horn: true, nose: 'taper', n: 16, L: 28, h: 16, big: 1.3, small: 1.1 },
    { fore: 'slab3', aft: 'kink', lead: 'fore', horn: false, nose: 'ram', n: 6, L: 30, h: 16, big: 1.3, small: 1.0 },
  ],
  guns: true,
};

export const raiderOutline = {
  raider: { family: 'raider', profiles: RAIDER, maxBeam: 29, bays: 1, gunPairs: true, blades: BLADES, crew: { sleep: 'cabins' }, layout: { kind: 'bays', blades: true, program: { pd: false, least: 64 } } },
} satisfies Record<string, OutlineRecipe>;
