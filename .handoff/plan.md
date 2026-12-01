# Emberswarm: readability late in a run, and damage numbers

## Goal

Owner feedback: late in a run it gets hard to see what is going on, and they would like damage
numbers without killing performance or adding clutter (read `AGENTS.md` "Decisions" and the
performance rules). Four changes:

1. **Embers merge** into bigger tiers so hundreds of gems become a few dozen.
2. **Danger on top:** enemy shots draw above the player's projectiles and effects.
3. **Effects budget:** when the screen is busy, the player's effects get smaller and fainter.
4. **Damage numbers:** pooled bitmap text, summed per enemy, by default only on elites and the
   boss; a setting chooses Off / Big targets / All.

All numbers are design values: use them exactly.

## Files to touch

- `src/sim/world.ts` — ember merging; a damage event stream.
- `src/render/renderer.ts` (and `bake.ts` only if needed) — ember tiers, layer order, effects
  budget, damage numbers.
- `src/ui/hud.ts`, `index.html`, `src/style.css` — damage-number setting on the pause/Build screen.
- `src/main.ts` — pass the setting to the renderer; `?dmg=off|big|all` URL flag for tests.
- `tools/mechanics-check.ts` — one new scenario (51 total).
- `tools/perf-check.mjs` — a `desktop-stress-dmg` scenario.
- `AGENTS.md` — "Project layout" and command list only.

## Steps

### 0. Setup
`npm ci`. Read `AGENTS.md`, `src/sim/world.ts` (`spawnGem`, `updateGems`, `damageEnemy`, events),
`src/render/renderer.ts` (layers at the `this.world.addChild(...)` call, gems, bullets, enemy
shots, fx pools, novas, slashes), `src/ui/hud.ts`, `src/main.ts`, `tools/mechanics-check.ts`,
`tools/perf-check.mjs`. Record
`npm run balance -- --seed-start 101 --seeds 12 --jobs 3 --out /tmp/before.json`.

### 1. Ember merging (sim, deterministic)
Every 0.5 s of sim time, merge gems that are not being pulled by the magnet: for each live gem in
index order, absorb every later live, unpulled gem within the merge radius into it (sum `gval`,
free the absorbed slot). Merge radius 28 units, or 48 when more than 300 gems are alive. Total
ember value must be preserved exactly. No `w.rng` calls.

### 2. Ember tiers (renderer)
By `gval`: < 5 — the current ember (scale 0.55); 5–24 — gold (`tint 0xffd27a`, scale 0.8);
≥ 25 — white-hot (`tint 0xfff6dc`, scale 1.0, plus a soft additive glow using the bolt orb texture
at scale 1.6, alpha 0.4).

### 3. Danger on top (renderer)
Layer order becomes: shadows, hazards, gems, glows, ghosts, units, player bullets, novas, player fx,
**enemy shots**, screen. Enemy shots additionally get a thin dark outline so they read over bright
effects (bake once: the enemy-shot texture drawn with a 2 px `#1a0406` rim).

### 4. Effects budget (renderer)
Count visible player fx sprites each frame (fire-burst/explosion fx, slashes, novas). When more than
40 are visible, multiply each one's alpha by `40 / visible` and its scale by
`max(0.7, sqrt(40 / visible))`. When more than 150 player bullets are visible, draw bullets at
alpha 0.75. Enemy shots, hazards and telegraphs are never dimmed.

### 5. Damage numbers
- Sim: `events.damage` — flat `[enemySlot, amount]` pushed in `damageEnemy` for every hit
  (cleared with the other events). The sim does not know about the setting.
- Renderer: accumulate damage per enemy slot; every 0.2 s per slot with pending damage, show one
  number at the enemy's position (rounded, at least 1). Pool of 40 `BitmapText` sprites (install one
  bitmap font once at load: Cinzel if available as a web font, else a bold serif; size 14,
  white with a 2 px dark stroke; gold `0xffd27a` for elites and the boss). Each number rises 18
  units and fades over 0.6 s. When the pool is full, recycle the oldest.
- Setting: `Off`, `Big targets` (default; only elites and the boss), `All`. A three-way toggle on
  the pause/Build screen next to Music and Sound, saved in `localStorage['emberswarm.dmg']`
  (try/catch). `?dmg=off|big|all` overrides it for tests.

### 6. Checks
- `tools/mechanics-check.ts`: `gem-merge` — spawn 10 gems of value 1 within 20 units of a point far
  from the player; after 1 s of sim, exactly 1 gem remains there with value 10.
- `tools/perf-check.mjs`: add `desktop-stress-dmg` (1280×720, `?debug=1&seed=1&dmg=all`, the same
  500-enemy stress and full build as `desktop-stress-500`); it is subject to the same `--max-cpu50` gate.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0; `npm run check:mechanics` prints exactly 51 lines starting with `ok   `.
4. `npm run check:perf` exits 0, prints the new `desktop-stress-dmg` line, and its cpu p50 is within
   the 10 ms gate; report it next to `desktop-stress-500`.
5. `npm run check:audio` exits 0.
6. `npm run balance -- --seed-start 101 --seeds 12 --jobs 3 --out /tmp/after.json` exits 0; report
   before and after tables (merging may shift ember pickup slightly; no target required to pass).
7. `git diff --stat` shows only files from **Files to touch** (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to (the clone is discarded), but
  list every such file in the report under "outside the plan", one line each with why.
- Do not add npm dependencies (Pixi's `BitmapText`/`BitmapFont` are already available).
- No changes to tuning, upgrades, enemies, bots, targets or harness logic.
- The sim stays deterministic and DOM-free.
- Performance rules from `AGENTS.md`: pool everything, no per-frame `Text` creation, no filters.
- Before starting any balance or perf run, append one line to `.handoff/progress.log`.
- The only checks to run are the Acceptance commands (plus Step 0's baseline).

## Out of scope

Health bars on regular enemies, crit system, Shadowblade changes (next handoff).

## If blocked

Do the rest, report what blocked it, and stop.
