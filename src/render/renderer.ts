// PixiJS renderer. Reads World state each frame and mirrors it onto pooled sprites
// (one sprite per sim slot). It never mutates the sim.
import { Application, BitmapFont, BitmapText, Container, Sprite, Texture, TilingSprite } from 'pixi.js';
import { AFFIXES, AFFIX_ORDER, BOMBER, CASTER, CHARGER, ENEMIES, HEROES, IMP_SPIT, ROOTER, type HeroDef } from '../content/defs';
import type { RealmDef } from '../content/realms';
import { BLOCKER_STYLES, ICE, SHRINE, THICKET, VENT } from '../content/objects';
import { LANCE, orbitPositions, meteorRadius } from '../sim/weapons';
import {
  MAX_BULLETS,
  MAX_CHESTS,
  MAX_CRESCENTS,
  MAX_ENEMIES,
  MAX_ENEMY_PATCHES,
  MAX_ENEMY_SHOTS,
  MAX_GEMS,
  MAX_HAZARDS,
  MAX_METEORS,
  MAX_PATCHES,
  MAX_THRUSTS,
  type World,
} from '../sim/world';
import {
  bakeChargerLine,
  bakeChestArrow,
  bakeEnemyShot,
  bakeGem,
  bakeShade,
  loadTexture,
  bakeHazardCircle,
  bakeBellMarker,
  bakeMarkerCircle,
  bakeHazardCone,
  bakeIceSheet,
  bakeOrb,
  bakeRing,
  bakeShadow,
  loadFx,
  loadUnits,
  type UnitArt,
  type UnitPose,
} from './bake';

/** How much of the world is visible: half the screen diagonal shows this many world units. */
const VIEW_HALF_DIAGONAL = 500;
const GROUND_TILE = 540; // world units per painted ground tile
const SHADE_TILE = 1730;
const ART_OVERSAMPLE = 2.5; // baked texture px per world unit of sprite height
const MAX_FX = 160;
const SHRINE_DOTS = 36;
const SHRINE_BURST_LIFE = 0.6;
/** Heroes that ride something instead of walking (the art has no walk cycle). Render-only. */
const MOUNTS: Record<string, { tex: string; width: number; lift: number; wisp: number }> = {
  shadowblade: { tex: 'assets/units/shadow-board.webp', width: 84, lift: 9, wisp: 0x9a5cff },
  // The Warden's boots are visible, so he glides on a floating sun-sigil dais.
  warden: { tex: 'assets/units/warden-dais.webp', width: 74, lift: 8, wisp: 0xffc060 },
};
const WISPS = 16;
const WISP_LIFE = 0.45;
const ELITE_ARROWS = 4;
/** Pulled embers fade from 40% to 8% alpha over this distance from the hero. */
const GEM_FADE_DIST = 160;
const MAX_SLASH_FX = 24;
const SLASH_FX_LIFE = 0.18;
const SNOW_FLAKES = 160;
const VENT_SPRITES = 12;
/** The Warden's cleave lingers longer: a heavy sweep should read as one big swing. */
const CLEAVE_FX_LIFE = 0.3;
const ORBIT_SPRITES = 16;
const DASH_GHOSTS = 4;
const DASH_GHOST_INTERVAL = 0.04;
const DASH_GHOST_LIFE = 0.2;
const CHARGER_LINES = 64;
/** Seconds an enemy takes to settle back after its strike; a boss holds the blow longer. */
const STRIKE_TIME = 0.28;
const BOSS_STRIKE_TIME = 0.5;
const THICKET_SPRITES = 32;
const BRAND_MARKS = 64;
const DAMAGE_POOL = 40;
const DAMAGE_LIFE = 0.6;
const DAMAGE_RISE = 18;
const DAMAGE_INTERVAL = 0.2;
const DAMAGE_FONT = 'EmberswarmDamage';

interface Fx {
  sprite: Sprite;
  life: number;
  max: number;
  grow: number;
}

interface Ghost {
  sprite: Sprite;
  life: number;
  max: number;
}

interface NovaFx {
  sprite: Sprite;
  life: number;
  max: number;
  r: number;
}

interface SlashFx {
  sprite: Sprite;
  life: number;
  max: number;
  size: number;
  warden: boolean;
}

interface DamageNumber {
  sprite: BitmapText;
  life: number;
  max: number;
  baseY: number;
}

/** The first affix in canonical AFFIX_ORDER, used for the elite glow tint. */
function firstAffixTint(mask: number): number {
  for (const id of AFFIX_ORDER) if (mask & AFFIXES[id].bit) return AFFIXES[id].tint;
  return 0xffffff;
}

export class Renderer {
  readonly app = new Application();
  private world!: Container;
  private thicketLayer = new Container();
  private ground!: TilingSprite;
  private shade!: TilingSprite;
  private shadowLayer = new Container();
  private hazardLayer = new Container();
  private gemLayer = new Container();
  private glowLayer = new Container();
  private ghostLayer = new Container();
  private unitLayer = new Container();
  private bulletLayer = new Container();
  private shotLayer = new Container();
  private novaLayer = new Container();
  private fxLayer = new Container();
  private dmgLayer = new Container();
  private screenLayer = new Container();

  private units!: Record<string, UnitArt>;
  private enemyArt: UnitArt[] = [];
  /** Attack movement by enemy slot: 1 while it winds up, then the seconds left of its strike. */
  private wasWinding = new Uint8Array(MAX_ENEMIES);
  private strike = new Float32Array(MAX_ENEMIES);
  /** Which way each attacker faced when it began: attacks don't turn to follow the player. */
  private attackFace = new Int8Array(MAX_ENEMIES);
  /** Length of the boss's current windup, read when it starts. */
  private bossWindup = 0;
  private shadowTex!: Texture;
  private boltTex!: Texture;
  private shotTex!: Texture;
  private circleTex!: Texture;
  private markerTex!: Texture;
  private coneTex!: Texture;
  private chargerLineTex!: Texture;
  private ringTex!: Texture;
  private arrowTex!: Texture;
  private flareTex!: Texture;
  private slashTex!: Texture;
  private heavySlashTex!: Texture;
  private blockerTexes: Texture[] = [];
  private shrineTex!: Texture;
  private iceTex!: Texture;
  private ventTex!: Texture;
  private thicketTexes: Texture[] = [];
  private thicketSprites: Sprite[] = [];
  private iceSprites: Sprite[] = [];
  private ventSprites: Sprite[] = [];
  private ventGlows: Sprite[] = [];

  private blockerSprites: Sprite[] = [];
  private blockerShadows: Sprite[] = [];
  private shrineSprites: Sprite[] = [];
  private shrineShadows: Sprite[] = [];
  private shrineRings: Sprite[] = [];
  private shrineFlames: Sprite[] = [];
  private shrineDots: Sprite[] = [];
  private shrineBursts: { ring: Sprite; flash: Sprite; x: number; y: number; age: number }[] = [];
  private shrineSeen = new WeakSet<object>();
  private spiritTex!: Texture;
  private enemySprites: Sprite[] = [];
  private enemyShadows: Sprite[] = [];
  private eliteGlows: Sprite[] = [];
  private wardingRings: Sprite[] = [];
  private bulletSprites: Sprite[] = [];
  private thrustSprites: Sprite[] = [];
  private thrustCores: Sprite[] = [];
  private gemSprites: Sprite[] = [];
  private gemGlows: Sprite[] = [];
  private chestSprites: Sprite[] = [];
  private chestRings: Sprite[] = [];
  private chestArrows: Sprite[] = [];
  private eliteArrows: Sprite[] = [];
  private shotSprites: Sprite[] = [];
  private hazardSprites: Sprite[] = [];
  private meteorMarkers: Sprite[] = [];
  private meteorSprites: Sprite[] = [];
  private meteorTrails: Sprite[][] = [];
  private meteorImpacts: { sprite: Sprite; x: number; y: number; r: number; life: number; max: number }[] = [];
  private patchSprites: Sprite[] = [];
  private enemyPatchSprites: Sprite[] = [];
  private chargerLines: Sprite[] = [];
  private orbitSprites: Sprite[] = [];
  private orbitBuf = new Float32Array(ORBIT_SPRITES * 2);
  private crescentSprites: Sprite[] = [];
  private fx: Fx[] = [];
  private ghosts: Ghost[] = [];
  private ghostNext = 0;
  private ghostTimer = 0;
  private lastDashTime = 0;
  private novas: NovaFx[] = [];
  private novaNext = 0;
  private slashes: SlashFx[] = [];
  private slashNext = 0;
  private dmgTexts: DamageNumber[] = [];
  private dmgNext = 0;
  private dmgPending = new Float32Array(MAX_ENEMIES);
  private dmgWait = new Float32Array(MAX_ENEMIES);
  private dmgX = new Float32Array(MAX_ENEMIES);
  private dmgY = new Float32Array(MAX_ENEMIES);
  private damageMode: 'off' | 'big' | 'all' = 'big';
  private fxTex!: Texture;
  private player!: Sprite;
  private playerShadow!: Sprite;
  private wardArc!: Sprite;
  private facingChevron!: Sprite;
  private wardFlash = 0;
  private shakeLife = 0;
  /** Frostveil snowfall: pooled screen-space flakes that drift with the ground, under the units. */
  private snowLayer = new Container();
  private snow: { s: Sprite; x: number; y: number; vx: number; vy: number }[] = [];
  private snowOn = false;
  private snowCamX = 0;
  private snowCamY = 0;
  private blazeGlow!: Sprite;
  private brandMarks: Sprite[] = [];
  private board!: Sprite;
  private boardTexes: Record<string, Texture> = {};
  private wisps: { sprite: Sprite; life: number }[] = [];
  private wispNext = 0;
  private wispTimer = 0;
  private lean = 0;
  private playerArt!: UnitArt;

