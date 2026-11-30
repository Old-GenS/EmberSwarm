# Emberswarm: killable elites, visible relic chests, pacts that give power

## Goal

Two playtest findings from the owner (read `AGENTS.md` "Decisions" first):

1. **The owner never saw a relic.** Elites are too tanky: 15× health, and `bigTargetMul.bolt = 0.5`
   (meant for the boss) also halves the Pyromancer's bolts against elites. In simulated runs half
   the elites survive to the end and many runs never drop a chest. Make elites killable mid-run and
   make their chests easy to notice.
2. **Pacts don't feed the power fantasy.** Each pact gives only +10% embers. Replace that with a real
   power boon, so more pacts means more danger **and** more power.

All numbers are design values: use them exactly.

## Files to touch

- `src/sim/director.ts` — elite health multiplier.
- `src/sim/world.ts` — big-target multiplier applies to the boss only; armour; pact boons; chest
  drop banner event.
- `src/content/pacts.ts` — pact boons replace the ember bonus.
- `src/content/defs.ts` — `ELITE_HP_MUL = 8` constant (used by the director).
- `src/render/renderer.ts`, `src/render/bake.ts` — brighter chest, off-screen chest arrow.
- `src/ui/hud.ts` — pact cards show the boon line (and the burden); pause/death/victory unchanged
  apart from text.
- `tools/mechanics-check.ts` — update scenarios that encode the old elite health, big-target-on-elite
  or ember-bonus behaviour; replace `pact-reward` with `pact-boons`; add `elite-hp` (50 total).
- `AGENTS.md` — "Project layout" and command list only.

## Steps

### 0. Setup
`npm ci`. Read `AGENTS.md`, `src/sim/director.ts` (elite spawn), `src/sim/world.ts` (`damageEnemy`,
chests, player damage sites, `stats`, dash cooldown), `src/content/pacts.ts`, `src/render/renderer.ts`
(chest sprites), `src/ui/hud.ts` (pact cards), `tools/mechanics-check.ts`. Record
`npm run balance -- --seed-start 101 --seeds 12 --jobs 3 --out /tmp/before.json`.

### 1. Elites
- Elite health = type hp × phase hp multiplier × **8** (was 15) × pact multiplier. Other elite rules
  unchanged.
- `bigTargetMul` applies only when the target is the boss (`i === bossSlot`), no longer to elites.
- When an elite dies (its chest drops), push the banner `A reliquary falls` (the router already plays
  `toll` for non-boss banners).

### 2. Chest visibility
- Chest sprite: scale 0.45 → 0.65, additive glow pulsing between 0.6 and 1.0 alpha, plus a pooled soft
  gold ring under it (existing nova ring texture, tint `0xffd27a`, alpha 0.35).
- Off-screen arrow: for each live chest outside the visible view, a pooled gold arrow sprite (bake a
  32×32 triangle once) placed 28 px inside the screen edge on the line from the screen centre to the
  chest, rotated to point at it, gently pulsing. Hidden when the chest is on screen.

### 3. Pacts give power
Remove `PACT_EMBER_BONUS` and the ember-value effect. Each pact keeps its burden and adds a boon:
| id | burden (unchanged) | boon |
|---|---|---|
| `pact-embers` | enemies +25% health | `damageMul` ×1.2 |
| `pact-haste` | enemies +15% speed | `speedMul` ×1.15 and dash cooldown ×0.85 |
| `pact-teeth` | enemies +30% damage | `maxHp` +50 (start at full) and **armour 2**: every hit on the player is reduced by 2 after all multipliers, minimum 1 |
| `pact-horde` | +25% regular spawns | `cooldownMul` ×0.85 |
| `pact-ash` | healing halved | `areaMul` +0.2 and `magnet` ×1.3 |
Boons apply when the world is created. Armour is a new player stat (`stats.armour`, default 0) applied
at every player damage site. With no pacts nothing changes.
Pact cards show two lines: the burden (muted red) and the boon (ember gold).

### 4. Mechanics checks
- Update any existing scenario whose expected numbers depend on 15× elite health, big-target damage on
  elites, or the ember bonus, so it checks the new rules (say which ones in the report).
- Replace `pact-reward` with `pact-boons`: each pact's boon is present (damage ×1.2, speed ×1.15 and
  dash cooldown 2.5 × 0.85, max hp +50 and a 10-damage hit becoming 8, cooldown ×0.85, area +0.2 and
  magnet ×1.3), and a pactless world has none of them.
- Add `elite-hp`: an elite brute spawned at 120 s has 8× the hp of a regular brute at that time, and
  a bolt hit on it is not reduced by `bigTargetMul`.
Total: 49 today, `pact-reward` replaced by `pact-boons`, plus `elite-hp` = exactly 50 `ok` lines.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0; `npm run check:mechanics` prints exactly 50 lines starting with `ok   `.
4. `npm run check:audio` exits 0; `npm run check:perf` exits 0.
5. `npm run balance -- --seed-start 101 --seeds 12 --jobs 3 --out /tmp/after.json` exits 0; report the
   before (Step 0) and after tables. No target is required to pass.
6. `git diff --stat` shows only files from **Files to touch** (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to (the clone is discarded), but
  list every such file in the report under "outside the plan", one line each with why.
- Do not add npm dependencies. Do not change tuning knob values, upgrades, other enemies, relics,
  bots, targets or harness logic.
- The sim stays deterministic and DOM-free.
- Before starting any balance or perf run, append one line to `.handoff/progress.log`.
- The only checks to run are the Acceptance commands (plus Step 0's baseline).

## Out of scope

Retuning (a follow-up pass), new relics, bots picking relics, new sounds.

## If blocked

Do the rest, report what blocked it, and stop.
