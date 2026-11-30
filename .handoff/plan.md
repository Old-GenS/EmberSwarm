# Emberswarm: a bigger upgrade pool

## Goal

The level-up pool is about 60 ranks. Balance work showed that levelling fast enough for builds to
keep up exhausts the pool before the boss, and slowing levelling makes builds fall behind (issue
#17). Grow the pool to about 90 ranks with new upgrades that change **how** attacks work (read
`AGENTS.md` first: "Decisions" — the fun is dodging while the build snowballs).

Adds: 2 weapons, 2 modifiers, 1 stat boon, 2 resonances, higher rank caps on 4 boons; their
visuals, sounds, mechanics checks, a fifth bot build path and balance-harness coverage. All
numbers below are design values: use them exactly. **Tuning knobs in `src/content/tuning.ts` and
all existing upgrade effects stay unchanged.**

## Files to touch

- `src/sim/upgrades.ts` — new definitions, raised caps.
- `src/sim/weapons.ts` — new weapon and modifier behaviour.
- `src/sim/world.ts` — bullet kind 2 (lance), meteor and patch pools, new events, `areaMul`/life hooks.
- `src/render/bake.ts`, `src/render/renderer.ts` — new pooled sprites.
- `sfx/emberswarm.sfx`, `src/audio/sfx-router.ts` — three new sounds.
- `src/sim/bot.ts` — `PickId` gains `'lance-bell'`; `BOT_PRIORITY` gains the new ids.
- `tools/balance/cli.ts`, `tools/balance/targets.ts` — the fifth build path.
- `tools/mechanics-check.ts` — six new scenarios.
- `tools/perf-check.mjs` — stress build grants the new upgrades.
- `src/main.ts` — `boss()` debug build unchanged; nothing else unless needed for the above.
- `AGENTS.md` — "Project layout" and command list only.

## Steps

### 0. Setup
`npm ci`. Read `AGENTS.md`, `src/sim/upgrades.ts`, `src/sim/weapons.ts`, `src/sim/world.ts`,
`src/render/renderer.ts`, `src/render/bake.ts`, `src/audio/sfx-router.ts`, `sfx/emberswarm.sfx`,
`.claude/skills/toneweft/SKILL.md`, `src/sim/bot.ts`, `tools/balance/*.ts`,
`tools/mechanics-check.ts`, `tools/perf-check.mjs`.

### 1. New weapons
- **`ember-lance`** (weapon, max 5): every 2.2 s (× `cooldownMul`), fire a lance from the hero
  along the hero's last non-zero movement direction (default +x). Lance = bullet kind 2: speed 300,
  life 1.6 s (× `lifeMul`, Step 3), collision radius 10, damage 22 × `damageMul`, unlimited
  pierce, hits each enemy at most once (track per-lance hit set; a small fixed array of up to 64
  enemy slots per lance is fine), `source 'lance'` (add to `DamageSource`). R2: a second lance in
  the opposite direction. R3: damage +40%. R4: cooldown 1.6 s. R5: collision radius 15 and
  damage +30%. Push `events.lances++`.
  Desc: R1 "Every 2.2 s, a lance of flame pierces everything in your path." R2 "A second lance
  flies behind you." R3 "Lance damage +40%." R4 "Lance cooldown 1.6 s." R5 "Lances grow wider; damage +30%."
- **`brimstone-bell`** (weapon, max 5): every 4.0 s (× `cooldownMul`), a bell tolls and calls 3
  meteors onto distinct random living enemies within 320 units (fewer if fewer exist; `w.rng`).
  Each meteor lands 0.5 s later at the target's position **at call time**, dealing 30 ×
  `damageMul` in radius 50 × `areaMul`, `source 'meteor'`. Pool `MAX_METEORS = 32` (`mx, my,
  mtimer, malive`). R2: +1 meteor. R3: radius 65. R4: damage +40%. R5: cooldown 3.0 s and +1
  meteor. Push `events.bells++` per toll and `events.meteors` (flat x,y,r) per impact.
  Desc: R1 "Every 4 s, a bell calls 3 meteors down on nearby foes." R2 "One more meteor." R3
  "Meteor blast radius 65." R4 "Meteor damage +40%." R5 "The bell tolls every 3 s; one more meteor."

