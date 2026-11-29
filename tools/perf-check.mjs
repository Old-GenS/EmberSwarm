// Browser perf check: serves dist/, drives the built game in headless Chromium,
// fills the screen with enemies and records rAF frame stats.
//   npm run check:perf            (builds first)
//   node tools/perf-check.mjs --enemies 600 --seconds 6 --shots /tmp/shots
// Headless Chromium here has no GPU (software raster): absolute fps is pessimistic.
// Compare before/after runs and confirm on a real device.
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';

const args = process.argv.slice(2);
const arg = (n, d) => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 ? args[i + 1] : d;
};
const ENEMIES = Number(arg('enemies', 500));
const SECONDS = Number(arg('seconds', 6));
const SHOTS = arg('shots', null);
const CSS = arg('css', null); // ablation: inject CSS, e.g. --css '#game::after{display:none}'
const ONLY = arg('only', null); // run one scenario by name prefix
const CHROME = process.env.CHROME_PATH || ['/usr/lib64/chromium-browser/chromium-browser', '/opt/pw-browsers/chromium', '/usr/bin/chromium'].find(existsSync);

const DIST = new URL('../dist/', import.meta.url).pathname;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
  if (path.endsWith('/')) path += 'index.html';
  try {
    const body = await readFile(join(DIST, path));
    res.writeHead(200, { 'content-type': TYPES[extname(path)] || 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let failed = false;
const errors = [];

async function scenario(name, viewport, opts = {}) {
  if (ONLY && !name.startsWith(ONLY)) return;
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: !!opts.touch, isMobile: !!opts.touch });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
  await page.goto(`${base}?debug=1&seed=1${opts.bot ? '&bot=1' : ''}`);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 20000 });
  if (CSS) await page.addStyleTag({ content: CSS });
  if (opts.stress) await page.evaluate((n) => window.__game.stress(n), ENEMIES);
  await page.waitForTimeout(opts.warm ?? 1000);
  const stats = await page.evaluate(async (seconds) => {
    const frames = [];
    let last = performance.now();
    await new Promise((resolve) => {
      const end = last + seconds * 1000;
      const tick = (now) => {
        frames.push(now - last);
        last = now;
        if (now < end) requestAnimationFrame(tick);
        else resolve();
      };
      requestAnimationFrame(tick);
    });
    const cpu = window.__game.cpuMs.slice(-Math.min(frames.length, window.__game.cpuMs.length)).sort((a, b) => a - b);
    const s = [...frames].sort((a, b) => a - b);
    const q = (p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
    const w = window.__game.world;
    return {
      fps: frames.length / seconds,
      p50: q(0.5),
      p95: q(0.95),
      max: s[s.length - 1],
      over50: frames.filter((f) => f > 50).length,
      cpu50: cpu[Math.floor(cpu.length * 0.5)],
      cpu95: cpu[Math.floor(cpu.length * 0.95)],
      enemies: w.enemyCount,
      bullets: w.bulletCount,
      gems: w.gemCount,
      time: w.time,
      state: w.state,
    };
  }, SECONDS);
  console.log(
    `${name.padEnd(22)} fps ${stats.fps.toFixed(1).padStart(5)}  p50 ${stats.p50.toFixed(1)} ms  p95 ${stats.p95.toFixed(1)} ms  max ${stats.max.toFixed(0)} ms  >50ms ${stats.over50}  | cpu p50 ${stats.cpu50.toFixed(2)} p95 ${stats.cpu95.toFixed(2)} ms | enemies ${stats.enemies} bullets ${stats.bullets} gems ${stats.gems} t=${stats.time.toFixed(1)} ${stats.state}`,
  );
  if (stats.time <= 0) {
    console.error(`FAIL ${name}: sim did not advance`);
    failed = true;
  }
  if (SHOTS) {
    await mkdir(SHOTS, { recursive: true });
    await page.screenshot({ path: join(SHOTS, `${name}.png`) });
  }
  await ctx.close();
  return stats;
}

try {
  await scenario('desktop-bot', { width: 1280, height: 720 }, { bot: true, warm: 4000 });
  await scenario(`desktop-stress-${ENEMIES}`, { width: 1280, height: 720 }, { stress: true });
  await scenario(`phone-stress-${ENEMIES}`, { width: 390, height: 844 }, { stress: true, touch: true });
} finally {
  await browser.close();
  server.close();
}
if (errors.length) {
  console.error('FAIL page errors:\n  ' + errors.join('\n  '));
  failed = true;
}
process.exit(failed ? 1 : 0);
