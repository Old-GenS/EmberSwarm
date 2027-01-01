// The simulation. Pure TypeScript: no DOM, no Pixi, no Math.random, no wall clock.
// It runs headless in tools/sim-check.ts and in the browser under src/main.ts.
//
// Entities live in fixed-size pools of typed arrays (struct of arrays) so a
// screen full of enemies costs no allocation per frame. Slots are reused; the
// renderer keeps one sprite per slot.

import { AFFIXES, BOMBER, CASTER, CHARGER, CHILL, CLOT, CRAWLER, DASH, ELITE_MIN_SPEED, ENEMIES, HEROES, IMP_SPIT, ROOTER, SHATTER, type HeroDef } from '../content/defs';
import { RELICS } from '../content/relics';
import { PACTS } from '../content/pacts';
import { EVENTS, hpMulAt, tunePhases, type Phase } from '../content/waves';
import { realmById, type RealmDef } from '../content/realms';
import { TUNING } from '../content/tuning';
import { applyUpgrade, rollChoices, type UpgradeDef } from './upgrades';
import { updateDirector } from './director';
import { spawnBoss, updateBoss } from './boss';
import { LANCE, onBoltHit, onBoltExpired, onEnemyKilled, onLanceExpired, updateWeapons, meteorDamage, meteorRadius } from './weapons';
import { Rng } from './rng';
import {
  ObjectLayer,
  blockerAt,
  gemSpawnPosition,
  inThicket,
  onIce,
  pushEnemyOutOfBlockers,
  resolvePlayerBlockers,
  steerEnemyAroundBlockers,
  type ShrineKind,
} from './objects';

export const STEP = 1 / 60;

export const MAX_ENEMIES = 1024;
export const MAX_BULLETS = 512;
export const MAX_THRUSTS = 16;
export const MAX_AFTERIMAGES = 8;
export const MAX_CRESCENTS = 8;
export const MAX_GEMS = 1024;
export const MAX_ENEMY_SHOTS = 256;
export const MAX_HAZARDS = 32;
export const MAX_CHESTS = 8;
export const MAX_METEORS = 32;
export const MAX_PATCHES = 32;
export const MAX_ENEMY_PATCHES = 128;

export const PLAYER_IFRAMES = 0.45;

const CELL = 64;
const GRID_W = 64; // cells per side; the grid window is centred on the player
const SPAWN_RADIUS_MIN = 520;
const SPAWN_RADIUS_MAX = 640;
const RECYCLE_RADIUS = 950;

export type RunState = 'playing' | 'levelup' | 'chest' | 'dead' | 'won';
export type DamageSource =
  | 'bolt'
  | 'shard'
  | 'orbit'
  | 'nova'
  | 'explosion'
  | 'burn'
  | 'lance'
  | 'meteor'
  | 'slash'
  | 'shade'
  | 'thorns'
  | 'cleave'
  | 'ward'
  | 'wrath'
  | 'charge'
  | 'vent';
export type HazardKind = 'circle' | 'cone' | 'line';
export type BossMode = 'wait' | 'wind' | 'recover';
export type BossKind = 'cleave' | 'eruption' | 'furnace' | 'rush' | 'stampede' | 'blizzard' | 'spikes' | 'tomb';

export interface Input {
  mx: number; // -1..1
  my: number; // -1..1
  /** A dash press on this step (edge, not held). */
  dash?: boolean;
}

export interface PlayerStats {
  damageMul: number;
  cooldownMul: number;
  areaMul: number;
  pierce: number;
  speedMul: number;
  magnet: number;
  maxHp: number;
  /** Flat damage reduction per hit, after all multipliers; a hit always deals at least 1. */
  armour: number;
  regen: number; // hp / s
  lifeMul: number; // bolt / shard / lance lifetime multiplier
}

export interface Hazard {
  kind: HazardKind;
  x: number;
  y: number;
  r: number;
  angle: number;
  arc: number;
  telegraph: number;
  total: number;
  damage: number;
  alive: boolean;
  born: number;
  /** Enemy that owns this hazard (-1 for the boss), used by the Ash Bomber fuse. */
  owner: number;
  /** Line hazards: start is (x, y), length runs along `angle`, width is across it. */
  length: number;
  width: number;
  /** Death-nova warning: when it triggers, fire a radial volley instead of damaging. */
  nova: boolean;
  /** Lava-vent eruption: also damages every enemy standing in the circle. */
  vent: boolean;
  /** Erupts without a sound: lava vents and roots, which go off all run long. */
  quiet: boolean;
}

/** Things that happened this frame, for the renderer and (later) audio. Cleared by the consumer. */
export interface SimEvents {
  kills: number[]; // flat [x, y, type, ...]
  hits: number[]; // flat [x, y, ...]
  explosions: number[]; // flat [x, y, r, ...]
  novas: number[]; // flat [x, y, r, ...]
  slashes: number[]; // flat [x, y, angle, radius, arc, ...]
  damage: number[]; // flat [enemySlot, amount, ...] per hit
  shades: number; // Afterimage cuts and Crescent waves
  hazardHits: number[]; // flat [x, y, r, ...]
  quietHits: number; // how many of this frame's hazardHits are silent (lava vents, roots)
  meteors: number[]; // flat [x, y, r, ...] per impact
  banners: string[];
  shots: number; // player bolts fired
  lances: number; // lance volleys fired
  bells: number; // Brimstone Bell casts, for the mechanics check; the weapon is silent
  enemyShots: number; // enemy projectiles created
  playerHurt: number;
  dashes: number;
  levelUps: number;
  gemsPicked: number;
  chests: number;
  telegraphs: number; // damaging hazards that just appeared (boss telegraphs)
  charges: number; // chargers that started a telegraph this frame
  fuses: number; // bombers that lit their fuse this frame
  rerolls: number; // level-up rerolls spent this frame
  wraths: number; // Warden Wrath shockwaves released this frame
  shrinesCharged: number; // shrines fully charged this frame
  blazes: number; // Pyromancer Blazes started this frame
  cleaves: number; // Sunsteel Cleaves that hit at least one foe this frame
  cleaveHits: number; // total foes hit by cleaves this frame (camera shake threshold)
  wardBlocks: number; // enemy shots blocked by Sun Ward this frame
  shatters: number; // Ice Golems that shattered this frame
  chills: number; // frost-wraith shots that chilled the player this frame
}

export class World {
  readonly rng: Rng;
  readonly hero: HeroDef;
  /** The realm this run takes place in. */
  readonly realm: RealmDef;
  /** The realm's phase table with the tuning multipliers already applied. */
  readonly phases: Phase[];
  time = 0;
  state: RunState = 'playing';
  kills = 0;
  /** Enemies spawned this run, including rings, elites and the boss. */
  spawned = 0;
  /** Total damage actually applied to the player (after iframes/invulnerability). */
  damageTaken = 0;
  /** What last actually hurt the player. */
  lastHurtBy: 'none' | 'contact' | 'shot' | 'hazard' = 'none';
  /** Debug: ignore contact damage and hazard/shot damage (perf checks, ?god=1). */
  invulnerable = false;
  /** Debug: regular spawns, rings, elites and the boss stop when false. */
  directorEnabled = true;
  /** Debug: no bolt/orbit/nova firing or damage when false. */
  weaponsEnabled = true;

  /** Map objects currently in view (placement, blockers, shrines). */
  readonly objects: ObjectLayer;
  /** Active shrine buff kind, or null; the HUD shows its remaining time. */
  shrineBuff: ShrineKind | null = null;
  shrineTimer = 0;
  /** Reused steering output: no per-enemy allocation in the movement loop. */
  private steerScratch = { x: 0, y: 0 };

  // Player
  px = 0;
  py = 0;
  pvx = 0;
  pvy = 0;
  facing = 1;
  /** Last non-zero movement direction, used by Ember Lance. Defaults to +x. */
  aimX = 1;
  aimY = 0;
  hp: number;
  iframes = 0;
  /** Seconds until the next dash charge refills (public: the HUD draws it). */
  dashCooldown = 0;
  /** Dash charges in hand; a dash needs at least one. */
  dashCharges = 1;
  /** Dash charges this hero can hold; one refills at a time on the cooldown. */
  dashChargesMax = 1;
  /** Seconds of dash movement left. */
  dashTime = 0;
  /** Seconds of dash invulnerability left. */
  dashInvuln = 0;
  dashDirX = 0;
  dashDirY = 0;
  /** Warden Bulwark: 0–100 Wrath, filled by damage taken. */
  wrath = 0;
  /** Pyromancer Kindling Heat: 0–100, filled by kills and spent to start a Blaze. */
  heat = 0;
  /** Pyromancer Blaze: seconds left of faster weapon cooldowns. */
  blaze = 0;
  /** Sunfall: Ember Bolt kills since the last meteor. */
  sunfallKills = 0;
  /** Seconds of Frostveil chill left; slows movement and tints the hero. */
  chillTimer = 0;
  /** Sunsteel Cleave swings so far, for the rank-5 every-third-swing slam. */
  cleaveSwings = 0;
  /** Sun Ward state, public read-only for the renderer. */
  wardActive = false;
  wardAngle = 0;
  wardInner = 40;
  wardOuter = 78;
  wardArc = (110 * Math.PI) / 180;
  /** Seconds until the next Sun Ward scorch tick. */
  wardCooldown = 0;
  level = 1;
  xp = 0;
  xpNext = xpForLevel(1);
  pendingLevels = 0;
  /** Level-up reroll charges left; a chest grants one more. */
  rerolls = 2;
  /** Level-up banish charges left. */
  banishes = 2;
  /** Upgrade ids the player has banished; never offered again this run. */
  banished: string[] = [];
  /** Relic ids owned this run, in the order taken. */
  relics: string[] = [];
  /** Pact ids sworn for this run, in the canonical content order. */
  readonly pacts: string[];
  /** Number of pacts sworn: the run's difficulty rank. */
  readonly pactRank: number;
  /** Healing multiplier (Pact of Ash). */
  private readonly pactHealMul: number;
  /** Regular-spawn-rate multiplier (Pact of the Horde). */
  readonly pactSpawnMul: number;
  /** Enemy maximum-health multiplier (Pact of Embers). */
  readonly pactHpMul: number;
  /** Relic ids offered by the open chest choice (empty outside 'chest'). */
  relicChoices: string[] = [];
  /** Separate stream so a bot taking the level option never touches w.rng. */
  private relicRng: Rng;
  /** Ember (XP) value multiplier from relics. */
  xpMul = 1;
  /** Enemy movement multiplier from relics and pacts. */
  enemySpeedMul = 1;
  /** Multiplier on all damage the player takes, from relics and pacts. */
  damageTakenMul = 1;
  /** Multiplier on the dash cooldown, from relics. */
  dashCooldownMul = 1;
  /** When > 0, the next level-up is trimmed to this many cards. */
  nextLevelupCards = 0;
  private dashTrailAcc = 0;
  /** Umbral Step: enemies already cut by the current dash. */
  private dashHit = new Set<number>();
  /** Slash-kill healing: the current whole-second window and its remaining budget. */
  private slashHealWindow = 0;
  private slashHealBudget = TUNING.shadowblade.healCapPerSec;
  stats: PlayerStats;
  ranks: Record<string, number> = { 'ember-bolt': 1 };
  choices: UpgradeDef[] = [];
  boltCooldown = 0.5;
  slashCooldown = 0;
  novaCooldown = 0;
  lanceCooldown = 0;
  bellCooldown = 0;
  cleaveCooldown = 0;

