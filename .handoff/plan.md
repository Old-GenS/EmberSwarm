# Emberswarm: builds that snowball, a 10-minute run, and the Molten Warden

## Goal

Turn the scaffold into the first full prototype run of Emberswarm (a dark gothic bullet heaven;
read `AGENTS.md` first, especially "Decisions", "Project layout" and the performance rules):

1. A level-up system of **weapons, modifiers, stat boons and resonances** (combos unlocked when two
   upgrades reach a rank), replacing the placeholder stat upgrades.
2. A data-driven **wave director** over 10 minutes: phases, swarm rings, elites that drop chests,
   a lull, then the boss. Cinder Imps start **spitting telegraphed fireballs** at 3:00.
3. **The Molten Warden** boss at 10:00 with three telegraphed attacks; killing it wins the run.
4. Renderer, HUD and checks for all of the above.

All numbers below are design values. Use them exactly.

## Files to touch

- `src/content/defs.ts` — add the boss enemy type, imp spit fields.
- `src/content/waves.ts` — new: phase table and scheduled events.
- `src/sim/world.ts` — new pools, damage sources, burn, director hook, hazards, enemy shots, chests,
  `won` state, debug switches.
- `src/sim/upgrades.ts` — rewrite: upgrade definitions, `applyUpgrade`, `rollChoices`.
- `src/sim/weapons.ts` — new: Cinder Orbit, Ash Nova, chain, splinter, pyre, resonance effects.
- `src/sim/director.ts` — new: reads `waves.ts`, spawns enemies/rings/elites/boss.
- `src/sim/boss.ts` — new: Molten Warden attack loop and hazards.
- `src/sim/bot.ts` — dodge enemy shots and hazards; `BOT_PRIORITY` upgrade policy.
- `src/render/bake.ts`, `src/render/renderer.ts` — new baked textures and pooled sprites.
- `src/ui/hud.ts`, `index.html`, `src/style.css` — card kinds, banner, boss bar, victory screen.
- `src/main.ts` — debug hooks `grant`, `boss`; autopick uses `BOT_PRIORITY`.
- `tools/sim-check.ts` — bot uses `BOT_PRIORITY`; new report columns; default 12 minutes.
- `tools/mechanics-check.ts` — new: scenario assertions listed in Step 9.
- `tools/perf-check.mjs` — full-build stress, boss scenario, `--max-cpu50` gate.
- `package.json` — scripts `check:mechanics`, `test`.
- `AGENTS.md` — update the "Project layout" section and its command list only.

## Steps

### 0. Setup
Run `npm ci`. Read `AGENTS.md`, `src/sim/world.ts`, `src/render/renderer.ts`, `src/render/bake.ts`,
`src/main.ts`, `tools/sim-check.ts`, `tools/perf-check.mjs` before changing anything.

### 1. Sim plumbing (`src/sim/world.ts`)
- `RunState` becomes `'playing' | 'levelup' | 'dead' | 'won'`. `step()` returns immediately unless
  `playing`.
- Debug switches (public fields, default shown): `directorEnabled = true`, `invulnerable = false`
  (exists), `weaponsEnabled = true`. When `directorEnabled` is false no regular spawns, rings,
  elites or boss happen. When `weaponsEnabled` is false no weapon fires or deals damage (bolt,
  orbit, nova); modifiers triggered by direct `damageEnemy` calls still work.
- Replace the inline `spawnDirector` with a call to `updateDirector(this, dt)` from
  `src/sim/director.ts`.
- `damageEnemy(i, dmg, kx, ky, source)` where
  `type DamageSource = 'bolt' | 'shard' | 'orbit' | 'nova' | 'explosion' | 'burn'`. Every damage
  path in the sim goes through it. After applying damage: if `kindled-wounds` rank > 0 and
  `source !== 'burn'`, set the enemy's burn (Step 2). Kill handling calls `onEnemyKilled(w, i, source)`
  in `weapons.ts` (pyre, splinter, funeral-pyre) before the slot is freed.
- New per-enemy typed arrays (size `MAX_ENEMIES`): `eburn` (seconds left), `eburnDps`, `eelite`
  (Uint8), `espit` (seconds until next spit attempt), `ewind` (seconds of spit windup left; >0 means
  winding up and not moving), `ehitCd` (Float32, orbit per-enemy hit cooldown), `emaxHp`.
  Initialise them in `spawnEnemy`. Burn ticks each step: `damageEnemy(i, eburnDps*dt, 0, 0, 'burn')`
  while `eburn > 0`.
