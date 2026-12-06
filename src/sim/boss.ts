// The Molten Warden: a three-attack boss loop with telegraphed hazards.
import { BOSS_TYPE, ENEMIES, PALE_STAG_TYPE } from '../content/defs';
import type { World } from './world';

const CLEAVE = { range: 170, arc: (120 * Math.PI) / 180, telegraph: 0.9, damage: 30 };
const ERUPTION = { r: 45, telegraph: 1.2, damage: 25, count: 6, spread: 220 };
const FURNACE = { r: 70, telegraph: 0.8, shots: 16, speed: 130, damage: 12, life: 5, secondDelay: 0.6, secondTurn: (11.25 * Math.PI) / 180 };

/** The Pale Stag: alternating line attacks, with a one-time heal/speed surge below half health. */
export const STAG = {
  interval: 4.5,
  rush: { length: 420, width: 56, telegraph: 0.9, damage: 22, moveTime: 0.25 },
  stampede: { offsets: [-150, -50, 50, 150], length: 700, width: 60, telegraph: 1.2, damage: 18 },
  grace: { threshold: 0.5, heal: 0.1, speedMul: 1.5, time: 6 },
};

export function spawnBoss(w: World, x: number, y: number): number {
  const i = w.spawnEnemy(w.realm.bossType, 1, x, y);
  if (i < 0) return -1;
  w.bossSlot = i;
  w.emaxHp[i] = w.ehp[i];
  w.bossMode = 'wait';
  w.bossTimer = 2.0;
  w.bossStill = 0;
  w.bossAttackIndex = 0;
  w.bossSecond = 0;
  w.bossHold = false;
  w.bossGraceDone = false;
  w.bossGraceTimer = 0;
  w.bossSpeedMul = 1;
  w.bossRushT = 0;
  return i;
}

function startAttack(w: World, i: number): void {
  const seq = w.bossAttackIndex++ % 4;
  let kind: 'cleave' | 'eruption' | 'furnace';
  if (seq === 0 || seq === 2) kind = 'cleave';
  else if (seq === 1) kind = 'eruption';
  else kind = w.ehp[i] < w.emaxHp[i] * 0.5 ? 'furnace' : 'eruption';

  w.bossKind = kind;
  const x = w.ex[i];
  const y = w.ey[i];
  if (kind === 'cleave') {
    const angle = Math.atan2(w.py - y, w.px - x);
    w.addHazard('cone', x, y, CLEAVE.range, angle, CLEAVE.arc, CLEAVE.telegraph, CLEAVE.damage);
    w.bossMode = 'wind';
    w.bossTimer = CLEAVE.telegraph;
  } else if (kind === 'eruption') {
    w.addHazard('circle', w.px, w.py, ERUPTION.r, 0, 0, ERUPTION.telegraph, ERUPTION.damage);
    for (let k = 1; k < ERUPTION.count; k++) {
      const a = w.rng.next() * Math.PI * 2;
      const d = Math.sqrt(w.rng.next()) * ERUPTION.spread;
      w.addHazard('circle', w.px + Math.cos(a) * d, w.py + Math.sin(a) * d, ERUPTION.r, 0, 0, ERUPTION.telegraph, ERUPTION.damage);
    }
    w.bossMode = 'wind';
    w.bossTimer = ERUPTION.telegraph;
  } else {
    w.addHazard('circle', x, y, FURNACE.r, 0, 0, FURNACE.telegraph, 0);
    w.bossMode = 'wind';
    w.bossTimer = FURNACE.telegraph;
  }
}

function fireRing(w: World, i: number, offset: number): void {
  const x = w.ex[i];
  const y = w.ey[i] - 20;
  for (let k = 0; k < FURNACE.shots; k++) {
    const a = (k / FURNACE.shots) * Math.PI * 2 + offset;
    w.spawnEnemyShot(x, y, Math.cos(a) * FURNACE.speed, Math.sin(a) * FURNACE.speed, FURNACE.damage, FURNACE.life);
  }
}

function triggerAttack(w: World, i: number): void {
  // The hazard(s) themselves trigger in World.updateHazards. Furnace adds bullets here.
  // Use the attack chosen at telegraph start: hp may cross 50% during the windup.
  if (w.bossKind === 'furnace') {
    fireRing(w, i, 0);
    w.bossSecond = FURNACE.secondDelay;
  }
}

function updateWarden(w: World, dt: number): void {
  w.bossHold = false;
  const i = w.bossSlot;
  if (i < 0 || !w.ealive[i]) return;

  if (w.bossSecond > 0) {
    w.bossSecond -= dt;
    if (w.bossSecond <= 0) {
      w.bossSecond = 0;
      fireRing(w, i, FURNACE.secondTurn);
    }
  }

  if (w.bossMode === 'wait') {
    w.bossTimer -= dt;
    if (w.bossTimer <= 0) startAttack(w, i);
    return;
  }
  if (w.bossMode === 'wind') {
    w.bossHold = true;
    w.bossTimer -= dt;
    if (w.bossTimer <= 0) {
      triggerAttack(w, i);
      w.bossMode = 'recover';
      w.bossTimer = 1.6;
      w.bossStill = 0.3;
    }
    return;
  }
  // recover: stand for the first 0.3 s, then chase while the 1.6 s gap runs out.
  if (w.bossStill > 0) {
    w.bossHold = true;
    w.bossStill -= dt;
  }
  w.bossTimer -= dt;
  if (w.bossTimer <= 0) {
    w.bossMode = 'wind';
    startAttack(w, i);
  }
}