  // Enemies
  ex = new Float32Array(MAX_ENEMIES);
  ey = new Float32Array(MAX_ENEMIES);
  ehp = new Float32Array(MAX_ENEMIES);
  emaxHp = new Float32Array(MAX_ENEMIES);
  etype = new Uint8Array(MAX_ENEMIES);
  ealive = new Uint8Array(MAX_ENEMIES);
  eflash = new Float32Array(MAX_ENEMIES); // seconds left of hit flash (render hint)
  eburn = new Float32Array(MAX_ENEMIES); // seconds of burn left
  eburnDps = new Float32Array(MAX_ENEMIES);
  ebrand = new Float32Array(MAX_ENEMIES); // seconds of Cinder Brand left
  eelite = new Uint8Array(MAX_ENEMIES);
  eaffix = new Uint8Array(MAX_ENEMIES); // elite affix bitmask (AFFIXES)
  etrail = new Float32Array(MAX_ENEMIES); // molten-trail seconds until the next patch
  espit = new Float32Array(MAX_ENEMIES); // seconds until next spit attempt
  ewind = new Float32Array(MAX_ENEMIES); // seconds of spit windup left
  ehitCd = new Float32Array(MAX_ENEMIES); // orbit per-enemy hit cooldown
  echarge = new Uint8Array(MAX_ENEMIES); // 0 idle, 1 telegraph, 2 dashing
  echargeDirX = new Float32Array(MAX_ENEMIES);
  echargeDirY = new Float32Array(MAX_ENEMIES);
  echargeTimer = new Float32Array(MAX_ENEMIES); // seconds left in the current charge state
  echargeCd = new Float32Array(MAX_ENEMIES); // seconds until the next telegraph attempt
  ecastCd = new Float32Array(MAX_ENEMIES); // caster seconds until the next fan attempt
  ecastStrafe = new Int8Array(MAX_ENEMIES); // caster fixed strafe side (-1 or +1)
  erootCd = new Float32Array(MAX_ENEMIES); // rooter seconds until the next circle
  ebombFuse = new Uint8Array(MAX_ENEMIES); // bomber has lit its fuse (stops moving)
  ehazard = new Int16Array(MAX_ENEMIES); // bomber's fuse hazard slot (-1 when none)
  enogem = new Uint8Array(MAX_ENEMIES); // death drops no gem (bomber's own explosion)
  ecrawl = new Float32Array(MAX_ENEMIES); // crawler seconds until the next ground patch
  orbitCd = new Float32Array(16); // wheel-of-cinders per-ember cooldown
  erad = new Float32Array(MAX_ENEMIES); // collision radius (elite-scaled)
  emass = new Float32Array(MAX_ENEMIES);
  enemyCount = 0;
  private eFree: number[] = [];
  /** compact list of alive slots, for tight iteration over the pools */
  aliveList: number[] = [];
  private alivePos = new Int32Array(MAX_ENEMIES);
  /** Warding elites, rebuilt once per step so damage lookups stay cheap. */
  private wardSources: number[] = [];

  // Bullets
  bx = new Float32Array(MAX_BULLETS);
  by = new Float32Array(MAX_BULLETS);
  bvx = new Float32Array(MAX_BULLETS);
  bvy = new Float32Array(MAX_BULLETS);
  blife = new Float32Array(MAX_BULLETS);
  bdmg = new Float32Array(MAX_BULLETS);
  bpierce = new Int16Array(MAX_BULLETS);
  blastHit = new Int32Array(MAX_BULLETS);
  bkind = new Uint8Array(MAX_BULLETS); // 0 bolt, 1 shard
  bember = new Uint8Array(MAX_BULLETS); // fired by Ember Bolt (Seeking/Cinder Brand/Sunfall)
  bchain = new Int8Array(MAX_BULLETS); // chain jumps left
  bradius = new Float32Array(MAX_BULLETS); // collision radius
  balive = new Uint8Array(MAX_BULLETS);
  bulletCount = 0;
  private bFree: number[] = [];

  // Ember Lance thrusts: a beam from a fixed origin that extends, holds and fades in place.
  tx = new Float32Array(MAX_THRUSTS);
  ty = new Float32Array(MAX_THRUSTS);
  tdx = new Float32Array(MAX_THRUSTS);
  tdy = new Float32Array(MAX_THRUSTS);
  tlen = new Float32Array(MAX_THRUSTS); // current length
  tmax = new Float32Array(MAX_THRUSTS); // full length
  thalf = new Float32Array(MAX_THRUSTS); // half width
  tdmg = new Float32Array(MAX_THRUSTS);
  tage = new Float32Array(MAX_THRUSTS);
  talive = new Uint8Array(MAX_THRUSTS);
  private thitCount = new Uint8Array(MAX_THRUSTS);
  private thitList = new Int32Array(MAX_THRUSTS * 64);
  private tFree: number[] = [];

  // Afterimage shade cuts: recorded at a dash's start, triggered 0.25 s later.
  aiX = new Float32Array(MAX_AFTERIMAGES);
  aiY = new Float32Array(MAX_AFTERIMAGES);
  aiTimer = new Float32Array(MAX_AFTERIMAGES);
  aiRadius = new Float32Array(MAX_AFTERIMAGES);
  aiDamage = new Float32Array(MAX_AFTERIMAGES);
  aiSecond = new Uint8Array(MAX_AFTERIMAGES);
  aialive = new Uint8Array(MAX_AFTERIMAGES);
  private aiFree: number[] = [];

  // Crescent waves: travel from the Shade Arc swing, hitting each foe once.
  cwx = new Float32Array(MAX_CRESCENTS);
  cwy = new Float32Array(MAX_CRESCENTS);
  cwdx = new Float32Array(MAX_CRESCENTS);
  cwdy = new Float32Array(MAX_CRESCENTS);
  cwlife = new Float32Array(MAX_CRESCENTS);
  cwmax = new Float32Array(MAX_CRESCENTS);
  cwdmg = new Float32Array(MAX_CRESCENTS);
  cwalive = new Uint8Array(MAX_CRESCENTS);
  private cwHitCount = new Uint8Array(MAX_CRESCENTS);
  private cwHitList = new Int32Array(MAX_CRESCENTS * 64);
  private cwFree: number[] = [];

  // Brimstone Bell meteors: land at the call-time position after 0.5 s.
  mx = new Float32Array(MAX_METEORS);
  my = new Float32Array(MAX_METEORS);
  mtimer = new Float32Array(MAX_METEORS); // seconds remaining until impact
  malive = new Uint8Array(MAX_METEORS);
  private meteorNext = 0;

  // Cinderfall ground patches (ring buffer: the oldest is replaced when full).
  patchX = new Float32Array(MAX_PATCHES);
  patchY = new Float32Array(MAX_PATCHES);
  patchR = new Float32Array(MAX_PATCHES);
  patchLife = new Float32Array(MAX_PATCHES);
  patchMax = new Float32Array(MAX_PATCHES);
  patchTick = new Float32Array(MAX_PATCHES);
  patchDps = new Float32Array(MAX_PATCHES);
  patchAlive = new Uint8Array(MAX_PATCHES);
  patchNext = 0;

  // Enemy ground patches (Smoulder Crawler): separate pool, ring buffer.
  epatchX = new Float32Array(MAX_ENEMY_PATCHES);
  epatchY = new Float32Array(MAX_ENEMY_PATCHES);
  epatchR = new Float32Array(MAX_ENEMY_PATCHES);
  epatchLife = new Float32Array(MAX_ENEMY_PATCHES);
  epatchMax = new Float32Array(MAX_ENEMY_PATCHES);
  epatchAlive = new Uint8Array(MAX_ENEMY_PATCHES);
  epatchNext = 0;

  // Enemy shots
  sx = new Float32Array(MAX_ENEMY_SHOTS);
  sy = new Float32Array(MAX_ENEMY_SHOTS);
  svx = new Float32Array(MAX_ENEMY_SHOTS);
  svy = new Float32Array(MAX_ENEMY_SHOTS);
  slife = new Float32Array(MAX_ENEMY_SHOTS);
  sdmg = new Float32Array(MAX_ENEMY_SHOTS);
  salive = new Uint8Array(MAX_ENEMY_SHOTS);
  schill = new Uint8Array(MAX_ENEMY_SHOTS); // shot applies Frostveil chill on hit
  shotCount = 0;
  private sFree: number[] = [];

  // Hazards (fixed array of objects, allocated once)
  hazards: Hazard[] = [];
  // Chests
  cx = new Float32Array(MAX_CHESTS);
  cy = new Float32Array(MAX_CHESTS);
  calive = new Uint8Array(MAX_CHESTS);
  cpulled = new Uint8Array(MAX_CHESTS);
  chestCount = 0;
  private cFree: number[] = [];

  // XP gems
  gx = new Float32Array(MAX_GEMS);
  gy = new Float32Array(MAX_GEMS);
  gval = new Float32Array(MAX_GEMS);
  galive = new Uint8Array(MAX_GEMS);
  gpulled = new Uint8Array(MAX_GEMS);
  gemCount = 0;
  private gemMergeTimer = 0;
  private gFree: number[] = [];

  // Spatial grid over enemies (counting sort, rebuilt every step)
  private cellStart = new Int32Array(GRID_W * GRID_W + 1);
  private cellItems = new Int32Array(MAX_ENEMIES);
  private enemyCell = new Int32Array(MAX_ENEMIES);
  private gridOx = 0;
  private gridOy = 0;

  spawnAcc = 0;
  firedEvents = new Uint8Array(0);

  // Boss / director state
  bossSlot = -1;
  bossMode: BossMode = 'wait';
  bossKind: BossKind = 'cleave';
  bossTimer = 0;
  bossStill = 0;
  bossAttackIndex = 0;
  bossSecond = 0;
  bossHold = false;
  /** The Pale Stag's Moonlit Grace: one heal/speed burst below 50% health. */
  bossGraceDone = false;
  bossGraceTimer = 0;
  bossSpeedMul = 1;
  /** The Pale Stag's Antler Rush glide, interpolated to the line's end. */
  bossRushT = 0;
  bossRushX0 = 0;
  bossRushY0 = 0;
  bossRushX1 = 0;
  bossRushY1 = 0;
  /** The Winter's Herald's Frozen Tomb placement queue and Long Night state. */
  bossTombLeft = 0;
  bossTombTimer = 0;
  bossNightDone = false;
  bossAimAngle = 0;
  explosionsThisStep = 0;

  events: SimEvents = {
    kills: [],
    hits: [],
    explosions: [],
    novas: [],
    slashes: [],
    damage: [],
    shades: 0,
    hazardHits: [],
    quietHits: 0,
    meteors: [],
    banners: [],
    shots: 0,
    lances: 0,
    bells: 0,
    enemyShots: 0,
    playerHurt: 0,
    dashes: 0,
    levelUps: 0,
    gemsPicked: 0,
    chests: 0,
    telegraphs: 0,
    charges: 0,
    fuses: 0,
    rerolls: 0,
    wraths: 0,
    shrinesCharged: 0,
    blazes: 0,
    cleaves: 0,
    cleaveHits: 0,
    wardBlocks: 0,
    shatters: 0,
    chills: 0,
  };

