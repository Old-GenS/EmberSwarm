// Balance tuning knobs (history and rationale: docs/BALANCE.md). Plain constant data: no
// imports, no side effects. Every knob documents its allowed range here so the
// tuning pass cannot quietly leave the agreed bounds.
export const TUNING = {
  /** XP curve base: xpForLevel(L) = round(xpBase + (L-1)*xpLinear + (L-1)^xpPow). allowed range 3–6. */
  xpBase: 3,
  /** XP curve linear term (see xpBase). allowed range 1.5–4. */
  xpLinear: 1.55,
  /** XP curve power term (see xpBase). allowed range 1.2–1.6. */
  xpPow: 1.2,
  /** Starting pickup radius in world units. allowed range 70–110. */
  magnet: 110,
  /** Offer weight of an upgrade already owned at rank >= 1 (unowned weigh 1). allowed range 1–4. */
  ownedWeight: 3,
  /** Multiplier on both rate endpoints of the phases from 180 s to 570 s. allowed range 0.6–1.0. */
  rateMul: 0.6,
  /** Multiplier on both hpMul endpoints of the phases from 180 s onward (including 600+). allowed range 0.6–1.0. */
  hpMulScale: 0.6,
  /** Molten Warden hp. allowed range 2500–6000. */
  bossHp: 6000,
  /** Multiplier on all damage the player takes (contact, shots, hazards, ground patches). allowed range 0.7–1.0. */
  enemyDamageMul: 0.7,
  /**
   * Per-source damage multiplier against the boss only. allowed range 0.5–2.0 each.
   * Swarm damage is unaffected.
   */
  bigTargetMul: { bolt: 0.5, shard: 1, orbit: 2, nova: 0.5, explosion: 1.0, burn: 0.5, lance: 2, meteor: 2, slash: 0.5 },
  /** Shadowblade melee knobs (issue #21). Each allowed range is enforced by review, not code. */
  shadowblade: {
    /** Shade Arc base damage. allowed range 14–26. */
    arcDamage: 14,
    /** Shade Arc base radius; rank 5 keeps its +25 over this. allowed range 95–125. */
    arcRadius: 95,
    /** Umbral Step dash cut damage. allowed range 20–45. */
    dashCutDamage: 20,
    /** Health restored per enemy killed by Shade Arc / Umbral Step. allowed range 0.5–2. */
    healPerKill: 0.5,
    /** Most health a slash kill can restore per second. allowed range 2–8. */
    healCapPerSec: 2,
    /** Shadowblade starting max health. allowed range 100–130. */
    maxHp: 100,
  },
} as const;
