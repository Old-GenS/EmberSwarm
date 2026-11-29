// PixiJS renderer. Reads World state each frame and mirrors it onto pooled sprites
// (one sprite per sim slot). It never mutates the sim.
import { Application, Container, Sprite, Texture, TilingSprite } from 'pixi.js';
import { ENEMIES, REALM } from '../content/defs';
import { MAX_BULLETS, MAX_ENEMIES, MAX_GEMS, type World } from '../sim/world';
import { bakeGem, bakeGround, bakeOrb, bakeShadow, loadFx, loadUnits, type UnitArt } from './bake';

/** How much of the world is visible: half the screen diagonal shows this many world units. */
const VIEW_HALF_DIAGONAL = 500;
const ART_OVERSAMPLE = 2.5; // baked texture px per world unit of sprite height
const MAX_FX = 160;

interface Fx {
  sprite: Sprite;
  life: number;
  max: number;
  grow: number;
}

export class Renderer {
  readonly app = new Application();
  private world!: Container;
  private ground!: TilingSprite;
  private shadowLayer = new Container();
  private gemLayer = new Container();
  private unitLayer = new Container();
  private bulletLayer = new Container();
  private fxLayer = new Container();

  private units!: Record<string, UnitArt>;
  private enemyArt: UnitArt[] = [];
  private shadowTex!: Texture;

  private enemySprites: Sprite[] = [];
  private enemyShadows: Sprite[] = [];
  private bulletSprites: Sprite[] = [];
  private gemSprites: Sprite[] = [];
  private fx: Fx[] = [];
  private fxTex!: Texture;
  private player!: Sprite;
  private playerShadow!: Sprite;
  private playerArt!: UnitArt;

  zoom = 1;
  private clock = 0;

