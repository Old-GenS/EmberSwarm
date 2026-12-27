// Map objects: deterministic placement, activation around the player, blocker formations and
// shrines. Placement never touches the sim Rng (it hashes seed + cell + salt), so bot runs stay
// byte-identical whether or not an object comes into view.
import {
  BLOCKER_STYLES,
  DISTRICT_SIGNATURE,
  DISTRICT_THEMES,
  type DistrictTheme,
  DISTRICT_SIZE,
  FORMATION_COUNTS,
  FORMATION_EXTENT,
  FORMATION_GAP,
  FORMATION_SHAPES,
  OBJECT_CELL,
  OBJECT_CHANCE,
  OBJECT_WEIGHTS,
  ICE,
  RING_GAP_SLOTS,
  SHRINE,
  THICKET,
  VENT,
  WALL_GAP,
  type ObjectWeights,
} from '../content/objects';
import { TUNING } from '../content/tuning';
import type { World } from './world';

export type ObjectKind = 'blocker' | 'shrine' | 'thicket' | 'ice' | 'vent';
export type ShrineKind = 'fury' | 'haste' | 'swift';
export type FormationShape = 'cluster' | 'line' | 'ring';

export interface FormationPiece {
  x: number;
  y: number;
  r: number;
  /** Index into BLOCKER_STYLES. */
  style: number;
}

export interface Formation {
  shape: FormationShape;
  anchorX: number;
  anchorY: number;
  pieces: FormationPiece[];
}

export interface Blocker {
  x: number;
  y: number;
  r: number;
  /** Index into BLOCKER_STYLES. */
  style: number;
  cellKey: string;
}

export interface Thicket {
  x: number;
  y: number;
  /** 0 or 1: which painted thicket is used. */
  variant: number;
  cellKey: string;
}

export interface IcePatch {
  x: number;
  y: number;
  cellKey: string;
}

