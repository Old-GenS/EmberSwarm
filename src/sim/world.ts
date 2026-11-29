// The simulation. Pure TypeScript: no DOM, no Pixi, no Math.random, no wall clock.
// It runs headless in tools/sim-check.ts and in the browser under src/main.ts.
//
// Entities live in fixed-size pools of typed arrays (struct of arrays) so a
// screen full of enemies costs no allocation per frame. Slots are reused; the
// renderer keeps one sprite per slot.

import { ENEMIES, HEROES, type HeroDef } from '../content/defs';
import { UPGRADES, type UpgradeDef } from './upgrades';
import { Rng } from './rng';

export const STEP = 1 / 60;

export const MAX_ENEMIES = 1024;
export const MAX_BULLETS = 512;
export const MAX_GEMS = 1024;

const CELL = 64;
const GRID_W = 64; // cells per side; the grid window is centred on the player
const SPAWN_RADIUS_MIN = 520;
const SPAWN_RADIUS_MAX = 640;
const RECYCLE_RADIUS = 950;
const PLAYER_IFRAMES = 0.45;

export type RunState = 'playing' | 'levelup' | 'dead';

export interface Input {
  mx: number; // -1..1
  my: number; // -1..1
}

export interface PlayerStats {
  damageMul: number;
  fireRateMul: number;
  projectiles: number;
  pierce: number;
  speedMul: number;
  magnet: number;
  maxHp: number;
  regen: number; // hp / s
}

/** Things that happened this frame, for the renderer and (later) audio. Cleared by the consumer. */
export interface SimEvents {
  kills: number[]; // flat [x, y, type, ...]
  hits: number[]; // flat [x, y, ...]
  shots: number; // bolts fired
  playerHurt: number;
  levelUps: number;
  gemsPicked: number;
}

export class World {
  readonly rng: Rng;
  readonly hero: HeroDef;
  time = 0;
  state: RunState = 'playing';
  kills = 0;
  /** Debug: ignore contact damage (perf checks, ?god=1). */
  invulnerable = false;

  // Player
  px = 0;
  py = 0;
  pvx = 0;
  pvy = 0;
  facing = 1;
  hp: number;
  iframes = 0;
  level = 1;
  xp = 0;
  xpNext = xpForLevel(1);
  pendingLevels = 0;
  stats: PlayerStats;
  ranks: Record<string, number> = {};
  choices: UpgradeDef[] = [];
  boltCooldown = 0.5;

  // Enemies
  ex = new Float32Array(MAX_ENEMIES);
  ey = new Float32Array(MAX_ENEMIES);
  ehp = new Float32Array(MAX_ENEMIES);
  etype = new Uint8Array(MAX_ENEMIES);
  ealive = new Uint8Array(MAX_ENEMIES);
  eflash = new Float32Array(MAX_ENEMIES); // seconds left of hit flash (render hint)
  enemyCount = 0;
  private eFree: number[] = [];

  // Bullets
  bx = new Float32Array(MAX_BULLETS);
  by = new Float32Array(MAX_BULLETS);
  bvx = new Float32Array(MAX_BULLETS);
  bvy = new Float32Array(MAX_BULLETS);
  blife = new Float32Array(MAX_BULLETS);
  bdmg = new Float32Array(MAX_BULLETS);
  bpierce = new Int16Array(MAX_BULLETS);
  blastHit = new Int32Array(MAX_BULLETS);
  balive = new Uint8Array(MAX_BULLETS);
  bulletCount = 0;
  private bFree: number[] = [];

  // XP gems
  gx = new Float32Array(MAX_GEMS);
  gy = new Float32Array(MAX_GEMS);
  gval = new Float32Array(MAX_GEMS);
  galive = new Uint8Array(MAX_GEMS);
  gpulled = new Uint8Array(MAX_GEMS);
  gemCount = 0;
  private gFree: number[] = [];

  // Spatial grid over enemies (counting sort, rebuilt every step)
  private cellStart = new Int32Array(GRID_W * GRID_W + 1);
  private cellItems = new Int32Array(MAX_ENEMIES);
  private enemyCell = new Int32Array(MAX_ENEMIES);
  private gridOx = 0;
  private gridOy = 0;

