# Emberswarm: balance harness v2 (issues #2, #3, #4)

## Goal

Build a balance harness that measures the two halves of the fun separately (read `AGENTS.md` first,
especially "Decisions", "Project layout" and "When tuning balance numbers"):

- **Danger:** how long bots of three skill levels survive, and what kills them.
- **Build power:** with the hero invulnerable (god mode), whether each build path keeps up with
  the swarm and how fast it kills the boss.

Plus a `?speed=N` browser flag to watch late game quickly. This plan builds the measuring tools
only. **It changes no game balance.** Targets are reported PASS/FAIL; failing targets are the
expected outcome today and are not to be fixed in this run.

## Files to touch

- `src/sim/world.ts` — three read-only stat counters (Step 1). Nothing else.
- `src/sim/bot.ts` — bot tiers, skilled bot, build-path pick policies (Step 2).
- `tools/balance/cli.ts` — new: entry point, argument parsing, worker pool, console summary.
- `tools/balance/run.ts` — new: one run → `RunStats`.
- `tools/balance/targets.ts` — new: target definitions and evaluation.
- `tools/balance/report.ts` — new: JSON + self-contained HTML report, compare mode.
- `package.json` — script `balance`.
- `.gitignore` — add `balance-report/`.
- `src/main.ts`, `src/ui/hud.ts`, `index.html`, `src/style.css` — `?speed=N` (Step 5).
- `tools/perf-check.mjs` — a `desktop-speed` scenario (Step 5).
- `AGENTS.md` — update "Project layout" and its command list only.

## Steps

### 0. Setup
`npm ci`. Read `AGENTS.md`, `src/sim/world.ts`, `src/sim/bot.ts`, `src/sim/upgrades.ts`,
`src/content/waves.ts`, `tools/sim-check.ts`, `tools/perf-check.mjs`, `src/main.ts`.

### 1. Stat counters (`src/sim/world.ts`)
Add public fields, updated where the sim already does the thing; no behaviour change:
- `spawned = 0` — incremented in `spawnEnemy` on success (all spawns, including rings, elites, boss).
- `damageTaken = 0` — add every hp loss of the player (contact, enemy shot, hazard), after the
  existing iframe/invulnerable checks, i.e. only damage actually applied.
- `lastHurtBy: 'none' | 'contact' | 'shot' | 'hazard' = 'none'` — set at each of those three places.
`npm test` must still pass unchanged (determinism included).

### 2. Bots (`src/sim/bot.ts`)
- Keep `botInput` exactly as is (it is the **kiter**). Export
  `export type BotId = 'still' | 'kiter' | 'skilled'` and
  `export const BOTS: Record<BotId, (w: World) => Input>` = `{ still: () => ({mx:0,my:0}), kiter: botInput, skilled: skilledInput }`.
- `skilledInput(w)`: sample 16 directions (every 22.5°) plus "stand still". For each candidate,
  predict the player position after 0.35 s at full move speed and score it (lower is better):
  - enemies: sum over alive enemies within 260 units of `contactDamage / max(d², 144)` at the
    predicted position, using each enemy's position advanced 0.35 s straight toward the predicted
    player position at its speed;
  - enemy shots: sum of `3 × shotDamage / max(d², 64)` using each shot advanced 0.35 s along its
    velocity;
  - hazards: for each live damaging hazard whose remaining telegraph ≤ 0.9 s, +1000 if the
    predicted position is inside it (circle: d < r + 14; cone: inside range + 14 and arc); for
    warning-only hazards (damage 0), +0;
  - pickups: −0.002 × (1 / (1 + d/100)) toward the nearest gem and −0.01 × same toward the
    nearest chest, but only when the enemy+shot danger term at the current position is below
    0.02;
  - walls: none (the world is open).
  Pick the lowest score; ties → the earlier candidate. Deterministic: no randomness.
