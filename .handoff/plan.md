# Emberswarm: music and sound effects with Toneweft

## Goal

Give Emberswarm (a dark gothic bullet heaven; read `AGENTS.md` first, especially "Audio pipeline
(Toneweft)", "Musical direction" and "Loudness") music and sound effects, reusing Emberfall's
Toneweft engine setup, songs and sounds:

1. Install Toneweft pinned to commit `06a405d8c6d535ea872e3282c471bf65c2c568e0`, and copy its agent skill.
2. An audio engine (`src/audio/audio.ts`) adapted from Emberfall's, with the same bus structure and
   gains, so Emberfall's measured loudness carries over.
3. Music: `ashen` plays during a run; its `layer=boss` tracks fade in when the Molten Warden rises;
   `menu` plays on the death and victory screens.
4. Sound effects in `sfx/emberswarm.sfx`: Emberfall sounds that fit, plus new ones for swarm
   combat, telegraphs and pickups, driven by the sim's per-frame events.
5. Sound and music toggles (saved), a pause button for touch, and a browser audio check.

Reference files from Emberfall are in `.handoff/ref/` (read-only inputs, not part of the build):
`emberfall-audio.ts`, `emberfall-music.ts`, `emberfall.sfx`, `emberfall-CUES.md`. The songs are
already in `music/` (unchanged copies of Emberfall's).

## Files to touch

- `package.json`, `package-lock.json` — add `toneweft` dependency; scripts `check:sfx`, `check:audio`.
- `tsconfig.json` — add `"vite/client"` to `compilerOptions.types` (for `?raw` imports).
- `.claude/skills/toneweft/` — new: copy of `node_modules/toneweft/skills/toneweft/`.
- `src/audio/audio.ts` — new: the audio engine.
- `src/audio/music.ts` — new: song texts, loops, per-theme gain.
- `src/audio/sfx-router.ts` — new: maps sim events and state changes to sounds and music.
- `sfx/emberswarm.sfx` — new: all sound definitions.
- `music/CUES.md` — new: Emberswarm cue sheet.
- `src/sim/world.ts` — add one event counter (`telegraphs`) only.
- `src/main.ts` — create the audio engine, unlock on first gesture, call the router each frame,
  pause button, debug hook.
- `src/ui/hud.ts`, `index.html`, `src/style.css` — pause button, sound/music toggles in the pause
  overlay, click/select sounds.
- `tools/audio-check.mjs` — new browser check.
- `AGENTS.md` — update the "Project layout" section and its command list only.

## Steps

### 0. Setup
1. `npm ci`.
2. `npm install --save-exact "github:Old-GenS/toneweft#06a405d8c6d535ea872e3282c471bf65c2c568e0"`.
   `package.json` must end up with
   `"toneweft": "github:Old-GenS/toneweft#06a405d8c6d535ea872e3282c471bf65c2c568e0"` in `dependencies`.
3. Copy `node_modules/toneweft/skills/toneweft/` to `.claude/skills/toneweft/` (whole folder).
   Read `.claude/skills/toneweft/SKILL.md`, `node_modules/toneweft/docs/sfx-format.md` and
   `node_modules/toneweft/docs/song-format.md` before writing any sound. Do not edit
   `node_modules/toneweft`.
4. Read `.handoff/ref/emberfall-audio.ts`, `.handoff/ref/emberfall-music.ts`,
   `.handoff/ref/emberfall.sfx`, `src/main.ts`, `src/ui/hud.ts`, `src/sim/world.ts` (`SimEvents`,
   `clearEvents`, `addHazard`).

### 1. Sim event (`src/sim/world.ts`)
Add `telegraphs: number` to `SimEvents` (reset in `clearEvents`). In `addHazard`, when a hazard is
actually created **and its `damage > 0`**, increment `events.telegraphs`. No other sim change.

### 2. Audio engine (`src/audio/audio.ts`, `src/audio/music.ts`)
Port `.handoff/ref/emberfall-audio.ts` with these exact differences and nothing else changed in the
signal chain (master gain 0.9 → compressor −18/20/6/0.004/0.25; music bus 0.22 × level; sfx bus
0.55 × level; convolver reverb 2.8 s decay 2.2 at 0.5; Toneweft `Engine` into a trim gain of
`TONEWEFT_TRIM = 1.64` × `10^(THEME_GAIN_DB/20)`, `masterChain: false`; `Sfx` into the sfx bus with
the sfx reverb send):
- `ThemeId = 'menu' | 'ashen'`. `music.ts` imports `../../music/menu.song?raw` and
  `../../music/ashen.song?raw` only, with `THEME_LOOPS = { menu: { fromBar: 5, toBar: 32 }, ashen:
  { fromBar: 1, toBar: 48 } }` and `THEME_GAIN_DB = { menu: -3.5, ashen: -5 }` (Emberfall's measured
  values; do not change them).
- SFX text from `../../sfx/emberswarm.sfx?raw`.
- `setBossLayer(on: boolean)`: `tw.setLayerVolume('boss', on ? 1 : 0, 1.5)` (fade 1.5 s).
- `playMusic(theme, boss = false)` as in Emberfall (`intensity` renamed `boss`).
- `setMusicOn(on)`, `setSfxOn(on)`: level 1 or 0 using the existing `setMusicLevel`/`setSfxLevel`
  curves. No sliders.
- Debug counters (always on, cheap): `counts: Record<string, number>` incremented in `sfx(name)`
  when a sound is actually passed to `fx.play`, plus getters `state` (AudioContext state or
  `'none'`), `theme` (current theme or `null`), `bossLayer` (boolean last requested).
- Expose on `window.__audio` when the URL has `?audiodebug` or `?debug`.

### 3. Sounds (`sfx/emberswarm.sfx`)
Start the file with a header comment like Emberfall's (voice: D minor, bells, low registers,
cathedral reverb on magic and stingers, dry combat hits). Copy these Emberfall sounds **unchanged**
from `.handoff/ref/emberfall.sfx`: `hit`, `boss`, `victory`, `defeat`, `levelup`, `click`, `back`,
`select`. Then write these new sounds (lengths are targets ±30%; loudness is the `loudness` column
of `npx toneweft sfx`):

| name | heard when | character | length | limit |
|---|---|---|---|---|
| `bolt` | Ember Bolt fires (often, all run) | soft breathy flame flick, no pitch sweep above 600 Hz | 0.15 s | voices=2 gap=0.07 |
| `kill` | an enemy dies (many per second) | short low thud + dry ash crumble noise | 0.2 s | voices=3 gap=0.05 |
| `ember` | XP ember picked up | tiny high bell tick on D5/F5/A5-ish pitch, `vary pitch=6` | 0.1 s | voices=3 gap=0.04 |
| `hurt` | player takes damage | dull body impact + low sawtooth drop | 0.25 s | voices=1 gap=0.2 |
| `nova` | Ash Nova pulses | low whoomp + rising breathy noise sweep, verb 0.3 | 0.4 s | voices=1 |
| `explode` | pyre explosion | punchy lowpassed noise burst + low sine drop | 0.3 s | voices=3 gap=0.05 |
| `spit` | an imp or the boss fires a fireball | short wet hiss | 0.15 s | voices=2 gap=0.08 |
| `telegraph` | a damaging boss hazard appears | single bell toll: sine on D4 plus partials ×2.76 and ×5.4, verb 0.5 | 0.8 s | voices=1 gap=0.3 |
| `slam` | a damaging hazard lands | heavy low impact with rubble noise | 0.5 s | voices=2 gap=0.1 |
| `toll` | banners `They close in`, `An elite stirs`, `The ground grows hot` | deep double bell toll (D3 then A2 region), verb 0.6 | 1.5 s | voices=1 |
| `chest` | chest picked up | D minor bell chord shimmer (D4 F4 A4), verb 0.5 | 0.8 s | voices=1 |

Loudness targets (from the `npx toneweft sfx` table): `bolt` ≤ `hit` − 4 dB; `ember` ≤ −34;
`kill` ≤ `hit`; `hurt` ≥ `hit`; `telegraph` ≥ `hit` − 1; no sound flagged `clip` or `spam-clip`.

### 4. Router (`src/audio/sfx-router.ts`)
`export class SfxRouter { constructor(audio) ; update(world: World): void ; reset(): void }`, called
once per rendered frame in `main.ts` **after the sim steps and before `world.clearEvents()`**. At
most one play per sound name per call. Mapping:
- `events.shots > 0` → `bolt`; `events.hits.length > 0` → `hit`; `events.kills.length > 0` → `kill`;
  `events.gemsPicked > 0` → `ember`; `events.playerHurt > 0` → `hurt`; `events.novas.length > 0` →
  `nova`; `events.explosions.length > 0` → `explode`; `events.enemyShots > 0` → `spit`;
  `events.telegraphs > 0` → `telegraph`; `events.hazardHits.length > 0` → `slam` (hazard hits
  include warning-only hazards; play `slam` anyway); `events.chests > 0` → `chest`;
  `events.levelUps > 0` → `levelup`.
- `events.banners`: `The Molten Warden rises` → `boss` + `audio.setBossLayer(true)`; any other
  banner → `toll`.
- State transitions (remember the previous `world.state` and `world` object): becomes `dead` →
  `defeat` + `playMusic('menu')`; becomes `won` → `victory` + `playMusic('menu')`; a new `World`
  object (restart) → `playMusic('ashen', false)`. On the first `update` call, `playMusic('ashen')`.

### 5. Main, HUD, pause (`src/main.ts`, `src/ui/hud.ts`, `index.html`, `src/style.css`)
- `main.ts`: create the engine and router. Unlock: on the first `pointerdown`, `touchend` or
  `keydown` anywhere, `await audio.init()` (it resumes a suspended context; iOS needs this inside
  the gesture). Call `router.update(world)` each frame as in Step 4.
- Card choose (click or 1–3) → `select`. Pause, resume, restart buttons → `click`.
- Pause button `#pause-btn` (a ❚❚ glyph, 40×40 px touch target) at the right end of the HUD row
  under the level/kills text; toggles pause like Esc/P. Hidden while not `playing`.
- Pause overlay gets two toggle buttons, `#toggle-music` (`Music: On/Off`) and `#toggle-sfx`
  (`Sound: On/Off`). Save `{ music: boolean, sfx: boolean }` in `localStorage['emberswarm.audio']`
  (read and write inside `try/catch`; default both on) and apply on boot.

### 6. Cue sheet (`music/CUES.md`)
Short table in Emberfall's style (see `.handoff/ref/emberfall-CUES.md`): `ashen` = the run, boss
layer = the Molten Warden (from 10:00); `menu` = death and victory screens. List the five unused
songs (`map`, `whisper`, `frost`, `sanctum`, `throne`) as reserved for later realms, with their
Emberfall cue descriptions. State that levels reuse Emberfall's measured `THEME_GAIN_DB` and
`TONEWEFT_TRIM` (music base layer −38.5 LUFS on the music bus, combat SFX about −36.6 LUFS).

### 7. Browser check (`tools/audio-check.mjs`, script `"check:audio": "npm run build && node tools/audio-check.mjs"`)
Serve `dist/` and launch Chromium exactly like `tools/perf-check.mjs` (same static server, same
loopback probe and `file://` fallback, same `CHROME` lookup), adding the launch flag
`--autoplay-policy=no-user-gesture-required`. One page, 1280×720, URL `?debug=1&seed=1&bot=1&god=1`.
Click the canvas once (unlock), then:
1. after 15 s: `__audio.state === 'running'`, `__audio.theme === 'ashen'`, and `__audio.counts` has
   `bolt`, `hit`, `kill`, `ember` each ≥ 1. Print `ok   run sounds` or `FAIL run sounds: <counts>`.
2. Record total plays over the next 5 s: ≤ 300 (`ok   rate` / `FAIL rate: <n>`).
3. Call `__game.boss()` (it spawns the boss directly, with no banner), wait 6 s:
   `counts.telegraph ≥ 1` and `counts.slam ≥ 1` (`ok   boss sounds` / `FAIL boss sounds: <counts>`).
4. Set `__game.world.invulnerable = false` and `__game.world.hp = 0`, wait 1 s:
   `__audio.theme === 'menu'` and `counts.defeat === 1` (`ok   defeat`).
5. No page errors or console errors (`ok   no errors`).
Exit 1 if any check failed. Print `__audio.counts` as one JSON line at the end.

### 8. `package.json` scripts
Add `"check:sfx": "toneweft check sfx && toneweft sfx sfx/emberswarm.sfx"` and `check:audio`
(Step 7). Leave `test` as is.

### 9. `AGENTS.md`
Update "Project layout" and the command list for `src/audio/`, `sfx/`, `music/`, `?audiodebug`,
`check:sfx`, `check:audio`. Do not edit other sections.

## Acceptance

1. `npm ci` exits 0.
2. `grep -c '"toneweft": "github:Old-GenS/toneweft#06a405d8c6d535ea872e3282c471bf65c2c568e0"' package.json` prints `1`.
3. `test -f .claude/skills/toneweft/SKILL.md` exits 0.
4. `npx toneweft check sfx` exits 0 and reports `0 parse errors`.
5. `npx toneweft sfx sfx/emberswarm.sfx` exits 0; its table lists all 19 sounds from Step 3 and meets
   the loudness targets in Step 3. If this command fails only because its browser cannot reach its
   own local server (a VM network limit, not a sound problem), say so in the report and continue.
6. `npm run build` exits 0.
7. `npm test` exits 0 (sim + mechanics unchanged).
8. `npm run check:audio` exits 0 and prints 5 lines starting with `ok   `.
9. `git status --porcelain` lists only files from **Files to touch** (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to (the clone is discarded), but
  list every such file in the report under "outside the plan", one line each with why.
- Installing dependencies and temp files outside the repo are fine. The only new npm dependency is
  `toneweft` at the pinned commit.
- The only checks to run are the **Acceptance** commands; don't write or run extra end-to-end
  tests, and don't run scripts against servers the plan doesn't set up. If something outside
  Acceptance fails, note it in the report and finish.
- Do not edit `music/*.song`, `node_modules/toneweft`, or anything in `.handoff/ref/`.
- The sim (`src/sim/`, `src/content/`) stays free of audio, DOM and `Math.random`; Step 1's counter
  is the only sim change. Sim behaviour and determinism must not change.
- Musical direction (owner-approved): dark gothic, D minor/modal, bells, low registers, breathy
  noise, cathedral reverb on magic and stingers, dry combat hits; no bright major resolutions.
- Do not change `TONEWEFT_TRIM`, `THEME_GAIN_DB`, bus gains or the compressor settings.

## Out of scope

New songs or song edits, volume sliders, LUFS measurement tooling, audio for future realms,
gameplay or balance changes, art, PWA, changes to `.github/`.

## If blocked

If a step is impossible as written (e.g. a Toneweft API differs from Emberfall's usage at the
pinned commit, or headless Chromium cannot start an AudioContext), do the rest, leave that piece
out or failing, and explain in `.handoff/report.md` exactly what blocked it and what you would need.
