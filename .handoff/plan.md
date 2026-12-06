# Emberswarm: The Whisperwood (realm 2)

## Goal

Add the second realm, **The Whisperwood** ("The forest is listening"), unlocked by beating the Ashen
Reach. New ground, five enemies (reusing existing behaviours where possible, plus one new
"rooter"), the boss **The Pale Stag**, slowing **thorn thickets** as its map twist, forest
landmarks, its own wave table and the existing `whisper` song. The Ashen Reach must stay
byte-identical (balance compare `identical: yes`, both heroes). Read `AGENTS.md` first; realms live
in `src/content/realms.ts`.

Art is committed: `public/assets/realms/whisper-ground.webp` (seamless 1024 tile),
`public/assets/objects/thicket-a.webp`, `thicket-b.webp` (thickets), `wood-tree.webp`,
`wood-stone.webp`, `wood-log.webp` (blocking landmarks). Units exist in
`public/assets/units/`: `spore-wisp`, `spirit-wolf`, `bramble-stalker`, `hollow-treant`, `pale-stag`.

## Files to touch

- `src/content/defs.ts`, `src/content/realms.ts`, `src/content/waves.ts`, `src/content/objects.ts`,
  `src/content/tuning.ts` (two new knobs only)
- `src/sim/world.ts`, `src/sim/director.ts`, `src/sim/boss.ts`, `src/sim/objects.ts`, `src/sim/bot.ts`
- `src/render/renderer.ts`, `src/audio/audio.ts`, `src/audio/music.ts`, `src/audio/sfx-router.ts`
- `tools/mechanics-check.ts`, `tools/perf-check.mjs` (a `--realm ID` flag that appends `realm=ID`
  to the page URL)
- `AGENTS.md`, `README.md`, `docs/BALANCE.md`

## Steps

1. `npm ci`. References before any change:
   `npm run balance -- --seeds 3 --jobs 3 --out /tmp/ref-p.json` and
   `npm run balance -- --hero shadowblade --seeds 3 --jobs 3 --out /tmp/ref-s.json`.
2. **Behaviour field (Ashen identical).** `EnemyDef.behaviour?: 'spit' | 'charger' | 'caster' |
   'bomber' | 'crawler' | 'clot' | 'rooter'`. Set it on the existing Ashen entries (imp `spit`,
   charger, caster, bomber, crawler, clot) and replace every `type === CHARGER_TYPE` /
   `CASTER_TYPE` / `BOMBER_TYPE` / `CRAWLER_TYPE` / `CLOT_TYPE` / `type === 0` (imp spit) check in
   the sim with a check of `ENEMIES[type].behaviour`. Keep RNG call order unchanged. Then run the two
   compares (Step 9 commands) and require `identical: yes` before going on.
3. **Enemies** appended to `ENEMIES` (indexes 9–14), all `realm`-agnostic data:
   | id | name | sprite | tint | height | radius | speed | hp | damage | xp | mass | behaviour |
   |---|---|---|---|---|---|---|---|---|---|---|---|
   | spore-mote | Spore Mote | spore-wisp | none | 30 | 9 | 82 | 9 | 6 | 1 | 1 | none |
   | grey-wolf | Grey Wolf | spirit-wolf | 0xb8c8c0 | 40 | 12 | 108 | 15 | 8 | 2 | 1.4 | none |
   | thornspitter | Thornspitter | bramble-stalker | none | 42 | 12 | 60 | 24 | 6 | 3 | 1.2 | caster |
   | hollow-treant | Hollow Treant | hollow-treant | none | 66 | 20 | 46 | 100 | 15 | 6 | 5 | rooter |
   | spore-bloater | Spore Bloater | spore-wisp | 0xd8ffb0 | 40 | 12 | 90 | 16 | 0 | 2 | 0.8 | bomber |
   | pale-stag | The Pale Stag | pale-stag | none | 110 | 30 | 52 | `TUNING.paleStagHp` | 25 | 0 | 50 | (boss) |
   Thornspitter uses the existing caster values; Spore Bloater the existing bomber values.
