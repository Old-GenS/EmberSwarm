// Static game content: heroes, enemies, upgrades. Pure data, no DOM.
// Sizes and distances are in world units (roughly CSS px at zoom 1).

import { TUNING } from './tuning';

export interface HeroDef {
  id: string;
  name: string;
  title: string;
  portrait: string;
  sprite: string;
  height: number; // drawn sprite height
  radius: number; // collision radius
  speed: number; // units / s
  maxHp: number;
  /** Flat damage reduction per hit before pacts (Pact of Teeth adds 2). */
  armour: number;
  /** Upgrade ranks the run starts with (the hero's starting weapon). */
  startRanks: Record<string, number>;
  /** Named hero passive the sim implements by id, or null. */
  passive: string | null;
  /** Upgrade ids this hero is never offered (on top of hero-only filtering). */
  bannedUpgrades: string[];
  /** Dash charges the hero can hold; one refills at a time on the dash cooldown. */
  dashCharges: number;
  /** Multiplier on each upgrade's offer weight; unlisted ids weigh 1. */
  offerWeights: Record<string, number>;
}

export type EnemyBehaviour = 'spit' | 'charger' | 'caster' | 'bomber' | 'crawler' | 'clot' | 'rooter' | 'shatter';

export interface EnemyDef {
  id: string;
  name: string;
  sprite: string;
  /** Ember tint applied to the borrowed sprite (hit flash/burn/windup still take precedence). */
  tint?: number;
  height: number;
  radius: number;
  speed: number;
  hp: number;
  damage: number; // contact damage per hit
  xp: number; // value of the gem it drops
  mass: number; // separation push weight (heavier pushes lighter)
  /** Special AI the sim runs for this type; plain chasers omit it. */
  behaviour?: EnemyBehaviour;
  /** This type's caster fan also chills the player (Frostveil frost wraith). */
  chill?: boolean;
  /** Fires a ring of shards when it dies (Frostveil ice golem), on top of its behaviour. */
  shatter?: boolean;
}

export const HEROES: Record<string, HeroDef> = {
  pyromancer: {
    id: 'pyromancer',
    name: 'Pyromancer',
    title: 'Mistress of the first fire',
    portrait: 'assets/portraits/pyromancer.jpg',
    sprite: 'pyromancer',
    height: 58,
    radius: 12,
    speed: 150,
    maxHp: 100,
    armour: 0,
    startRanks: { 'ember-bolt': 1 },
    passive: 'kindling-heat',
    bannedUpgrades: [],
    dashCharges: 1,
    offerWeights: {},
  },
  shadowblade: {
    id: 'shadowblade',
    name: 'Shadowblade',
    title: 'The knife between embers',
    portrait: 'assets/portraits/shadowblade.jpg',
    sprite: 'shadowblade',
    height: 58,
    radius: 12,
    speed: TUNING.shadowblade.speed,
    maxHp: TUNING.shadowblade.maxHp,
    armour: TUNING.shadowblade.armour,
    startRanks: { 'shade-arc': 1 },
    passive: 'umbral-step',
    bannedUpgrades: ['long-fuse', 'splinter', 'dawn-lance'],
    dashCharges: 2,
    offerWeights: {
      'forked-flame': 0.4,
      searing: 0.4,
      'ashen-echo': 0.4,
      'ember-lance': 0.4,
      'ember-bolt': 0.5,
      'cinder-orbit': 1.5,
      'ash-nova': 1.5,
      'kindled-wounds': 1.5,
      cinderfall: 1.5,
      'wide-ash': 1.5,
      ashwalker: 1.5,
    },
  },
  warden: {
    id: 'warden',
    name: 'Warden',
    title: 'The last wall of the reach',
    portrait: 'assets/portraits/warden.jpg',
    sprite: 'warden',
    height: 62,
    radius: 14,
    speed: TUNING.warden.speed,
    maxHp: TUNING.warden.maxHp,
    armour: TUNING.warden.armour,
    startRanks: { 'sunsteel-cleave': 1 },
    passive: 'bulwark',
    bannedUpgrades: ['ember-lance', 'dawn-lance', 'long-fuse'],
    dashCharges: 1,
    offerWeights: {
      'forked-flame': 0.4,
      splinter: 0.4,
      'sun-ward': 2,
      'ember-bolt': 0.5,
      'ash-nova': 1.5,
      'cinder-orbit': 1.5,
      'kindled-wounds': 1.5,
      cinderfall: 1.5,
      'wide-ash': 1.5,
      'ember-heart': 1.5,
    },
  },
};