  zoom = 1;
  private clock = 0;

  async init(parent: HTMLElement, hero: HeroDef, realm: RealmDef): Promise<void> {
    await this.app.init({
      resizeTo: window,
      background: realm.colors.ground,
      // A full-window Retina canvas at 2 costs 1.8x the pixels of 1.5, and heats a laptop, for detail nobody sees in a fight.
      resolution: Math.min(window.devicePixelRatio || 1, 1.5),
      autoDensity: true,
      antialias: false,
      preference: 'webgl',
    });
    parent.appendChild(this.app.canvas);

    const heights: Record<string, number> = {};
    for (const h of Object.values(HEROES)) heights[h.sprite] = h.height * ART_OVERSAMPLE;
    for (const e of ENEMIES) heights[e.sprite] = e.height * ART_OVERSAMPLE;
    const [units, fxTex, flareTex, slashTex, groundTex, heavySlashTex] = await Promise.all([
      loadUnits(Object.keys(heights), heights),
      loadFx('fire-burst', 96),
      loadFx('holy-flare', 96),
      loadFx('slash', 128),
      loadTexture(realm.ground),
      loadFx('slash-heavy', 128),
    ]);
    for (const [id, m] of Object.entries(MOUNTS)) this.boardTexes[id] = await loadTexture(m.tex);
    const [objectTexes, ventTex] = await Promise.all([
      Promise.all([
        ...BLOCKER_STYLES.map((style) => loadTexture(style.file)),
        loadTexture(realm.shrine),
        ...THICKET.files.map((file) => loadTexture(file)),
      ]),
      loadTexture('assets/objects/lava-crack.webp'),
    ]);
    this.blockerTexes = objectTexes.slice(0, BLOCKER_STYLES.length);
    this.shrineTex = objectTexes[BLOCKER_STYLES.length];
    this.thicketTexes = objectTexes.slice(BLOCKER_STYLES.length + 1);
    this.ventTex = ventTex;
    this.units = units;
    this.fxTex = fxTex;
    this.flareTex = flareTex;
    this.slashTex = slashTex;
    this.heavySlashTex = heavySlashTex;
    this.enemyArt = ENEMIES.map((e) => units[e.sprite]);
    this.playerArt = units[hero.sprite];
    this.shadowTex = bakeShadow();
    this.boltTex = bakeOrb(32, '#fff6dc', 'rgba(255,120,40,0.85)');
    this.spiritTex = bakeOrb(32, '#ffffff', 'rgba(255,255,255,0.7)');
    this.ringTex = bakeRing();
    this.shotTex = bakeEnemyShot();
    this.circleTex = bakeHazardCircle();
    this.iceTex = bakeIceSheet();
    this.markerTex = bakeMarkerCircle();
    this.coneTex = bakeHazardCone();
    this.chargerLineTex = bakeChargerLine();
    this.arrowTex = bakeChestArrow();
    const gemTex = bakeGem();
    await this.installDamageFont();

    this.ground = new TilingSprite({ texture: groundTex, width: 1, height: 1 });
    this.shade = new TilingSprite({ texture: bakeShade(7), width: 1, height: 1 });
    this.app.stage.addChild(this.ground, this.shade, this.snowLayer);

    this.world = new Container();
    this.unitLayer.sortableChildren = true;
    this.world.addChild(
      this.thicketLayer,
      this.shadowLayer,
      this.hazardLayer,
      this.gemLayer,
      this.glowLayer,
      this.ghostLayer,
      this.unitLayer,
      this.bulletLayer,
      this.novaLayer,
      this.fxLayer,
      this.shotLayer,
      this.dmgLayer,
    );
    this.app.stage.addChild(this.world, this.screenLayer);
    for (let i = 0; i < SNOW_FLAKES; i++) {
      const s = new Sprite(this.spiritTex);
      s.anchor.set(0.5);
      s.tint = 0xdff3ff;
      const k = (i * 0.6180339) % 1;
      s.scale.set((0.1 + k * 0.14) * 1.4);
      s.alpha = 0.25 + k * 0.3;
      s.visible = false;
      this.snowLayer.addChild(s);
      this.snow.push({ s, x: ((i * 0.7548776) % 1) * 1920, y: ((i * 0.5698403) % 1) * 1080, vx: -8 - k * 10, vy: (22 + k * 26) * 1.25 });
    }
    this.applyRealmLook(realm);
    for (let i = 0; i < THICKET_SPRITES; i++) {
      const s = new Sprite(Texture.EMPTY);
      s.anchor.set(0.5);
      s.visible = false;
      this.thicketLayer.addChild(s);
      this.thicketSprites.push(s);
    }
    // Black ice is its own baked glassy sheet, not the thicket tinted blue.
    for (let i = 0; i < THICKET_SPRITES; i++) {
      const s = new Sprite(this.iceTex);
      s.anchor.set(0.5);
      s.visible = false;
      this.thicketLayer.addChild(s);
      this.iceSprites.push(s);
    }
    // Ashen Reach lava vents: a ground decal plus a glow that brightens through the telegraph.
    for (let i = 0; i < VENT_SPRITES; i++) {
      const s = new Sprite(this.ventTex);
      s.anchor.set(0.5);
      s.visible = false;
      this.thicketLayer.addChild(s);
      this.ventSprites.push(s);
      const glow = new Sprite(this.spiritTex);
      glow.anchor.set(0.5);
      glow.blendMode = 'add';
      glow.tint = 0xff7a2a;
      glow.visible = false;
      this.glowLayer.addChild(glow);
      this.ventGlows.push(glow);
    }

    for (let i = 0; i < MAX_ENEMIES; i++) {
      const sh = new Sprite(this.shadowTex);
      sh.anchor.set(0.5);
      sh.visible = false;
      this.shadowLayer.addChild(sh);
      this.enemyShadows.push(sh);
      const s = new Sprite(Texture.EMPTY);
      s.visible = false;
      this.unitLayer.addChild(s);
      this.enemySprites.push(s);
    }
    // Map objects: fixed pools created once, like the enemy sprites. A 3×3 active-cell window
    // holds up to 90 blocker pieces, so the blocker pool is 96.
    for (let i = 0; i < 96; i++) {
      const shd = new Sprite(this.shadowTex);
      shd.anchor.set(0.5);
      shd.visible = false;
      this.shadowLayer.addChild(shd);
      this.blockerShadows.push(shd);
      const s = new Sprite(Texture.EMPTY);
      s.visible = false;
      this.unitLayer.addChild(s);
      this.blockerSprites.push(s);
    }
    for (let i = 0; i < 12; i++) {
      const shd = new Sprite(this.shadowTex);
      shd.anchor.set(0.5);
      shd.visible = false;
      this.shadowLayer.addChild(shd);
      this.shrineShadows.push(shd);
      const s = new Sprite(Texture.EMPTY);
      s.visible = false;
      this.unitLayer.addChild(s);
      this.shrineSprites.push(s);
      const ring = new Sprite(this.markerTex);
      ring.anchor.set(0.5);
      ring.tint = 0x9fd0ff;
      ring.visible = false;
      this.hazardLayer.addChild(ring);
      this.shrineRings.push(ring);
      const flame = new Sprite(this.spiritTex);
      flame.anchor.set(0.5);
      flame.blendMode = 'add';
      flame.tint = 0x9fd0ff;
      flame.visible = false;
      this.glowLayer.addChild(flame);
      this.shrineFlames.push(flame);
    }
    // Shrine charge arc: dots around the ring of the shrine being charged, lit clockwise from the top.
    for (let i = 0; i < SHRINE_DOTS; i++) {
      const d = new Sprite(this.spiritTex);
      d.anchor.set(0.5);
      d.blendMode = 'add';
      d.tint = 0xcfe8ff;
      d.visible = false;
      this.fxLayer.addChild(d);
      this.shrineDots.push(d);
    }
    // Capture burst: an expanding pale-blue ring plus a short flash.
    for (let i = 0; i < 2; i++) {
      const ring = new Sprite(this.markerTex);
      ring.anchor.set(0.5);
      ring.tint = 0xbfe2ff;
      ring.visible = false;
      this.fxLayer.addChild(ring);
      const flash = new Sprite(this.spiritTex);
      flash.anchor.set(0.5);
      flash.blendMode = 'add';
      flash.tint = 0xbfe2ff;
      flash.visible = false;
      this.fxLayer.addChild(flash);
      this.shrineBursts.push({ ring, flash, x: 0, y: 0, age: SHRINE_BURST_LIFE });
    }
    // Elite auras are a small reused pool, not one sprite per sim slot.
    for (let i = 0; i < 32; i++) {
      const gl = new Sprite(this.boltTex);
      gl.anchor.set(0.5);
      gl.blendMode = 'add';
      gl.visible = false;
      this.glowLayer.addChild(gl);
      this.eliteGlows.push(gl);
    }
    // Warding auras: the nova ring texture, pooled like the elite glows.
    for (let i = 0; i < 32; i++) {
      const ring = new Sprite(this.ringTex);
      ring.anchor.set(0.5);
      ring.blendMode = 'add';
      ring.tint = AFFIXES.warding.tint;
      ring.alpha = 0.25;
      ring.visible = false;
      this.glowLayer.addChild(ring);
      this.wardingRings.push(ring);
    }
    for (let i = 0; i < MAX_GEMS; i++) {
      const s = new Sprite(gemTex);
      s.anchor.set(0.5);
      s.scale.set(0.55);
      s.visible = false;
      this.gemLayer.addChild(s);
      this.gemSprites.push(s);
      const glow = new Sprite(this.boltTex);
      glow.anchor.set(0.5);
      glow.blendMode = 'add';
      glow.tint = 0xfff6dc;
      glow.alpha = 0.4;
      glow.visible = false;
      this.glowLayer.addChild(glow);
      this.gemGlows.push(glow);
    }
    for (let i = 0; i < MAX_CHESTS; i++) {
      const ring = new Sprite(this.ringTex);
      ring.anchor.set(0.5);
      ring.blendMode = 'add';
      ring.tint = 0xffd27a;
      ring.alpha = 0.35;
      ring.visible = false;
      this.gemLayer.addChild(ring);
      this.chestRings.push(ring);
      const s = new Sprite(this.flareTex);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      s.visible = false;
      this.gemLayer.addChild(s);
      this.chestSprites.push(s);
      const arrow = new Sprite(this.arrowTex);
      arrow.anchor.set(0.5);
      arrow.visible = false;
      this.screenLayer.addChild(arrow);
      this.chestArrows.push(arrow);
    }
    for (let i = 0; i < ELITE_ARROWS; i++) {
      // Live elites get an ember-red edge arrow so the player can hunt them for their chest.
      const arrow = new Sprite(this.arrowTex);
      arrow.anchor.set(0.5);
      arrow.tint = 0xff5a2a;
      arrow.visible = false;
      this.screenLayer.addChild(arrow);
      this.eliteArrows.push(arrow);
    }
    for (let i = 0; i < MAX_BULLETS; i++) {
      const s = new Sprite(this.boltTex);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      s.visible = false;
      this.bulletLayer.addChild(s);
      this.bulletSprites.push(s);
    }
    for (let i = 0; i < MAX_THRUSTS; i++) {
      // White-hot blue flame, so the lance never reads like the orange charger dash line.
      const glow = new Sprite(this.spiritTex);
      glow.anchor.set(0, 0.5);
      glow.blendMode = 'add';
      glow.tint = 0x5cc4ff;
      glow.visible = false;
      this.bulletLayer.addChild(glow);
      this.thrustSprites.push(glow);
      const core = new Sprite(this.spiritTex);
      core.anchor.set(0, 0.5);
      core.blendMode = 'add';
      core.tint = 0xffffff;
      core.visible = false;
      this.bulletLayer.addChild(core);
      this.thrustCores.push(core);
    }
    for (let i = 0; i < MAX_ENEMY_SHOTS; i++) {
      const s = new Sprite(this.shotTex);
      s.anchor.set(0.5);
      s.visible = false;
      this.shotLayer.addChild(s);
      this.shotSprites.push(s);
    }
    for (let i = 0; i < MAX_HAZARDS; i++) {
      const s = new Sprite(this.circleTex);
      s.anchor.set(0.5);
      s.visible = false;
      this.hazardLayer.addChild(s);
      this.hazardSprites.push(s);
    }
    // Player-owned ground markers: dim gold so they never read as boss telegraphs.
    const bellMarkerTex = bakeBellMarker();
    for (let i = 0; i < MAX_METEORS; i++) {
      const m = new Sprite(bellMarkerTex);
      m.anchor.set(0.5);
      m.tint = 0xffc860;
      m.alpha = 0.5;
      m.visible = false;
      this.hazardLayer.addChild(m);
      this.meteorMarkers.push(m);
      const meteor = new Sprite(this.spiritTex);
      meteor.anchor.set(0.5);
      meteor.blendMode = 'add';
      meteor.tint = 0xffd27a;
      meteor.visible = false;
      this.fxLayer.addChild(meteor);
      this.meteorSprites.push(meteor);
      const trails: Sprite[] = [];
      for (let k = 0; k < 3; k++) {
        const trail = new Sprite(this.spiritTex);
        trail.anchor.set(0.5);
        trail.blendMode = 'add';
        trail.tint = 0xffd27a;
        trail.visible = false;
        this.fxLayer.addChild(trail);
        trails.push(trail);
      }
      this.meteorTrails.push(trails);
    }
    for (let i = 0; i < 12; i++) {
      const s = new Sprite(this.fxTex);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      s.visible = false;
      this.fxLayer.addChild(s);
      this.meteorImpacts.push({ sprite: s, x: 0, y: 0, r: 0, life: 0, max: 0.35 });
    }
    for (let i = 0; i < MAX_PATCHES; i++) {
      const p = new Sprite(this.markerTex);
      p.anchor.set(0.5);
      p.tint = 0xffa040;
      p.visible = false;
      this.hazardLayer.addChild(p);
      this.patchSprites.push(p);
    }
    for (let i = 0; i < MAX_ENEMY_PATCHES; i++) {
      const p = new Sprite(this.circleTex);
      p.anchor.set(0.5);
      p.tint = 0xa04030; // darker, duller than bomber/boss telegraphs: lingering ground, not a blast
      p.visible = false;
      this.hazardLayer.addChild(p);
      this.enemyPatchSprites.push(p);
    }
    for (let i = 0; i < CHARGER_LINES; i++) {
      const l = new Sprite(this.chargerLineTex);
      l.anchor.set(0, 0.5);
      l.visible = false;
      this.hazardLayer.addChild(l);
      this.chargerLines.push(l);
    }
    for (let i = 0; i < ORBIT_SPRITES; i++) {
      const s = new Sprite(this.boltTex);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      s.visible = false;
      this.bulletLayer.addChild(s);
      this.orbitSprites.push(s);
    }
    for (let i = 0; i < MAX_CRESCENTS; i++) {
      const s = new Sprite(this.slashTex);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      s.tint = 0x9a5cff;
      s.visible = false;
      this.fxLayer.addChild(s);
      this.crescentSprites.push(s);
    }
    for (let i = 0; i < 8; i++) {
      const s = new Sprite(this.ringTex);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      s.visible = false;
      this.novaLayer.addChild(s);
      this.novas.push({ sprite: s, life: 0, max: 0.25, r: 0 });
    }
    for (let i = 0; i < MAX_FX; i++) {
      const s = new Sprite(this.fxTex);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      s.visible = false;
      this.fxLayer.addChild(s);
      this.fx.push({ sprite: s, life: 0, max: 1, grow: 1 });
    }
    for (let i = 0; i < MAX_SLASH_FX; i++) {
      const s = new Sprite(this.slashTex);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      s.visible = false;
      this.fxLayer.addChild(s);
      this.slashes.push({ sprite: s, life: 0, max: SLASH_FX_LIFE, size: 1, warden: false });
    }
    for (let i = 0; i < DAMAGE_POOL; i++) {
      const text = new BitmapText({ text: '', style: { fontFamily: DAMAGE_FONT, fontSize: 14 } });
      text.anchor.set(0.5, 1);
      text.visible = false;
      this.dmgLayer.addChild(text);
      this.dmgTexts.push({ sprite: text, life: 0, max: DAMAGE_LIFE, baseY: 0 });
    }

    this.playerShadow = new Sprite(this.shadowTex);
    this.playerShadow.anchor.set(0.5);
    this.shadowLayer.addChild(this.playerShadow);
    // Warden Sun Ward: a gold arc on the smoking side, briefly brighter when it blocks.
    this.wardArc = new Sprite(this.slashTex);
    this.wardArc.anchor.set(0.5);
    this.wardArc.blendMode = 'add';
    this.wardArc.tint = 0xffd46a;
    this.wardArc.visible = false;
    this.glowLayer.addChild(this.wardArc);
    // A faint chevron on the ground shows where the Warden's cleave and ward point.
    this.facingChevron = new Sprite(this.arrowTex);
    this.facingChevron.anchor.set(0.5);
    this.facingChevron.tint = 0xffd27a;
    this.facingChevron.alpha = 0.32;
    this.facingChevron.scale.set(0.3);
    this.facingChevron.visible = false;
    this.shadowLayer.addChild(this.facingChevron);
    // Pyromancer Blaze: a warm additive glow under the hero, pulsing gently.
    this.blazeGlow = new Sprite(this.boltTex);
    this.blazeGlow.anchor.set(0.5);
    this.blazeGlow.blendMode = 'add';
    this.blazeGlow.tint = 0xff9a3a;
    this.blazeGlow.visible = false;
    this.glowLayer.addChild(this.blazeGlow);
    // Cinder Brand marks sit above branded foes; pooled and culled with their enemies.
    for (let i = 0; i < BRAND_MARKS; i++) {
      const s = new Sprite(this.boltTex);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      s.tint = 0xff8a3a;
      s.visible = false;
      this.fxLayer.addChild(s);
      this.brandMarks.push(s);
    }
    for (let i = 0; i < WISPS; i++) {
      const s = new Sprite(this.boltTex);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      s.tint = 0x9a5cff;
      s.visible = false;
      this.shadowLayer.addChild(s);
      this.wisps.push({ sprite: s, life: 0 });
    }
    this.board = new Sprite(Texture.EMPTY);
    this.board.anchor.set(0.5, 0.5);
    this.board.visible = false;
    this.unitLayer.addChild(this.board);
    this.player = new Sprite(this.playerArt.normal);
    this.player.anchor.set(this.playerArt.anchorX, 0.97);
    this.unitLayer.addChild(this.player);
    for (let i = 0; i < DASH_GHOSTS; i++) {
      const s = new Sprite(this.playerArt.flash);
      s.anchor.set(this.playerArt.anchorX, 0.97);
      s.tint = 0xffb070;
      s.visible = false;
      this.ghostLayer.addChild(s);
      this.ghosts.push({ sprite: s, life: 0, max: DASH_GHOST_LIFE });
    }
  }