export interface Vent {
  x: number;
  y: number;
  cellKey: string;
  /** Seconds until this vent's next eruption. */
  timer: number;
  /** True during the one-second telegraph before an eruption. */
  telegraphing: boolean;
  /** Seconds left of the post-eruption flash. */
  flash: number;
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

interface ActiveCell {
  cx: number;
  cy: number;
  key: string;
  kind: ObjectKind;
  blockers: Blocker[];
  shrine: ShrineObj | null;
  thicket: Thicket | null;
  ice: IcePatch | null;
  vent: Vent | null;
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
export function objectKindAt(seed: number, cx: number, cy: number, weights: ObjectWeights = OBJECT_WEIGHTS): ObjectKind | null {
  if (cx === 0 && cy === 0) return null;
  if (unit(seed, cx, cy, 1) >= OBJECT_CHANCE) return null;
  const roll = unit(seed, cx, cy, 2);
  let acc = 0;
  // Roll order is fixed so the Ashen Reach's weights keep their exact old result.
  acc += weights.blocker;
  if (roll < acc) return 'blocker';
  if (weights.vent) {
    acc += weights.vent;
    if (roll < acc) return 'vent';
  }
  if (weights.ice) {
    acc += weights.ice;
    if (roll < acc) return 'ice';
  }
  acc += weights.shrine;
  if (roll < acc) return 'shrine';
  if (weights.thicket) {
    acc += weights.thicket;
    if (roll < acc) return 'thicket';
  }
  return null;
}

/** Which painted thicket a cell uses. */
export function thicketVariantAt(seed: number, cx: number, cy: number): number {
  return hash(seed, cx, cy, 12) % THICKET.files.length;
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

export function districtStyleAt(seed: number, x: number, y: number, themes: readonly DistrictTheme[] = DISTRICT_THEMES): number {
  const { dx, dy } = districtOf(x, y);
  if (dx === 0 && dy === 0) return 0; // the origin district is always the cathedral (pillars)
  return hash(seed, dx, dy, 9) % themes.length;
}

/** The blocker art (index into BLOCKER_STYLES) at a position: its district theme's signature or a sibling. */
export function blockerPieceAt(seed: number, x: number, y: number, themes: readonly DistrictTheme[] = DISTRICT_THEMES): number {
  const pieces: readonly number[] = themes[districtStyleAt(seed, x, y, themes)].pieces;
  const u = unit(seed, Math.round(x), Math.round(y), 10);
  if (u < DISTRICT_SIGNATURE || pieces.length === 1) return pieces[0];
  const k = Math.min(pieces.length - 2, Math.floor(((u - DISTRICT_SIGNATURE) / (1 - DISTRICT_SIGNATURE)) * (pieces.length - 1)));
  return pieces[1 + k];
}

/** Piece count for a blocker cell, from the salt-6 distribution. */
export function formationCountAt(seed: number, cx: number, cy: number): number {
  let roll = unit(seed, cx, cy, 6);
  for (let n = 0; n < FORMATION_COUNTS.length; n++) {
    roll -= FORMATION_COUNTS[n];
    if (roll < 0) return n + 1;
  }
  return FORMATION_COUNTS.length;
}

/** Shape for a blocker cell; lines need ≥ 4 pieces and rings ≥ 6, otherwise a cluster. */
export function formationShapeAt(seed: number, cx: number, cy: number, count: number): FormationShape {
  const roll = unit(seed, cx, cy, 11);
  if (roll < FORMATION_SHAPES.line && count >= 4) return 'line';
  if (roll < FORMATION_SHAPES.line + FORMATION_SHAPES.ring && count >= 6) return 'ring';
  return 'cluster';
}

/** One piece, with the art and radius its position selects. */
function formationPiece(seed: number, x: number, y: number, themes: readonly DistrictTheme[]): FormationPiece {
  const style = blockerPieceAt(seed, x, y, themes);
  return { x, y, r: BLOCKER_STYLES[style].radius, style };
}

function withinExtent(piece: FormationPiece, ax: number, ay: number): boolean {
  return Math.hypot(piece.x - ax, piece.y - ay) <= FORMATION_EXTENT;
}

function clusterFormation(seed: number, cx: number, cy: number, count: number, ax: number, ay: number, themes: readonly DistrictTheme[]): FormationPiece[] {
  const pieces: FormationPiece[] = [formationPiece(seed, ax, ay, themes)];
  for (let n = 1; n < count; n++) {
    let placed: FormationPiece | null = null;
    for (let k = 0; k < 8 && !placed; k++) {
      const base = pieces[hash(seed, cx, cy, 19 + k) % pieces.length];
      const angle = unit(seed, cx, cy, 30 + k) * Math.PI * 2;
      const gap = FORMATION_GAP.min + unit(seed, cx, cy, 40 + k) * (FORMATION_GAP.max - FORMATION_GAP.min);
      // The candidate's radius depends on its art, which depends on its position; settle the
      // fixed point so the final edge-to-edge gap is exact.
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      let dist = base.r + gap + 30;
      let p = formationPiece(seed, base.x + cos * dist, base.y + sin * dist, themes);
      for (let it = 0; it < 8; it++) {
        const next = base.r + p.r + gap;
        const q = formationPiece(seed, base.x + cos * next, base.y + sin * next, themes);
        if (q.r === p.r) {
          p = q;
          break;
        }
        p = q;
        dist = next;
      }
      if (!withinExtent(p, ax, ay)) continue;
      let ok = true;
      for (const other of pieces) {
        if (Math.hypot(p.x - other.x, p.y - other.y) < p.r + other.r + FORMATION_GAP.min) {
          ok = false;
          break;
        }
      }
      if (ok) placed = p;
    }
    if (placed) pieces.push(placed);
  }
  return pieces;
}

function lineFormation(seed: number, cx: number, cy: number, count: number, ax: number, ay: number, themes: readonly DistrictTheme[]): FormationPiece[] {
  const angle = unit(seed, cx, cy, 20) * Math.PI * 2;
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  const junction = count >= 5 ? 1 + (hash(seed, cx, cy, 21) % (count - 2)) : -1;
  const pieces: FormationPiece[] = new Array(count);
  const odd = count % 2 === 1;
  const mid = odd ? (count - 1) / 2 : count / 2 - 1;

  /** Place the next piece outward from `prev`, settling art radius against position. */
  const place = (prev: FormationPiece, i: number, sign: 1 | -1): FormationPiece => {
    const extra = i === junction ? WALL_GAP : 0;
    let dist = prev.r + 40 + extra;
    let p = formationPiece(seed, prev.x + sign * dx * dist, prev.y + sign * dy * dist, themes);
    for (let it = 0; it < 24; it++) {
      const need = prev.r + p.r + 20 + extra;
      if (dist >= need - 1e-9) break;
      dist = need;
      p = formationPiece(seed, prev.x + sign * dx * dist, prev.y + sign * dy * dist, themes);
    }
    // A style boundary can cycle the radius; add the largest possible jump and settle once more.
    const need = prev.r + p.r + 20 + extra;
    if (dist < need - 1e-9) {
      dist = need + 24;
      p = formationPiece(seed, prev.x + sign * dx * dist, prev.y + sign * dy * dist, themes);
    }
    return p;
  };

  if (odd) {
    pieces[mid] = formationPiece(seed, ax, ay, themes);
    for (let i = mid + 1; i < count; i++) pieces[i] = place(pieces[i - 1], i, 1);
    for (let i = mid - 1; i >= 0; i--) pieces[i] = place(pieces[i + 1], i + 1, -1);
  } else {
    const rIndex = mid + 1;
    const extra = rIndex === junction ? WALL_GAP : 0;
    let span = 60;
    let left = formationPiece(seed, ax, ay, themes);
    let right = left;
    for (let it = 0; it < 24; it++) {
      left = formationPiece(seed, ax - dx * (span / 2), ay - dy * (span / 2), themes);
      right = formationPiece(seed, ax + dx * (span / 2), ay + dy * (span / 2), themes);
      const need = left.r + right.r + 20 + extra;
      if (span >= need - 1e-9) break;
      span = need;
    }
    if (span < left.r + right.r + 20 + extra - 1e-9) {
      span = left.r + right.r + 20 + extra + 24;
      left = formationPiece(seed, ax - dx * (span / 2), ay - dy * (span / 2), themes);
      right = formationPiece(seed, ax + dx * (span / 2), ay + dy * (span / 2), themes);
    }
    pieces[mid] = left;
    pieces[rIndex] = right;
    for (let i = rIndex + 1; i < count; i++) pieces[i] = place(pieces[i - 1], i, 1);
    for (let i = mid - 1; i >= 0; i--) pieces[i] = place(pieces[i + 1], i + 1, -1);
  }
  return pieces.filter((p) => withinExtent(p, ax, ay));
}

function ringFormation(seed: number, cx: number, cy: number, count: number, ax: number, ay: number, themes: readonly DistrictTheme[]): FormationPiece[] {
  const slots = count + RING_GAP_SLOTS;
  const radius = Math.min(240, Math.max(140, count * 30));
  const start = unit(seed, cx, cy, 22) * Math.PI * 2;
  const entrance = hash(seed, cx, cy, 23) % slots;
  const otherEntrance = (entrance + Math.floor(slots / 2)) % slots;
  const out: FormationPiece[] = [];
  for (let slot = 0; slot < slots; slot++) {
    if (slot === entrance || slot === otherEntrance) continue;
    const a = start + (slot / slots) * Math.PI * 2;
    const p = formationPiece(seed, ax + Math.cos(a) * radius, ay + Math.sin(a) * radius, themes);
    if (withinExtent(p, ax, ay)) out.push(p);
  }
  return out;
}

/** The blocker formation in an occupied cell: 1–10 pieces in a cluster, line-with-a-gap or ring. */
export function formationAt(seed: number, cx: number, cy: number, themes: readonly DistrictTheme[] = DISTRICT_THEMES): Formation {
  const count = formationCountAt(seed, cx, cy);
  const shape = formationShapeAt(seed, cx, cy, count);
  const cellCentre = { x: (cx + 0.5) * OBJECT_CELL, y: (cy + 0.5) * OBJECT_CELL };
  const anchor = count <= 4 ? objectPositionAt(seed, cx, cy) : cellCentre;
  let pieces: FormationPiece[];
  if (shape === 'line') pieces = lineFormation(seed, cx, cy, count, anchor.x, anchor.y, themes);
  else if (shape === 'ring') pieces = ringFormation(seed, cx, cy, count, anchor.x, anchor.y, themes);
  else pieces = clusterFormation(seed, cx, cy, count, anchor.x, anchor.y, themes);
  // The start stays clear: no piece may sit within 200 units of the world origin.
  pieces = pieces.filter((p) => Math.hypot(p.x, p.y) >= 200);
  return { shape, anchorX: anchor.x, anchorY: anchor.y, pieces };
}

export function shrineKindAt(seed: number, cx: number, cy: number): ShrineKind {
  const kinds: ShrineKind[] = ['fury', 'haste', 'swift'];
  return kinds[hash(seed, cx, cy, 6) % kinds.length];
}

/** Lookup-grid bucket size (world units). */
const NEAR_CELL = 128;
/** Push reach beyond a blocker's radius: the largest body (30) plus room for a push chain (80). */
const PUSH_REACH = 110;
/** Steer reach beyond a blocker's radius: body 30 + margin 30 + 200 look-ahead. */
const STEER_REACH = 260;
const NO_BLOCKERS: readonly Blocker[] = [];

function nearKey(x: number, y: number): number {
  return (Math.floor(x / NEAR_CELL) + 32768) * 65536 + (Math.floor(y / NEAR_CELL) + 32768);
}

function addToBuckets(map: Map<number, Blocker[]>, b: Blocker, reach: number): void {
  const x0 = Math.floor((b.x - reach) / NEAR_CELL);
  const x1 = Math.floor((b.x + reach) / NEAR_CELL);
  const y0 = Math.floor((b.y - reach) / NEAR_CELL);
  const y1 = Math.floor((b.y + reach) / NEAR_CELL);
  for (let gx = x0; gx <= x1; gx++) {
    for (let gy = y0; gy <= y1; gy++) {
      const key = (gx + 32768) * 65536 + (gy + 32768);
      const list = map.get(key);
      if (list) list.push(b);
      else map.set(key, [b]);
    }
  }
}

export class ObjectLayer {
  readonly seed: number;
  readonly themes: readonly DistrictTheme[];
  readonly blockers: Blocker[] = [];
  readonly shrines: ShrineObj[] = [];
  readonly thickets: Thicket[] = [];
  readonly ices: IcePatch[] = [];
  readonly vents: Vent[] = [];
  readonly weights: ObjectWeights;
  private active = new Map<string, ActiveCell>();
  private spent = new Set<string>();
  private activationTimer = 0;

  constructor(seed: number, themes: readonly DistrictTheme[] = DISTRICT_THEMES, weights: ObjectWeights = OBJECT_WEIGHTS) {
    this.seed = seed >>> 0;
    this.themes = themes;
    this.weights = weights;
  }

  /** Every fixed step: buff lifetime, then (every 0.25 s) activation, then shrine charging. */
  // Blocker lookup grid: each blocker is listed in every NEAR_CELL bucket its reach overlaps, so a
  // body only tests the few blockers near it. Rebuilt lazily after (de)activation. List order follows
  // `blockers`, so results match a scan of every blocker.
  private nearDirty = true;
  private nearPush = new Map<number, Blocker[]>();
  private nearSteer = new Map<number, Blocker[]>();

  private rebuildNear(): void {
    this.nearDirty = false;
    this.nearPush.clear();
    this.nearSteer.clear();
    for (const b of this.blockers) {
      addToBuckets(this.nearPush, b, b.r + PUSH_REACH);
      addToBuckets(this.nearSteer, b, b.r + STEER_REACH);
    }
  }

  /** Blockers that can overlap a body (radius ≤ 30) at (x, y), including after a push. */
  pushCandidates(x: number, y: number): readonly Blocker[] {
    if (this.nearDirty) this.rebuildNear();
    return this.nearPush.get(nearKey(x, y)) ?? NO_BLOCKERS;
  }

  /** Blockers a body at (x, y) may steer around (up to 200 ahead). */
  steerCandidates(x: number, y: number): readonly Blocker[] {
    if (this.nearDirty) this.rebuildNear();
    return this.nearSteer.get(nearKey(x, y)) ?? NO_BLOCKERS;
  }

  update(w: World, dt: number): void {
    this.updateBuff(w, dt);
    this.activationTimer -= dt;
    if (this.activationTimer <= 0) {
      this.activationTimer += 0.25;
      this.activateAround(w);
    }
    this.chargeShrines(w, dt);
    this.updateVents(w, dt);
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
        const kind = objectKindAt(this.seed, cx, cy, this.weights);
        if (!kind) continue;
        this.activate(w, cx, cy, key, kind);
      }
    }
  }

