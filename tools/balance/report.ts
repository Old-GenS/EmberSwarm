// JSON + self-contained HTML report. Charts are inline SVG: no external requests.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { PACTS } from '../../src/content/pacts';
import { RELICS } from '../../src/content/relics';
import type { RunConfig, RunResult, RunStats } from './run';
import type { TargetResult } from './targets';
import { quantile } from './targets';

export interface ReportData {
  version: 1;
  seeds: number;
  configs: RunConfig[];
  runs: RunResult[];
  targets: TargetResult[];
}

const COLORS = {
  still: '#b3202a',
  kiter: '#ff8a4c',
  skilled: '#ffd27a',
  'orbit-chain': '#ffb070',
  'nova-burn': '#ff6a5a',
  'splinter-pyre': '#e0c060',
  stats: '#7fc8c0',
};

const PATHS = ['orbit-chain', 'nova-burn', 'splinter-pyre', 'stats'] as const;

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function finite(v: number): boolean {
  return Number.isFinite(v);
}

function niceMax(v: number): number {
  if (!finite(v) || v <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(v));
  const n = v / power;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * power;
}

interface Series {
  name: string;
  color: string;
  points: { x: number; y: number }[];
}

function lineChart(
  title: string,
  xMax: number,
  yMax: number,
  series: Series[],
  fmt: (v: number) => string,
  xFmt: (v: number) => string = fmt,
): string {
  const W = 480;
  const H = 250;
  const l = 48;
  const r = 12;
  const t = 20;
  const b = 34;
  const pw = W - l - r;
  const ph = H - t - b;
  const x = (v: number) => l + (v / (xMax || 1)) * pw;
  const y = (v: number) => t + ph - (Math.max(0, Math.min(yMax, v)) / (yMax || 1)) * ph;
  const parts: string[] = [];
  for (let i = 0; i <= 4; i++) {
    const yy = t + (ph * i) / 4;
    const val = (yMax * (4 - i)) / 4;
    parts.push(`<line x1="${l}" y1="${yy.toFixed(1)}" x2="${W - r}" y2="${yy.toFixed(1)}" stroke="#2b1c24"/>`);
    parts.push(`<text x="${l - 6}" y="${(yy + 3.5).toFixed(1)}" text-anchor="end" fill="#b39d8f" font-size="10">${esc(fmt(val))}</text>`);
  }
  for (let i = 0; i <= 4; i++) {
    const v = (xMax * i) / 4;
    const xx = l + (pw * i) / 4;
    parts.push(`<text x="${xx.toFixed(1)}" y="${H - 12}" text-anchor="middle" fill="#b39d8f" font-size="10">${esc(xFmt(v))}</text>`);
  }
  parts.push(`<line x1="${l}" y1="${t + ph}" x2="${W - r}" y2="${t + ph}" stroke="#5a3f49"/>`);
  for (const s of series) {
    if (s.points.length === 0) continue;
    const pts = s.points.map((p) => `${x(p.x).toFixed(1)},${y(p.y).toFixed(1)}`).join(' ');
    parts.push(`<polyline points="${pts}" fill="none" stroke="${s.color}" stroke-width="2.2" stroke-linejoin="round"/>`);
    for (const p of s.points) parts.push(`<circle cx="${x(p.x).toFixed(1)}" cy="${y(p.y).toFixed(1)}" r="2" fill="${s.color}"/>`);
  }
  const legend = series
    .map((s) => `<span class="key"><i style="background:${s.color}"></i>${esc(s.name)}</span>`)
    .join('');
  return `<figure><figcaption>${esc(title)}</figcaption><div class="legend">${legend}</div><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${parts.join('')}</svg></figure>`;
}

interface Whisker {
  label: string;
  color: string;
  p10: number;
  med: number;
  p90: number;
  n: number;
  total: number;
}