4. **Rooter** (new behaviour, constants `ROOTER = { range: 320, interval: 6, firstMin: 2, firstMax: 5, radius: 55, telegraph: 1.0, damage: 14 }`
   in `defs.ts`): when the player is within `range`, every `interval` s (first after a hashed/RNG
   delay in `firstMin..firstMax`, drawn from the sim RNG at spawn like the other behaviours) it places
   a telegraphed circle hazard of `radius` centred on the player's position at that moment, resolving
   after `telegraph` s for `damage`. Increment `events.telegraphs`.
5. **Line hazards.** Add hazard kind `'line'` (start point, angle, length, width) to the world's
   hazards: telegraph like circles, deals damage at resolution to a player inside the rectangle; the
   renderer draws it with the charger line texture scaled to length/width, same alpha ramp as circles.
6. **The Pale Stag** (`BOSS_AI` entry in `boss.ts`, constants `STAG` in `boss.ts`):
   - Cycle: an attack every 4.5 s, alternating Antler Rush and Moonlit Stampede, stored when chosen.
   - **Antler Rush:** a line hazard from the stag toward the player, length 420, width 56,
     telegraph 0.9 s, damage 22; at resolution the stag moves to the line's end over 0.25 s.
   - **Moonlit Stampede:** four parallel line hazards across the player's area (perpendicular
     offsets −150, −50, 50, 150 from the player, length 700, width 60, a random common angle from the
     sim RNG), telegraph 1.2 s, damage 18 each.
   - **Moonlit Grace:** once, the first time its health drops below 50%: banner
     `The Pale Stag shimmers`, heal 10% of max health, speed ×1.5 for 6 s.
   - Spawn banner `The Pale Stag wakes`. `TUNING.paleStagHp = 6000` (allowed range 2500–8000).
7. **Thorn thickets.** Per-realm object weights: `RealmDef.objectWeights` (Ashen: the current
   `{ blocker: 0.6, shrine: 0.4 }`, unchanged); Whisperwood `{ blocker: 0.3, thicket: 0.4, shrine: 0.3 }`.
   A thicket cell holds one thicket at the hashed cell position: radius 70, art `thicket-a` or
   `thicket-b` by hash. Player and every enemy (boss included) inside a thicket move at
   `TUNING.thicketSlow` × speed (`0.55`, allowed range 0.4–0.75); dashes are unaffected; shots and
   projectiles pass through. Thickets are drawn as ground sprites under shadows and units (a new
   layer at the bottom of the world container), sized to diameter 160, no tint.
8. **Whisperwood landmarks.** Add `BLOCKER_STYLES` entries `tree` (`wood-tree.webp`, r 34,
   height 120, anchorY 0.88), `stone` (`wood-stone.webp`, r 24, height 120, anchorY 0.94), `log`
   (`wood-log.webp`, r 40, height 85, anchorY 0.82) and two Whisperwood district themes:
   `grove` (pieces tree, log, stone; signature tree) and `circle` (pieces stone, tree, log; signature
   stone). Formations work as in the Ashen Reach.
9. **Realm entry** `whisperwood`: name `The Whisperwood`, subtitle `The forest is listening`,
   ground `assets/realms/whisper-ground.webp`, colours ground `#081410`, groundLit `#204534`, accent
   `#8dffc2`, music `whisper` (add `music/whisper.song` to `THEME_SONGS` with the same loop handling
   and the same `THEME_GAIN_DB` value as `ashen`), enemy columns [spore-mote, grey-wolf,
   thornspitter, hollow-treant, spore-bloater], boss pale-stag, bossBanner `The Pale Stag wakes`,
   `unlockedBy: 'ashen-reach'`. Phase table (tuning multipliers applied like the Ashen table):
   | from | to | rate | hpMul | mix (mote, wolf, spitter, treant, bloater) |
   |---|---|---|---|---|
   | 0 | 60 | 0.8–2.0 | 1.0–1.0 | 100, 0, 0, 0, 0 |
   | 60 | 180 | 2.0–4.0 | 1.0–1.3 | 65, 25, 10, 0, 0 |
   | 180 | 300 | 4.0–7.0 | 1.3–1.8 | 45, 25, 15, 10, 5 |
   | 300 | 420 | 7.0–10.0 | 1.8–2.6 | 35, 22, 15, 14, 14 |
   | 420 | 570 | 10.0–14.0 | 2.6–3.6 | 28, 20, 17, 17, 18 |
   | 570 | 600 | 0–0 | 3.6–3.6 | 0, 0, 0, 0, 0 |
   | 600 | ∞ | 1.5–1.5 | 3.6–3.6 | 50, 30, 10, 0, 10 |
   Scheduled rings, elites, lull and boss keep the Ashen timings; where the schedule names an Ashen
   enemy, the Whisperwood uses its counterpart by column (imp→mote, hound→wolf, brute→treant,
   caster→thornspitter, bomber→bloater). The Ashen Reach's own schedule is unchanged.
