/** Weapon content types: what a weapon is and the typed results of its impact (moved out of registry.ts, which re-exports them). */

/** One typed result of a weapon impact. All are applied by combat/effects.ts. */
export type Effect =
  /** Wall/door integrity loss on the impact tile; `radius` tiles around it take `amount * falloff`. */
  | { type: 'hullDamage'; amount: number; radius?: number; falloff?: number }
  | { type: 'moduleDamage'; amount: number; radius?: number }
  | { type: 'crewDamage'; amount: number; radius?: number }
  /** Sets fire on floor tiles in the plus shape (radius 1) or just the impact tile (0). */
  | { type: 'ignite'; radius?: number }
  /** Disables the module on the impact tile. `ifNoDrain`: only when no shield layer was drained by this hit. */
  | { type: 'ionDisable'; seconds: number; ifNoDrain?: boolean }
  | { type: 'shieldDrain'; layers: number }
  /**
   * EMP burst: ion-disables every module and stuns every ion-vulnerable crew member (SpeciesDef.ionStunSec) within
   * `radius` tiles. No weapon uses it yet; it is the hook for EMP warheads and, later, combat drones.
   */
  | { type: 'emp'; seconds: number; radius: number }
  /**
   * Lightning from the module on the impact tile into the crew near it: the `targets` nearest (default 3) living crew within `radius` tiles take
   * `amount` hp (armour counts) and ion-vulnerable ones are stunned. No module on the tile, no arc. `ifNoDrain`: only when no shield layer was drained.
   */
  | { type: 'arc'; amount: number; radius: number; targets?: number; ifNoDrain?: boolean };

/** How a shot looks (render only; the sim never reads it). Any weapon may carry it; an upgrade's weapon patch overlays it. */
export interface ShotLook {
  /** Tint of the bolt sprite, trail and muzzle burst (0xRRGGBB). Absent = the weapon's own colour. */
  tint?: number;
  /** Scale of the impact explosion and its sparks (1 = a plain hit). */
  blast?: number;
  /** Trail density multiplier (1 = plain). */
  trail?: number;
}

/** A weapon: how it charges, flies and what it does. Power draw is on the carrying ModuleDef. */
export interface WeaponDef {
  name: string;
  /** One-line name for the combat HUD's weapon cards ("Missiles"); the module's own name is the tooltip. Defaults to the module name. */
  shortName?: string;
  /** Render asset id of the projectile. */
  projectileAsset: string;
  /** Shots per volley. */
  shots: number;
  /** Seconds between shots of one volley. */
  shotDelaySec: number;
  /** Seconds to charge at operator skill 0. */
  chargeSec: number;
  /** Projectile speed in sector tiles per second. */
  speed: number;
  /** Aim error sigma in tiles at operator skill 0. */
  spread: number;
  /** Item consumed per shot (per volley with `ammoPerVolley`). */
  ammo?: string;
  /** Units of `ammo` one shot (or one volley with `ammoPerVolley`) spends. Default 1 (a nuclear warhead spends 2 missiles). */
  ammoPerShot?: number;
  /** The ammo is spent once per volley, not per shot (flak: one scrap for the whole spread). */
  ammoPerVolley?: true;
  /** Extra aim error sigma, tiles per tile of range (flak scatters at distance). */
  spreadPerTile?: number;
  /** Point defence may shoot it down. */
  interceptable?: boolean;
  /** Can be aimed at (and hurts) shuttles. Weapons without it never fire at a shuttle. */
  antiVehicle?: boolean;
  /** Shield rule: a shot is blocked when layers > pierce (and `bypass` is off), removing `damage` layers. `bypass` skips shields entirely. */
  shield: { damage: number; pierce: number; bypass?: boolean };
  /** Heat the firing ship gains per volley (combat/heat.ts). */
  heat: number;
  /** Render hints for the shot (see `ShotLook`). */
  look?: ShotLook;
  /** Applied (in order) when the shot lands on the hull. */
  effects: Effect[];
}
