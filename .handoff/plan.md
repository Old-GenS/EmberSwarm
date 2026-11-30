# Emberswarm: skilled bot v2 (issue #16)

## Goal

The balance harness (`npm run balance`, read `AGENTS.md` first) measures danger with a "skilled"
bot and build power in god mode with the same bot. Today that bot never fights the boss: it
outruns the Molten Warden (hero speed 150 vs boss 46) and keeps it beyond Ember Bolt's 420-unit
range, so bolts hit nearer enemies instead. Result: 0 boss kills in 216 god-mode runs, and targets
T3, T5 and T6 measure the bot, not the game.

Make `skilledInput` play like a competent player — engage the boss, route embers, avoid being
cornered — so those targets measure the game. **This plan changes only the bot. No game value or
rule changes.** Target results are reported whatever they are.

## Files to touch

- `src/sim/bot.ts` — `skilledInput` and its helpers only. `botInput` (kiter), `BOTS.still`,
  `BOT_PRIORITY`, `botPick` and `pickBy` stay byte-identical.
- `tools/balance/report.ts` — the HTML subtitle says `measured, not tuned`; change it to
  `measured by bots`. Nothing else.
- `AGENTS.md` — "Project layout": update the one-line description of the skilled bot. Do not edit
  other sections.

## Steps

### 0. Setup
`npm ci`. Read `AGENTS.md`, `src/sim/bot.ts`, `src/sim/world.ts` (player, enemies, hazards, enemy
shots, gems, chests, `bossSlot`), `src/sim/weapons.ts` (`EMBER_BOLT.range` 420, orbit radius
64–80 × area), `src/sim/boss.ts` (cleave range 170, eruption r 45 within 220 of the player,
furnace rings), `tools/balance/*.ts`.

### 1. Skilled bot v2 (`skilledInput`)
Keep the structure (candidate directions scored, lowest wins, deterministic, ties → earlier
candidate) and add or change these terms:

1. **Two horizons.** Score each candidate at 0.35 s and at 0.8 s ahead (same direction, full
   speed); total = score(0.35) + 0.6 × score(0.8). Enemies and shots are advanced to each horizon
   as today.
2. **Boss engagement.** While the boss is alive (`w.bossSlot >= 0 && w.ealive[w.bossSlot]`):
   keep the predicted distance to the boss inside a band of 200–330 units. Add
   `0.004 × ((d − 330) / 100)²` when d > 330, and `0.004 × ((200 − d) / 100)²` when d < 200.
   Use the same band for every build.
3. **Hazards.** Count every live damaging hazard (not only ≤ 0.9 s left): +1000 if inside it with
   ≤ 0.9 s left, +200 if inside it with more time left (leave early, but a closing exit beats
   standing in it).
4. **Crowd avoidance.** For each candidate, count alive enemies within 220 units of the 0.8 s
   predicted position in a 90° cone along the candidate direction; add `0.0004 × count`. This
   steers toward open space before being surrounded.
5. **Ember routing.** Replace the nearest-gem pull with a cluster pull: for each gem within 400
   units, value = `gval / (1 + distToPredicted / 100)`, skipping gems that have any enemy within
   60 units of them; add `−0.0015 × sum` (cap the sum at 20). Chests keep their pull, also skipped
   when an enemy is within 60 units. Keep the existing "only when current danger < 0.02" gate.

Constants above are a starting point. You may change the bot's own constants and terms freely to
meet the bot-quality checks in Acceptance 5–6, as long as the bot stays deterministic, reads only
world state, and never changes the world.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0 (determinism and all 11 mechanics checks unchanged; they do not use the
   skilled bot).
4. `npm run balance -- --seeds 10 --jobs 4 --out balance-report/bot.json` exits 0 and prints the
   7 config lines and the T1–T8 table. Report every target value; none is required to pass.
5. Bot quality, from the Acceptance 4 output: on at least 3 of the 4 `build skilled/<path>` lines,
   `win` ≥ 70% (in god mode a win is a boss kill).
6. Bot quality: the `danger skilled/default` line's median end time ≥ the `danger kiter/default`
   line's median end time.
7. `git diff --stat` shows changes only in the three files of **Files to touch**, and
   `git diff src/sim/bot.ts` touches no line inside `botInput`, `botPick`, `pickBy`, `BOT_PRIORITY`
   or the `still` entry.

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to (the clone is discarded), but
  list every such file in the report under "outside the plan", one line each with why.
- Do not add npm dependencies.
- The only checks to run are the **Acceptance** commands plus bot iteration runs; don't write or
  run extra end-to-end tests.
- **No game changes:** nothing in `src/content/`, `src/sim/` outside `bot.ts`, `tools/balance/`
  outside the subtitle, or the targets. Never make a bot-quality check pass by changing the game.
- Run time: a 10-seed balance run takes ~8 minutes in this VM. Iterate with `--seeds 4`. Before
  starting any balance run, append one line to `.handoff/progress.log` saying which run and what
  changed, so a file changes while long runs execute.
- Log each iteration (what changed → the 7 config lines' boss/win %, plus T3/T5/T6) in the report.

## Out of scope

Tuning any game value (that is issue #17), new bots, new targets, the dash, report redesign.

## If blocked

If the bot-quality checks cannot be met, keep the best bot, report the measured values per
iteration and what limits it (with evidence from runs), and stop.
