// A simple kiting bot, used by the headless sim check and by ?bot=1 in the browser.
import { MAX_CHESTS, MAX_ENEMY_SHOTS, MAX_GEMS, type Input, type World } from './world';

/** Preferred level-up order: resonances first, then the build that enables them. */
export const BOT_PRIORITY: string[] = [
  'wheel-of-cinders',
  'funeral-pyre',
  'cascading-ruin',
  'cinder-orbit',
  'forked-flame',
  'ash-nova',
  'kindled-wounds',
  'ember-bolt',
  'pyre',
  'splinter',
  'kindling',
  'quickflame',
  'wide-ash',
  'ember-heart',
  'searing',
  'smoulder',
  'ashwalker',
  'soulpull',
];

/** Index of the offered choice that appears earliest in BOT_PRIORITY. */
export function botPick(w: World): number {
  let best = 0;
  let bestRank = Infinity;
  for (let i = 0; i < w.choices.length; i++) {
    const rank = BOT_PRIORITY.indexOf(w.choices[i].id);
    const r = rank < 0 ? Infinity : rank;
    if (r < bestRank) {
      bestRank = r;
      best = i;
    }
  }
  return best;
}

/** Steer away from nearby enemies (inverse-square), toward the nearest gem, with a slow orbit. */
export function botInput(w: World): Input {
  let fx = 0;
  let fy = 0;
  for (let k = 0; k < w.aliveList.length; k++) {
    const i = w.aliveList[k];
    const dx = w.px - w.ex[i];
    const dy = w.py - w.ey[i];
    const d2 = dx * dx + dy * dy;
    if (d2 > 220 * 220) continue;
    const m = w.emass[i] / Math.max(d2, 100);
    fx += dx * m;
    fy += dy * m;
  }
  // Enemy shots: weight 3x an imp, same inverse-square falloff.
  for (let i = 0; i < MAX_ENEMY_SHOTS; i++) {
    if (!w.salive[i]) continue;
    const dx = w.px - w.sx[i];
    const dy = w.py - w.sy[i];
    const d2 = dx * dx + dy * dy;
    if (d2 > 160 * 160) continue;
    const m = 3 / Math.max(d2, 100);
    fx += dx * m;
    fy += dy * m;
  }
  // Live hazards: strong push away from circles, and away from a cone's origin.
  for (const h of w.hazards) {
    if (!h.alive) continue;
    const dx = w.px - h.x;
    const dy = w.py - h.y;
    const d2 = dx * dx + dy * dy;
    const d = Math.sqrt(d2) || 0.001;
    if (d > h.r + 40) continue;
    if (h.kind === 'cone') {
      let da = Math.atan2(dy, dx) - h.angle;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) >= h.arc / 2) continue;
      const side = da > 0 ? 1 : -1;
      fx += (dx / d) * 8 + (-dy / d) * side * 4;
      fy += (dy / d) * 8 + (dx / d) * side * 4;
    } else {
      const m = 8 / Math.max(d2, 100);
      fx += dx * m;
      fy += dy * m;
    }
  }
  let gd = Infinity;
  let gx = 0;
  let gy = 0;
  for (let g = 0; g < MAX_GEMS; g++) {
    if (!w.galive[g]) continue;
    const dx = w.gx[g] - w.px;
    const dy = w.gy[g] - w.py;
    const d = dx * dx + dy * dy;
    if (d < gd) {
      gd = d;
      gx = dx;
      gy = dy;
    }
  }
  const danger = Math.sqrt(fx * fx + fy * fy);
  if (gd < Infinity) {
    const d = Math.sqrt(gd);
    const pull = 0.004 / (1 + danger * 400);
    fx += (gx / d) * pull;
    fy += (gy / d) * pull;
  }
  const a = w.time * 0.3;
  fx += Math.cos(a) * 0.0015;
  fy += Math.sin(a) * 0.0015;
  const l = Math.sqrt(fx * fx + fy * fy) || 1;
  return { mx: fx / l, my: fy / l };
}