// Enemy type index is used in the sim's typed arrays, so keep this order stable.
export const ENEMIES: EnemyDef[] = [
  { id: 'cinder-imp', name: 'Cinder Imp', sprite: 'cinder-imp', height: 38, radius: 10, speed: 78, hp: 10, damage: 6, xp: 1, mass: 1, behaviour: 'spit' },
  { id: 'ash-hound', name: 'Ash Hound', sprite: 'ash-hound', height: 40, radius: 12, speed: 104, hp: 16, damage: 8, xp: 2, mass: 1.4 },
  { id: 'magma-brute', name: 'Magma Brute', sprite: 'magma-brute', height: 64, radius: 19, speed: 52, hp: 90, damage: 15, xp: 6, mass: 5 },
  { id: 'molten-warden', name: 'The Molten Warden', sprite: 'molten-warden', height: 110, radius: 30, speed: 46, hp: TUNING.bossHp, damage: 25, xp: 0, mass: 50 },
  { id: 'ember-charger', name: 'Ember Charger', sprite: 'rime-wolf', tint: 0xff9a6a, height: 42, radius: 13, speed: 70, hp: 30, damage: 12, xp: 3, mass: 1.6, behaviour: 'charger' },
  { id: 'cinder-caster', name: 'Cinder Caster', sprite: 'drowned-acolyte', tint: 0xffb080, height: 46, radius: 12, speed: 60, hp: 24, damage: 6, xp: 3, mass: 1.2, behaviour: 'caster' },
  { id: 'ash-bomber', name: 'Ash Bomber', sprite: 'spore-wisp', tint: 0xff7a3a, height: 34, radius: 10, speed: 95, hp: 14, damage: 0, xp: 2, mass: 0.8, behaviour: 'bomber' },
  { id: 'smoulder-crawler', name: 'Smoulder Crawler', sprite: 'bramble-stalker', tint: 0xff8a5a, height: 40, radius: 13, speed: 55, hp: 40, damage: 8, xp: 3, mass: 1.8, behaviour: 'crawler' },
  { id: 'magma-clot', name: 'Magma Clot', sprite: 'ice-golem', tint: 0xff6a3a, height: 56, radius: 17, speed: 48, hp: 70, damage: 12, xp: 5, mass: 4, behaviour: 'clot' },
  { id: 'spore-mote', name: 'Spore Mote', sprite: 'spore-wisp', height: 30, radius: 9, speed: 82, hp: 14, damage: 6, xp: 1, mass: 1 },
  { id: 'grey-wolf', name: 'Grey Wolf', sprite: 'spirit-wolf', tint: 0xb8c8c0, height: 40, radius: 12, speed: 108, hp: 20, damage: 8, xp: 3, mass: 1.4 },
  { id: 'thornspitter', name: 'Thornspitter', sprite: 'bramble-stalker', height: 42, radius: 12, speed: 60, hp: 24, damage: 6, xp: 3, mass: 1.2, behaviour: 'caster' },
  { id: 'hollow-treant', name: 'Hollow Treant', sprite: 'hollow-treant', height: 66, radius: 20, speed: 46, hp: 100, damage: 15, xp: 6, mass: 5, behaviour: 'rooter' },
  { id: 'spore-bloater', name: 'Spore Bloater', sprite: 'spore-wisp', tint: 0xd8ffb0, height: 40, radius: 12, speed: 90, hp: 16, damage: 0, xp: 2, mass: 0.8, behaviour: 'bomber' },
  { id: 'pale-stag', name: 'The Pale Stag', sprite: 'pale-stag', height: 110, radius: 30, speed: 52, hp: TUNING.paleStagHp, damage: 25, xp: 0, mass: 50 },
  // The Frostveil roster: columns mirror the Whisperwood's fodder / fast / caster / brute / bomber.
  { id: 'rime-imp', name: 'Rime Imp', sprite: 'cinder-imp', tint: 0x9fd8ff, height: 38, radius: 10, speed: 82, hp: 10, damage: 6, xp: 1, mass: 1 },
  { id: 'rime-wolf', name: 'Rime Wolf', sprite: 'rime-wolf', height: 42, radius: 13, speed: 112, hp: 16, damage: 8, xp: 3, mass: 1.4 },
  { id: 'frost-wraith', name: 'Frost Wraith', sprite: 'frost-wraith', height: 46, radius: 12, speed: 60, hp: 24, damage: 6, xp: 3, mass: 1.2, behaviour: 'caster', chill: true },
  { id: 'ice-golem', name: 'Ice Golem', sprite: 'ice-golem', height: 64, radius: 19, speed: 52, hp: 90, damage: 15, xp: 6, mass: 5, behaviour: 'rooter', shatter: true },
  { id: 'frost-bomber', name: 'Frost Bomber', sprite: 'spore-wisp', tint: 0xbfe8ff, height: 40, radius: 12, speed: 90, hp: 16, damage: 0, xp: 2, mass: 0.8, behaviour: 'bomber' },
  { id: 'winters-herald', name: "The Winter's Herald", sprite: 'winters-herald', height: 110, radius: 30, speed: 52, hp: TUNING.heraldHp, damage: 25, xp: 0, mass: 50 },
];

