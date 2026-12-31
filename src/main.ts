import './style.css';
import { audio } from './audio/audio';
import { SfxRouter } from './audio/sfx-router';
import { HEROES } from './content/defs';
import { realmById } from './content/realms';
import { InputController } from './input/input';
import { Renderer } from './render/renderer';
import { BOTS, botInput, chestPick, pickBy } from './sim/bot';
import { applyUpgrade } from './sim/upgrades';
import { spawnBoss } from './sim/boss';
import { STEP, World } from './sim/world';
import {
  Hud,
  readDevMode,
  readDevOptions,
  readSavedDamageMode,
  readSavedHero,
  readSavedPacts,
  readSavedRealm,
  recordRealmCleared,
  writeDevMode,
  type DamageMode,
} from './ui/hud';

const params = new URLSearchParams(location.search);
const devParam = params.get('dev');
if (devParam === '1' || devParam === '0') writeDevMode(devParam === '1');
const DEBUG = params.has('debug');
const SKIP_START = DEBUG || params.has('bot') || params.has('god') || params.has('seed');
const urlHero = params.get('hero');
let hero = urlHero && HEROES[urlHero] ? urlHero : readSavedHero();
const urlRealm = params.get('realm');
let realm = realmById(urlRealm ?? readSavedRealm());
const realmLocksIgnored = urlRealm !== null;
const urlDamage = params.get('dmg');
const damageMode: DamageMode = urlDamage === 'off' || urlDamage === 'big' || urlDamage === 'all' ? urlDamage : readSavedDamageMode();
const parsedSpeed = Number(params.get('speed'));
let speed = Number.isInteger(parsedSpeed) && parsedSpeed >= 1 && parsedSpeed <= 16 ? parsedSpeed : 1;

