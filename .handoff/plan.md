# Emberswarm: Shadowblade — melee survivability, melee-aware bots, tuning (issue #21)

## Goal

The Shadowblade feels weaker than the Pyromancer (owner playtest) and measures 3 of 11 targets
(held-out seeds 101–112). Three causes, three steps (read `AGENTS.md` and `docs/BALANCE.md` first):

1. **Melee design:** he stands in the swarm with less health (85) than the ranged Pyromancer.
   Give him melee survivability (owner-approved): 110 health, armour 1, and healing on Shade Arc kills.
2. **The bots play him like a ranged hero:** they hold 200–330 units from the boss (Shade Arc reaches
   95) and flee crowds. Make the skilled bot melee-aware, and give him his own build paths.
3. **Tune** his own numbers with knobs, on held-out seeds.

**The Pyromancer must stay byte-identical** (identity check). All numbers are design values or knob
starting points as stated.

## Files to touch

- `src/content/defs.ts` — Shadowblade `maxHp` and a new `armour` hero field (default 0).
- `src/content/tuning.ts` — new `shadowblade` knob group (Step 4).
- `src/sim/world.ts` — hero armour applied as the starting `stats.armour`; Shade Arc kill healing.
- `src/sim/weapons.ts` — Shade Arc and Umbral Step read their numbers from the knobs.
- `src/sim/bot.ts` — melee-aware `skilledInput`; Shadowblade build paths; `focused` aware of the
  Shadowblade's core.
- `tools/balance/cli.ts`, `tools/balance/targets.ts` — per-hero build-path lists.
- `tools/mechanics-check.ts` — update scenarios that encode 85 health; one new scenario (52 total).
- `docs/BALANCE.md` — Shadowblade section, knobs and history row.
- `AGENTS.md` — "Project layout" only.

## Steps

### 0. Setup and identity reference
`npm ci`. Read `AGENTS.md`, `docs/BALANCE.md`, `src/content/defs.ts`, `src/content/tuning.ts`,
`src/sim/world.ts` (stats, armour, `damageEnemy`, `killEnemy`, heal helper), `src/sim/weapons.ts`
(`SHADE_ARC`, Umbral Step), `src/sim/bot.ts` (`skilledInput`, boss band, crowd term, `PATH_PRIORITY`,
`PATH_CORE`, `focusedPick`), `tools/balance/*.ts`, `tools/mechanics-check.ts`. Record
`npm run balance -- --hero shadowblade --seed-start 101 --seeds 12 --jobs 3 --out /tmp/sb-before.json`.

### 1. Melee survivability (design values)
- Shadowblade `maxHp` 85 → 110; new hero field `armour: 1` (Pyromancer 0) used as the starting
  `stats.armour` (pacts add to it).
- **Shade Arc kills heal:** each enemy killed by `source 'slash'` heals the player
  `TUNING.shadowblade.healPerKill` (start 1), at most `TUNING.shadowblade.healCapPerSec` (start 4)
  per second, through the existing heal helper (so Pact of Ash halves it).

### 2. Melee-aware skilled bot
When the hero's start weapon is `shade-arc` (read from `w.hero`; no hero-id string checks spread
around): boss band 60–110 instead of 200–330; crowd-avoidance weight ×0.35; still leave damaging
telegraphs as today. Nothing changes for the Pyromancer (identity check below).

### 3. Shadowblade build paths
- `PATH_PRIORITY` gains `arc-nova`: `funeral-pyre, shade-arc, ash-nova, kindled-wounds, cinderfall,
  pyre, kindling, quickflame, wide-ash, ember-heart` and `arc-orbit`: `wheel-of-cinders, shade-arc,
  cinder-orbit, forked-flame, kindled-wounds, kindling, quickflame, wide-ash, ember-heart, ashwalker`.
- `PATH_CORE` gains `arc-nova`: `shade-arc, ash-nova, kindled-wounds, funeral-pyre` and
  `arc-orbit`: `shade-arc, cinder-orbit, forked-flame, wheel-of-cinders`. `focused` considers only
  the paths valid for the hero: Pyromancer — the existing four; Shadowblade — `arc-nova`,
  `arc-orbit` (it must never commit to a bolt or lance path).
- Harness: build-path configs come from the hero — Pyromancer: `orbit-chain, nova-burn,
  splinter-pyre, stats, lance-bell` (unchanged); Shadowblade: `arc-nova, arc-orbit, stats`
  (resonances for T8: `funeral-pyre`, `wheel-of-cinders`; `stats` has none).

### 4. Shadowblade knobs and tuning
Add to `tuning.ts` a `shadowblade` group (each with an `allowed range` comment):
| knob | start | allowed range |
|---|---|---|
| `arcDamage` | 16 | 14–26 |
| `arcRadius` | 95 | 95–125 |
| `dashCutDamage` | 20 | 20–45 |
| `healPerKill` | 1 | 0.5–2 |
| `healCapPerSec` | 4 | 2–8 |
| `maxHp` | 110 | 100–130 |
`SHADE_ARC.damage`, `SHADE_ARC.radius` (R5 keeps its +25 over the base), Umbral Step's cut damage
and the hero's `maxHp` read from these. Tune **only** these knobs, on held-out seeds:
`npm run balance -- --hero shadowblade --seed-start 101 --seeds 16 --jobs 3 --out /tmp/sb-round-N.json`.
Priority: T1, T4 must pass; then T2/T3; then T7, T8, T9, T10, T11; then T5, T6. Log every round.
Final: `npm run balance -- --hero shadowblade --seed-start 101 --seeds 20 --jobs 3 --out balance-report/shadowblade-holdout.json`.

### 5. Checks and docs
- Mechanics: update any scenario that assumes the Shadowblade's 85 health; add `shadowblade-heal`:
  Shadowblade at 50 hp; kill 3 imps (hp 1) with `damageEnemy(…, 'slash')` within one second → hp is
  50 + 3 × `healPerKill`; then, in the next second, kill 10 more → hp rises by exactly
  `healCapPerSec` in that second.
- `docs/BALANCE.md`: Shadowblade knobs in the Knobs table, the final held-out table in Current result,
  a History row. Do not run seeds 1–20 (the reviewer verifies on them).

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0; `npm run check:mechanics` prints exactly 52 lines starting with `ok   `.
4. `npm run balance -- --seed-start 101 --seeds 3 --jobs 3 --out /tmp/pyro.json --compare .handoff/ref/sb-pyro-101-3.json`
   prints `identical: yes` (Pyromancer unchanged).
5. The final Shadowblade held-out command exits 0 and prints 11 target rows; report Step 0's
   before table and the final table.
6. Every Shadowblade knob is inside its range (final table in the report).
7. `git diff --stat` shows only files from **Files to touch** (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to (the clone is discarded), but
  list every such file in the report under "outside the plan", one line each with why.
- Do not add npm dependencies. Do not change existing tuning values, Pyromancer behaviour, enemies,
  relics, pacts or targets.
- Never meet a target by removing, hiding, shrinking or making rare the feature it measures.
  A failing target is an acceptable outcome; a bent game is not.
- Never run balance on seeds 1–20. Before starting any balance run, append one line to
  `.handoff/progress.log`.
- The sim stays deterministic and DOM-free.
- The only checks to run are the Acceptance commands, Step 0's baseline and the tuning rounds.

## Out of scope

Shadowblade art or animation, new upgrades, Pyromancer tuning.

## If blocked

Do the rest, keep the best values by the priority above, report per-round values, and stop.
