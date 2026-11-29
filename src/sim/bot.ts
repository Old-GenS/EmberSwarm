// A simple kiting bot, used by the headless sim check and by ?bot=1 in the browser.
import { MAX_ENEMY_SHOTS, MAX_GEMS, type Input, type World } from './world';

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
