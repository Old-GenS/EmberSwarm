// Weapon and modifier behaviour. Everything here reads ranks off the world and
// calls back into its pools; all randomness goes through w.rng.
import { TUNING } from '../content/tuning';
import type { World } from './world';

export const EMBER_BOLT = {
  damage: 12,
  cooldown: 0.9,
  speed: 380,
  range: 420,
  spread: 0.16,
  life: 1.4,
};

export const SHADE_ARC = {
  damage: TUNING.shadowblade.arcDamage,
  damageBonus: 1.3,
  cooldown: 0.8,
  fastCooldown: 0.6,
  range: 110,
  radius: TUNING.shadowblade.arcRadius,
  wideRadius: TUNING.shadowblade.arcRadius + 25,
  arc: (100 * Math.PI) / 180,
  wideArc: (140 * Math.PI) / 180,
  knockback: 20,
};

export const ORBIT = {
  baseCount: 2,
  radius: 64,
  wideRadius: 80,
  damage: 8,
  angular: 2.6,
  emberRadius: 9,
  hitCooldown: 0.5,
};

export const NOVA = {
  cooldown: 3.2,
  fastCooldown: 2.4,
  radius: 95,
  wideRadius: 115,
  maxRadius: 140,
  damage: 14,
  push: 40,
};

export const CLEAVE = {
  damageBonus: 1.3,
  radiusBonus: 25,
  cooldownMul: 0.8,
  arc: Math.PI,
  slamEvery: 3,
  slamDamage: 1.3,
  reachBonus: 30,
  knockback: 60,
};

export const WARD = {
  inner: 40,
  outer: 78,
  wideOuter: 90,
  arc: (110 * Math.PI) / 180,
  wideArc: (150 * Math.PI) / 180,
  interval: 0.5,
  fastInterval: 0.35,
  damageBonus: 1.4,
  shotSpeed: 320,
  shardLife: 1.0,
  shardDamageMul: 2,
  bastionPush: 90,
};

export const LANCE = {
  cooldown: 2.2,
  fastCooldown: 1.6,
  extend: 0.15,
  hold: 0.35,
  width: 10,
  wideWidth: 15,
};

export const BELL = {
  cooldown: 4.0,
  fastCooldown: 3.0,
  range: 320,
  damage: 30,
  radius: 50,
  wideRadius: 65,
  count: 3,
};

/** Brimstone Bell blast radius / damage at the current ranks. */
export function meteorRadius(w: World): number {
  return ((w.ranks['brimstone-bell'] ?? 0) >= 3 ? BELL.wideRadius : BELL.radius) * w.stats.areaMul;
}

export function meteorDamage(w: World): number {
  return BELL.damage * ((w.ranks['brimstone-bell'] ?? 0) >= 4 ? 1.4 : 1) * w.stats.damageMul;
}

/** Meteors called per toll: base count, rank bonuses and the Last Rite resonance. */
export function meteorCount(w: World): number {
  const r = w.ranks['brimstone-bell'] ?? 0;
  return BELL.count + (r >= 2 ? 1 : 0) + (r >= 5 ? 1 : 0) + ((w.ranks['last-rite'] ?? 0) > 0 ? 1 : 0);
}

/** Ember Bolt damage after weapon rank, Seeking Embers rank 2 and global damage multiplier. */
export function emberBoltDamage(w: World): number {
  const r = w.ranks['ember-bolt'] ?? 1;
  const seeking = (w.ranks['seeking-embers'] ?? 0) >= 2 ? 1.2 : 1;
  return EMBER_BOLT.damage * (r >= 3 ? 1.3 : 1) * seeking * w.stats.damageMul;
}

interface OrbitParams {
  count: number;
  radius: number;
  damage: number;
  angular: number;
  active: boolean;
}