async function boot(): Promise<void> {
  const root = document.getElementById('game')!;
  const renderer = new Renderer();
  await renderer.init(root, HEROES[hero], realm);
  renderer.setDamageMode(damageMode);
  document.getElementById('loading')?.remove();

  const input = new InputController(renderer.app.canvas);
  let seed = Number(params.get('seed')) || (Date.now() % 1e9);
  let pacts = SKIP_START ? [] : readSavedPacts();
  let started = SKIP_START;
  let running = SKIP_START;
  let wonRecorded = false;
  let world = newWorld(seed);
  let paused = false;
  let acc = 0;
  let autopick = params.has('bot');
  if (params.has('bot')) input.override = () => botInput(world);

  function nextSeed(s: number): number {
    return (s * 16807) % 2147483647 || 1;
  }

  /** Dev mode only: true while a fast-forward runs; the game loop does not step the player meanwhile. */
  let devBusy = false;

  /**
   * Dev mode only: run the sim with the skilled bot until `until` seconds, in slices so the page
   * keeps drawing and shows progress. Stops early if a new run replaces `w`.
   */
  async function fastForward(w: World, until: number): Promise<void> {
    w.invulnerable = true;
    let guard = 0;
    const done = (): boolean => w.time >= until || w.state === 'dead' || w.state === 'won';
    while (!done() && guard < 100000) {
      for (let k = 0; k < 900 && !done(); k++, guard++) {
        if (w.state === 'chest') chestPick(w);
        else if (w.state === 'levelup') w.choose(pickBy('focused', w));
        w.step(BOTS.skilled(w));
      }
      w.clearEvents();
      const m = Math.floor(w.time / 60);
      const sec = Math.floor(w.time % 60).toString().padStart(2, '0');
      hud.showDevStatus(`Fast-forwarding… ${m}:${sec}`);
      await new Promise((resolve) => setTimeout(resolve, 0));
      if (world !== w) return;
    }
  }

  /** Apply the start-screen dev choices to a new run; a no-op when dev mode is off. */
  async function applyDevStart(w: World): Promise<void> {
    if (!readDevMode()) return;
    const opts = readDevOptions();
    if (opts.startAt > 0) {
      devBusy = true;
      try {
        await fastForward(w, opts.startAt);
      } finally {
        devBusy = false;
        hud.showDevStatus('');
      }
      if (world !== w) return;
    }
    if (w.level < opts.startLevel) w.devGrantLevels(opts.startLevel - w.level);
    w.invulnerable = params.has('god') || opts.god;
    w.clearEvents();
    acc = 0;
  }

  function newWorld(s: number): World {
    const w = new World(s, hero, pacts, realm.id);
    w.invulnerable = params.has('god') || (readDevMode() && readDevOptions().god);
    return w;
  }

  const router = new SfxRouter(audio, (w, x, y) => renderer.isOnScreen(w, x, y));
  let hud: Hud;
  hud = new Hud(
    (i) => world.choose(i),
    (i) => world.banish(i),
    () => world.reroll(),
    () => world.skip(),
    (i) => world.takeRelic(i),
    () => world.takeChestLevel(),
    () => {
      seed = nextSeed(seed);
      wonRecorded = false;
      world = newWorld(seed);
      void applyDevStart(world);
      input.reset();
      acc = 0;
      paused = false;
      running = true;
    },
    () => (paused = false),
    () => {
      if (running && world.state === 'playing') paused = !paused;
    },
    () => {
      pacts = hud.selectedPactIds();
      const chosen = hud.selectedHeroId();
      if (chosen !== hero) {
        hero = chosen;
        renderer.setHero(HEROES[hero]);
      }
      const chosenRealm = hud.selectedRealmId();
      if (chosenRealm !== realm.id) {
        realm = realmById(chosenRealm);
        void renderer.setRealm(realm);
      }
      if (started) seed = nextSeed(seed);
      started = true;
      wonRecorded = false;
      world = newWorld(seed);
      void applyDevStart(world);
      input.reset();
      acc = 0;
      paused = false;
      running = true;
    },
    () => {
      running = false;
      paused = false;
      hud.showStartScreen();
    },
    hero,
    realm.id,
    realmLocksIgnored,
    (mode) => renderer.setDamageMode(mode),
    damageMode,
    () => (speed = speed === 1 ? 2 : speed === 2 ? 4 : 1),
  );
  if (!SKIP_START) hud.showStartScreen();

  // The first real gesture unlocks AudioContext (iOS requires this inside the gesture).
  const unlock = () => {
    audio.init().catch((err) => console.error(err));
  };
  for (const event of ['pointerdown', 'touchend', 'keydown'] as const) {
    window.addEventListener(event, unlock, { once: true, capture: true });
  }

  window.addEventListener('keydown', (e) => {
    if (e.code === 'Tab' || e.code === 'KeyI') {
      if (running) e.preventDefault();
    }
    if (
      (e.code === 'Escape' || e.code === 'KeyP' || e.code === 'Tab' || e.code === 'KeyI') &&
      running &&
      world.state === 'playing'
    ) {
      paused = !paused;
    }
    if (!DEBUG) return;
    if (e.code === 'BracketLeft') speed = Math.max(1, Math.floor(speed / 2));
    else if (e.code === 'BracketRight') speed = Math.min(16, speed * 2);
  });
  // A hidden tab costs nothing: pause the run, stop rendering and suspend audio synthesis, so other
  // tabs (videos) are not slowed down; everything resumes when the tab is visible again.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (running && world.state === 'playing') paused = true;
      renderer.app.ticker.stop();
      void audio.suspend();
    } else {
      renderer.app.ticker.start();
      void audio.resume();
    }
  });
  // 60 fps is plenty; without a cap the game renders at the monitor rate (e.g. 144 Hz), more than
  // twice the work for no visible gain.
  renderer.app.ticker.maxFPS = 60;
  /** Frames a second while nothing moves: paused, or on a menu or a choice. Drawing those at 60 only made heat. */
  const STILL_FPS = 20;

  const cpuMs: number[] = []; // debug: JS time per frame spent in sim + sprite updates
  renderer.app.ticker.add((ticker) => {
    const t0 = performance.now();
    const dt = Math.min(ticker.deltaMS / 1000, 0.1);
    if (!paused && running && !devBusy) {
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
    if (world.state === 'won' && !wonRecorded) {
      wonRecorded = true;
      recordRealmCleared(world.realm.id);
    }
    const fps = paused || !running || world.state !== 'playing' ? STILL_FPS : 60;
    if (ticker.maxFPS !== fps) ticker.maxFPS = fps;
    router.update(world, running);
    renderer.render(world, paused || !running ? 0 : dt);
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
        world.events.banners.push(world.realm.bossBanner);
      },
    };
  }
}

boot().catch((err) => {
  console.error(err);
  const el = document.getElementById('loading');
  if (el) el.textContent = `Failed to start: ${err?.message ?? err}`;
});
