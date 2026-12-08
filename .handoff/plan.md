# Emberswarm: Warden rework (Sunsteel Cleave basic attack, Sun Ward replaces Ember Aegis)

## Goal

The owner played the Warden: his sword does nothing, and Ember Aegis is a faster, weaker copy of
the shared Ash Nova (same radius, both push outward). Rework his kit:

- **Sunsteel Cleave** (new signature weapon and starting weapon): a slow, heavy sword sweep, about
  180° in front of him, with strong knockback. Gold-white slash visual.
- **Sun Ward** (new Warden-only weapon, offered often): a gold barrier arc on his facing side that
  blocks enemy shots and scorches foes pressing against it; at rank 3 it turns blocked shots back.
- **Ember Aegis is removed** entirely (upgrade, weapon code, knobs, render ring, checks).
- Thornguard, Iron Wrath, Wrath and Shield Charge stay as they are.
- **Hero bans** (the `bannedUpgrades` field already exists): the Warden bans `ember-lance`,
  `dawn-lance` and `long-fuse`.
- **Sun Bastion** (Warden resonance): Sunsteel Cleave + Sun Ward; his kit is complete after this run.
- The ward's facing is readable, the bot uses it, and hits feel heavy (display only).

The Pyromancer and the Shadowblade must play byte-identically. Read `AGENTS.md` first (Balance
workflow, hero kits decision) and `docs/BALANCE.md`.

## Files to touch

- `src/content/defs.ts`, `src/content/tuning.ts`
- `src/sim/upgrades.ts`, `src/sim/weapons.ts`, `src/sim/world.ts`
- `src/sim/bot.ts`, `tools/balance/targets.ts`
- `src/render/renderer.ts`, `src/ui/hud.ts`
- `tools/perf-check.mjs` (a Warden scenario)
- `src/audio/sfx-router.ts`, `sfx/emberswarm.sfx`
- `tools/mechanics-check.ts`, `docs/BALANCE.md`, `AGENTS.md`

## Steps

1. `npm ci`.
2. **Identity references first** (append a line to `.handoff/progress.log` before each balance run):
   `npm run balance -- --seeds 3 --jobs 3 --out /tmp/ref-p.json` and
   `npm run balance -- --seeds 3 --jobs 3 --hero shadowblade --out /tmp/ref-s.json`.
   Warden baseline on held-out seeds:
   `npm run balance -- --seeds 16 --seed-start 101 --jobs 3 --hero warden --out /tmp/base-w.json`.
3. **Remove Ember Aegis**: the `ember-aegis` upgrade, `AEGIS`, `aegisRadius`, `fireAegis`, its
   cooldown and `aegisPulse`, the renderer's aegis ring, `warden.aegisDamage` and
   `warden.aegisRadius`, and its mechanics check. Rename the damage source `'aegis'` (now used only
   by Thornguard) to `'thorns'` and the `bigTargetMul` key with it (value unchanged).
4. **Knobs** in the `warden` group (each with an `allowed range` comment):
   - `cleaveDamage: 26` (allowed range 18–40)
   - `cleaveRadius: 115` (allowed range 95–140)
   - `cleaveCooldown: 1.3` (allowed range 1.0–1.6)
   - `wardDamage: 8` (allowed range 5–14) — scorch per tick (every 0.5 s)
   - `bigTargetMul.cleave: 0.75` (allowed range 0.5–2.0)
   Keep the existing `warden.*` knobs (speed, maxHp, armour, wrath, charge) and their values.
5. **Sunsteel Cleave** (weapon, `hero: 'warden'`, maxRank 5; the Warden's `startRanks` becomes
   `{ 'sunsteel-cleave': 1 }`): every `cleaveCooldown × cooldownMul` s, aim at the nearest foe
   within `cleaveRadius + 30` (else the facing/aim direction, like Shade Arc). Every foe inside the
   radius (`× areaMul`) and within a 180° arc takes `cleaveDamage × damageMul` (source `'cleave'`,
   add it to `DamageSource`) and is knocked back `60 / emass` along the swing direction. Push the
   swing to `events.slashes` (as Shade Arc does) so it renders. Ranks: 2 damage +30%; 3 radius +25;
   4 cooldown ×0.8; 5 every third swing is an overhead slam that hits all around him (360°) for
   1.3× damage. Texts in the style of Shade Arc; rank 1: `Every 1.3 s, a heavy sunsteel sweep
   cleaves everything before you.`
