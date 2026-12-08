# Emberswarm: Shadowblade hero kit (Afterimage, Crescent, Eclipse, bans, scaling passive)

## Goal

Every hero gets the same kit shape on top of the shared pool (see `AGENTS.md`, "Hero kits"). The
Pyromancer and the Warden have theirs. Complete the Shadowblade's:

- **Passive Umbral Step** (exists) now **scales with level**: the dash cut's damage grows with level.
- **Signature weapon:** Shade Arc (exists).
- **Afterimage** (Shadowblade modifier): each dash leaves a shade where it started that slashes once.
- **Crescent** (Shadowblade modifier): Shade Arc also sends a short travelling slash wave forward.
- **Eclipse** (Shadowblade resonance): Shade Arc + Cinder Orbit; the orbit embers become spinning
  shadow blades that cut harder.
- **Bans:** the Shadowblade bans `long-fuse`, `splinter` and `dawn-lance`.

The Pyromancer and the Warden must play byte-identically. Read `AGENTS.md` first (Balance workflow,
Hero kits) and `docs/BALANCE.md`.

## Files to touch

- `src/content/defs.ts`, `src/content/tuning.ts`
- `src/sim/upgrades.ts`, `src/sim/weapons.ts`, `src/sim/world.ts`
- `src/sim/bot.ts`, `tools/balance/targets.ts`
- `src/render/renderer.ts`, `src/ui/hud.ts`
- `src/audio/sfx-router.ts`, `sfx/emberswarm.sfx`
- `tools/mechanics-check.ts`, `docs/BALANCE.md`, `AGENTS.md`

## Steps

1. `npm ci`.
2. **References first** (append a line to `.handoff/progress.log` before each balance run):
   `npm run balance -- --seeds 3 --jobs 3 --out /tmp/ref-p.json`,
   `npm run balance -- --seeds 3 --jobs 3 --hero warden --out /tmp/ref-w.json`, and the Shadowblade
   baseline on held-out seeds
   `npm run balance -- --seeds 16 --seed-start 101 --jobs 3 --hero shadowblade --out /tmp/base-s.json`.
   Finish all three before editing any file.
3. **Knobs** in the `shadowblade` group (each with an `allowed range` comment):
   - `dashCutLevelScale: 0.03` (allowed range 0–0.06) — dash cut damage × (1 + level × this)
   - `afterimageDamage: 18` (allowed range 10–30)
   - `crescentDamage: 12` (allowed range 6–20)
   - `eclipseMul: 1.6` (allowed range 1.2–2.0) — orbit damage multiplier with Eclipse
   - `bigTargetMul.shade: 0.5` (allowed range 0.5–2.0) for the new damage source `'shade'` (Afterimage
     and Crescent); Eclipse keeps the orbit source.
4. **Umbral Step scaling:** the dash cut damage becomes `dashCutDamage × (1 + level ×
   dashCutLevelScale) × damageMul`.
5. **Afterimage** (modifier, `hero: 'shadowblade'`, maxRank 2, texts `Each dash leaves a shade that
   slashes once where you started.` / `The shade slashes twice and wider.`): when a dash starts, record
   its start point; 0.25 s later (sim time), a shade at that point cuts every foe within 70 units
   (rank 2: 90 units, and a second cut 0.25 s after the first) for `afterimageDamage × damageMul`
   (source `'shade'`). Small fixed pool (8). Push each cut to `events.slashes` with a full-circle arc
   so it renders. No RNG.
6. **Crescent** (modifier, `hero: 'shadowblade'`, maxRank 3, texts `Shade Arc sends a crescent wave
   forward.` / `The wave travels farther.` / `The wave cuts twice as hard.`): each Shade Arc swing
   spawns a wave from the player along the swing direction at 420 u/s that lives `[0.35, 0.5,
   0.5][r-1]` s, 60 units wide, piercing, hitting each foe once (a small dedicated pool with a per-wave
   hit list, like the Ember Lance thrusts), damage `crescentDamage × [1, 1, 2][r-1] × damageMul`
   (source `'shade'`). Render: the existing slash sprite moving with the wave, violet.
7. **Eclipse** (resonance, `hero: 'shadowblade'`, maxRank 1, `requires: [['shade-arc', 3],
   ['cinder-orbit', 2]]`, text `Orbiting embers become shadow blades that cut harder.`): with it,
   orbit damage × `eclipseMul`; the renderer draws the orbit embers violet with a short blade
   stretch along their motion (tint and scale only, no new image).
8. **Bans:** `HEROES.shadowblade.bannedUpgrades = ['long-fuse', 'splinter', 'dawn-lance']`; remove
   them from the Shadowblade's `offerWeights`.
