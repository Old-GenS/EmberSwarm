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
import { connect } from 'node:net';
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
const REALM = arg('realm', null); // append ?realm=ID to the page URL
const REALM_PARAM = REALM ? `&realm=${encodeURIComponent(REALM)}` : '';
const MAX_CPU50 = Number(arg('max-cpu50', 10)); // fail a stress scenario whose cpu p50 exceeds this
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
const port = server.address().port;
// Some microVM sandboxes block loopback TCP. Fall back to the same built files over
// file:// (Chromium is launched with file access) so the scenarios still run.
const loopback = await new Promise((resolve) => {
  const s = connect({ port, host: '127.0.0.1' });
  const done = (ok) => {
    s.destroy();
    resolve(ok);
  };
  s.on('connect', () => done(true));
  s.on('error', () => done(false));
  setTimeout(() => done(false), 500).unref();
});
const base = loopback ? `http://127.0.0.1:${port}/` : `file://${DIST}index.html`;

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--allow-file-access-from-files'],
});
let failed = false;
const errors = [];

async function scenario(name, viewport, opts = {}) {
  if (ONLY && !name.startsWith(ONLY)) return;
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: !!opts.touch, isMobile: !!opts.touch });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
  await page.goto(`${base}?debug=1&seed=1${REALM_PARAM}${opts.hero ? `&hero=${opts.hero}` : ''}${opts.god ? '&god=1' : ''}${opts.bot ? '&bot=1' : ''}${opts.dmg ? `&dmg=${opts.dmg}` : ''}`);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 20000 });
  if (CSS) await page.addStyleTag({ content: CSS });
  if (opts.stress) await page.evaluate((n) => window.__game.stress(n), ENEMIES);
  if (opts.stress) {
    await page.evaluate((warden) => {
      const g = window.__game;
      for (const [id, ranks] of [
        ['ember-bolt', 5],
        ['cinder-orbit', 5],
        ['ash-nova', 5],
        ['forked-flame', 3],
        ['kindled-wounds', 3],
        ['wheel-of-cinders', 1],
        ['funeral-pyre', 1],
        ['splinter', 3],
        ['pyre', 3],
        ['cascading-ruin', 1],
        ['ember-lance', 5],
        ['brimstone-bell', 5],
        ['ashen-echo', 3],
        ['cinderfall', 3],
        ['long-fuse', 3],
        ['last-rite', 1],
        ['dawn-lance', 1],
      ]) {
        g.grant(id, ranks);
      }
      if (warden) {
        g.grant('sunsteel-cleave', 5);
        g.grant('sun-ward', 3);
      }
    }, !!opts.warden);
  }
  if (opts.boss) await page.evaluate(() => window.__game.boss());
  // Headless frames are slow: a 1 s warm is only a few frames and still inside JIT
  // warm-up. Give every scenario 2.5 s so the gate measures steady state.
  await page.waitForTimeout(opts.warm ?? 2500);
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
  if (opts.stress && stats.cpu50 > MAX_CPU50) {
    console.error(`FAIL ${name}: cpu p50 ${stats.cpu50.toFixed(2)} ms > ${MAX_CPU50} ms`);
    failed = true;
  }
  if (SHOTS) {
    await mkdir(SHOTS, { recursive: true });
    await page.screenshot({ path: join(SHOTS, `${name}.png`) });
  }
  await ctx.close();
  return stats;
}


// Game-speed flag: the same 5 s of wall time must advance the sim much further
// with ?speed=8.  Measured separately because it needs a page reload.
async function speedScenario() {
  const name = 'desktop-speed';
  if (ONLY && !name.startsWith(ONLY)) return;
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
  const timeAfter = async (extra) => {
    await page.goto(`${base}?debug=1&seed=1${REALM_PARAM}&bot=1&god=1${extra}`);
    await page.waitForFunction(() => !!window.__game, null, { timeout: 20000 });
    await page.waitForTimeout(5000);
    return page.evaluate(() => window.__game.world.time);
  };
  const t1 = await timeAfter('');
  const t8 = await timeAfter('&speed=8');
  console.log(`${name.padEnd(22)} t1 ${t1.toFixed(1)} s  t8 ${t8.toFixed(1)} s  ratio ${(t8 / Math.max(t1, 0.001)).toFixed(2)}`);
  if (t8 < 2 * t1) {
    console.error(`FAIL ${name}: t8 ${t8.toFixed(1)} s < 2 × t1 ${t1.toFixed(1)} s`);
    failed = true;
  }
  await ctx.close();
}

try {
  await scenario('desktop-bot', { width: 1280, height: 720 }, { bot: true, warm: 4000 });
  await scenario(`desktop-stress-${ENEMIES}`, { width: 1280, height: 720 }, { stress: true });
  await scenario('desktop-stress-dmg', { width: 1280, height: 720 }, { stress: true, dmg: 'all' });
  await scenario(`phone-stress-${ENEMIES}`, { width: 390, height: 844 }, { stress: true, touch: true });
  await scenario('desktop-boss', { width: 1280, height: 720 }, { boss: true, warm: 2500 });
  await scenario('desktop-warden', { width: 1280, height: 720 }, { stress: true, hero: 'warden', god: true, bot: true, warden: true });
  await speedScenario();
} finally {
  await browser.close();
  server.close();
}
if (errors.length) {
  console.error('FAIL page errors:\n  ' + errors.join('\n  '));
  failed = true;
}
process.exit(failed ? 1 : 0);