function orbitParams(w: World): OrbitParams {
  const r = w.ranks['cinder-orbit'] ?? 0;
  if (r <= 0) return { count: 0, radius: 0, damage: 0, angular: 0, active: false };
  const count = ORBIT.baseCount + (r >= 2 ? 1 : 0) + (r >= 4 ? 1 : 0) + (r >= 5 ? 1 : 0);
  return {
    count,
    radius: (r >= 4 ? ORBIT.wideRadius : ORBIT.radius) * w.stats.areaMul,
    damage:
      ORBIT.damage *
      (r >= 3 ? 1.4 : 1) *
      ((w.ranks['eclipse'] ?? 0) > 0 ? TUNING.shadowblade.eclipseMul : 1) *
      w.stats.damageMul,
    angular: ORBIT.angular * (r >= 5 ? 1.3 : 1),
    active: true,
  };
}

/** Fill `out` with x,y pairs and return the number of embers (max 16 slots). */
export function orbitPositions(w: World, out: Float32Array): number {
  const o = orbitParams(w);
  if (!o.active) return 0;
  const n = Math.min(o.count, Math.floor(out.length / 2), 16);
  const cx = w.px;
  const cy = w.py - 18;
  for (let k = 0; k < n; k++) {
    const a = w.time * o.angular + (k / o.count) * Math.PI * 2;
    out[k * 2] = cx + Math.cos(a) * o.radius;
    out[k * 2 + 1] = cy + Math.sin(a) * o.radius;
  }
  return n;
}

/** Nearest living enemy to a point, optionally excluding one slot. */
export function nearestOther(w: World, x: number, y: number, maxDist: number, exclude: number): number {
  let best = -1;
  let bestD = maxDist * maxDist;
  for (let k = 0; k < w.aliveList.length; k++) {
    const i = w.aliveList[k];
    if (i === exclude) continue;
    const dx = w.ex[i] - x;
    const dy = w.ey[i] - 10 - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD) {
      bestD = d2;
      best = i;
    }
  }
  return best;
}

function spawnShard(w: World, x: number, y: number, angle: number, dmg: number): void {
  w.spawnBullet(x, y, Math.cos(angle) * 340, Math.sin(angle) * 340, dmg, 0, 0.6 * w.stats.lifeMul, 1, 0);
}

function spawnChainBolt(w: World, x: number, y: number, target: number, dmg: number, chain: number, exclude = -1): void {
  const dx = w.ex[target] - x;
  const dy = w.ey[target] - 10 - y;
  const a = Math.atan2(dy, dx);
  const b = w.spawnBullet(x, y, Math.cos(a) * EMBER_BOLT.speed, Math.sin(a) * EMBER_BOLT.speed, dmg, 0, 0.5 * w.stats.lifeMul, 0, Math.max(0, chain));
  if (b >= 0) w.blastHit[b] = exclude; // spawned on the hit point: don't re-hit the same foe
}

/** A bolt hit: forked-flame jumps to a nearby untouched foe. */
export function onBoltHit(w: World, b: number, hit: number): void {
  if (w.bkind[b] !== 0 || w.bchain[b] <= 0) return;
  const target = nearestOther(w, w.bx[b], w.by[b], 140, hit);
  if (target < 0) return;
  spawnChainBolt(w, w.bx[b], w.by[b], target, w.bdmg[b] * 0.8, w.bchain[b] - 1, hit);
}

/** A bolt that flew its full life without being spent: Ashen Echo bursts. */
export function onBoltExpired(w: World, b: number): void {
  const rank = w.ranks['ashen-echo'] ?? 0;
  if (rank <= 0) return;
  const r = 35 * w.stats.areaMul;
  const dmg = w.bdmg[b] * ([0.4, 0.55, 0.7][rank - 1] ?? 0.4);
  const x = w.bx[b];
  const y = w.by[b];
  w.events.explosions.push(x, y, r);
  w.forEachNear(x, y, r, (i) => {
    if (!w.ealive[i]) return;
    const dx = w.ex[i] - x;
    const dy = w.ey[i] - 10 - y;
    if (dx * dx + dy * dy < r * r) w.damageEnemy(i, dmg, 0, 0, 'explosion');
  });
}

