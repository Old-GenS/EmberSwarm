// Balance harness entry point. Runs the danger and build-power matrices over a
// worker pool and writes a JSON + self-contained HTML report.
//   npm run balance -- --seeds 20 --seed-start 1 --jobs 4 [--out FILE] [--compare FILE] [--strict]
import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { PACTS } from '../../src/content/pacts';
import { RELICS } from '../../src/content/relics';
import type { BotId, PickId } from '../../src/sim/bot';
import {
  buildModeReport,
  printModeReport,
  runsIdentical,
  writeModeReport,
  writeReportFiles,
  type BalanceMode,
  type ReportData,
} from './report';
import { runOne, type RunConfig, type RunResult, type RunStats } from './run';
import { buildsFor, evaluateTargets, quantile } from './targets';

interface Task {
  index: number;
  cfg: RunConfig;
}

interface WorkerData {
  tasks: Task[];
}

const DANGER_BOTS: BotId[] = ['still', 'kiter', 'skilled'];

function label(cfg: RunConfig): string {
  return `${cfg.god ? 'build' : 'danger'} ${cfg.bot}/${cfg.pick}`;
}

function buildConfigs(hero: string, realm: string): RunConfig[] {
  const out: RunConfig[] = [];
  for (const bot of DANGER_BOTS) out.push({ bot, pick: 'focused', god: false, hero, realm });
  for (const build of buildsFor(hero)) out.push({ bot: 'skilled', pick: build.pick, god: true, hero, realm });
  return out;
}

function fmtSec(t: number): string {
  return Number.isFinite(t) ? `${t.toFixed(1)}s` : '∞';
}

function configKey(cfg: RunConfig): string {
  return `${cfg.bot}|${cfg.pick}|${cfg.god}`;
}

function summaryLine(cfg: RunConfig, stats: RunStats[]): string {
  const ends = stats.map((s) => s.endTime);
  const p50 = quantile(ends, 0.5);
  const p10 = quantile(ends, 0.1);
  const p90 = quantile(ends, 0.9);
  const reach = stats.length ? stats.filter((s) => s.bossSpawnTime !== null).length / stats.length : 0;
  const wins = stats.length ? stats.filter((s) => s.outcome === 'won').length / stats.length : 0;
  const kills = quantile(stats.map((s) => s.kills), 0.5);
  const deaths = stats.filter((s) => s.outcome === 'dead');
  const causes = ['contact', 'shot', 'hazard'].map((c) => `${c} ${deaths.filter((s) => s.lastHurtBy === c).length}`).join(' / ');
  return `${label(cfg).padEnd(28)} end p50 ${fmtSec(p50).padStart(7)} p10 ${fmtSec(p10).padStart(7)} p90 ${fmtSec(p90).padStart(7)}  boss ${(reach * 100).toFixed(0).padStart(3)}%  win ${(wins * 100).toFixed(0).padStart(3)}%  kills ${kills.toFixed(0).padStart(5)}  deaths ${causes}`;
}

