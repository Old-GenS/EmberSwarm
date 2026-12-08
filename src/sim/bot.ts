// A simple kiting bot, used by the headless sim check and by ?bot=1 in the browser.
import { requirementsMet } from './upgrades';
import { ICE, THICKET } from '../content/objects';
import { MAX_CHESTS, MAX_ENEMY_PATCHES, MAX_ENEMY_SHOTS, MAX_GEMS, type Hazard, type Input, type World } from './world';

/** Preferred level-up order: resonances first, then the build that enables them. */
export const BOT_PRIORITY: string[] = [
  'wheel-of-cinders',
  'funeral-pyre',
  'cascading-ruin',
  'dawn-lance',
  'last-rite',
  'cinder-orbit',
  'forked-flame',
  'ash-nova',
  'kindled-wounds',
  'ember-lance',
  'brimstone-bell',
  'ember-bolt',
  'pyre',
  'splinter',
  'ashen-echo',
  'cinderfall',
  'kindling',
  'quickflame',
  'wide-ash',
  'ember-heart',
  'searing',
  'long-fuse',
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

/** Every bot declines relics and takes the level-up, exactly as chests worked before. */
export function chestPick(w: World): void {
  w.takeChestLevel();
}

/**
 * Opt-in relic policy for the balance harness: take `relicId` when an open chest
 * offers it, otherwise take the level-up. Returns whether the relic was taken.
 */
export function chestRelicPick(w: World, relicId: string): boolean {
  if (w.state !== 'chest') return false;
  const index = w.relicChoices.indexOf(relicId);
  if (index >= 0) {
    w.takeRelic(index);
    return true;
  }
  w.takeChestLevel();
  return false;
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
  // Live hazards: strong push away from circles, lines and cones.
  for (const h of w.hazards) {
    if (!h.alive) continue;
    if (!hazardContains(h, w.px, w.py, 40)) continue;
    if (h.kind === 'line') {
      const c = lineClosest(h, w.px, w.py);
      const dx = w.px - c.x;
      const dy = w.py - c.y;
      const d2 = dx * dx + dy * dy;
      const d = Math.sqrt(d2) || 0.001;
      const m = 8 / Math.max(d2, 100);
      fx += (dx / d) * m;
      fy += (dy / d) * m;
    } else if (h.kind === 'cone') {
      const dx = w.px - h.x;
      const dy = w.py - h.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 0.001;
      let da = Math.atan2(dy, dx) - h.angle;
      da = Math.atan2(Math.sin(da), Math.cos(da));
      const side = da > 0 ? 1 : -1;
      fx += (dx / d) * 8 + (-dy / d) * side * 4;
      fy += (dy / d) * 8 + (dx / d) * side * 4;
    } else {
      const dx = w.px - h.x;
      const dy = w.py - h.y;
      const d2 = dx * dx + dy * dy;
      const m = 8 / Math.max(d2, 100);
      fx += dx * m;
      fy += dy * m;
    }
  }
  // Blockers: repulse before the gem pull so the kiter walks around landmarks, not into them.
  for (const b of w.objects.blockers) {
    const dx = w.px - b.x;
    const dy = w.py - b.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 0.001;
    const reach = b.r + 60;
    if (d >= reach) continue;
    const m = (1 - d / reach) * 2;
    fx += (dx / d) * m;
    fy += (dy / d) * m;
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

const NEAR_HORIZON = 0.35;
const FAR_HORIZON = 0.8;
const FAR_WEIGHT = 0.6;

/** Boss band: stay close enough for Ember Bolt (420) but far enough to dodge. */
const BOSS_BAND_MIN = 200;
const BOSS_BAND_MAX = 330;
/** Melee band: close enough for Shade Arc (110) but far enough to leave a telegraph. */
const MELEE_BOSS_BAND_MIN = 60;
const MELEE_BOSS_BAND_MAX = 110;
const BOSS_BAND_WEIGHT = 0.004;

const GEM_RADIUS = 400;
const GEM_SAFE_RADIUS = 60;
const GEM_WEIGHT = 0.0008;
const GEM_SUM_CAP = 20;
const CROWD_RADIUS = 220;
const CROWD_WEIGHT = 0.0004;
/** Melee heroes stand in the crowd on purpose, so crowds weigh much less for them. */
const MELEE_CROWD_WEIGHT_MUL = 0.35;
const CONTINUITY_WEIGHT = 0.005;
/** Candidate-score threshold at which the skilled bot spends its dash (0.02–0.2). */
const DASH_DANGER_SCORE = 0.05;

// Scratch lists for the per-step gem scan (reused to avoid per-step allocation).
const gemX = new Float32Array(MAX_GEMS);
const gemY = new Float32Array(MAX_GEMS);
const gemVal = new Float32Array(MAX_GEMS);

/**
 * Sample 16 directions plus standing still at two horizons, and steer to the
 * lowest-danger spot while engaging the boss, routing embers and leaving
 * hazards early. Deterministic: all loops walk the fixed pools in index order.
 */
export function skilledInput(w: World): Input {
  const speed = w.hero.speed * w.stats.speedMul;

  // The current position's enemy+shot danger decides whether pickups are worth it.
  const currentDanger = enemyShotDanger(w, w.px, w.py, NEAR_HORIZON);
  const greed = currentDanger < 0.02;

  // Shrines: when the coast is clear, walk into an unused shrine and stay until it charges.
  if (!w.shrineBuff && currentDanger < 0.02) {
    let best: { x: number; y: number } | null = null;
    let bestD = 450 * 450;
    for (const shrine of w.objects.shrines) {
      if (shrine.used) continue;
      const dx = shrine.x - w.px;
      const dy = shrine.y - w.py;
      const d2 = dx * dx + dy * dy;
      if (d2 >= bestD) continue;
      bestD = d2;
      best = shrine;
    }
    if (best) {
      const dx = best.x - w.px;
      const dy = best.y - w.py;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 4) {
        const steer = repulseFromBlockers(w, dx / d, dy / d, w.px, w.py);
        const len = Math.sqrt(steer.x * steer.x + steer.y * steer.y) || 1;
        return { mx: steer.x / len, my: steer.y / len };
      }
      return { mx: 0, my: 0 };
    }
  }

  let gemN = 0;
  if (greed) {
    for (let g = 0; g < MAX_GEMS; g++) {
      if (!w.galive[g]) continue;
      const dx = w.gx[g] - w.px;
      const dy = w.gy[g] - w.py;
      if (dx * dx + dy * dy > GEM_RADIUS * GEM_RADIUS) continue;
      if (enemyNear(w, w.gx[g], w.gy[g], GEM_SAFE_RADIUS)) continue;
      gemX[gemN] = w.gx[g];
      gemY[gemN] = w.gy[g];
      gemVal[gemN] = w.gval[g];
      gemN++;
    }
  }
  let nearestChestX = 0;
  let nearestChestY = 0;
  let nearestChestD = Infinity;
  if (greed) {
    for (let c = 0; c < MAX_CHESTS; c++) {
      if (!w.calive[c]) continue;
      if (enemyNear(w, w.cx[c], w.cy[c], GEM_SAFE_RADIUS)) continue;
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

  // Sun Ward: turn the aim toward the side a nearby shot is coming from so the ward meets it.
  const wardFace = wardFacingTarget(w);

  // Reward carrying on in the current direction so the bot does not dither in place.
  const pv = Math.sqrt(w.pvx * w.pvx + w.pvy * w.pvy);
  const headingX = pv > 1 ? w.pvx / pv : 0;
  const headingY = pv > 1 ? w.pvy / pv : 0;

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
    const nx = w.px + mx * speed * NEAR_HORIZON;
    const ny = w.py + my * speed * NEAR_HORIZON;
    const fx = w.px + mx * speed * FAR_HORIZON;
    const fy = w.py + my * speed * FAR_HORIZON;
    let score = positionScore(w, nx, ny, NEAR_HORIZON, mx, my, greed, gemN, nearestChestX, nearestChestY, nearestChestD)
      + FAR_WEIGHT * positionScore(w, fx, fy, FAR_HORIZON, mx, my, greed, gemN, nearestChestX, nearestChestY, nearestChestD);
    score -= CONTINUITY_WEIGHT * (mx * headingX + my * headingY);
    if (wardFace) score -= 0.008 * (mx * wardFace.x + my * wardFace.y);
    if (score < bestScore) {
      bestScore = score;
      bestX = mx;
      bestY = my;
    }
  }
  const steer = repulseFromBlockers(w, bestX, bestY, w.px, w.py);
  const len = Math.sqrt(steer.x * steer.x + steer.y * steer.y) || 1;
  return { mx: steer.x / len, my: steer.y / len, dash: wantsDash(w, bestScore) };
}


/** Direction of the nearest incoming shot worth turning the Sun Ward toward, or null. */
function wardFacingTarget(w: World): { x: number; y: number } | null {
  if ((w.ranks['sun-ward'] ?? 0) <= 0) return null;
  let best = -1;
  let bestD = 220 * 220;
  for (let i = 0; i < MAX_ENEMY_SHOTS; i++) {
    if (!w.salive[i]) continue;
    const dx = w.sx[i] - w.px;
    const dy = w.sy[i] - w.py;
    const d2 = dx * dx + dy * dy;
    if (d2 >= bestD) continue;
    // Only shots actually heading at the player are worth turning for.
    if (w.svx[i] * -dx + w.svy[i] * -dy <= 0) continue;
    best = i;
    bestD = d2;
  }
  if (best < 0) return null;
  const dx = w.sx[best] - w.px;
  const dy = w.sy[best] - w.py;
  const d = Math.sqrt(dx * dx + dy * dy) || 1;
  return { x: dx / d, y: dy / d };
}

/** Dash when a hazard is about to land on us or the best move is still highly dangerous. */
function wantsDash(w: World, bestScore: number): boolean {
  if (w.dashCharges < 1) return false;
  if (bestScore >= DASH_DANGER_SCORE) return true;
  for (const h of w.hazards) {
    if (!h.alive || h.damage <= 0) continue;
    if (h.telegraph <= 0 || h.telegraph > 0.4) continue;
    if (!hazardContains(h, w.px, w.py)) continue;
    return true;
  }
  return false;
}

function positionScore(
  w: World,
  px: number,
  py: number,
  horizon: number,
  mx: number,
  my: number,
  greed: boolean,
  gemN: number,
  chestX: number,
  chestY: number,
  chestD: number,
): number {
  let score = enemyShotDanger(w, px, py, horizon);
  score += hazardDanger(w, px, py);
  score += blockerDanger(w, px, py);
  score += thicketDanger(w, px, py);
  score += iceDanger(w, px, py);
  score += bossBandDanger(w, px, py);
  score += crowdDanger(w, px, py, mx, my);
  if (greed) {
    if (gemN > 0) {
      let sum = 0;
      for (let g = 0; g < gemN; g++) {
        const dx = gemX[g] - px;
        const dy = gemY[g] - py;
        const d = Math.sqrt(dx * dx + dy * dy);
        sum += gemVal[g] / (1 + d / 100);
      }
      if (sum > GEM_SUM_CAP) sum = GEM_SUM_CAP;
      score -= GEM_WEIGHT * sum;
    }
    if (chestD < Infinity) {
      const cd = Math.sqrt((chestX - (px - w.px)) ** 2 + (chestY - (py - w.py)) ** 2);
      score -= 0.01 / (1 + cd / 100);
    }
  }
  return score;
}

/** Candidate positions near or inside a blocker are penalised so the skilled bot routes around. */
function blockerDanger(w: World, px: number, py: number): number {
  let score = 0;
  for (const b of w.objects.blockers) {
    const dx = px - b.x;
    const dy = py - b.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    const reach = b.r + w.hero.radius + 26;
    if (d >= reach) continue;
    score += 2 * (1 - d / reach);
  }
  return score;
}

/** A mild cost for standing in a thicket: half the blocker repulsion strength. */
function thicketDanger(w: World, px: number, py: number): number {
  let score = 0;
  for (const thicket of w.objects.thickets) {
    const dx = px - thicket.x;
    const dy = py - thicket.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d >= THICKET.radius) continue;
    score += 1 - d / THICKET.radius;
  }
  return score;
}

/** Black ice is a mild cost like a thicket: the slide makes turns unreliable. */
function iceDanger(w: World, px: number, py: number): number {
  let score = 0;
  for (const ice of w.objects.ices) {
    const dx = px - ice.x;
    const dy = py - ice.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d >= ICE.radius) continue;
    score += 1 - d / ICE.radius;
  }
  return score;
}

/** Add blocker repulsion to a steering vector (every bot gets this, not just the kiter). */
function repulseFromBlockers(w: World, fx: number, fy: number, x: number, y: number): { x: number; y: number } {
  for (const b of w.objects.blockers) {
    const dx = x - b.x;
    const dy = y - b.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 0.001;
    const reach = b.r + 60;
    if (d >= reach) continue;
    const m = (1 - d / reach) * 2;
    fx += (dx / d) * m;
    fy += (dy / d) * m;
  }
  return { x: fx, y: fy };
}

/** Is any living enemy within `radius` of a point? */
function enemyNear(w: World, x: number, y: number, radius: number): boolean {
  let found = false;
  w.forEachNear(x, y, radius, (i) => {
    if (!w.ealive[i]) return;
    const dx = w.ex[i] - x;
    const dy = w.ey[i] - y;
    if (dx * dx + dy * dy <= radius * radius) {
      found = true;
      return true;
    }
  });
  return found;
}

/** Penalty for letting the predicted position leave the boss engagement band. */
function bossBandDanger(w: World, px: number, py: number): number {
  const b = w.bossSlot;
  if (b < 0 || !w.ealive[b]) return 0;
  const dx = w.ex[b] - px;
  const dy = w.ey[b] - py;
  const d = Math.sqrt(dx * dx + dy * dy);
  const melee = isMeleeHero(w);
  const min = melee ? MELEE_BOSS_BAND_MIN : BOSS_BAND_MIN;
  const max = melee ? MELEE_BOSS_BAND_MAX : BOSS_BAND_MAX;
  if (d > max) {
    const over = (d - max) / 100;
    return BOSS_BAND_WEIGHT * over * over;
  }
  if (d < min) {
    const over = (min - d) / 100;
    return BOSS_BAND_WEIGHT * over * over;
  }
  return 0;
}

/** Enemies within a 90° cone ahead of the candidate; steers toward open space. */
function crowdDanger(w: World, px: number, py: number, mx: number, my: number): number {
  let count = 0;
  const r2 = CROWD_RADIUS * CROWD_RADIUS;
  for (let k = 0; k < w.aliveList.length; k++) {
    const i = w.aliveList[k];
    const dx = w.ex[i] - px;
    const dy = w.ey[i] - py;
    const d2 = dx * dx + dy * dy;
    if (d2 > r2) continue;
    if (mx === 0 && my === 0) count++;
    else if (dx * mx + dy * my > 0) count++;
  }
  return CROWD_WEIGHT * (isMeleeHero(w) ? MELEE_CROWD_WEIGHT_MUL : 1) * count;
}

/** Enemies are assumed to chase the predicted position in a straight line. */
function enemyShotDanger(w: World, px: number, py: number, horizon: number): number {
  let score = 0;
  const reach = 260 + horizon * 150;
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
      ex += (dx / d) * speed * horizon;
      ey += (dy / d) * speed * horizon;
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
    const dx = px - (w.sx[i] + w.svx[i] * horizon);
    const dy = py - (w.sy[i] + w.svy[i] * horizon);
    score += (3 * w.sdmg[i]) / Math.max(dx * dx + dy * dy, 64);
  }
  return score;
}