  /** Swap the visible realm: background colour and ground texture. */
  async setRealm(realm: RealmDef): Promise<void> {
    this.app.renderer.background.color = realm.colors.ground;
    this.applyRealmLook(realm);
    const [groundTex, shrineTex] = await Promise.all([loadTexture(realm.ground), loadTexture(realm.shrine)]);
    this.ground.texture = groundTex;
    this.shrineTex = shrineTex;
  }

  /** Realm-only look: Frostveil snowfall and its cold edge tint (a body class read by style.css). */
  private applyRealmLook(realm: RealmDef): void {
    this.snowOn = realm.id === 'frostveil';
    for (const f of this.snow) f.s.visible = this.snowOn;
    document.body.classList.toggle('realm-frostveil', this.snowOn);
  }

  /** Install the one bitmap font the damage numbers use; never create Text per frame. */
  private async installDamageFont(): Promise<void> {
    let cinzel = false;
    try {
      await document.fonts.load('600 14px Cinzel');
      cinzel = document.fonts.check('600 14px Cinzel');
    } catch { /* fonts unavailable: fall back to a bold serif */ }
    BitmapFont.install({
      name: DAMAGE_FONT,
      style: {
        fontFamily: cinzel ? 'Cinzel' : 'serif',
        fontWeight: cinzel ? '600' : 'bold',
        fontSize: 14,
        fill: '#ffffff',
        stroke: { color: '#1a0406', width: 2 },
      },
      chars: '0123456789',
      resolution: 2,
      padding: 2,
    });
  }

