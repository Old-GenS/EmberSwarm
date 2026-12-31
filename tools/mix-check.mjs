// Is danger heard over a crowded fight? Plays bot fights through the game's own sound routing, renders each
// group of sounds (src/audio/sound-groups.ts) with Toneweft offline, and prints how loud each sound and group is,
// how many sounds start a second, and how far danger stands out over everything else at that moment, music included.
// Levels are ear-weighted (BS.1770 K) as they leave the game's mixer. Fails when a group is out of its place.
//   npm run check:mix
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { build } from 'esbuild';
import { chromium } from 'playwright-core';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CACHE = `${ROOT}node_modules/.cache/emberswarm/`;
const CHROME = process.env.CHROME_PATH || ['/usr/lib64/chromium-browser/chromium-browser', '/opt/pw-browsers/chromium', '/usr/bin/chromium'].find(existsSync);
const run = promisify(execFile);

// ------------------------------------------------------------- the fights
await build({ entryPoints: [`${ROOT}tools/mix/fights.ts`], bundle: true, platform: 'node', format: 'esm', outfile: `${CACHE}fights.mjs`, logLevel: 'warning' });
const node = async (...args) => JSON.parse((await run(process.execPath, [`${CACHE}fights.mjs`, ...args], { maxBuffer: 1 << 28 })).stdout);
const { count, groups } = await node();
// The fights take half a minute, and only change with the game's code.
const cached = `${CACHE}fights-${createHash('sha256').update(readFileSync(`${CACHE}fights.mjs`)).digest('hex').slice(0, 12)}.json`;
const fights = existsSync(cached) ? JSON.parse(readFileSync(cached, 'utf8')) : [];
let next = fights.length;
await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, async () => {
  while (next < count) {
    const i = next++;
    fights[i] = await node(String(i));
  }
}));
writeFileSync(cached, JSON.stringify(fights));