/** A lance thrust that reached the end of its hold: Dawn Lance splits into three bolts at the tip. */
export function onLanceExpired(w: World, t: number): void {
  if ((w.ranks['dawn-lance'] ?? 0) <= 0) return;
  const base = Math.atan2(w.tdy[t], w.tdx[t]);
  const dmg = w.tdmg[t] * 0.5;
  const chain = w.ranks['forked-flame'] ?? 0;
  const tipX = w.tx[t] + w.tdx[t] * w.tlen[t];
  const tipY = w.ty[t] + w.tdy[t] * w.tlen[t];
  for (let k = 0; k < 3; k++) {
    const a = base + (k - 1) * (Math.PI / 6);
    w.spawnBullet(
      tipX,
      tipY,
      Math.cos(a) * EMBER_BOLT.speed,
      Math.sin(a) * EMBER_BOLT.speed,
      dmg,
      w.stats.pierce,
      0.8 * w.stats.lifeMul,
      0,
      chain,
    );
  }
}

/** A pyre-style explosion: damage in a circle, cascade splinters, capped per step. */
export function pyreExplode(w: World, x: number, y: number): void {
  if (w.explosionsThisStep >= 40) return;
  w.explosionsThisStep++;
  const r = 55 * w.stats.areaMul;
  w.events.explosions.push(x, y, r);
  if ((w.ranks['cascading-ruin'] ?? 0) > 0) {
    const start = w.rng.next() * Math.PI * 2;
    const dmg = emberBoltDamage(w) * 0.5;
    for (let k = 0; k < 3; k++) spawnShard(w, x, y, start + (k / 3) * Math.PI * 2, dmg);
  }
  const dmg = 20 * w.stats.damageMul;
  w.forEachNear(x, y, r, (i) => {
    if (!w.ealive[i]) return;
    const dx = w.ex[i] - x;
    const dy = w.ey[i] - 10 - y;
    if (dx * dx + dy * dy < r * r) w.damageEnemy(i, dmg, 0, 0, 'explosion');
  });
}

/** Kill hook, called before the dead slot is freed. */
export function onEnemyKilled(w: World, i: number, source: string, bullet: number): void {
  const x = w.ex[i];
  const y = w.ey[i];
  // Sunfall: every 5th kill by a live Ember Bolt calls a meteor on the corpse.
  if (
    source === 'bolt' &&
    (w.ranks['sunfall'] ?? 0) > 0 &&
    bullet >= 0 &&
    w.balive[bullet] &&
    w.bember[bullet] &&
    w.bkind[bullet] === 0
  ) {
    w.sunfallKills++;
    if (w.sunfallKills >= 5) {
      w.sunfallKills = 0;
      w.spawnMeteor(x, y);
    }
  }
  if (source === 'burn') w.spawnBurnPatch(x, y);
  if (source === 'meteor' && (w.ranks['last-rite'] ?? 0) > 0) {
    // Every meteor kill erupts as pyre does, ignoring the pyre chance.
    pyreExplode(w, x, y - 10);
    return;
  }
  const splinter = w.ranks.splinter ?? 0;
  if (source === 'bolt' && splinter > 0 && bullet >= 0 && w.balive[bullet] && w.bkind[bullet] === 0) {
    const count = 1 + splinter;
    const dir = Math.atan2(w.bvy[bullet], w.bvx[bullet]);
    const dmg = w.bdmg[bullet] * 0.5;
    for (let k = 0; k < count; k++) spawnShard(w, x, y - 10, dir + Math.PI / 4 + (k / count) * Math.PI * 2, dmg);
  }
  const funeral = (w.ranks['funeral-pyre'] ?? 0) > 0;
  if (source === 'nova' && funeral) {
    pyreExplode(w, x, y - 10);
    return;
  }
  const pyre = w.ranks.pyre ?? 0;
  if (pyre > 0) {
    const chance = [0.2, 0.35, 0.5][pyre - 1] ?? 0.2;
    if (w.rng.next() < chance) pyreExplode(w, x, y - 10);
  }
}