/** Smoulder Crawler ground patches near a predicted position: 0.05 each. */
function enemyPatchDanger(w: World, px: number, py: number): number {
  let score = 0;
  for (let i = 0; i < MAX_ENEMY_PATCHES; i++) {
    if (!w.epatchAlive[i]) continue;
    const dx = px - w.epatchX[i];
    const dy = py - w.epatchY[i];
    if (dx * dx + dy * dy <= 30 * 30) score += 0.05;
  }
  return score;
}

/** Chargers in telegraph or dash: a 240-unit line, 26 units wide, is dangerous. */
function chargerLineDanger(w: World, px: number, py: number): number {
  let score = 0;
  for (let k = 0; k < w.aliveList.length; k++) {
    const i = w.aliveList[k];
    if (w.echarge[i] !== 1 && w.echarge[i] !== 2) continue;
    const dx = px - w.ex[i];
    const dy = py - w.ey[i];
    const ux = w.echargeDirX[i];
    const uy = w.echargeDirY[i];
    const along = dx * ux + dy * uy;
    if (along < 0 || along > 240) continue;
    const perp = Math.abs(dx * uy - dy * ux);
    if (perp <= 13) score += 0.2;
  }
  return score;
}

/** The point on a line hazard's centre segment nearest to (x, y). */
function lineClosest(h: { x: number; y: number; angle: number; length: number }, x: number, y: number): { x: number; y: number } {
  const cos = Math.cos(h.angle);
  const sin = Math.sin(h.angle);
  const along = Math.max(0, Math.min(h.length, (x - h.x) * cos + (y - h.y) * sin));
  return { x: h.x + cos * along, y: h.y + sin * along };
}