10. **Bots.** The skilled bot treats line hazards like circle hazards (danger inside the rectangle)
    and adds a mild cost for standing in a thicket (half the blocker repulsion strength). Every bot's
    blocker repulsion keeps working.
11. **Mechanics** (`tools/mechanics-check.ts`): `rooter` (a treant near the player places a circle
    hazard on the player within `firstMax + 0.1` s and it deals `ROOTER.damage`), `line-hazard`
    (a player inside a resolving line takes its damage, one outside does not), `thicket-slow` (the
    player walking 1 s inside a thicket covers `thicketSlow` × the open-ground distance ± 2%),
    `pale-stag` (in the Whisperwood, a spawned stag issues both an Antler Rush and a Stampede within
    10 s, and Moonlit Grace fires once below 50%), `whisperwood-run` (seed 1, skilled bot, god mode,
    660 s: no NaN, the boss spawns).
12. **Docs.** `AGENTS.md` (Project layout: behaviour field, rooter, line hazards, thickets, the
    Whisperwood realm and its roster/boss; mechanics count), `README.md` (second realm, unlock),
    `docs/BALANCE.md` (History row and a Whisperwood section with Step 14's tables).
13. Ashen identity (again, after all changes): Step 9 commands below print `identical: yes` twice.
14. Whisperwood findings (no tuning):
    `npm run balance -- --realm whisperwood --seed-start 101 --seeds 20 --jobs 3 --out balance-report/ww-pyro.json` and
    `npm run balance -- --realm whisperwood --hero shadowblade --seed-start 101 --seeds 20 --jobs 3 --out balance-report/ww-sb.json`.
15. `npm run build`, then
    `node tools/perf-check.mjs --realm whisperwood --only desktop-bot --seconds 25 --shots .handoff/shots`.

Step 9 commands (Ashen identity):
`npm run balance -- --seeds 3 --jobs 3 --compare /tmp/ref-p.json --out /tmp/c-p.json` and
`npm run balance -- --hero shadowblade --seeds 3 --jobs 3 --compare /tmp/ref-s.json --out /tmp/c-s.json`.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0; every mechanics line `ok`, including the five new ones.
4. Step 13 prints `identical: yes` twice.
5. Step 14's two commands exit 0; report both T1–T11 tables.
6. `npm run check:perf` exits 0 (stress cpu p50 ≤ 10 ms) and Step 15 writes
   `.handoff/shots/desktop-bot.png`.
7. `npm run check:audio` exits 0.
8. `git status --short` lists only files from Files to touch, the `balance-report/ww-*` files and
   `.handoff/`.

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- The Ashen Reach stays byte-identical. Do not change existing tuning values or balance targets;
  only add `paleStagHp` and `thicketSlow`.
- Before each balance or perf run, append one line to `.handoff/progress.log`.
- The only checks to run are the Acceptance commands and Steps 2, 13–15. If something outside
  Acceptance fails, note it in the report and finish.

## Out of scope

- New art or sounds, tuning, chained realms, a third realm, new heroes.

## If blocked

Stop and report what failed, with the command output.
