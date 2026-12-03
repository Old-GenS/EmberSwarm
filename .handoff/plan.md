# Emberswarm: map objects — district landmarks that block, breakable reliquaries, shrines

## Goal

Add sparse map objects (about one in view at a time) that change play: blocking landmarks whose
style marks the map district, reliquaries that weapons break for a reward, and shrines the player
stands in to charge a 30 s buff. Read `AGENTS.md` first (the fun, performance rules, balance
workflow). Art is committed in `public/assets/objects/` (keyed webp): `pillar`, `obelisk`,
`chimney`, `skull` (blockers), `reliquary`, `shrine`.

## Files to touch

- `src/content/objects.ts` — new, pure data (constants below).
- `src/content/defs.ts` — `EnemyDef` gets optional `object?: boolean`; append the reliquary enemy
  at index 9.
- `src/sim/objects.ts` — new: placement, activation, blocker collision helpers, shrine and reliquary
  logic.
- `src/sim/world.ts` — hooks: object update, player/enemy/shot/gem collision, reliquary death path,
  auto-aim skip, events.
- `src/sim/bot.ts` — blocker avoidance, shrine seeking, reliquary detour.
- `src/render/renderer.ts` — object sprites, shrine ring.
- `src/ui/hud.ts`, `index.html`, `src/style.css` — shrine buff pill.
- `src/audio/sfx-router.ts` — two new event sounds (existing bank sounds only).
- `tools/mechanics-check.ts` — seven new checks.
- `tools/balance/run.ts` — `aliveAvg` excludes object enemies.
- `AGENTS.md`, `README.md`, `docs/BALANCE.md`.

## Steps

1. `npm ci`. Read `AGENTS.md`, `docs/BALANCE.md`, `src/sim/world.ts`, `src/sim/bot.ts`,
   `src/render/renderer.ts`, `tools/mechanics-check.ts`.
2. `src/content/objects.ts` exports exactly:
   - `OBJECT_CELL = 640` (world units), `OBJECT_CHANCE = 0.75`.
   - `OBJECT_WEIGHTS = { blocker: 0.45, reliquary: 0.35, shrine: 0.2 }`.
   - `BLOCKER_GROUP = { twoChance: 0.5, spacingMin: 110, spacingMax: 150 }` (a blocker cell holds
     1 blocker, or 2 with probability 0.5, spaced 110–150 apart in a hashed direction).
   - `DISTRICT_SIZE = 2400`.
   - `BLOCKER_STYLES`: four entries `{ id, file, radius, drawHeight, anchorY }`:
     pillar `assets/objects/pillar.webp` r 26, height 150, anchorY 0.94;
     obelisk `assets/objects/obelisk.webp` r 28, height 160, anchorY 0.94;
     chimney `assets/objects/chimney.webp` r 40, height 110, anchorY 0.9;
     skull `assets/objects/skull.webp` r 44, height 95, anchorY 0.8.
   - `RELIQUARY = { hp: 40, radius: 18, drawHeight: 48, rewards: { cache: 0.45, heal: 0.3, magnet: 0.25 }, cacheGems: 5, cachePerLevel: 4, healFrac: 0.25 }`.
   - `SHRINE = { radius: 70, charge: 3, drain: 1, buffTime: 30, drawHeight: 70, buffs: { fury: 1.3, haste: 0.75, swift: 1.25 } }`
     (fury multiplies `damageMul`, haste multiplies `cooldownMul`, swift multiplies `speedMul`).
3. Placement (`src/sim/objects.ts`), deterministic from the run seed with its own integer hash
   (`Math.imul` mixing of `seed, cx, cy, salt`); never the sim `Rng`, never `Math.random`:
   - Cell `(cx, cy)` = `floor(x / OBJECT_CELL)`, `floor(y / OBJECT_CELL)`. Cell `(0, 0)` is always
     empty. Otherwise it holds an object when `hash(…,1) / 2**32 < OBJECT_CHANCE`; kind by
     `OBJECT_WEIGHTS` from salt 2; position = cell origin + `(0.2 + 0.6 * h) * OBJECT_CELL` per axis
     (salts 3, 4).
   - District `(floor(x / DISTRICT_SIZE), floor(y / DISTRICT_SIZE))`; its blocker style = salt 9
     hash mod 4, except district `(0, 0)` which is always `pillar`. A blocker uses the style of the
     district its position falls in.
   - Activation, checked every 0.25 s: cells within ±1 of the player's cell are active (objects
     instantiated); cells beyond ±2 are deactivated (blockers removed, a living reliquary despawned
     with no reward). A broken reliquary or used shrine is recorded by cell key and never comes back.
4. Blockers (static circles):
   - Player: after movement (dash included), push out of any blocker to `r + hero.radius`.
   - Enemies (boss included): before moving, if a blocker within 200 units ahead lies within
     `r + enemy radius + 30` of the straight line to the player, blend the move direction 70%
     toward the tangent on the side given by the cross-product sign; after moving, push out to
     `r + enemy radius`. An Ember Charger that is pushed out during its dash ends the dash.
   - Enemy shots inside a blocker are removed (cover). Player bullets, lances, orbit, nova, arc,
     meteors and patches ignore blockers.
   - A gem spawned inside a blocker is moved to its edge + 6.
