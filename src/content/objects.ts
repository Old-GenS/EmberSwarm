// Map-object design values. Pure data, no DOM.

/** World units per placement cell. */
export const OBJECT_CELL = 640;
/** Fraction of placement cells (except the origin) that hold an object. */
export const OBJECT_CHANCE = 0.75;

/** Kind weights inside an occupied cell, in roll order. */
export const OBJECT_WEIGHTS = { blocker: 0.45, reliquary: 0.35, shrine: 0.2 };

/** A blocker cell holds one blocker, or two spaced this far apart in a hashed direction. */
export const BLOCKER_GROUP = { twoChance: 0.5, spacingMin: 110, spacingMax: 150 };

/** District size (world units). Districts are centred on the start, so the run begins mid-district. */
export const DISTRICT_SIZE = 2400;

/** Blocker landmark art and collision/draw values (a blocker's `style` indexes this list). */
export const BLOCKER_STYLES = [
  { id: 'pillar', file: 'assets/objects/pillar.webp', radius: 26, drawHeight: 150, anchorY: 0.94 },
  { id: 'obelisk', file: 'assets/objects/obelisk.webp', radius: 28, drawHeight: 160, anchorY: 0.94 },
  { id: 'chimney', file: 'assets/objects/chimney.webp', radius: 40, drawHeight: 110, anchorY: 0.9 },
  { id: 'skull', file: 'assets/objects/skull.webp', radius: 44, drawHeight: 95, anchorY: 0.8 },
  { id: 'arch', file: 'assets/objects/arch.webp', radius: 30, drawHeight: 150, anchorY: 0.94 },
  { id: 'angel', file: 'assets/objects/angel.webp', radius: 28, drawHeight: 100, anchorY: 0.92 },
  { id: 'ruin', file: 'assets/objects/ruin.webp', radius: 40, drawHeight: 90, anchorY: 0.82 },
  { id: 'graves', file: 'assets/objects/graves.webp', radius: 36, drawHeight: 88, anchorY: 0.9 },
  { id: 'coffin', file: 'assets/objects/coffin.webp', radius: 38, drawHeight: 80, anchorY: 0.82 },
  { id: 'brazier', file: 'assets/objects/brazier.webp', radius: 20, drawHeight: 95, anchorY: 0.94 },
  { id: 'rubble', file: 'assets/objects/rubble.webp', radius: 40, drawHeight: 75, anchorY: 0.82 },
  { id: 'bones', file: 'assets/objects/bones.webp', radius: 36, drawHeight: 78, anchorY: 0.84 },
  { id: 'stump', file: 'assets/objects/stump.webp', radius: 30, drawHeight: 85, anchorY: 0.86 },
] as const;

/**
 * District themes: each picks its blockers from `pieces` (indexes into BLOCKER_STYLES), the first
 * being the signature landmark that appears `signature` of the time.
 */
export const DISTRICT_THEMES = [
  { id: 'cathedral', pieces: [0, 4, 5, 6] },
  { id: 'graveyard', pieces: [1, 7, 8] },
  { id: 'forge', pieces: [2, 9, 10] },
  { id: 'ossuary', pieces: [3, 11, 12] },
] as const;
export const DISTRICT_SIGNATURE = 0.5;

/** A breakable reliquary: a stationary object enemy that spills a reward when a weapon breaks it. */
export const RELIQUARY = {
  hp: 40,
  radius: 18,
  drawHeight: 48,
  rewards: { cache: 0.45, heal: 0.3, magnet: 0.25 },
  cacheGems: 5,
  cachePerLevel: 4,
  healFrac: 0.25,
};

/** A shrine charges while the player stands in it, then grants one timed stat buff. */
export const SHRINE = {
  radius: 70,
  charge: 3,
  drain: 1,
  buffTime: 30,
  drawHeight: 70,
  buffs: { fury: 1.3, haste: 0.75, swift: 1.25 },
};