  constructor(seed = 1, heroId = 'pyromancer', pacts: string[] = [], realmId = 'ashen-reach') {
    this.realm = realmById(realmId);
    this.phases = tunePhases(this.realm.phases);
    const chosen = new Set(pacts);
    this.pacts = PACTS.filter((p) => chosen.has(p.id)).map((p) => p.id);
    this.pactRank = this.pacts.length;
    this.pactHealMul = chosen.has('pact-ash') ? 0.5 : 1;
    this.pactSpawnMul = chosen.has('pact-horde') ? 1.25 : 1;
    this.pactHpMul = chosen.has('pact-embers') ? 1.25 : 1;
    this.enemySpeedMul = chosen.has('pact-haste') ? 1.15 : 1;
    this.damageTakenMul = chosen.has('pact-teeth') ? 1.3 : 1;
    this.rng = new Rng(seed);
    this.relicRng = new Rng(seed ^ 0x5eed);
    this.objects = new ObjectLayer(seed, this.realm.districtThemes, this.realm.objectWeights);
    this.hero = HEROES[heroId] ?? HEROES.pyromancer;
    this.dashChargesMax = this.hero.dashCharges;
    this.dashCharges = this.dashChargesMax;
    this.ranks = { ...this.hero.startRanks };
    // Umbral Step folds into the same multiplier relic dash costs use, so the
    // HUD cooldown ring (DASH.cooldown × dashCooldownMul) stays truthful.
    this.dashCooldownMul =
      (this.hero.passive === 'umbral-step' ? 0.6 : this.hero.passive === 'bulwark' ? 1.4 : 1) *
      (chosen.has('pact-haste') ? 0.85 : 1);
    this.stats = {
      damageMul: chosen.has('pact-embers') ? 1.2 : 1,
      cooldownMul: chosen.has('pact-horde') ? 0.85 : 1,
      areaMul: chosen.has('pact-ash') ? 1.2 : 1,
      pierce: 0,
      speedMul: chosen.has('pact-haste') ? 1.15 : 1,
      magnet: TUNING.magnet * (chosen.has('pact-ash') ? 1.3 : 1),
      maxHp: this.hero.maxHp + (chosen.has('pact-teeth') ? 50 : 0),
      armour: this.hero.armour + (chosen.has('pact-teeth') ? 2 : 0),
      regen: 0,
      lifeMul: 1,
    };
    this.hp = this.stats.maxHp;
    this.firedEvents = new Uint8Array(EVENTS.length);
    for (let i = MAX_ENEMIES - 1; i >= 0; i--) this.eFree.push(i);
    for (let i = MAX_BULLETS - 1; i >= 0; i--) this.bFree.push(i);
    for (let i = MAX_THRUSTS - 1; i >= 0; i--) this.tFree.push(i);
    for (let i = MAX_AFTERIMAGES - 1; i >= 0; i--) this.aiFree.push(i);
    for (let i = MAX_CRESCENTS - 1; i >= 0; i--) this.cwFree.push(i);
    for (let i = MAX_ENEMY_SHOTS - 1; i >= 0; i--) this.sFree.push(i);
    for (let i = MAX_GEMS - 1; i >= 0; i--) this.gFree.push(i);
    for (let i = MAX_CHESTS - 1; i >= 0; i--) this.cFree.push(i);
    for (let i = 0; i < MAX_HAZARDS; i++) {
      this.hazards.push({
        kind: 'circle',
        x: 0,
        y: 0,
        r: 0,
        angle: 0,
        arc: 0,
        telegraph: 0,
        total: 0,
        damage: 0,
        alive: false,
        born: 0,
        owner: -1,
        length: 0,
        width: 0,
        nova: false,
        vent: false,
        quiet: false,
      });
    }
  }

  // ---------------------------------------------------------------- step

  step(input: Input): void {
    if (this.state !== 'playing') return;
    const dt = STEP;
    this.time += dt;
    this.explosionsThisStep = 0;
    if (this.blaze > 0) this.blaze = Math.max(0, this.blaze - dt);
    if (this.chillTimer > 0) this.chillTimer = Math.max(0, this.chillTimer - dt);
    this.wardActive = false;
    // Headless runs never consume events; keep the flat arrays bounded.
    if (this.events.kills.length > 8192 || this.events.damage.length > 8192) this.clearEvents();

    this.objects.update(this, dt);
    this.movePlayer(input, dt);
    updateDirector(this, dt);
    updateBoss(this, dt);
    this.updateImps(dt);
    this.buildGrid();
    this.moveEnemies(dt);
    this.updateBurn(dt);
    this.updateMeteors(dt);
    this.updatePatches(dt);
    updateWeapons(this, dt);
    this.updateAfterimages(dt);
    this.updateCrescentWaves(dt);
    this.moveBullets(dt);
    this.updateThrusts(dt);
    this.updateEnemyShots(dt);
    this.updateHazards(dt);
    this.updateEnemyPatches(dt);
    this.updateGems(dt);
    this.updateChests(dt);
    this.contactDamage(dt);

    if (this.stats.regen > 0) this.heal(this.stats.regen * dt);
    if (this.hp <= 0) {
      this.hp = 0;
      if ((this.state as RunState) !== 'won') this.state = 'dead';
      return;
    }
    if (this.pendingLevels > 0 && this.state === 'playing') this.openLevelUp();
  }

  clearEvents(): void {
    const e = this.events;
    e.kills.length = 0;
    e.hits.length = 0;
    e.explosions.length = 0;
    e.novas.length = 0;
    e.slashes.length = 0;
    e.damage.length = 0;
    e.shades = 0;
    e.hazardHits.length = 0;
    e.quietHits = 0;
    e.meteors.length = 0;
    e.banners.length = 0;
    e.shots = 0;
    e.lances = 0;
    e.bells = 0;
    e.enemyShots = 0;
    e.playerHurt = 0;
    e.dashes = 0;
    e.levelUps = 0;
    e.gemsPicked = 0;
    e.chests = 0;
    e.telegraphs = 0;
    e.charges = 0;
    e.fuses = 0;
    e.rerolls = 0;
    e.wraths = 0;
    e.shrinesCharged = 0;
    e.blazes = 0;
    e.cleaves = 0;
    e.cleaveHits = 0;
    e.wardBlocks = 0;
    e.shatters = 0;
    e.chills = 0;
  }

  /**
   * Dev mode only: grant `n` whole levels at once. The normal unresolved level-up
   * screens follow, so the player still picks each upgrade.
   */
  devGrantLevels(n: number): void {
    if (!Number.isFinite(n) || n <= 0) return;
    const count = Math.floor(n);
    for (let k = 0; k < count; k++) {
      this.level++;
      this.xp = 0;
      this.xpNext = xpForLevel(this.level);
      this.pendingLevels++;
    }
  }

  /** Dev mode only: close the director and summon the realm's boss 250 units right. */
  devSummonBoss(): void {
    this.directorEnabled = false;
    spawnBoss(this, this.px + 250, this.py);
    this.events.banners.push(this.realm.bossBanner); // starts the boss music, as in a real run
  }

  // ---------------------------------------------------------------- player

  private movePlayer(input: Input, dt: number): void {
    if (this.dashCooldown > 0) {
      this.dashCooldown -= dt;
      // Refill one charge at a time; carry the overshoot into the next charge.
      if (this.dashCooldown <= 0 && this.dashCharges < this.dashChargesMax) {
        this.dashCharges++;
        if (this.dashCharges < this.dashChargesMax) {
          this.dashCooldown += DASH.cooldown * this.dashCooldownMul;
        }
      }
    }
    if (this.dashInvuln > 0) this.dashInvuln -= dt;

    let mx = input.mx;
    let my = input.my;
    const len = Math.sqrt(mx * mx + my * my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }

    if (input.dash && this.dashCharges >= 1 && this.state === 'playing') {
      if (mx !== 0 || my !== 0) {
        const d = Math.sqrt(mx * mx + my * my) || 1;
        this.dashDirX = mx / d;
        this.dashDirY = my / d;
      } else {
        this.dashDirX = this.aimX;
        this.dashDirY = this.aimY;
      }
      this.dashTime = DASH.duration;
      this.dashInvuln = DASH.invuln;
      this.dashCharges--;
      // Start the refill only if it is idle; spending a second charge must not
      // restart the running timer.
      if (this.dashCooldown <= 0) this.dashCooldown = DASH.cooldown * this.dashCooldownMul;
      this.dashTrailAcc = 0;
      this.dashHit.clear();
      this.recordAfterimage();
      this.events.dashes++;
    }

    if (this.dashTime > 0) {
      const dashSpeed = DASH.distance / DASH.duration;
      this.pvx = this.dashDirX * dashSpeed;
      this.pvy = this.dashDirY * dashSpeed;
      this.px += this.pvx * dt;
      this.py += this.pvy * dt;
      this.umbralStep();
      this.shieldCharge();
      if (this.hasRelic('cinder-heart')) {
        this.dashTrailAcc -= dt;
        while (this.dashTrailAcc <= 0) {
          this.spawnRelicBurnPatch(this.px, this.py);
          this.dashTrailAcc += 0.05;
        }
      }
      this.dashTime = Math.max(0, this.dashTime - dt);
      if (this.dashDirX > 0.05) this.facing = 1;
      else if (this.dashDirX < -0.05) this.facing = -1;
    } else {
      const icy = onIce(this, this.px, this.py);
      const thicketMul = inThicket(this, this.px, this.py) ? TUNING.thicketSlow : 1;
      const iceMul = icy ? TUNING.iceSpeedMul : 1;
      const chillMul = this.chillTimer > 0 ? 1 - CHILL.slow : 1;
      const speed = this.hero.speed * this.stats.speedMul * thicketMul * iceMul * chillMul;
      const targetVx = mx * speed;
      const targetVy = my * speed;
      if (icy) {
        // Black ice: velocity eases toward the stick, so the hero slides and turns slowly.
        const ease = Math.min(1, dt * 3);
        this.pvx += (targetVx - this.pvx) * ease;
        this.pvy += (targetVy - this.pvy) * ease;
      } else {
        this.pvx = targetVx;
        this.pvy = targetVy;
      }
      this.px += this.pvx * dt;
      this.py += this.pvy * dt;
      if (mx !== 0 || my !== 0) {
        const d = Math.sqrt(mx * mx + my * my);
        this.aimX = mx / d;
        this.aimY = my / d;
      }
      if (mx > 0.05) this.facing = 1;
      else if (mx < -0.05) this.facing = -1;
    }
    resolvePlayerBlockers(this);
    if (this.iframes > 0) this.iframes -= dt;
  }

  /**
   * Umbral Step: a Shadowblade dash cuts every foe it passes within 24 units of,
   * once per enemy per dash.
   */
  private umbralStep(): void {
    if (this.hero.passive !== 'umbral-step') return;
    for (let k = this.aliveList.length - 1; k >= 0; k--) {
      const i = this.aliveList[k];
      if (this.dashHit.has(i)) continue;
      const dx = this.ex[i] - this.px;
      const dy = this.ey[i] - this.py;
      if (dx * dx + dy * dy > 24 * 24) continue;
      this.dashHit.add(i);
      const cut =
        TUNING.shadowblade.dashCutDamage *
        (1 + this.level * TUNING.shadowblade.dashCutLevelScale) *
        this.stats.damageMul;
      this.damageEnemy(i, cut, 0, 0, 'slash');
    }
  }

  /** Afterimage: lay a shade at the dash start that cuts 0.25 s later (rank 2 twice, wider). */
  private recordAfterimage(): void {
    const rank = this.ranks['afterimage'] ?? 0;
    if (rank <= 0) return;
    const i = this.aiFree.pop();
    if (i === undefined) return;
    this.aiX[i] = this.px;
    this.aiY[i] = this.py;
    this.aiTimer[i] = 0.25;
    this.aiRadius[i] = rank >= 2 ? 90 : 70;
    this.aiDamage[i] = TUNING.shadowblade.afterimageDamage * this.stats.damageMul;
    this.aiSecond[i] = rank >= 2 ? 1 : 0;
    this.aialive[i] = 1;
  }

  private updateAfterimages(dt: number): void {
    for (let i = 0; i < MAX_AFTERIMAGES; i++) {
      if (!this.aialive[i]) continue;
      this.aiTimer[i] -= dt;
      if (this.aiTimer[i] > 0) continue;
      const x = this.aiX[i];
      const y = this.aiY[i];
      const r = this.aiRadius[i];
      const dmg = this.aiDamage[i];
      this.events.slashes.push(x, y, 0, r, Math.PI * 2);
      this.events.shades++;
      this.forEachNear(x, y, r, (j) => {
        if (!this.ealive[j]) return;
        const dx = this.ex[j] - x;
        const dy = this.ey[j] - 10 - y;
        if (dx * dx + dy * dy < r * r) this.damageEnemy(j, dmg, 0, 0, 'shade');
      });
      if (this.aiSecond[i] > 0) {
        this.aiSecond[i] = 0;
        this.aiTimer[i] = 0.25;
      } else {
        this.aialive[i] = 0;
        this.aiFree.push(i);
      }
    }
  }