6. **Sun Ward** (weapon, `hero: 'warden'`, maxRank 5, offer weight 2.0 for the Warden):
   a barrier arc centred on the aim direction (`aimX`, `aimY`), from 40 to 78 units from the
   Warden, 110° wide (rank 5: 150°, and the band out to 90).
   - Each step, every live enemy shot inside the band is removed (rank ≥ 3: instead spawn a player
     shard, `kind` 1, at the shot's position flying back along the reversed shot velocity at 320 u/s
     with damage `wardDamage × 2 × damageMul`, pierce 0, life 1.0).
   - Every 0.5 s, every enemy whose body point is inside the band takes `wardDamage × damageMul`
     (source `'ward'`, add it to `DamageSource` and `bigTargetMul.ward: 0.5`, allowed range
     0.5–2.0); rank 2 damage +40%; rank 4 ticks every 0.35 s.
   - Public read-only state for the renderer (whether active, angle, inner/outer radius, arc).
   - The aim direction already persists when the player stops moving; confirm it does and that the
     ward keeps its last facing while standing still.
   - Texts: rank 1 `Your shield casts a ward before you that stops enemy shots and scorches foes.`,
     rank 3 `Blocked shots fly back at your foes.`, rank 5 `The ward widens and reaches farther.`
6b. **Sun Bastion** (resonance, `hero: 'warden'`, maxRank 1, `requires: [['sunsteel-cleave', 3],
   ['sun-ward', 2]]`, text `Each cleave sends a ward pulse outward; Wrath fills 25% faster.`): every
   cleave also pushes every foe in the ward band out by `90 / emass` and deals one ward tick to them;
   Wrath gain ×1.25 (stacks with Iron Wrath multiplicatively). Add it to the `cleave-ward` path's
   priority list (first) and set that build's resonance to `sun-bastion`.
7. **Hero bans:** `HEROES.warden.bannedUpgrades = ['ember-lance', 'dawn-lance', 'long-fuse']`.
   Remove those three from the Warden's `offerWeights` and add `'sun-ward': 2`.
8. **Bot and balance.** `isMeleeHero` checks `sunsteel-cleave` instead of `ember-aegis`.
   Replace the Warden paths with `cleave-ward` (core `sun-ward`, `thornguard`, `iron-wrath`,
   `sun-bastion`) and `cleave-nova` (core `ash-nova`, `kindled-wounds`, `funeral-pyre`). Following
   the hero-kits rule in `AGENTS.md`, a path core never includes the starting weapon; priority lists mirror the old Warden lists with `sunsteel-cleave` first among
   weapons and `sun-ward` second in `cleave-ward`. `buildsFor('warden')`: `cleave-ward` (resonance
   `sun-bastion`), `cleave-nova` (`funeral-pyre`), `stats`. Nothing may change Pyromancer or
   Shadowblade runs.
   - **Bot facing for the ward** (only when the hero owns `sun-ward`): when a live enemy shot is
     within 220 units and heading toward the player, the skilled bot sets its movement so the aim
     turns toward the nearest such shot's source side (e.g. step toward it briefly or bias its move
     vector), without walking into hazards; otherwise unchanged. Deterministic, no RNG.
