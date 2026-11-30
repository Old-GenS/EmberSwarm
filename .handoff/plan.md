# Emberswarm: pacts and a start screen (issue #10)

## Goal

Add **pacts**: optional difficulty modifiers the player swears to before a run, each paid back with
richer embers (read `AGENTS.md` "Decisions"). The game currently starts a run immediately; add a
minimal start screen to choose pacts. With no pacts the game is unchanged, so balance-harness
results must stay **identical**. All numbers are design values: use them exactly. Original names.

## Files to touch

- `src/content/pacts.ts` — new: pact definitions.
- `src/sim/world.ts` — `World` takes an optional pact list; pact effects; `pactRank`.
- `src/main.ts` — start screen flow; pass pacts to new worlds; restart keeps the same pacts;
  `?debug`/`?bot`/`?god`/`?seed` URLs skip the start screen (so every existing check is unchanged).
- `src/ui/hud.ts`, `index.html`, `src/style.css` — start screen with pact toggles; pact rank on
  death/victory screens and the pause screen.
- `tools/mechanics-check.ts` — five new scenarios (45 total).
- `AGENTS.md` — "Project layout" and command list only.

## Steps

### 0. Setup
`npm ci`. Read `AGENTS.md`, `src/main.ts`, `src/sim/world.ts` (constructor, spawn hp, enemy speed,
player damage sites, healing: `ember-heart`, `smoulder` regen, skip heal, Molten Shell heal,
gem value), `src/content/waves.ts`, `src/ui/hud.ts`, `index.html`, `src/style.css`,
`tools/mechanics-check.ts`.

### 1. Pacts (`src/content/pacts.ts`)
| id | name | burden | 
|---|---|---|
| `pact-embers` | Pact of Embers | enemies have +25% health |
| `pact-haste` | Pact of Haste | enemies move 15% faster |
| `pact-teeth` | Pact of Teeth | enemies deal 30% more damage |
| `pact-horde` | Pact of the Horde | 25% more regular spawns |
| `pact-ash` | Pact of Ash | all healing is halved |
Every pact also gives **+10% ember value** (additive across pacts). `pactRank` = number of pacts.

### 2. Sim
`new World(seed, heroId, pacts: string[] = [])`. Apply each burden where that quantity is already
computed (enemy spawn hp, enemy speed, player damage taken, director spawn accumulation, every heal);
ember value multiplies gem values on drop. With `pacts = []` nothing changes and no `w.rng` call is
added or removed.

### 3. Start screen and flow (`main.ts`, `hud.ts`, `index.html`, `style.css`)
- On a plain load (no `?debug`, `?bot`, `?god` or `?seed`), show a start overlay over the dimmed
  realm: title `Emberswarm`, subtitle `The Ashen Reach`, five pact toggle cards (name, burden, `+10%
  embers`), a line `Pact rank N`, and a `Rise` button (Enter). The sim does not step until Rise.
- Toggles persist in `localStorage['emberswarm.pacts']` (read and write in `try/catch`).
- Restart (`Rise again`) keeps the same pacts. A small `Pacts` button on the death and victory
  screens returns to the start screen to change them.
- Death, victory and pause screens show `Pact rank N` when N > 0.
- Phone: toggles stack in one column and fit at 390 × 844 without horizontal scroll; Rise stays
  reachable (scrollable overlay if needed).

### 4. Mechanics checks (41–45)
41. `pact-embers`: an imp spawned with the pact has 1.25× the hp of one without.
42. `pact-haste`: an imp with the pact moves 1.15× as far in 1 s.
43. `pact-teeth`: contact damage with the pact is 1.3× the damage without.
44. `pact-ash`: `skip()` with the pact heals 7.5 instead of 15.
45. `pact-reward`: with two pacts, a killed imp drops a gem worth 1.2× its normal value.
Prints 45 `ok` lines.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0; `npm run check:mechanics` prints exactly 45 lines starting with `ok   `.
4. `npm run balance -- --seed-start 101 --seeds 3 --jobs 3 --out /tmp/after.json --compare .handoff/ref/relic-101-3.json`
   prints `identical: yes`.
5. `npm run check:audio` exits 0; `npm run check:perf` exits 0 (both load with `?debug`, so they skip
   the start screen).
6. `git diff --stat` shows only files from **Files to touch** (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to (the clone is discarded), but
  list every such file in the report under "outside the plan", one line each with why.
- Do not add npm dependencies. Do not change tuning, upgrades, enemies, relics, targets or harness.
- The sim stays deterministic and DOM-free.
- Before starting any balance or perf run, append one line to `.handoff/progress.log`.
- The only checks to run are the Acceptance commands.

## Out of scope

Meta-progression or unlocks, hero select, new sounds, music on the start screen beyond what the
router already does.

## If blocked

Do the rest, report what blocked it, and stop.