async function runWithWorkers(tasks: Task[], jobs: number): Promise<{ index: number; stats: RunStats }[]> {
  const count = Math.max(1, Math.min(jobs, tasks.length));
  const chunks: Task[][] = Array.from({ length: count }, () => []);
  tasks.forEach((t, i) => chunks[i % count].push(t));
  const results: { index: number; stats: RunStats }[] = [];
  await Promise.all(
    chunks
      .filter((c) => c.length > 0)
      .map(
        (chunk) =>
          new Promise<void>((resolve, reject) => {
            const worker = new Worker(new URL(import.meta.url), { workerData: { tasks: chunk } satisfies WorkerData });
            worker.once('message', (msg: { index: number; stats: RunStats }[]) => {
              results.push(...msg);
              resolve();
            });
            worker.once('error', reject);
            worker.once('exit', (code) => {
              if (code !== 0) reject(new Error(`balance worker exited with code ${code}`));
            });
          }),
      ),
  );
  return results;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const value = (name: string, def: string): string => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 && i + 1 < args.length ? args[i + 1] : def;
  };
  const seeds = Math.max(1, Math.floor(Number(value('seeds', '20')) || 20));
  const seedStart = Math.floor(Number(value('seed-start', '1')) || 1);
  const jobs = Math.max(1, Math.floor(Number(value('jobs', String(Math.min(4, cpus().length)))) || 1));
  const relics = args.includes('--relics');
  const pacts = args.includes('--pacts');
  if (relics && pacts) {
    console.error('choose one of --relics and --pacts, not both');
    process.exit(1);
  }
  const mode: BalanceMode | null = relics ? 'relics' : pacts ? 'pacts' : null;
  const out = value(
    'out',
    mode === 'relics' ? 'balance-report/relics.json' : mode === 'pacts' ? 'balance-report/pacts.json' : 'balance-report/latest.json',
  );
  const hero = value('hero', 'pyromancer');
  const realm = value('realm', 'ashen-reach');
  const comparePath = args.includes('--compare') ? value('compare', '') : '';
  const strict = args.includes('--strict');

  if (mode) {
    const defs = mode === 'relics' ? RELICS : PACTS;
    const configs: RunConfig[] = [{ bot: 'skilled', pick: 'focused', god: false, hero, realm }];
    for (const def of defs) {
      const extra: Partial<RunConfig> = mode === 'relics' ? { relic: def.id } : { pact: def.id };
      configs.push({ bot: 'skilled', pick: 'focused', god: false, hero, realm, ...extra });
    }
    const tasks: Task[] = [];
    for (let c = 0; c < configs.length; c++) {
      for (let seed = seedStart; seed < seedStart + seeds; seed++) {
        tasks.push({ index: tasks.length, cfg: { ...configs[c], seed } });
      }
    }
    let results: { index: number; stats: RunStats }[];
    if (jobs === 1) {
      results = tasks.map((t) => ({ index: t.index, stats: runOne(t.cfg) }));
    } else {
      results = await runWithWorkers(tasks, jobs);
    }
    results.sort((a, b) => a.index - b.index);
    const runs: RunResult[] = results.map((r) => ({ cfg: tasks[r.index].cfg, stats: r.stats }));
    const data = buildModeReport(mode, runs, hero, realm, seeds, seedStart);
    printModeReport(data);
    console.log('');
    console.log(`wrote ${writeModeReport(out, data)}`);
    return;
  }

  const configs = buildConfigs(hero, realm);
  const tasks: Task[] = [];
  for (let c = 0; c < configs.length; c++) {
    for (let seed = seedStart; seed < seedStart + seeds; seed++) {
      tasks.push({ index: tasks.length, cfg: { ...configs[c], seed } });
    }
  }

  let results: { index: number; stats: RunStats }[];
  if (jobs === 1) {
    results = tasks.map((t) => ({ index: t.index, stats: runOne(t.cfg) }));
  } else {
    results = await runWithWorkers(tasks, jobs);
  }
  results.sort((a, b) => a.index - b.index);
  const runs: RunResult[] = results.map((r) => ({ cfg: tasks[r.index].cfg, stats: r.stats }));

  console.log(`balance: ${configs.length} configs × ${seeds} seeds (${seedStart}–${seedStart + seeds - 1}) = ${runs.length} runs (jobs ${jobs})`);
  for (const cfg of configs) {
    const stats = runs.filter((r) => configKey(r.cfg) === configKey(cfg)).map((r) => r.stats);
    console.log(summaryLine(cfg, stats));
  }

  const targets = evaluateTargets(runs);
  console.log('');
  console.log('target  result  measured  range  what it measures');
  for (const t of targets) {
    console.log(`${t.id.padEnd(7)} ${(t.pass ? 'PASS' : 'FAIL').padEnd(6)}  ${t.display.padEnd(9)} ${t.range.padEnd(20)} ${t.description}`);
  }

  const data = { version: 1 as const, realm, seeds, seedStart, configs, runs, targets };
  const files = writeReportFiles(out, data);
  console.log('');
  console.log(`wrote ${files.jsonPath}`);
  console.log(`wrote ${files.htmlPath}`);

  if (comparePath) {
    const previous = JSON.parse(readFileSync(comparePath, 'utf8')) as ReportData;
    const prevTargets = new Map((previous.targets ?? []).map((t) => [t.id, t]));
    console.log('');
    console.log('target deltas (current − compared):');
    for (const t of targets) {
      const prev = prevTargets.get(t.id);
      const delta = prev && t.value !== null && prev.value !== null ? t.value - prev.value : null;
      console.log(`${t.id}  ${delta === null ? 'n/a' : (delta >= 0 ? '+' : '') + delta.toFixed(2)}`);
    }
    const identical = runsIdentical(runs, previous.runs ?? []);
    console.log(`identical: ${identical ? 'yes' : 'no'}`);
  }

  if (strict && targets.some((t) => !t.pass)) process.exit(1);
}

if (isMainThread) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
} else if (parentPort) {
  const { tasks } = workerData as WorkerData;
  const out = tasks.map((t) => ({ index: t.index, stats: runOne(t.cfg) }));
  parentPort.postMessage(out);
}
