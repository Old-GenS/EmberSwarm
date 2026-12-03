// Map objects: deterministic placement, activation around the player, blockers, reliquaries and
// shrines. Placement never touches the sim Rng (it hashes seed + cell + salt), so bot runs stay
// byte-identical whether or not an object comes into view.
import {
  BLOCKER_GROUP,
  BLOCKER_STYLES,
  DISTRICT_SIGNATURE,
  DISTRICT_THEMES,
  DISTRICT_SIZE,
  OBJECT_CELL,
  OBJECT_CHANCE,
  OBJECT_WEIGHTS,
  RELIQUARY,
  SHRINE,
} from '../content/objects';
import { ENEMIES } from '../content/defs';
import { hpMulAt } from '../content/waves';
import type { World } from './world';

export const RELIQUARY_TYPE = 9;

export type ObjectKind = 'blocker' | 'reliquary' | 'shrine';
export type ShrineKind = 'fury' | 'haste' | 'swift';

export interface Blocker {
  x: number;
  y: number;
  r: number;
  /** Index into BLOCKER_STYLES. */
  style: number;
  cellKey: string;
}

export interface ShrineObj {
  x: number;
  y: number;
  cx: number;
  cy: number;
  cellKey: string;
  charge: number;
  used: boolean;
  kind: ShrineKind | null;
}

export interface ReliquaryObj {
  x: number;
  y: number;
  cellKey: string;
  /** Enemy-pool slot of the object enemy, or -1 while it could not be spawned. */
  slot: number;
}

interface ActiveCell {
  cx: number;
  cy: number;
  key: string;
  kind: ObjectKind;
  blockers: Blocker[];
  shrine: ShrineObj | null;
  reliquary: ReliquaryObj | null;
}