  private activate(w: World, cx: number, cy: number, key: string, kind: ObjectKind): void {
    const cell: ActiveCell = { cx, cy, key, kind, blockers: [], shrine: null, thicket: null, ice: null, vent: null };
    if (kind === 'blocker') {
      for (const p of formationAt(this.seed, cx, cy, this.themes).pieces) {
        const blocker: Blocker = { x: p.x, y: p.y, r: p.r, style: p.style, cellKey: key };
        this.blockers.push(blocker);
        cell.blockers.push(blocker);
      }
      this.nearDirty = true;
    } else if (kind === 'shrine') {
      const p = objectPositionAt(this.seed, cx, cy);
      const shrine: ShrineObj = { x: p.x, y: p.y, cx, cy, cellKey: key, charge: 0, used: false, kind: null };
      this.shrines.push(shrine);
      cell.shrine = shrine;
    } else if (kind === 'thicket') {
      const p = objectPositionAt(this.seed, cx, cy);
      const thicket: Thicket = { x: p.x, y: p.y, variant: thicketVariantAt(this.seed, cx, cy), cellKey: key };
      this.thickets.push(thicket);
      cell.thicket = thicket;
    } else if (kind === 'vent') {
      const p = objectPositionAt(this.seed, cx, cy);
      // The hash only sets the phase; no sim rng draw.
      const phase = unit(this.seed, cx, cy, 13);
      const vent: Vent = {
        x: p.x,
        y: p.y,
        cellKey: key,
        timer: VENT.telegraph + phase * (VENT.period - VENT.telegraph),
        telegraphing: false,
        flash: 0,
      };
      this.vents.push(vent);
      cell.vent = vent;
    } else {
      const p = objectPositionAt(this.seed, cx, cy);
      const ice: IcePatch = { x: p.x, y: p.y, cellKey: key };
      this.ices.push(ice);
      cell.ice = ice;
    }
    this.active.set(key, cell);
  }