- Bullets gain `bkind` (Uint8: 0 bolt, 1 shard) and `bchain` (Int8, chain jumps left). Bolts fired by
  Ember Bolt start with `bchain = forked-flame rank`. Shards never chain, never split, life 0.6 s.
- New pool: **enemy shots**, `MAX_ENEMY_SHOTS = 256`: `sx, sy, svx, svy, slife, sdmg, salive`, radius 7.
  They move straight; hitting the player (distance < hero radius + 7) applies `sdmg` unless
  `iframes > 0` or `invulnerable`, sets `iframes = PLAYER_IFRAMES`, increments
  `events.playerHurt`, frees the shot.
- New pool: **hazards**, `MAX_HAZARDS = 32`: `{ kind: 'circle' | 'cone', x, y, r, angle, arc,
  telegraph, total, damage, alive }` as typed arrays or a fixed array of objects allocated once.
  Each step `telegraph -= dt`; when it reaches 0 the hazard triggers once: if the player is inside
  (circle: distance < r; cone: distance < r and |angle difference| < arc/2) and not
  `invulnerable` and `iframes <= 0`, deal `damage`, set iframes, `events.playerHurt++`. Then push
  `x, y, r` to `events.hazardHits` and free it. `damage = 0` hazards are warnings only.
- New pool: **chests**, `MAX_CHESTS = 8`: `cx, cy, calive`. Picked up like gems (pickup radius
  hero radius + 14, pulled by the magnet). Pickup: `pendingLevels++`, `events.chests++`.
- Boss: `bossSlot = -1`; the boss is a regular enemy slot of type `BOSS_TYPE` (Step 3). Never
  recycle the boss by `RECYCLE_RADIUS`. When the boss dies: `state = 'won'`.
- Events (add to `SimEvents` and `clearEvents`): `explosions: number[]` (flat x,y,r),
  `novas: number[]` (x,y,r), `hazardHits: number[]` (x,y,r), `banners: string[]`, `chests: number`,
  `enemyShots: number`.
- Player stats: `damageMul` (all sources), `cooldownMul` (all weapon cooldowns; multiplied),
  `areaMul` (orbit radius, nova radius, explosion radius), `pierce`, `speedMul`, `magnet`, `maxHp`,
  `regen`. Remove `fireRateMul` and `projectiles` (Ember Bolt ranks own those now).
- Keep everything allocation-free per step except the small event arrays.

### 2. Upgrades (`src/sim/upgrades.ts`, `src/sim/weapons.ts`)
`UpgradeDef = { id, name, kind: 'weapon' | 'modifier' | 'stat' | 'resonance', maxRank,
requires?: [id, rank][], desc(rank: number): string }` where `desc(r)` describes what taking
rank `r` gives. Export `applyUpgrade(w, id)` (increments `w.ranks[id]` and applies stat effects)
and `rollChoices(w): UpgradeDef[]`. The hero starts with `ember-bolt` rank 1.

Weapons (behaviour lives in `weapons.ts`, called from `World.step`):
- `ember-bolt` max 5. Base: damage 12, cooldown 0.9 s, 1 bolt, speed 380, range 420, spread 0.16 rad.
  R2: +1 bolt. R3: damage +30%. R4: +1 bolt. R5: cooldown ×0.75.
- `cinder-orbit` max 5. Embers circle the hero. R1: 2 embers, radius 64, damage 8, angular speed
  2.6 rad/s. An ember hits each enemy it overlaps (ember radius 9) at most once per 0.5 s per
  enemy (`ehitCd`). R2: +1 ember. R3: damage +40%. R4: +1 ember, radius 80. R5: +1 ember, angular
  speed ×1.3. Radius × `areaMul`. Ember positions are computed from `w.time` (no pool needed);
  expose `orbitPositions(w, out: Float32Array): number` for the renderer.
- `ash-nova` max 5. R1: every 3.2 s, a pulse centred on the hero, radius 95, damage 14, pushes
  each hit enemy 40 units directly away (divided by enemy mass). R2: radius 115. R3: damage +40%.
  R4: cooldown 2.4 s. R5: radius 140, damage +30%. Radius × `areaMul`; cooldown × `cooldownMul`.
  Push `x, y, r` to `events.novas`.