// ------------------------------------------------------------- the sound of them
const page = await build({
  stdin: {
    contents: `export { Sfx } from './node_modules/toneweft/src/game/sfx.ts';
      export { parseSfx } from './node_modules/toneweft/src/sfx/parse.ts';
      export { kWeighting } from './node_modules/toneweft/tools/browser/k-weighting.mjs';`,
    resolveDir: ROOT,
  },
  bundle: true, write: false, format: 'iife', globalName: 'tw', logLevel: 'warning',
});
const song = readFileSync(`${ROOT}public/music/ashen.loop.base.mp3`);
const server = createServer((req, res) => {
  if (req.url === '/song.mp3') res.end(song);
  else res.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html>');
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--no-sandbox'] });
let result;
try {
  const tab = await browser.newPage();
  await tab.goto(`http://127.0.0.1:${server.address().port}/`);
  await tab.addScriptTag({ content: page.outputFiles[0].text });
  result = await tab.evaluate(renderFights, { text: readFileSync(`${ROOT}public/sounds.sfx`, 'utf8'), fights, groups });
} finally {
  await browser.close();
  server.close();
}

/** Runs in the page. Powers are per 50 ms slot. */
async function renderFights({ text, fights, groups }) {
  const RATE = 44100;
  const SLOT = RATE / 20;
  // GameAudio's own bus levels, and this game's hall and Ashen gain (src/audio/audio.ts).
  const SFX_BUS = 0.55;
  const MUSIC_BUS = 0.36 * 10 ** (-5 / 20);
  const HALL = 1.6;
  const { Sfx, parseSfx, kWeighting } = window.tw;
  const { bank, ok, errors } = parseSfx(text);
  if (!ok) throw new Error(errors.join('\n'));

  const powersOf = (buffer) => {
    const out = [];
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
    for (let at = 0; at + SLOT <= buffer.length; at += SLOT) {
      let sum = 0;
      for (const data of channels) for (let i = at; i < at + SLOT; i++) sum += data[i] * data[i];
      out.push(sum / SLOT);
    }
    return out;
  };
  const render = async (names, plays, seconds, phone = false) => {
    const ctx = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
    const k = kWeighting(ctx);
    const bus = ctx.createGain();
    bus.gain.value = SFX_BUS;
    bus.connect(k.input);
    let out = k.output;
    // A phone speaker plays next to nothing below 300 Hz.
    if (phone) {
      for (let i = 0; i < 2; i++) {
        const cut = ctx.createBiquadFilter();
        cut.type = 'highpass';
        cut.frequency.value = 300;
        out = out.connect(cut);
      }
    }
    out.connect(ctx.destination);
    const sfx = new Sfx(ctx, { destination: bus, reverbSeconds: HALL });
    await sfx.load({ ...bank, sounds: bank.sounds.filter((s) => names.has(s.name)) });
    const played = plays.filter(([when, name, volume, pitch]) => names.has(name) && sfx.play(name, { when, volume, pitch }));
    return { powers: powersOf(await ctx.startRendering()), played: played.map(([when, name]) => [when, name]) };
  };

  const ctx = new OfflineAudioContext(2, 60 * RATE, RATE);
  const k = kWeighting(ctx);
  const src = ctx.createBufferSource();
  src.buffer = await ctx.decodeAudioData(await (await fetch('/song.mp3')).arrayBuffer());
  src.loop = true;
  const bus = ctx.createGain();
  bus.gain.value = MUSIC_BUS;
  src.connect(bus).connect(k.input);
  k.output.connect(ctx.destination);
  src.start();
  const music = powersOf(await ctx.startRendering());

  const loudest = async (s, phone) => Math.max(...(await render(new Set([s.name]), [[0, s.name, 1, 1]], s.length + 0.5, phone)).powers);
  const single = await Promise.all(bank.sounds.map(async (s) => ({ name: s.name, power: await loudest(s, false), phone: await loudest(s, true) })));
  const kinds = [...new Set(Object.values(groups))];
  const mixes = await Promise.all(fights.map(async (fight) => {
    const stems = {};
    await Promise.all(kinds.map(async (kind) => {
      stems[kind] = await render(new Set(Object.keys(groups).filter((n) => groups[n] === kind)), fight.plays, fight.seconds);
    }));
    return { name: fight.name, enemies: fight.enemies, seconds: fight.seconds, stems };
  }));
  return { music, single, mixes, known: bank.sounds.map((s) => s.name) };
}

// ------------------------------------------------------------- the report
const db = (p) => 10 * Math.log10(p + 1e-12);
const mean = (xs) => xs.reduce((a, b) => a + b, 0) / Math.max(1, xs.length);
const quantile = (xs, q) => [...xs].sort((a, b) => a - b)[Math.floor(q * (xs.length - 1))] ?? NaN;
const f1 = (x) => x.toFixed(1).padStart(6);
const problems = [];

for (const name of result.known) if (!groups[name]) problems.push(`${name} has no group in src/audio/sound-groups.ts`);
for (const name of Object.keys(groups)) if (!result.known.includes(name)) problems.push(`${name} has a group but no sound`);
for (const { plays } of fights) for (const [, name] of plays) if (!result.known.includes(name)) problems.push(`the game plays '${name}', which does not exist`);

const seconds = result.mixes.reduce((a, m) => a + m.seconds, 0);
const counts = {};
for (const m of result.mixes) for (const s of Object.values(m.stems)) for (const [, n] of s.played) counts[n] = (counts[n] ?? 0) + 1;
console.log(`music: ${f1(db(mean(result.music)))} dB\n`);
console.log('sound        group       loudest  on a phone  a minute');
const level = Object.fromEntries(result.single.map((s) => [s.name, db(s.power)]));
for (const s of [...result.single].sort((a, b) => b.power - a.power)) {
  console.log(`${s.name.padEnd(12)} ${(groups[s.name] ?? '?').padEnd(10)} ${f1(level[s.name])}      ${f1(db(s.phone))}    ${f1(((counts[s.name] ?? 0) * 60) / seconds)}`);
}

console.log('\nfight                enemies  sounds/s  danger  reward  attack constant  danger over the rest: median, worst tenth');
const over = {};
for (const m of result.mixes) {
  const s = m.stems;
  const rate = Object.values(s).reduce((a, x) => a + x.played.length, 0) / m.seconds;
  const rest = result.music.map((p, i) => p + ['reward', 'attack', 'constant'].reduce((a, g) => a + (s[g].powers[i] ?? 0), 0));
  const margins = [];
  for (const [when, name] of s.danger.played) {
    const from = Math.floor(when * 20);
    // Cut off by the end of the fight.
    if (when > m.seconds - 0.4) continue;
    const margin = db(Math.max(...s.danger.powers.slice(from, from + 6), 0)) - db(mean(rest.slice(from, from + 6)));
    margins.push(margin);
    (over[name] ??= []).push(margin);
  }
  m.rate = rate;
  const g = (k) => f1(db(mean(s[k].powers)));
  console.log(`${m.name.padEnd(20)} ${String(m.enemies).padStart(7)} ${f1(rate)}    ${g('danger')}  ${g('reward')}  ${g('attack')}  ${g('constant')}   ${f1(quantile(margins, 0.5))} ${f1(quantile(margins, 0.1))}`);
}
console.log('\ndanger over everything else at that moment, all fights');
for (const [name, xs] of Object.entries(over)) console.log(`${name.padEnd(12)} ${String(xs.length).padStart(4)} plays   median ${f1(quantile(xs, 0.5))} dB   worst tenth ${f1(quantile(xs, 0.1))} dB`);
console.log(`\nsounds a second, all fights: ${mean(result.mixes.map((m) => m.rate)).toFixed(1)}`);

// The groups in their places.
const levels = (group) => result.known.filter((n) => groups[n] === group).map((n) => level[n]);
if (Math.max(...levels('attack')) > level.hurt - 8) problems.push('an attack is less than 8 dB under hurt');
if (Math.max(...levels('constant')) > level.hurt - 14) problems.push('a constant sound is less than 14 dB under hurt');
if (Math.max(...levels('attack')) > level.levelup - 3) problems.push('an attack is less than 3 dB under levelup');
if (Math.max(...result.known.map((n) => level[n])) > level.hurt + 0.05) problems.push('something is louder than hurt');
for (const [name, xs] of Object.entries(over)) if (quantile(xs, 0.1) < 3) problems.push(`${name} gets lost in a fight`);

for (const p of new Set(problems)) console.log(`FAIL ${p}`);
process.exit(problems.length > 0 ? 1 : 0);