- Pick policies: export `export type PickId = 'default' | 'orbit-chain' | 'nova-burn' | 'splinter-pyre' | 'stats'`
  and `pickBy(policy: PickId, w: World): number`. `default` = current `botPick` (`BOT_PRIORITY`).
  The path policies use these priority lists, falling back to `BOT_PRIORITY` order for anything
  not listed:
  - `orbit-chain`: `wheel-of-cinders, cinder-orbit, forked-flame, ember-bolt, kindling, quickflame, wide-ash, ember-heart`
  - `nova-burn`: `funeral-pyre, ash-nova, kindled-wounds, kindling, quickflame, wide-ash, ember-heart, ember-bolt`
  - `splinter-pyre`: `cascading-ruin, splinter, pyre, ember-bolt, searing, kindling, quickflame, wide-ash, ember-heart`
  - `stats`: `kindling, quickflame, ember-bolt, searing, ember-heart, smoulder, ashwalker, soulpull, wide-ash`
    and never picks a resonance, a modifier or `cinder-orbit`/`ash-nova` unless every offered
    choice is one of those.
- Bots are measuring tools: you may improve `skilledInput` beyond the description above if the
  acceptance check on bot quality fails, but it must stay deterministic and must not change the sim.

### 3. One run (`tools/balance/run.ts`)
`runOne(cfg: { seed, bot: BotId, pick: PickId, god: boolean, maxMinutes: number }): RunStats`.
New `World(seed)`; `w.invulnerable = cfg.god`; step until `dead`, `won`, or `maxMinutes`
(default 15). On `levelup` call `w.choose(pickBy(cfg.pick, w))`. Record:
- `endTime`, `outcome` (`'dead' | 'won' | 'timeout'`), `lastHurtBy`, `level`, `kills`, `spawned`,
  `damageTaken`;
- `bossSpawnTime` (first step with `bossSlot >= 0`, or null), `bossKillTime` (or null);
- per whole minute m (0-based, up to the end): `killsM`, `spawnedM`, `damageM`, `aliveAvg`,
  `alivePeak`, `level`, `hp`;
- `resonanceOffered`: map resonance id → first time it appeared in `w.choices` (or absent);
  `resonanceTaken`: id → time taken.
No timing measurements inside `RunStats` (so results are identical across machines and job counts).

### 4. CLI, targets, report (`tools/balance/cli.ts`, `targets.ts`, `report.ts`)
Script: `"balance": "esbuild tools/balance/cli.ts --bundle --platform=node --format=esm --outfile=node_modules/.cache/emberswarm/balance.mjs --log-level=warning && node node_modules/.cache/emberswarm/balance.mjs"`.
Use `node:worker_threads` with the same bundled file as the worker (branch on `isMainThread`).

Flags: `--seeds N` (default 20; seeds 1..N), `--jobs N` (default `min(4, os.cpus().length)`),
`--out FILE` (default `balance-report/latest.json`; the HTML goes next to it with `.html`),
`--compare FILE` (a previous JSON), `--strict` (exit 1 when any target fails).

Run matrix (every config × every seed):
- danger: `{bot: still|kiter|skilled, pick: default, god: false}`;
- build power: `{bot: skilled, pick: orbit-chain|nova-burn|splinter-pyre|stats, god: true}`.

Targets (`targets.ts`, each with id, description, measured value, range, PASS/FAIL):
- `T1` still bot: median death time < 120 s.
- `T2` skilled bot: reaches the boss (bossSpawnTime not null) in 50–80% of seeds.
- `T3` skilled bot: wins in 30–60% of seeds.
- `T4` kiter: median death time > still bot's median (sanity: moving helps).
- `T5` god mode, every path: median (bossKillTime − bossSpawnTime) ≤ 180 s, timeouts counting as ∞.
- `T6` god mode: slowest path's median boss-kill duration ≤ 1.5 × fastest path's.
- `T7` god mode, every path: `aliveAvg` in minute 9 < 600 (the build keeps up with the swarm).
- `T8` god mode, each path with a resonance (`orbit-chain`→`wheel-of-cinders`,
  `nova-burn`→`funeral-pyre`, `splinter-pyre`→`cascading-ruin`): its resonance offered by 360 s
  in ≥ 50% of seeds.

