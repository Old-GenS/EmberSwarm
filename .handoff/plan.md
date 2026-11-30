# Emberswarm: relics with trade-offs (issue #9)

## Goal

Add the FTL/Balatro-style decision layer (read `AGENTS.md` "Decisions"): **relics**, passive
items that each give a strong benefit with a real cost. Elite chests now offer a choice of two
relics or the level-up they give today. Bots keep taking the level-up, so balance-harness results
must stay **identical**; relic balance will be measured later. All numbers are design values: use
them exactly. Original names only.

## Files to touch

- `src/content/relics.ts` — new: relic definitions.
- `src/sim/world.ts` — relic state, the chest choice (`chest` run state), relic effects.
- `src/sim/weapons.ts` — the few relic effects on weapons (projectile count, nova on hurt).
- `src/sim/bot.ts` — `chestPick(w)` used by every bot: always takes the level-up option.
- `src/main.ts` — autopick in `?bot=1` and `stress()` handles the chest state with `chestPick`.
- `src/ui/hud.ts`, `index.html`, `src/style.css` — chest choice overlay, relic pills in the HUD
  and the pause screen.
- `tools/balance/run.ts`, `tools/sim-check.ts`, `tools/mechanics-check.ts` — handle the new
  `chest` state with `chestPick` wherever they handle `levelup`; mechanics adds 6 scenarios (40 total).
- `AGENTS.md` — "Project layout" and command list only.

## Steps

### 0. Setup
`npm ci`. Read `AGENTS.md`, `src/sim/world.ts` (`updateChests`, `pendingLevels`, `openLevelUp`,
`choose`, run states, player damage sites, `stats`), `src/sim/weapons.ts`, `src/sim/bot.ts`,
`src/main.ts`, `src/ui/hud.ts`, `index.html`, `src/style.css`, `tools/balance/run.ts`,
`tools/sim-check.ts`, `tools/mechanics-check.ts`.

### 1. Relics (`src/content/relics.ts`)
`RelicDef = { id, name, boon: string, cost: string }`. Effects live in the sim, keyed by id.
| id | name | boon | cost |
|---|---|---|---|
| `glass-ember` | Glass Ember | +50% damage | −30% max health |
| `ashen-pact` | Ashen Pact | embers worth +30% | enemies move 15% faster |
| `hollow-crown` | Hollow Crown | +1 Ember Bolt and +1 lance per volley | −15% damage |
| `wick-of-haste` | Wick of Haste | weapon cooldowns ×0.8 | dash cooldown ×1.4 |
| `cinder-heart` | Cinder Heart | your dash leaves a burning trail (player burn patches, as Cinderfall, along the dash path, 2 s, burn 6 dps) | dash cooldown ×1.2 |
| `grave-lantern` | Grave Lantern | pickup radius +80% | −10 max health |
| `martyrs-bell` | Martyr's Bell | when you take damage, a nova (radius 110, damage 20 × damage multiplier, `source 'nova'`) bursts from you | you take +20% damage |
| `molten-shell` | Molten Shell | +40 max health (and heal 40) | move 10% slower |
| `thorned-crown` | Thorned Crown | an enemy that touches you takes 30 damage | −1 banish (min 0) |
| `ember-tithe` | Ember Tithe | +2 rerolls now | the next level-up offers only 2 cards |

### 2. Chest choice (`world.ts`)
- New run state `'chest'`. Picking up a chest no longer adds `pendingLevels`; instead it sets
  `state = 'chest'` with `relicChoices` = two distinct random relics the player does not own
  (`w.rng`; fewer if fewer remain) and still grants the reroll from issue #11.
- `takeRelic(i)`: add the relic, apply its effect, return to `playing` (or to a pending level-up).
- `takeChestLevel()`: `pendingLevels++` and return to `playing` — exactly what a chest did before.
- If no relic remains, the chest behaves as before (level-up, no choice).
- `relics: string[]` on the world; effects apply immediately and persist (multipliers stack on
  existing stats as additions/multiplications in the order taken).
- **Identity requirement:** `chestPick(w)` (the bots' policy) always calls `takeChestLevel()`.
  The relic roll must therefore not consume `w.rng` when the bots take the level option — roll the
  two relics with a **separate** `Rng` seeded from the world seed (`new Rng(seed ^ 0x5eed)`), so bot
  runs stay byte-identical.

### 3. UI
- Chest overlay (reuse `.overlay` and `.card` styles): heading `A reliquary opens`, two relic cards
  (tag `Relic`, boon line, cost line in a muted red), and a third card `Take a level instead`.
  Keys 1–3; tap/click on touch. Use the gold card frame for relics.
- HUD: small text pills for owned relics under the HP bar (truncate to 4 with `+n`). Pause screen
  lists all owned relics with boon and cost.

### 4. Bots and tools
`chestPick` takes the level. `tools/balance/run.ts`, `tools/sim-check.ts`, `tools/mechanics-check.ts`
(existing scenarios that open chests) and `main.ts` autopick handle `state === 'chest'` with it.

### 5. Mechanics checks (35–40)
35. `chest-choice`: picking up a chest enters `chest` with 2 relic choices; `takeChestLevel()` gives
    one pending level as before.
36. `glass-ember`: after taking it, damage multiplier ×1.5 and max health ×0.7.
37. `hollow-crown`: Ember Bolt fires one more bolt per volley.
38. `wick-of-haste`: dash cooldown after a dash is 2.5 × 1.4 = 3.5 s.
39. `martyrs-bell`: taking contact damage produces a nova event, and the damage taken is ×1.2.
40. `thorned-crown`: an imp hpMul 100 touching the player loses 30 hp when it deals contact damage.
Prints 40 `ok` lines.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0; `npm run check:mechanics` prints exactly 40 lines starting with `ok   `.
4. `npm run balance -- --seed-start 101 --seeds 3 --jobs 3 --out /tmp/after.json --compare .handoff/ref/rr-101-3.json`
   prints `identical: yes`.
5. `npm run check:audio` exits 0; `npm run check:perf` exits 0.
6. `git diff --stat` shows only files from **Files to touch** (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to (the clone is discarded), but
  list every such file in the report under "outside the plan", one line each with why.
- Do not add npm dependencies. Do not change tuning, upgrade numbers, enemies, targets or the
  harness's measurements.
- The sim stays deterministic and DOM-free.
- Before starting any balance or perf run, append one line to `.handoff/progress.log`.
- The only checks to run are the Acceptance commands.

## Out of scope

Bots choosing relics, relic balance, relic art/icons, pacts, new sounds.

## If blocked

Do the rest, report what blocked it, and stop.