function fireOrbit(w: World): void {
  const o = orbitParams(w);
  if (!o.active) return;
  const cx = w.px;
  const cy = w.py - 18;
  const wheel = (w.ranks['wheel-of-cinders'] ?? 0) > 0;
  const fork = w.ranks['forked-flame'] ?? 0;
  for (let k = 0; k < o.count; k++) {
    const a = w.time * o.angular + (k / o.count) * Math.PI * 2;
    const ex = cx + Math.cos(a) * o.radius;
    const ey = cy + Math.sin(a) * o.radius;
    w.forEachNear(ex, ey, ORBIT.emberRadius + 24, (i) => {
      if (!w.ealive[i] || w.ehitCd[i] > 0) return;
      const dx = w.ex[i] - ex;
      const dy = w.ey[i] - 10 - ey;
      const r = ORBIT.emberRadius + w.erad[i];
      if (dx * dx + dy * dy >= r * r) return;
      w.ehitCd[i] = ORBIT.hitCooldown;
      const hx = w.ex[i];
      const hy = w.ey[i] - 10;
      w.damageEnemy(i, o.damage, 0, 0, 'orbit');
      if (wheel && w.orbitCd[k] <= 0) {
        const target = nearestOther(w, hx, hy, 140, i);
        if (target >= 0) {
          spawnChainBolt(w, hx, hy, target, o.damage, fork, i);
          w.orbitCd[k] = ORBIT.hitCooldown;
        }
      }
    });
  }
}

function fireNova(w: World, dt: number): void {
  const r = w.ranks['ash-nova'] ?? 0;
  if (r <= 0) return;
  w.novaCooldown -= dt;
  if (w.novaCooldown > 0) return;
  w.novaCooldown = (r >= 4 ? NOVA.fastCooldown : NOVA.cooldown) * w.stats.cooldownMul;
  const radius = (r >= 5 ? NOVA.maxRadius : r >= 2 ? NOVA.wideRadius : NOVA.radius) * w.stats.areaMul;
  const dmg = NOVA.damage * (r >= 3 ? 1.4 : 1) * (r >= 5 ? 1.3 : 1) * w.stats.damageMul;
  const funeral = (w.ranks['funeral-pyre'] ?? 0) > 0;
  w.events.novas.push(w.px, w.py, radius);
  w.forEachNear(w.px, w.py, radius, (i) => {
    if (!w.ealive[i]) return;
    const dx = w.ex[i] - w.px;
    const dy = w.ey[i] - 10 - (w.py - 18);
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d >= radius) return;
    const mult = funeral && w.eburn[i] > 0 ? 2 : 1;
    w.damageEnemy(i, dmg * mult, 0, 0, 'nova');
    if (w.ealive[i] && d > 0.001) {
      const push = NOVA.push / w.emass[i];
      w.ex[i] += (dx / d) * push;
      w.ey[i] += (dy / d) * push;
    }
  });
}

function fireLance(w: World): void {
  const r = w.ranks['ember-lance'] ?? 0;
  if (r <= 0) return;
  const dmg = TUNING.lanceDamage * (r >= 3 ? 1.4 : 1) * (r >= 5 ? 1.3 : 1) * w.stats.damageMul;
  const half = r >= 5 ? LANCE.wideWidth : LANCE.width;
  const len = TUNING.lanceLength * w.stats.lifeMul;
  const sx = w.px;
  const sy = w.py - 18;
  w.spawnThrust(sx, sy, w.aimX, w.aimY, len, half, dmg);
  if (w.hasRelic('hollow-crown')) {
    const a = Math.atan2(w.aimY, w.aimX) + Math.PI / 15;
    w.spawnThrust(sx, sy, Math.cos(a), Math.sin(a), len, half, dmg);
  }
  if (r >= 2) w.spawnThrust(sx, sy, -w.aimX, -w.aimY, len, half, dmg);
  w.events.lances++;
}

/** Ring a bell and call meteors down on distinct nearby foes. */
function fireBell(w: World): void {
  if ((w.ranks['brimstone-bell'] ?? 0) <= 0) return;
  const candidates: number[] = [];
  const range2 = BELL.range * BELL.range;
  for (let k = 0; k < w.aliveList.length; k++) {
    const i = w.aliveList[k];
    const dx = w.ex[i] - w.px;
    const dy = w.ey[i] - w.py;
    if (dx * dx + dy * dy <= range2) candidates.push(i);
  }
  const n = Math.min(meteorCount(w), candidates.length);
  if (n > 0) w.events.bells++; // no foe in reach, no meteor
  for (let k = 0; k < n; k++) {
    const pick = k + w.rng.int(candidates.length - k);
    const tmp = candidates[k];
    candidates[k] = candidates[pick];
    candidates[pick] = tmp;
    const i = candidates[k];
    w.spawnMeteor(w.ex[i], w.ey[i]);
  }
}