/** Enemy type index of the Molten Warden (appended after the regular roster). */
export const BOSS_TYPE = 3;
/** Enemy type index of the Pale Stag (the Whisperwood boss). */
export const PALE_STAG_TYPE = 14;
/** Enemy type indexes of the Frostveil roster. */
export const RIME_IMP_TYPE = 15;
export const RIME_WOLF_TYPE = 16;
export const FROST_WRAITH_TYPE = 17;
export const ICE_GOLEM_TYPE = 18;
export const FROST_BOMBER_TYPE = 19;
/** Enemy type index of the Winter's Herald (the Frostveil boss). */
export const WINTERS_HERALD_TYPE = 20;

/** Elite health multiplier on top of the type's hp and the phase hp multiplier. */
export const ELITE_HP_MUL = 5;
/** Elites move at least this fast (units/s) so a slow brute elite still reaches a kiting player. */
export const ELITE_MIN_SPEED = 95;

/** Behaviour constants for the Ashen Reach's five new enemy types (design values). */
export const CHARGER = {
  interval: 5,
  firstMin: 2,
  firstMax: 5,
  range: 260,
  telegraph: 0.6,
  dashDistance: 240,
  dashDuration: 0.4,
};

export const CASTER = {
  farRange: 340,
  nearRange: 260,
  interval: 3.5,
  firstMin: 2,
  firstMax: 3.5,
  castRange: 420,
  windup: 0.4,
  fanHalfAngle: (15 * Math.PI) / 180,
  shots: 3,
  speed: 120,
  damage: 8,
  life: 4,
};

export const BOMBER = {
  range: 50,
  fuse: 0.8,
  radius: 70,
  damage: 20,
  explosionDamage: 40,
};

export const CRAWLER = {
  interval: 0.5,
  radius: 22,
  life: 3,
  damage: 5,
};

export const CLOT = {
  imps: 3,
  offset: 20,
};

/** Hollow Treant rooter: a telegraphed circle placed on the player. */
export const ROOTER = {
  range: 320,
  interval: 8,
  firstMin: 2,
  firstMax: 5,
  radius: 55,
  telegraph: 1.3,
  damage: 12,
};

/** Frost Wraith chill: its shots slow the player for a short, refreshed window. */
export const CHILL = {
  slow: 0.3,
  time: 1.5,
};

/** Ice Golem shatter: six normal-speed enemy shots out in a ring when it dies. */
export const SHATTER = {
  shots: 6,
  speed: CASTER.speed,
  damage: CASTER.damage,
  life: CASTER.life,
};

/**
 * Elite affixes. Each elite carries a bitmask of these; the bits are stable
 * because they are stored in the sim's typed arrays. Values are design values.
 */
export const AFFIXES = {
  hasted: {
    bit: 1,
    name: 'Hasted',
    tint: 0xfff0a0,
    speedMul: 1.4,
  },
  moltenTrail: {
    bit: 2,
    name: 'Molten Trail',
    tint: 0xff6a20,
    interval: 0.4,
  },
  warding: {
    bit: 4,
    name: 'Warding',
    tint: 0x9ad0ff,
    radius: 120,
    damageMul: 0.5,
  },
  deathNova: {
    bit: 8,
    name: 'Death Nova',
    tint: 0xff3b5c,
    radius: 60,
    telegraph: 0.5,
    shots: 12,
    shotSpeed: 120,
    shotDamage: 10,
    shotLife: 4,
  },
} as const;

export type AffixId = keyof typeof AFFIXES;

/** Canonical affix order: also the glow-tint priority and the roll pool. */
export const AFFIX_ORDER: AffixId[] = ['hasted', 'moltenTrail', 'warding', 'deathNova'];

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
