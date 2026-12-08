# Emberswarm: Pyromancer hero kit (passive, two hero modifiers, hero resonance, hero bans)

## Goal

Every hero gets the same kit shape on top of the shared upgrade pool: a passive, a signature
weapon, two hero-only modifiers that change how the signature behaves, one hero resonance, and a
per-hero ban list. The Pyromancer has no hero-only content today. Build her kit:

- **Passive, Kindling Heat** (scales with level): kills build heat; at full heat she enters
  **Blaze** for a few seconds and her weapons fire faster.
- **Signature weapon:** Ember Bolt (stays in the shared pool; no change to its own code paths for
  other heroes).
- **Seeking Embers** (Pyromancer modifier): Ember Bolts curve toward foes.
- **Cinder Brand** (Pyromancer modifier): Ember Bolt hits brand foes, and branded foes take more
  damage from every source.
- **Sunfall** (Pyromancer resonance): Ember Bolt + Brimstone Bell; every 5th Ember Bolt kill calls a
  Brimstone meteor on the spot.
- **Hero bans:** a `bannedUpgrades` field on heroes (offers never include those ids). The
  Pyromancer's list is empty for now; the Shadowblade and Warden lists come in their own runs.

The Shadowblade and the Warden must play byte-identically to before. Read `AGENTS.md` first
(Balance workflow) and `docs/BALANCE.md`.

## Files to touch

- `src/content/defs.ts` (`HeroDef.bannedUpgrades`, `pyromancer.passive`)
- `src/content/tuning.ts` (`pyromancer` group, `bigTargetMul` unchanged unless noted)
- `src/sim/upgrades.ts` (three upgrades; offers skip banned ids)
- `src/sim/weapons.ts` (homing, brand on hit, Sunfall counter)
- `src/sim/world.ts` (heat/Blaze, brand array and damage multiplier, events)
- `src/sim/bot.ts`, `tools/balance/targets.ts` (Pyromancer kit build path)
- `src/render/renderer.ts` (Blaze glow, brand marks), `src/ui/hud.ts`, `index.html`,
  `src/style.css` (heat bar, Build screen rows, hero passive text)
- `src/audio/sfx-router.ts`, `sfx/emberswarm.sfx` (blaze sound)
- `tools/mechanics-check.ts`, `docs/BALANCE.md`, `AGENTS.md`

## Steps

1. `npm ci`.
2. **Identity references first** (before any code change; append a line to
   `.handoff/progress.log` before each balance run):
   `npm run balance -- --seeds 3 --jobs 3 --hero shadowblade --out /tmp/ref-s.json` and
   `npm run balance -- --seeds 3 --jobs 3 --hero warden --out /tmp/ref-w.json`.
   Baseline for the Pyromancer on held-out seeds:
   `npm run balance -- --seeds 16 --seed-start 101 --jobs 3 --out /tmp/base-p.json`.
3. **Tuning group** `pyromancer` in `src/content/tuning.ts`, each with an `allowed range` comment:
   - `heatPerKill: 1` (allowed range 0.5–2) — heat per kill at level 1
   - `heatLevelScale: 0.03` (allowed range 0–0.06) — heat per kill × (1 + level × this)
   - `blazeTime: 4` (allowed range 3–6) — seconds
   - `blazeCooldownMul: 0.7` (allowed range 0.6–0.85) — multiplies every weapon cooldown during Blaze
   - `brandBonus: [0.1, 0.2, 0.3]` (allowed range 0.05–0.4 each, increasing) — extra damage taken by
     branded foes per Cinder Brand rank
4. **Hero bans.** `HeroDef.bannedUpgrades: string[]` (all three heroes get `[]` for now). Upgrade
   offers (`upgrades.ts`, where `u.hero` is checked) also skip ids in `w.hero.bannedUpgrades`.
   Chest and resonance offers go through the same filter.
