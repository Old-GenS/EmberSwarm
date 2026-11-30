# Emberswarm: first balance tuning pass (issue #5)

## Goal

Make builds strong enough to keep up with the swarm and to come together, measured by the
balance harness (`npm run balance`; read `AGENTS.md` first, especially "When tuning balance
numbers"). The baseline (`.handoff/ref/baseline.json`, 20 seeds) passes 2 of 8 targets:

- In god mode, every build path ends up with ~690 enemies alive in minute 9 (cap 700), never kills
  the boss within 5 minutes of its spawn, and is offered its own resonance by 6:00 in 0% of runs.
- Cause: levelling is slow (median level 10–11 at 6:00) and offers are uniform over ~18 upgrades,
  so a resonance's 5–6 specific picks rarely line up.

This pass moves **only the knobs listed below**, within their ranges, to pass the build-power
targets T5–T8 while keeping T1 and T4 passing and keeping the skilled bot from making the game
too easy (T2 ≤ 80%, T3 ≤ 60%).

## Files to touch

- `src/content/tuning.ts` — new: every knob of this pass, in one place, with its allowed range
  in a comment.
- `src/sim/world.ts` — read the XP curve and magnet from `tuning.ts`.
- `src/content/waves.ts` — read the phase rate and hp multipliers through `tuning.ts`.
- `src/content/defs.ts` — boss hp from `tuning.ts`.
- `src/sim/upgrades.ts` — offer weighting in `rollChoices` (Step 2).
- `tools/balance/report.ts` — fix the survival chart's x-axis labels (first tick shows `0%`; all
  ticks must be minutes, e.g. `0m 4m 8m 11m 15m`).
- `AGENTS.md` — "Project layout": one line for `src/content/tuning.ts`. Do not edit other sections.

## Steps

### 0. Setup
`npm ci`. Read `AGENTS.md`, `src/sim/world.ts`, `src/sim/upgrades.ts`, `src/content/waves.ts`,
`src/content/defs.ts`, `tools/balance/*.ts`. Run
`npm run balance -- --seeds 20 --jobs 4 --out /tmp/start.json --compare .handoff/ref/baseline.json`
and confirm it prints `identical: yes` (the starting tree reproduces the baseline).

### 1. Put the knobs in `src/content/tuning.ts`
Export `TUNING` with exactly these knobs, starting at the current values (so step 1 alone changes
nothing; rerun the Step 0 command and it must still print `identical: yes`):

| knob | meaning | start | allowed range |
|---|---|---|---|
| `xpBase` | `xpForLevel(L) = round(xpBase + (L−1)·xpLinear + (L−1)^xpPow)` | 5 | 3 – 6 |
| `xpLinear` | as above | 4 | 1.5 – 4 |
| `xpPow` | as above | 1.6 | 1.2 – 1.6 |
| `magnet` | starting pickup radius (world units) | 70 | 70 – 110 |
| `ownedWeight` | offer weight of an upgrade the player already has at rank ≥ 1 (others weigh 1; resonance rule unchanged) | 1 | 1 – 4 |
| `rateMul` | multiplier on both `rate` endpoints of the phases from 180 s to 570 s | 1 | 0.7 – 1.0 |
| `hpMulScale` | multiplier on both `hpMul` endpoints of the phases from 180 s onward (including 600+) | 1 | 0.6 – 1.0 |
| `bossHp` | Molten Warden hp | 5000 | 2500 – 5000 |

### 2. Offer weighting (`src/sim/upgrades.ts`)
In `rollChoices`, after the resonance slot: fill the remaining slots by weighted draws without
replacement from the pool using `w.rng`, weight = `TUNING.ownedWeight` when `(w.ranks[id] ?? 0) >= 1`,
else 1. With `ownedWeight = 1` the result must be identical to today's draws (same rng calls,
same picks), so Step 1's identity check still holds — draw with one `w.rng.next()` per slot
against the cumulative weight.

### 3. Tune
Iterate: change knobs within their ranges, run
`npm run balance -- --seeds 10 --jobs 4 --out /tmp/iter-N.json`, read targets, repeat. Keep a log
(knob values → T1–T8 results, one line per iteration) for the report. Suggested order: XP curve
and `ownedWeight` first (they drive T8 and everything downstream), then `hpMulScale`/`rateMul`
for T7, then `bossHp` for T5/T6, then `magnet` if needed. Finish with the 20-seed run in
Acceptance 4. If no combination in range passes a target, keep the best values and report which
target fails and by how much.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0 (determinism and all 11 mechanics checks unchanged).
4. `npm run balance -- --seeds 20 --jobs 4 --out balance-report/tuned.json --compare .handoff/ref/baseline.json`
   exits 0 and prints the targets table and per-target deltas. Goal: T1, T4, T5, T6, T7, T8 PASS,
   T2 ≤ 80%, T3 ≤ 60%. Any miss is reported with the measured value, not hidden.
5. `grep -c 'allowed range' src/content/tuning.ts` prints a number ≥ 8 (every knob documents its
   range in a comment containing the words `allowed range`).
6. Every knob's final value is inside its range (state each in the report's final table).
7. `grep -o '>0%</text>' balance-report/tuned.html | wc -l` prints `1` (only the survival chart's y-axis
   label; its x-axis now reads `0m`).
8. `git status --porcelain` lists only files from **Files to touch** (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to (the clone is discarded), but
  list every such file in the report under "outside the plan", one line each with why.
- Installing dependencies and temp files outside the repo are fine. Do not add npm dependencies.
- The only checks to run are the **Acceptance** commands and the Step 0/3 balance runs; don't write
  or run extra end-to-end tests.
- **Only the knobs in Step 1 may change, only within their ranges.** Frozen: every upgrade effect
  and rank table, weapon base stats, enemy stats (except the boss hp knob), gem xp values, elite
  rules, imp spit, swarm rings, the event schedule, boss attacks, the 700 regular-enemy cap, the
  phase mixes and times, the bots, the targets and the harness logic (except the report label fix).
- Never meet a target by removing, hiding, shrinking or making rare the feature it measures.
  A failing target is an acceptable outcome; a bent game is not.
- The sim stays deterministic; `TUNING` is plain constant data.

## Out of scope

Skilled bot improvements (issue #16), new mechanics, the dash, changes to targets, committing
report files.

## If blocked

If a step is impossible as written, do the rest, leave that piece out, and explain in
`.handoff/report.md` exactly what blocked it and what you would need.

## Amendments

1. (Step 0, Step 3, Acceptance 4 — run time) A 20-seed balance run takes over 15 minutes in this
   VM, which trips the stall watchdog. Now:
   - Step 0 identity check: `npm run balance -- --seeds 3 --jobs 4 --out /tmp/start.json --compare .handoff/ref/baseline-3.json`
     must print `identical: yes`. Same command after Step 1 and Step 2.
   - Step 3 iterations: `--seeds 6`.
   - Acceptance 4: `npm run balance -- --seeds 10 --jobs 4 --out balance-report/tuned.json --compare .handoff/ref/baseline.json`
     (the reviewer reruns 20 seeds on a faster machine). `identical: no` is expected here.
   - Before starting any balance run, append one line to `.handoff/progress.log` saying which run
     and knob values, so a file changes while long runs execute.