function whiskerChart(title: string, items: Whisker[], unit: string, minMax = 0): string {
  const W = 480;
  const H = 46 + items.length * 40;
  const l = 104;
  const r = 20;
  const t = 16;
  const pw = W - l - r;
  const max = niceMax(Math.max(minMax, ...items.map((i) => (finite(i.p90) ? i.p90 : 0)), 1) * 1.1);
  const x = (v: number) => l + (Math.max(0, Math.min(max, v)) / max) * pw;
  const parts: string[] = [];
  for (let i = 0; i <= 4; i++) {
    const v = (max * i) / 4;
    const xx = x(v);
    parts.push(`<line x1="${xx.toFixed(1)}" y1="${t}" x2="${xx.toFixed(1)}" y2="${H - 20}" stroke="#2b1c24"/>`);
    parts.push(`<text x="${xx.toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="#b39d8f" font-size="10">${esc(v.toFixed(0))}${esc(unit)}</text>`);
  }
  items.forEach((it, i) => {
    const yy = t + 18 + i * 40;
    parts.push(`<text x="${l - 8}" y="${yy + 4}" text-anchor="end" fill="#f3e6d8" font-size="11">${esc(it.label)}</text>`);
    if (it.n === 0) {
      parts.push(`<text x="${l + 8}" y="${yy + 4}" fill="#b39d8f" font-size="11">no data (0/${it.total} runs)</text>`);
      return;
    }
    parts.push(`<line x1="${x(it.p10).toFixed(1)}" y1="${yy}" x2="${x(it.p90).toFixed(1)}" y2="${yy}" stroke="${it.color}" stroke-width="2" opacity="0.65"/>`);
    parts.push(`<line x1="${x(it.p10).toFixed(1)}" y1="${yy - 6}" x2="${x(it.p10).toFixed(1)}" y2="${yy + 6}" stroke="${it.color}" stroke-width="2"/>`);
    parts.push(`<line x1="${x(it.p90).toFixed(1)}" y1="${yy - 6}" x2="${x(it.p90).toFixed(1)}" y2="${yy + 6}" stroke="${it.color}" stroke-width="2"/>`);
    parts.push(`<circle cx="${x(it.med).toFixed(1)}" cy="${yy}" r="4" fill="${it.color}"/>`);
    parts.push(
      `<text x="${x(it.p90).toFixed(1) + 6}" y="${yy + 4}" fill="#b39d8f" font-size="9">${esc(it.med.toFixed(1))}${esc(unit)} · ${it.n}/${it.total}</text>`,
    );
  });
  return `<figure><figcaption>${esc(title)}</figcaption><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${parts.join('')}</svg></figure>`;
}

function groupGod(runs: RunResult[], pick: string): RunStats[] {
  return runs.filter((r) => r.cfg.god && r.cfg.pick === pick && r.cfg.bot === 'skilled').map((r) => r.stats);
}

function buildCharts(data: ReportData): string[] {
  const godRuns = data.runs.filter((r) => r.cfg.god);

  // 1. Survival curve per danger bot.
  const minMax = Math.max(1, ...data.runs.map((r) => Math.ceil(r.stats.endTime / 60)));
  const survival: Series[] = [];
  for (const bot of ['still', 'kiter', 'skilled'] as const) {
    const list = data.runs.filter((r) => !r.cfg.god && r.cfg.bot === bot && r.cfg.pick === 'focused').map((r) => r.stats);
    const points: { x: number; y: number }[] = [];
    for (let m = 0; m <= minMax; m++) {
      if (list.length === 0) break;
      const alive = list.filter((s) => s.endTime > m * 60).length;
      points.push({ x: m, y: alive / list.length });
    }
    survival.push({ name: bot, color: COLORS[bot], points });
  }
  const charts: string[] = [
    lineChart(
      'Survival by bot (share of seeds alive)',
      minMax,
      1,
      survival,
      (v) => `${(v * 100).toFixed(0)}%`,
      (v) => `${v.toFixed(0)}m`,
    ),
  ];

  // 2. God-mode aliveAvg per minute.
  const alive: Series[] = [];
  for (const pick of PATHS) {
    const list = groupGod(data.runs, pick);
    const points: { x: number; y: number }[] = [];
    for (let m = 0; m <= 14; m++) {
      const vals = list.map((s) => s.minutes.find((x) => x.minute === m)?.aliveAvg).filter((v): v is number => v !== undefined);
      if (vals.length === 0) continue;
      points.push({ x: m, y: vals.reduce((a, b) => a + b, 0) / vals.length });
    }
    alive.push({ name: pick, color: COLORS[pick], points });
  }
  charts.push(lineChart('God mode: average alive enemies per minute', 14, 700, alive, (v) => `${v.toFixed(0)}`));

  // 3. God-mode kill / spawn ratio per minute.
  const ratio: Series[] = [];
  for (const pick of PATHS) {
    const list = groupGod(data.runs, pick);
    const points: { x: number; y: number }[] = [];
    for (let m = 0; m <= 14; m++) {
      let kills = 0;
      let spawned = 0;
      for (const s of list) {
        const mm = s.minutes.find((x) => x.minute === m);
        if (!mm) continue;
        kills += mm.killsM;
        spawned += mm.spawnedM;
      }
      if (spawned > 0) points.push({ x: m, y: kills / spawned });
    }
    ratio.push({ name: pick, color: COLORS[pick], points });
  }
  charts.push(lineChart('God mode: kills per spawn per minute', 14, 1.2, ratio, (v) => v.toFixed(1)));

  // 4. Boss-kill duration per path.
  const bossItems: Whisker[] = [];
  for (const pick of PATHS) {
    const list = groupGod(data.runs, pick);
    const d = list
      .map((s) => (s.bossSpawnTime !== null && s.bossKillTime !== null ? s.bossKillTime - s.bossSpawnTime : Infinity))
      .filter(finite);
    bossItems.push({
      label: pick,
      color: COLORS[pick],
      p10: quantile(d, 0.1),
      med: quantile(d, 0.5),
      p90: quantile(d, 0.9),
      n: d.length,
      total: list.length,
    });
  }
  charts.push(whiskerChart('Boss-kill duration per build path (median, p10–p90; finite kills only)', bossItems, 's', 180));

  // 5. Resonance offer time per path.
  const resItems: Whisker[] = [];
  const resonanceFor: Record<string, string> = {
    'orbit-chain': 'wheel-of-cinders',
    'nova-burn': 'funeral-pyre',
    'splinter-pyre': 'cascading-ruin',
  };
  for (const pick of ['orbit-chain', 'nova-burn', 'splinter-pyre'] as const) {
    const list = groupGod(data.runs, pick);
    const id = resonanceFor[pick];
    const times = list.map((s) => s.resonanceOffered[id]).filter((v): v is number => v !== undefined);
    resItems.push({
      label: pick,
      color: COLORS[pick],
      p10: quantile(times, 0.1),
      med: quantile(times, 0.5),
      p90: quantile(times, 0.9),
      n: times.length,
      total: list.length,
    });
  }
  charts.push(whiskerChart('Resonance offer time per path (median, p10–p90)', resItems, 's', 360));

  return charts;
}

