// Static game content: heroes, enemies, upgrades. Pure data, no DOM.
// Sizes and distances are in world units (roughly CSS px at zoom 1).

import { TUNING } from './tuning';

export interface HeroDef {
  id: string;
  name: string;
  sprite: string;
  height: number; // drawn sprite height
  radius: number; // collision radius
  speed: number; // units / s
  maxHp: number;
}

export interface EnemyDef {
  id: string;
  name: string;
  sprite: string;
  height: number;
  radius: number;
  speed: number;
  hp: number;
  damage: number; // contact damage per hit
  xp: number; // value of the gem it drops
  mass: number; // separation push weight (heavier pushes lighter)
}

export const HEROES: Record<string, HeroDef> = {
  pyromancer: { id: 'pyromancer', name: 'Pyromancer', sprite: 'pyromancer', height: 58, radius: 12, speed: 150, maxHp: 100 },
};

// Enemy type index is used in the sim's typed arrays, so keep this order stable.
export const ENEMIES: EnemyDef[] = [
  { id: 'cinder-imp', name: 'Cinder Imp', sprite: 'cinder-imp', height: 38, radius: 10, speed: 78, hp: 10, damage: 6, xp: 1, mass: 1 },
  { id: 'ash-hound', name: 'Ash Hound', sprite: 'ash-hound', height: 40, radius: 12, speed: 104, hp: 16, damage: 8, xp: 2, mass: 1.4 },
  { id: 'magma-brute', name: 'Magma Brute', sprite: 'magma-brute', height: 64, radius: 19, speed: 52, hp: 90, damage: 15, xp: 6, mass: 5 },
  { id: 'molten-warden', name: 'The Molten Warden', sprite: 'molten-warden', height: 110, radius: 30, speed: 46, hp: TUNING.bossHp, damage: 25, xp: 0, mass: 50 },
];

/** Enemy type index of the Molten Warden (appended after the regular roster). */
export const BOSS_TYPE = 3;

/** Player dash: a short burst of movement with a brief invulnerability window. */
export const DASH = {
  distance: 110,
  duration: 0.15,
  invuln: 0.25,
  cooldown: 2.5,
};

/** Cinder Imp spit attack: starts at t >= 180 s, telegraphed, aimed at release. */
export const IMP_SPIT = {
  start: 180,
  range: 300,
  windup: 0.5,
  retry: 0.5,
  minGap: 4,
  maxGap: 6,
  speed: 140,
  damage: 8,
  life: 4,
};

export const REALM = {
  id: 'ashen-reach',
  name: 'The Ashen Reach',
  ground: '#170b0e',
  groundLit: '#54221f',
  accent: '#ff8a4c',
};