/** Integer hash: Math.imul mixing of seed, two cell/district coordinates and a salt. */
function hash(seed: number, a: number, b: number, salt: number): number {
  let h = (seed ^ Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(salt | 0, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

function unit(seed: number, a: number, b: number, salt: number): number {
  return hash(seed, a, b, salt) / 4294967296;
}

export function objectCellKey(cx: number, cy: number): string {
  return `${cx},${cy}`;
}

/** The object kind in a placement cell, or null when the cell is empty. */
export function objectKindAt(seed: number, cx: number, cy: number): ObjectKind | null {
  if (cx === 0 && cy === 0) return null;
  if (unit(seed, cx, cy, 1) >= OBJECT_CHANCE) return null;
  const roll = unit(seed, cx, cy, 2);
  if (roll < OBJECT_WEIGHTS.blocker) return 'blocker';
  if (roll < OBJECT_WEIGHTS.blocker + OBJECT_WEIGHTS.reliquary) return 'reliquary';
  return 'shrine';
}

/** Centre-ish position of the one object in a cell (20%–80% across it on each axis). */
export function objectPositionAt(seed: number, cx: number, cy: number): { x: number; y: number } {
  return {
    x: cx * OBJECT_CELL + (0.2 + 0.6 * unit(seed, cx, cy, 3)) * OBJECT_CELL,
    y: cy * OBJECT_CELL + (0.2 + 0.6 * unit(seed, cx, cy, 4)) * OBJECT_CELL,
  };
}

/** The district a world position belongs to. */
export function districtOf(x: number, y: number): { dx: number; dy: number } {
  // Centred on the start: district (0, 0) spans -DISTRICT_SIZE/2 .. +DISTRICT_SIZE/2.
  const h = DISTRICT_SIZE / 2;
  return { dx: Math.floor((x + h) / DISTRICT_SIZE), dy: Math.floor((y + h) / DISTRICT_SIZE) };
}

export function districtStyleAt(seed: number, x: number, y: number): number {
  const { dx, dy } = districtOf(x, y);
  if (dx === 0 && dy === 0) return 0; // the origin district is always the cathedral (pillars)
  return hash(seed, dx, dy, 9) % DISTRICT_THEMES.length;
}

/** The blocker art (index into BLOCKER_STYLES) at a position: its district theme's signature or a sibling. */
export function blockerPieceAt(seed: number, x: number, y: number): number {
  const pieces: readonly number[] = DISTRICT_THEMES[districtStyleAt(seed, x, y)].pieces;
  const u = unit(seed, Math.round(x), Math.round(y), 10);
  if (u < DISTRICT_SIGNATURE || pieces.length === 1) return pieces[0];
  const k = Math.min(pieces.length - 2, Math.floor(((u - DISTRICT_SIGNATURE) / (1 - DISTRICT_SIGNATURE)) * (pieces.length - 1)));
  return pieces[1 + k];
}

/** One or two blockers for an occupied blocker cell. */
export function blockersAt(seed: number, cx: number, cy: number): { x: number; y: number }[] {
  const at = objectPositionAt(seed, cx, cy);
  const out = [{ x: at.x, y: at.y }];
  if (unit(seed, cx, cy, 6) < BLOCKER_GROUP.twoChance) {
    const angle = unit(seed, cx, cy, 7) * Math.PI * 2;
    const distance = BLOCKER_GROUP.spacingMin + unit(seed, cx, cy, 8) * (BLOCKER_GROUP.spacingMax - BLOCKER_GROUP.spacingMin);
    out.push({ x: at.x + Math.cos(angle) * distance, y: at.y + Math.sin(angle) * distance });
  }
  return out;
}

export function shrineKindAt(seed: number, cx: number, cy: number): ShrineKind {
  const kinds: ShrineKind[] = ['fury', 'haste', 'swift'];
  return kinds[hash(seed, cx, cy, 6) % kinds.length];
}

export class ObjectLayer {
  readonly seed: number;
  readonly blockers: Blocker[] = [];
  readonly shrines: ShrineObj[] = [];
  readonly reliquaries: ReliquaryObj[] = [];
  private active = new Map<string, ActiveCell>();
  private spent = new Set<string>();
  private activationTimer = 0;

  constructor(seed: number) {
    this.seed = seed >>> 0;
  }

  /** Every fixed step: buff lifetime, then (every 0.25 s) activation, then shrine charging. */
  update(w: World, dt: number): void {
    this.updateBuff(w, dt);
    this.activationTimer -= dt;
    if (this.activationTimer <= 0) {
      this.activationTimer += 0.25;
      this.activateAround(w);
    }
    this.chargeShrines(w, dt);
  }

  private activateAround(w: World): void {
    const pcx = Math.floor(w.px / OBJECT_CELL);
    const pcy = Math.floor(w.py / OBJECT_CELL);
    for (const [key, cell] of this.active) {
      if (Math.abs(cell.cx - pcx) > 2 || Math.abs(cell.cy - pcy) > 2) {
        this.deactivate(w, key, cell);
      }
    }
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = pcx + dx;
        const cy = pcy + dy;
        const key = objectCellKey(cx, cy);
        if (this.active.has(key) || this.spent.has(key)) continue;
        const kind = objectKindAt(this.seed, cx, cy);
        if (!kind) continue;
        this.activate(w, cx, cy, key, kind);
      }
    }
  }

  private activate(w: World, cx: number, cy: number, key: string, kind: ObjectKind): void {
    const cell: ActiveCell = { cx, cy, key, kind, blockers: [], shrine: null, reliquary: null };
    if (kind === 'blocker') {
      for (const p of blockersAt(this.seed, cx, cy)) {
        const style = blockerPieceAt(this.seed, p.x, p.y);
        const blocker: Blocker = { x: p.x, y: p.y, r: BLOCKER_STYLES[style].radius, style, cellKey: key };
        this.blockers.push(blocker);
        cell.blockers.push(blocker);
      }
    } else if (kind === 'reliquary') {
      const p = objectPositionAt(this.seed, cx, cy);
      const slot = w.spawnEnemy(RELIQUARY_TYPE, hpMulAt(w.time), p.x, p.y);
      if (slot >= 0) {
        const reliquary: ReliquaryObj = { x: p.x, y: p.y, cellKey: key, slot };
        this.reliquaries.push(reliquary);
        cell.reliquary = reliquary;
      }
    } else {
      const p = objectPositionAt(this.seed, cx, cy);
      const shrine: ShrineObj = { x: p.x, y: p.y, cx, cy, cellKey: key, charge: 0, used: false, kind: null };
      this.shrines.push(shrine);
      cell.shrine = shrine;
    }
    this.active.set(key, cell);
  }

  private deactivate(w: World, key: string, cell: ActiveCell): void {
    for (const blocker of cell.blockers) {
      const at = this.blockers.indexOf(blocker);
      if (at >= 0) this.blockers.splice(at, 1);
    }
    cell.blockers.length = 0;
    if (cell.shrine) {
      const at = this.shrines.indexOf(cell.shrine);
      if (at >= 0) this.shrines.splice(at, 1);
      cell.shrine = null;
    }
    if (cell.reliquary) {
      if (cell.reliquary.slot >= 0 && w.ealive[cell.reliquary.slot]) w.removeEnemySlot(cell.reliquary.slot);
      const at = this.reliquaries.indexOf(cell.reliquary);
      if (at >= 0) this.reliquaries.splice(at, 1);
      cell.reliquary = null;
    }
    this.active.delete(key);
  }

  /** Record a broken reliquary and return its cell, so the world can pay the reward. */
  breakReliquary(slot: number): { cx: number; cy: number } | null {
    for (const cell of this.active.values()) {
      if (!cell.reliquary || cell.reliquary.slot !== slot) continue;
      const at = this.reliquaries.indexOf(cell.reliquary);
      if (at >= 0) this.reliquaries.splice(at, 1);
      const out = { cx: cell.cx, cy: cell.cy };
      cell.reliquary = null;
      this.spent.add(cell.key);
      return out;
    }
    return null;
  }

  private updateBuff(w: World, dt: number): void {
    const kind = w.shrineBuff;
    if (!kind) return;
    w.shrineTimer -= dt;
    if (w.shrineTimer > 0) return;
    w.shrineTimer = 0;
    const factor = SHRINE.buffs[kind];
    if (kind === 'fury') w.stats.damageMul /= factor;
    else if (kind === 'haste') w.stats.cooldownMul /= factor;
    else w.stats.speedMul /= factor;
    w.shrineBuff = null;
  }

  private chargeShrines(w: World, dt: number): void {
    if (w.shrineBuff) return; // an active buff blocks all shrine charging
    const r2 = SHRINE.radius * SHRINE.radius;
    for (const shrine of this.shrines) {
      if (shrine.used) continue;
      const dx = w.px - shrine.x;
      const dy = w.py - shrine.y;
      if (dx * dx + dy * dy <= r2) shrine.charge = Math.min(SHRINE.charge, shrine.charge + dt);
      else shrine.charge = Math.max(0, shrine.charge - SHRINE.drain * dt);
      if (shrine.charge < SHRINE.charge) continue;
      shrine.used = true;
      shrine.kind = shrineKindAt(this.seed, shrine.cx, shrine.cy);
      this.spent.add(shrine.cellKey);
      this.startBuff(w, shrine.kind);
      w.events.shrinesCharged++;
    }
  }

  private startBuff(w: World, kind: ShrineKind): void {
    w.shrineBuff = kind;
    w.shrineTimer = SHRINE.buffTime;
    if (kind === 'fury') {
      w.stats.damageMul *= SHRINE.buffs.fury;
      w.events.banners.push('Shrine of Fury — +30% damage for 30 s');
    } else if (kind === 'haste') {
      w.stats.cooldownMul *= SHRINE.buffs.haste;
      w.events.banners.push('Shrine of Haste — +33% attack speed for 30 s');
    } else {
      w.stats.speedMul *= SHRINE.buffs.swift;
      w.events.banners.push('Shrine of Swiftness — +25% speed for 30 s');
    }
  }
}

/** Push the player out of every blocker (dash included). */
export function resolvePlayerBlockers(w: World): void {
  for (let pass = 0; pass < 2; pass++) {
    for (const b of w.objects.blockers) {
      const dx = w.px - b.x;
      const dy = w.py - b.y;
      const min = b.r + w.hero.radius;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2);
      if (d < 1e-6) {
        w.px = b.x + min;
        w.py = b.y;
      } else {
        w.px = b.x + (dx / d) * min;
        w.py = b.y + (dy / d) * min;
      }
    }
  }
}

