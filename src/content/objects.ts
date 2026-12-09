// Map-object design values. Pure data, no DOM.
import { TUNING } from './tuning';

/** World units per placement cell. */
export const OBJECT_CELL = 640;
/** Fraction of placement cells (except the origin) that hold an object. */
export const OBJECT_CHANCE = 0.75;

/** Kind weights inside an occupied cell, in roll order. */
export interface ObjectWeights {
  blocker: number;
  shrine: number;
  thicket?: number;
  ice?: number;
  vent?: number;
}

export const OBJECT_WEIGHTS: ObjectWeights = { blocker: 0.45, vent: 0.25, shrine: 0.3 };

/** Probability that a blocker cell holds a formation of 1..10 pieces (salt 6). */
export const FORMATION_COUNTS = [0.22, 0.22, 0.18, 0.12, 0.08, 0.06, 0.04, 0.03, 0.03, 0.02];

/** Formation shape weights (salt 11); the rest are clusters. A line needs ≥ 4 pieces, a ring ≥ 6. */
export const FORMATION_SHAPES = { line: 0.3, ring: 0.25 };

/** No piece centre sits farther than this from the formation anchor. */
export const FORMATION_EXTENT = 260;

/** Edge-to-edge spacing between cluster pieces. */
export const FORMATION_GAP = { min: 40, max: 90 };

/** Edge-to-edge opening in a line's widened interior junction. */
export const WALL_GAP = 90;

/** Two opposite ring slots are left empty as entrances. */
export const RING_GAP_SLOTS = 2;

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
  { id: 'tree', file: 'assets/objects/wood-tree.webp', radius: 34, drawHeight: 120, anchorY: 0.88 },
  { id: 'stone', file: 'assets/objects/wood-stone.webp', radius: 24, drawHeight: 120, anchorY: 0.94 },
  { id: 'log', file: 'assets/objects/wood-log.webp', radius: 40, drawHeight: 85, anchorY: 0.82 },
  { id: 'frost-statue', file: 'assets/objects/frost-statue.webp', radius: 26, drawHeight: 130, anchorY: 0.94 },
  { id: 'frost-obelisk', file: 'assets/objects/frost-obelisk.webp', radius: 26, drawHeight: 160, anchorY: 0.94 },
  { id: 'frost-crystal', file: 'assets/objects/frost-crystal.webp', radius: 24, drawHeight: 125, anchorY: 0.92 },
] as const;

/**
 * District themes: each picks its blockers from `pieces` (indexes into BLOCKER_STYLES), the first
 * being the signature landmark that appears `signature` of the time.
 */
export interface DistrictTheme {
  id: string;
  pieces: readonly number[];
}

export const DISTRICT_THEMES: readonly DistrictTheme[] = [
  { id: 'cathedral', pieces: [0, 4, 5, 6] },
  { id: 'graveyard', pieces: [1, 7, 8] },
  { id: 'forge', pieces: [2, 9, 10] },
  { id: 'ossuary', pieces: [3, 11, 12] },
];
export const DISTRICT_SIGNATURE = 0.5;

/** The Whisperwood's districts: a grove of trees and a stone circle. */
export const WHISPER_DISTRICT_THEMES: readonly DistrictTheme[] = [
  { id: 'grove', pieces: [13, 15, 14] },
  { id: 'circle', pieces: [14, 13, 15] },
];

/** The Frostveil's districts: a glacier of statues and a shrine field of obelisks. */
export const FROST_DISTRICT_THEMES: readonly DistrictTheme[] = [
  { id: 'glacier', pieces: [16, 17, 18] },
  { id: 'shrine-field', pieces: [17, 16, 18] },
];

/** A thorn thicket: ground art that slows bodies, never blocks them. */
export const THICKET = {
  radius: 70,
  drawDiameter: 160,
  files: ['assets/objects/thicket-a.webp', 'assets/objects/thicket-b.webp'],
};

/** Black ice: a flat ground patch that speeds bodies but eases the player's turns. */
export const ICE = {
  radius: 70,
  drawDiameter: 170,
  alpha: 0.75,
};

/** An Ashen Reach lava vent: a ground trap that telegraphs, then burns everyone standing on it. */
export const VENT = {
  radius: 62,
  drawDiameter: 150,
  period: 6,
  telegraph: 1.0,
};

/** A shrine charges while the player stands in it, then grants one timed stat buff. */
export const SHRINE = {
  radius: 70,
  charge: 3,
  drain: 1,
  buffTime: TUNING.shrine.buffTime,
  drawHeight: 70,
  buffs: { fury: TUNING.shrine.fury, haste: TUNING.shrine.haste, swift: TUNING.shrine.swift },
};