Modifiers:
- `forked-flame` max 3: when a bolt with `bchain > 0` hits, spawn a new bolt at the hit point aimed
  at the nearest other living enemy within 140 units (not the one just hit), damage ×0.8, speed 380,
  life 0.5 s, `bchain - 1`, pierce 0. If none is in range, no jump.
- `splinter` max 3: when a bolt (kind 0) kills an enemy, spawn `1 + rank` shards (kind 1) evenly
  spread around the bolt's direction (start angle = bolt angle + 45°, step = 360°/count), damage
  ×0.5, speed 340.
- `kindled-wounds` max 3: every non-burn hit sets burn to 3 s at 4 / 6 / 8 dps (refresh, no stacking).
- `pyre` max 3: a killed enemy explodes with chance 20% / 35% / 50%: radius 55 × `areaMul`, damage
  20 × `damageMul`, `source 'explosion'`, to every enemy within the radius. Explosions can kill and
  trigger more pyres. Cap: 40 explosions per step (extra ones are skipped). Push to `events.explosions`.

Stat boons: `kindling` max 5 (+20% damage), `quickflame` max 5 (cooldowns ×0.88), `wide-ash` max 3
(+15% area), `searing` max 3 (+1 bolt pierce), `ashwalker` max 3 (+10% move speed), `ember-heart`
max 5 (+20 max hp, heal 20), `soulpull` max 3 (magnet ×1.4), `smoulder` max 3 (+0.5 hp/s).

Resonances (max rank 1; offered only when every `requires` entry is met):
- `wheel-of-cinders` requires `cinder-orbit` 3 and `forked-flame` 3: when an ember hits an enemy,
  it also fires a chained bolt (kind 0, `bchain = forked-flame rank`, damage = ember damage, life
  0.5 s) at the nearest other enemy within 140. At most once per ember per 0.5 s.
- `funeral-pyre` requires `ash-nova` 3 and `kindled-wounds` 3: nova damage ×2 on burning enemies;
  every enemy killed by a nova explodes as pyre does, ignoring the pyre chance and rank.
- `cascading-ruin` requires `splinter` 2 and `pyre` 2: every pyre explosion throws 3 shards
  (damage 0.5 × Ember Bolt damage, random start angle from `w.rng`, evenly spaced).

`rollChoices(w)`: pool = upgrades with rank < maxRank and requirements met. If any resonance is
in the pool, one random resonance takes the first slot. Fill the rest with distinct random picks
from the remaining pool (`w.rng`) up to 3. `World.openLevelUp` uses it; `World.choose` uses
`applyUpgrade`.

### 3. Content (`src/content/defs.ts`, `src/content/waves.ts`)
- Append to `ENEMIES` (keep existing order): `{ id: 'molten-warden', name: 'The Molten Warden',
  sprite: 'molten-warden', height: 110, radius: 30, speed: 46, hp: 5000, damage: 25, xp: 0,
  mass: 50 }`. Export `BOSS_TYPE = 3`.
- Imp spit (constants in `defs.ts`): starts at t ≥ 180 s; each imp's `espit` starts at
  `rng.range(4, 6)`; when it reaches 0 and the player is within 300 units: windup 0.5 s (no
  movement), then one shot aimed at the player's position at release: speed 140, damage 8, life
  4 s; reset `espit` to `rng.range(4, 6)`. If out of range when it reaches 0, retry after 0.5 s.
- `waves.ts` exports `PHASES` (rate = enemies/s and hpMul interpolate linearly from start to end
  within each phase; mix = weights for imp / hound / brute):

  | from | to | rate | hpMul | imp | hound | brute |
  |---|---|---|---|---|---|---|
  | 0 | 60 | 0.8 → 2.0 | 1.0 → 1.0 | 100 | 0 | 0 |
  | 60 | 180 | 2.0 → 4.0 | 1.0 → 1.3 | 70 | 30 | 0 |
  | 180 | 300 | 4.0 → 7.0 | 1.3 → 1.8 | 55 | 35 | 10 |
  | 300 | 420 | 7.0 → 10.0 | 1.8 → 2.6 | 45 | 35 | 20 |
  | 420 | 570 | 10.0 → 14.0 | 2.6 → 3.6 | 40 | 35 | 25 |
  | 570 | 600 | 0 → 0 | 3.6 → 3.6 | 0 | 0 | 0 |
  | 600 | ∞ | 1.5 → 1.5 | 3.6 → 3.6 | 60 | 40 | 0 |

  and `EVENTS` (each fires once, at the first step with `time >= at`):
  - Swarm rings at 90 (30 imps), 210 (40 imps), 330 (50 imps), 450 (60: alternating imp/hound):
    spawned evenly on a circle of radius 420 around the player, current hpMul. Banner `They close in`.
  - Elites at 120 (brute), 240 (hound), 360 (brute), 480 (brute): spawned on the spawn ring;
    `eelite = 1`, hp = type hp × current hpMul × 15, speed ×1.1, contact damage ×1.5, collision
    radius ×1.35. On death drop a chest and a gem worth 10 × type xp. Banner `An elite stirs`.
  - Lull at 570: banner `The ground grows hot`.
  - Boss at 600: spawn the Molten Warden 380 units from the player (random angle), `bossSlot` set.
    Banner `The Molten Warden rises`.
