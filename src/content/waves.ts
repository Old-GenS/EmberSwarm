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
  /** spawn weights for cinder imp / ash hound / magma brute */
  mix: [number, number, number];
}

/** Base phase table; the exported PHASES applies the tuning multipliers once. */
const BASE_PHASES: Phase[] = [
  { from: 0, to: 60, rate: [0.8, 2.0], hpMul: [1.0, 1.0], mix: [100, 0, 0] },
  { from: 60, to: 180, rate: [2.0, 4.0], hpMul: [1.0, 1.3], mix: [70, 30, 0] },
  { from: 180, to: 300, rate: [4.0, 7.0], hpMul: [1.3, 1.8], mix: [55, 35, 10] },
  { from: 300, to: 420, rate: [7.0, 10.0], hpMul: [1.8, 2.6], mix: [45, 35, 20] },
  { from: 420, to: 570, rate: [10.0, 14.0], hpMul: [2.6, 3.6], mix: [40, 35, 25] },
  { from: 570, to: 600, rate: [0, 0], hpMul: [3.6, 3.6], mix: [0, 0, 0] },
  { from: 600, to: Infinity, rate: [1.5, 1.5], hpMul: [3.6, 3.6], mix: [60, 40, 0] },
];

export const PHASES: Phase[] = BASE_PHASES.map((p) => {
  const rateScale = p.from >= 180 && p.to <= 570 ? TUNING.rateMul : 1;
  const hpScale = p.from >= 180 ? TUNING.hpMulScale : 1;
  return {
    ...p,
    rate: [p.rate[0] * rateScale, p.rate[1] * rateScale] as [number, number],
    hpMul: [p.hpMul[0] * hpScale, p.hpMul[1] * hpScale] as [number, number],
  };
});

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
export function phaseAt(t: number): Phase {
  let p = PHASES[0];
  for (let i = 0; i < PHASES.length; i++) {
    if (t >= PHASES[i].from) p = PHASES[i];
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

export function hpMulAt(t: number): number {
  return phaseHpMul(phaseAt(t), t);
}
