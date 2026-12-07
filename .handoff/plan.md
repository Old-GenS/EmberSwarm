# Emberswarm: Ember Lance becomes a thrust, plus a "bleeding" low-health screen

## Goal

1. **Ember Lance thrust.** Today the lance is a fast piercing projectile (`bkind` 2) that flies
   300 u/s for 1.6 s and looks like the other shots. Make it a real lance: a straight beam of flame
   that extends from the hero to a fixed length in 0.15 s, holds, then fades where it is. It never
   travels on. Every enemy the beam touches takes one hit per thrust.
2. **Bleeding screen.** When the player is low on health, a dark red vignette pulses in from the
   screen edges, stronger and faster when very low, with an optional very quiet heartbeat thump.
   Display only.

Read `AGENTS.md` first (Balance workflow), and `docs/BALANCE.md`.

## Files to touch

- `src/sim/weapons.ts` (`LANCE`, `fireLance`, `onLanceExpired`)
- `src/sim/world.ts` (new thrust pool, its update in `step`, removal of the `bkind === 2` path)
- `src/render/renderer.ts` (draw thrusts)
- `src/sim/upgrades.ts` (Ember Lance / Dawn Lance / range-upgrade wording)
- `src/content/tuning.ts` (two new knobs, see Step 4)
- `tools/mechanics-check.ts` (`lance`, `dawnLance` checks)
- `src/ui/hud.ts`, `index.html`, `src/style.css` (bleeding overlay)
- `src/audio/sfx-router.ts`, `sfx/emberswarm.sfx` (heartbeat)
- `docs/BALANCE.md`, `AGENTS.md`

## Steps

1. `npm ci`.
2. **Thrust in the sim.** Add a small fixed pool to `World` (e.g. `MAX_THRUSTS = 16`, typed arrays
   like the bullets): origin `tx, ty` (fixed at the fire point; it does not follow the player),
   unit direction `tdx, tdy`, `tlen` (current length), `tmax` (full length), `thalf` (half width),
   `tdmg`, `tage`, and a per-thrust hit list (up to 64 enemy ids, like `bhitList`).
   - Timing: extend over `LANCE.extend` = 0.15 s (length = `tmax * min(1, age / extend)`), hold to
     `LANCE.hold` = 0.35 s total age, then expire.
   - Hits: each step, every living enemy whose body point (`ex`, `ey - 10`) is within
     `thalf + erad` of the segment from the origin to the current tip, and not already in this
     thrust's hit list, takes `tdmg` once through `damageEnemy(i, dmg, tdx * 300, tdy * 300, 'lance')`
     (keep the `'lance'` source so `bigTargetMul.lance` still applies). Use the spatial grid
     (`forEachNear`) around points sampled along the segment, not a scan of all enemies.
   - Blockers: the beam passes through map objects (as the lance does today).
   - Determinism: no new RNG use.
   - Remove the old `bkind === 2` code path from `moveBullets` and stop spawning kind-2 bullets.
     Leave other bullet kinds unchanged.
   - Expose a read-only way for the renderer to see the thrusts (public arrays like the bullets).
3. **Weapon wiring (`weapons.ts`).** `fireLance` starts a thrust instead of a bullet, from
   (`px`, `py - 18`) along (`aimX`, `aimY`):
   - `tmax = TUNING.lanceLength * w.stats.lifeMul` (the "fly 20% farther" upgrade lengthens it).
   - Half width: 10, or 15 at rank 5. Damage formula unchanged except base = `TUNING.lanceDamage`.
   - Rank 2: a second thrust straight behind. Hollow Crown: one extra thrust at +12° from the aim.
   - `w.events.lances++` once per volley, as now.
   - `onLanceExpired` becomes a thrust-expiry hook: with Dawn Lance, three bolts fork from the
     **tip** at the base angle and ±30°, same damage (half the thrust damage), pierce, life and
     chain as now.
   - Remove `LANCE.speed`, `LANCE.life`, `LANCE.radius`, `LANCE.wideRadius`, `LANCE.damage` if
     nothing else uses them; add `extend`, `hold`, `width` 10, `wideWidth` 15.
4. **Tuning knobs (`tuning.ts`).** Add, with `allowed range` comments:
   `lanceLength: 360` (allowed range 280–440) and `lanceDamage: 22` (allowed range 16–34).
5. **Rendering.** Draw each thrust as a stretched flame sprite (reuse the bullet texture or an
   existing glow texture; no new image files) from origin to tip, rotated along the direction,
   tint `0xffd27a` with a brighter core, scaled to the width. Alpha 1 while extending and
   holding, fading to 0 over the last 0.12 s. Add the sprites to the same layer the bullets use.
   Pool the sprites (one per thrust slot), no per-frame allocation.
6. **Upgrade text (`upgrades.ts`).** Ember Lance rank 1: `Every 2.2 s, a lance of flame thrusts
   out, piercing everything along it.`; rank 2: `A second lance thrusts behind you.`; rank 5:
   `Lances grow wider; damage +30%.` (unchanged). The range upgrade that says `Bolts and lances fly
   20% farther.` becomes `Bolts fly 20% farther; lances reach 20% farther.` Dawn Lance: `Lances
   split into three forking bolts at the tip as they fade.`