- Max alive regular enemies stays 700 (rings and elites may exceed it).

### 4. Director (`src/sim/director.ts`)
`updateDirector(w, dt)`: if `!w.directorEnabled` return. Find the phase for `w.time`, accumulate
`rate*dt`, spawn by weighted mix with `w.rng`, fire due `EVENTS`, run imp spit timers for alive imps
(or put spit in `World.moveEnemies`; either, but only one place). Track fired events in a per-world
array so a new `World` starts fresh.

### 5. Boss (`src/sim/boss.ts`)
`updateBoss(w, dt)` runs when `w.bossSlot >= 0`. The boss chases the player like other enemies
except while an attack is telegraphing or within 0.3 s after it triggers (stands still).
Loop: wait 2.0 s after spawn, then attacks in order `cleave, eruption, cleave, X` repeating, where
`X` = `furnace` if boss hp < 50% of max else `eruption`; 1.6 s between one attack's last trigger
and the next attack's start.
- **Searing Cleave**: cone hazard at the boss, angle toward the player at telegraph start, arc
  120°, range 170, telegraph 0.9 s, damage 30.
- **Eruption**: 6 circle hazards, r 45, telegraph 1.2 s, damage 25: the first on the player's
  position, five at random points within 220 of the player (`w.rng`). Player iframes mean at most
  one hit lands.
- **Furnace Heart**: warning circle on the boss, r 70, telegraph 0.8 s, damage 0; when it triggers
  fire 16 enemy shots radially (speed 130, damage 12, life 5 s); 0.6 s later a second ring of 16
  rotated by 11.25°.
Boss contact damage uses the normal contact rule. Knockback on the boss is negligible via mass 50.

### 6. Bot (`src/sim/bot.ts`)
- Add repulsion from enemy shots within 160 units (weight 3 × the imp weight, same inverse-square
  form) and from live hazards: if the player is within `r + 40` of a circle hazard or inside a cone
  hazard's range + 40 and arc, add a strong push away from the hazard centre (cone: away from its
  origin, perpendicular component toward the nearer edge is fine).
- Export `BOT_PRIORITY: string[] = ['wheel-of-cinders', 'funeral-pyre', 'cascading-ruin',
  'cinder-orbit', 'forked-flame', 'ash-nova', 'kindled-wounds', 'ember-bolt', 'pyre', 'splinter',
  'kindling', 'quickflame', 'wide-ash', 'ember-heart', 'searing', 'smoulder', 'ashwalker',
  'soulpull']` and `botPick(w): number` returning the index of the choice that appears earliest
  in `BOT_PRIORITY`.

### 7. Renderer (`src/render/bake.ts`, `src/render/renderer.ts`)
All new visuals are pooled sprites with textures baked once. No `Graphics` redraws per frame, no
filters. Tint (`sprite.tint`) is allowed.
- Load `molten-warden` unit art (height × `ART_OVERSAMPLE`, capped at the source height) and fx
  `holy-flare` (96 px).
- Enemies: burning → `tint = 0xffa070`; winding up to spit → `tint = 0xff4020` and scale ×1.15;
  elites → scale ×1.35, `tint = 0xffd27a`, plus a pooled additive glow sprite under them (bolt
  orb texture, scale 3, alpha pulsing 0.35–0.6). The boss uses its type's art like any enemy.
- Orbit embers: 16 pooled additive sprites (bolt orb texture, scale 1.1) at `orbitPositions`.
- Shards: same bolt sprites at scale 0.6 × 0.4.
- Novas: 8 pooled ring sprites (`bakeRing()`: 128 px, transparent centre, soft orange ring
  rgba(255,140,60) peaking at 85% radius), additive, expand from 0.6 r to r over 0.25 s while
  fading out.