  private spawnAcc = 0;

  events: SimEvents = { kills: [], hits: [], shots: 0, playerHurt: 0, levelUps: 0, gemsPicked: 0 };

  constructor(seed = 1, heroId = 'pyromancer') {
    this.rng = new Rng(seed);
    this.hero = HEROES[heroId];
    this.stats = {
      damageMul: 1,
      fireRateMul: 1,
      projectiles: 1,
      pierce: 0,
      speedMul: 1,
      magnet: 70,
      maxHp: this.hero.maxHp,
      regen: 0,
    };
    this.hp = this.stats.maxHp;
    for (let i = MAX_ENEMIES - 1; i >= 0; i--) this.eFree.push(i);
    for (let i = MAX_BULLETS - 1; i >= 0; i--) this.bFree.push(i);
    for (let i = MAX_GEMS - 1; i >= 0; i--) this.gFree.push(i);
  }

  // ---------------------------------------------------------------- step

  step(input: Input): void {
    if (this.state !== 'playing') return;
    const dt = STEP;
    this.time += dt;
    if (this.events.kills.length > 8192) this.clearEvents(); // headless runs never consume

    this.movePlayer(input, dt);
    this.spawnDirector(dt);
    this.buildGrid();
    this.moveEnemies(dt);
    this.fireWeapons(dt);
    this.moveBullets(dt);
    this.updateGems(dt);
    this.contactDamage(dt);

    if (this.stats.regen > 0) this.hp = Math.min(this.stats.maxHp, this.hp + this.stats.regen * dt);
    if (this.hp <= 0) {
      this.hp = 0;
      this.state = 'dead';
      return;
    }
    if (this.pendingLevels > 0) this.openLevelUp();
  }

  clearEvents(): void {
    const e = this.events;
    e.kills.length = 0;
    e.hits.length = 0;
    e.shots = 0;
    e.playerHurt = 0;
    e.levelUps = 0;
    e.gemsPicked = 0;
  }

  // ---------------------------------------------------------------- player

  private movePlayer(input: Input, dt: number): void {
    let mx = input.mx;
    let my = input.my;
    const len = Math.hypot(mx, my);
    if (len > 1) {
      mx /= len;
      my /= len;
    }
    const speed = this.hero.speed * this.stats.speedMul;
    this.pvx = mx * speed;
    this.pvy = my * speed;
    this.px += this.pvx * dt;
    this.py += this.pvy * dt;
    if (mx > 0.05) this.facing = 1;
    else if (mx < -0.05) this.facing = -1;
    if (this.iframes > 0) this.iframes -= dt;
  }

  // ---------------------------------------------------------------- spawning (placeholder director)