  /** Spawn the Crescent wave from a Shade Arc swing. Returns its slot or -1. */
  spawnCrescentWave(x: number, y: number, dx: number, dy: number): number {
    const rank = this.ranks['crescent'] ?? 0;
    if (rank <= 0) return -1;
    const i = this.cwFree.pop();
    if (i === undefined) return -1;
    this.cwx[i] = x;
    this.cwy[i] = y;
    this.cwdx[i] = dx;
    this.cwdy[i] = dy;
    this.cwlife[i] = this.cwmax[i] = [0.35, 0.5, 0.5][rank - 1] ?? 0.35;
    this.cwdmg[i] = TUNING.shadowblade.crescentDamage * ([1, 1, 2][rank - 1] ?? 1) * this.stats.damageMul;
    this.cwHitCount[i] = 0;
    this.cwalive[i] = 1;
    this.events.shades++;
    return i;
  }

  private updateCrescentWaves(dt: number): void {
    const half = 30;
    for (let i = 0; i < MAX_CRESCENTS; i++) {
      if (!this.cwalive[i]) continue;
      const ox = this.cwx[i];
      const oy = this.cwy[i];
      const dx = this.cwdx[i];
      const dy = this.cwdy[i];
      const step = 420 * dt;
      const nx = (this.cwx[i] = ox + dx * step);
      const ny = (this.cwy[i] = oy + dy * step);
      this.cwlife[i] -= dt;
      this.forEachNear(nx, ny, half + 40, (j) => {
        if (!this.ealive[j]) return;
        const count = this.cwHitCount[i];
        for (let k = 0; k < count; k++) if (this.cwHitList[i * 64 + k] === j) return;
        if (count >= 64) return;
        const bx = this.ex[j] - ox;
        const by = this.ey[j] - 10 - oy;
        const proj = Math.max(0, Math.min(step, bx * dx + by * dy));
        const px = bx - dx * proj;
        const py = by - dy * proj;
        const r = half + this.erad[j];
        if (px * px + py * py >= r * r) return;
        this.cwHitList[i * 64 + count] = j;
        this.cwHitCount[i] = count + 1;
        this.damageEnemy(j, this.cwdmg[i], 0, 0, 'shade');
      });
      if (this.cwlife[i] <= 0) {
        this.cwalive[i] = 0;
        this.cwFree.push(i);
      }
    }
  }

  /**
   * Shield Charge: a Warden dash hits every foe it passes within reach once,
   * shoving it sideways out of the path.
   */
  private shieldCharge(): void {
    if (this.hero.passive !== 'bulwark') return;
    const px = -this.dashDirY;
    const py = this.dashDirX;
    for (let k = this.aliveList.length - 1; k >= 0; k--) {
      const i = this.aliveList[k];
      if (this.dashHit.has(i)) continue;
      const dx = this.ex[i] - this.px;
      const dy = this.ey[i] - this.py;
      const reach = this.hero.radius + this.erad[i] + 14;
      if (dx * dx + dy * dy > reach * reach) continue;
      this.dashHit.add(i);
      this.damageEnemy(i, TUNING.warden.chargeDamage * this.stats.damageMul, 0, 0, 'charge');
      if (!this.ealive[i]) continue;
      const side = dx * px + dy * py;
      const dir = side < 0 ? -1 : 1;
      const push = (180 / this.emass[i]) * dir;
      this.ex[i] += px * push;
      this.ey[i] += py * push;
    }
  }

  /** Bulwark: damage taken fills Wrath; at 100 it releases a shockwave. */
  private addWrath(dmg: number): void {
    if (this.hero.passive !== 'bulwark') return;
    const iron = this.ranks['iron-wrath'] ?? 0;
    const bastion = (this.ranks['sun-bastion'] ?? 0) > 0 ? 1.25 : 1;
    const gain = ([1, 1.25, 1.5, 1.75][iron] ?? 1) * bastion;
    this.wrath += dmg * TUNING.warden.wrathPerDamage * gain;
    if (this.wrath < 100) return;
    this.wrath = 0;
    const radius = 170 * this.stats.areaMul + [0, 15, 30, 45][iron];
    this.events.novas.push(this.px, this.py, radius);
    this.events.wraths++;
    for (let k = this.aliveList.length - 1; k >= 0; k--) {
      const i = this.aliveList[k];
      if (!this.ealive[i]) continue;
      const dx = this.ex[i] - this.px;
      const dy = this.ey[i] - this.py;
      const d2 = dx * dx + dy * dy;
      if (d2 >= radius * radius) continue;
      this.damageEnemy(i, TUNING.warden.wrathDamage * this.stats.damageMul, 0, 0, 'wrath');
      if (!this.ealive[i]) continue;
      const d = Math.sqrt(d2);
      if (d > 0.001) {
        const push = 260 / this.emass[i];
        this.ex[i] += (dx / d) * push;
        this.ey[i] += (dy / d) * push;
      }
    }
    for (let s = 0; s < MAX_ENEMY_SHOTS; s++) {
      if (!this.salive[s]) continue;
      const dx = this.sx[s] - this.px;
      const dy = this.sy[s] - this.py;
      if (dx * dx + dy * dy < radius * radius) this.freeShot(s);
    }
  }

  /** Restore health, scaled by healing burdens (Pact of Ash). */
  heal(amount: number): void {
    this.hp = Math.min(this.stats.maxHp, this.hp + amount * this.pactHealMul);
  }

  /** Shade Arc / Umbral Step kills heal, capped in whole-second windows. */
  private slashKillHeal(): void {
    const window = Math.floor(this.time);
    if (window !== this.slashHealWindow) {
      this.slashHealWindow = window;
      this.slashHealBudget = TUNING.shadowblade.healCapPerSec;
    }
    const amount = Math.min(TUNING.shadowblade.healPerKill, this.slashHealBudget);
    if (amount <= 0) return;
    this.slashHealBudget -= amount;
    this.heal(amount);
  }

  /** Single gate for every source of player damage (contact, enemy shots, hazards). */
  private playerCanBeHurt(): boolean {
    return !this.invulnerable && this.iframes <= 0 && this.dashInvuln <= 0;
  }

  /** Armour reduces a hit after every multiplier, but never below 1. */
  private armourDamage(dmg: number): number {
    return Math.max(1, dmg - this.stats.armour);
  }

  // ---------------------------------------------------------------- spawning

  spawnEnemy(type: number, hpMul = 1, x?: number, y?: number): number {
    const i = this.eFree.pop();
    if (i === undefined) return -1;
    if (x === undefined || y === undefined) {
      const a = this.rng.next() * Math.PI * 2;
      const d = this.rng.range(SPAWN_RADIUS_MIN, SPAWN_RADIUS_MAX);
      x = this.px + Math.cos(a) * d;
      y = this.py + Math.sin(a) * d;
    }
    this.ex[i] = x;
    this.ey[i] = y;
    this.etype[i] = type;
    this.ehp[i] = ENEMIES[type].hp * hpMul * this.pactHpMul;
    this.emaxHp[i] = this.ehp[i];
    this.eflash[i] = 0;
    this.eburn[i] = 0;
    this.eburnDps[i] = 0;
    this.ebrand[i] = 0;
    this.eelite[i] = 0;
    this.eaffix[i] = 0;
    this.etrail[i] = AFFIXES.moltenTrail.interval;
    this.ewind[i] = 0;
    this.ehitCd[i] = 0;
    this.echarge[i] = 0;
    this.echargeDirX[i] = 0;
    this.echargeDirY[i] = 0;
    this.echargeTimer[i] = 0;
    const behaviour = ENEMIES[type].behaviour;
    this.echargeCd[i] = behaviour === 'charger' ? this.rng.range(CHARGER.firstMin, CHARGER.firstMax) : 0;
    this.ecastCd[i] = behaviour === 'caster' ? this.rng.range(CASTER.firstMin, CASTER.firstMax) : 0;
    this.ecastStrafe[i] = behaviour === 'caster' ? (this.rng.next() < 0.5 ? -1 : 1) : 0;
    this.ebombFuse[i] = 0;
    this.ehazard[i] = -1;
    this.enogem[i] = 0;
    this.ecrawl[i] = behaviour === 'crawler' ? CRAWLER.interval : 0;
    this.erad[i] = ENEMIES[type].radius;
    this.emass[i] = ENEMIES[type].mass;
    this.espit[i] = behaviour === 'spit' ? this.rng.range(IMP_SPIT.minGap, IMP_SPIT.maxGap) : 0;
    this.erootCd[i] = behaviour === 'rooter' ? this.rng.range(ROOTER.firstMin, ROOTER.firstMax) : 0;
    this.ealive[i] = 1;
    this.alivePos[i] = this.aliveList.length;
    this.aliveList.push(i);
    this.enemyCount++;
    this.spawned++;
    return i;
  }

  private killEnemy(i: number, source: DamageSource, bullet: number): void {
    const type = this.etype[i];
    const x = this.ex[i];
    const y = this.ey[i];
    const elite = this.eelite[i] === 1;
    const boss = i === this.bossSlot;
    const def = ENEMIES[type];
    this.ealive[i] = 0;
    const pos = this.alivePos[i];
    const last = this.aliveList.pop()!;
    if (pos < this.aliveList.length) {
      this.aliveList[pos] = last;
      this.alivePos[last] = pos;
    }
    this.enemyCount--;
    // Killed before the fuse ends: the hazard goes away and the gem drops normally.
    if (def.behaviour === 'bomber') {
      if (this.ehazard[i] >= 0) {
        this.hazards[this.ehazard[i]].alive = false;
        this.ehazard[i] = -1;
      }
      this.ebombFuse[i] = 0;
    }
    onEnemyKilled(this, i, source, bullet);
    if (this.eaffix[i] & AFFIXES.deathNova.bit) {
      const h = this.addHazard('circle', x, y, AFFIXES.deathNova.radius, 0, 0, AFFIXES.deathNova.telegraph, 0);
      if (h >= 0) this.hazards[h].nova = true;
    }
    if (def.behaviour === 'clot') {
      const hpMul = hpMulAt(this.time, this.phases);
      for (let k = 0; k < CLOT.imps; k++) {
        const a = (k / CLOT.imps) * Math.PI * 2;
        this.spawnEnemy(0, hpMul, x + Math.cos(a) * CLOT.offset, y + Math.sin(a) * CLOT.offset);
      }
    }
    if (def.behaviour === 'shatter' || def.shatter) {
      this.events.shatters++;
      for (let k = 0; k < SHATTER.shots; k++) {
        const a = (k / SHATTER.shots) * Math.PI * 2;
        this.spawnEnemyShot(x, y, Math.cos(a) * SHATTER.speed, Math.sin(a) * SHATTER.speed, SHATTER.damage, SHATTER.life);
      }
    }
    if (source === 'slash') this.slashKillHeal();
    this.eFree.push(i);
    this.kills++;
    this.events.kills.push(x, y, type);
    this.addHeatForKill();
    if (boss) {
      this.bossSlot = -1;
      this.state = 'won';
    }
    if (elite) {
      if (!this.enogem[i]) this.spawnGem(x, y, def.xp * 10);
      this.spawnChest(x, y);
    } else if (!this.enogem[i]) {
      this.spawnGem(x, y, def.xp);
    }
  }

