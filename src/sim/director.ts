// Wave director: reads src/content/waves.ts and turns the clock into spawns.
import { AFFIXES, AFFIX_ORDER, ELITE_HP_MUL, ENEMIES, type AffixId } from '../content/defs';
import { EVENTS, phaseAt, phaseHpMul } from '../content/waves';
import { spawnBoss } from './boss';
import type { World } from './world';

const RING_RADIUS = 420;
const MAX_REGULAR = 700;

/** Realm-specific stand-ins for the Ashen schedule's named enemies. */
const EVENT_ENEMY: Record<string, Record<number, number>> = {
  whisperwood: { 0: 9, 1: 10, 2: 12, 5: 11, 6: 13 },
  frostveil: { 0: 15, 1: 16, 2: 18, 5: 17, 6: 19 },
};

function scheduledEnemy(w: World, type: number): number {
  return EVENT_ENEMY[w.realm.id]?.[type] ?? type;
}

function fireEvent(w: World, index: number): void {
  const e = EVENTS[index];
  if (e.kind === 'ring') {
    for (let k = 0; k < e.count; k++) {
      const a = (k / e.count) * Math.PI * 2;
      const type = scheduledEnemy(w, e.alternating ? (k % 2 === 0 ? 0 : 1) : 0);
      w.spawnEnemy(type, hpMulAtTime(w), w.px + Math.cos(a) * RING_RADIUS, w.py + Math.sin(a) * RING_RADIUS);
    }
    w.events.banners.push('They close in');
    return;
  }
  if (e.kind === 'elite') {
    const a = w.rng.next() * Math.PI * 2;
    const d = w.rng.range(520, 640);
    const eliteType = scheduledEnemy(w, e.enemy);
    const i = w.spawnEnemy(eliteType, 1, w.px + Math.cos(a) * d, w.py + Math.sin(a) * d);
    const names: string[] = [];
    if (i >= 0) {
      const def = ENEMIES[eliteType];
      w.eelite[i] = 1;
      w.erad[i] *= 1.35;
      w.ehp[i] = def.hp * hpMulAtTime(w) * ELITE_HP_MUL * w.pactHpMul;
      w.emaxHp[i] = w.ehp[i];
      // 2:00 and 4:00 get one affix; 6:00 and 8:00 get two distinct ones.
      const count = EVENTS[index].at >= 360 ? 2 : 1;
      const pool = AFFIX_ORDER.slice();
      for (let k = 0; k < count; k++) {
        const picked = Math.floor(w.rng.next() * pool.length);
        const id: AffixId = pool.splice(picked, 1)[0];
        w.eaffix[i] |= AFFIXES[id].bit;
        names.push(AFFIXES[id].name);
      }
    }
    w.events.banners.push(`An elite stirs — ${names.join(', ')}`);
    return;
  }
  if (e.kind === 'lull') {
    w.events.banners.push('The ground grows hot');
    return;
  }
  // boss
  const a = w.rng.next() * Math.PI * 2;
  spawnBoss(w, w.px + Math.cos(a) * 380, w.py + Math.sin(a) * 380);
  w.events.banners.push(w.realm.bossBanner);
}

function hpMulAtTime(w: World): number {
  const p = phaseAt(w.time, w.phases);
  return phaseHpMul(p, w.time);
}

export function updateDirector(w: World, dt: number): void {
  if (!w.directorEnabled) return;
  if (w.firedEvents.length !== EVENTS.length) w.firedEvents = new Uint8Array(EVENTS.length);
  for (let k = 0; k < EVENTS.length; k++) {
    if (!w.firedEvents[k] && w.time >= EVENTS[k].at) {
      w.firedEvents[k] = 1;
      fireEvent(w, k);
    }
  }

  const p = phaseAt(w.time, w.phases);
  const u = Number.isFinite(p.to) ? Math.min(1, Math.max(0, (w.time - p.from) / (p.to - p.from))) : 0;
  const rate = p.rate[0] + (p.rate[1] - p.rate[0]) * u;
  const hpMul = p.hpMul[0] + (p.hpMul[1] - p.hpMul[0]) * u;
  w.spawnAcc += rate * dt * w.pactSpawnMul;
  while (w.spawnAcc >= 1) {
    w.spawnAcc -= 1;
    if (w.enemyCount >= MAX_REGULAR) {
      w.spawnAcc = 0;
      break;
    }
    let sum = 0;
    for (let k = 0; k < p.mix.length; k++) sum += p.mix[k];
    let type = 0;
    if (sum > 0) {
      const r = w.rng.next() * sum;
      let acc = 0;
      for (let k = 0; k < p.mix.length; k++) {
        acc += p.mix[k];
        if (r < acc) {
          type = w.realm.enemies[k];
          break;
        }
      }
    }
    w.spawnEnemy(type, hpMul);
  }
}