/** Shade Arc: cut every foe inside a cone toward the nearest foe (or the last movement direction). */
function fireShadeArc(w: World): void {
  const rank = w.ranks['shade-arc'] ?? 0;
  if (rank <= 0) return;
  const target = w.nearestEnemy(SHADE_ARC.range);
  const dir =
    target >= 0
      ? Math.atan2(w.ey[target] - w.py, w.ex[target] - w.px)
      : Math.atan2(w.aimY, w.aimX);
  const radius = (rank >= 5 ? SHADE_ARC.wideRadius : SHADE_ARC.radius) * w.stats.areaMul;
  const arc = rank >= 3 ? SHADE_ARC.wideArc : SHADE_ARC.arc;
  const dmg = SHADE_ARC.damage * (rank >= 2 ? SHADE_ARC.damageBonus : 1) * w.stats.damageMul;
  w.events.slashes.push(w.px, w.py, dir, radius, arc);
  const cos = Math.cos(dir);
  const sin = Math.sin(dir);
  w.spawnCrescentWave(w.px, w.py - 12, cos, sin);
  w.forEachNear(w.px, w.py, radius, (i) => {
    if (!w.ealive[i]) return;
    const dx = w.ex[i] - w.px;
    const dy = w.ey[i] - w.py;
    if (dx * dx + dy * dy >= radius * radius) return;
    const a = Math.atan2(dy, dx);
    const delta = Math.atan2(Math.sin(a - dir), Math.cos(a - dir));
    if (Math.abs(delta) > arc / 2) return;
    w.damageEnemy(i, dmg, 0, 0, 'slash');
    if (w.ealive[i]) {
      const push = SHADE_ARC.knockback / w.emass[i];
      w.ex[i] += cos * push;
      w.ey[i] += sin * push;
    }
  });
}

/** Sun Ward geometry at the current rank: centred on the player's aim direction. */
export function wardGeometry(w: World): { dir: number; inner: number; outer: number; arc: number } {
  const rank = w.ranks['sun-ward'] ?? 0;
  return {
    dir: Math.atan2(w.aimY, w.aimX),
    inner: WARD.inner,
    outer: rank >= 5 ? WARD.wideOuter : WARD.outer,
    arc: rank >= 5 ? WARD.wideArc : WARD.arc,
  };
}

/** Is a point inside the Sun Ward band? (World-space point, e.g. an enemy body.) */
function inWardBand(w: World, x: number, y: number, geo: { dir: number; inner: number; outer: number; arc: number }): boolean {
  const dx = x - w.px;
  const dy = y - w.py;
  const d2 = dx * dx + dy * dy;
  if (d2 < geo.inner * geo.inner || d2 > geo.outer * geo.outer) return false;
  const delta = Math.atan2(Math.sin(Math.atan2(dy, dx) - geo.dir), Math.cos(Math.atan2(dy, dx) - geo.dir));
  return Math.abs(delta) <= geo.arc / 2;
}

/** Damage one Sun Ward scorch tick (rank 2 raises it). */
function wardTick(w: World, i: number): void {
  const rank = w.ranks['sun-ward'] ?? 0;
  const dmg = TUNING.warden.wardDamage * (rank >= 2 ? WARD.damageBonus : 1) * w.stats.damageMul;
  w.damageEnemy(i, dmg, 0, 0, 'ward');
}

/** Slots standing in the ward band right now (Sun Bastion samples before the cleave shoves them). */
function wardBandTargets(w: World): number[] {
  if ((w.ranks['sun-bastion'] ?? 0) <= 0) return [];
  const geo = wardGeometry(w);
  const out: number[] = [];
  for (let k = w.aliveList.length - 1; k >= 0; k--) {
    const i = w.aliveList[k];
    if (!w.ealive[i]) continue;
    if (inWardBand(w, w.ex[i], w.ey[i] - 10, geo)) out.push(i);
  }
  return out;
}