// ------------------------------------------------------------------ bot tiers

import { ENEMIES } from '../content/defs';

/** `still` stands in the swarm; `kiter` is the original bot; `skilled` predicts danger. */
export type BotId = 'still' | 'kiter' | 'skilled';

export const BOTS: Record<BotId, (w: World) => Input> = {
  still: () => ({ mx: 0, my: 0 }),
  kiter: botInput,
  skilled: skilledInput,
};

const HORIZON = 0.35;

/**
 * Sample 16 directions plus standing still, predict where each puts the hero
 * 0.35 s from now, and steer to the lowest-danger spot. Deterministic: all loops
 * walk the fixed pools in index order.
 */
export function skilledInput(w: World): Input {
  const speed = w.hero.speed * w.stats.speedMul;
  const travel = speed * HORIZON;

  // The current position's enemy+shot danger decides whether pickups are worth it.
  const currentDanger = enemyShotDanger(w, w.px, w.py);
  const greed = currentDanger < 0.02;

  let nearestGemX = 0;
  let nearestGemY = 0;
  let nearestGemD = Infinity;
  if (greed) {
    for (let g = 0; g < MAX_GEMS; g++) {
      if (!w.galive[g]) continue;
      const dx = w.gx[g] - w.px;
      const dy = w.gy[g] - w.py;
      const d2 = dx * dx + dy * dy;
      if (d2 < nearestGemD) {
        nearestGemD = d2;
        nearestGemX = dx;
        nearestGemY = dy;
      }
    }
  }
  let nearestChestX = 0;
  let nearestChestY = 0;
  let nearestChestD = Infinity;
  if (greed) {
    for (let c = 0; c < MAX_CHESTS; c++) {
      if (!w.calive[c]) continue;
      const dx = w.cx[c] - w.px;
      const dy = w.cy[c] - w.py;
      const d2 = dx * dx + dy * dy;
      if (d2 < nearestChestD) {
        nearestChestD = d2;
        nearestChestX = dx;
        nearestChestY = dy;
      }
    }
  }

  let bestX = 0;
  let bestY = 0;
  let bestScore = Infinity;
  // 16 directions, then "stand still" as the final candidate; ties keep the earlier one.
  for (let k = 0; k <= 16; k++) {
    let mx = 0;
    let my = 0;
    if (k < 16) {
      const a = (k / 16) * Math.PI * 2;
      mx = Math.cos(a);
      my = Math.sin(a);
    }
    const px = w.px + mx * travel;
    const py = w.py + my * travel;
    let score = enemyShotDanger(w, px, py);
    score += hazardDanger(w, px, py);
    if (greed) {
      if (nearestGemD < Infinity) {
        const gd = Math.sqrt((nearestGemX - mx * travel) ** 2 + (nearestGemY - my * travel) ** 2);
        score -= 0.002 / (1 + gd / 100);
      }
      if (nearestChestD < Infinity) {
        const cd = Math.sqrt((nearestChestX - mx * travel) ** 2 + (nearestChestY - my * travel) ** 2);
        score -= 0.01 / (1 + cd / 100);
      }
    }
    if (score < bestScore) {
      bestScore = score;
      bestX = mx;
      bestY = my;
    }
  }
  return { mx: bestX, my: bestY };
}