function targetsTable(targets: TargetResult[]): string {
  const rows = targets
    .map(
      (t) =>
        `<tr class="${t.pass ? 'pass' : 'fail'}"><td class="id">${esc(t.id)}</td><td class="mark">${t.pass ? 'PASS' : 'FAIL'}</td><td class="num">${esc(t.display)}</td><td class="range">${esc(t.range)}</td><td>${esc(t.description)}</td></tr>`,
    )
    .join('');
  return `<table><thead><tr><th>Target</th><th>Result</th><th>Measured</th><th>Range</th><th>What it measures</th></tr></thead><tbody>${rows}</tbody></table>`;
}

export function renderHtml(data: ReportData): string {
  const charts = buildCharts(data);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Emberswarm balance report</title>
<style>
:root { color-scheme: dark; }
* { box-sizing: border-box; }
body { margin: 0; padding: 20px 14px 48px; background: #07050c; color: #f3e6d8;
  font: 14px/1.45 system-ui, -apple-system, 'Segoe UI', sans-serif; }
main { max-width: 980px; margin: 0 auto; }
h1 { margin: 0 0 4px; font-size: clamp(1.3rem, 4vw, 2rem); letter-spacing: .04em; color: #ffd9b8; }
.sub { margin: 0 0 22px; color: #b39d8f; }
.charts { display: grid; gap: 16px; }
figure { margin: 0; padding: 12px 10px 8px; background: #100a11; border: 1px solid #3a2630; border-radius: 4px; overflow: hidden; }
figcaption { font-weight: 600; color: #ffcfa6; margin-bottom: 4px; }
.legend { display: flex; flex-wrap: wrap; gap: 6px 14px; margin-bottom: 4px; font-size: 11px; color: #b39d8f; }
.key { display: inline-flex; align-items: center; gap: 4px; }
.key i { width: 9px; height: 9px; border-radius: 2px; display: inline-block; }
svg { width: 100%; height: auto; display: block; }
h2 { font-size: 1.1rem; color: #ffcfa6; margin: 28px 0 10px; }
table { width: 100%; border-collapse: collapse; font-size: clamp(10px, 2.6vw, 13px); }
th, td { padding: 6px 5px; border-bottom: 1px solid #2b1c24; text-align: left; vertical-align: top; }
th { color: #b39d8f; font-weight: 600; }
td.id { font-weight: 700; }
td.mark { font-weight: 700; white-space: nowrap; }
tr.pass td.mark { color: #7fd18b; }
tr.fail td.mark { color: #ff6a5a; }
td.num, td.range { white-space: nowrap; }
@media (max-width: 560px) {
  body { padding: 14px 8px 40px; }
  figure { padding: 10px 6px 6px; }
  th, td { padding: 5px 3px; }
  td.range { white-space: normal; }
}
</style>
</head>
<body><main>
<h1>Emberswarm balance report</h1>
<p class="sub">${data.seeds} seeds · ${data.runs.length} runs · ${data.targets.filter((t) => t.pass).length}/${data.targets.length} targets passing · measured by bots</p>
<div class="charts">${charts.join('')}</div>
<h2>Targets</h2>
${targetsTable(data.targets)}
</main></body></html>
`;
}

// ------------------------------------------------------- relic/pact measurement

export type BalanceMode = 'relics' | 'pacts';

export interface ModeRow {
  id: string;
  name: string;
  runs: number;
  /** Share of runs where a chest offered the relic; null for the baseline and for pacts. */
  offered: number | null;
  medianEnd: number;
  /** Share of runs that reached the boss. */
  reach: number;
  /** Share of runs that won. */
  win: number;
}

export interface ModeReport {
  version: 1;
  mode: BalanceMode;
  hero: string;
  realm: string;
  seeds: number;
  seedStart: number;
  rows: ModeRow[];
}

function modeRow(id: string, name: string, runs: RunStats[], measuredRelic: boolean): ModeRow {
  const ends = runs.map((s) => s.endTime);
  return {
    id,
    name,
    runs: runs.length,
    offered: measuredRelic && runs.length > 0 ? runs.filter((s) => s.relicOffered === true).length / runs.length : null,
    medianEnd: quantile(ends, 0.5),
    reach: runs.length > 0 ? runs.filter((s) => s.bossSpawnTime !== null).length / runs.length : 0,
    win: runs.length > 0 ? runs.filter((s) => s.outcome === 'won').length / runs.length : 0,
  };
}

export function buildModeReport(
  mode: BalanceMode,
  runs: RunResult[],
  hero: string,
  realm: string,
  seeds: number,
  seedStart: number,
): ModeReport {
  const defs = mode === 'relics' ? RELICS : PACTS;
  const field = mode === 'relics' ? 'relic' : 'pact';
  const rows = defs.map((d) => modeRow(d.id, d.name, runs.filter((r) => r.cfg[field] === d.id).map((r) => r.stats), mode === 'relics'));
  rows.push(modeRow('baseline', 'Baseline (no relic / no pact)', runs.filter((r) => !r.cfg[field]).map((r) => r.stats), false));
  return { version: 1, mode, hero, realm, seeds, seedStart, rows };
}

function pct(v: number): string {
  return `${(v * 100).toFixed(0)}%`;
}

function secs(v: number): string {
  return Number.isFinite(v) ? `${v.toFixed(1)}s` : '∞';
}

export function printModeReport(data: ModeReport): void {
  const offered = data.mode === 'relics';
  console.log(
    `${data.mode === 'relics' ? 'relic mode' : 'pact mode'}: ${data.rows.length - 1} ${data.mode === 'relics' ? 'relics' : 'pacts'} + baseline, ${data.seeds} seeds (${data.seedStart}–${data.seedStart + data.seeds - 1}), hero ${data.hero}, realm ${data.realm}`,
  );
  const head = `${'id'.padEnd(18)} ${'name'.padEnd(28)} ${'runs'.padStart(4)} ${offered ? 'offered'.padStart(8) : ''} ${'end p50'.padStart(8)} ${'boss'.padStart(5)} ${'win'.padStart(5)}`;
  console.log(head.trimEnd());
  for (const row of data.rows) {
    const cells = [
      row.id.padEnd(18),
      row.name.padEnd(28),
      String(row.runs).padStart(4),
      offered ? (row.offered === null ? '—' : pct(row.offered)).padStart(8) : '',
      secs(row.medianEnd).padStart(8),
      pct(row.reach).padStart(5),
      pct(row.win).padStart(5),
    ];
    console.log(cells.join(' ').trimEnd());
  }
}

export function writeModeReport(outPath: string, data: ModeReport): string {
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(data, null, 2) + '\n');
  return outPath;
}

export function writeReportFiles(outPath: string, data: ReportData): { jsonPath: string; htmlPath: string } {
  mkdirSync(dirname(outPath), { recursive: true });
  const htmlPath = outPath.replace(/\.json$/i, '') + '.html';
  writeFileSync(outPath, JSON.stringify(data, null, 2) + '\n');
  writeFileSync(htmlPath, renderHtml(data));
  return { jsonPath: outPath, htmlPath };
}

export function runsIdentical(current: RunResult[], previous: RunResult[]): boolean {
  const byKey = new Map<string, RunStats>();
  for (const r of previous) byKey.set(`${r.cfg.bot}|${r.cfg.pick}|${r.cfg.god}|${r.cfg.seed}`, r.stats);
  if (current.length === 0) return false;
  for (const r of current) {
    const k = `${r.cfg.bot}|${r.cfg.pick}|${r.cfg.god}|${r.cfg.seed}`;
    const prev = byKey.get(k);
    if (!prev || JSON.stringify(prev) !== JSON.stringify(r.stats)) return false;
  }
  return true;
}
