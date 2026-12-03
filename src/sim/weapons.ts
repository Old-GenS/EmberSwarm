// Weapon and modifier behaviour. Everything here reads ranks off the world and
// calls back into its pools; all randomness goes through w.rng.
import { TUNING } from '../content/tuning';
import type { World } from './world';
import { isObjectEnemy } from './objects';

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

export const LANCE = {
  cooldown: 2.2,
  fastCooldown: 1.6,
  speed: 300,
  life: 1.6,
  radius: 10,
  wideRadius: 15,
  damage: 22,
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

/** Ember Bolt damage after weapon rank and global damage multiplier. */
export function emberBoltDamage(w: World): number {
  const r = w.ranks['ember-bolt'] ?? 1;
  return EMBER_BOLT.damage * (r >= 3 ? 1.3 : 1) * w.stats.damageMul;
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
    damage: ORBIT.damage * (r >= 3 ? 1.4 : 1) * w.stats.damageMul,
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
    if (i === exclude || isObjectEnemy(w.etype[i])) continue;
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

/** A lance that reached the end of its life: Dawn Lance splits into three bolts. */
export function onLanceExpired(w: World, b: number): void {
  if ((w.ranks['dawn-lance'] ?? 0) <= 0) return;
  const base = Math.atan2(w.bvy[b], w.bvx[b]);
  const dmg = w.bdmg[b] * 0.5;
  const chain = w.ranks['forked-flame'] ?? 0;
  for (let k = 0; k < 3; k++) {
    const a = base + (k - 1) * (Math.PI / 6);
    w.spawnBullet(
      w.bx[b],
      w.by[b],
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
  const dmg = LANCE.damage * (r >= 3 ? 1.4 : 1) * (r >= 5 ? 1.3 : 1) * w.stats.damageMul;
  const radius = r >= 5 ? LANCE.wideRadius : LANCE.radius;
  const life = LANCE.life * w.stats.lifeMul;
  const sx = w.px;
  const sy = w.py - 18;
  const extra = w.hasRelic('hollow-crown') ? 1 : 0;
  for (let k = 0; k < 1 + extra; k++) {
    w.spawnBullet(sx, sy, w.aimX * LANCE.speed, w.aimY * LANCE.speed, dmg, 0, life, 2, 0, radius);
  }
  if (r >= 2) w.spawnBullet(sx, sy, -w.aimX * LANCE.speed, -w.aimY * LANCE.speed, dmg, 0, life, 2, 0, radius);
  w.events.lances++;
}

/** Ring a bell and call meteors down on distinct nearby foes. */
function fireBell(w: World): void {
  if ((w.ranks['brimstone-bell'] ?? 0) <= 0) return;
  w.events.bells++;
  const candidates: number[] = [];
  const range2 = BELL.range * BELL.range;
  for (let k = 0; k < w.aliveList.length; k++) {
    const i = w.aliveList[k];
    if (isObjectEnemy(w.etype[i])) continue;
    const dx = w.ex[i] - w.px;
    const dy = w.ey[i] - w.py;
    if (dx * dx + dy * dy <= range2) candidates.push(i);
  }
  const n = Math.min(meteorCount(w), candidates.length);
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

/** One fixed step of all weapon behaviour. No-ops entirely when weapons are off. */
export function updateWeapons(w: World, dt: number): void {
  if (!w.weaponsEnabled) return;
  for (let k = 0; k < w.aliveList.length; k++) { const i = w.aliveList[k]; if (w.ehitCd[i] > 0) w.ehitCd[i] -= dt; }
  for (let k = 0; k < w.orbitCd.length; k++) if (w.orbitCd[k] > 0) w.orbitCd[k] -= dt;

  w.slashCooldown -= dt;
  if (w.slashCooldown <= 0) {
    const sr = w.ranks['shade-arc'] ?? 0;
    if (sr > 0) {
      w.slashCooldown = (sr >= 4 ? SHADE_ARC.fastCooldown : SHADE_ARC.cooldown) * w.stats.cooldownMul;
      fireShadeArc(w);
    }
  }
  w.lanceCooldown -= dt;
  if (w.lanceCooldown <= 0) {
    const lr = w.ranks['ember-lance'] ?? 0;
    if (lr > 0) {
      w.lanceCooldown = (lr >= 4 ? LANCE.fastCooldown : LANCE.cooldown) * w.stats.cooldownMul;
      fireLance(w);
    }
  }
  w.bellCooldown -= dt;
  if (w.bellCooldown <= 0) {
    const br = w.ranks['brimstone-bell'] ?? 0;
    if (br > 0) {
      w.bellCooldown = (br >= 5 ? BELL.fastCooldown : BELL.cooldown) * w.stats.cooldownMul;
      fireBell(w);
    }
  }

  // Only heroes who own Ember Bolt fire it (the Shadowblade starts without it).
  const r = w.ranks['ember-bolt'] ?? 0;
  w.boltCooldown -= dt;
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
        w.spawnBullet(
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
      }
      w.events.shots += n;
    }
  }

  fireOrbit(w);
  fireNova(w, dt);
}