  /** Whether a spot in the world is in view. */
  isOnScreen(w: World, x: number, y: number): boolean {
    const { width, height } = this.app.screen;
    return Math.abs(x - w.px) * this.zoom < width / 2 && Math.abs(y - (w.py - 16)) * this.zoom < height / 2;
  }

  /** Off / Big targets / All damage numbers. */
  setDamageMode(mode: 'off' | 'big' | 'all'): void {
    this.damageMode = mode;
    if (mode === 'off') {
      this.dmgPending.fill(0);
      this.dmgWait.fill(0);
    }
  }

  /** Switch the player's baked unit art when a different hero is chosen. */
  setHero(hero: HeroDef): void {
    const art = this.units[hero.sprite];
    if (!art) return;
    this.playerArt = art;
    this.player.texture = art.normal;
    this.player.anchor.set(art.anchorX, 0.97);
    for (const g of this.ghosts) g.sprite.texture = art.flash;
  }

  /** How far through its windup an enemy is, 0 (not attacking) to 1 (about to strike). */
  private windup(w: World, i: number): number {
    if (i === w.bossSlot) {
      if (w.bossMode !== 'wind') return (this.bossWindup = 0);
      this.bossWindup = Math.max(this.bossWindup, w.bossTimer);
      return Math.max(0.01, 1 - w.bossTimer / this.bossWindup);
    }
    const behaviour = ENEMIES[w.etype[i]].behaviour;
    if (w.ewind[i] > 0) return 1 - w.ewind[i] / (behaviour === 'caster' ? CASTER : IMP_SPIT).windup || 0.01;
    if (w.echarge[i] === 1) return 1 - w.echargeTimer[i] / CHARGER.telegraph || 0.01;
    if (w.ebombFuse[i] && w.ehazard[i] >= 0) return 1 - w.hazards[w.ehazard[i]].telegraph / BOMBER.fuse || 0.01;
    // A rooter's circle lands a telegraph after its cooldown restarts.
    if (behaviour === 'rooter') {
      const since = (ROOTER.interval - w.erootCd[i]) / ROOTER.telegraph;
      if (since < 1) return since;
    }
    return 0;
  }

  /** Swap in a painted attack pose, at the same scale as the standing art. */
  private usePose(s: Sprite, art: UnitArt, pose: UnitPose | undefined): boolean {
    if (!pose) return false;
    const k = (art.normal.height * pose.size) / pose.normal.height;
    s.texture = s.texture === art.flash ? pose.flash : pose.normal;
    s.anchor.set(pose.anchorX, 0.97);
    s.scale.set(s.scale.x * k, s.scale.y * k);
    return true;
  }

  /** Lean back and crouch while winding up, then lunge on the frame the attack lands. Transforms only. */
  private attackPose(w: World, i: number, s: Sprite, art: UnitArt, dt: number): void {
    const def = ENEMIES[w.etype[i]];
    const boss = i === w.bossSlot;
    const total = boss ? BOSS_STRIKE_TIME : STRIKE_TIME;
    const wind = this.windup(w, i);
    s.rotation = 0;
    if (wind > 0) {
      if (!this.wasWinding[i]) this.attackFace[i] = Math.sign(s.scale.x);
      this.wasWinding[i] = 1;
      this.strike[i] = 0;
    } else if (this.wasWinding[i]) {
      this.wasWinding[i] = 0;
      this.strike[i] = total;
    }
    if (w.echarge[i] === 2) this.strike[i] = total; // a charger holds its lunge for the whole dash
    if (wind <= 0 && this.strike[i] <= 0) return;
    const face = this.attackFace[i] || 1;
    s.scale.x = Math.abs(s.scale.x) * face;
    if (wind > 0) {
      if (def.behaviour === 'bomber') {
        // A lit bomber swells and shivers instead: it is about to burst.
        s.scale.x *= 1 + 0.35 * wind;
        s.scale.y *= 1 + 0.35 * wind;
        s.position.x += Math.sin(this.clock * 70) * 1.5 * wind;
        return;
      }
      const e = 1 - (1 - wind) * (1 - wind);
      // A painted pose already leans, so it only sinks a little further.
      const painted = this.usePose(s, art, art.windup);
      s.rotation = (painted ? -0.06 : -0.2) * e * face;
      s.scale.x *= 1 + 0.1 * e;
      s.scale.y *= 1 - 0.12 * e;
      s.position.x -= def.height * 0.1 * e * face;
      if (boss && wind > 0.6) s.position.x += Math.sin(this.clock * 60) * 1.5;
      return;
    }
    const p = Math.min(1, (this.strike[i] / total) * 1.4); // held at full reach, then eased back
    const k = p * p * (3 - 2 * p);
    this.strike[i] = Math.max(0, this.strike[i] - dt);
    s.rotation = (this.usePose(s, art, art.strike) ? 0.05 : 0.26) * k * face;
    s.scale.x *= 1 + 0.12 * k;
    s.scale.y *= 1 + 0.05 * k;
    s.position.x += def.height * 0.16 * k * face;
  }

