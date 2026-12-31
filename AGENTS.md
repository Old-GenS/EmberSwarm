# Emberswarm: notes for coding agents

The game is called **EmberSwarm** (owner's decision, 2026-12-08; repo `Old-GenS/Emberswarm`, folder
`~/code/emberswarm`, live at https://emberswarm.ogsapps.cc and https://uncleruckus19.itch.io/emberswarm).
This file is the brief: what the game is, why, what to reuse, and what was learned the hard way on
the sister project, Emberfall. The scaffold is built (see "Project layout" below).

## The game

A **bullet heaven** (Vampire Survivors / Brotato / Death Must Die style) set in the world of
**Emberfall** (repo `Old-GenS/Emberfall`, local `~/code/emberfall`, live at
https://old-gens.github.io/Emberfall/). You move; your hero attacks on its own; swarms escalate;
you level up and pick upgrades; a run ends at a realm boss. Dark gothic tone throughout: five doomed
realms, stained-glass colour accents, chiaroscuro.

### Why this game

Emberfall is a gothic auto-battler RPG. Its assets, music and tooling came out well, but the
gameplay felt *undynamic*. Emberfall's own balance tests showed why: on `main`, 4 of 17 targets fail —
Warden and Spiritcaller win bosses first try 90–91% of the time (target 50–90%), heroes reach bosses
with 94–96% health (target 40–85%), Pyromancer's normal fights last 5.8 s (target 6–30 s), and boss
fight length differs ~3× between classes. No tension, little that changes run to run, and the fight
is watched rather than played.

The owner's favourite indie games: FTL, Vampire Survivors, Bloons TD6, Brotato, Kingdom (Classic and
others), Death Must Die, Balatro. What they share, and what this game must deliver:
- short runs with constant small, meaningful decisions;
- a build that snowballs until it breaks the game (synergies, not just stat bumps);
- clear escalation and a payoff (boss, big numbers, screen full of effects);
- you are always doing something (moving, dodging, choosing).

Build an original game in this genre. Do not copy another game's names, characters, items, art or
specific mechanics wholesale.

### Decisions

- **The fun (owner-approved, 2026-11-29):** *you're always dodging a screen full of danger while
  your build snowballs; skill keeps you alive long enough for the build to pay off.* Judge every
  feature against this: it must add danger worth dodging, or make the build snowball, or both.
- **Platform: desktop and phone from day one.** WASD/arrows plus a floating touch joystick
  (appears where the thumb lands). Landscape-first layout that also works in portrait; the camera
  zoom keeps the same world area visible on any screen (`VIEW_HALF_DIAGONAL` in
  `src/render/renderer.ts`).
- **Build path:** the owner's agent scaffolds; gameplay chunks go to dsh via the `handoff` skill
  with runnable Acceptance.
- **Name:** EmberSwarm, capital E and S, in the game title, page titles and docs.
- **License (2026-12-08):** code MIT (`LICENSE`); art, music and sound all rights reserved
  (`LICENSE-ASSETS.md`); bundled fonts SIL OFL 1.1 (`public/assets/fonts/OFL.txt`). Copyright stansz.
  New fonts or third-party code need their license added there and a line in README "Credits".

### Playtest decisions (owner, 2026-11-30)

- Level-up Skip is on **X**, never a movement key; choice screens ignore held keys and keys pressed
  in their first 0.3 s (holding S used to skip level-ups).
- Sound effects stay **dark and quiet**, and are **one set in four groups** (`src/audio/sound-groups.ts`):
  danger is clearest, rewards are musical, the player's attacks are one soft family well under danger, constant
  sounds are barely there. The style is `boss`, `toll` and `chest`, which the owner loves (don't change them): soft
  D minor notes, a sawtooth with `lowpass` and a short `hold`; no hiss, realistic crashes or recordings. A new event
  first tries a sound that exists, or silence. `toll` always means a warning; a charged shrine plays `chest`.
  Silent on purpose: Brimstone Bell (never give it a sound), enemy shots, Sun Ward blocks, chills, breaking ice
  golems, lava vents, roots, and hits outside boss fights.
- **Pacts give power, not just embers**: each pact pairs a burden with a power boon.
- **Elites must be killable mid-run** so relics actually appear: 5× health, they hunt the player
  (minimum speed 95), the big-target multiplier applies to the boss only, and red/gold edge arrows
  point to live elites and dropped chests.
- The Shadowblade **rides a floating blade-board** and the Warden **glides on a floating sun-sigil
  dais** (the painted units have no walk cycle; heroes whose feet show need a mount).
- The Shadowblade **has two dash charges**: he can dash twice in a row, and one charge refills at a
  time on his normal dash cooldown.
- The Warden (tank) has one Shield Charge, Sunsteel Cleave and Sun Ward, and Wrath (2026-12-07:
  his sword is his basic attack; Ember Aegis was removed as a copy of Ash Nova).
- **Hero kits (2026-12-07):** every hero gets a passive, a signature weapon, two behaviour-changing
  hero modifiers, one hero resonance and a ban list on top of the shared pool; built one hero per
  run, the others byte-identical. A focused build path's core leaves out the hero's starting weapon
  (otherwise the focused danger bot commits to that path in every run), and homing never targets the
  foe it just hit or the boss.
- A **Build screen** on pause shows the run's choices.
- **Realm difficulty rises (2026-12-06):** the Whisperwood is meant to be harder than the Ashen
  Reach (owner-approved). Tune each realm to its own, stricter bar; do not flatten realm 2 to
  realm 1's numbers.
- **Map objects (2026-12-03):** no decorative props; no reliquaries; formations of 1–10 blockers;
  shrines. Scattered scenery that doesn't block felt cluttered and hid the small embers, so map
  objects are sparse (about one in view) and each must do something (block, buff). Blockers come in
  varied formations (cluster, wall with a gap, ring with entrances), not single pieces.
- **Each realm has its own trap: Ashen lava vents, Whisperwood thorn thickets, Frostveil black ice
  (2026-12-08).** Vents telegraph, then burn the player and enemies standing on them; thickets slow
  bodies; black ice speeds them while easing the player's turns. Each realm also has its own shrine
  art.

### Status (2026-11-30)

The first prototype milestone is done and well past it: M1 (harness and tuning), M2 (dash, five
enemy behaviours, elite affixes), M3 (reroll/banish/skip, relics, pacts) and M4's hero system with
the Shadowblade are on `main`, and M5 The Whisperwood (#14) is implemented as realm 2. Open:
Shadowblade balance and bot paths (#21), bots choosing relics (relic balance is unmeasured), the
name (#15). Balance on seeds 1–20 for the Pyromancer after the hero kit: 8 of 11 targets (T2 boss
reach, T6 path spread and T8 resonance timing miss); the Whisperwood no longer measures harder than
the Ashen Reach for her (see `docs/BALANCE.md`).

## Tech

- **Web, TypeScript, Vite**, deployed by **Cloudflare Workers** (static assets; Cloudflare is merging
  Pages into Workers) connected to the GitHub repo (build `npm run build`, output `dist`) on push to
  `main`, live at
  https://emberswarm.ogsapps.cc. GitHub Pages was retired on 2026-12-08. `.github/workflows/itch.yml` also uploads
  the build to itch.io (`uncleruckus19/emberswarm:html5`, via butler) on every push when the
  `BUTLER_API_KEY` repo secret is set. Vite `base: './'` keeps
  asset paths relative.
  Emberfall is also a PWA (`vite-plugin-pwa`), worth copying later.
- **Rendering: PixiJS (WebGL)**, recommended. A bullet heaven needs hundreds of enemies and
  projectiles at 60 fps, including on phones. Emberfall's Canvas 2D renderer struggled with ~5 lit
  units (see Performance lessons). Pin an exact PixiJS version.
- Keep game logic (simulation) separate from rendering so it can run headless for balance tests,
  like Emberfall's `tools/balance/`.

## Project layout

- `src/sim/` — the simulation: `world.ts` (pooled typed-array entities, spatial grid, player,
  dash charges/state and invulnerability, enemies, six enemy behaviours — charger telegraph/dash, caster
  fan, bomber fuse, crawler ground patches, clot split, rooter circle — bullets, enemy shots, circle/
  cone/line hazards, chests,
  burn, meteors, burning patches, Cinder Brand marks, elite affixes (haste, molten trail, warding
  aura, death nova), Kindling Heat into Blaze and the Sunfall kill counter, Afterimage shade cuts
  and Crescent waves, XP gems (nearby unpulled embers merge every 0.5 s, preserving value), level-ups (reroll/banish/skip charges and the banished list), chest relic choices
  (`chest` run state, owned `relics`, boon/cost effects), optional pre-run `pacts` with their
  burdens and boons (including the player's `armour` stat), `won`), `weapons.ts` (Ember Bolt, Ember Lance,
  Brimstone Bell, Cinder Orbit, Ash Nova, Shade Arc, Sunsteel Cleave, Sun Ward,
  fork/splinter/pyre/ashen-echo/cinderfall, relic projectile-count effects and resonances), `director.ts` +
  `src/content/waves.ts` (per-realm 10-minute phase tables and one shared schedule with
  realm-counterpart enemies, rings/elites with rolled affixes/lull/boss),
  `boss.ts` (Molten Warden cleave/eruption/furnace; Pale Stag rush/stampede/grace; Winter's Herald
  blizzard fan/ice spikes/frozen tomb with Long Night below half health), `upgrades.ts` (weapons, modifiers, stat
  boons, resonances; offers exclude banished ids and the hero's `bannedUpgrades`), `rng.ts` (seeded; the sim never uses `Math.random` or the clock), `bot.ts`
  (still/kiter/skilled bots, where the skilled bot engages the boss, avoids line hazards, adds a
  mild thicket/black-ice cost, routes embers and spends the dash, and closes to melee range and discounts
  crowds when the hero starts with Shade Arc or Sunsteel Cleave; `BOTS`,
  `BOT_PRIORITY`, per-hero build paths (`orbit-chain`/`nova-burn`/`splinter-pyre`/`lance-bell`/
  `bolt-sunfall` for the Pyromancer, `arc-nova`/`arc-orbit`/`arc-eclipse` for the Shadowblade,
  `cleave-ward`/`cleave-nova` for the Warden) and the
  committed `focused` draft used by danger runs; `chestPick` always takes the chest's level-up). `world.ts` also
  carries the read-only run counters `spawned`, `damageTaken` and `lastHurtBy`, plus the
  `events.damage` `[slot, amount]` stream the renderer turns into numbers. Fixed step
  `STEP = 1/60`. No DOM.
- `src/content/relics.ts` — the ten elite-chest relics: id, name, boon and cost (pure data; the sim
  applies the effects by id).
- `src/content/pacts.ts` — the five pre-run pacts: id, name, burden and power boon (pure data;
  each raises the run's pact rank).
- `src/content/realms.ts` — realm definitions: id/name/subtitle, ground texture and colours, music
  theme, per-realm shrine image and map-object weights, base phase table, the enemy type columns its
  phase mix refers to, boss type/banner, district themes and an optional `unlockedBy` prerequisite. Three realms:
  Ashen Reach (open), The Whisperwood (unlocked by Ashen) and The Frostveil (unlocked by the
  Whisperwood). `REALMS`, `realmById` (unknown ids
  fall back to `ashen-reach`) and `isRealmUnlocked`. Every run is one realm; the start screen picks
  it, `?realm=ID` forces one and ignores locks, and a win records the realm in `localStorage` so
  gated realms open.
- `src/content/objects.ts` — map-object data: cell size/chance and kind weights, blocker styles
  (19 blocker pieces in eight district themes, each with a signature landmark half the time: cathedral,
  graveyard, forge, ossuary, grove, circle, glacier, shrine-field; districts are centred on the start),
  formation counts/shapes/extent/gaps, thicket radius/art, black-ice radius, the Ashen lava-vent
  radius/draw size/period/telegraph and shrine charge/buff values.
- `src/sim/objects.ts` — deterministic hashed placement (own integer hash, never the sim `Rng`),
  3×3-cell activation/deactivation, a lazily rebuilt blocker lookup grid (bodies only test nearby
  blockers), 1–10-piece blocker formations (cluster, line with a gap, ring with entrances), blocker
  collisions and enemy steering, shrine charging/buffs, thickets that slow bodies, black ice that
  speeds bodies while easing the player's turns (neither blocks them), and Ashen lava vents whose
  hashed cycle telegraphs a circle that then burns the player and every enemy inside it.
- `src/content/defs.ts` — heroes (the Pyromancer with Ember Bolt, Kindling Heat, Seeking Embers,
  Cinder Brand and Sunfall; the Shadowblade with its Shade Arc, level-scaling Umbral Step,
  Afterimage, Crescent, Eclipse and offer lean; and the
  Warden with its Sunsteel Cleave, Sun Ward, Bulwark passive and offer lean), each with a `bannedUpgrades` list
  that offer rolls skip, enemies with a
  `behaviour` field (the Ashen roster plus the Whisperwood's spore mote, grey wolf, thornspitter,
  hollow treant, spore bloater and Pale Stag, and the Frostveil's rime imp, rime wolf, frost wraith,
  ice golem, frost bomber and Winter's Herald), dash/imp-spit/charger/caster/bomber/crawler/clot/
  rooter/shatter constants, chill/shatter values, elite affix and elite-health constants (pure data).
- `src/content/tuning.ts` — the first-pass balance knobs (XP curve, magnet, offer weighting, phase
  rate/hp multipliers, all three bosses' hp, player-facing enemy damage multiplier, thicket slow,
  black-ice speed, Ashen lava-vent player/enemy damage, big-
  target damage multipliers, the Pyromancer's heat group: heat per kill and level scaling, Blaze
  time/cooldown and Cinder Brand bonuses, the Shadowblade's melee group: arc damage/radius, dash
  cut and level scaling, Afterimage/Crescent damage, Eclipse orbit multiplier, slash-kill healing
  and max health, and the Warden's tank group: speed, health, armour,
  cleave, ward, Wrath and Shield Charge), each with its allowed range in a comment.
- `src/render/` — PixiJS 8: `bake.ts` bakes every texture once at load (downscaled units, white
  hit-flash silhouettes, shadows, orbs, gem, ring, enemy shot, hazard circle/cone, the Frostveil's
  glassy ice sheet, tileable ground);
  `renderer.ts` mirrors sim slots onto pooled sprites each frame (transforms and texture swaps only)
  including attack movement (`attackPose`: every enemy leans back through its windup and lunges on the frame the
  attack lands; the three bosses swap to painted `windup`/`strike` art listed in `units/manifest.json`, made with
  Krea 2 Turbo using the standing art as style reference at 0.8, then `remove_background`),
  including orbit embers (violet blade-stretched under Eclipse), Crescent waves, novas, slash arcs, telegraphs, boss, bright relic chests, off-screen edge
  arrows for chests (gold) and live elites (red), charger lines, enemy ground patches, elite affix
  glows/warding auras, the Pyromancer's Blaze glow and Cinder Brand marks, hero mounts (`MOUNTS`:
  the Shadowblade's blade-board with a violet wisp trail, the Warden's floating sun-sigil dais
  (`warden-dais.webp`, Krea) with gold embers),
  and map-object sprites (blocker formations, black-ice patches drawn as a baked glassy ice sheet,
  per-realm shrine altars and their charge rings, a dot arc that fills while charging, a swelling
  spirit flame and a capture burst, and Ashen lava-crack vent decals with an ember glow that
  brightens through the telegraph and flashes on eruption). The Frostveil draws 160 larger, faster
  snowflakes under the units at up to alpha 0.6. The hero tints pale blue while chilled. Brimstone Bell meteors use a dedicated
  falling gold meteor with a trail and an impact burst that the effects budget never fades, and a gold landing circle with a
  bell in it; the weapon makes no sound.
  Ember tiers by value (small ember, gold, glowing white-hot), enemy shots drawn above player fx
  with a dark rim, an effects budget that fades/shrinks player fx above 40 visible, and pooled
  `BitmapText` damage numbers (Off / Big targets / All, set on the Build screen or `?dmg=`).
- `src/input/input.ts` — keyboard (WASD/arrows, Space/Shift dash) + floating joystick + touch dash
  button. `src/ui/hud.ts` + `index.html` +
  `src/style.css` — DOM HUD, kind-tagged level-up cards (click or 1–3), reroll/banish/skip buttons
  (R/B/X, Escape cancels banish mode; held keys and keys pressed in the first 0.3 s are ignored), chest relic-choice overlay (click or 1–3), the Pyromancer's heat/Blaze bar, relic pills under
  the HP bar and the full Build screen on pause (hero, upgrades grouped with rank pips and
  current-rank text, relics, pacts, stats), banners, boss bar, dash
  cooldown ring/pips, pause
  (Esc/P/Tab/I or the touch pause button), sound/music toggles, death and victory screens with a
  compact build summary, and the
  start screen with hero cards and pact toggles (skipped by `?debug`, `?bot`, `?god` or `?seed`).
  A hidden **dev mode** for playtesting later content is switched on by tapping the start-screen
  title five times within 3 s or with `?dev=1` / `?dev=0`; it persists in
  `localStorage['emberswarm.dev']`. While on, a fixed `DEV` badge shows, every realm is selectable,
  and the start screen offers god mode, start-at (0:00 / 5:00 / 9:30 boss) and start-level
  (1 / 10 / 20) choices saved in `emberswarm.devopts`; the pause Build screen gains god mode, +1 /
  +5 levels, summon boss (no free upgrades), a 1×/2×/4× speed cycle and a Build tester (add/remove
  upgrade ranks, switch each upgrade's offers off). The start-at fast-forward
  runs the sim with the skilled bot and focused picks before the first frame, then hands control
  back. Bots, balance runs and normal play never read these keys.
- `src/audio/` — `audio.ts` (Toneweft's `GameAudio` mixer with this game's settings; it finds songs and
  sounds by address), `sfx-router.ts` (sim events and run-state transitions → sounds/cues; for half a second after a danger
  sound, attacks and constant sounds play at half volume), `sound-groups.ts` (each sound's group). `public/sounds.sfx` is the
  sound bank; `public/music/` has the Toneweft songs the game plays and their baked audio files; `music/` has
  songs for later realms and `music/CUES.md`, the cue sheet.
- `tools/balance/` — the balance harness: `cli.ts` (argument parsing, worker pool, console
  summary, JSON + HTML report), `run.ts` (one deterministic run → `RunStats`), `targets.ts` (T1–T11),
  `report.ts` (inline-SVG report + compare). Measures danger (three bot tiers) and build power
  (god-mode build paths); it does not tune the game.
- URL flags: `?debug=1` exposes `window.__game` (`world`, `stress(n)`, `bot()`, `grant(id, ranks)`,
  `boss()`, `cpuMs`); `?audiodebug` (or `?debug=1`) also exposes `window.__audio` (`state`, `theme`,
  `intensity`, `counts`); `?seed=N`, `?bot=1` (autopilot + `pickBy('focused')`), `?god=1` (no contact damage),
  `?hero=ID` (default `pyromancer`), `?realm=ID` (selects a realm and ignores locks),
  `?dev=1` / `?dev=0` (switch and remember dev mode), `?speed=N` (integer 1–16, default 1;
  `[`/`]` halve/double with `?debug=1`).

Commands:
- `npm run dev` / `npm run build` (typecheck + Vite build).
- `npm run sim`: headless 12-minute runs of the sim with the bot over several seeds; prints
  survival time, level, kills, peak enemies, whether the boss spawned/was won, resonances taken and
  step cost; fails on NaN, non-determinism or mean step > 2 ms. Flags `--seeds N --minutes M`.
- `npm run check:mechanics`: headless assertions for chain, orbit, nova, burn, pyre, splinter,
  resonance offers, the wave schedule, boss telegraphs, boss win, imp spit, lance, lance-once, bell, echo,
  cinderfall, last-rite, dawn-lance, big-target on the boss, elite health, dash movement, dash
  invulnerability, dash cooldown, charger, caster, bomber, crawler, clot, the four elite affixes,
  reroll, banish, skip, chest rerolls and chest choice, relic-policy, plus Glass Ember, Hollow Crown, Wick of
  Haste, Martyr's Bell and Thorned Crown, the five pacts' burdens and boons, shade-arc,
  umbral-step, shadowblade-heal, afterimage, crescent, eclipse, umbral-scale, shadowblade-bans, cleave, cleave-slam, sun-ward-block, sun-ward-reflect,
  sun-bastion, warden-bans, wrath, shield-charge, thornguard, warden-identity,
  hero offer weights, Pyromancer parity, kindling-heat, seeking-embers, cinder-brand, sunfall,
  hero bans, gem merging, object placement, districts,
  blocker/player/enemy/shot collisions, formations, shrine buffs, realm defaults/unlocks, the rooter,
  line hazards, thicket slow, the Pale Stag, a Whisperwood run, the Frostveil realm/defaults/unlocks,
  black ice, chill, shatter, the Herald's telegraphs, a 12-minute Frostveil run, vent placement, the
  vent cycle, per-realm shrine files, how often the warning bell rings in each realm and the dev helpers; prints 99 lines.
- `npm test` = the pasted-code check, the bake check, `npm run sim` and `npm run check:mechanics`.
- `npm run balance`: headless balance harness. Flags `--seeds N` (default 20), `--seed-start N`
  (default 1; seeds are `N .. N+seeds-1`), `--jobs N` (default `min(4, cpus)`), `--hero ID`
  (default `pyromancer`), `--realm ID` (default `ashen-reach`), `--out FILE`
  (default `balance-report/latest.json`; HTML beside it),
  `--ladder` (realm ladder: every hero × realm, skilled bot, default 40 seeds from 101; each hero must
  step down realm by realm inside the bands Ashen 40–60%, Whisperwood 25–45%, Frostveil 15–35% win;
  `--realms ID,ID` limits the table and step-down check to the listed realms),
  `--compare FILE` (previous JSON: per-target deltas + `identical`), `--strict` (exit 1 on any
  failing target), `--relics` and `--pacts` (opt-in single-choice measurement: one relic per run
  with the bot taking it at a chest that offers it, or one pact sworn, plus a baseline; defaults to
  `balance-report/relics.json` / `balance-report/pacts.json`; same `--seeds`/`--seed-start`/`--jobs`/
  `--hero`/`--realm`/`--out`, table + JSON, no targets). Matrix: danger
  (`still`/`kiter`/`skilled`, `focused` picks, god off) and build
  power (`skilled`, `orbit-chain`/`nova-burn`/`splinter-pyre`/`stats`/`lance-bell`/`bolt-sunfall`,
  god on). Reports T1–T11
  PASS/FAIL with survival, swarm, boss-duration, levelling-pace and resonance charts. T9/T10 check
  the god-mode levelling curve at minutes 6 and 10; T11 requires every path's median boss kill ≥ 45 s.
  Failing targets are expected findings, not something to fix by bending the game.
- `npm run bake`: saves the songs in `public/music/` as audio files beside them (mono, under 50 MB of memory
  each). Run it after editing a song or moving to another Toneweft version, and commit the files: `npm run build`
  and `npm test` fail when they are out of date. Needs `ffmpeg` and a Chromium browser.
- `npm run check:sfx`: `npx toneweft check public/sounds.sfx` plus the rendered SFX table (length, peak, loudness,
  repeat stacking); fails on clipping.
- `npm run check:mix`: plays bot fights (three heroes, three realms, a boss) through the real `SfxRouter`, renders each
  sound group offline with Ashen's music, and prints loudness by sound (also as a phone plays it) and by group, sounds
  a second, and how far danger stands out over the rest. Fails when a group is out of its place or a sound has no
  group. Run it after any change to a sound or to when one plays.
- `npm run check:audio`: builds, then drives the game in headless Chromium and checks the running
  AudioContext, run/boss/death sounds and the play-rate cap via `window.__audio`; prints 5 lines.
- `npm run check:perf`: builds, then headless Chromium scenarios (`desktop-bot`,
  `desktop-stress-500`, `desktop-stress-dmg`, `phone-stress-500`, `desktop-boss`, `desktop-warden`,
  `desktop-speed`)
  with rAF stats and `cpu` (JS ms per frame
  in sim + sprite updates). Fails when a stress scenario's cpu p50 exceeds `--max-cpu50` (default
  10 ms). Flags `--enemies N --seconds S --shots DIR --only NAME --css '<ablation css>'`. Software
  raster makes a near-empty 1280×720 canvas cost ~33 ms per frame here (measured: hiding the canvas
  gives steady 16.7 ms), so read `cpu` for our code and compare fps only before/after.

Performance (2026-11-30): sim step mean ~0.05 ms; 500-enemy stress CPU p50 about 3–8 ms per
frame in headless Chromium (includes catch-up sim steps because headless frames are slow).

### Balance workflow (learned on this project)

`docs/BALANCE.md` is the balance log: targets, knobs, current result and history. Update it in the
same commit as any change that moves balance.

- Tune only knobs in `src/content/tuning.ts`, each with an `allowed range` comment; freeze the rest.
- **Tune on held-out seeds** (`--seed-start 101`, 16–20 seeds per round) and **verify on seeds 1–20**
  (and 1–40 when results sit near target edges). 8–12 seeds per round fitted noise more than once.
- For changes that should not move balance (UI, features bots don't use), make a 3-seed reference
  first and require `--compare` to print `identical: yes`. Keep bot-only choices deterministic and
  roll new randomness from a separate seeded `Rng` so bot runs stay byte-identical.
- In dsh-vm runs, long balance runs write nothing until they finish: have dsh append to
  `.handoff/progress.log` before each run and raise `DSH_VM_STALL_MIN` (30), or the stall watchdog
  stops the VM. Run with `DSH_VM_CPUS=3 DSH_VM_MEMORY=4g`.
- **dsh runs must never lose work (owner rule, 2026-12-08).** The handoff skill keeps its
  110-minute VM limit. Every plan writes its balance JSON and other outputs to `.handoff/results/`
  in the clone (never `/tmp`, which vanishes with the VM) and appends each step's outcome to
  `.handoff/report.md` as it goes. Size each run to finish in ≤ 80 minutes (a balance run takes
  6–8 min in the VM): split tuning into one round or one hero per run.
- A danger bot that runs from everything mis-measures features that need engagement (elites,
  chests); check such features with a targeted simulation, not just the target table.

Art kept for later levels: `art/candidates/` holds Krea images generated for the Ashen Reach but not
used (ground tiles A/C/D, the iron frame pair, and `props/crack.webp`, a keyed lava-crack decal; the other props became district blockers). Not shipped; move into `public/assets/` when a level
uses one.

## Performance lessons from Emberfall (read before writing the renderer)

Emberfall battles lagged badly with only 3–5 units. The causes, all in its `src/sprites/finish.ts`,
`src/art.ts`:
- A per-unit "lighting" pass (ground gradient, colour multiply, grain overlay, rim light,
  re-masking: ~8 full-canvas composite ops on a 360×380+ offscreen canvas) re-ran **every frame**
  because its cache key contained `time`.
- `shadowBlur` on the per-frame `drawImage` (a Gaussian blur of the whole sprite every frame).
- `ctx.filter = 'brightness(...)'` on unit draws for hit flashes and attack smears (~20% of frame time).
- Offscreen canvases sized up to 2.5× for big units (huge on high-DPR phones).

Fixes that worked: bake each unit's lit look **once per pose** (idle, attack), then apply motion
(bob, sway, lean, squash) as a transform at draw time; replace blur shadows with a quarter-size
silhouette scaled up; pre-tint flash silhouettes instead of using filters; cap resolution.

**Rules for this game:** nothing expensive per sprite per frame. Bake effects into textures once;
batch draws; no per-frame canvas filters, `shadowBlur` or full-canvas composites per entity; pool
enemies and projectiles; measure early.

**Measuring:** Emberfall's `tools/battle-perf.mjs` (`npm run check:perf`) drives the built game in
headless Chromium, keeps battles alive, records rAF frame stats (fps, p50, p95, max, frames over
50 ms) and saves screenshots. Copy that approach. Caveat: headless Chromium here has no GPU (software
raster), so absolute fps is pessimistic; compare before/after, and confirm on a real device. To find
hot spots: CDP `Profiler`, wrapping `drawImage` to attribute time to call sites, and ablation
(no-op one draw layer at a time and re-measure).

## Assets to reuse from Emberfall

All original, made for Emberfall; copy what you need from `~/code/emberfall`:
- `public/assets/units/` — **25 painted unit sprites** (`<id>.webp`, some with `<id>-attack.webp`)
  plus `manifest.json` (feet anchor, height). Heroes: warden, pyromancer, shadowblade,
  spiritcaller; ally: spirit-wolf; enemies and bosses: ash-hound, cinder-imp, magma-brute,
  molten-warden, bramble-stalker, spore-wisp, hollow-treant, pale-stag, frost-wraith, ice-golem,
  rime-wolf, winters-herald, drowned-acolyte, coral-sentinel, tide-revenant, leviathan-eye,
  void-knight, ash-seraph, dusk-wyrm, ashen-king. Facing right, side three-quarter view.
- `public/assets/realms/` — 5 realm backdrops (ashen-reach, whisperwood, frostveil,
  sunken-sanctum, ember-throne), 16:9 jpg.
- `public/assets/fx/` — 15 painted effect sprites (slash, fire-burst, frost-shatter, heal-bloom,
  holy-flare, shield-ring, ult-explosion, crit-star, …), webp on black for additive blending.
- `public/assets/portraits/` (4 hero portraits), `public/assets/ui/title-bg.jpg`,
  `public/assets/fonts/` (Cinzel, Cormorant Garamond, Inter), `public/icons/`.
- Unit/realm/boss names, palettes and lore live in Emberfall's `src/data.ts` (`LOCATIONS`, classes).
- Bullet heaven needs top-down or side-view sprites that read at small size, and probably walk
  cycles. The painted units are single idle/attack frames; transform-based bob/squash works for
  swarms, but new art may be needed. Decide after the prototype.

## Art pipeline (Krea)

Generate images with Krea from Bash: `node ~/.config/krea-mcp/krea.mjs tools | call <tool> '<json>'`
(already signed in; token in `~/.config/krea-mcp/state.json`). Key tools: `list_models`,
`get_model_schema`, `generate_image`, `get_job`, `remove_background`, `get_balance`. Free plan, about
100 units/day; cheapest model `krea/krea-2/medium-turbo` (2 units, 1K only); max 4 jobs at once;
use `preflight: true` for free price quotes. Do not propose new sessions, TUIs or connectors for Krea;
if a re-login is needed, run `login`, give the owner the link, then `finish <callback url>`.

Emberfall's prompt pack and prep pipeline are reusable:
- `docs/unit-art.md` — rules for character images (flat `#00FF00` or `#FF00FF` background,
  framing, facing right, lighting) and the **style block** that keeps everything consistent:
  "Dark gothic fantasy character illustration, painterly digital painting with confident dark ink
  linework, rich jewel tones glowing against deep shadow, stained-glass colour accents, dramatic
  chiaroscuro…".
- `tools/units/` (`npm run units:prepare`) — keys out the background, trims, finds the feet,
  writes webp + manifest.
- Effects: prompt "small compact … in the exact center … occupying only the middle third,
  surrounded by a large empty pure black background", creativity raw; then `tools/fx/picks.json` +
  `npm run fx:prepare`.

## Audio pipeline (Toneweft)

All music and sound effects are synthesized from text with **Toneweft** (repo `Old-GenS/toneweft`,
local `~/code/toneweft`), installed from npm at an exact version in `package.json`
(`npm install --save-exact toneweft@<version>`). After installing or moving to a new version, copy its agent skill from `node_modules/toneweft/skills/` to
`.claude/skills/toneweft/` and read it. Do not edit `node_modules/toneweft`; engine bugs and
features go to the Toneweft repo.

- **Songs** (`.song`, one looping file per theme; boss parts on tracks marked `layer=boss`, faded in
  with `audio.setIntensity(true)`). They play live after an edit and from baked files otherwise. Check with `npx toneweft check <song>`
  (notes, levels and loop, ending in a list of things to fix; `check <dir>` gives a quick line per song); audition with
  `npx toneweft audition <dir> --host` (Seam button for loop points, layer toggles, notes saved to
  `notes.md`).
- **SFX** (`.sfx`, one block per sound, `tone`/`noise`/`notes` layers, `vary`, `limit`). Check
  with `npx toneweft check <dir>` and `npx toneweft sfx <file>` (peak, loudness, repeat stacking).
  For a bullet heaven, `limit voices=… gap=…` matters: hundreds of hits per second must not stack.
- Emberfall's 7 songs (`music/*.song`) and 19 SFX (`sfx/emberfall.sfx`) can be reused directly.
  `music/CUES.md` is the cue sheet.

**Musical direction (owner-approved): dark gothic, not upbeat.** Organ and choir pads, tolling
bells, low bowed strings, cello leads, falling chromatic lament basses, sparse low toms/timpani
(half time), minor/modal keys (mostly D minor), no bright major resolutions, no busy hi-hats.
SFX in the same voice: D-minor pitches, bell tolls (sine plus ×2.76 and ×5.4 partials), low
registers, breathy noise, cathedral reverb on magic and stingers, dry combat hits. A bullet heaven
is faster than Emberfall, so a run's music can drive harder, but in this palette. The owner liked
Emberfall's `menu` song (sparse, mournful).

The mixer (buses, themes, boss layer, reverb, volumes) is Toneweft's `GameAudio`, shared with Emberfall;
this repo only holds its songs, sounds and levels. Never copy audio code between the games or from
Toneweft: if the mixer lacks something, add it there. `npm test` runs `toneweft copies`, which fails
on pasted code.

**Loudness (learned the hard way):**
- Level songs by **perceived** loudness, not RMS: BS.1770 K-weighted, gated LUFS. Plain RMS counts
  the silence between notes, so sparse songs got over-boosted and busy ones under-cut. Emberfall
  takes the meter from `toneweft/tools/loudness`, and its `tools/music-check.mjs` measures each theme in the built game (K-weighting biquads → capture →
  gated LUFS) with a per-theme gain (`gainDb` in `THEMES`) and a `levels` check that fails beyond
  ±2 LU.
- Emberfall's mix: music base layers at **−38.5 LUFS** on the music bus, combat SFX about
  **−36.6 LUFS** (music ~2 LU under the hits), UI clicks quieter (~−46). Music was first set too
  quiet (−43.5); the owner wanted it louder at max volume, for more slider range.

## How the owner works (follow these)

- **Commit and push as soon as work is done.** Create the GitHub repo for a new project right
  away. Branch only if asked.
- **Check before explaining.** Read logs, code and measurements before stating a cause; measure,
  don't guess (every Emberfall fix that worked started with a measurement).
- **Clean up after tests:** delete browser profiles, temp dirs, screenshots and `dist` you created.
- **Prefer handing implementation to dsh** (DeepSeek harness) through the `handoff` skill to save
  tokens: write `.handoff/plan.md` with exact files, steps and runnable Acceptance commands, let dsh
  implement in a throwaway microVM, then verify yourself (rerun Acceptance, read the diff, look at
  screenshots) before applying, committing and pushing. Keep `.handoff/report.md`,
  `.handoff/last-run.log` and `.handoff/shots/` git-ignored.
- **When tuning balance numbers** (via dsh or anyone): list the exact knobs, each with an allowed
  range, and freeze everything else; pin the designed values of the feature being tuned; put the
  balance tests in Acceptance; and state: "Never meet a target by removing, hiding, shrinking or
  making rare the feature it measures. A failing target is an acceptable outcome; a bent game is
  not." (Emberfall's automated tuning repeatedly "passed" by bending the game.)
- Browser checks: Chromium at `/usr/lib64/chromium-browser/chromium-browser`; drive it with
  `playwright-core` (pin the version) and a tiny static server over `dist/`, like Emberfall's
  `tools/*-check.mjs`. Expose a debug hook behind a URL flag (Emberfall uses `?debug=1` and
  `?audiodebug`) so checks can reach game state.
- The owner can't hear or see what you can't measure: report what was not verified by ear or eye
  and ask for a listen or a play.