- Explosions and hazard hits: reuse the fire-burst fx pool, sized so the burst covers radius r.
- Enemy shots: 256 pooled sprites, **normal blend**, `bakeEnemyShot()`: 28 px disc, outer 3 px
  ring #3a0508, fill #ff3b1f, white-hot centre (radius 4) — must read differently from the
  player's white-gold additive bolts.
- Hazards: 32 pooled sprites. `bakeHazardCircle()` 128 px: fill rgba(255,60,30,0.25), 3 px rim
  rgba(255,120,60,0.9). `bakeHazardCone()` 256×256, a 120° wedge from the centre pointing +x with
  the same style; anchor at the centre, rotation = hazard angle, scale so the wedge radius = r.
  alpha = 0.35 + 0.65 × (1 − telegraph/total). Warning-only hazards (damage 0) use tint 0xffd27a.
- Chests: pooled sprites with the holy-flare texture, scale 0.45, gentle pulse.

### 8. HUD and main (`src/ui/hud.ts`, `index.html`, `src/style.css`, `src/main.ts`)
- Cards: add class by kind (`card weapon|modifier|stat|resonance`) and a small uppercase tag
  (`Weapon`, `Modifier`, `Boon`, `Resonance`). Show `desc(rank)` for the rank being offered.
  Resonance cards: gold border (#ffd27a) and a soft gold glow. Keep 1–3 keys and click.
- Banner: `#banner` centred near the top, Cinzel, shows the latest `events.banners` entry for
  2.5 s with a fade.
- Boss bar: `#boss` under the HUD row while the boss is alive: name `The Molten Warden` and a
  wide hp bar.
- Victory: `#victory` overlay, heading `The Warden falls`, stats line like the death screen,
  button `Rise again` (restart). Enter/Space restarts here too.
- `main.ts`: autopick (in `?bot=1` and after `stress`) uses `botPick(world)`. Debug hook adds
  `grant(id: string, ranks = 1)` (calls `applyUpgrade` ranks times) and `boss()` which sets
  `world.directorEnabled = false`, grants the build `ember-bolt 5, cinder-orbit 5, ash-nova 5,
  forked-flame 3, kindled-wounds 3, wheel-of-cinders 1, funeral-pyre 1`, and spawns the boss
  250 units right of the player (`bossSlot` set).

### 9. Checks
- `tools/mechanics-check.ts`, bundled and run like `tools/sim-check.ts`
  (`"check:mechanics": "esbuild tools/mechanics-check.ts --bundle --platform=node --format=esm
  --outfile=node_modules/.cache/emberswarm/mechanics-check.mjs --log-level=warning && node
  node_modules/.cache/emberswarm/mechanics-check.mjs"`). Change `"test"` to
  `"npm run sim && npm run check:mechanics"`. Each scenario uses `new World(seed)` with
  `directorEnabled = false`, `invulnerable = true` unless stated, stationary input, and prints
  `ok   <name>` or `FAIL <name>: <detail>`; exit 1 if any fail. The check reads `w.events` after
  every step and then calls `w.clearEvents()`. Scenarios:
  1. `chain`: forked-flame 2; three imps with hpMul 100 at (120,0), (200,0), (200,90) from the
     player. Within 3 s, ≥ 3 distinct enemies have taken damage.
  2. `orbit`: cinder-orbit 1; one imp hpMul 100 at distance 64; its hp drops within 1.5 s.
  3. `nova`: ash-nova 1; one imp hpMul 100 at distance 60; step 3.4 s: `events.novas` fired at
     least once and the imp's hp dropped by ≥ 13.8.
  4. `burn`: `weaponsEnabled = false`; kindled-wounds 1; imp hpMul 100 at distance 300. Call
     `damageEnemy(i, 1, 0, 0, 'bolt')`, step 2.0 s: hp dropped by 1 + 8 ± 1.5.
  5. `pyre`: `weaponsEnabled = false`; pyre 3; 40 pairs of imps (hp 1), each pair 20 units apart, pairs ≥ 200 apart, all
     beyond 450 from the player; kill one of each pair via `damageEnemy(…, 'bolt')`; total
     explosions in events ≥ 10.
  6. `splinter`: splinter 1; one imp with hp 1 at (100, 0); within 1 s a bullet with kind 1 exists
     at least once (`bulletCount` of shards ≥ 2 on some step).
  7. `resonance`: set ranks cinder-orbit 3 and forked-flame 3; 20 calls of `rollChoices` all
     include `wheel-of-cinders`; with forked-flame 2 none do.
  8. `director`: `directorEnabled = true`, invulnerable, bot input, `botPick` on level-ups, step to
     t = 601 s: banners `They close in` ×4, `An elite stirs` ×4, `The ground grows hot` ×1,
     `The Molten Warden rises` ×1 in that time order with times within 0.1 s of their schedule;
     no regular (non-ring, non-elite, non-boss) spawn happened between 570.1 and 599.9 s;
     `bossSlot >= 0` at the end.
  9. `boss-telegraph`: invulnerable false, player hp 1e6, boss spawned at 150 units, stationary
     player, step 40 s: every hazard-caused damage to the player came ≥ 0.8 s after that hazard
     was created, and at least one cleave and one eruption hit the player.
  10. `boss-win`: spawn boss, set its hp to 1, `damageEnemy` it: `state === 'won'`; a further
      `step()` leaves `time` unchanged.
  11. `imp-spit`: `weaponsEnabled = false`; set `time = 200`; one imp at distance 250; step 7 s:
      at least one enemy shot was created, and `ewind > 0` was observed on that imp on an
      earlier step than the first shot.
- `tools/sim-check.ts`: use `botPick` for level-ups; default `--minutes 12`; add columns
  `boss y/n` (boss spawned), `won y/n`, `res` (resonances taken, comma list or `-`). Keep the
  existing fail rules (NaN, determinism, mean step ≤ 2 ms). Balance results are reported only,
  not gated.
- `tools/perf-check.mjs`: after `stress(n)` in stress scenarios, call
  `__game.grant` for the same build as `boss()` plus `pyre 3, splinter 3, cascading-ruin 1`
  (cascading-ruin requires splinter 2 + pyre 2; grant those first). Add a scenario
  `desktop-boss` (1280×720): call `__game.boss()`, warm 2.5 s, measure. Add flag
  `--max-cpu50 N` (default 10): FAIL if any stress scenario's cpu p50 exceeds N ms.
- `AGENTS.md`: update "Project layout" and the command list to describe the new files, URL/debug
  hooks and checks. Do not edit other sections.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm run sim -- --seeds 5 --minutes 12` exits 0; every seed line shows the `boss`, `won` and
   `res` columns; the last two lines start with `ok`.
4. `npm run check:mechanics` exits 0 and prints exactly 11 lines starting with `ok   `.
5. `npm test` exits 0.
6. `npm run check:perf -- --shots .handoff/shots` exits 0, prints 4 scenario lines
   (`desktop-bot`, `desktop-stress-500`, `phone-stress-500`, `desktop-boss`), and
   `ls .handoff/shots` lists `desktop-bot.png desktop-boss.png desktop-stress-500.png
   phone-stress-500.png`.
7. `git status --porcelain` lists only files from **Files to touch** (plus `.handoff/`).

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
- The sim (`src/sim/`, `src/content/`) must not touch the DOM, Pixi, `Math.random`,
  `performance.now` or `Date`; all randomness via `w.rng`. Same seed must replay identically.
- Performance rules from `AGENTS.md`: nothing expensive per sprite per frame; bake textures once;
  pool sprites and sim entities; no per-frame filters, `shadowBlur`, canvas composites or
  `Graphics` redraws.
- Every number in this plan is a design value: use it exactly. Do not change any number, phase,
  rank effect or the bot to make a run easier, harder, or to make a check pass. Balance is
  reported, not gated: never meet a target by removing, hiding, shrinking or making rare the
  feature it measures. A failing check is an acceptable outcome; a bent game is not. If a
  mechanics scenario cannot pass with the design values, report it instead of changing values.
- Original content only: no names, characters, items or art copied from other games.

## Out of scope

Audio, new art or Krea generation, meta-progression, more heroes or realms, damage numbers,
PWA, title screen, settings, balance tuning, changes to `.github/`.

## If blocked

If a step is impossible as written (e.g. an API does not exist in the pinned PixiJS 8.23.0, or a
mechanics scenario contradicts the design values), do the rest, leave that piece out or failing,
and explain in `.handoff/report.md` exactly what blocked it and what you would need.
