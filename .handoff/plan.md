# Emberswarm: build screen

## Goal

The owner wants a screen that shows what they have chosen this run: a build / skill / inventory
view. Turn the pause overlay into a **Build** screen, and add a compact build summary to the death
and victory screens. UI only: the sim is unchanged and balance-harness results must stay
**identical**.

## Files to touch

- `src/ui/hud.ts` — build screen rendering, keyboard shortcut, death/victory summary.
- `index.html`, `src/style.css` — markup and styles.
- `src/main.ts` — `Tab` (and `I`) toggles pause like `Esc`/`P`.
- `AGENTS.md` — "Project layout" line for the HUD only.

## Steps

### 0. Setup
`npm ci`. Read `AGENTS.md`, `src/ui/hud.ts` (pause overlay, relic list, pact rank, death/victory),
`index.html`, `src/style.css`, `src/main.ts` (pause handling), `src/sim/upgrades.ts` (`UPGRADES`,
`kind`, `maxRank`, `desc(rank)`), `src/content/relics.ts`, `src/content/pacts.ts`,
`src/content/defs.ts` (`HEROES`: name, title, portrait, passive), `src/sim/world.ts` (`ranks`,
`relics`, `pacts`, `stats`, `hero`, `rerolls`, `banishes`).

### 1. Build screen (the pause overlay)
Heading `Paused`. Below it, a scrollable build panel (max width 760 px; on phones full width with
16 px gutters, one column, no horizontal scroll), in this order:
1. **Hero row:** portrait (56 px), name, title; passive line if the hero has one
   (Shadowblade: `Umbral Step — dash cooldown ×0.6; dashing through foes cuts them`).
2. **Upgrades**, grouped under small headings `Weapons`, `Modifiers`, `Boons`, `Resonances`
   (only groups with at least one owned upgrade). Each owned upgrade: name, rank pips (filled ●
   for owned ranks, hollow ○ up to `maxRank`; resonances show one ●), and a short "now" line:
   the `desc` of its current rank (rank 1's desc for rank 1, etc.). Order within a group: by rank,
   highest first, then name.
3. **Relics** (if any): name, boon line (ember gold), cost line (muted red) — reuse the existing
   relic list styles.
4. **Pacts** (if any): each pact name with burden (muted red) and boon (gold), then `Pact rank N`.
5. **Stats** (a compact two-column grid): Damage `×1.45`, Cooldowns `×0.88`, Area `×1.15`,
   Move speed (hero speed × speedMul, rounded), Max health, Armour (only if > 0), Pickup radius,
   Rerolls left, Banishes left. Values read from `world.stats` / world fields; format multipliers
   with two decimals.
Then the existing Music/Sound toggles and the Resume button, unchanged. Rebuild the panel only when
the overlay opens (not every frame).

### 2. Death and victory summary
Under the existing stats line, a compact build line: the hero name, then owned weapons with rank
(e.g. `Ember Bolt 5 · Cinder Orbit 3`), then resonance names, then `n relics` if any — wrapped, at
most 3 lines, small text. Rebuilt when the screen opens.

### 3. Keyboard
`Tab` and `I` toggle pause exactly like `Esc`/`P` (prevent the browser's default Tab focus move while
in a run). The phone pause button already opens it.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0 (50 mechanics checks unchanged).
4. `npm run balance -- --seed-start 101 --seeds 3 --jobs 3 --out /tmp/after.json --compare .handoff/ref/build-101-3.json`
   prints `identical: yes`.
5. `npm run check:audio` exits 0; `npm run check:perf` exits 0.
6. `git diff --stat` shows only files from **Files to touch** (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to (the clone is discarded), but
  list every such file in the report under "outside the plan", one line each with why.
- Do not add npm dependencies. No sim, content, tuning, bot or harness changes.
- Before starting any balance or perf run, append one line to `.handoff/progress.log`.
- The only checks to run are the Acceptance commands.

## Out of scope

Icons/art for upgrades, tooltips, a separate mid-run inventory that does not pause.

## If blocked

Do the rest, report what blocked it, and stop.
