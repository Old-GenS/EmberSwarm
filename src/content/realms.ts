// Realm definitions: everything Ashen-Reach-specific lives behind a realm entry.
// Pure data and pure lookups; the sim reads one entry per run.

import { BOSS_TYPE, PALE_STAG_TYPE, WINTERS_HERALD_TYPE } from './defs';
import {
  DISTRICT_THEMES,
  FROST_DISTRICT_THEMES,
  WHISPER_DISTRICT_THEMES,
  type DistrictTheme,
  type ObjectWeights,
} from './objects';
import { BASE_PHASES, FROST_PHASES, WHISPER_PHASES, type Phase } from './waves';

/** Music themes a realm can request (menu is not a realm theme). */
export type RealmMusicId = 'ashen' | 'whisper' | 'frost';

export interface RealmColors {
  /** Page/background colour behind the ground tiles. */
  ground: string;
  /** Lit colour used by the ground and atmospheric shading. */
  groundLit: string;
  /** Accent used by realm choice, edges and highlights. */
  accent: string;
}

export interface RealmDef {
  id: string;
  name: string;
  subtitle: string;
  /** Ground texture path. */
  ground: string;
  colors: RealmColors;
  /** Toneweft theme id played during a run. */
  music: RealmMusicId;
  /** Map-object kind weights for this realm. */
  objectWeights: ObjectWeights;
  /** Painted shrine image used by this realm's map objects. */
  shrine: string;
  /** Base phase table; the sim applies the tuning multipliers the same way as the old PHASES. */
  phases: Phase[];
  /** Enemy type indexes the phase `mix` columns refer to, in column order. */
  enemies: number[];
  bossType: number;
  bossBanner: string;
  districtThemes: readonly DistrictTheme[];
  /** Realm id that must be cleared first, or null when always open. */
  unlockedBy: string | null;
}

export const REALMS: RealmDef[] = [
  {
    id: 'ashen-reach',
    name: 'The Ashen Reach',
    subtitle: 'Where the first fire fell',
    ground: 'assets/realms/ashen-ground.webp',
    colors: {
      ground: '#170b0e',
      groundLit: '#54221f',
      accent: '#ff8a4c',
    },
    music: 'ashen',
    objectWeights: { blocker: 0.45, vent: 0.25, shrine: 0.3 },
    shrine: 'assets/objects/shrine-ashen.webp',
    phases: BASE_PHASES,
    enemies: [0, 1, 2, 4, 5, 6, 7, 8],
    bossType: BOSS_TYPE,
    bossBanner: 'The Molten Warden rises',
    districtThemes: DISTRICT_THEMES,
    unlockedBy: null,
  },
  {
    id: 'whisperwood',
    name: 'The Whisperwood',
    subtitle: 'The forest is listening',
    ground: 'assets/realms/whisper-ground.webp',
    colors: {
      ground: '#081410',
      groundLit: '#204534',
      accent: '#8dffc2',
    },
    music: 'whisper',
    objectWeights: { blocker: 0.3, thicket: 0.4, shrine: 0.3 },
    shrine: 'assets/objects/shrine-wood.webp',
    phases: WHISPER_PHASES,
    enemies: [9, 10, 11, 12, 13],
    bossType: PALE_STAG_TYPE,
    bossBanner: 'The Pale Stag wakes',
    districtThemes: WHISPER_DISTRICT_THEMES,
    unlockedBy: 'ashen-reach',
  },
  {
    id: 'frostveil',
    name: 'The Frostveil',
    subtitle: 'Nothing here thaws',
    ground: 'assets/realms/frost-ground.webp',
    colors: {
      ground: '#070b12',
      groundLit: '#1d2c40',
      accent: '#9fe6ff',
    },
    music: 'frost',
    objectWeights: { blocker: 0.35, ice: 0.35, shrine: 0.3 },
    shrine: 'assets/objects/shrine.webp',
    phases: FROST_PHASES,
    enemies: [15, 16, 17, 18, 19],
    bossType: WINTERS_HERALD_TYPE,
    bossBanner: "The Winter's Herald descends",
    districtThemes: FROST_DISTRICT_THEMES,
    unlockedBy: 'whisperwood',
  },
];

/** Look up a realm by id; unknown ids fall back to the Ashen Reach. */
export function realmById(id: string | null | undefined): RealmDef {
  return REALMS.find((realm) => realm.id === id) ?? REALMS[0];
}

/** A realm is open when it has no prerequisite or that prerequisite is in the cleared list. */
export function isRealmUnlocked(realm: RealmDef, cleared: readonly string[]): boolean {
  return realm.unlockedBy === null || cleared.includes(realm.unlockedBy);
}
