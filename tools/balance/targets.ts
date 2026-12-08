// Target definitions and evaluation. These report PASS/FAIL; they never tune the
// game. A failing target is a valid measurement result.
import type { PickId } from '../../src/sim/bot';
import type { RunConfig, RunResult, RunStats } from './run';

export interface TargetResult {
  id: string;
  description: string;
  range: string;
  display: string;
  /** null means "no finite measurement" (for example a timeout). */
  value: number | null;
  pass: boolean;
}

const DANGER_BOTS = ['still', 'kiter', 'skilled'] as const;

export interface BuildDef {
  pick: PickId;
  resonance: string;
}

/** Build paths are per hero: each path's core must exist for that hero. */
export function buildsFor(hero: string): BuildDef[] {
  if (hero === 'shadowblade') {
    return [
      { pick: 'arc-nova', resonance: 'funeral-pyre' },
      { pick: 'arc-orbit', resonance: 'wheel-of-cinders' },
      { pick: 'arc-eclipse', resonance: 'eclipse' },
      { pick: 'stats', resonance: '' },
    ];
  }
  if (hero === 'warden') {
    return [
      { pick: 'cleave-ward', resonance: 'sun-bastion' },
      { pick: 'cleave-nova', resonance: 'funeral-pyre' },
      { pick: 'stats', resonance: '' },
    ];
  }
  return [
    { pick: 'orbit-chain', resonance: 'wheel-of-cinders' },
    { pick: 'nova-burn', resonance: 'funeral-pyre' },
    { pick: 'splinter-pyre', resonance: 'cascading-ruin' },
    { pick: 'stats', resonance: '' },
    { pick: 'lance-bell', resonance: 'dawn-lance' },
    { pick: 'bolt-sunfall', resonance: 'sunfall' },
  ];
}

function key(cfg: RunConfig): string {
  return `${cfg.bot}|${cfg.pick}|${cfg.god}`;
}

function group(runs: RunResult[]): Map<string, RunStats[]> {
  const out = new Map<string, RunStats[]>();
  for (const r of runs) {
    const k = key(r.cfg);
    let list = out.get(k);
    if (!list) {
      list = [];
      out.set(k, list);
    }
    list.push(r.stats);
  }
  return out;
}

function sorted(v: number[]): number[] {
  return [...v].sort((a, b) => a - b);
}

