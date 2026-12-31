// The Molten Warden: a three-attack boss loop with telegraphed hazards.
import { BOSS_TYPE, ENEMIES, FROST_WRAITH_TYPE, PALE_STAG_TYPE, WINTERS_HERALD_TYPE } from '../content/defs';
import { hpMulAt } from '../content/waves';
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

/** The Winter's Herald: telegraphed cone/lines/tomb, then a faster Long Night below half health. */
export const HERALD = {
  interval: 4.2,
  fan: { telegraph: 0.9, range: 240, arc: (70 * Math.PI) / 180, shots: 9, spread: (60 * Math.PI) / 180, speed: 130, damage: 10, life: 5 },
  spikes: { telegraph: 1.0, length: 520, width: 46, damage: 18, offsets: [0, (25 * Math.PI) / 180, (-25 * Math.PI) / 180] },
  tomb: { telegraph: 0.9, radius: 55, damage: 18, gap: 0.6, count: 3 },
  longNight: { threshold: 0.5, cooldownMul: 0.75, wraiths: 2 },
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
  w.bossTombLeft = 0;
  w.bossTombTimer = 0;
  w.bossNightDone = false;
  w.bossAimAngle = 0;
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
    w.addHazard('cone', x, y, CLEAVE.range, angle, CLEAVE.arc, CLEAVE.telegraph, CLEAVE.damage, -1, true);
    w.bossMode = 'wind';
    w.bossTimer = CLEAVE.telegraph;
  } else if (kind === 'eruption') {
    w.addHazard('circle', w.px, w.py, ERUPTION.r, 0, 0, ERUPTION.telegraph, ERUPTION.damage, -1, true);
    for (let k = 1; k < ERUPTION.count; k++) {
      const a = w.rng.next() * Math.PI * 2;
      const d = Math.sqrt(w.rng.next()) * ERUPTION.spread;
      w.addHazard('circle', w.px + Math.cos(a) * d, w.py + Math.sin(a) * d, ERUPTION.r, 0, 0, ERUPTION.telegraph, ERUPTION.damage, -1, true);
    }
    w.bossMode = 'wind';
    w.bossTimer = ERUPTION.telegraph;
  } else {
    w.addHazard('circle', x, y, FURNACE.r, 0, 0, FURNACE.telegraph, 0, -1, true);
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



function heraldTelegraph(kind: string): number {
  if (kind === 'spikes') return HERALD.spikes.telegraph;
  if (kind === 'tomb') return HERALD.tomb.telegraph;
  return HERALD.fan.telegraph;
}

function startHeraldAttack(w: World, i: number): void {
  const seq = w.bossAttackIndex++ % 3;
  const kind = seq === 0 ? 'blizzard' : seq === 1 ? 'spikes' : 'tomb';
  w.bossKind = kind;
  const x = w.ex[i];
  const y = w.ey[i];
  if (kind === 'blizzard') {
    // A cone telegraph, then a fan of nine shots along it.
    const angle = Math.atan2(w.py - y, w.px - x);
    w.bossAimAngle = angle;
    w.addHazard('cone', x, y, HERALD.fan.range, angle, HERALD.fan.arc, HERALD.fan.telegraph, 0, -1, true);
    w.bossMode = 'wind';
    w.bossTimer = HERALD.fan.telegraph;
  } else if (kind === 'spikes') {
    // Three lines from the boss: at the player and ±25° around it.
    const angle = Math.atan2(w.py - y, w.px - x);
    for (const offset of HERALD.spikes.offsets) {
      w.addLineHazard(x, y, angle + offset, HERALD.spikes.length, HERALD.spikes.width, HERALD.spikes.telegraph, HERALD.spikes.damage);
    }
    w.bossMode = 'wind';
    w.bossTimer = HERALD.spikes.telegraph;
  } else {
    // Frozen Tomb: three circles on the player's position, 0.6 s apart.
    w.addHazard('circle', w.px, w.py, HERALD.tomb.radius, 0, 0, HERALD.tomb.telegraph, HERALD.tomb.damage, -1, true);
    w.bossTombLeft = HERALD.tomb.count - 1;
    w.bossTombTimer = HERALD.tomb.gap;
    w.bossMode = 'wind';
    w.bossTimer = HERALD.tomb.telegraph;
  }
}

function updateHerald(w: World, dt: number): void {
  w.bossHold = false;
  const i = w.bossSlot;
  if (i < 0 || !w.ealive[i]) return;

  if (!w.bossNightDone && w.ehp[i] < w.emaxHp[i] * HERALD.longNight.threshold) {
    w.bossNightDone = true;
    w.events.banners.push('The Long Night deepens');
    const hpMul = hpMulAt(w.time, w.phases);
    for (let k = 0; k < HERALD.longNight.wraiths; k++) {
      const a = (k / HERALD.longNight.wraiths) * Math.PI * 2;
      w.spawnEnemy(FROST_WRAITH_TYPE, hpMul, w.ex[i] + Math.cos(a) * 70, w.ey[i] + Math.sin(a) * 70);
    }
  }
  const cdMul = w.bossNightDone ? HERALD.longNight.cooldownMul : 1;

  // Frozen Tomb's queued circles keep landing through the recover gap.
  if (w.bossTombLeft > 0) {
    w.bossTombTimer -= dt;
    if (w.bossTombTimer <= 0) {
      w.addHazard('circle', w.px, w.py, HERALD.tomb.radius, 0, 0, HERALD.tomb.telegraph, HERALD.tomb.damage, -1, true);
      w.bossTombLeft--;
      w.bossTombTimer = HERALD.tomb.gap;
    }
  }

  if (w.bossMode === 'wait') {
    w.bossTimer -= dt;
    if (w.bossTimer <= 0) startHeraldAttack(w, i);
    return;
  }
  if (w.bossMode === 'wind') {
    w.bossHold = true;
    w.bossTimer -= dt;
    if (w.bossTimer <= 0) {
      if (w.bossKind === 'blizzard') {
        const x = w.ex[i];
        const y = w.ey[i] - 20;
        for (let k = 0; k < HERALD.fan.shots; k++) {
          const a = w.bossAimAngle + (k / (HERALD.fan.shots - 1) - 0.5) * HERALD.fan.spread;
          w.spawnEnemyShot(x, y, Math.cos(a) * HERALD.fan.speed, Math.sin(a) * HERALD.fan.speed, HERALD.fan.damage, HERALD.fan.life);
        }
      }
      const telegraph = heraldTelegraph(w.bossKind);
      w.bossMode = 'recover';
      w.bossTimer = Math.max(0.1, HERALD.interval * cdMul - telegraph);
    }
    return;
  }
  w.bossTimer -= dt;
  if (w.bossTimer <= 0) {
    w.bossMode = 'wind';
    startHeraldAttack(w, i);
  }
}

/** Boss update by realm boss type. */
const BOSS_AI: Record<number, (w: World, dt: number) => void> = {
  [BOSS_TYPE]: updateWarden,
  [PALE_STAG_TYPE]: updateStag,
  [WINTERS_HERALD_TYPE]: updateHerald,
};

export function updateBoss(w: World, dt: number): void {
  const ai = BOSS_AI[w.realm.bossType];
  if (ai) ai(w, dt);
}

export const BOSS_ATTACKS = { CLEAVE, ERUPTION, FURNACE, HERALD, name: ENEMIES[BOSS_TYPE].name };
