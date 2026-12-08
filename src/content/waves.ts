// The 10-minute wave director's data: phases, spawn rates and scheduled events.
// Pure data and pure lookups. The sim reads it from src/sim/director.ts.

import { TUNING } from './tuning';

export interface Phase {
  from: number;
  to: number;
  /** enemies per second at the start and end of the phase */
  rate: [number, number];
  /** enemy hp multiplier at the start and end of the phase */
  hpMul: [number, number];
  /** spawn weights, one per column in the realm's `enemies` list */
  mix: number[];
}

/** Base phase table; a realm stores this and the sim applies the tuning multipliers once. */
export const BASE_PHASES: Phase[] = [
  { from: 0, to: 60, rate: [0.8, 2.0], hpMul: [1.0, 1.0], mix: [100, 0, 0, 0, 0, 0, 0, 0] },
  { from: 60, to: 180, rate: [2.0, 4.0], hpMul: [1.0, 1.3], mix: [65, 25, 0, 10, 0, 0, 0, 0] },
  { from: 180, to: 300, rate: [4.0, 7.0], hpMul: [1.3, 1.8], mix: [45, 25, 8, 10, 7, 5, 0, 0] },
  { from: 300, to: 420, rate: [7.0, 10.0], hpMul: [1.8, 2.6], mix: [33, 22, 14, 10, 8, 7, 6, 0] },
  { from: 420, to: 570, rate: [10.0, 14.0], hpMul: [2.6, 3.6], mix: [25, 20, 17, 10, 8, 8, 6, 6] },
  { from: 570, to: 600, rate: [0, 0], hpMul: [3.6, 3.6], mix: [0, 0, 0, 0, 0, 0, 0, 0] },
  { from: 600, to: Infinity, rate: [1.5, 1.5], hpMul: [3.6, 3.6], mix: [50, 30, 0, 10, 0, 10, 0, 0] },
];


/** The Whisperwood's base phase table; columns are mote / wolf / spitter / treant / bloater. */
// Mirrors the Ashen Reach's danger shares column by column (brute->treant, caster->spitter,
// bomber->bloater, charger->wolf, crawler/clot->mote), so XP per kill matches too.
export const WHISPER_PHASES: Phase[] = [
  { from: 0, to: 60, rate: [0.8, 2.0], hpMul: [1.0, 1.0], mix: [100, 0, 0, 0, 0] },
  { from: 60, to: 180, rate: [2.0, 4.0], hpMul: [1.0, 1.3], mix: [65, 35, 0, 0, 0] },
  { from: 180, to: 300, rate: [4.0, 7.0], hpMul: [1.3, 1.8], mix: [45, 35, 7, 8, 5] },
  { from: 300, to: 420, rate: [7.0, 10.0], hpMul: [1.8, 2.6], mix: [39, 32, 8, 14, 7] },
  { from: 420, to: 570, rate: [10.0, 14.0], hpMul: [2.6, 3.6], mix: [37, 30, 8, 17, 8] },
  { from: 570, to: 600, rate: [0, 0], hpMul: [3.6, 3.6], mix: [0, 0, 0, 0, 0] },
  { from: 600, to: Infinity, rate: [1.5, 1.5], hpMul: [3.6, 3.6], mix: [50, 40, 0, 0, 10] },
];

/** The Frostveil's base phase table; the Whisperwood's columns with 3:00-on rates ×1.1 and hp ×1.15. */
export const FROST_PHASES: Phase[] = [
  { from: 0, to: 60, rate: [0.8, 2.0], hpMul: [1.0, 1.0], mix: [100, 0, 0, 0, 0] },
  { from: 60, to: 180, rate: [2.0, 4.0], hpMul: [1.0, 1.3], mix: [65, 35, 0, 0, 0] },
  { from: 180, to: 300, rate: [4.4, 7.7], hpMul: [1.495, 2.07], mix: [45, 35, 7, 8, 5] },
  { from: 300, to: 420, rate: [7.7, 11.0], hpMul: [2.07, 2.99], mix: [39, 32, 8, 14, 7] },
  { from: 420, to: 570, rate: [11.0, 15.4], hpMul: [2.99, 4.14], mix: [37, 30, 8, 17, 8] },
  { from: 570, to: 600, rate: [0, 0], hpMul: [4.14, 4.14], mix: [0, 0, 0, 0, 0] },
  { from: 600, to: Infinity, rate: [1.65, 1.65], hpMul: [4.14, 4.14], mix: [50, 40, 0, 0, 10] },
];

/** Apply the tuning multipliers to a realm's base phase table. */
export function tunePhases(base: Phase[]): Phase[] {
  return base.map((p) => {
    const rateScale = p.from >= 180 && p.to <= 570 ? TUNING.rateMul : 1;
    const hpScale = p.from >= 180 ? TUNING.hpMulScale : 1;
    return {
      ...p,
      rate: [p.rate[0] * rateScale, p.rate[1] * rateScale] as [number, number],
      hpMul: [p.hpMul[0] * hpScale, p.hpMul[1] * hpScale] as [number, number],
    };
  });
}

/** Tuned phase table for the default (Ashen Reach) realm; kept as a compatibility alias. */
export const PHASES: Phase[] = tunePhases(BASE_PHASES);

export type WaveEvent =
  | { at: number; kind: 'ring'; count: number; alternating: boolean }
  | { at: number; kind: 'elite'; enemy: number }
  | { at: number; kind: 'lull' }
  | { at: number; kind: 'boss' };

export const EVENTS: WaveEvent[] = [
  { at: 90, kind: 'ring', count: 30, alternating: false },
  { at: 120, kind: 'elite', enemy: 2 }, // brute
  { at: 210, kind: 'ring', count: 40, alternating: false },
  { at: 240, kind: 'elite', enemy: 1 }, // hound
  { at: 330, kind: 'ring', count: 50, alternating: false },
  { at: 360, kind: 'elite', enemy: 2 }, // brute
  { at: 450, kind: 'ring', count: 60, alternating: true },
  { at: 480, kind: 'elite', enemy: 2 }, // brute
  { at: 570, kind: 'lull' },
  { at: 600, kind: 'boss' },
];

/** The phase active at time t (the last phase whose from <= t). */
export function phaseAt(t: number, phases: Phase[] = PHASES): Phase {
  let p = phases[0];
  for (let i = 0; i < phases.length; i++) {
    if (t >= phases[i].from) p = phases[i];
    else break;
  }
  return p;
}

function lerp(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

/** Interpolated hp multiplier for a phase at time t. */
export function phaseHpMul(p: Phase, t: number): number {
  if (!Number.isFinite(p.to)) return p.hpMul[0];
  const u = Math.min(1, Math.max(0, (t - p.from) / (p.to - p.from)));
  return lerp(p.hpMul[0], p.hpMul[1], u);
}

export function hpMulAt(t: number, phases: Phase[] = PHASES): number {
  return phaseHpMul(phaseAt(t, phases), t);
}