  render(w: World, dt: number): void {
    this.clock += dt;
    const t = this.clock;
    const sw = this.app.screen.width;
    const sh = this.app.screen.height;
    this.zoom = Math.hypot(sw, sh) / 2 / VIEW_HALF_DIAGONAL;
    const z = this.zoom;
    const camX = w.px;
    const camY = w.py - 16;

    this.world.scale.set(z);
    this.world.position.set(sw / 2 - camX * z, sh / 2 - camY * z);
    if (w.events.cleaveHits >= 5) this.shakeLife = 0.12;
    if (this.shakeLife > 0) {
      this.shakeLife = Math.max(0, this.shakeLife - dt);
      const k = this.shakeLife / 0.12;
      this.world.position.x += Math.sin(t * 90) * 2.5 * k;
      this.world.position.y += Math.cos(t * 77) * 2.5 * k;
    }
    this.ground.width = sw;
    this.ground.height = sh;
    // One painted tile spans GROUND_TILE world units; the shade layer repeats at a
    // non-multiple period so the two never line up.
    this.ground.tileScale.set((z * GROUND_TILE) / this.ground.texture.width);
    this.ground.tilePosition.set(sw / 2 - camX * z, sh / 2 - camY * z);
    this.shade.width = sw;
    this.shade.height = sh;
    this.shade.tileScale.set((z * SHADE_TILE) / this.shade.texture.width);
    this.shade.tilePosition.set(sw / 2 - camX * z, sh / 2 - camY * z);
    if (this.snowOn) {
      // Flakes ride with the ground (camera movement) and fall slowly; wrap around the screen.
      const mx = (camX - this.snowCamX) * z;
      const my = (camY - this.snowCamY) * z;
      for (const f of this.snow) {
        f.x = (((f.x - mx + f.vx * dt) % sw) + sw) % sw;
        f.y = (((f.y - my + f.vy * dt) % sh) + sh) % sh;
        f.s.position.set(f.x, f.y);
      }
    }
    this.snowCamX = camX;
    this.snowCamY = camY;

    // View rectangle in world units, plus margin, for culling.
    const hw = sw / z / 2 + 80;
    const hh = sh / z / 2 + 100;

    // Effects budget: count live player fx (fire bursts/explosions, slashes, novas).
    let visibleFx = 0;
    for (const f of this.fx) if (f.life > 0) visibleFx++;
    for (const f of this.slashes) if (f.life > 0) visibleFx++;
    for (const f of this.novas) if (f.life > 0) visibleFx++;
    const fxAlpha = visibleFx > 40 ? 40 / visibleFx : 1;
    const fxScale = visibleFx > 40 ? Math.max(0.7, Math.sqrt(fxAlpha)) : 1;

    // Thorn thickets: ground art under every shadow and unit.
    for (let i = 0; i < this.thicketSprites.length; i++) {
      const s = this.thicketSprites[i];
      const thicket = w.objects.thickets[i];
      if (!thicket) {
        s.visible = false;
        continue;
      }
      const tex = this.thicketTexes[thicket.variant] ?? this.thicketTexes[0];
      s.visible = true;
      s.texture = tex;
      s.position.set(thicket.x, thicket.y);
      s.scale.set(THICKET.drawDiameter / tex.width);
      s.tint = 0xffffff;
    }
    for (let i = 0; i < this.iceSprites.length; i++) {
      const s = this.iceSprites[i];
      const ice = w.objects.ices[i];
      if (!ice) {
        s.visible = false;
        continue;
      }
      s.visible = true;
      s.texture = this.iceTex;
      s.position.set(ice.x, ice.y);
      s.scale.set(ICE.drawDiameter / this.iceTex.width);
      s.tint = 0xffffff;
      s.alpha = ICE.alpha;
    }
    for (let i = 0; i < this.ventSprites.length; i++) {
      const s = this.ventSprites[i];
      const glow = this.ventGlows[i];
      const vent = w.objects.vents[i];
      if (!vent) {
        s.visible = false;
        glow.visible = false;
        continue;
      }
      s.visible = true;
      s.texture = this.ventTex;
      s.position.set(vent.x, vent.y);
      s.scale.set(VENT.drawDiameter / this.ventTex.width);
      s.alpha = 0.9;
      let glowAlpha = 0.12 + 0.04 * Math.sin(t * 3 + i);
      let glowScale = 0.45;
      glow.tint = 0xff7a2a;
      if (vent.telegraphing) {
        const frac = 1 - Math.max(0, vent.timer) / VENT.telegraph;
        glowAlpha = 0.3 + 0.7 * frac;
        glowScale = 0.6 + 0.7 * frac;
        // Flickers faster and turns white-hot as the eruption nears.
        const flicker = 0.5 + 0.5 * Math.sin(t * (14 + 30 * frac));
        glowAlpha = Math.min(1, glowAlpha * (0.75 + 0.25 * flicker));
        if (frac > 0.6) glow.tint = flicker > 0.5 ? 0xffe0a0 : 0xffa040;
      }
      if (vent.flash > 0) {
        const k = vent.flash / 0.35;
        glowAlpha = Math.max(glowAlpha, 0.95 * k);
        glowScale = Math.max(glowScale, 0.35 + 1.8 * k);
      }
      glow.visible = true;
      glow.position.set(vent.x, vent.y);
      glow.scale.set(glowScale);
      glow.alpha = glowAlpha;
    }

    // Hazards (telegraphs sit on the ground under everything else).
    for (let i = 0; i < MAX_HAZARDS; i++) {
      const s = this.hazardSprites[i];
      const h = w.hazards[i];
      if (!h || !h.alive) {
        s.visible = false;
        continue;
      }
      s.visible = true;
      s.position.set(h.x, h.y);
      if (h.kind === 'line') {
        s.texture = this.chargerLineTex;
        s.anchor.set(0, 0.5);
        s.rotation = h.angle;
        s.scale.set(h.length / 256, h.width / 16);
      } else {
        s.texture = h.kind === 'cone' ? this.coneTex : this.circleTex;
        s.anchor.set(0.5);
        s.rotation = h.kind === 'cone' ? h.angle : 0;
        const texR = h.kind === 'cone' ? 124 : 62;
        s.scale.set(h.r / texR);
      }
      s.alpha = 0.35 + 0.65 * (1 - h.telegraph / h.total);
      s.tint = 0xffffff; // every hazard is enemy danger: keep the baked red
    }

    // Charger telegraph: a pooled line along the frozen dash direction.
    let lineNext = 0;
    for (const l of this.chargerLines) l.visible = false;
    for (let k = 0; k < w.aliveList.length; k++) {
      const i = w.aliveList[k];
      if (w.echarge[i] !== 1 || lineNext >= this.chargerLines.length) continue;
      const l = this.chargerLines[lineNext++];
      const progress = 1 - Math.max(0, w.echargeTimer[i]) / CHARGER.telegraph;
      l.visible = true;
      l.position.set(w.ex[i], w.ey[i] - 8);
      l.rotation = Math.atan2(w.echargeDirY[i], w.echargeDirX[i]);
      l.scale.set(CHARGER.dashDistance / 256, 1.6);
      l.alpha = 0.2 + 0.8 * progress;
    }

    // Cinderfall patches: dim hot ground, fading in the last half second.
    for (let i = 0; i < MAX_PATCHES; i++) {
      const s = this.patchSprites[i];
      if (!w.patchAlive[i]) {
        s.visible = false;
        continue;
      }
      s.visible = true;
      s.position.set(w.patchX[i], w.patchY[i]);
      s.scale.set(w.patchR[i] / 62);
      s.alpha = 0.3 * Math.min(1, w.patchLife[i] / 0.5);
    }

    // Enemy ground patches: hostile red, fading in their last half second.
    for (let i = 0; i < MAX_ENEMY_PATCHES; i++) {
      const s = this.enemyPatchSprites[i];
      if (!w.epatchAlive[i]) {
        s.visible = false;
        continue;
      }
      s.visible = true;
      s.position.set(w.epatchX[i], w.epatchY[i]);
      s.scale.set(w.epatchR[i] / 62);
      s.alpha = 0.5 * Math.min(1, w.epatchLife[i] / 0.5);
    }

    // Brimstone Bell: a gold ground marker, a distinct falling meteor with a trail, and an impact
    // burst that is never faded by the effects budget.
    const meteorR = meteorRadius(w);
    for (let i = 0; i < MAX_METEORS; i++) {
      const marker = this.meteorMarkers[i];
      const meteor = this.meteorSprites[i];
      const trails = this.meteorTrails[i];
      if (!w.malive[i]) {
        marker.visible = false;
        meteor.visible = false;
        for (const trail of trails) trail.visible = false;
        continue;
      }
      const remain = Math.max(0, w.mtimer[i]);
      marker.visible = true;
      marker.position.set(w.mx[i], w.my[i]);
      marker.scale.set(meteorR / 62);
      marker.alpha = remain < 0.12 ? 0.5 + 0.35 * (1 - remain / 0.12) : 0.5;
      const meteorY = w.my[i] - (260 * remain) / 0.5;
      meteor.visible = true;
      meteor.position.set(w.mx[i], meteorY);
      meteor.scale.set(2.2);
      const offsets = [18, 36, 54];
      const alphas = [0.5, 0.3, 0.15];
      const scales = [1.6, 1.2, 0.9];
      for (let k = 0; k < trails.length; k++) {
        trails[k].visible = true;
        trails[k].position.set(w.mx[i], meteorY - offsets[k]);
        trails[k].alpha = alphas[k];
        trails[k].scale.set(scales[k]);
      }
    }

    // Enemies
    for (const g of this.eliteGlows) g.visible = false;
    for (const r of this.wardingRings) r.visible = false;
    for (const m of this.brandMarks) m.visible = false;
    let glowNext = 0;
    let ringNext = 0;
    let brandNext = 0;
    for (let i = 0; i < MAX_ENEMIES; i++) {
      const s = this.enemySprites[i];
      const shd = this.enemyShadows[i];
      if (!w.ealive[i] || Math.abs(w.ex[i] - camX) > hw || Math.abs(w.ey[i] - camY) > hh) {
        s.visible = false;
        shd.visible = false;
        this.wasWinding[i] = 0;
        this.strike[i] = 0;
        continue;
      }
      const type = w.etype[i];
      const def = ENEMIES[type];
      const art = this.enemyArt[type];
      const elite = w.eelite[i] === 1;
      const winding = w.ewind[i] > 0;
      s.visible = true;
      shd.visible = true;
      s.texture = w.eflash[i] > 0 ? art.flash : art.normal;
      let tint = def.tint ?? 0xffffff;
      if (w.eburn[i] > 0) tint = 0xffa070;
      if (elite) tint = 0xffd27a;
      if (winding) tint = 0xff4020;
      s.tint = tint;
      s.anchor.set(art.anchorX, 0.97);
      const base = (def.height / art.normal.height) * (elite ? 1.35 : 1) * (winding ? 1.15 : 1);
      // Walk bob as a transform: squash and stretch, phase offset per slot.
      const ph = t * 9 + i * 1.7;
      const bob = Math.sin(ph) * 0.05;
      const face = w.px < w.ex[i] ? -1 : 1;
      s.scale.set(base * (1 - bob * 0.5) * face, base * (1 + bob));
      s.position.set(w.ex[i], w.ey[i]);
      this.attackPose(w, i, s, art, dt);
      s.zIndex = w.ey[i];
      shd.position.set(w.ex[i], w.ey[i]);
      shd.scale.set((def.radius * (elite ? 1.35 : 1) * 2.4) / 64);
      if (elite && glowNext < this.eliteGlows.length) {
        const glow = this.eliteGlows[glowNext++];
        glow.visible = true;
        glow.position.set(w.ex[i], w.ey[i] - def.height * 0.4);
        glow.scale.set(3);
        glow.tint = firstAffixTint(w.eaffix[i]);
        glow.alpha = 0.475 + 0.125 * Math.sin(t * 5 + i);
      }
      if (elite && w.eaffix[i] & AFFIXES.warding.bit && ringNext < this.wardingRings.length) {
        const ring = this.wardingRings[ringNext++];
        ring.visible = true;
        ring.position.set(w.ex[i], w.ey[i] - 4);
        ring.scale.set((AFFIXES.warding.radius * 2) / 128);
      }
      if (w.ebrand[i] > 0 && brandNext < this.brandMarks.length) {
        const mark = this.brandMarks[brandNext++];
        mark.visible = true;
        mark.position.set(w.ex[i], w.ey[i] - def.height * (elite ? 1.15 : 0.92));
        mark.scale.set(0.42 + 0.06 * Math.sin(t * 8 + i));
        mark.alpha = 0.55;
      }
    }

    // Map objects: blocker formations and shrine altars, each sorted by its base y.
    for (let i = 0; i < this.blockerSprites.length; i++) {
      const s = this.blockerSprites[i];
      const shd = this.blockerShadows[i];
      const b = w.objects.blockers[i];
      if (!b) {
        s.visible = false;
        shd.visible = false;
        continue;
      }
      const style = BLOCKER_STYLES[b.style];
      const tex = this.blockerTexes[b.style];
      s.visible = true;
      s.texture = tex;
      s.anchor.set(0.5, style.anchorY);
      s.scale.set(style.drawHeight / tex.height);
      s.position.set(b.x, b.y);
      s.zIndex = b.y;
      shd.visible = true;
      shd.position.set(b.x, b.y);
      shd.scale.set((b.r * 2.4) / 64);
    }
    const buffActive = w.shrineBuff !== null;
    const charging = { frac: 0, x: 0, y: 0 };
    for (let i = 0; i < this.shrineSprites.length; i++) {
      const s = this.shrineSprites[i];
      const shd = this.shrineShadows[i];
      const ring = this.shrineRings[i];
      const shrine = w.objects.shrines[i];
      if (!shrine) {
        s.visible = false;
        shd.visible = false;
        ring.visible = false;
        continue;
      }
      s.visible = true;
      s.texture = this.shrineTex;
      s.anchor.set(0.5, 0.9);
      s.scale.set(SHRINE.drawHeight / this.shrineTex.height);
      s.position.set(shrine.x, shrine.y);
      s.zIndex = shrine.y;
      s.alpha = shrine.used ? 0.45 : 1;
      shd.visible = true;
      shd.position.set(shrine.x, shrine.y);
      shd.scale.set((SHRINE.radius * 1.2) / 64);
      ring.visible = !shrine.used;
      const frac = shrine.used ? 0 : shrine.charge / SHRINE.charge;
      if (ring.visible) {
        ring.position.set(shrine.x, shrine.y);
        ring.scale.set((SHRINE.radius * 2) / 128);
        ring.alpha = buffActive ? 0.12 : 0.3 + 0.6 * frac;
      }
      // The spirit flame swells and brightens while it charges.
      const flame = this.shrineFlames[i];
      flame.visible = !shrine.used && !buffActive;
      if (flame.visible) {
        const flicker = 1 + 0.08 * Math.sin(t * 13 + i) + 0.05 * Math.sin(t * 21 + i * 2);
        flame.position.set(shrine.x, shrine.y - SHRINE.drawHeight * 0.78);
        flame.scale.set((0.9 + 1.4 * frac) * flicker);
        flame.alpha = 0.25 + 0.6 * frac;
      }
      if (frac > charging.frac) {
        charging.frac = frac;
        charging.x = shrine.x;
        charging.y = shrine.y;
      }
      // Capture: the first frame a shrine we saw unused shows as used.
      if (!this.shrineSeen.has(shrine)) {
        this.shrineSeen.add(shrine);
        if (shrine.used) (shrine as { burstDone?: boolean }).burstDone = true;
      }
      const tagged = shrine as { burstDone?: boolean };
      if (shrine.used && !tagged.burstDone) {
        tagged.burstDone = true;
        const b = this.shrineBursts[0].age >= SHRINE_BURST_LIFE ? this.shrineBursts[0] : this.shrineBursts[1];
        b.x = shrine.x;
        b.y = shrine.y;
        b.age = 0;
      }
    }
    for (let k = 0; k < SHRINE_DOTS; k++) {
      const d = this.shrineDots[k];
      const lit = charging.frac > 0 && k < Math.floor(charging.frac * SHRINE_DOTS + 0.0001);
      d.visible = lit;
      if (!lit) continue;
      const a = -Math.PI / 2 + (k / SHRINE_DOTS) * Math.PI * 2;
      d.position.set(charging.x + Math.cos(a) * SHRINE.radius, charging.y + Math.sin(a) * SHRINE.radius);
      d.scale.set(k === Math.floor(charging.frac * SHRINE_DOTS) - 1 ? 0.42 : 0.24);
      d.alpha = 0.9;
    }
    for (const b of this.shrineBursts) {
      b.age += dt;
      const live = b.age < SHRINE_BURST_LIFE;
      b.ring.visible = live;
      b.flash.visible = live && b.age < 0.3;
      if (!live) continue;
      const k = b.age / SHRINE_BURST_LIFE;
      b.ring.position.set(b.x, b.y);
      b.ring.scale.set((SHRINE.radius * 2 * (1 + 1.6 * k)) / 128);
      b.ring.alpha = 1 - k;
      b.flash.position.set(b.x, b.y - SHRINE.drawHeight * 0.5);
      b.flash.scale.set(3 + 6 * (b.age / 0.3));
      b.flash.alpha = 0.9 * (1 - b.age / 0.3);
    }

    // Player
    const pa = this.playerArt;
    const pbase = w.hero.height / pa.normal.height;
    const moving = w.pvx !== 0 || w.pvy !== 0;
    const pb = moving ? Math.sin(t * 11) * 0.04 : Math.sin(t * 2.5) * 0.015;
    this.player.texture = w.iframes > 0 && Math.floor(t * 20) % 2 === 0 ? pa.flash : pa.normal;
    this.player.tint = w.dashInvuln > 0 ? 0xffe2b8 : w.chillTimer > 0 ? 0xaad8ff : 0xffffff;
    const mount = MOUNTS[w.hero.id];
    if (mount) {
      // Riding the blade: hover and tilt instead of the walk bob.
      const hover = Math.sin(t * 2.4) * 1;
      const speedNow = Math.sqrt(w.pvx * w.pvx + w.pvy * w.pvy);
      // Ease the lean toward the target instead of snapping with every key press.
      const leanTarget = Math.max(-1, Math.min(1, w.pvy / 200)) * 0.06 * w.facing;
      this.lean += (leanTarget - this.lean) * Math.min(1, dt * 8);
      const lean = this.lean;
      const bt = this.boardTexes[w.hero.id];
      this.board.visible = true;
      this.board.texture = bt;
      const bs = mount.width / bt.width;
      this.board.scale.set(bs * w.facing, bs);
      this.board.rotation = lean;
      this.board.position.set(w.px, w.py - 3 + hover);
      this.board.zIndex = w.py - 0.01;
      this.board.alpha = this.player.alpha;
      this.player.scale.set(pbase * w.facing, pbase);
      this.player.position.set(w.px, w.py - mount.lift + hover);
      this.player.rotation = lean * 0.5;
      // Wisps (violet blade, gold dais) peel off the tail while moving.
      this.wispTimer -= dt;
      if (speedNow > 20 && this.wispTimer <= 0 && w.state === 'playing') {
        this.wispTimer = 0.045;
        const wsp = this.wisps[this.wispNext];
        this.wispNext = (this.wispNext + 1) % WISPS;
        wsp.life = WISP_LIFE;
        wsp.sprite.tint = mount.wisp;
        wsp.sprite.visible = true;
        wsp.sprite.position.set(w.px - (w.pvx / speedNow) * 30, w.py - 3 - (w.pvy / speedNow) * 12);
      }
    } else {
      this.board.visible = false;
      this.player.rotation = 0;
      this.player.scale.set(pbase * (1 - pb * 0.5) * w.facing, pbase * (1 + pb));
      this.player.position.set(w.px, w.py);
    }
    for (const wsp of this.wisps) {
      if (wsp.life <= 0) continue;
      wsp.life -= dt;
      if (wsp.life <= 0) {
        wsp.sprite.visible = false;
        continue;
      }
      const k = wsp.life / WISP_LIFE;
      wsp.sprite.alpha = 0.55 * k;
      wsp.sprite.scale.set(0.5 + (1 - k) * 0.5, 0.35 + (1 - k) * 0.25);
      wsp.sprite.y -= dt * 14;
    }
    this.player.zIndex = w.py;
    this.player.alpha = w.state === 'dead' ? 0.35 : 1;
    this.playerShadow.position.set(w.px, w.py);
    this.playerShadow.scale.set((w.hero.radius * 2.6) / 64);
    if (w.events.wardBlocks > 0) this.wardFlash = 0.14;
    this.wardFlash = Math.max(0, this.wardFlash - dt);
    this.wardArc.visible = w.wardActive && w.state !== 'dead';
    if (this.wardArc.visible) {
      this.wardArc.position.set(w.px, w.py - 14);
      this.wardArc.rotation = w.wardAngle;
      const size = (w.wardOuter * 2) / 128;
      this.wardArc.scale.set(size);
      this.wardArc.alpha = Math.min(0.75, 0.3 + (this.wardFlash / 0.14) * 0.4);
    }
    if (w.hero.id === 'warden' && w.state !== 'dead') {
      this.facingChevron.visible = true;
      this.facingChevron.position.set(w.px + w.aimX * 30, w.py + w.aimY * 20);
      this.facingChevron.rotation = Math.atan2(w.aimY, w.aimX);
    } else {
      this.facingChevron.visible = false;
    }
    const blazing = w.blaze > 0 && w.state !== 'dead';
    this.blazeGlow.visible = blazing;
    if (blazing) {
      this.blazeGlow.position.set(w.px, w.py - 16);
      this.blazeGlow.scale.set(3 + 0.3 * Math.sin(t * 7));
      this.blazeGlow.alpha = 0.4 + 0.12 * Math.sin(t * 5.5);
    }

    // Dash afterimages: a trail of the baked white silhouette, tinted ember gold.
    if (w.dashTime > 0 && this.lastDashTime <= 0) this.ghostTimer = 0;
    this.lastDashTime = w.dashTime;
    if (w.dashTime > 0) {
      this.ghostTimer -= dt;
      if (this.ghostTimer <= 0) {
        const g = this.ghosts[this.ghostNext];
        this.ghostNext = (this.ghostNext + 1) % DASH_GHOSTS;
        g.sprite.visible = true;
        g.sprite.position.set(w.px, w.py);
        g.sprite.scale.set(pbase * w.facing, pbase);
        g.sprite.alpha = 0.5;
        g.life = g.max = DASH_GHOST_LIFE;
        this.ghostTimer += DASH_GHOST_INTERVAL;
      }
    }
    for (const g of this.ghosts) {
      if (g.life <= 0) continue;
      g.life -= dt;
      if (g.life <= 0) {
        g.sprite.visible = false;
        continue;
      }
      g.sprite.alpha = 0.5 * (g.life / g.max);
    }

    // Orbit embers; with Eclipse they read as violet shadow blades stretched along their motion.
    const on = orbitPositions(w, this.orbitBuf);
    const eclipse = (w.ranks['eclipse'] ?? 0) > 0;
    for (let k = 0; k < ORBIT_SPRITES; k++) {
      const s = this.orbitSprites[k];
      if (k >= on) {
        s.visible = false;
        continue;
      }
      s.visible = true;
      s.position.set(this.orbitBuf[k * 2], this.orbitBuf[k * 2 + 1]);
      if (eclipse) {
        const a = Math.atan2(this.orbitBuf[k * 2 + 1] - (w.py - 18), this.orbitBuf[k * 2] - w.px);
        s.rotation = a + Math.PI / 2;
        s.tint = 0x9a5cff;
        s.scale.set(1.9, 0.65);
      } else {
        s.rotation = 0;
        s.tint = 0xffffff;
        s.scale.set(1.1);
      }
    }

    // Crescent waves: the slash sprite travelling along the swing direction, violet.
    for (let i = 0; i < MAX_CRESCENTS; i++) {
      const s = this.crescentSprites[i];
      if (!w.cwalive[i]) {
        s.visible = false;
        continue;
      }
      s.visible = true;
      s.position.set(w.cwx[i], w.cwy[i]);
      s.rotation = Math.atan2(w.cwdy[i], w.cwdx[i]);
      const p = w.cwmax[i] > 0 ? w.cwlife[i] / w.cwmax[i] : 0;
      s.scale.set(1.45, 1.0);
      s.alpha = Math.min(1, p * 2) * fxAlpha;
    }

    // Bullets: stretched along velocity; shards are smaller.
    for (let b = 0; b < MAX_BULLETS; b++) {
      const s = this.bulletSprites[b];
      if (!w.balive[b]) {
        s.visible = false;
        continue;
      }
      s.visible = true;
      s.alpha = w.bulletCount > 150 ? 0.75 : 1;
      s.position.set(w.bx[b], w.by[b]);
      s.rotation = Math.atan2(w.bvy[b], w.bvx[b]);
      if (w.bkind[b] === 1) {
        s.scale.set(0.6, 0.4);
        s.tint = 0xffffff;
      } else {
        s.scale.set(0.95, 0.55);
        s.tint = 0xffffff;
      }
    }

    // Ember Lance thrusts: a beam stretched from the fixed origin to the current tip.
    for (let t = 0; t < MAX_THRUSTS; t++) {
      const glow = this.thrustSprites[t];
      const core = this.thrustCores[t];
      if (!w.talive[t]) {
        glow.visible = false;
        core.visible = false;
        continue;
      }
      glow.visible = true;
      core.visible = true;
      const fade = w.tage[t] < LANCE.hold - 0.12 ? 1 : Math.max(0, (LANCE.hold - w.tage[t]) / 0.12);
      glow.alpha = fade;
      core.alpha = fade * 0.9;
      const rotation = Math.atan2(w.tdy[t], w.tdx[t]);
      glow.position.set(w.tx[t], w.ty[t]);
      glow.rotation = rotation;
      glow.scale.set(w.tlen[t] / 32, (w.thalf[t] * 2) / 32);
      core.position.set(w.tx[t], w.ty[t]);
      core.rotation = rotation;
      core.scale.set(w.tlen[t] / 32, (w.thalf[t] * 0.9) / 32);
    }

    // Enemy shots
    for (let i = 0; i < MAX_ENEMY_SHOTS; i++) {
      const s = this.shotSprites[i];
      if (!w.salive[i]) {
        s.visible = false;
        continue;
      }
      s.visible = true;
      s.position.set(w.sx[i], w.sy[i]);
      s.scale.set(1);
    }

    // Gems: three tiers by accumulated value, with a soft glow on the top tier.
    for (const gl of this.gemGlows) gl.visible = false;
    for (let g = 0; g < MAX_GEMS; g++) {
      const s = this.gemSprites[g];
      if (!w.galive[g] || Math.abs(w.gx[g] - camX) > hw || Math.abs(w.gy[g] - camY) > hh) {
        s.visible = false;
        continue;
      }
      const value = w.gval[g];
      const y = w.gy[g] - 4 + Math.sin(t * 4 + g) * 1.5;
      s.visible = true;
      s.position.set(w.gx[g], y);
      // Embers being pulled in by the magnet fade and shrink as they near the hero, so they never
      // read as something flying at you.
      let fade = 1;
      let shrink = 1;
      if (w.gpulled[g]) {
        const dx = w.gx[g] - w.px;
        const dy = w.gy[g] - w.py;
        const k = Math.min(1, Math.sqrt(dx * dx + dy * dy) / GEM_FADE_DIST);
        fade = 0.08 + 0.32 * k;
        shrink = 0.55 + 0.45 * k;
      }
      s.alpha = fade;
      if (value >= 25) {
        s.scale.set(1 * shrink);
        s.tint = 0xfff6dc;
        const glow = this.gemGlows[g];
        glow.visible = true;
        glow.position.set(w.gx[g], y);
        glow.scale.set(1.6 * shrink);
        glow.alpha = 0.4 * fade;
      } else if (value >= 5) {
        s.scale.set(0.8 * shrink);
        s.tint = 0xffd27a;
      } else {
        s.scale.set(0.55 * shrink);
        s.tint = 0xffffff;
      }
    }

    // Chests: a bigger holy-flare with a pulsing glow and a soft gold ring under it.
    for (let c = 0; c < MAX_CHESTS; c++) {
      const s = this.chestSprites[c];
      const ring = this.chestRings[c];
      if (!w.calive[c]) {
        s.visible = false;
        ring.visible = false;
        continue;
      }
      const y = w.cy[c] - 6 + Math.sin(t * 3 + c) * 2;
      s.visible = true;
      s.position.set(w.cx[c], y);
      s.scale.set(0.65);
      s.alpha = 0.8 + 0.2 * Math.sin(t * 4 + c);
      ring.visible = true;
      ring.position.set(w.cx[c], y + 4);
      ring.scale.set(1.2);
      ring.alpha = 0.35;
    }

    // Off-screen chest arrows: a gold pointer 28 px inside the screen edge.
    for (const arrow of this.chestArrows) arrow.visible = false;
    const margin = 28;
    for (let c = 0; c < MAX_CHESTS; c++) {
      if (!w.calive[c]) continue;
      const dx = (w.cx[c] - camX) * z;
      const dy = (w.cy[c] - 6 - camY) * z;
      const sx = sw / 2 + dx;
      const sy = sh / 2 + dy;
      if (sx >= 0 && sx <= sw && sy >= 0 && sy <= sh) continue;
      const edgeX = dx < 0 ? (sw / 2 - margin) / -dx : (sw / 2 - margin) / dx;
      const edgeY = dy < 0 ? (sh / 2 - margin) / -dy : (sh / 2 - margin) / dy;
      const m = Math.min(edgeX, edgeY);
      const arrow = this.chestArrows[c];
      arrow.visible = true;
      arrow.position.set(sw / 2 + dx * m, sh / 2 + dy * m);
      arrow.rotation = Math.atan2(dy, dx);
      arrow.alpha = 0.9 + 0.1 * Math.sin(t * 5 + c);
      arrow.scale.set(1.5 + 0.15 * Math.sin(t * 5 + c));
    }

    // Off-screen elite arrows (ember red), same placement as the chest arrows.
    for (const arrow of this.eliteArrows) arrow.visible = false;
    let ea = 0;
    for (let k = 0; k < w.aliveList.length && ea < ELITE_ARROWS; k++) {
      const i = w.aliveList[k];
      if (!w.eelite[i]) continue;
      const dx = (w.ex[i] - camX) * z;
      const dy = (w.ey[i] - 20 - camY) * z;
      const sx = sw / 2 + dx;
      const sy = sh / 2 + dy;
      if (sx >= 0 && sx <= sw && sy >= 0 && sy <= sh) continue;
      const edgeX = dx < 0 ? (sw / 2 - margin) / -dx : (sw / 2 - margin) / dx;
      const edgeY = dy < 0 ? (sh / 2 - margin) / -dy : (sh / 2 - margin) / dy;
      const m = Math.min(edgeX, edgeY);
      const arrow = this.eliteArrows[ea++];
      arrow.visible = true;
      arrow.position.set(sw / 2 + dx * m, sh / 2 + dy * m);
      arrow.rotation = Math.atan2(dy, dx);
      arrow.alpha = 0.85 + 0.15 * Math.sin(t * 4 + i);
      arrow.scale.set(1.3);
    }

    // Novas: expanding ring.
    const nv = w.events.novas;
    for (let e = 0; e < nv.length; e += 3) {
      const f = this.novas[this.novaNext];
      this.novaNext = (this.novaNext + 1) % this.novas.length;
      f.sprite.visible = true;
      f.sprite.position.set(nv[e], nv[e + 1] - 12);
      f.r = nv[e + 2];
      f.max = f.life = 0.25;
    }
    for (const f of this.novas) {
      if (f.life <= 0) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.sprite.visible = false;
        continue;
      }
      const p = 1 - f.life / f.max;
      const r = f.r * (0.6 + 0.4 * p);
      f.sprite.scale.set(((r * 2) / 128) * fxScale);
      f.sprite.alpha = (1 - p) * fxAlpha;
    }

