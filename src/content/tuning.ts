// Balance tuning knobs for the first pass (issue #5). Plain constant data: no
// imports, no side effects. Every knob documents its allowed range here so the
// tuning pass cannot quietly leave the agreed bounds.
export const TUNING = {
  /** XP curve base: xpForLevel(L) = round(xpBase + (L-1)*xpLinear + (L-1)^xpPow). allowed range 3–6. */
  xpBase: 3,
  /** XP curve linear term (see xpBase). allowed range 1.5–4. */
  xpLinear: 1.5,
  /** XP curve power term (see xpBase). allowed range 1.2–1.6. */
  xpPow: 1.2,
  /** Starting pickup radius in world units. allowed range 70–110. */
  magnet: 110,
  /** Offer weight of an upgrade already owned at rank >= 1 (unowned weigh 1). allowed range 1–4. */
  ownedWeight: 2,
  /** Multiplier on both rate endpoints of the phases from 180 s to 570 s. allowed range 0.7–1.0. */
  rateMul: 1.0,
  /** Multiplier on both hpMul endpoints of the phases from 180 s onward (including 600+). allowed range 0.6–1.0. */
  hpMulScale: 0.65,
  /** Molten Warden hp. allowed range 2500–5000. */
  bossHp: 2500,
} as const;