7. **Mechanics checks.** Rewrite `lance()`: five imps in a row from 80 to 240 units to the right
   take damage from one thrust, and an imp at 600 units (beyond full length) takes none. Rewrite
   `dawnLance()` to start a thrust directly (expose a small helper such as
   `spawnThrust(x, y, dx, dy, len, halfWidth, dmg)` on `World`) and expect at least three kind-0
   bolts within 40 steps. Add `lance-once`: an imp standing in the beam is damaged exactly once by
   one thrust (hp drops by one hit's damage after 30 steps). Update the mechanics count in
   `AGENTS.md`.
8. **Bleeding overlay (UI only).** Add `<div id="bleed"></div>` next to `#hurt` in `index.html`.
   In `style.css`: fixed, inset 0, `pointer-events: none`, `opacity: 0`, a radial gradient
   transparent at 45% to `rgba(110, 8, 16, 0.75)` at 100%, `transition: opacity 0.6s`.
   Classes: `.low` (opacity 0.55, `bleed` animation 1.4 s ease-in-out infinite, pulsing opacity
   between 0.35 and 0.6) and `.critical` (animation 0.8 s, pulsing 0.55–0.85). Under
   `@media (prefers-reduced-motion: reduce)`, no animation (fixed opacity 0.5 / 0.75). In
   `hud.ts`, where `hp = w.hp / w.stats.maxHp` is computed: `critical` when `hp > 0 && hp < 0.15`,
   else `low` when `hp < 0.3`, else neither; hide both on death, the win screen and the start
   screen. Only change classes when the state changes.
9. **Heartbeat sound.** In `sfx/emberswarm.sfx` add `sfx heartbeat`: two soft low thumps (e.g.
   `tone sine 70>45 dur=0.12 vol=0.10` then a second at offset ~0.18 s, a little quieter), short
   reverb, `limit voices=1`. Follow the syntax already used in that file. In `sfx-router.ts`
   (or the HUD, wherever the low state is known per frame in the UI layer, not in the sim), play
   it every 1.1 s while critical and every 1.8 s while low; never while paused, dead or won.
   Respect the existing SFX on/off setting.
10. **Balance.** This moves balance. Before each balance run append one line to
    `.handoff/progress.log`.
    - Tune only `lanceLength` and `lanceDamage` (and only if needed) on held-out seeds:
      `npm run balance -- --seeds 16 --seed-start 101 --jobs 3 --out /tmp/t<n>.json`
      (Pyromancer, Ashen Reach). At most 3 tuning rounds. Goal: the lance-bell build's numbers
      in the report stay close to before and the target PASS count does not drop.
    - Verify on seeds 1–20, Ashen Reach, both heroes:
      `npm run balance -- --seeds 20 --jobs 3 --out /tmp/v-p.json` and
      `npm run balance -- --seeds 20 --jobs 3 --hero shadowblade --out /tmp/v-s.json`.
      Before this change: Pyromancer 9 of 11 PASS, Shadowblade 8 of 11 PASS.
    - Whisperwood (must stay harder than the Ashen Reach), seeds 101–120:
      `npm run balance -- --seeds 20 --seed-start 101 --jobs 3 --realm whisperwood --out /tmp/w-p.json`.
      Before: Pyromancer 7 of 11 PASS, reach and win 30%.
    - Never meet a target by removing, hiding, shrinking or making rare the feature it measures.
      A failing target is an acceptable outcome; a bent game is not.
    - Add a row to `docs/BALANCE.md` History with the final knob values and all three results.
11. `npm run build`, then a screenshot check with playwright-core (system Chromium at
    `/usr/lib64/chromium-browser/chromium-browser`) over `dist/` served by a tiny static server
    (script in `/tmp`, not the repo):
    - `.handoff/shots/lance.png`: open `?debug=1&seed=1&god=1`, call
      `window.__game.grant('ember-lance', 2)`, wait about 3 s and capture while a thrust is visible.
    - `.handoff/shots/bleed.png`: open `?debug=1&seed=1`, set `window.__game.world.hp` to 10% of
      `window.__game.world.stats.maxHp`, wait 1 s and capture with the overlay showing.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0; every mechanics line `ok`, including `lance`, `lance-once`, `dawn-lance`.
4. `npm run check:sfx` exits 0.
5. `npm run check:audio` exits 0.
6. `grep -n "bkind\[b\] === 2" src/sim/world.ts` prints nothing.
7. Seeds 1–20 Ashen Reach: Pyromancer at least 8 of 11 PASS and Shadowblade at least 7 of 11 PASS
   (report the exact counts and which targets fail).
8. Whisperwood seeds 101–120 Pyromancer: reach rate and win rate both at most the Ashen Reach
   seeds 1–20 Pyromancer values (it stays harder).
9. `.handoff/shots/lance.png` and `.handoff/shots/bleed.png` exist.
10. `git status --short` lists only files from Files to touch (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside Files to touch when it has to; list every such file in the report
  under "outside the plan", one line each saying why.
- `src/sim` stays DOM-free and deterministic. The bleeding overlay and heartbeat live in UI/audio.
- Do not change any other tuning knob, target or range.
- Keep it dark and quiet: the heartbeat must sit well under the other sound effects.
- The only checks to run are the Acceptance commands, the Step 10 balance runs and Step 11. If
  something outside Acceptance fails, note it in the report and finish.

## Out of scope

- New art files, new upgrades or relics, changes to other weapons, Whisperwood tuning, bot logic.

## If blocked

Stop and report what failed, with the command output. If Acceptance 7 or 8 fails after 3 tuning
rounds, keep the best values, report all round results, and finish.