    // Shade Arc: a pooled slash arc, rotated along its cut and sized to its radius.
    const sl = w.events.slashes;
    for (let e = 0; e < sl.length; e += 5) {
      const f = this.slashes[this.slashNext];
      this.slashNext = (this.slashNext + 1) % this.slashes.length;
      f.sprite.visible = true;
      f.sprite.position.set(sl[e], sl[e + 1] - 12);
      f.sprite.rotation = sl[e + 2];
      f.size = (sl[e + 3] * 2) / 128;
      f.sprite.scale.set(f.size * fxScale);
      f.sprite.alpha = fxAlpha;
      f.warden = w.hero.id === 'warden';
      // The violet Shade Arc slash muddies under a gold tint; the near-white heavy slash takes it.
      f.sprite.texture = f.warden ? this.heavySlashTex : this.slashTex;
      f.sprite.tint = f.warden ? 0xffd890 : 0xffffff;
      f.life = f.max = f.warden ? CLEAVE_FX_LIFE : SLASH_FX_LIFE;
    }
    for (const f of this.slashes) {
      if (f.life <= 0) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.sprite.visible = false;
        continue;
      }
      const grow = f.warden ? 0.85 + 0.2 * Math.min(1, (1 - f.life / f.max) / 0.18) : 1;
      f.sprite.scale.set(f.size * fxScale * grow);
      // Cleaves hold full brightness for the first 40% of their life, then fade.
      const k = f.life / f.max;
      f.sprite.alpha = (f.warden ? Math.min(1, k / 0.6) : k) * fxAlpha;
    }

    // Kill bursts and explosions from sim events.
    const k = w.events.kills;
    for (let e = 0; e < k.length; e += 3) this.spawnFx(k[e], k[e + 1] - 12, ENEMIES[k[e + 2]].height / 60);
    const ex = w.events.explosions;
    for (let e = 0; e < ex.length; e += 3) this.spawnFx(ex[e], ex[e + 1], (ex[e + 2] * 2) / 96);
    const mt = w.events.meteors;
    for (let e = 0; e < mt.length; e += 3) {
      const impact = this.meteorImpacts[this.meteorImpactNext];
      this.meteorImpactNext = (this.meteorImpactNext + 1) % this.meteorImpacts.length;
      impact.sprite.visible = true;
      impact.x = mt[e];
      impact.y = mt[e + 1];
      impact.r = mt[e + 2];
      impact.life = impact.max = 0.35;
    }
    const hz = w.events.hazardHits;
    for (let e = 0; e < hz.length; e += 3) this.spawnFx(hz[e], hz[e + 1], (hz[e + 2] * 2) / 96);
    for (const f of this.fx) {
      if (f.life <= 0) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.sprite.visible = false;
        continue;
      }
      const p = 1 - f.life / f.max;
      f.sprite.alpha = (1 - p) * fxAlpha;
      f.sprite.scale.set(f.grow * (0.35 + p * 0.5) * fxScale);
    }

    for (const impact of this.meteorImpacts) {
      if (impact.life <= 0) continue;
      impact.life -= dt;
      if (impact.life <= 0) {
        impact.sprite.visible = false;
        continue;
      }
      const p = 1 - impact.life / impact.max;
      const scale = ((impact.r * 2) / 96) * (0.6 + 0.5 * p);
      impact.sprite.position.set(impact.x, impact.y);
      impact.sprite.scale.set(scale);
      impact.sprite.alpha = 1 - p;
    }

    this.updateDamageNumbers(w, dt);
  }

  /** Accumulate damage events and flush one pooled number every 0.2 s per enemy. */
  private updateDamageNumbers(w: World, dt: number): void {
    if (this.damageMode !== 'off') {
      const d = w.events.damage;
      for (let e = 0; e < d.length; e += 2) {
        const i = d[e];
        if (this.damageMode === 'big' && w.eelite[i] !== 1 && i !== w.bossSlot) continue;
        if (this.dmgPending[i] <= 0) this.dmgWait[i] = DAMAGE_INTERVAL;
        this.dmgPending[i] += d[e + 1];
        this.dmgX[i] = w.ex[i];
        this.dmgY[i] = w.ey[i];
      }
    }
    for (let i = 0; i < MAX_ENEMIES; i++) {
      if (this.dmgPending[i] <= 0) continue;
      this.dmgWait[i] -= dt;
      if (this.dmgWait[i] > 0) continue;
      const amount = Math.max(1, Math.round(this.dmgPending[i]));
      this.dmgPending[i] = 0;
      this.dmgWait[i] = 0;
      this.spawnDamageNumber(this.dmgX[i], this.dmgY[i], amount, w.eelite[i] === 1 || i === w.bossSlot);
    }
    for (const n of this.dmgTexts) {
      if (n.life <= 0) continue;
      n.life -= dt;
      if (n.life <= 0) {
        n.sprite.visible = false;
        continue;
      }
      const p = 1 - n.life / n.max;
      n.sprite.y = n.baseY - DAMAGE_RISE * p;
      n.sprite.alpha = 1 - p;
    }
  }

  private spawnDamageNumber(x: number, y: number, amount: number, gold: boolean): void {
    const n = this.dmgTexts[this.dmgNext];
    this.dmgNext = (this.dmgNext + 1) % this.dmgTexts.length;
    n.sprite.text = `${amount}`;
    n.sprite.tint = gold ? 0xffd27a : 0xffffff;
    n.sprite.position.set(x, y);
    n.sprite.alpha = 1;
    n.sprite.visible = true;
    n.baseY = y;
    n.life = n.max = DAMAGE_LIFE;
  }

  private fxNext = 0;
  private meteorImpactNext = 0;
  private spawnFx(x: number, y: number, size: number): void {
    const f = this.fx[this.fxNext];
    this.fxNext = (this.fxNext + 1) % MAX_FX;
    f.sprite.visible = true;
    f.sprite.position.set(x, y);
    f.sprite.rotation = (x * 13.7 + y * 7.1) % (Math.PI * 2);
    f.max = f.life = 0.32;
    f.grow = Math.max(0.5, size);
  }
}