function startStagAttack(w: World, i: number): void {
  const kind = w.bossAttackIndex++ % 2 === 0 ? 'rush' : 'stampede';
  w.bossKind = kind;
  const x = w.ex[i];
  const y = w.ey[i];
  if (kind === 'rush') {
    const angle = Math.atan2(w.py - y, w.px - x);
    w.addLineHazard(x, y, angle, STAG.rush.length, STAG.rush.width, STAG.rush.telegraph, STAG.rush.damage);
    w.bossRushX1 = x + Math.cos(angle) * STAG.rush.length;
    w.bossRushY1 = y + Math.sin(angle) * STAG.rush.length;
    w.bossMode = 'wind';
    w.bossTimer = STAG.rush.telegraph;
  } else {
    const angle = w.rng.next() * Math.PI * 2;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    const px = w.px;
    const py = w.py;
    for (const offset of STAG.stampede.offsets) {
      // A line centred on the player, shifted sideways by `offset`, running along the common angle.
      const cx = px - dy * offset;
      const cy = py + dx * offset;
      const x0 = cx - dx * (STAG.stampede.length / 2);
      const y0 = cy - dy * (STAG.stampede.length / 2);
      w.addLineHazard(x0, y0, angle, STAG.stampede.length, STAG.stampede.width, STAG.stampede.telegraph, STAG.stampede.damage);
    }
    w.bossMode = 'wind';
    w.bossTimer = STAG.stampede.telegraph;
  }
}

function updateStag(w: World, dt: number): void {
  w.bossHold = false;
  const i = w.bossSlot;
  if (i < 0 || !w.ealive[i]) return;

  if (w.bossGraceTimer > 0) {
    w.bossGraceTimer -= dt;
    if (w.bossGraceTimer <= 0) {
      w.bossGraceTimer = 0;
      w.bossSpeedMul = 1;
    }
  }
  if (!w.bossGraceDone && w.ehp[i] < w.emaxHp[i] * STAG.grace.threshold) {
    w.bossGraceDone = true;
    w.ehp[i] = Math.min(w.emaxHp[i], w.ehp[i] + w.emaxHp[i] * STAG.grace.heal);
    w.bossGraceTimer = STAG.grace.time;
    w.bossSpeedMul = STAG.grace.speedMul;
    w.events.banners.push('The Pale Stag shimmers');
  }

  // At the end of Antler Rush the stag glides to the line's end; dashes ignore thickets.
  if (w.bossRushT > 0) {
    w.bossHold = true;
    w.bossRushT = Math.max(0, w.bossRushT - dt);
    const u = 1 - w.bossRushT / STAG.rush.moveTime;
    w.ex[i] = w.bossRushX0 + (w.bossRushX1 - w.bossRushX0) * u;
    w.ey[i] = w.bossRushY0 + (w.bossRushY1 - w.bossRushY0) * u;
    if (w.bossRushT <= 0) {
      w.ex[i] = w.bossRushX1;
      w.ey[i] = w.bossRushY1;
    }
  }

  if (w.bossMode === 'wait') {
    w.bossTimer -= dt;
    if (w.bossTimer <= 0) startStagAttack(w, i);
    return;
  }
  if (w.bossMode === 'wind') {
    w.bossHold = true;
    w.bossTimer -= dt;
    if (w.bossTimer <= 0) {
      if (w.bossKind === 'rush') {
        w.bossRushT = STAG.rush.moveTime;
        w.bossRushX0 = w.ex[i];
        w.bossRushY0 = w.ey[i];
      }
      const telegraph = w.bossKind === 'rush' ? STAG.rush.telegraph : STAG.stampede.telegraph;
      w.bossMode = 'recover';
      w.bossTimer = Math.max(0.1, STAG.interval - telegraph);
    }
    return;
  }
  // recover: chase between attacks.
  w.bossTimer -= dt;
  if (w.bossTimer <= 0) {
    w.bossMode = 'wind';
    startStagAttack(w, i);
  }
}


/** Boss update by realm boss type. */
const BOSS_AI: Record<number, (w: World, dt: number) => void> = {
  [BOSS_TYPE]: updateWarden,
  [PALE_STAG_TYPE]: updateStag,
};

export function updateBoss(w: World, dt: number): void {
  const ai = BOSS_AI[w.realm.bossType];
  if (ai) ai(w, dt);
}

export const BOSS_ATTACKS = { CLEAVE, ERUPTION, FURNACE, name: ENEMIES[BOSS_TYPE].name };
