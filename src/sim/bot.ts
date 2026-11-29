// A simple kiting bot, used by the headless sim check and by ?bot=1 in the browser.
import { ENEMIES } from '../content/defs';
import { MAX_ENEMIES, MAX_GEMS, type Input, type World } from './world';

/** Steer away from nearby enemies (inverse-square), toward the nearest gem, with a slow orbit. */
export function botInput(w: World): Input {
  let fx = 0;
  let fy = 0;
  for (let i = 0; i < MAX_ENEMIES; i++) {
    if (!w.ealive[i]) continue;
    const dx = w.px - w.ex[i];
    const dy = w.py - w.ey[i];
    const d2 = dx * dx + dy * dy;
    if (d2 > 220 * 220) continue;
    const m = ENEMIES[w.etype[i]].mass / Math.max(d2, 100);
    fx += dx * m;
    fy += dy * m;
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
  const danger = Math.hypot(fx, fy);
  if (gd < Infinity) {
    const d = Math.sqrt(gd);
    const pull = 0.004 / (1 + danger * 400);
    fx += (gx / d) * pull;
    fy += (gy / d) * pull;
  }
  const a = w.time * 0.3;
  fx += Math.cos(a) * 0.0015;
  fy += Math.sin(a) * 0.0015;
  const l = Math.hypot(fx, fy) || 1;
  return { mx: fx / l, my: fy / l };
}