9. **Bot and balance.** Following the Hero kits rule, path cores leave out the starting weapon:
   `arc-nova` core `ash-nova`, `kindled-wounds`, `funeral-pyre`; `arc-orbit` core `cinder-orbit`,
   `forked-flame`, `wheel-of-cinders`; add `arc-eclipse` with core `afterimage`, `crescent`,
   `cinder-orbit`, `eclipse` and priority `eclipse`, `shade-arc`, `crescent`, `afterimage`,
   `cinder-orbit`, `kindled-wounds`, `kindling`, `quickflame`, `wide-ash`, `ember-heart`. Add
   `afterimage`/`crescent` after the core in the other two Shadowblade priority lists.
   `buildsFor('shadowblade')`: `arc-nova`, `arc-orbit`, `arc-eclipse` (resonance `eclipse`), `stats`.
   Nothing may change Pyromancer or Warden runs.
10. **UI.** `HERO_PASSIVES['umbral-step']` adds `; the cut grows with level`. `HERO_SUMMARIES` unchanged.
11. **Sound.** A new `sfx shade` for Afterimage cuts and Crescent waves: soft, low, dark, quieter than
    `slash`, `limit voices=2 gap=0.12`, in the existing style; route it from a new event counter.
12. **Mechanics checks:** `afterimage` (a dash away from an imp at its start point damages it after
    0.25 s), `crescent` (an imp 200 units ahead in the swing direction, outside the arc radius, is
    damaged by the wave), `eclipse` (orbit damage with Eclipse is `eclipseMul` × without), `umbral-scale`
    (the dash cut at level 10 is larger than at level 1 by the formula), `shadowblade-bans` (banned ids
    never offered over 200 offers). Update the count/list in `AGENTS.md`.
13. **Identity:** `--compare` the Pyromancer and Warden references: both print `identical: yes`.
14. **Shadowblade balance.** Tune only the new knobs above and the existing `shadowblade.*` knobs
    within their ranges, on held-out seeds
    (`npm run balance -- --seeds 16 --seed-start 101 --jobs 3 --hero shadowblade --out /tmp/s<n>.json`),
    at most 4 rounds. T5 and T11 are required (Acceptance 9). Then as many targets as possible,
    with the skilled bot's win rate inside T3's band. Never push a knob to an end of its range only to
    force T5/T11 if that takes T2/T3 out of band; prefer the designed values and report.
    Verify on seeds 1–20 (`--hero shadowblade --out /tmp/v-s.json`; before: 9 of 11, T8 25% and T9
    23.0 failing) and compare realms on the same seeds 101–120:
    `npm run balance -- --seeds 20 --seed-start 101 --jobs 3 --hero shadowblade --out /tmp/a-s.json`
    and the same with `--realm whisperwood --out /tmp/w-s.json`; the Whisperwood's skilled win rate
    must be lower than the Ashen Reach's.
    Never meet a target by removing, hiding, shrinking or making rare the feature it measures. A
    failing target is an acceptable outcome; a bent game is not.
15. **Docs.** `docs/BALANCE.md` knob rows and History row; `AGENTS.md` Project layout (Shadowblade
    kit, bot paths, mechanics list).
16. `npm run build`, then screenshots with playwright-core (system Chromium at
    `/usr/lib64/chromium-browser/chromium-browser`) over `dist/` with a tiny static server (script in
    `/tmp`): `.handoff/shots/crescent.png` (`?debug=1&seed=1&hero=shadowblade&god=1&bot=1`, after
    `window.__game.grant('crescent', 3)`, captured while a wave is visible) and
    `.handoff/shots/eclipse.png` (after granting `shade-arc` 3, `cinder-orbit` 2 and `eclipse` 1).

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0; every mechanics line `ok`, including `afterimage`, `crescent`, `eclipse`,
   `umbral-scale`, `shadowblade-bans`.
4. Step 13 prints `identical: yes` for both the Pyromancer and the Warden.
5. `npm run check:sfx` exits 0.
6. `npm run check:audio` exits 0.
7. `/tmp/v-s.json`, `/tmp/a-s.json`, `/tmp/w-s.json` exist; the report lists the seeds 1–20 PASS count
   with each failing target, the final knob values, and both realms' skilled reach/win on 101–120.
8. Both screenshots exist.
9. `/tmp/v-s.json` shows T5 and T11 PASS.
10. `git status --short` lists only files from Files to touch (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside Files to touch when it has to; list every such file in the report
  under "outside the plan", one line each saying why.
- `src/sim` stays DOM-free and deterministic (no `Math.random` or clock; no new `rng` draws).
- Do not change any other knob, target, range, or the Pyromancer/Warden behaviour.
- The only checks to run are the Acceptance commands, the Step 2/13/14 balance runs and Step 16. If
  something outside Acceptance fails, note it in the report and finish.

## Out of scope

- New art, relics, pacts, other heroes, Whisperwood tuning.

## If blocked

Stop and report what failed, with the command output. If Acceptance 9 fails after 4 rounds, keep the
designed values (or the best round that keeps T3 in band), report every round, and finish. If
identity fails, fix the leak first; if you cannot, stop and report.
