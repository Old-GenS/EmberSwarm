// The Molten Warden: a three-attack boss loop with telegraphed hazards.
import { BOSS_TYPE, ENEMIES } from '../content/defs';
import type { World } from './world';

const CLEAVE = { range: 170, arc: (120 * Math.PI) / 180, telegraph: 0.9, damage: 30 };
const ERUPTION = { r: 45, telegraph: 1.2, damage: 25, count: 6, spread: 220 };
const FURNACE = { r: 70, telegraph: 0.8, shots: 16, speed: 130, damage: 12, life: 5, secondDelay: 0.6, secondTurn: (11.25 * Math.PI) / 180 };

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

/** Boss update by realm boss type; only the Molten Warden exists today. */
const BOSS_AI: Record<number, (w: World, dt: number) => void> = {
  [BOSS_TYPE]: updateWarden,
};

export function updateBoss(w: World, dt: number): void {
  const ai = BOSS_AI[w.realm.bossType];
  if (ai) ai(w, dt);
}

export const BOSS_ATTACKS = { CLEAVE, ERUPTION, FURNACE, name: ENEMIES[BOSS_TYPE].name };
