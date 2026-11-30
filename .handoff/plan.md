# Emberswarm: hero system and the Shadowblade (issues #12, #13)

## Goal

Add heroes (read `AGENTS.md` "Decisions" and the design-doc direction: a hero = a starting weapon,
a passive, and a lean in which upgrades get offered). Keep the Pyromancer exactly as today and add
the **Shadowblade**: fast, close-range, built around an arc slash and an aggressive dash. Choose
the hero on the start screen. With the Pyromancer, balance-harness results must stay **identical**.
All numbers are design values: use them exactly. Original names only.

## Files to touch

- `src/content/defs.ts` — `HeroDef` gains `startRanks`, `passive`, `offerWeights`; the Shadowblade.
- `src/content/tuning.ts` — `bigTargetMul.slash` (1.0, `allowed range 0.5–2.0`).
- `src/sim/world.ts` — start ranks from the hero; `'slash'` damage source; the passive.
- `src/sim/weapons.ts` — the `shade-arc` weapon.
- `src/sim/upgrades.ts` — `shade-arc` definition; `rollChoices` multiplies each candidate's weight
  by `hero.offerWeights[id] ?? 1` (on top of `ownedWeight`).
- `src/render/renderer.ts` — Shadowblade sprite (already in `public/assets/units/`), slash fx.
- `sfx/emberswarm.sfx`, `src/audio/sfx-router.ts` — `slash` sound.
- `src/main.ts`, `src/ui/hud.ts`, `index.html`, `src/style.css` — hero select on the start screen;
  `?hero=` URL flag (default `pyromancer`).
- `tools/balance/cli.ts`, `tools/balance/run.ts` — `--hero ID` (default `pyromancer`).
- `tools/mechanics-check.ts` — four new scenarios (49 total).
- `AGENTS.md` — "Project layout" and command list only.

## Steps

### 0. Setup
`npm ci`. Read `AGENTS.md`, `src/content/defs.ts`, `src/sim/world.ts` (constructor, `ranks`,
`damageEnemy`, dash), `src/sim/weapons.ts`, `src/sim/upgrades.ts` (`rollChoices`, weights),
`src/render/renderer.ts`, `src/main.ts`, `src/ui/hud.ts` (start screen), `index.html`,
`src/style.css`, `sfx/emberswarm.sfx`, `src/audio/sfx-router.ts`, `tools/balance/*.ts`,
`tools/mechanics-check.ts`.

### 1. Hero model
- `HeroDef` adds `startRanks: Record<string, number>`, `passive: string | null`,
  `offerWeights: Record<string, number>`, `portrait: string`, `title: string`.
- Pyromancer: `startRanks { 'ember-bolt': 1 }`, `passive null`, `offerWeights {}`, portrait
  `assets/portraits/pyromancer.jpg`, title `Mistress of the first fire` — behaviour identical to today.
- **Shadowblade**: sprite `shadowblade`, height 58, radius 12, speed 170, maxHp 85,
  `startRanks { 'shade-arc': 1 }`, passive `umbral-step`, portrait `assets/portraits/shadowblade.jpg`,
  title `The knife between embers`. `offerWeights`: 0.4 for `forked-flame`, `splinter`, `searing`,
  `long-fuse`, `ashen-echo`, `ember-lance`, `dawn-lance`; 0.5 for `ember-bolt`; 1.5 for
  `cinder-orbit`, `ash-nova`, `kindled-wounds`, `cinderfall`, `wide-ash`, `ashwalker`.