/** Enemies are assumed to chase the predicted position in a straight line. */
function enemyShotDanger(w: World, px: number, py: number): number {
  let score = 0;
  const reach = 260 + HORIZON * 150;
  for (let k = 0; k < w.aliveList.length; k++) {
    const i = w.aliveList[k];
    const def = ENEMIES[w.etype[i]];
    let ex = w.ex[i];
    let ey = w.ey[i];
    let dx = px - ex;
    let dy = py - ey;
    let d2 = dx * dx + dy * dy;
    if (d2 > reach * reach) continue;
    const speed = def.speed * (w.eelite[i] ? 1.1 : 1);
    const d = Math.sqrt(d2);
    if (d > 0.001) {
      ex += (dx / d) * speed * HORIZON;
      ey += (dy / d) * speed * HORIZON;
      dx = px - ex;
      dy = py - ey;
      d2 = dx * dx + dy * dy;
    }
    if (d2 <= 260 * 260) {
      const dmg = def.damage * (w.eelite[i] ? 1.5 : 1);
      score += dmg / Math.max(d2, 144);
    }
  }
  for (let i = 0; i < MAX_ENEMY_SHOTS; i++) {
    if (!w.salive[i]) continue;
    const dx = px - (w.sx[i] + w.svx[i] * HORIZON);
    const dy = py - (w.sy[i] + w.svy[i] * HORIZON);
    score += (3 * w.sdmg[i]) / Math.max(dx * dx + dy * dy, 64);
  }
  return score;
}

function hazardDanger(w: World, px: number, py: number): number {
  let score = 0;
  for (const h of w.hazards) {
    if (!h.alive || h.damage <= 0 || h.telegraph > 0.9) continue;
    const dx = px - h.x;
    const dy = py - h.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d >= h.r + 14) continue;
    if (h.kind === 'cone') {
      let da = Math.atan2(dy, dx) - h.angle;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      if (Math.abs(da) >= h.arc / 2) continue;
    }
    score += 1000;
  }
  return score;
}

// ------------------------------------------------------------ build policies

export type PickId = 'default' | 'orbit-chain' | 'nova-burn' | 'splinter-pyre' | 'stats';

const PATH_PRIORITY: Record<Exclude<PickId, 'default'>, string[]> = {
  'orbit-chain': [
    'wheel-of-cinders',
    'cinder-orbit',
    'forked-flame',
    'ember-bolt',
    'kindling',
    'quickflame',
    'wide-ash',
    'ember-heart',
  ],
  'nova-burn': [
    'funeral-pyre',
    'ash-nova',
    'kindled-wounds',
    'kindling',
    'quickflame',
    'wide-ash',
    'ember-heart',
    'ember-bolt',
  ],
  'splinter-pyre': [
    'cascading-ruin',
    'splinter',
    'pyre',
    'ember-bolt',
    'searing',
    'kindling',
    'quickflame',
    'wide-ash',
    'ember-heart',
  ],
  stats: [
    'kindling',
    'quickflame',
    'ember-bolt',
    'searing',
    'ember-heart',
    'smoulder',
    'ashwalker',
    'soulpull',
    'wide-ash',
  ],
};

/** The build-path pick policy for the balance harness. */
export function pickBy(policy: PickId, w: World): number {
  if (policy === 'default') return botPick(w);
  const preferred = PATH_PRIORITY[policy];
  let best = -1;
  let bestRank = Infinity;
  for (let i = 0; i < w.choices.length; i++) {
    const rank = preferred.indexOf(w.choices[i].id);
    const r = rank < 0 ? Infinity : rank;
    if (r < bestRank) {
      bestRank = r;
      best = i;
    }
  }
  if (best >= 0) return best;

  if (policy === 'stats') {
    // A stats run never takes a resonance, a modifier, or a non-stat weapon
    // unless every offer is one of those.
    best = -1;
    bestRank = Infinity;
    for (let i = 0; i < w.choices.length; i++) {
      const u = w.choices[i];
      if (u.kind === 'resonance' || u.kind === 'modifier') continue;
      if (u.id === 'cinder-orbit' || u.id === 'ash-nova') continue;
      const rank = BOT_PRIORITY.indexOf(u.id);
      const r = rank < 0 ? Infinity : rank;
      if (r < bestRank) {
        bestRank = r;
        best = i;
      }
    }
    if (best >= 0) return best;
  }
  return botPick(w);
}