### 2. New modifiers
- **`ashen-echo`** (modifier, max 3): when an Ember Bolt (kind 0) reaches the end of its life
  without being freed by a hit, it bursts: radius 35 × `areaMul`, damage = that bolt's damage ×
  0.4 / 0.55 / 0.7, `source 'explosion'` (can trigger pyre). Push to `events.explosions`. Desc:
  "Bolts that miss burst into embers for {40/55/70}% damage."
- **`cinderfall`** (modifier, max 3, `requires: [['kindled-wounds', 1]]`): an enemy killed by
  `source 'burn'` leaves a burning patch at its feet: radius 30 × `areaMul`, lasting 2 / 3 / 4 s.
  Every 0.25 s a patch sets burn (3 s at the current `kindled-wounds` dps) on every enemy inside
  it, which does not refresh the source of the burn (`source 'burn'` rules as today). Pool
  `MAX_PATCHES = 32`, oldest replaced when full. Desc: "Foes that burn to death leave burning
  ground for {2/3/4} s."

### 3. New stat boon and raised caps
- **`long-fuse`** (stat, max 3): `stats.lifeMul` (new, starts 1) += 0.2 per rank; multiplies Ember
  Bolt and shard life and lance life. Desc: "Bolts and lances fly 20% farther."
- Raise `maxRank`: `kindling` 5 → 8, `quickflame` 5 → 8, `wide-ash` 3 → 5, `ember-heart` 5 → 6.
  Effects per rank unchanged.

### 4. New resonances
- **`last-rite`** (`requires: [['brimstone-bell', 3], ['pyre', 2]]`): every enemy killed by a
  meteor explodes as pyre does, ignoring the pyre chance; the bell calls +1 meteor. Desc: "Meteor
  kills always erupt; the bell calls one more meteor."
- **`dawn-lance`** (`requires: [['ember-lance', 3], ['forked-flame', 2]]`): when a lance's life
  ends, it splits into 3 Ember Bolts (kind 0) at 0°, +30° and −30° from its heading, each with
  damage = lance damage × 0.5, `bchain = forked-flame rank`, life 0.8 s. Desc: "Lances split into
  three forking bolts when they fade."

### 5. Visuals (`bake.ts`, `renderer.ts`) — baked once, pooled, no per-frame filters or Graphics
- Lances: the bullet pool already has one sprite per slot; for kind 2 use the bolt orb texture,
  additive, scale (2.6, 0.8 × radius/10), rotation along velocity, `tint 0xffd27a`.
- Meteors: per meteor slot, a ground marker (the hazard-circle texture, `tint 0xffb070`, alpha
  0.35, scaled to the blast radius) plus a falling orb (bolt orb texture, additive, scale 1.4)
  drawn at `(mx, my − 220 × mtimer / 0.5)`. Impacts reuse the fire-burst fx sized to the radius.
- Patches: hazard-circle texture, `tint 0xff6a20`, alpha 0.3 fading out over the last 0.5 s.
- Player-owned markers must read differently from boss telegraphs: boss hazards stay red-orange
  with their rim; meteor markers are gold and dimmer.

### 6. Sounds (`sfx/emberswarm.sfx`, `src/audio/sfx-router.ts`)
New sounds, in the bank's voice (header comment): `lance` (low airy whoosh, 0.25 s, limit
voices=2 gap=0.1), `bell` (small high bell on A4 with ×2.76 partial, soft, 0.6 s, verb 0.4,
limit voices=1 gap=0.5), `meteor` (thud + crumble, 0.3 s, limit voices=3 gap=0.06). Loudness
(`npx toneweft sfx` loudness column): `bell` ≤ `telegraph` − 6 dB (it must never be mistaken for
the boss warning); `lance` ≤ `hit`; `meteor` ≤ `explode`. Router: `events.lances > 0` → `lance`,
`events.bells > 0` → `bell`, `events.meteors.length > 0` → `meteor`.