/**
 * Blend a unit move direction 70% toward the blocker's tangent when a blocker sits in the way.
 * `out` is reused by the world to avoid one allocation per enemy per step.
 */
export function steerEnemyAroundBlockers(
  w: World,
  x: number,
  y: number,
  dx: number,
  dy: number,
  radius: number,
  out: { x: number; y: number },
): void {
  out.x = dx;
  out.y = dy;
  let bestAlong = Infinity;
  let bestCross = 0;
  for (const b of w.objects.blockers) {
    const bx = b.x - x;
    const by = b.y - y;
    const along = bx * dx + by * dy;
    if (along <= 0 || along > 200) continue;
    const perp = Math.abs(bx * dy - by * dx);
    if (perp >= b.r + radius + 30) continue;
    if (along >= bestAlong) continue;
    bestAlong = along;
    bestCross = dx * by - dy * bx;
  }
  if (bestAlong === Infinity) return;
  // Blocker on the left (cross > 0) -> tangent to the right, and vice versa.
  const tx = bestCross >= 0 ? dy : -dy;
  const ty = bestCross >= 0 ? -dx : dx;
  const mx = dx * 0.3 + tx * 0.7;
  const my = dy * 0.3 + ty * 0.7;
  const len = Math.sqrt(mx * mx + my * my) || 1;
  out.x = mx / len;
  out.y = my / len;
}

