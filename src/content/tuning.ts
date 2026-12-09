// Balance tuning knobs (history and rationale: docs/BALANCE.md). Plain constant data: no
// imports, no side effects. Every knob documents its allowed range here so the
// tuning pass cannot quietly leave the agreed bounds.
export const TUNING = {
  /** XP curve base: xpForLevel(L) = round(xpBase + (L-1)*xpLinear + (L-1)^xpPow). allowed range 3–6. */
  xpBase: 5,
  /** XP curve linear term (see xpBase). allowed range 1.5–4. */
  xpLinear: 2.2,
  /** XP curve power term (see xpBase). allowed range 1.2–1.6. */
  xpPow: 1.25,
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
  /** The Pale Stag hp. allowed range 2500–10000. */
  paleStagHp: 7700,
  /** The Whisperwood's own difficulty from 3:00 on (realm 2 is harder than the Ashen Reach). */
  whisperwood: {
    /** Spawn-rate multiplier on the Whisperwood phases from 180 s to 570 s. allowed range 1.0–1.4. */
    rateMul: 1.2,
    /** Enemy health multiplier on the Whisperwood phases from 180 s on. allowed range 1.0–1.6. */
    hpMul: 1.3,
  },
  /** The Frostveil's difficulty on top of the Whisperwood's, from 3:00 on (realm 3 is harder still). */
  frostveil: {
    /** Spawn-rate multiplier over the Whisperwood's, 180 s to 570 s. allowed range 1.0–1.4. */
    rateMul: 1.15,
    /** Enemy health multiplier over the Whisperwood's, from 180 s on. allowed range 1.0–1.6. */
    hpMul: 1.2,
  },
  /** The Winter's Herald hp. allowed range 3000–10000. */
  heraldHp: 6500,
  /** Speed multiplier for player and enemies standing in a Whisperwood thicket. allowed range 0.4–0.75. */
  thicketSlow: 0.55,
  /** Speed multiplier for bodies on Frostveil black ice. allowed range 1.1–1.4. */
  iceSpeedMul: 1.4,
  /** Ashen Reach lava vents. Each allowed range is enforced by review, not code. */
  vent: {
    /** Damage a vent eruption deals to the player. allowed range 8–24. */
    playerDamage: 14,
    /** Damage a vent eruption deals to each enemy standing on it. allowed range 20–80. */
    enemyDamage: 45,
  },
  /** Multiplier on all damage the player takes (contact, shots, hazards, ground patches). allowed range 0.7–1.0. */
  enemyDamageMul: 0.8,
  /** Ember Lance thrust reach in world units before the range upgrade. allowed range 280–440. */
  lanceLength: 360,
  /** Ember Lance base damage per thrust. allowed range 16–34. */
  lanceDamage: 22,
  /**
   * Per-source damage multiplier against the boss only. allowed range 0.5–2.0 each.
   * Swarm damage is unaffected.
   */
  bigTargetMul: {
    bolt: 0.5,
    shard: 1.5,
    orbit: 2,
    nova: 0.5,
    explosion: 2.0,
    burn: 0.5,
    lance: 2,
    meteor: 1.2,
    slash: 0.5,
    /** Afterimage and Crescent wave damage against the boss. allowed range 0.5–2.0. */
    shade: 1.0,
    thorns: 2.0,
    cleave: 0.5,
    ward: 0.5,
    wrath: 2.0,
    charge: 1,
    /** Lava vent eruption damage against the boss. allowed range 0.5–2.0. */
    vent: 0.5,
  },
  /** Shrine buff values. Each allowed range is enforced by review, not code. */
  shrine: {
    /** Fury shrine damage multiplier. allowed range 1.15–1.3. */
    fury: 1.3,
    /** Haste shrine cooldown multiplier (lower is faster). allowed range 0.75–0.88. */
    haste: 0.75,
    /** Swift shrine speed multiplier. allowed range 1.1–1.25. */
    swift: 1.25,
    /** Shrine buff duration in seconds. allowed range 15–30. */
    buffTime: 30,
  },
  /** Shadowblade melee knobs (issue #21). Each allowed range is enforced by review, not code. */
  shadowblade: {
    /** Movement speed in world units/s. allowed range 150–170. */
    speed: 150,
    /** Armour points (damage reduction). allowed range 0–1, integer. */
    armour: 0,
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
    maxHp: 115,
    /** Umbral Step dash cut damage × (1 + level × this). allowed range 0–0.06. */
    dashCutLevelScale: 0.005,
    /** Afterimage cut damage before the global damage multiplier. allowed range 10–30. */
    afterimageDamage: 14,
    /** Crescent wave base damage before rank and global multipliers. allowed range 6–20. */
    crescentDamage: 9,
    /** Cinder Orbit damage multiplier while Eclipse is owned. allowed range 1.2–2.0. */
    eclipseMul: 1.6,
  },
  /** Pyromancer Kindling Heat / Cinder Brand knobs. Each allowed range is enforced by review, not code. */
  pyromancer: {
    /** Heat per kill at level 1. allowed range 0.5–2. */
    heatPerKill: 0.5,
    /** Heat per kill × (1 + level × this). allowed range 0–0.06. */
    heatLevelScale: 0.02,
    /** Seconds of Blaze at full heat. allowed range 3–6. */
    blazeTime: 3,
    /** Multiplier on every weapon cooldown timer during Blaze (lower is faster). allowed range 0.6–0.85. */
    blazeCooldownMul: 0.85,
    /** Extra damage taken by branded foes per Cinder Brand rank. allowed range 0.05–0.4 each, increasing. */
    brandBonus: [0.05, 0.1, 0.15],
  },
  /** Warden tank knobs. Each allowed range is enforced by review, not code. */
  warden: {
    /** Movement speed in world units/s. allowed range 110–135. */
    speed: 120,
    /** Starting max health. allowed range 150–220. */
    maxHp: 170,
    /** Armour points (damage reduction). allowed range 1–3, integer. */
    armour: 3,
    /** Sunsteel Cleave base damage. allowed range 18–40. */
    cleaveDamage: 30,
    /** Sunsteel Cleave radius in world units. allowed range 95–140. */
    cleaveRadius: 115,
    /** Sunsteel Cleave cooldown in seconds. allowed range 1.0–1.6. */
    cleaveCooldown: 1.3,
    /** Sun Ward scorch damage per tick. allowed range 5–14. */
    wardDamage: 8,
    /** Wrath gained per point of damage taken, after armour. allowed range 0.6–1.6. */
    wrathPerDamage: 1.0,
    /** Wrath shockwave damage. allowed range 40–90. */
    wrathDamage: 90,
    /** Shield Charge contact damage. allowed range 15–40. */
    chargeDamage: 40,
  },
} as const;