/** Sun Bastion: a cleave sends a ward pulse outward, scorching and shoving the band. */
function sunBastionPulse(w: World, targets: number[]): void {
  for (const i of targets) {
    if (!w.ealive[i]) continue;
    wardTick(w, i);
    if (!w.ealive[i]) continue;
    const dx = w.ex[i] - w.px;
    const dy = w.ey[i] - w.py;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const push = WARD.bastionPush / w.emass[i];
    w.ex[i] += (dx / d) * push;
    w.ey[i] += (dy / d) * push;
  }
}

/** Sunsteel Cleave: a heavy 180° sweep, or an overhead 360° slam every third swing at rank 5. */
function fireCleave(w: World): void {
  const rank = w.ranks['sunsteel-cleave'] ?? 0;
  if (rank <= 0) return;
  const target = w.nearestEnemy(TUNING.warden.cleaveRadius + CLEAVE.reachBonus);
  const dir = target >= 0 ? Math.atan2(w.ey[target] - w.py, w.ex[target] - w.px) : Math.atan2(w.aimY, w.aimX);
  const radius = (TUNING.warden.cleaveRadius + (rank >= 3 ? CLEAVE.radiusBonus : 0)) * w.stats.areaMul;
  w.cleaveSwings++;
  const slam = rank >= 5 && w.cleaveSwings % CLEAVE.slamEvery === 0;
  const arc = slam ? Math.PI * 2 : CLEAVE.arc;
  const dmg =
    TUNING.warden.cleaveDamage *
    (rank >= 2 ? CLEAVE.damageBonus : 1) *
    (slam ? CLEAVE.slamDamage : 1) *
    w.stats.damageMul;
  w.events.slashes.push(w.px, w.py, dir, radius, arc);
  const bastionTargets = wardBandTargets(w);
  const cos = Math.cos(dir);
  const sin = Math.sin(dir);
  let hitCount = 0;
  w.forEachNear(w.px, w.py, radius, (i) => {
    if (!w.ealive[i]) return;
    const dx = w.ex[i] - w.px;
    const dy = w.ey[i] - w.py;
    if (dx * dx + dy * dy >= radius * radius) return;
    if (!slam) {
      const a = Math.atan2(dy, dx);
      const delta = Math.atan2(Math.sin(a - dir), Math.cos(a - dir));
      if (Math.abs(delta) > arc / 2) return;
    }
    hitCount++;
    w.damageEnemy(i, dmg, 0, 0, 'cleave');
    if (w.ealive[i]) {
      const push = CLEAVE.knockback / w.emass[i];
      w.ex[i] += cos * push;
      w.ey[i] += sin * push;
    }
  });
  if (hitCount > 0) {
    w.events.cleaves++;
    w.events.cleaveHits += hitCount;
    if (bastionTargets.length > 0) sunBastionPulse(w, bastionTargets);
  }
}

/** Sun Ward: block shots in the band and scorch foes on a fixed tick. */
function updateWard(w: World, dt: number): void {
  const rank = w.ranks['sun-ward'] ?? 0;
  if (rank <= 0) {
    w.wardActive = false;
    return;
  }
  const geo = wardGeometry(w);
  w.wardActive = true;
  w.wardAngle = geo.dir;
  w.wardInner = geo.inner;
  w.wardOuter = geo.outer;
  w.wardArc = geo.arc;
  for (let s = 0; s < w.salive.length; s++) {
    if (!w.salive[s]) continue;
    if (!inWardBand(w, w.sx[s], w.sy[s], geo)) continue;
    const vx = w.svx[s];
    const vy = w.svy[s];
    w.destroyEnemyShot(s);
    w.events.wardBlocks++;
    if (rank >= 3) {
      const len = Math.hypot(vx, vy) || 1;
      const dmg = TUNING.warden.wardDamage * WARD.shardDamageMul * w.stats.damageMul;
      w.spawnBullet(w.sx[s], w.sy[s], (-vx / len) * WARD.shotSpeed, (-vy / len) * WARD.shotSpeed, dmg, 0, WARD.shardLife, 1);
    }
  }
  w.wardCooldown -= dt;
  if (w.wardCooldown > 0) return;
  w.wardCooldown = rank >= 4 ? WARD.fastInterval : WARD.interval;
  for (let k = w.aliveList.length - 1; k >= 0; k--) {
    const i = w.aliveList[k];
    if (!w.ealive[i]) continue;
    if (!inWardBand(w, w.ex[i], w.ey[i] - 10, geo)) continue;
    wardTick(w, i);
  }
}