Console output: one line per config (median/p10/p90 end time, boss reach %, win %, median kills,
death causes split), then the targets table, then — with `--compare` — per-target value deltas and
a final line `identical: yes` or `identical: no` (yes when every run's `RunStats` equals the
compared file's for the same config and seed). Exit 0 unless `--strict` and a target fails.

JSON: `{ version: 1, seeds, configs: [...], runs: [{cfg, stats}], targets: [...] }`.
HTML: one self-contained file, no external requests, inline SVG charts drawn by `report.ts`:
1. survival curve per bot (share of seeds still alive vs minute);
2. god-mode `aliveAvg` per minute, one line per path;
3. god-mode kill/spawn ratio per minute, one line per path;
4. boss-kill duration per path (median with p10–p90 whisker);
5. resonance offer time per path (median with p10–p90 whisker);
6. the targets table with PASS/FAIL coloured.
Dark background, readable at 1280 px and at 390 px wide.

### 5. `?speed=N` (`src/main.ts`, `src/ui/hud.ts`, `index.html`, `src/style.css`, `tools/perf-check.mjs`)
- `?speed=N` (integer 1–16, default 1, invalid → 1): the ticker adds `dt × N` to the accumulator
  and the per-frame step cap becomes `5 × N`. Rendering is unchanged.
- With `?debug=1`, keys `[` and `]` halve/double the speed within 1–16.
- When speed ≠ 1, the HUD shows a small `×N` badge next to the timer.
- `tools/perf-check.mjs`: add scenario `desktop-speed` (1280×720): load `?debug=1&seed=1&bot=1&god=1`,
  wait 5 s, record `world.time` as `t1`; reload with `&speed=8`, wait 5 s, record `t8`; print both
  and FAIL if `t8 < 2 × t1`. It runs with the other scenarios and alone via `--only desktop-speed`.

### 6. `AGENTS.md`
Update "Project layout" and the command list: `npm run balance` (flags, matrix, targets, report
files), `?speed=N`, the new world counters. Do not edit other sections.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0 (sim determinism and all 11 mechanics checks unchanged).
4. `npm run balance -- --seeds 6 --jobs 2` exits 0; prints one line per config (7 configs), then a
   targets table with exactly 8 rows `T1`–`T8`, each marked PASS or FAIL; writes
   `balance-report/latest.json` and `balance-report/latest.html`.
5. `npm run balance -- --seeds 3 --jobs 1 --out /tmp/a.json && npm run balance -- --seeds 3 --jobs 2 --out /tmp/b.json --compare /tmp/a.json`
   both exit 0 and the second prints `identical: yes`.
6. In the Acceptance 4 output, the skilled bot's median end time is ≥ the kiter's median end time
   (bot quality; if not, improve `skilledInput` per Step 2 and rerun).
7. `grep -c '<script src=\|<link href=\|https://' balance-report/latest.html` prints `0`.
8. `npm run check:perf -- --only desktop-speed` exits 0 and prints `t1` and `t8`.
9. `git status --porcelain` lists only files from **Files to touch** (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to (the clone is discarded), but
  list every such file in the report under "outside the plan", one line each with why.
- Installing dependencies and temp files outside the repo are fine. Do not add npm dependencies.
- The only checks to run are the **Acceptance** commands; don't write or run extra end-to-end
  tests, and don't run scripts against servers the plan doesn't set up. If something outside
  Acceptance fails, note it in the report and finish.
- **No balance changes.** Do not change any number in `src/content/`, `src/sim/upgrades.ts`,
  `src/sim/weapons.ts`, `src/sim/boss.ts`, `src/sim/director.ts`, or the sim's rules. Targets are
  measured and reported; a failing target is the expected and acceptable outcome of this run.
  Never meet a target by removing, hiding, shrinking or making rare the feature it measures.
- The sim stays deterministic and free of DOM, `Math.random`, `performance.now` and `Date`.
  `RunStats` holds no timings.

## Out of scope

Tuning any game value, new content, the dash, changes to `tools/sim-check.ts` or
`tools/mechanics-check.ts`, CI changes, committing a baseline file.

## If blocked

If a step is impossible as written (e.g. worker threads unavailable in the VM), do the rest, leave
that piece out or failing (`--jobs 1` path must still work), and explain in `.handoff/report.md`
exactly what blocked it and what you would need.