9. **Render.**
   - Cleave: the existing slash effect, tinted gold-white (`0xffe2a0`) and scaled to the radius
     only when the hero is the Warden (other heroes' slashes unchanged). A short camera shake
     (2–3 px, 0.12 s) when a cleave hits 5 or more foes, if the renderer has or can cheaply add one.
   - Sun Ward: a gold arc in front of him (draw it with an existing texture, e.g. the slash or ring
     texture, additive, alpha ~0.35, brief flash when a shot is blocked). No new image files.
   - Facing marker: for the Warden only, a small faint gold chevron on the ground just in front of
     him in the aim direction, always shown (with or without Sun Ward), so the player knows where the
     cleave and ward point.
   - Weight (display only, never in the sim): foes hit by a cleave flash white for 0.08 s (reuse the
     existing hit-flash silhouettes); the slash sprite scales from 0.85 to 1.05 over its first two
     frames.
10. **HUD.** `HERO_SUMMARIES.warden = 'A heavy cleaving sword and a warding shield; wrath when
    struck.'`. The hero passive text stays. The Build screen lists the new weapons like any other.
11. **Sound.** `sfx cleave`: a low heavy whoosh with a thud (lowpassed noise sweep plus a short low
    sine), dark and quiet, quieter than `hit`, `limit voices=2 gap=0.15`; play when a cleave hits
    at least one foe (an `events.cleaves` counter). `sfx ward`: a very soft low tick when shots are
    blocked (`limit voices=1 gap=0.25`).
11b. **Perf:** add a `desktop-warden` scenario to `tools/perf-check.mjs` (Warden, god mode, bot,
    Sun Ward rank 3 and Cleave rank 5 granted, stress enemies like the other stress scenarios).
12. **Mechanics checks:** `sun-bastion` (with the resonance, a cleave damages a foe standing in the
    ward band and pushes it outward), `cleave` (imps in front within the radius are damaged and pushed away; an
    imp behind him is not), `cleave-slam` (at rank 5 the third swing damages an imp behind him),
    `sun-ward-block` (an enemy shot fired at the Warden from the front is removed before it hits; one
    from behind still hits), `sun-ward-reflect` (at rank 3 a blocked shot becomes a player shard),
    `warden-bans` (the three banned ids are never offered to the Warden over 200 offers). Remove the
    `aegis` check; keep `wrath`, `shield-charge`, `thornguard`, `warden-identity` passing (update
    them only where they referenced Ember Aegis). Update the count/list in `AGENTS.md`.
13. **Identity:** `--compare` the Pyromancer and Shadowblade references: both print `identical: yes`.
14. **Warden balance.** Tune only the `warden.*` knobs and the `cleave`, `ward`, `thorns`, `wrath`,
    `charge` `bigTargetMul` keys within their ranges, on held-out seeds
    (`npm run balance -- --seeds 16 --seed-start 101 --jobs 3 --hero warden --out /tmp/w<n>.json`),
    at most 5 rounds. T5 (every god-mode path kills the boss) and T11 (every path's median boss
    kill ≥ 45 s) are required (Acceptance 11); then as many other targets as possible. He stays the
    slowest hero. Verify on seeds 1–20 (`--hero warden --out /tmp/v-w.json`; before: 5 of 11) and
    once on the Whisperwood (`--seeds 20 --seed-start 101 --hero warden --realm whisperwood --out
    /tmp/ww.json`; before: 5 of 11, reach 45%, win 40%).
    Never meet a target by removing, hiding, shrinking or making rare the feature it measures. A
    failing target is an acceptable outcome; a bent game is not.
15. **Docs.** `docs/BALANCE.md`: knob rows (new and removed), History row with results. `AGENTS.md`:
    replace Ember Aegis with Sunsteel Cleave and Sun Ward in Project layout and the Warden
    playtest-decision line (`2026-12-07: his sword is his basic attack; Ember Aegis was removed as
    a copy of Ash Nova`), bot paths, mechanics list.
16. `npm run build`, then `npm run check:perf -- --only desktop-warden` (report its cpu p50), then
    screenshots with playwright-core (system Chromium at
    `/usr/lib64/chromium-browser/chromium-browser`) over `dist/` with a tiny static server (script
    in `/tmp`): `.handoff/shots/cleave.png` (`?debug=1&seed=1&hero=warden&god=1&bot=1`, captured
    while a cleave slash is visible) and `.handoff/shots/ward.png` (same, after
    `window.__game.grant('sun-ward', 3)`, showing the ward arc), plus a motion strip
    `.handoff/shots/cleave-strip.png`: 8 frames captured 50 ms apart starting just before a cleave,
    cropped to 360×360 around the Warden and joined left to right into one image (sharp or a canvas
    in the page; nothing added to the repo).

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0; every mechanics line `ok`, including `cleave`, `cleave-slam`,
   `sun-ward-block`, `sun-ward-reflect`, `sun-bastion`, `warden-bans`.
4. `grep -rn "ember-aegis\|fireAegis\|aegisRadius" src tools` prints nothing.
5. Step 13 prints `identical: yes` for both the Pyromancer and the Shadowblade.
6. `npm run check:sfx` exits 0.
7. `npm run check:audio` exits 0.
8. `/tmp/v-w.json` and `/tmp/ww.json` exist; the report lists the Warden's PASS count on seeds 1–20
   with each failing target, the Whisperwood PASS count and reach/win, and the final knob values.
9. The three screenshots exist (`cleave.png`, `ward.png`, `cleave-strip.png`).
10. `npm run check:perf -- --only desktop-warden` exits 0.
11. `/tmp/v-w.json` (seeds 1–20) shows T5 and T11 PASS for the Warden.
12. `git status --short` lists only files from Files to touch (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside Files to touch when it has to; list every such file in the report
  under "outside the plan", one line each saying why.
- `src/sim` stays DOM-free and deterministic (no `Math.random` or clock; no new `rng` draws).
- Do not change any other knob, target, range, or the Pyromancer/Shadowblade behaviour.
- The only checks to run are the Acceptance commands, the Step 2/13/14 balance runs and Step 16. If
  something outside Acceptance fails, note it in the report and finish.

## Out of scope

- New art, relics, pacts, other heroes.

## If blocked

Stop and report what failed, with the command output. If Acceptance 11 still fails after 5 rounds,
keep the best values, report every round, and finish. If identity (Step 13) fails, find and fix the
Warden code that leaks into other heroes before anything else; if you cannot, stop and report.