/** Push an enemy out of every blocker. Returns true when it was inside one. */
export function pushEnemyOutOfBlockers(w: World, i: number): boolean {
  let pushed = false;
  for (let pass = 0; pass < 2; pass++) {
    for (const b of w.objects.blockers) {
      const dx = w.ex[i] - b.x;
      const dy = w.ey[i] - b.y;
      const min = b.r + w.erad[i];
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) continue;
      const d = Math.sqrt(d2);
      pushed = true;
      if (d < 1e-6) {
        w.ex[i] = b.x + min;
        w.ey[i] = b.y;
      } else {
        w.ex[i] = b.x + (dx / d) * min;
        w.ey[i] = b.y + (dy / d) * min;
      }
    }
  }
  return pushed;
}

/** The blocker whose circle contains a point, or null. Used for shot cover. */
export function blockerAt(w: World, x: number, y: number): Blocker | null {
  for (const b of w.objects.blockers) {
    const dx = x - b.x;
    const dy = y - b.y;
    if (dx * dx + dy * dy < b.r * b.r) return b;
  }
  return null;
}

/** Spawn position for an ember: inside a blocker it is moved out to the edge + 6. */
export function gemSpawnPosition(w: World, x: number, y: number): { x: number; y: number } {
  for (const b of w.objects.blockers) {
    const dx = x - b.x;
    const dy = y - b.y;
    const d2 = dx * dx + dy * dy;
    if (d2 >= b.r * b.r) continue;
    const d = Math.sqrt(d2);
    if (d < 1e-6) return { x: b.x + b.r + 6, y: b.y };
    return { x: b.x + (dx / d) * (b.r + 6), y: b.y + (dy / d) * (b.r + 6) };
  }
  return { x, y };
}

/** Pay one reliquary reward, rolled from the cell (salt 5). */
export function rewardReliquary(w: World, cx: number, cy: number, x: number, y: number): void {
  const roll = unit(w.objects.seed, cx, cy, 5);
  if (roll < RELIQUARY.rewards.cache) {
    // cachePerLevel × level total across cacheGems embers, never below 1 each.
    const n = RELIQUARY.cacheGems;
    const total = Math.max(n, RELIQUARY.cachePerLevel * w.level);
    const base = Math.floor(total / n);
    const remainder = total - base * n;
    for (let k = 0; k < n; k++) {
      const angle = unit(w.objects.seed, cx, cy, 10 + k * 2) * Math.PI * 2;
      const distance = unit(w.objects.seed, cx, cy, 11 + k * 2) * 40;
      w.spawnGem(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance, base + (k < remainder ? 1 : 0));
    }
    w.events.banners.push('Reliquary — embers spill out');
  } else if (roll < RELIQUARY.rewards.cache + RELIQUARY.rewards.heal) {
    w.heal(RELIQUARY.healFrac * w.stats.maxHp);
    w.events.banners.push('Reliquary — warmth returns');
  } else {
    for (let g = 0; g < w.galive.length; g++) if (w.galive[g]) w.gpulled[g] = 1;
    w.events.banners.push('Reliquary — the embers come to you');
  }
  w.events.objectsBroken++;
}

/** A reliquary is not an aim target: weapons skip it, players break it on purpose. */
export function isObjectEnemy(type: number): boolean {
  return ENEMIES[type].object === true;
}