  private deactivate(w: World, key: string, cell: ActiveCell): void {
    for (const blocker of cell.blockers) {
      const at = this.blockers.indexOf(blocker);
      if (at >= 0) this.blockers.splice(at, 1);
    }
    if (cell.blockers.length > 0) this.nearDirty = true;
    cell.blockers.length = 0;
    if (cell.shrine) {
      const at = this.shrines.indexOf(cell.shrine);
      if (at >= 0) this.shrines.splice(at, 1);
      cell.shrine = null;
    }
    if (cell.thicket) {
      const at = this.thickets.indexOf(cell.thicket);
      if (at >= 0) this.thickets.splice(at, 1);
      cell.thicket = null;
    }
    if (cell.ice) {
      const at = this.ices.indexOf(cell.ice);
      if (at >= 0) this.ices.splice(at, 1);
      cell.ice = null;
    }
    if (cell.vent) {
      const at = this.vents.indexOf(cell.vent);
      if (at >= 0) this.vents.splice(at, 1);
      cell.vent = null;
    }
    this.active.delete(key);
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

  /** Run each active vent's deterministic cycle: telegraph, then a hazard that also burns enemies. */
  private updateVents(w: World, dt: number): void {
    for (const vent of this.vents) {
      if (vent.flash > 0) vent.flash = Math.max(0, vent.flash - dt);
      if (vent.telegraphing) {
        vent.timer -= dt;
        if (vent.timer <= 0) {
          vent.timer += VENT.period;
          vent.telegraphing = false;
          vent.flash = 0.35;
        }
        continue;
      }
      vent.timer -= dt;
      if (vent.timer > VENT.telegraph) continue;
      vent.telegraphing = true;
      const h = w.addHazard('circle', vent.x, vent.y, VENT.radius, 0, 0, VENT.telegraph, TUNING.vent.playerDamage);
      if (h >= 0) w.hazards[h].vent = w.hazards[h].quiet = true;
    }
  }

  private startBuff(w: World, kind: ShrineKind): void {
    w.shrineBuff = kind;
    w.shrineTimer = SHRINE.buffTime;
    const forTime = `for ${SHRINE.buffTime} s`;
    if (kind === 'fury') {
      w.stats.damageMul *= SHRINE.buffs.fury;
      w.events.banners.push(`Shrine of Fury — +${Math.round((SHRINE.buffs.fury - 1) * 100)}% damage ${forTime}`);
    } else if (kind === 'haste') {
      w.stats.cooldownMul *= SHRINE.buffs.haste;
      w.events.banners.push(`Shrine of Haste — +${Math.round((1 / SHRINE.buffs.haste - 1) * 100)}% attack speed ${forTime}`);
    } else {
      w.stats.speedMul *= SHRINE.buffs.swift;
      w.events.banners.push(`Shrine of Swiftness — +${Math.round((SHRINE.buffs.swift - 1) * 100)}% speed ${forTime}`);
    }
  }
}

/** True when a point is inside any active thicket. Does not block movement. */
export function inThicket(w: World, x: number, y: number): boolean {
  const r2 = THICKET.radius * THICKET.radius;
  for (const thicket of w.objects.thickets) {
    const dx = x - thicket.x;
    const dy = y - thicket.y;
    if (dx * dx + dy * dy <= r2) return true;
  }
  return false;
}

/** True when a point is on a black-ice patch. Never blocks movement. */
export function onIce(w: World, x: number, y: number): boolean {
  if (w.objects.ices.length === 0) return false;
  const r2 = ICE.radius * ICE.radius;
  for (const ice of w.objects.ices) {
    const dx = x - ice.x;
    const dy = y - ice.y;
    if (dx * dx + dy * dy <= r2) return true;
  }
  return false;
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
  for (const b of w.objects.steerCandidates(x, y)) {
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
  const near = w.objects.pushCandidates(w.ex[i], w.ey[i]);
  if (near.length === 0) return false;
  for (let pass = 0; pass < 2; pass++) {
    for (const b of near) {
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
  for (const b of w.objects.pushCandidates(x, y)) {
    const dx = x - b.x;
    const dy = y - b.y;
    if (dx * dx + dy * dy < b.r * b.r) return b;
  }
  return null;
}

/** Spawn position for an ember: inside a blocker it is moved out to the edge + 6. */
export function gemSpawnPosition(w: World, x: number, y: number): { x: number; y: number } {
  for (const b of w.objects.pushCandidates(x, y)) {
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
