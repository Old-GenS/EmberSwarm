# Emberswarm: balance tuning pass 3 (issue #17)

## Goal

The upgrade pool just grew from ~60 to ~90 ranks (issue #18). Untuned, the balance harness
(`npm run balance`; read `AGENTS.md` first, especially "When tuning balance numbers") passes 5 of
11 targets on seeds 1–20:

- T8 25% (own resonance offered by 6:00) and T2/T3 0% (skilled bot reaches/beats the boss): more
  upgrades dilute each offer, so builds come together later.
- T6 3.2× and T11 23 s (boss-kill spread and minimum fight length): the raised caps melt the boss
  on the fastest path.
- T9 level 26 at 6:00 (target 15–22): XP is still at pass 1's fast setting; the bigger pool now
  leaves room to slow it.
- Passing: T1, T4, T5, T7 (233 alive in minute 9), T10.

Tune **only** the knobs in `src/content/tuning.ts`, within their ranges, to pass as many targets
as possible, using held-out seeds so the result is not fitted to the verification seeds 1–20.

## Files to touch

- `src/content/tuning.ts` — knob values only (keep every `allowed range` comment).

## Steps

### 0. Setup and identity check
`npm ci`. Read `AGENTS.md`, `src/content/tuning.ts`, `src/sim/upgrades.ts`, `tools/balance/*.ts`.
Run `npm run balance -- --seed-start 101 --seeds 3 --jobs 3 --out /tmp/start.json --compare .handoff/ref/pool-101-3.json`;
it must print `identical: yes`.

### 1. Tune

| knob | now | allowed range |
|---|---|---|
| `xpBase` | 3 | 3 – 6 |
| `xpLinear` | 1.5 | 1.5 – 4 |
| `xpPow` | 1.2 | 1.2 – 1.6 |
| `magnet` | 110 | 70 – 110 |
| `ownedWeight` | 2 | 1 – 4 |
| `rateMul` | 1.0 | 0.7 – 1.0 |
| `hpMulScale` | 0.65 | 0.6 – 1.0 |
| `bossHp` | 2500 | 2500 – 6000 |

Each round: `npm run balance -- --seed-start 101 --seeds 12 --jobs 3 --out /tmp/round-N.json`
(about 7 minutes). Priority when not everything can pass: keep T1, T4, T7 passing; then T8, T9,
T10, T11, T6, T5; then T2, T3. Suggested order: `ownedWeight` first (T8 and build depth), then
the XP curve (T9 within T10), then `bossHp` (T11 and T6, keeping T5), then `hpMulScale`/`rateMul`
only if T7 or the danger bots need it. Prefer moves that change one or two knobs per round so the
log shows cause and effect. Log every round (knobs → T1–T11 values) in the report.

Final: `npm run balance -- --seed-start 101 --seeds 20 --jobs 3 --out balance-report/pass3-holdout.json`
with the chosen values. If the 20-seed result is clearly worse than the 12-seed round that chose
it, say so in the report (it means the choice was noise) and pick the more robust setting.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0 (17 mechanics checks unchanged).
4. The Step 0 identity check printed `identical: yes`.
5. `npm run balance -- --seed-start 101 --seeds 20 --jobs 3 --out balance-report/pass3-holdout.json`
   exits 0 and prints 11 target rows (report the table).
6. Every final knob value is inside its range (final table in the report), and
   `grep -c 'allowed range' src/content/tuning.ts` prints ≥ 8.
7. `git diff --stat` shows only `src/content/tuning.ts` (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to (the clone is discarded), but
  list every such file in the report under "outside the plan", one line each with why.
- **Only the eight knobs above may change, only within their ranges.** Frozen: every upgrade
  definition, effect and rank cap (including the ones just added), weapons, enemies (except
  `bossHp`), gem values, elites, imp spit, rings, the event schedule, boss attacks, the enemy cap,
  the bots, the targets and the harness.
- Never meet a target by removing, hiding, shrinking or making rare the feature it measures.
  A failing target is an acceptable outcome; a bent game is not.
- Never run balance on seeds 1–20: they are the verification set.
- Before starting any balance run, append one line to `.handoff/progress.log` (round number and
  knob values), so a file changes while it executes.
- The only checks to run are the Acceptance commands and the tuning rounds.

## Out of scope

Any change outside `src/content/tuning.ts`; bot changes; new targets; committing report files.

## If blocked

If no setting in range passes a target, keep the best values by the priority above, report the
measured values per round, and stop.
