import './style.css';
import { audio } from './audio/audio';
import { SfxRouter } from './audio/sfx-router';
import { HEROES } from './content/defs';
import { InputController } from './input/input';
import { Renderer } from './render/renderer';
import { botInput, chestPick, pickBy } from './sim/bot';
import { applyUpgrade } from './sim/upgrades';
import { spawnBoss } from './sim/boss';
import { STEP, World } from './sim/world';
import { Hud } from './ui/hud';

const params = new URLSearchParams(location.search);
const DEBUG = params.has('debug');
const HERO = 'pyromancer';
const parsedSpeed = Number(params.get('speed'));
let speed = Number.isInteger(parsedSpeed) && parsedSpeed >= 1 && parsedSpeed <= 16 ? parsedSpeed : 1;

async function boot(): Promise<void> {
  const root = document.getElementById('game')!;
  const renderer = new Renderer();
  await renderer.init(root, HEROES[HERO].sprite, HEROES[HERO].height);
  document.getElementById('loading')?.remove();

  const input = new InputController(renderer.app.canvas);
  let seed = Number(params.get('seed')) || (Date.now() % 1e9);
  let world = newWorld(seed);
  let paused = false;
  let acc = 0;
  let autopick = params.has('bot');
  if (params.has('bot')) input.override = () => botInput(world);

  function newWorld(s: number): World {
    const w = new World(s, HERO);
    w.invulnerable = params.has('god');
    return w;
  }

  const router = new SfxRouter(audio);
  const hud = new Hud(
    (i) => world.choose(i),
    (i) => world.banish(i),
    () => world.reroll(),
    () => world.skip(),
    (i) => world.takeRelic(i),
    () => world.takeChestLevel(),
    () => {
      seed = (seed * 16807) % 2147483647 || 1;
      world = newWorld(seed);
      input.reset();
      acc = 0;
    },
    () => (paused = false),
    () => {
      if (world.state === 'playing') paused = !paused;
    },
  );

  // The first real gesture unlocks AudioContext (iOS requires this inside the gesture).
  const unlock = () => {
    audio.init().catch((err) => console.error(err));
  };
  for (const event of ['pointerdown', 'touchend', 'keydown'] as const) {
    window.addEventListener(event, unlock, { once: true, capture: true });
  }

  window.addEventListener('keydown', (e) => {
    if ((e.code === 'Escape' || e.code === 'KeyP') && world.state === 'playing') paused = !paused;
    if (!DEBUG) return;
    if (e.code === 'BracketLeft') speed = Math.max(1, Math.floor(speed / 2));
    else if (e.code === 'BracketRight') speed = Math.min(16, speed * 2);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && world.state === 'playing') paused = true;
  });

  const cpuMs: number[] = []; // debug: JS time per frame spent in sim + sprite updates
  renderer.app.ticker.add((ticker) => {
    const t0 = performance.now();
    const dt = Math.min(ticker.deltaMS / 1000, 0.1);
    if (!paused) {
      acc += dt * speed;
      let steps = 0;
      const cap = 5 * speed;
      while (acc >= STEP && steps < cap) {
        if (autopick && world.state === 'chest') chestPick(world);
        if (autopick && world.state === 'levelup') world.choose(pickBy('focused', world));
        world.step(input.read());
        acc -= STEP;
        steps++;
      }
      if (steps === cap) acc = 0; // fell behind: drop time rather than spiral
    }
    router.update(world);
    renderer.render(world, paused ? 0 : dt);
    hud.update(world, paused, speed);
    world.clearEvents();
    if (DEBUG) {
      cpuMs.push(performance.now() - t0);
      if (cpuMs.length > 600) cpuMs.shift();
    }
  });

  if (DEBUG) {
    // Debug hook for browser checks (tools/perf-check.mjs) and the console.
    (window as unknown as { __game: unknown }).__game = {
      get world() {
        return world;
      },
      renderer,
      input,
      cpuMs,
      /** Fill the screen with n enemies around the player and make the hero invulnerable. */
      stress(n: number, hpMul = 50) {
        world.invulnerable = true;
        autopick = true;
        for (let k = 0; k < n; k++) {
          const a = (k / n) * Math.PI * 2 * 7.3;
          const d = 60 + ((k * 37) % 420);
          world.spawnEnemy(k % 10 === 0 ? 2 : k % 3 === 1 ? 1 : 0, hpMul, world.px + Math.cos(a) * d, world.py + Math.sin(a) * d);
        }
      },
      bot(on = true) {
        input.override = on ? () => botInput(world) : null;
        autopick = on;
      },
      /** Grant ranks of an upgrade by id (debug/tests). */
      grant(id: string, ranks = 1) {
        for (let k = 0; k < ranks; k++) applyUpgrade(world, id);
      },
      /** Close the director, hand over the boss build, and spawn the Warden 250 right. */
      boss() {
        world.directorEnabled = false;
        for (const [id, ranks] of [
          ['ember-bolt', 5],
          ['cinder-orbit', 5],
          ['ash-nova', 5],
          ['forked-flame', 3],
          ['kindled-wounds', 3],
          ['wheel-of-cinders', 1],
          ['funeral-pyre', 1],
        ] as [string, number][]) {
          for (let k = 0; k < ranks; k++) applyUpgrade(world, id);
        }
        spawnBoss(world, world.px + 250, world.py);
      },
    };
  }
}

boot().catch((err) => {
  console.error(err);
  const el = document.getElementById('loading');
  if (el) el.textContent = `Failed to start: ${err?.message ?? err}`;
});