  /** Kindling Heat: every kill while not blazing stokes heat; full heat starts a Blaze. */
  private addHeatForKill(): void {
    if (this.hero.passive !== 'kindling-heat' || this.blaze > 0) return;
    this.heat += TUNING.pyromancer.heatPerKill * (1 + this.level * TUNING.pyromancer.heatLevelScale);
    if (this.heat >= 100) {
      this.heat = 0;
      this.blaze = TUNING.pyromancer.blazeTime;
      this.events.blazes++;
    }
  }

  // ---------------------------------------------------------------- imp spit

  private updateImps(dt: number): void {
    if (this.time < IMP_SPIT.start) return;
    for (let k = 0; k < this.aliveList.length; k++) {
      const i = this.aliveList[k];
      if (ENEMIES[this.etype[i]].behaviour !== 'spit') continue;
      if (this.ewind[i] > 0) {
        this.ewind[i] -= dt;
        if (this.ewind[i] <= 0) {
          this.ewind[i] = 0;
          const dx = this.px - this.ex[i];
          const dy = this.py - this.ey[i];
          const d = Math.sqrt(dx * dx + dy * dy) || 1;
          this.spawnEnemyShot(
            this.ex[i],
            this.ey[i] - 14,
            (dx / d) * IMP_SPIT.speed,
            (dy / d) * IMP_SPIT.speed,
            IMP_SPIT.damage,
            IMP_SPIT.life,
          );
          this.espit[i] = this.rng.range(IMP_SPIT.minGap, IMP_SPIT.maxGap);
        }
        continue;
      }
      this.espit[i] -= dt;
      if (this.espit[i] > 0) continue;
      const dx = this.px - this.ex[i];
      const dy = this.py - this.ey[i];
      if (dx * dx + dy * dy <= IMP_SPIT.range * IMP_SPIT.range) {
        this.ewind[i] = IMP_SPIT.windup;
      } else {
        this.espit[i] = IMP_SPIT.retry;
      }
    }
  }

  // ---------------------------------------------------------------- grid

  private buildGrid(): void {
    const ox = (this.gridOx = Math.floor(this.px / CELL) - GRID_W / 2);
    const oy = (this.gridOy = Math.floor(this.py / CELL) - GRID_W / 2);
    const start = this.cellStart;
    start.fill(0);
    const alive = this.aliveList;
    for (let k = 0; k < alive.length; k++) {
      const i = alive[k];
      const cx = Math.floor(this.ex[i] / CELL) - ox;
      const cy = Math.floor(this.ey[i] / CELL) - oy;
      if (cx < 0 || cy < 0 || cx >= GRID_W || cy >= GRID_W) {
        this.enemyCell[i] = -1;
        continue;
      }
      const c = cy * GRID_W + cx;
      this.enemyCell[i] = c;
      start[c + 1]++;
    }
    for (let c = 0; c < GRID_W * GRID_W; c++) start[c + 1] += start[c];
    const fill = this.cellFill;
    fill.set(start.subarray(0, GRID_W * GRID_W));
    for (let k = 0; k < alive.length; k++) {
      const i = alive[k];
      const c = this.enemyCell[i];
      if (c >= 0) this.cellItems[fill[c]++] = i;
    }
  }
  private cellFill = new Int32Array(GRID_W * GRID_W);