/** Is a point inside a hazard? Lines are rectangles; cones are checked by angle. */
function hazardContains(h: Hazard, x: number, y: number, pad = 0): boolean {
  if (h.kind === 'line') {
    const c = lineClosest(h, x, y);
    const dx = x - c.x;
    const dy = y - c.y;
    return dx * dx + dy * dy <= (h.width / 2 + pad) ** 2;
  }
  const dx = x - h.x;
  const dy = y - h.y;
  if (dx * dx + dy * dy >= (h.r + pad) ** 2) return false;
  if (h.kind === 'cone') {
    let da = Math.atan2(dy, dx) - h.angle;
    da = Math.atan2(Math.sin(da), Math.cos(da));
    return Math.abs(da) < h.arc / 2;
  }
  return true;
}

function hazardDanger(w: World, px: number, py: number): number {
  let score = 0;
  for (const h of w.hazards) {
    if (!h.alive || h.damage <= 0) continue;
    if (!hazardContains(h, px, py, 14)) continue;
    score += h.telegraph <= 0.9 ? 1000 : 200;
  }
  return score;
}

// ------------------------------------------------------------ build policies

export type PickId =
  | 'default'
  | 'focused'
  | 'orbit-chain'
  | 'nova-burn'
  | 'splinter-pyre'
  | 'stats'
  | 'lance-bell'
  | 'arc-nova'
  | 'arc-orbit'
  | 'arc-eclipse'
  | 'cleave-ward'
  | 'cleave-nova'
  | 'bolt-sunfall';

