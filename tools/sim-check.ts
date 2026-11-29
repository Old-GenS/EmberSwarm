// Headless sim check: runs the World without a browser, driven by a simple
// kiting bot, and reports how runs go. Fails on NaN, non-determinism, or slow steps.
//   npm run sim                      # default: 5 seeds, 10 minutes each
//   npm run sim -- --seeds 20 --minutes 10
import { World, STEP } from '../src/sim/world';
import { botInput } from '../src/sim/bot';

const args = process.argv.slice(2);
const arg = (name: string, def: number) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? Number(args[i + 1]) : def;
};
const SEEDS = arg('seeds', 5);
const MINUTES = arg('minutes', 10);

interface RunResult {
  seed: number;
  survived: number;
  died: boolean;
  level: number;
  kills: number;
  peakEnemies: number;
  maxStepMs: number;
  meanStepMs: number;
}

function run(seed: number): RunResult {
  const w = new World(seed);
  const steps = Math.round((MINUTES * 60) / STEP);
  let peak = 0;
  let maxMs = 0;
  let total = 0;
  let n = 0;
  for (let s = 0; s < steps; s++) {
    if (w.state === 'dead') break;
    if (w.state === 'levelup') w.choose(seed % w.choices.length === 0 ? 0 : (s + seed) % w.choices.length);
    const t0 = performance.now();
    w.step(botInput(w));
    const ms = performance.now() - t0;
    if (s > 60) {
      maxMs = Math.max(maxMs, ms);
      total += ms;
      n++;
    }
    peak = Math.max(peak, w.enemyCount);
    if (!Number.isFinite(w.px) || !Number.isFinite(w.py) || !Number.isFinite(w.hp)) {
      throw new Error(`seed ${seed}: non-finite player state at t=${w.time.toFixed(2)}`);
    }
  }
  return {
    seed,
    survived: w.time,
    died: w.state === 'dead',
    level: w.level,
    kills: w.kills,
    peakEnemies: peak,
    maxStepMs: maxMs,
    meanStepMs: total / Math.max(1, n),
  };
}

const fmt = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
let failed = false;
const results: RunResult[] = [];
for (let seed = 1; seed <= SEEDS; seed++) {
  const r = run(seed);
  results.push(r);
  console.log(
    `seed ${String(seed).padStart(2)}  ${r.died ? 'died at' : 'alive  '} ${fmt(r.survived)}  lvl ${String(r.level).padStart(2)}  kills ${String(r.kills).padStart(5)}  peak enemies ${String(r.peakEnemies).padStart(4)}  step mean ${r.meanStepMs.toFixed(3)} ms  max ${r.maxStepMs.toFixed(2)} ms`,
  );
}

// Determinism: the same seed must replay identically.
const again = run(1);
if (again.survived !== results[0].survived || again.kills !== results[0].kills || again.level !== results[0].level) {
  console.error('FAIL determinism: seed 1 replayed differently');
  failed = true;
} else console.log('ok   determinism (seed 1 replays identically)');

const meanStep = results.reduce((a, r) => a + r.meanStepMs, 0) / results.length;
if (meanStep > 2) {
  console.error(`FAIL sim cost: mean step ${meanStep.toFixed(3)} ms > 2 ms budget`);
  failed = true;
} else console.log(`ok   sim cost (mean step ${meanStep.toFixed(3)} ms <= 2 ms)`);

process.exit(failed ? 1 : 0);
