# Emberswarm: reroll, banish and skip on level-up (issue #11)

## Goal

Let the player steer the build instead of hoping for it (read `AGENTS.md` "Decisions"; the owner
likes Balatro/FTL-style decisions). On the level-up screen add **Reroll**, **Banish** and **Skip**,
with limited charges. Bots never use them, so balance-harness results must stay **identical**.
All numbers are design values: use them exactly.

## Files to touch

- `src/sim/world.ts` — charges, banished list, `reroll()`, `banish(i)`, `skip()`; chest grants a reroll.
- `src/sim/upgrades.ts` — `rollChoices` excludes banished ids.
- `src/ui/hud.ts`, `index.html`, `src/style.css` — the three buttons, charge counts, banish mode,
  keyboard shortcuts.
- `src/main.ts` — wire the HUD callbacks to the world.
- `tools/mechanics-check.ts` — four new scenarios (34 total).
- `AGENTS.md` — "Project layout" and command list only.

## Steps

### 0. Setup
`npm ci`. Read `AGENTS.md`, `src/sim/world.ts` (`openLevelUp`, `choose`, chests), `src/sim/upgrades.ts`
(`rollChoices`), `src/ui/hud.ts`, `index.html`, `src/style.css`, `src/main.ts`,
`tools/mechanics-check.ts`.

### 1. Sim
- Fields: `rerolls = 2`, `banishes = 2`, `banished: string[] = []`.
- `rollChoices(w)` skips ids in `w.banished` (a banished resonance is never offered either).
- `reroll()`: only in `levelup` state with `rerolls > 0`: `rerolls--`, replace `choices` with a
  fresh `rollChoices(this)`. Push `events.rerolls++`.
- `banish(i)`: only in `levelup` with `banishes > 0` and a valid choice: `banishes--`, push that
  choice's id to `banished`, then replace `choices` with a fresh `rollChoices(this)` (no reroll charge).
- `skip()`: only in `levelup`: heal 15 hp (capped at max), close this level-up exactly like `choose`
  does (decrement `pendingLevels`, reopen if more are pending).
- Picking up an elite chest also grants `rerolls += 1`.
- None of these consume `w.rng` unless they call `rollChoices`. Bots never call them, so a run
  driven by the bots is byte-identical to today.

### 2. UI
- Under the cards, three buttons: `Reroll (n)`, `Banish (n)`, `Skip (+15 hp)`. Disabled (dimmed,
  not clickable) when out of charges. Cinzel, same style family as the existing `.btn`, smaller.
- **Banish mode:** pressing Banish toggles a mode where the cards show a red "Banish" overlay and the
  next card click banishes it instead of taking it; pressing Banish again (or Escape) cancels.
- Keyboard: `R` reroll, `B` toggle banish mode, `S` skip; `1`–`3` pick (or banish in banish mode).
- Touch: buttons at least 44 px tall; the three fit in one row at 390 px width.
- Play the existing `click` sound on reroll/banish/skip and `select` when a card is taken.

### 3. Mechanics checks (31–34)
31. `reroll`: open a level-up, record choices, `reroll()`: `rerolls` drops by 1 and the state is
    still `levelup`; with `rerolls = 0`, `reroll()` changes nothing.
32. `banish`: banish choice 0; that id is never offered again in 50 further `rollChoices` calls;
    `banishes` dropped by 1.
33. `skip`: hp 50/100, `skip()`: hp 65 and state `playing` (no pending levels).
34. `chest-reroll`: picking up a chest raises `rerolls` by 1.
Prints 34 `ok` lines.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0; `npm run check:mechanics` prints exactly 34 lines starting with `ok   `.
4. `npm run balance -- --seed-start 101 --seeds 3 --jobs 3 --out /tmp/after.json --compare .handoff/ref/p5-101-3.json`
   prints `identical: yes` (bots don't use the new actions; balance must not move).
5. `npm run check:audio` exits 0; `npm run check:perf` exits 0.
6. `git diff --stat` shows only files from **Files to touch** (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to (the clone is discarded), but
  list every such file in the report under "outside the plan", one line each with why.
- Do not add npm dependencies. Do not change bots, tuning, upgrades' numbers, targets or harness.
- The sim stays deterministic and DOM-free.
- Before starting any balance or perf run, append one line to `.handoff/progress.log`.
- The only checks to run are the Acceptance commands.

## Out of scope

Relics, pacts, bots using rerolls, new sounds.

## If blocked

Do the rest, report what blocked it, and stop.