  private spawnDirector(dt: number): void {
    const t = this.time;
    const rate = 0.8 + t / 40 + (t / 150) ** 2; // enemies per second
    this.spawnAcc += rate * dt;
    const hpMul = 1 + Math.max(0, t - 60) / 180;
    while (this.spawnAcc >= 1) {
      this.spawnAcc -= 1;
      if (this.enemyCount >= 700) {
        this.spawnAcc = 0;
        break;
      }
      const r = this.rng.next();
      let type = 0;
      if (t > 150 && r < 0.08) type = 2;
      else if (t > 60 && r < 0.4) type = 1;
      this.spawnEnemy(type, hpMul);
    }
  }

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
    this.ehp[i] = ENEMIES[type].hp * hpMul;
    this.eflash[i] = 0;
    this.ealive[i] = 1;
    this.enemyCount++;
    return i;
  }

  private killEnemy(i: number): void {
    const type = this.etype[i];
    this.ealive[i] = 0;
    this.eFree.push(i);
    this.enemyCount--;
    this.kills++;
    this.events.kills.push(this.ex[i], this.ey[i], type);
    this.spawnGem(this.ex[i], this.ey[i], ENEMIES[type].xp);
  }

  // ---------------------------------------------------------------- grid

  private buildGrid(): void {
    const ox = (this.gridOx = Math.floor(this.px / CELL) - GRID_W / 2);
    const oy = (this.gridOy = Math.floor(this.py / CELL) - GRID_W / 2);
    const start = this.cellStart;
    start.fill(0);
    for (let i = 0; i < MAX_ENEMIES; i++) {
      if (!this.ealive[i]) {
        this.enemyCell[i] = -1;
        continue;
      }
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
    for (let i = 0; i < MAX_ENEMIES; i++) {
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
    for (let i = 0; i < MAX_ENEMIES; i++) {
      if (!this.ealive[i]) continue;
      if (this.eflash[i] > 0) this.eflash[i] -= dt;
      const def = ENEMIES[this.etype[i]];
      let dx = px - this.ex[i];
      let dy = py - this.ey[i];
      const d = Math.hypot(dx, dy);
      if (d > RECYCLE_RADIUS) {
        // Left far behind: bring it back on the spawn ring ahead of the player.
        const a = Math.atan2(this.pvy, this.pvx) + this.rng.range(-1, 1);
        const moving = this.pvx !== 0 || this.pvy !== 0;
        const ang = moving ? a : this.rng.next() * Math.PI * 2;
        this.ex[i] = px + Math.cos(ang) * SPAWN_RADIUS_MAX;
        this.ey[i] = py + Math.sin(ang) * SPAWN_RADIUS_MAX;
        continue;
      }
      if (d > 0.001) {
        dx /= d;
        dy /= d;
        this.ex[i] += dx * def.speed * dt;
        this.ey[i] += dy * def.speed * dt;
      }
    }
    // Separation: push overlapping neighbours apart, heavier ones push harder.
    for (let i = 0; i < MAX_ENEMIES; i++) {
      if (!this.ealive[i] || this.enemyCell[i] < 0) continue;
      const di = ENEMIES[this.etype[i]];
      const xi = this.ex[i];
      const yi = this.ey[i];
      this.forEachNear(xi, yi, di.radius + 20, (j) => {
        if (j <= i) return;
        const dj = ENEMIES[this.etype[j]];
        const dx = this.ex[j] - xi;
        const dy = this.ey[j] - yi;
        const min = (di.radius + dj.radius) * 0.9;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 < 1e-6) return;
        const d = Math.sqrt(d2);
        const push = (min - d) * 0.5;
        const nx = dx / d;
        const ny = dy / d;
        const wi = dj.mass / (di.mass + dj.mass);
        const wj = 1 - wi;
        this.ex[i] -= nx * push * wi;
        this.ey[i] -= ny * push * wi;
        this.ex[j] += nx * push * wj;
        this.ey[j] += ny * push * wj;
      });
    }
  }

  private contactDamage(_dt: number): void {
    if (this.iframes > 0 || this.invulnerable) return;
    const pr = this.hero.radius;
    let hit = -1;
    this.forEachNear(this.px, this.py, pr + 24, (i) => {
      const r = pr + ENEMIES[this.etype[i]].radius;
      const dx = this.ex[i] - this.px;
      const dy = this.ey[i] - this.py;
      if (dx * dx + dy * dy < r * r) {
        hit = i;
        return true;
      }
    });
    if (hit >= 0) {
      this.hp -= ENEMIES[this.etype[hit]].damage;
      this.iframes = PLAYER_IFRAMES;
      this.events.playerHurt++;
    }
  }

  // ---------------------------------------------------------------- weapons

  private fireWeapons(dt: number): void {
    this.boltCooldown -= dt;
    if (this.boltCooldown > 0) return;
    const target = this.nearestEnemy(420);
    if (target < 0) return;
    this.boltCooldown = 0.9 / this.stats.fireRateMul;
    const base = Math.atan2(this.ey[target] - 10 - (this.py - 18), this.ex[target] - this.px);
    const n = this.stats.projectiles;
    const spread = 0.16;
    for (let k = 0; k < n; k++) {
      const a = base + (k - (n - 1) / 2) * spread;
      this.spawnBullet(this.px, this.py - 18, Math.cos(a) * 380, Math.sin(a) * 380, 12 * this.stats.damageMul, this.stats.pierce);
    }
    this.events.shots += n;
  }

  private nearestEnemy(maxDist: number): number {
    let best = -1;
    let bestD = maxDist * maxDist;
    for (let i = 0; i < MAX_ENEMIES; i++) {
      if (!this.ealive[i]) continue;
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

  spawnBullet(x: number, y: number, vx: number, vy: number, dmg: number, pierce: number): number {
    const i = this.bFree.pop();
    if (i === undefined) return -1;
    this.bx[i] = x;
    this.by[i] = y;
    this.bvx[i] = vx;
    this.bvy[i] = vy;
    this.blife[i] = 1.4;
    this.bdmg[i] = dmg;
    this.bpierce[i] = pierce;
    this.blastHit[i] = -1;
    this.balive[i] = 1;
    this.bulletCount++;
    return i;
  }

  private freeBullet(i: number): void {
    this.balive[i] = 0;
    this.bFree.push(i);
    this.bulletCount--;
  }

  private moveBullets(dt: number): void {
    const BR = 6;
    for (let b = 0; b < MAX_BULLETS; b++) {
      if (!this.balive[b]) continue;
      this.blife[b] -= dt;
      if (this.blife[b] <= 0) {
        this.freeBullet(b);
        continue;
      }
      const x = (this.bx[b] += this.bvx[b] * dt);
      const y = (this.by[b] += this.bvy[b] * dt);
      let hit = -1;
      this.forEachNear(x, y, BR + 24, (i) => {
        if (!this.ealive[i] || i === this.blastHit[b]) return;
        const r = BR + ENEMIES[this.etype[i]].radius;
        // Enemies are drawn standing on (ex, ey); aim at their body, a bit above the feet.
        const dx = this.ex[i] - x;
        const dy = this.ey[i] - 10 - y;
        if (dx * dx + dy * dy < r * r) {
          hit = i;
          return true;
        }
      });
      if (hit < 0) continue;
      this.damageEnemy(hit, this.bdmg[b], this.bvx[b], this.bvy[b]);
      this.blastHit[b] = hit;
      if (this.bpierce[b] > 0) this.bpierce[b]--;
      else this.freeBullet(b);
    }
  }

  damageEnemy(i: number, dmg: number, kx = 0, ky = 0): void {
    this.ehp[i] -= dmg;
    this.eflash[i] = 0.08;
    this.events.hits.push(this.ex[i], this.ey[i]);
    const kl = Math.hypot(kx, ky);
    if (kl > 0) {
      const push = 6 / ENEMIES[this.etype[i]].mass;
      this.ex[i] += (kx / kl) * push;
      this.ey[i] += (ky / kl) * push;
    }
    if (this.ehp[i] <= 0) this.killEnemy(i);
  }

  // ---------------------------------------------------------------- gems & levels

  private spawnGem(x: number, y: number, val: number): void {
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
      return;
    }
    this.gx[i] = x;
    this.gy[i] = y;
    this.gval[i] = val;
    this.galive[i] = 1;
    this.gpulled[i] = 0;
    this.gemCount++;
  }

  private updateGems(dt: number): void {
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

  private gainXp(v: number): void {
    this.xp += v;
    while (this.xp >= this.xpNext) {
      this.xp -= this.xpNext;
      this.level++;
      this.xpNext = xpForLevel(this.level);
      this.pendingLevels++;
      this.events.levelUps++;
    }
  }

  private openLevelUp(): void {
    const pool = UPGRADES.filter((u) => (this.ranks[u.id] ?? 0) < u.maxRank);
    const picks: UpgradeDef[] = [];
    while (picks.length < 3 && pool.length > 0) {
      picks.push(pool.splice(this.rng.int(pool.length), 1)[0]);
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
    this.ranks[u.id] = (this.ranks[u.id] ?? 0) + 1;
    u.apply(this);
    this.choices = [];
    this.pendingLevels--;
    this.state = 'playing';
    if (this.pendingLevels > 0) this.openLevelUp();
  }
}

export function xpForLevel(level: number): number {
  return Math.round(5 + (level - 1) * 4 + (level - 1) ** 1.6);
}