type PathId = Exclude<PickId, 'default' | 'focused'>;
type FocusedPath = Exclude<PathId, 'stats'>;

const PATH_PRIORITY: Record<PathId, string[]> = {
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
  'lance-bell': [
    'dawn-lance',
    'last-rite',
    'ember-lance',
    'brimstone-bell',
    'forked-flame',
    'pyre',
    'ember-bolt',
    'long-fuse',
    'kindling',
    'quickflame',
    'wide-ash',
    'ember-heart',
  ],
  'arc-nova': [
    'funeral-pyre',
    'shade-arc',
    'ash-nova',
    'kindled-wounds',
    'afterimage',
    'crescent',
    'cinderfall',
    'pyre',
    'kindling',
    'quickflame',
    'wide-ash',
    'ember-heart',
  ],
  'arc-orbit': [
    'wheel-of-cinders',
    'shade-arc',
    'cinder-orbit',
    'forked-flame',
    'afterimage',
    'crescent',
    'kindled-wounds',
    'kindling',
    'quickflame',
    'wide-ash',
    'ember-heart',
    'ashwalker',
  ],
  'arc-eclipse': [
    'eclipse',
    'shade-arc',
    'crescent',
    'afterimage',
    'cinder-orbit',
    'kindled-wounds',
    'kindling',
    'quickflame',
    'wide-ash',
    'ember-heart',
  ],
  'cleave-ward': [
    'sun-bastion',
    'sunsteel-cleave',
    'sun-ward',
    'thornguard',
    'iron-wrath',
    'ash-nova',
    'kindled-wounds',
    'cinderfall',
    'pyre',
    'kindling',
    'quickflame',
    'wide-ash',
    'ember-heart',
  ],
  'cleave-nova': [
    'funeral-pyre',
    'sunsteel-cleave',
    'ash-nova',
    'kindled-wounds',
    'thornguard',
    'iron-wrath',
    'sun-ward',
    'cinderfall',
    'pyre',
    'kindling',
    'quickflame',
    'wide-ash',
    'ember-heart',
  ],
  'bolt-sunfall': [
    'sunfall',
    'ember-bolt',
    'cinder-brand',
    'seeking-embers',
    'brimstone-bell',
    'forked-flame',
    'kindling',
    'quickflame',
    'searing',
    'ember-heart',
    'wide-ash',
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

/** The focused policy commits to one build path, the way a player drafts. */
const PYRO_FOCUSED_PATHS: FocusedPath[] = ['orbit-chain', 'nova-burn', 'splinter-pyre', 'lance-bell', 'bolt-sunfall'];
const SHADOWBLADE_FOCUSED_PATHS: FocusedPath[] = ['arc-nova', 'arc-orbit', 'arc-eclipse'];
const WARDEN_FOCUSED_PATHS: FocusedPath[] = ['cleave-ward', 'cleave-nova'];

/** The hero's start weapon decides the melee build paths (no hero-id checks). */
function isMeleeHero(w: World): boolean {
  return (w.hero.startRanks['shade-arc'] ?? 0) > 0 || (w.hero.startRanks['sunsteel-cleave'] ?? 0) > 0;
}

function focusedPaths(w: World): FocusedPath[] {
  if ((w.hero.startRanks['sunsteel-cleave'] ?? 0) > 0) return WARDEN_FOCUSED_PATHS;
  return isMeleeHero(w) ? SHADOWBLADE_FOCUSED_PATHS : PYRO_FOCUSED_PATHS;
}

const PATH_CORE: Record<FocusedPath, string[]> = {
  'orbit-chain': ['cinder-orbit', 'forked-flame', 'wheel-of-cinders'],
  'nova-burn': ['ash-nova', 'kindled-wounds', 'funeral-pyre'],
  'splinter-pyre': ['splinter', 'pyre', 'cascading-ruin'],
  'lance-bell': ['ember-lance', 'brimstone-bell', 'dawn-lance', 'last-rite'],
  'arc-nova': ['ash-nova', 'kindled-wounds', 'funeral-pyre'],
  'arc-orbit': ['cinder-orbit', 'forked-flame', 'wheel-of-cinders'],
  'arc-eclipse': ['afterimage', 'crescent', 'cinder-orbit', 'eclipse'],
  'cleave-ward': ['sun-ward', 'thornguard', 'iron-wrath', 'sun-bastion'],
  'cleave-nova': ['ash-nova', 'kindled-wounds', 'funeral-pyre'],
  // The starting Ember Bolt is left out of the core so the focused draft does not commit to this
  // path from level 1 just because the hero spawns with a rank in it.
  'bolt-sunfall': ['seeking-embers', 'cinder-brand', 'brimstone-bell', 'sunfall'],
};

const FOCUSED_FALLBACK: string[] = [
  'kindling',
  'quickflame',
  'ember-bolt',
  'wide-ash',
  'ember-heart',
  'searing',
  'long-fuse',
  'smoulder',
  'ashwalker',
  'soulpull',
];

/** Earliest index in `choices` whose id appears in `ids`, or Infinity. */
function earliestOffered(w: World, ids: string[]): number {
  for (let i = 0; i < w.choices.length; i++) {
    if (ids.includes(w.choices[i].id)) return i;
  }
  return Infinity;
}

/**
 * Commit to the build path with the most core ranks, break ties by an offered
 * core id (earliest choice wins), then fixed path order, and draft the earliest
 * offered id in that path's priority list. Resonances always come first.
 */
function focusedPick(w: World): number {
  for (let i = 0; i < w.choices.length; i++) {
    const u = w.choices[i];
    if (u.kind === 'resonance' && requirementsMet(w, u)) return i;
  }

  const paths = focusedPaths(w);
  let bestPath = paths[0];
  let bestScore = -1;
  let bestCoreOffer = Infinity;
  for (const path of paths) {
    let score = 0;
    for (const id of PATH_CORE[path]) score += w.ranks[id] ?? 0;
    const coreOffer = earliestOffered(w, PATH_CORE[path]);
    if (score > bestScore || (score === bestScore && coreOffer < bestCoreOffer)) {
      bestPath = path;
      bestScore = score;
      bestCoreOffer = coreOffer;
    }
  }

  let best = -1;
  let bestRank = Infinity;
  const preferred = PATH_PRIORITY[bestPath];
  for (let i = 0; i < w.choices.length; i++) {
    const rank = preferred.indexOf(w.choices[i].id);
    const r = rank < 0 ? Infinity : rank;
    if (r < bestRank) {
      bestRank = r;
      best = i;
    }
  }
  if (best >= 0) return best;

  best = -1;
  bestRank = Infinity;
  for (let i = 0; i < w.choices.length; i++) {
    const rank = FOCUSED_FALLBACK.indexOf(w.choices[i].id);
    const r = rank < 0 ? Infinity : rank;
    if (r < bestRank) {
      bestRank = r;
      best = i;
    }
  }
  if (best >= 0) return best;
  return botPick(w);
}

/** The build-path pick policy for the balance harness. */
export function pickBy(policy: PickId, w: World): number {
  if (policy === 'default') return botPick(w);
  if (policy === 'focused') return focusedPick(w);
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
      if (u.id === 'cinder-orbit' || u.id === 'ash-nova' || u.id === 'ember-lance' || u.id === 'brimstone-bell') continue;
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