5. **Kindling Heat** (`world.ts`, only when `hero.passive === 'kindling-heat'`; set
   `HEROES.pyromancer.passive = 'kindling-heat'`):
   - Public `heat` (0–100) and `blaze` (seconds left). Each enemy kill while `blaze <= 0` adds
     `heatPerKill × (1 + level × heatLevelScale)`. At 100: `blaze = blazeTime`, `heat = 0`,
     `events.blazes++`. During Blaze, heat does not build.
   - During Blaze, every weapon cooldown timer counts down faster: divide `dt` by
     `blazeCooldownMul` for the weapon cooldown updates in `updateWeapons` (or multiply the
     cooldowns set while Blaze is active; pick one, document it, keep it deterministic).
   - Kills by map objects or the boss phase change count like any kill. No RNG.
6. **Seeking Embers** (modifier, `hero: 'pyromancer'`, maxRank 2,
   texts `Ember Bolts curve toward the nearest foe.` / `Bolts seek harder and deal 20% more
   damage.`): each step, a live kind-0 bullet fired by Ember Bolt (mark them, e.g. a per-bullet flag
   set in the Ember Bolt fire loop; shards, Dawn Lance bolts and other kind-0 bullets are not
   affected) turns its velocity toward the nearest living enemy within 160 units by at most
   `[3.5, 7][rank-1]` radians per second, keeping its speed. Rank 2 also multiplies Ember Bolt damage
   by 1.2 (in `emberBoltDamage`). Use `forEachNear` for the nearest search.
7. **Cinder Brand** (modifier, `hero: 'pyromancer'`, maxRank 3,
   texts `Ember Bolt hits brand foes for 4 s; branded foes take N% more damage.`): new
   `ebrand` Float32Array (seconds left, reset on spawn). An Ember Bolt hit sets `ebrand[i] = 4`. In
   `damageEnemy`, a branded enemy takes `× (1 + brandBonus[rank-1])` from every source, applied
   once, before the big-target multiplier. Only in runs where `cinder-brand` rank ≥ 1 (so other
   heroes never touch `ebrand`).
8. **Sunfall** (resonance, `hero: 'pyromancer'`, maxRank 1, `requires: [['ember-bolt', 3],
   ['brimstone-bell', 2]]`, text `Every 5th Ember Bolt kill calls a Brimstone meteor on the spot.`):
   a counter on the world; each kill with source `'bolt'` whose bullet is an Ember Bolt (the flag
   from Step 6) adds 1; at 5, `spawnMeteor(x, y)` at the corpse and reset. No RNG.
9. **Bot and balance.**
   - Add a focused path `bolt-sunfall` to the Pyromancer's paths with core `['ember-bolt',
     'seeking-embers', 'cinder-brand', 'brimstone-bell', 'sunfall']` and a priority list:
     `sunfall`, `ember-bolt`, `cinder-brand`, `seeking-embers`, `brimstone-bell`, `forked-flame`,
     `kindling`, `quickflame`, `searing`, `ember-heart`, `wide-ash`.
   - `tools/balance/targets.ts`: add `{ pick: 'bolt-sunfall', resonance: 'sunfall' }` to the
     Pyromancer's builds. The other heroes' builds are unchanged.
   - Nothing here may change Shadowblade or Warden runs.
10. **UI.**
    - Heat bar: a thin bar under the HP bar like the Warden's Wrath bar (reuse its styles with an
      ember-orange fill), only for the Pyromancer; it glows during Blaze and shows the Blaze time
      draining.
    - `HERO_PASSIVES['kindling-heat'] = 'Kindling Heat — kills build heat (faster as you level); at
      full heat, Blaze: weapons fire faster for a few seconds'`.
    - `HERO_SUMMARIES.pyromancer = 'Bolts of ember from afar; kills stoke a Blaze.'`.
    - Build screen stats: `Heat` (current %) for the Pyromancer.
11. **Render.** During Blaze, a warm additive glow under the Pyromancer (reuse an existing glow
    texture, tint `0xff9a3a`, gentle pulse). Branded foes: a small ember mark above them (reuse an
    existing small texture, pooled; skip off-screen foes like gems do). No new image files.