/** One fixed step of all weapon behaviour. No-ops entirely when weapons are off. */
export function updateWeapons(w: World, dt: number): void {
  if (!w.weaponsEnabled) return;
  // Blaze speeds every cooldown timer in this function rather than changing the
  // cooldowns it sets; deterministic and easy to reason about.
  const wdt = w.blaze > 0 ? dt / TUNING.pyromancer.blazeCooldownMul : dt;
  for (let k = 0; k < w.aliveList.length; k++) { const i = w.aliveList[k]; if (w.ehitCd[i] > 0) w.ehitCd[i] -= wdt; }
  for (let k = 0; k < w.orbitCd.length; k++) if (w.orbitCd[k] > 0) w.orbitCd[k] -= wdt;

  w.cleaveCooldown -= wdt;
  if (w.cleaveCooldown <= 0) {
    const cr = w.ranks['sunsteel-cleave'] ?? 0;
    if (cr > 0) {
      w.cleaveCooldown = TUNING.warden.cleaveCooldown * (cr >= 4 ? CLEAVE.cooldownMul : 1) * w.stats.cooldownMul;
      fireCleave(w);
    }
  }
  updateWard(w, dt);
  w.slashCooldown -= wdt;
  if (w.slashCooldown <= 0) {
    const sr = w.ranks['shade-arc'] ?? 0;
    if (sr > 0) {
      w.slashCooldown = (sr >= 4 ? SHADE_ARC.fastCooldown : SHADE_ARC.cooldown) * w.stats.cooldownMul;
      fireShadeArc(w);
    }
  }
  w.lanceCooldown -= wdt;
  if (w.lanceCooldown <= 0) {
    const lr = w.ranks['ember-lance'] ?? 0;
    if (lr > 0) {
      w.lanceCooldown = (lr >= 4 ? LANCE.fastCooldown : LANCE.cooldown) * w.stats.cooldownMul;
      fireLance(w);
    }
  }
  w.bellCooldown -= wdt;
  if (w.bellCooldown <= 0) {
    const br = w.ranks['brimstone-bell'] ?? 0;
    if (br > 0) {
      w.bellCooldown = (br >= 5 ? BELL.fastCooldown : BELL.cooldown) * w.stats.cooldownMul;
      fireBell(w);
    }
  }

  // Only heroes who own Ember Bolt fire it (the Shadowblade starts without it).
  const r = w.ranks['ember-bolt'] ?? 0;
  w.boltCooldown -= wdt;
  if (r > 0 && w.boltCooldown <= 0) {
    const target = w.nearestEnemy(EMBER_BOLT.range);
    if (target >= 0) {
      w.boltCooldown = EMBER_BOLT.cooldown * (r >= 5 ? 0.75 : 1) * w.stats.cooldownMul;
      const base = Math.atan2(w.ey[target] - 10 - (w.py - 18), w.ex[target] - w.px);
      const n = 1 + (r >= 2 ? 1 : 0) + (r >= 4 ? 1 : 0) + (w.hasRelic('hollow-crown') ? 1 : 0);
      const dmg = emberBoltDamage(w);
      const fork = w.ranks['forked-flame'] ?? 0;
      for (let k = 0; k < n; k++) {
        const a = base + (k - (n - 1) / 2) * EMBER_BOLT.spread;
        const b = w.spawnBullet(
          w.px,
          w.py - 18,
          Math.cos(a) * EMBER_BOLT.speed,
          Math.sin(a) * EMBER_BOLT.speed,
          dmg,
          w.stats.pierce,
          EMBER_BOLT.life * w.stats.lifeMul,
          0,
          fork,
        );
        if (b >= 0) w.bember[b] = 1;
      }
      w.events.shots += n;
    }
  }

  fireOrbit(w);
  fireNova(w, wdt);
}