  /** Calls fn(enemyIndex) for enemies in cells overlapping the circle. Return true from fn to stop. */
  forEachNear(x: number, y: number, r: number, fn: (i: number) => boolean | void): void {
    const x0 = Math.max(0, Math.floor((x - r) / CELL) - this.gridOx);
    const x1 = Math.min(GRID_W - 1, Math.floor((x + r) / CELL) - this.gridOx);
    const y0 = Math.max(0, Math.floor((y - r) / CELL) - this.gridOy);
    const y1 = Math.min(GRID_W - 1, Math.floor((y + r) / CELL) - this.gridOy);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const c = cy * GRID_W + cx;
        for (let k = this.cellStart[c]; k < this.cellStart[c + 1]; k++) {
          if (fn(this.cellItems[k])) return;
        }
      }
    }
  }

  // ---------------------------------------------------------------- enemies

  private moveEnemies(dt: number): void {
    const px = this.px;
    const py = this.py;
    // Warding sources change only when an elite spawns or dies; cache the small
    // list once per step so damage is not a full enemy scan per hit.
    const ward = AFFIXES.warding.bit;
    this.wardSources.length = 0;
    for (let k = 0; k < this.aliveList.length; k++) {
      const j = this.aliveList[k];
      if (this.eaffix[j] & ward) this.wardSources.push(j);
    }
    for (let k = 0; k < this.aliveList.length; k++) {
      const i = this.aliveList[k];
      if (this.eflash[i] > 0) this.eflash[i] -= dt;
      if (this.ebrand[i] > 0) this.ebrand[i] = Math.max(0, this.ebrand[i] - dt);
      if (i === this.bossSlot && this.bossHold) continue;
      const type = this.etype[i];
      const def = ENEMIES[type];
      const behaviour = def.behaviour;
      // Spit windup stands still (the caster handles its own ewind below).
      if (this.ewind[i] > 0 && behaviour !== 'caster') continue;
      // Elites hunt the player: at least ELITE_MIN_SPEED, so a slow brute elite still closes in.
      const baseSpeed = this.eelite[i] ? Math.max(def.speed * 1.1, ELITE_MIN_SPEED) : def.speed;
      const thicketMul = inThicket(this, this.ex[i], this.ey[i]) ? TUNING.thicketSlow : 1;
      const iceMul = onIce(this, this.ex[i], this.ey[i]) ? TUNING.iceSpeedMul : 1;
      const speed =
        baseSpeed *
        (this.eaffix[i] & AFFIXES.hasted.bit ? AFFIXES.hasted.speedMul : 1) *
        this.enemySpeedMul *
        thicketMul *
        iceMul *
        (i === this.bossSlot ? this.bossSpeedMul : 1);
      let dx = px - this.ex[i];
      let dy = py - this.ey[i];
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > RECYCLE_RADIUS) {
        if (i === this.bossSlot) continue;
        // Left far behind: bring it back on the spawn ring ahead of the player.
        const a = Math.atan2(this.pvy, this.pvx) + this.rng.range(-1, 1);
        const moving = this.pvx !== 0 || this.pvy !== 0;
        const ang = moving ? a : this.rng.next() * Math.PI * 2;
        this.ex[i] = px + Math.cos(ang) * SPAWN_RADIUS_MAX;
        this.ey[i] = py + Math.sin(ang) * SPAWN_RADIUS_MAX;
        continue;
      }

      if (this.eaffix[i] & AFFIXES.moltenTrail.bit) {
        this.etrail[i] -= dt;
        if (this.etrail[i] <= 0) {
          this.etrail[i] += AFFIXES.moltenTrail.interval;
          this.spawnEnemyPatch(this.ex[i], this.ey[i]);
        }
      }

      if (behaviour === 'charger') {
        const state = this.echarge[i];
        if (state === 1) {
          // Telegraph: stand still, direction frozen at the start.
          this.echargeTimer[i] -= dt;
          if (this.echargeTimer[i] <= 0) {
            this.echarge[i] = 2;
            this.echargeTimer[i] = CHARGER.dashDuration;
          }
          continue;
        }
        if (state === 2) {
          const dashSpeed = (CHARGER.dashDistance / CHARGER.dashDuration) * this.enemySpeedMul;
          this.ex[i] += this.echargeDirX[i] * dashSpeed * dt;
          this.ey[i] += this.echargeDirY[i] * dashSpeed * dt;
          if (pushEnemyOutOfBlockers(this, i)) {
            // A charger that slams into a landmark ends its dash.
            this.echarge[i] = 0;
            this.echargeTimer[i] = 0;
            this.echargeCd[i] = CHARGER.interval;
            continue;
          }
          this.echargeTimer[i] -= dt;
          if (this.echargeTimer[i] <= 0) {
            this.echarge[i] = 0;
            this.echargeTimer[i] = 0;
            this.echargeCd[i] = CHARGER.interval;
          }
          continue;
        }
        if (this.echargeCd[i] > 0) this.echargeCd[i] -= dt;
        if (this.echargeCd[i] <= 0 && d <= CHARGER.range && d > 0.001) {
          this.echarge[i] = 1;
          this.echargeTimer[i] = CHARGER.telegraph;
          this.echargeDirX[i] = dx / d;
          this.echargeDirY[i] = dy / d;
          this.events.charges++;
          continue;
        }
      } else if (behaviour === 'caster') {
        if (this.ewind[i] > 0) {
          this.ewind[i] -= dt;
          if (this.ewind[i] <= 0) {
            this.ewind[i] = 0;
            this.fireCasterFan(i);
            this.ecastCd[i] = CASTER.interval;
          }
          continue;
        }
        this.ecastCd[i] -= dt;
        if (this.ecastCd[i] <= 0 && d <= CASTER.castRange && d > 0.001) {
          this.ewind[i] = CASTER.windup;
          continue;
        }
      } else if (behaviour === 'bomber') {
        if (this.ebombFuse[i]) continue; // planted: waits for the fuse to burn down
        if (d <= BOMBER.range) {
          const h = this.addHazard('circle', this.ex[i], this.ey[i], BOMBER.radius, 0, 0, BOMBER.fuse, BOMBER.damage, i);
          if (h >= 0) {
            this.ebombFuse[i] = 1;
            this.ehazard[i] = h;
            this.events.fuses++;
            continue;
          }
        }
      } else if (behaviour === 'crawler') {
        this.ecrawl[i] -= dt;
        if (this.ecrawl[i] <= 0) {
          this.spawnEnemyPatch(this.ex[i], this.ey[i]);
          this.ecrawl[i] += CRAWLER.interval;
        }
      } else if (behaviour === 'rooter') {
        this.erootCd[i] -= dt;
        if (this.erootCd[i] <= 0 && d <= ROOTER.range) {
          const h = this.addHazard('circle', px, py, ROOTER.radius, 0, 0, ROOTER.telegraph, ROOTER.damage);
          if (h >= 0) this.hazards[h].quiet = true;
          this.erootCd[i] += ROOTER.interval;
        }
      }

      if (d > 0.001) {
        dx /= d;
        dy /= d;
        if (behaviour === 'caster') {
          let mx = dx;
          let my = dy;
          if (d > CASTER.farRange) {
            // close the gap
          } else if (d < CASTER.nearRange) {
            mx = -dx;
            my = -dy;
          } else {
            // strafe around the player
            mx = -dy * this.ecastStrafe[i];
            my = dx * this.ecastStrafe[i];
          }
          steerEnemyAroundBlockers(this, this.ex[i], this.ey[i], mx, my, this.erad[i], this.steerScratch);
          this.ex[i] += this.steerScratch.x * speed * dt;
          this.ey[i] += this.steerScratch.y * speed * dt;
          pushEnemyOutOfBlockers(this, i);
        } else {
          steerEnemyAroundBlockers(this, this.ex[i], this.ey[i], dx, dy, this.erad[i], this.steerScratch);
          this.ex[i] += this.steerScratch.x * speed * dt;
          this.ey[i] += this.steerScratch.y * speed * dt;
          pushEnemyOutOfBlockers(this, i);
        }
      }
    }
    // Separation: push overlapping neighbours apart, heavier ones push harder.
    // Inlined cell walk (no per-enemy closure) because this is the hottest loop.
    const start = this.cellStart;
    const items = this.cellItems;
    const ox = this.gridOx;
    const oy = this.gridOy;
    for (let k = 0; k < this.aliveList.length; k++) {
      const i = this.aliveList[k];
      if (this.enemyCell[i] < 0) continue;
      const ri = this.erad[i];
      const massI = this.emass[i];
      const xi = this.ex[i];
      const yi = this.ey[i];
      const x0 = Math.max(0, Math.floor((xi - ri - 20) / CELL) - ox);
      const x1 = Math.min(GRID_W - 1, Math.floor((xi + ri + 20) / CELL) - ox);
      const y0 = Math.max(0, Math.floor((yi - ri - 20) / CELL) - oy);
      const y1 = Math.min(GRID_W - 1, Math.floor((yi + ri + 20) / CELL) - oy);
      for (let cy = y0; cy <= y1; cy++) {
        for (let cx = x0; cx <= x1; cx++) {
          const c = cy * GRID_W + cx;
          for (let k = start[c]; k < start[c + 1]; k++) {
            const j = items[k];
            if (j <= i) continue;
            const rj = this.erad[j];
            const dx = this.ex[j] - xi;
            const dy = this.ey[j] - yi;
            const min = (ri + rj) * 0.9;
            const d2 = dx * dx + dy * dy;
            if (d2 >= min * min || d2 < 1e-6) continue;
            const d = Math.sqrt(d2);
            const push = (min - d) * 0.5;
            const nx = dx / d;
            const ny = dy / d;
            const wi = this.emass[j] / (massI + this.emass[j]);
            const wj = 1 - wi;
            this.ex[i] -= nx * push * wi;
            this.ey[i] -= ny * push * wi;
            this.ex[j] += nx * push * wj;
            this.ey[j] += ny * push * wj;
          }
        }
      }
    }
    // Separation can push a body back into a landmark; settle every enemy once more.
    for (let k = 0; k < this.aliveList.length; k++) pushEnemyOutOfBlockers(this, this.aliveList[k]);
  }

  private fireCasterFan(i: number): void {
    const dx = this.px - this.ex[i];
    const dy = this.py - this.ey[i];
    const base = Math.atan2(dy, dx);
    for (let k = 0; k < CASTER.shots; k++) {
      const a = base + (k - (CASTER.shots - 1) / 2) * CASTER.fanHalfAngle;
      this.spawnEnemyShot(this.ex[i], this.ey[i] - 14, Math.cos(a) * CASTER.speed, Math.sin(a) * CASTER.speed, CASTER.damage, CASTER.life, ENEMIES[this.etype[i]].chill === true);
    }
  }

  private spawnEnemyPatch(x: number, y: number): void {
    const i = this.epatchNext;
    this.epatchNext = (this.epatchNext + 1) % MAX_ENEMY_PATCHES;
    this.epatchX[i] = x;
    this.epatchY[i] = y;
    this.epatchR[i] = CRAWLER.radius;
    this.epatchLife[i] = CRAWLER.life;
    this.epatchMax[i] = CRAWLER.life;
    this.epatchAlive[i] = 1;
  }

  private updateEnemyPatches(dt: number): void {
    for (let i = 0; i < MAX_ENEMY_PATCHES; i++) {
      if (!this.epatchAlive[i]) continue;
      this.epatchLife[i] -= dt;
      if (this.epatchLife[i] <= 0) {
        this.epatchAlive[i] = 0;
        continue;
      }
      if (!this.playerCanBeHurt()) continue;
      const dx = this.px - this.epatchX[i];
      const dy = this.py - this.epatchY[i];
      const r = this.epatchR[i];
      if (dx * dx + dy * dy >= r * r) continue;
      const dmg = this.armourDamage(CRAWLER.damage * TUNING.enemyDamageMul * this.damageTakenMul);
      this.hp -= dmg;
      this.damageTaken += dmg;
      this.lastHurtBy = 'hazard';
      this.iframes = PLAYER_IFRAMES;
      this.events.playerHurt++;
      this.addWrath(dmg);
      this.triggerMartyrNova();
      break;
    }
  }

  /** The Ash Bomber's fuse: hurts the player via its hazard, and nearby enemies on detonation. */
  private explodeBomber(i: number): void {
    this.ehazard[i] = -1;
    this.ebombFuse[i] = 0;
    if (!this.ealive[i]) return;
    const x = this.ex[i];
    const y = this.ey[i];
    const r = BOMBER.radius;
    this.events.explosions.push(x, y, r);
    // It dies without dropping a gem, including if a chained pyre kills it during this blast.
    this.enogem[i] = 1;
    // Reverse so a killed imp's slot swap cannot make the loop skip another imp.
    for (let k = this.aliveList.length - 1; k >= 0; k--) {
      const j = this.aliveList[k];
      if (j === i || !this.ealive[j]) continue;
      const dx = this.ex[j] - x;
      const dy = this.ey[j] - y;
      if (dx * dx + dy * dy <= r * r) this.damageEnemy(j, BOMBER.explosionDamage, 0, 0, 'explosion', -1, true);
    }
    this.damageEnemy(i, this.ehp[i] + 1, 0, 0, 'explosion', -1, true);
  }

  private contactDamage(_dt: number): void {
    if (!this.playerCanBeHurt()) return;
    const pr = this.hero.radius;
    let hit = -1;
    this.forEachNear(this.px, this.py, pr + 30, (i) => {
      const r = pr + this.erad[i];
      const dx = this.ex[i] - this.px;
      const dy = this.ey[i] - this.py;
      if (dx * dx + dy * dy < r * r) {
        if (ENEMIES[this.etype[i]].damage <= 0) return; // harmless contact (Ash Bomber)
        hit = i;
        return true;
      }
    });
    if (hit >= 0) {
      const def = ENEMIES[this.etype[hit]];
      const dmg = this.armourDamage(def.damage * (this.eelite[hit] ? 1.5 : 1) * TUNING.enemyDamageMul * this.damageTakenMul);
      this.hp -= dmg;
      this.damageTaken += dmg;
      this.lastHurtBy = 'contact';
      this.iframes = PLAYER_IFRAMES;
      this.events.playerHurt++;
      this.addWrath(dmg);
      if (this.hasRelic('thorned-crown')) this.damageEnemy(hit, 30, 0, 0, 'bolt', -1, true);
      const thorns = this.ranks.thornguard ?? 0;
      if (thorns > 0) {
        this.damageEnemy(hit, ([8, 14, 20][thorns - 1] ?? 8) * this.stats.damageMul, 0, 0, 'thorns');
      }
      this.triggerMartyrNova();
    }
  }

  /** Martyr's Bell: a damaging nova bursts from the player whenever they are hurt. */
  private triggerMartyrNova(): void {
    if (!this.hasRelic('martyrs-bell')) return;
    const r = 110;
    const dmg = 20 * this.stats.damageMul;
    this.events.novas.push(this.px, this.py, r);
    const cy = this.py - 18;
    this.forEachNear(this.px, this.py, r, (i) => {
      if (!this.ealive[i]) return;
      const dx = this.ex[i] - this.px;
      const dy = this.ey[i] - 10 - cy;
      if (dx * dx + dy * dy < r * r) this.damageEnemy(i, dmg, 0, 0, 'nova');
    });
  }

  // ---------------------------------------------------------------- damage

  damageEnemy(i: number, dmg: number, kx = 0, ky = 0, source: DamageSource = 'bolt', bullet = -1, ignoreBigTarget = false): void {
    if (!this.ealive[i]) return;
    // Cinder Brand is a single multiplier before the boss-only big-target one.
    const brand = this.ranks['cinder-brand'] ?? 0;
    if (brand > 0 && this.ebrand[i] > 0) dmg *= 1 + TUNING.pyromancer.brandBonus[brand - 1];
    if (!ignoreBigTarget && i === this.bossSlot) dmg *= TUNING.bigTargetMul[source];
    // A nearby warding elite halves damage from every source; multiple wardings do not stack.
    const wardR2 = AFFIXES.warding.radius * AFFIXES.warding.radius;
    for (let k = 0; k < this.wardSources.length; k++) {
      const j = this.wardSources[k];
      if (j === i || !this.ealive[j] || !(this.eaffix[j] & AFFIXES.warding.bit)) continue;
      const dx = this.ex[i] - this.ex[j];
      const dy = this.ey[i] - this.ey[j];
      if (dx * dx + dy * dy <= wardR2) {
        dmg *= AFFIXES.warding.damageMul;
        break;
      }
    }
    this.ehp[i] -= dmg;
    this.events.damage.push(i, dmg);
    if (source !== 'burn') {
      // Burn ticks every step: flashing or logging a hit per tick would keep the enemy white.
      this.eflash[i] = 0.08;
      this.events.hits.push(this.ex[i], this.ey[i]);
    }
    const kl = Math.sqrt(kx * kx + ky * ky);
    if (kl > 0) {
      const push = 6 / this.emass[i];
      this.ex[i] += (kx / kl) * push;
      this.ey[i] += (ky / kl) * push;
    }
    const kindled = this.ranks['kindled-wounds'] ?? 0;
    if (source !== 'burn' && kindled > 0) {
      this.eburn[i] = 3;
      this.eburnDps[i] = [4, 6, 8][kindled - 1] ?? 4;
    }
    if (this.ehp[i] <= 0) this.killEnemy(i, source, bullet);
  }

  private updateBurn(dt: number): void {
    for (let k = this.aliveList.length - 1; k >= 0; k--) {
      const i = this.aliveList[k];
      if (this.eburn[i] <= 0) continue;
      const dps = this.eburnDps[i];
      this.eburn[i] -= dt;
      this.damageEnemy(i, dps * dt, 0, 0, 'burn');
    }
  }

  // ---------------------------------------------------------------- meteors & patches

  /** Call a meteor down on a point; it lands 0.5 s later. */
  spawnMeteor(x: number, y: number): void {
    const i = this.meteorNext;
    this.meteorNext = (this.meteorNext + 1) % MAX_METEORS;
    this.mx[i] = x;
    this.my[i] = y;
    this.mtimer[i] = 0.5;
    this.malive[i] = 1;
  }

  private updateMeteors(dt: number): void {
    for (let i = 0; i < MAX_METEORS; i++) {
      if (!this.malive[i]) continue;
      this.mtimer[i] -= dt;
      if (this.mtimer[i] > 0) continue;
      this.malive[i] = 0;
      const x = this.mx[i];
      const y = this.my[i];
      const r = meteorRadius(this);
      const dmg = meteorDamage(this);
      this.events.meteors.push(x, y, r);
      this.forEachNear(x, y, r, (j) => {
        if (!this.ealive[j]) return;
        const dx = this.ex[j] - x;
        const dy = this.ey[j] - 10 - y;
        if (dx * dx + dy * dy < r * r) this.damageEnemy(j, dmg, 0, 0, 'meteor');
      });
    }
  }

  /** Leave burning ground where a foe burned to death. */
  spawnBurnPatch(x: number, y: number): void {
    const rank = this.ranks['cinderfall'] ?? 0;
    if (rank <= 0) return;
    const i = this.patchNext;
    this.patchNext = (this.patchNext + 1) % MAX_PATCHES;
    this.patchX[i] = x;
    this.patchY[i] = y;
    this.patchR[i] = 30 * this.stats.areaMul;
    const life = [2, 3, 4][rank - 1] ?? 2;
    this.patchLife[i] = life;
    this.patchMax[i] = life;
    this.patchTick[i] = 0.25;
    this.patchDps[i] = this.kindledDps();
    this.patchAlive[i] = 1;
  }

  /** Cinder Heart's dash trail: a Cinderfall-like patch at a fixed 6 dps. */
  private spawnRelicBurnPatch(x: number, y: number): void {
    const i = this.patchNext;
    this.patchNext = (this.patchNext + 1) % MAX_PATCHES;
    this.patchX[i] = x;
    this.patchY[i] = y;
    this.patchR[i] = 30 * this.stats.areaMul;
    this.patchLife[i] = 2;
    this.patchMax[i] = 2;
    this.patchTick[i] = 0.25;
    this.patchDps[i] = 6;
    this.patchAlive[i] = 1;
  }

  private kindledDps(): number {
    const kindled = this.ranks['kindled-wounds'] ?? 1;
    return [4, 6, 8][kindled - 1] ?? 4;
  }

  private updatePatches(dt: number): void {
    for (let i = 0; i < MAX_PATCHES; i++) {
      if (!this.patchAlive[i]) continue;
      this.patchLife[i] -= dt;
      if (this.patchLife[i] <= 0) {
        this.patchAlive[i] = 0;
        continue;
      }
      this.patchTick[i] -= dt;
      if (this.patchTick[i] > 0) continue;
      this.patchTick[i] = 0.25;
      const x = this.patchX[i];
      const y = this.patchY[i];
      const r = this.patchR[i];
      const dps = this.patchDps[i];
      this.forEachNear(x, y, r, (j) => {
        if (!this.ealive[j]) return;
        const dx = this.ex[j] - x;
        const dy = this.ey[j] - y;
        if (dx * dx + dy * dy >= r * r) return;
        this.eburn[j] = 3;
        this.eburnDps[j] = dps;
      });
    }
  }

  // ---------------------------------------------------------------- bullets

  spawnBullet(x: number, y: number, vx: number, vy: number, dmg: number, pierce: number, life = 1.4, kind = 0, chain = 0, radius = 6): number {
    const i = this.bFree.pop();
    if (i === undefined) return -1;
    this.bx[i] = x;
    this.by[i] = y;
    this.bvx[i] = vx;
    this.bvy[i] = vy;
    this.blife[i] = life;
    this.bdmg[i] = dmg;
    this.bpierce[i] = pierce;
    this.blastHit[i] = -1;
    this.bkind[i] = kind;
    this.bember[i] = 0;
    this.bchain[i] = chain;
    this.bradius[i] = radius;
    this.balive[i] = 1;
    this.bulletCount++;
    return i;
  }

  private freeBullet(i: number): void {
    this.balive[i] = 0;
    this.bFree.push(i);
    this.bulletCount--;
  }

  /** Start an Ember Lance thrust. Returns its pool slot, or -1 when the pool is full. */
  spawnThrust(x: number, y: number, dx: number, dy: number, len: number, halfWidth: number, dmg: number): number {
    const i = this.tFree.pop();
    if (i === undefined) return -1;
    const d = Math.hypot(dx, dy) || 1;
    this.tx[i] = x;
    this.ty[i] = y;
    this.tdx[i] = dx / d;
    this.tdy[i] = dy / d;
    this.tlen[i] = 0;
    this.tmax[i] = len;
    this.thalf[i] = halfWidth;
    this.tdmg[i] = dmg;
    this.tage[i] = 0;
    this.thitCount[i] = 0;
    this.talive[i] = 1;
    return i;
  }

  private freeThrust(i: number): void {
    this.talive[i] = 0;
    this.tFree.push(i);
  }

  private updateThrusts(dt: number): void {
    for (let t = 0; t < MAX_THRUSTS; t++) {
      if (!this.talive[t]) continue;
      this.tage[t] += dt;
      if (this.tage[t] >= LANCE.hold) {
        onLanceExpired(this, t);
        this.freeThrust(t);
        continue;
      }
      const len = (this.tlen[t] = this.tmax[t] * Math.min(1, this.tage[t] / LANCE.extend));
      const ox = this.tx[t];
      const oy = this.ty[t];
      const dx = this.tdx[t];
      const dy = this.tdy[t];
      const half = this.thalf[t];
      // Sample along the segment so forEachNear only visits cells the beam can touch.
      const steps = Math.max(1, Math.ceil(len / 48));
      for (let s = 0; s <= steps; s++) {
        const along = (s / steps) * len;
        const sx = ox + dx * along;
        const sy = oy + dy * along;
        this.forEachNear(sx, sy, half + 32, (i) => {
          if (!this.ealive[i]) return;
          const count = this.thitCount[t];
          for (let k = 0; k < count; k++) if (this.thitList[t * 64 + k] === i) return;
          if (count >= 64) return;
          const bx = this.ex[i] - ox;
          const by = this.ey[i] - 10 - oy;
          const proj = Math.max(0, Math.min(len, bx * dx + by * dy));
          const cx = bx - dx * proj;
          const cy = by - dy * proj;
          const r = half + this.erad[i];
          if (cx * cx + cy * cy >= r * r) return;
          this.thitList[t * 64 + count] = i;
          this.thitCount[t] = count + 1;
          this.damageEnemy(i, this.tdmg[t], this.tdx[t] * 300, this.tdy[t] * 300, 'lance', -1);
        });
      }
    }
  }

  private moveBullets(dt: number): void {
    for (let b = 0; b < MAX_BULLETS; b++) {
      if (!this.balive[b]) continue;
      this.blife[b] -= dt;
      if (this.blife[b] <= 0) {
        if (this.bkind[b] === 0) onBoltExpired(this, b);
        this.freeBullet(b);
        continue;
      }
      // Seeking Embers: turn a live Ember Bolt toward the nearest foe, keeping its speed.
      const seek = this.bember[b] ? (this.ranks['seeking-embers'] ?? 0) : 0;
      if (seek > 0) {
        let target = -1;
        let bestD = 160 * 160;
        // Never steer back at the foe just hit (a piercing bolt would loop through it again),
        // and never lock onto the boss: homing is for clearing the swarm.
        this.forEachNear(this.bx[b], this.by[b], 160, (i) => {
          if (!this.ealive[i] || i === this.blastHit[b] || i === this.bossSlot) return;
          const dx = this.ex[i] - this.bx[b];
          const dy = this.ey[i] - 10 - this.by[b];
          const d2 = dx * dx + dy * dy;
          if (d2 < bestD) {
            bestD = d2;
            target = i;
          }
        });
        if (target >= 0) {
          const speed = Math.hypot(this.bvx[b], this.bvy[b]);
          const current = Math.atan2(this.bvy[b], this.bvx[b]);
          const wanted = Math.atan2(this.ey[target] - 10 - this.by[b], this.ex[target] - this.bx[b]);
          const diff = Math.atan2(Math.sin(wanted - current), Math.cos(wanted - current));
          const maxTurn = ([3.5, 7][seek - 1] ?? 3.5) * dt;
          const angle = current + Math.max(-maxTurn, Math.min(maxTurn, diff));
          this.bvx[b] = Math.cos(angle) * speed;
          this.bvy[b] = Math.sin(angle) * speed;
        }
      }
      const x = (this.bx[b] += this.bvx[b] * dt);
      const y = (this.by[b] += this.bvy[b] * dt);
      const radius = this.bradius[b];

      let hit = -1;
      this.forEachNear(x, y, radius + 30, (i) => {
        if (!this.ealive[i] || i === this.blastHit[b]) return;
        const r = radius + this.erad[i];
        // Enemies are drawn standing on (ex, ey); aim at their body, a bit above the feet.
        const dx = this.ex[i] - x;
        const dy = this.ey[i] - 10 - y;
        if (dx * dx + dy * dy < r * r) {
          hit = i;
          return true;
        }
      });
      if (hit < 0) continue;
      const source: DamageSource = this.bkind[b] === 0 ? 'bolt' : 'shard';
      this.damageEnemy(hit, this.bdmg[b], this.bvx[b], this.bvy[b], source, b);
      if (this.bember[b] && (this.ranks['cinder-brand'] ?? 0) > 0) this.ebrand[hit] = 4;
      if (this.bkind[b] === 0) onBoltHit(this, b, hit);
      this.blastHit[b] = hit;
      if (this.bpierce[b] > 0) this.bpierce[b]--;
      else this.freeBullet(b);
    }
  }

  /** Nearest living foe in range. */
  nearestEnemy(maxDist: number): number {
    let best = -1;
    let bestD = maxDist * maxDist;
    for (let k = 0; k < this.aliveList.length; k++) {
      const i = this.aliveList[k];
      const dx = this.ex[i] - this.px;
      const dy = this.ey[i] - this.py;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  }

  // ---------------------------------------------------------------- enemy shots

  spawnEnemyShot(x: number, y: number, vx: number, vy: number, dmg: number, life: number, chill = false): number {
    const i = this.sFree.pop();
    if (i === undefined) return -1;
    this.sx[i] = x;
    this.sy[i] = y;
    this.svx[i] = vx;
    this.svy[i] = vy;
    this.slife[i] = life;
    this.sdmg[i] = dmg;
    this.schill[i] = chill ? 1 : 0;
    this.salive[i] = 1;
    this.shotCount++;
    this.events.enemyShots++;
    return i;
  }

  private freeShot(i: number): void {
    this.salive[i] = 0;
    this.sFree.push(i);
    this.shotCount--;
  }

  /** Remove an enemy shot that was blocked or eaten without hitting the player. */
  destroyEnemyShot(i: number): void {
    if (this.salive[i]) this.freeShot(i);
  }

  private updateEnemyShots(dt: number): void {
    const hitR = this.hero.radius + 7;
    const hitR2 = hitR * hitR;
    for (let i = 0; i < MAX_ENEMY_SHOTS; i++) {
      if (!this.salive[i]) continue;
      this.slife[i] -= dt;
      if (this.slife[i] <= 0) {
        this.freeShot(i);
        continue;
      }
      const x = (this.sx[i] += this.svx[i] * dt);
      const y = (this.sy[i] += this.svy[i] * dt);
      if (blockerAt(this, x, y)) {
        // A landmark gives cover: enemy shots that fly into it are spent.
        this.freeShot(i);
        continue;
      }
      const dx = x - this.px;
      const dy = y - this.py;
      if (dx * dx + dy * dy >= hitR2) continue;
      if (!this.playerCanBeHurt()) {
        // A dash ghosts through shots: they pass by instead of being consumed.
        if (this.dashInvuln > 0) continue;
        this.freeShot(i);
        continue;
      }
      const dmg = this.armourDamage(this.sdmg[i] * TUNING.enemyDamageMul * this.damageTakenMul);
      this.hp -= dmg;
      this.damageTaken += dmg;
      this.lastHurtBy = 'shot';
      this.iframes = PLAYER_IFRAMES;
      if (this.schill[i]) {
        this.chillTimer = CHILL.time;
        this.events.chills++;
      }
      this.events.playerHurt++;
      this.addWrath(dmg);
      this.triggerMartyrNova();
      this.freeShot(i);
    }
  }

  // ---------------------------------------------------------------- hazards

  /**
   * Starts a telegraphed hazard. `warn` plays the `telegraph` sound, for bosses
   * alone. It is off by default, because attacks that come all run long (lava vents, roots) played it
   * without a pause; their glowing circle is their warning. Those also set `quiet` on the hazard, so
   * their eruptions make no sound either.
   */
  addHazard(kind: HazardKind, x: number, y: number, r: number, angle: number, arc: number, telegraph: number, damage: number, owner = -1, warn = false): number {
    for (let i = 0; i < this.hazards.length; i++) {
      const h = this.hazards[i];
      if (h.alive) continue;
      h.kind = kind;
      h.x = x;
      h.y = y;
      h.r = r;
      h.angle = angle;
      h.arc = arc;
      h.telegraph = telegraph;
      h.total = telegraph;
      h.damage = damage;
      h.born = this.time;
      h.alive = true;
      h.owner = owner;
      h.length = 0;
      h.width = 0;
      h.nova = false;
      h.vent = false;
      h.quiet = false;
      if (warn) this.events.telegraphs++;
      return i;
    }
    return -1;
  }

  /** A rectangular line hazard: starts at (x, y), runs `length` along `angle`, `width` across. */
  addLineHazard(x: number, y: number, angle: number, length: number, width: number, telegraph: number, damage: number, owner = -1): number {
    const h = this.addHazard('line', x, y, width / 2, angle, 0, telegraph, damage, owner, damage > 0);
    if (h >= 0) {
      this.hazards[h].length = length;
      this.hazards[h].width = width;
    }
    return h;
  }

  private updateHazards(dt: number): void {
    for (let i = 0; i < this.hazards.length; i++) {
      const h = this.hazards[i];
      if (!h.alive) continue;
      h.telegraph -= dt;
      if (h.telegraph > 0) continue;
      if (h.damage > 0 && this.playerCanBeHurt()) {
        const dx = this.px - h.x;
        const dy = this.py - h.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        let inside = d < h.r;
        if (h.kind === 'line') {
          const cos = Math.cos(h.angle);
          const sin = Math.sin(h.angle);
          const along = dx * cos + dy * sin;
          const perp = Math.abs(-dx * sin + dy * cos);
          inside = along >= 0 && along <= h.length && perp <= h.width / 2;
        } else if (inside && h.kind === 'cone') {
          let da = Math.atan2(dy, dx) - h.angle;
          da = Math.atan2(Math.sin(da), Math.cos(da));
          inside = Math.abs(da) < h.arc / 2;
        }
        if (inside) {
          // Bulwark: the Warden braces against ground hazards (root bursts, boss circles) and takes half.
          const braced = this.hero.passive === 'bulwark' ? 0.5 : 1;
          const dmg = this.armourDamage(h.damage * braced * TUNING.enemyDamageMul * this.damageTakenMul);
          this.hp -= dmg;
          this.damageTaken += dmg;
          this.lastHurtBy = 'hazard';
          this.iframes = PLAYER_IFRAMES;
          this.events.playerHurt++;
          this.addWrath(dmg);
          this.triggerMartyrNova();
        }
      }
      if (h.vent) {
        // Reverse order so a killed enemy's slot swap cannot make the loop skip another one.
        const r2 = h.r * h.r;
        for (let k = this.aliveList.length - 1; k >= 0; k--) {
          const j = this.aliveList[k];
          if (!this.ealive[j]) continue;
          const dx = this.ex[j] - h.x;
          const dy = this.ey[j] - h.y;
          if (dx * dx + dy * dy <= r2) this.damageEnemy(j, TUNING.vent.enemyDamage, 0, 0, 'vent');
        }
      }
      this.events.hazardHits.push(h.x, h.y, h.r);
      if (h.quiet) this.events.quietHits++;
      if (h.nova) {
        for (let k = 0; k < AFFIXES.deathNova.shots; k++) {
          const a = (k / AFFIXES.deathNova.shots) * Math.PI * 2;
          this.spawnEnemyShot(
            h.x,
            h.y,
            Math.cos(a) * AFFIXES.deathNova.shotSpeed,
            Math.sin(a) * AFFIXES.deathNova.shotSpeed,
            AFFIXES.deathNova.shotDamage,
            AFFIXES.deathNova.shotLife,
          );
        }
      }
      h.alive = false;
      if (h.owner >= 0 && this.ealive[h.owner] && ENEMIES[this.etype[h.owner]].behaviour === 'bomber') this.explodeBomber(h.owner);
    }
  }

  // ---------------------------------------------------------------- gems, chests & levels

  spawnGem(x: number, y: number, val: number): number {
    const p = gemSpawnPosition(this, x, y);
    x = p.x;
    y = p.y;
    let i = this.gFree.pop();
    if (i === undefined) {
      // Pool full: fold the value into the nearest existing gem instead of dropping it.
      let best = 0;
      let bestD = Infinity;
      for (let g = 0; g < MAX_GEMS; g++) {
        const d = (this.gx[g] - x) ** 2 + (this.gy[g] - y) ** 2;
        if (d < bestD) {
          bestD = d;
          best = g;
        }
      }
      this.gval[best] += val;
      return best;
    }
    this.gx[i] = x;
    this.gy[i] = y;
    this.gval[i] = val;
    this.galive[i] = 1;
    this.gpulled[i] = 0;
    this.gemCount++;
    return i;
  }

  private updateGems(dt: number): void {
    this.gemMergeTimer += dt;
    if (this.gemMergeTimer >= 0.5) {
      this.gemMergeTimer -= 0.5;
      this.mergeGems();
    }
    const mag2 = this.stats.magnet * this.stats.magnet;
    const pick2 = (this.hero.radius + 8) ** 2;
    for (let g = 0; g < MAX_GEMS; g++) {
      if (!this.galive[g]) continue;
      const dx = this.px - this.gx[g];
      const dy = this.py - this.gy[g];
      const d2 = dx * dx + dy * dy;
      if (d2 < pick2) {
        this.galive[g] = 0;
        this.gFree.push(g);
        this.gemCount--;
        this.gainXp(this.gval[g]);
        this.events.gemsPicked++;
        continue;
      }
      if (!this.gpulled[g] && d2 < mag2) this.gpulled[g] = 1;
      if (this.gpulled[g]) {
        const d = Math.sqrt(d2);
        const sp = 420 * dt;
        this.gx[g] += (dx / d) * Math.min(sp, d);
        this.gy[g] += (dy / d) * Math.min(sp, d);
      }
    }
  }

  /**
   * Fold nearby unpulled embers together so a long run leaves a few dozen gems
   * instead of hundreds. Deterministic: index order, no rng. Value is preserved.
   */
  private mergeGems(): void {
    const radius = this.gemCount > 300 ? 48 : 28;
    const r2 = radius * radius;
    for (let i = 0; i < MAX_GEMS; i++) {
      if (!this.galive[i] || this.gpulled[i]) continue;
      for (let j = i + 1; j < MAX_GEMS; j++) {
        if (!this.galive[j] || this.gpulled[j]) continue;
        const dx = this.gx[i] - this.gx[j];
        const dy = this.gy[i] - this.gy[j];
        if (dx * dx + dy * dy > r2) continue;
        this.gval[i] += this.gval[j];
        this.galive[j] = 0;
        this.gFree.push(j);
        this.gemCount--;
      }
    }
  }

  private spawnChest(x: number, y: number): void {
    const i = this.cFree.pop();
    if (i === undefined) return;
    this.cx[i] = x;
    this.cy[i] = y;
    this.calive[i] = 1;
    this.cpulled[i] = 0;
    this.chestCount++;
  }

  private updateChests(dt: number): void {
    const mag2 = this.stats.magnet * this.stats.magnet;
    const pick2 = (this.hero.radius + 14) ** 2;
    for (let c = 0; c < MAX_CHESTS; c++) {
      if (!this.calive[c]) continue;
      const dx = this.px - this.cx[c];
      const dy = this.py - this.cy[c];
      const d2 = dx * dx + dy * dy;
      if (d2 < pick2) {
        this.calive[c] = 0;
        this.cFree.push(c);
        this.chestCount--;
        this.openChest();
        continue;
      }
      if (!this.cpulled[c] && d2 < mag2) this.cpulled[c] = 1;
      if (this.cpulled[c]) {
        const d = Math.sqrt(d2) || 1;
        const sp = 420 * dt;
        this.cx[c] += (dx / d) * Math.min(sp, d);
        this.cy[c] += (dy / d) * Math.min(sp, d);
      }
    }
  }

  /**
   * A picked-up chest rolls two unowned relics on its own RNG (bot runs must not
   * touch w.rng here). With no relics left it behaves exactly like the old chest:
   * one pending level-up, resolved at the end of the step.
   */
  private openChest(): void {
    this.rerolls++;
    this.events.chests++;
    const pool = RELICS.filter((r) => !this.hasRelic(r.id)).map((r) => r.id);
    if (pool.length === 0) {
      this.pendingLevels++;
      return;
    }
    this.relicChoices = [];
    while (this.relicChoices.length < 2 && pool.length > 0) {
      const k = this.relicRng.int(pool.length);
      this.relicChoices.push(pool.splice(k, 1)[0]);
    }
    this.state = 'chest';
  }

  hasRelic(id: string): boolean {
    return this.relics.includes(id);
  }

  /** Take the relic at `index` from an open chest choice. */
  takeRelic(index: number): void {
    if (this.state !== 'chest') return;
    const id = this.relicChoices[index];
    if (!id) return;
    this.applyRelic(id);
    this.relics.push(id);
    this.returnFromChest();
  }

  /** Take the level-up a chest would have given before relics existed. */
  takeChestLevel(): void {
    if (this.state !== 'chest') return;
    this.pendingLevels++;
    this.returnFromChest();
  }

  /** Close a chest choice; a queued level-up opens straight away, as it used to. */
  private returnFromChest(): void {
    this.relicChoices = [];
    this.state = 'playing';
    if (this.pendingLevels > 0) this.openLevelUp();
  }

  /** Apply one relic's boon and cost immediately, in the order relics are taken. */
  private applyRelic(id: string): void {
    switch (id) {
      case 'glass-ember':
        this.stats.damageMul *= 1.5;
        this.stats.maxHp *= 0.7;
        this.hp = Math.min(this.hp, this.stats.maxHp);
        break;
      case 'ashen-pact':
        this.xpMul *= 1.3;
        this.enemySpeedMul *= 1.15;
        break;
      case 'hollow-crown':
        this.stats.damageMul *= 0.85;
        break;
      case 'wick-of-haste':
        this.stats.cooldownMul *= 0.8;
        this.dashCooldownMul *= 1.4;
        break;
      case 'cinder-heart':
        this.dashCooldownMul *= 1.2;
        break;
      case 'grave-lantern':
        this.stats.magnet *= 1.8;
        this.stats.maxHp -= 10;
        this.hp = Math.min(this.hp, this.stats.maxHp);
        break;
      case 'martyrs-bell':
        this.damageTakenMul *= 1.2;
        break;
      case 'molten-shell':
        this.stats.maxHp += 40;
        this.heal(40);
        break;
      case 'thorned-crown':
        this.banishes = Math.max(0, this.banishes - 1);
        break;
      case 'ember-tithe':
        this.rerolls += 2;
        this.nextLevelupCards = 2;
        break;
    }
  }

  private gainXp(v: number): void {
    this.xp += v * this.xpMul;
    while (this.xp >= this.xpNext) {
      this.xp -= this.xpNext;
      this.level++;
      this.xpNext = xpForLevel(this.level);
      this.pendingLevels++;
      this.events.levelUps++;
    }
  }

  private openLevelUp(): void {
    let picks = rollChoices(this);
    if (picks.length > 0 && this.nextLevelupCards > 0) {
      picks = picks.slice(0, this.nextLevelupCards);
      this.nextLevelupCards = 0;
    }
    if (picks.length === 0) {
      this.pendingLevels = 0;
      return;
    }
    this.choices = picks;
    this.state = 'levelup';
  }

  choose(index: number): void {
    if (this.state !== 'levelup') return;
    const u = this.choices[index];
    if (!u) return;
    applyUpgrade(this, u.id);
    this.choices = [];
    this.pendingLevels--;
    this.state = 'playing';
    if (this.pendingLevels > 0) this.openLevelUp();
  }

  /** Spend one reroll charge to replace the current offers. */
  reroll(): void {
    if (this.state !== 'levelup' || this.rerolls <= 0) return;
    this.rerolls--;
    this.choices = rollChoices(this);
    this.events.rerolls++;
  }

  /** Ban a choice for the rest of the run and roll a fresh set (free). */
  banish(index: number): void {
    if (this.state !== 'levelup' || this.banishes <= 0) return;
    const u = this.choices[index];
    if (!u) return;
    this.banishes--;
    this.banished.push(u.id);
    this.choices = rollChoices(this);
  }

  /** Forgo the offer for 15 hp and close this level-up. */
  skip(): void {
    if (this.state !== 'levelup') return;
    this.heal(15);
    this.choices = [];
    this.pendingLevels--;
    this.state = 'playing';
    if (this.pendingLevels > 0) this.openLevelUp();
  }
}

export function xpForLevel(level: number): number {
  return Math.round(TUNING.xpBase + (level - 1) * TUNING.xpLinear + (level - 1) ** TUNING.xpPow);
}