function median(v: number[]): number {
  if (v.length === 0) return Infinity;
  const s = sorted(v);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function quantile(v: number[], p: number): number {
  if (v.length === 0) return Infinity;
  const s = sorted(v);
  return s[Math.min(s.length - 1, Math.max(0, Math.floor(p * s.length)))];
}

function fraction(v: number[]): number {
  return v.length === 0 ? 0 : v.filter((x) => x > 0).length / v.length;
}

function bossDuration(s: RunStats): number {
  if (s.bossSpawnTime === null || s.bossKillTime === null) return Infinity;
  return s.bossKillTime - s.bossSpawnTime;
}

function displayValue(v: number | null, unit: string): string {
  if (v === null || !Number.isFinite(v)) return '∞';
  if (unit === '%') return `${(v * 100).toFixed(0)}%`;
  return `${v.toFixed(1)}${unit}`;
}

function target(
  id: string,
  description: string,
  range: string,
  raw: number,
  pass: boolean,
  unit: string,
  finite = true,
): TargetResult {
  const value = finite && Number.isFinite(raw) ? raw : null;
  return { id, description, range, display: displayValue(value, unit), value, pass };
}

export function evaluateTargets(runs: RunResult[]): TargetResult[] {
  const groups = group(runs);
  const hero = runs[0]?.cfg.hero ?? 'pyromancer';
  const BUILDS = buildsFor(hero);
  const of = (bot: string, pick: PickId, god: boolean) => groups.get(`${bot}|${pick}|${god}`) ?? [];

  // T1: still bot dies quickly.
  const still = of('still', 'focused', false);
  const stillDeaths = still.filter((s) => s.outcome === 'dead').map((s) => s.endTime);
  const stillMedian = median(stillDeaths);
  const t1 = target('T1', 'Still bot median death time < 120 s', '< 120 s', stillMedian, stillMedian < 120, ' s');

  // T2/T3: skilled bot reaches and beats the boss at a plausible rate.
  const skilled = of('skilled', 'focused', false);
  const reachRate = fraction(skilled.map((s) => (s.bossSpawnTime !== null ? 1 : 0)));
  const winRate = fraction(skilled.map((s) => (s.outcome === 'won' ? 1 : 0)));
  const t2 = target(
    'T2',
    'Skilled bot reaches the boss in 50–80% of seeds',
    '50–80%',
    reachRate,
    reachRate >= 0.5 && reachRate <= 0.8,
    '%',
  );
  const t3 = target('T3', 'Skilled bot wins in 30–60% of seeds', '30–60%', winRate, winRate >= 0.3 && winRate <= 0.6, '%');

  // T4: moving helps.
  const kiter = of('kiter', 'focused', false);
  const kiterDeaths = kiter.filter((s) => s.outcome === 'dead').map((s) => s.endTime);
  const kiterMedian = median(kiterDeaths);
  const t4 = target(
    'T4',
    'Kiter median death time > still bot median',
    'kiter > still',
    kiterMedian,
    kiterMedian > stillMedian,
    ' s',
  );

  // T5/T6: god mode boss-kill speed per build path.
  const godDurations: { pick: PickId; median: number }[] = [];
  for (const b of BUILDS) {
    const list = of('skilled', b.pick, true).map(bossDuration);
    godDurations.push({ pick: b.pick, median: median(list) });
  }
  const slowest = Math.max(...godDurations.map((g) => g.median));
  const fastest = Math.min(...godDurations.map((g) => g.median));
  const t5 = target(
    'T5',
    'God mode: every path median boss-kill duration ≤ 180 s',
    'all ≤ 180 s',
    slowest,
    godDurations.every((g) => g.median <= 180),
    ' s',
  );
  const t6 = target(
    'T6',
    'God mode: slowest path median ≤ 1.5× fastest path',
    'slowest ≤ 1.5× fastest',
    Number.isFinite(fastest) && fastest > 0 ? slowest / fastest : Infinity,
    Number.isFinite(fastest) && slowest <= 1.5 * fastest,
    '×',
  );

  // T7: the build keeps the swarm under control in minute 9.
  const alive9 = BUILDS.map((b) => {
    const values = of('skilled', b.pick, true).map((s) => {
      const m = s.minutes.find((x) => x.minute === 9);
      return m ? m.aliveAvg : Infinity;
    });
    return { pick: b.pick, median: median(values), all: values };
  });
  const worstAlive = Math.max(...alive9.map((a) => a.median));
  const t7 = target(
    'T7',
    'God mode: aliveAvg in minute 9 < 600 on every path',
    'all < 600',
    worstAlive,
    alive9.every((a) => a.median < 600),
    '',
  );

  // T8: each path is offered its resonance by 6 minutes in at least half the seeds.
  const t8Rates: number[] = [];
  for (const b of BUILDS) {
    if (!b.resonance) continue;
    const offered = of('skilled', b.pick, true).map((s) => {
      const t = s.resonanceOffered[b.resonance];
      return t !== undefined && t <= 360 ? 1 : 0;
    });
    t8Rates.push(fraction(offered));
  }
  const t8Worst = t8Rates.length > 0 ? Math.min(...t8Rates) : 0;
  const t8 = target(
    'T8',
    'God mode: each path offered its resonance by 360 s in ≥ 50% of seeds',
    'each ≥ 50%',
    t8Worst,
    t8Rates.length > 0 && t8Rates.every((r) => r >= 0.5),
    '%',
  );

  // T9/T10: god-mode levelling pace across all four build paths, pooled.
  const godRuns = runs.filter((r) => r.cfg.god && r.cfg.bot === 'skilled');
  const levelAt = (minute: number): number[] =>
    godRuns
      .map((r) => r.stats.minutes.find((m) => m.minute === minute)?.level)
      .filter((v): v is number => v !== undefined);
  const level6 = median(levelAt(6));
  const t9 = target(
    'T9',
    'God mode: median player level at minute 6 is 15–22',
    '15–22',
    level6,
    level6 >= 15 && level6 <= 22,
    '',
  );
  const level10 = median(levelAt(10));
  const t10 = target('T10', 'God mode: median player level at minute 10 is ≤ 45', '≤ 45', level10, level10 <= 45, '');

  // T11: the boss is a fight on every path, not a pop.
  const fastestBoss = Math.min(...godDurations.map((g) => g.median));
  const t11 = target(
    'T11',
    'God mode: every path median boss-kill duration ≥ 45 s',
    'all ≥ 45 s',
    fastestBoss,
    godDurations.every((g) => g.median >= 45),
    ' s',
  );

  return [t1, t2, t3, t4, t5, t6, t7, t8, t9, t10, t11];
}

export const DANGER_BOT_IDS = DANGER_BOTS;