5. Reliquary: enemy type index 9 in `ENEMIES`, `id 'reliquary'`, `object: true`, sprite unused by
   the unit renderer, `radius 18`, `speed 0`, `damage 0`, `xp 0`, `mass 1000`, `hp 40` (spawned
   with `hpMulAt(time)`), never elite, no affixes.
   - All player weapons damage it as usual. Auto-aim (`nearestEnemy` and any other target picker)
     skips object enemies. Zero contact damage, no hurt event.
   - On death, at the single kill choke point and before kill counters, gems, `onEnemyKilled`,
     slash healing and death nova: free the slot, record the cell, and give the reward rolled with
     the cell hash (salt 5): `cache` = `cacheGems` gems of total value `cachePerLevel × level`
     (each at least 1) within 40 units; `heal` = `heal(healFrac × maxHp)`; `magnet` = set
     `gpulled = 1` on every live gem. Push a banner: `Reliquary — embers spill out`,
     `Reliquary — warmth returns`, `Reliquary — the embers come to you`. Increment
     `events.objectsBroken`.
6. Shrine: inside its radius the charge rises at 1/s, outside it drains at `SHRINE.drain`/s, never
   below 0. At `SHRINE.charge` the shrine is used: start the buff (kind by cell hash, salt 6),
   multiply the stat, and divide by the same factor when `buffTime` runs out. While a buff is active
   no shrine charges. Banners: `Shrine of Fury — +30% damage for 30 s`,
   `Shrine of Haste — +33% attack speed for 30 s`, `Shrine of Swiftness — +25% speed for 30 s`.
   Increment `events.shrinesCharged`. Expose `shrineBuff` (kind or null) and `shrineTimer` on the
   world for the HUD.
7. Bots (`src/sim/bot.ts`), deterministic, no new randomness:
   - Every bot: add repulsion from blockers within `r + 60` to its movement so it does not stick.
   - Skilled bot: when no buff is active and an unused shrine is within 450 units and its existing
     danger measure is below the level at which it kites, steer to the shrine centre and stay until
     charged. When a living reliquary is within 250 units and no enemy is within 150, move toward it.
8. Renderer:
   - Blockers, reliquaries and shrine altars are sprites in `unitLayer` with `zIndex` = base y (so
     units pass in front and behind), each with the existing ground shadow under it, sized by
     `drawHeight`, anchors from Step 2 (reliquary and shrine anchorY 0.9). Pools: 32 blockers,
     12 reliquaries, 12 shrines; created once.
   - Object enemies: the unit-sprite path keeps their enemy sprite hidden; the reliquary pool draws
     them, with the existing white hit-flash texture approach not required (skip flash).
   - Shrine ring: a sprite of the neutral marker circle (`markerTex`) in `hazardLayer`, tint
     `0x9fd0ff`, scale to `SHRINE.radius`, alpha `0.3 + 0.6 × charge / SHRINE.charge`; hidden once
     used; alpha 0.12 while a buff is active elsewhere. Used shrine altars draw at alpha 0.45.
   - Per frame only transforms, texture swaps, tint, alpha, visibility.
9. HUD: a pill beside the relic pills showing `Fury 23s` / `Haste 23s` / `Swift 23s` while a shrine
   buff is active (pale blue border), hidden otherwise.
10. Audio (`sfx-router.ts`): `objectsBroken` plays the existing `chest` sound; `shrinesCharged`
    plays the existing `toll`.
11. `tools/balance/run.ts`: `aliveAvg` counts only non-object enemies.
12. `tools/mechanics-check.ts`, seven new deterministic checks (total printed lines 59):
    `objects-place` (seed 7: same layout twice; cell (0,0) empty; over a 40×40 cell area the
    object-cell fraction is 0.67–0.83), `districts` (origin district is pillar; at least 3 styles
    occur over a 12×12 district area), `blocker-player` (walking straight into a blocker for 2 s
    ends outside `r + hero.radius`), `blocker-enemy` (an imp chasing the player across a blocker
    ends outside it every step and reaches within 60 of the player within 6 s), `blocker-shot` (an
    enemy shot fired through a blocker is removed), `reliquary-break` (killing it adds no kill and
    no `onEnemyKilled` effects, applies one reward, frees the slot; `nearestEnemy` never returns it),
    `shrine-buff` (3 s inside → the stat multiplied by its factor; after 30 s the stat equals its
    original value within 1e-9).
13. Docs: `AGENTS.md` Project layout entries for `src/content/objects.ts`, `src/sim/objects.ts`,
    the renderer's object sprites and the 59 mechanics lines; a Playtest decision line
    "Map objects are sparse (about one in view) and each does something: blockers (district
    landmarks), reliquaries, shrines". `README.md`: one feature bullet. `docs/BALANCE.md`: a History
    row and the Current result tables from Acceptance 6.
14. `npm run build`, then screenshots: `node tools/perf-check.mjs --only desktop-bot --seconds 25 --shots .handoff/shots`.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0; `npm run check:mechanics` prints 59 lines, all `ok`.
4. `npm run check:perf` exits 0 (every stress scenario cpu p50 ≤ 10 ms); report the table.
5. `npm run sim` reports mean step ≤ 2 ms (part of `npm test`).
6. `npm run balance -- --seeds 20 --jobs 3 --out balance-report/objects-pyro.json` and
   `npm run balance -- --hero shadowblade --seeds 20 --jobs 3 --out balance-report/objects-sb.json`
   both exit 0; report both T1–T11 tables (failing targets are findings, not something to fix).
7. `.handoff/shots/desktop-bot.png` exists.
8. `git status --short` lists only files from Files to touch, the two `balance-report/objects-*`
   files and `.handoff/`.

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- Do not change `src/content/tuning.ts`, existing enemy entries 0–8, or balance targets. No knob
  tuning in this chunk.
- Never meet a target by removing, hiding, shrinking or making rare the feature it measures.
- Before each balance or perf run, append one line to `.handoff/progress.log`.
- The only checks to run are the Acceptance commands and Step 14. If something outside Acceptance
  fails, note it in the report and finish.

## Out of scope

- New art, new sounds, minimap, district ground tints, lava fissures, pathfinding beyond Step 4.

## If blocked

Stop and report what failed, with the command output.