### 7. Bot and harness
- `bot.ts`: `PickId` adds `'lance-bell'` with priority `dawn-lance, last-rite, ember-lance,
  brimstone-bell, forked-flame, pyre, ember-bolt, long-fuse, kindling, quickflame, wide-ash,
  ember-heart` (fallback `BOT_PRIORITY`). Insert into `BOT_PRIORITY` (keep existing relative
  order): `dawn-lance` and `last-rite` right after `cascading-ruin`; `ember-lance` and
  `brimstone-bell` right after `kindled-wounds`; `ashen-echo`, `cinderfall` right after `splinter`;
  `long-fuse` right after `searing`. The `stats` path must not pick the new weapons, modifiers or
  resonances (same rule as today).
- `cli.ts` BUILDS adds `'lance-bell'`; `targets.ts` BUILDS adds `{ pick: 'lance-bell', resonance:
  'dawn-lance' }`. Targets' definitions are otherwise unchanged.
- `perf-check.mjs`: the stress build also grants `ember-lance 5, brimstone-bell 5, ashen-echo 3,
  kindled-wounds 3, cinderfall 3, long-fuse 3, last-rite 1, dawn-lance 1` (grant prerequisites
  first).

### 8. Mechanics checks (`tools/mechanics-check.ts`, same style as the existing 11)
12. `lance`: ember-lance 1, five imps hpMul 100 in a row at x = 80..240 (y = 0), hero moving +x
    for one step then still; within 1.5 s all five took damage.
13. `bell`: brimstone-bell 1, 3 imps hpMul 100 within 200; within 4.6 s `events.meteors` fired ≥ 3
    impacts, and each impact came ≥ 0.5 s after its toll.
14. `echo`: `weaponsEnabled = false`, ashen-echo 1, no enemies; spawn one Ember Bolt (kind 0)
    with `spawnBullet` heading +x; when its life ends an explosion event occurs at its position.
15. `cinderfall`: kindled-wounds 1, cinderfall 1; kill an imp via burn (hp 1, one burn tick);
    a patch exists afterwards, and a second imp hpMul 100 standing in it starts burning within 0.5 s.
16. `last-rite`: grant brimstone-bell 3, pyre 2, last-rite 1; meteors that kill imps (hp 1) produce
    an explosion event for every meteor kill.
17. `dawn-lance`: grant ember-lance 3, forked-flame 2, dawn-lance 1; when a lance expires, 3 kind-0
    bullets spawn at its position.
Prints 17 `ok` lines when all pass.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0; `npm run check:mechanics` prints exactly 17 lines starting with `ok   `.
4. `npx toneweft check sfx` exits 0 with `0 parse errors`; `npx toneweft sfx sfx/emberswarm.sfx`
   exits 0, lists 22 sounds, no `clip`/`spam-clip`, and meets Step 6's loudness rules. (If the
   latter fails only because its browser cannot reach its own local server, say so and continue.)
5. `npm run check:audio` exits 0 (5 ok lines).
6. `npm run check:perf` exits 0 (stress cpu p50 gate still 10 ms).
7. `npm run balance -- --seeds 4 --jobs 3 --out /tmp/pool.json` exits 0 and prints 8 config lines
   (3 danger + 5 build) and 11 target rows. Report the table; no target is required to pass.
8. `node -e` is not needed: `grep -c "maxRank" src/sim/upgrades.ts` prints 26 (21 today + 5 new).
9. `git status --porcelain` lists only files from **Files to touch** (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to (the clone is discarded), but
  list every such file in the report under "outside the plan", one line each with why.
- Do not add npm dependencies. Do not edit `node_modules/toneweft`, `music/`, or `src/content/tuning.ts`.
- The only checks to run are the **Acceptance** commands; don't write or run extra end-to-end tests.
- Existing upgrade effects, weapons, enemies, waves, boss, targets T1–T11 and tuning knobs stay
  unchanged. New upgrades use exactly the numbers above. If a number seems wrong, report it;
  do not change it.
- The sim stays deterministic and DOM-free; all randomness via `w.rng`.
- Performance rules from `AGENTS.md`: bake textures once, pool everything, no per-frame filters,
  `shadowBlur`, canvas composites or `Graphics` redraws.
- Original content only.
- Run time: a balance run with 4 seeds takes a few minutes. Before starting any balance or perf
  run, append one line to `.handoff/progress.log`.

## Out of scope

Balance tuning (pass 3 comes after this), relics, new enemies, art generation, music.

## If blocked

If a step is impossible as written, do the rest, leave that piece out or failing, and explain in
`.handoff/report.md` exactly what blocked it.
