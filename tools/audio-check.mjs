// Browser audio check: serves dist/, drives the built game in headless Chromium and verifies
// music/SFX state and play counts through the ?debug=1 audio hook.
//   npm run check:audio            (builds first)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { existsSync } from 'node:fs';
import { connect } from 'node:net';
import { chromium } from 'playwright-core';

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
// file:// (Chromium is launched with file access) so the check still runs.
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
  args: [
    '--no-sandbox',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--allow-file-access-from-files',
    '--autoplay-policy=no-user-gesture-required',
  ],
});
const errors = [];
let failed = false;

const line = (ok, label, detail = '') => {
  if (ok) console.log(`ok   ${label}`);
  else {
    console.log(`FAIL ${label}${detail ? `: ${detail}` : ''}`);
    failed = true;
  }
};
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

try {
  await page.goto(`${base}?debug=1&seed=1&bot=1&god=1`);
  await page.waitForFunction(() => !!window.__game, null, { timeout: 20000 });
  await page.mouse.click(640, 360); // first gesture: unlock AudioContext

  // 1. The run is making the expected everyday sounds. Headless software raster runs the
  // fixed-step sim below real time, so the 15 s minimum can need longer to cover early combat.
  await page.waitForTimeout(15000);
  await page.waitForFunction(() => {
    const a = window.__audio;
    return a?.state === 'running' && a.theme === 'ashen'
      && ['bolt', 'hit', 'kill', 'ember'].every((n) => (a.counts[n] ?? 0) >= 1);
  }, null, { timeout: 60000 }).catch(() => {});
  const run = await page.evaluate(() => ({ state: window.__audio?.state, theme: window.__audio?.theme, counts: window.__audio?.counts ?? {}, time: window.__game.world.time, audioTime: window.__audio?.ctx?.currentTime }));
  const need = ['bolt', 'hit', 'kill', 'ember'];
  line(
    run.state === 'running' && run.theme === 'ashen' && need.every((n) => (run.counts[n] ?? 0) >= 1),
    'run sounds',
    JSON.stringify(run),
  );

  // 2. The mix limits keep the busy combat from stacking hundreds of voices.
  const before = await page.evaluate(() => Object.values(window.__audio?.counts ?? {}).reduce((a, b) => a + b, 0));
  await page.waitForTimeout(5000);
  const after = await page.evaluate(() => Object.values(window.__audio?.counts ?? {}).reduce((a, b) => a + b, 0));
  line(after - before <= 300, 'rate', String(after - before));

  // 3. Boss telegraphs and landings are audible.
  await page.evaluate(() => window.__game.boss());
  await page.waitForTimeout(6000);
  await page.waitForFunction(() => {
    const c = window.__audio?.counts ?? {};
    return (c.telegraph ?? 0) >= 1 && (c['rock-crumble'] ?? 0) >= 1;
  }, null, { timeout: 30000 }).catch(() => {});
  const bossCounts = await page.evaluate(() => window.__audio?.counts ?? {});
  line((bossCounts.telegraph ?? 0) >= 1 && (bossCounts['rock-crumble'] ?? 0) >= 1, 'boss sounds', JSON.stringify({ telegraph: bossCounts.telegraph ?? 0, slam: bossCounts['rock-crumble'] ?? 0 }));

  // 4. Death stingers and the menu theme.
  await page.evaluate(() => {
    window.__game.world.invulnerable = false;
    window.__game.world.hp = 0;
  });
  await page.waitForTimeout(1000);
  const defeated = await page.evaluate(() => ({ theme: window.__audio?.theme, defeat: window.__audio?.counts?.defeat ?? 0 }));
  line(defeated.theme === 'menu' && defeated.defeat === 1, 'defeat', JSON.stringify(defeated));

  line(errors.length === 0, 'no errors', errors.join(' | '));
} catch (e) {
  line(false, 'no errors', String(e?.stack ?? e));
} finally {
  const counts = await page.evaluate(() => window.__audio?.counts ?? {}).catch(() => ({}));
  console.log(JSON.stringify(counts));
  await ctx.close().catch(() => {});
  await browser.close();
  server.close();
}
if (errors.length) failed = true;
process.exit(failed ? 1 : 0);