- `World` reads ranks from `hero.startRanks` (Pyromancer gives today's `{ 'ember-bolt': 1 }`).

### 2. Shade Arc (weapon, max 5, kind `weapon`)
Every 0.8 s (× `cooldownMul`): if a living enemy is within 110 units, slash toward the nearest one
(else along the last movement direction): every enemy whose centre is within radius 95
(× `areaMul`) and inside a 100° arc centred on that direction takes 16 × `damageMul` damage,
`source 'slash'` (add to `DamageSource`; it gets `bigTargetMul.slash`). Small knockback 20 / mass.
Push `events.slashes` (flat x, y, angle, radius, arc). R2: damage +30%. R3: arc 140°. R4: cooldown
0.6 s. R5: radius 120. Descriptions: R1 "Every 0.8 s, a shadow arc cuts the foes in front of you."
R2 "Arc damage +30%." R3 "The arc widens to 140°." R4 "Arc cooldown 0.6 s." R5 "The arc reaches farther."
Kindled Wounds, Pyre and resonances work on slash hits like any other source.

### 3. Passive: Umbral Step (Shadowblade only)
Dash cooldown ×0.6. While dashing, every enemy the player passes within 24 units takes 20 ×
`damageMul` damage (`source 'slash'`), at most once per enemy per dash.

### 4. Visuals and sound
- Shadowblade uses its own unit art (load it like the Pyromancer; the hero sprite comes from the
  hero def).
- Slash fx: a pooled sprite with `assets/fx/slash.webp` (load it like `fire-burst`), additive,
  rotated to the arc direction, scaled to the radius, fading over 0.18 s.
- Sound `slash` copied from Emberfall's bank exactly:
  ```
  sfx slash
    noise highpass 2600>780 dur=0.14 vol=0.14
    vary pitch=8 vol=10
    limit voices=4 gap=0.03
  ```
  Router: `events.slashes.length > 0` → `slash`.

### 5. Hero select
- Start screen gains a hero row above the pacts: two cards with portrait, name, title and a one-line
  summary (Pyromancer: "Bolts of ember from afar."; Shadowblade: "Close-range arcs; a dash that
  cuts."). Selected card highlighted (gold frame). Keys `←`/`→`. Persist in
  `localStorage['emberswarm.hero']` (try/catch). Restart keeps the hero; the death/victory `Pacts`
  button (now labelled `Hero & pacts`) returns to the start screen.
- `?hero=shadowblade` selects the hero for test URLs (which skip the start screen).
- Phone: hero cards side by side at 390 px (portrait 72 px), pacts below, no horizontal scroll.

### 6. Harness
`--hero ID` (default `pyromancer`) passed to every run's `World`. Bots unchanged; with
`--hero shadowblade` the build paths still run (bolt-based paths will just be weak — that is a
finding, not a bug).

### 7. Mechanics checks (46–49)
46. `shade-arc`: Shadowblade, two imps hpMul 100 at 60 units in front and 60 behind (relative to the
    nearest-enemy direction — put the front one slightly closer); after one slash the front imp lost
    hp and the rear one did not.
47. `umbral-step`: Shadowblade dash cooldown is 1.5 s; dashing through an imp hpMul 100 damages it once.
48. `offer-weights`: Shadowblade, 400 `rollChoices` calls from a fresh world: `forked-flame` is
    offered less than half as often as `cinder-orbit`.
49. `pyromancer-same`: a Pyromancer world's start ranks equal `{ 'ember-bolt': 1 }` and its first 20
    `rollChoices` match a world built the old way (no hero weights) for the same seed.
Prints 49 `ok` lines.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0; `npm run check:mechanics` prints exactly 49 lines starting with `ok   `.
4. `npm run balance -- --seed-start 101 --seeds 3 --jobs 3 --out /tmp/after.json --compare .handoff/ref/pact-101-3.json`
   prints `identical: yes` (Pyromancer default).
5. `npx toneweft check sfx` exits 0; `npx toneweft sfx sfx/emberswarm.sfx` exits 0 with 26 sounds
   and no `clip`/`spam-clip` (if it fails only because its browser cannot reach its own local
   server, say so and continue).
6. `npm run check:audio` exits 0; `npm run check:perf` exits 0.
7. `npm run balance -- --hero shadowblade --seed-start 101 --seeds 6 --jobs 3 --out /tmp/shadow.json`
   exits 0; report its table (no target required to pass).
8. `git diff --stat` shows only files from **Files to touch** (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to (the clone is discarded), but
  list every such file in the report under "outside the plan", one line each with why.
- Do not add npm dependencies. Do not change existing tuning values, upgrades, enemies, relics,
  pacts, targets, bots or harness measurements.
- The sim stays deterministic and DOM-free.
- Before starting any balance or perf run, append one line to `.handoff/progress.log`.
- The only checks to run are the Acceptance commands.

## Out of scope

More heroes, Shadowblade-specific bot build paths, Shadowblade balance tuning, new art.

## If blocked

Do the rest, report what blocked it, and stop.