12. **Sound.** `sfx blaze`: a short low whoosh-roar (bandpassed noise rising 200>900 Hz with a low
    sine body), dark and quiet in the existing style, under `hurt`; play on `events.blazes`.
13. **Mechanics checks:** `kindling-heat` (enough kills fill heat and start Blaze; during Blaze
    Ember Bolt fires more often over 2 s than without), `seeking-embers` (a bolt fired past an imp
    off its line turns and hits it), `cinder-brand` (a branded imp takes the bonus from a nova hit),
    `sunfall` (the 5th Ember Bolt kill spawns a meteor), `hero-bans` (an upgrade put in a test
    hero's ban list is never offered over 200 offers). Update the mechanics count/list in
    `AGENTS.md`.
14. **Identity:** `--compare` the 3-seed Shadowblade and Warden references (`/tmp/ref-s.json`,
    `/tmp/ref-w.json`): both print `identical: yes`.
15. **Pyromancer balance.** Tune only the `pyromancer.*` knobs within their ranges on held-out seeds
    (`npm run balance -- --seeds 16 --seed-start 101 --jobs 3 --out /tmp/p<n>.json`), at most 4
    rounds. Goal: the PASS count is not lower than the Step 2 baseline, and `bolt-sunfall`'s boss
    kill is within the other paths' spread. Then verify on seeds 1–20
    (`npm run balance -- --seeds 20 --jobs 3 --out /tmp/v-p.json`; before this change: 9 of 11, T2
    45% and T8 45% failing) and once on the Whisperwood
    (`npm run balance -- --seeds 20 --seed-start 101 --jobs 3 --realm whisperwood --out /tmp/w-p.json`;
    before: 7 of 11, reach/win 30%/30%; it must stay harder than the Ashen Reach).
    Never meet a target by removing, hiding, shrinking or making rare the feature it measures. A
    failing target is an acceptable outcome; a bent game is not.
16. **Docs.** `docs/BALANCE.md` (knob rows, History row with results). `AGENTS.md`: a playtest
    decision line `Hero kits (2026-12-07): every hero gets a passive, a signature weapon, two
    behaviour-changing hero modifiers, one hero resonance and a ban list on top of the shared pool;
    built one hero per run, the others byte-identical.`, and the Pyromancer's kit in Project layout.
17. `npm run build`, then a screenshot with playwright-core (system Chromium at
    `/usr/lib64/chromium-browser/chromium-browser`) over `dist/` with a tiny static server (script
    in `/tmp`): `.handoff/shots/blaze.png` at `?debug=1&seed=1&god=1&bot=1`, after setting
    `window.__game.world.heat = 99` and letting a kill trigger Blaze, showing the heat bar and the
    Blaze glow.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0; every mechanics line `ok`, including `kindling-heat`, `seeking-embers`,
   `cinder-brand`, `sunfall`, `hero-bans`.
4. Step 14 prints `identical: yes` for both the Shadowblade and the Warden.
5. `npm run check:sfx` exits 0.
6. `npm run check:audio` exits 0.
7. `/tmp/v-p.json` and `/tmp/w-p.json` exist; the report lists the Pyromancer's PASS count on seeds
   1–20 with each failing target, the Whisperwood PASS count and reach/win, and the final knob
   values.
8. `.handoff/shots/blaze.png` exists.
9. `git status --short` lists only files from Files to touch (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside Files to touch when it has to; list every such file in the report
  under "outside the plan", one line each saying why.
- `src/sim` stays DOM-free and deterministic (no `Math.random` or clock; no new `rng` draws).
- Do not change any existing knob, target, range, or the Shadowblade/Warden behaviour.
- The only checks to run are the Acceptance commands, the Step 2/14/15 balance runs and Step 17. If
  something outside Acceptance fails, note it in the report and finish.

## Out of scope

- Shadowblade and Warden kits and ban lists, new art, new relics or pacts, retuning shared
  upgrades.

## If blocked

Stop and report what failed, with the command output. If identity (Step 14) fails, find and fix the
Pyromancer code that leaks into other heroes before anything else; if you cannot, stop and report.