  async init(parent: HTMLElement, heroSprite: string, heroHeight: number): Promise<void> {
    await this.app.init({
      resizeTo: window,
      background: REALM.ground,
      resolution: Math.min(window.devicePixelRatio || 1, 2), // cap: phones at DPR 3 cost 2.25x the fill
      autoDensity: true,
      antialias: false,
      preference: 'webgl',
      powerPreference: 'high-performance',
    });
    parent.appendChild(this.app.canvas);

    const heights: Record<string, number> = { [heroSprite]: heroHeight * ART_OVERSAMPLE };
    for (const e of ENEMIES) heights[e.sprite] = e.height * ART_OVERSAMPLE;
    const [units, fxTex] = await Promise.all([loadUnits(Object.keys(heights), heights), loadFx('fire-burst', 96)]);
    this.units = units;
    this.fxTex = fxTex;
    this.enemyArt = ENEMIES.map((e) => units[e.sprite]);
    this.playerArt = units[heroSprite];
    this.shadowTex = bakeShadow();
    const boltTex = bakeOrb(32, '#fff6dc', 'rgba(255,120,40,0.85)');
    const gemTex = bakeGem();

    this.ground = new TilingSprite({ texture: bakeGround(7, REALM.ground, REALM.groundLit, REALM.accent), width: 1, height: 1 });
    this.app.stage.addChild(this.ground);

    this.world = new Container();
    this.unitLayer.sortableChildren = true;
    this.world.addChild(this.shadowLayer, this.gemLayer, this.unitLayer, this.bulletLayer, this.fxLayer);
    this.app.stage.addChild(this.world);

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
    for (let i = 0; i < MAX_GEMS; i++) {
      const s = new Sprite(gemTex);
      s.anchor.set(0.5);
      s.scale.set(0.55);
      s.visible = false;
      this.gemLayer.addChild(s);
      this.gemSprites.push(s);
    }
    for (let i = 0; i < MAX_BULLETS; i++) {
      const s = new Sprite(boltTex);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      s.visible = false;
      this.bulletLayer.addChild(s);
      this.bulletSprites.push(s);
    }
    for (let i = 0; i < MAX_FX; i++) {
      const s = new Sprite(this.fxTex);
      s.anchor.set(0.5);
      s.blendMode = 'add';
      s.visible = false;
      this.fxLayer.addChild(s);
      this.fx.push({ sprite: s, life: 0, max: 1, grow: 1 });
    }

    this.playerShadow = new Sprite(this.shadowTex);
    this.playerShadow.anchor.set(0.5);
    this.shadowLayer.addChild(this.playerShadow);
    this.player = new Sprite(this.playerArt.normal);
    this.player.anchor.set(this.playerArt.anchorX, 0.97);
    this.unitLayer.addChild(this.player);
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
    this.ground.width = sw;
    this.ground.height = sh;
    this.ground.tileScale.set(z * 0.75);
    this.ground.tilePosition.set(sw / 2 - camX * z, sh / 2 - camY * z);

    // View rectangle in world units, plus margin, for culling.
    const hw = sw / z / 2 + 80;
    const hh = sh / z / 2 + 100;

    // Enemies
    for (let i = 0; i < MAX_ENEMIES; i++) {
      const s = this.enemySprites[i];
      const shd = this.enemyShadows[i];
      if (!w.ealive[i] || Math.abs(w.ex[i] - camX) > hw || Math.abs(w.ey[i] - camY) > hh) {
        s.visible = false;
        shd.visible = false;
        continue;
      }
      const type = w.etype[i];
      const def = ENEMIES[type];
      const art = this.enemyArt[type];
      s.visible = true;
      shd.visible = true;
      s.texture = w.eflash[i] > 0 ? art.flash : art.normal;
      s.anchor.set(art.anchorX, 0.97);
      const base = def.height / art.normal.height;
      // Walk bob as a transform: squash and stretch, phase offset per slot.
      const ph = t * 9 + i * 1.7;
      const bob = Math.sin(ph) * 0.05;
      const face = w.px < w.ex[i] ? -1 : 1;
      s.scale.set(base * (1 - bob * 0.5) * face, base * (1 + bob));
      s.position.set(w.ex[i], w.ey[i]);
      s.zIndex = w.ey[i];
      shd.position.set(w.ex[i], w.ey[i]);
      shd.scale.set((def.radius * 2.4) / 64);
    }

    // Player
    const pa = this.playerArt;
    const pbase = w.hero.height / pa.normal.height;
    const moving = w.pvx !== 0 || w.pvy !== 0;
    const pb = moving ? Math.sin(t * 11) * 0.04 : Math.sin(t * 2.5) * 0.015;
    this.player.texture = w.iframes > 0 && Math.floor(t * 20) % 2 === 0 ? pa.flash : pa.normal;
    this.player.scale.set(pbase * (1 - pb * 0.5) * w.facing, pbase * (1 + pb));
    this.player.position.set(w.px, w.py);
    this.player.zIndex = w.py;
    this.player.alpha = w.state === 'dead' ? 0.35 : 1;
    this.playerShadow.position.set(w.px, w.py);
    this.playerShadow.scale.set((w.hero.radius * 2.6) / 64);

    // Bullets: stretched along velocity.
    for (let b = 0; b < MAX_BULLETS; b++) {
      const s = this.bulletSprites[b];
      if (!w.balive[b]) {
        s.visible = false;
        continue;
      }
      s.visible = true;
      s.position.set(w.bx[b], w.by[b]);
      s.rotation = Math.atan2(w.bvy[b], w.bvx[b]);
      s.scale.set(0.95, 0.55);
    }

    // Gems: gentle pulse.
    for (let g = 0; g < MAX_GEMS; g++) {
      const s = this.gemSprites[g];
      if (!w.galive[g] || Math.abs(w.gx[g] - camX) > hw || Math.abs(w.gy[g] - camY) > hh) {
        s.visible = false;
        continue;
      }
      s.visible = true;
      s.position.set(w.gx[g], w.gy[g] - 4 + Math.sin(t * 4 + g) * 1.5);
      const big = w.gval[g] > 3 ? 0.8 : 0.55;
      s.scale.set(big);
    }

    // Kill bursts from sim events.
    const k = w.events.kills;
    for (let e = 0; e < k.length; e += 3) this.spawnFx(k[e], k[e + 1] - 12, ENEMIES[k[e + 2]].height / 60);
    for (const f of this.fx) {
      if (f.life <= 0) continue;
      f.life -= dt;
      if (f.life <= 0) {
        f.sprite.visible = false;
        continue;
      }
      const p = 1 - f.life / f.max;
      f.sprite.alpha = 1 - p;
      f.sprite.scale.set(f.grow * (0.35 + p * 0.5));
    }
  }

  private fxNext = 0;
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
