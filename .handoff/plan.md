# Emberswarm: second balance tuning pass (issue #17)

## Goal

Tuning pass 1 (`src/content/tuning.ts`) made builds keep up, and skilled bot v2 now kills the
boss. The 20-seed result (seeds 1–20) passes 7 of 8 targets, but two problems remain that no
target measures yet (read `AGENTS.md` first, especially "When tuning balance numbers"):

1. **Levelling is too fast for the upgrade pool.** God-mode runs reach about level 27 by 6:00 and
   46–58 by 10:00, while the whole pool is about 60 ranks, so late level-ups offer little or
   nothing. The XP knobs all sit at the easy end of their ranges.
2. **The boss melts.** God-mode median boss-kill duration is 54 s at `bossHp = 2500` (the floor).

This pass adds three targets for those, then tunes the existing knobs to pass as many targets as
possible, using **held-out seeds** for tuning so the result is not fitted to the verification seeds.

## Files to touch

- `tools/balance/cli.ts` — add `--seed-start N` (default 1): seeds are `N .. N+seeds-1`.
- `tools/balance/targets.ts` — add T9, T10, T11 (Step 1).
- `src/content/tuning.ts` — knob values; widen `bossHp`'s documented range to 2500–6000.
- `AGENTS.md` — command list: `--seed-start`; one line on the new targets. Do not edit other sections.

## Steps

### 0. Setup
`npm ci`. Read `AGENTS.md`, `src/content/tuning.ts`, `src/sim/upgrades.ts` (max ranks), `tools/balance/*.ts`.

### 1. Harness additions
- `--seed-start N` in `cli.ts`; the JSON records `seedStart`. `--compare` keeps working when both
  files used the same seeds.
- Targets (god mode = the four `build skilled/<path>` configs, pooled):
  - `T9` median player level at minute 6 is 15–22.
  - `T10` median player level at minute 10 is ≤ 45 (the pool is not exhausted before the boss).
  - `T11` every path's median boss-kill duration ≥ 45 s (the boss is a fight, not a pop).
  The console table and HTML table show 11 rows.

### 2. Tune (knobs and ranges — nothing else may change)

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

Tune with held-out seeds only: `npm run balance -- --seed-start 101 --seeds 8 --jobs 3 --out /tmp/iter-N.json`.
Priority if not everything can pass: T1, T4, T7 must keep passing; then T9, T10, T11, T8, T5, T6;
then T2, T3. Log every iteration (knobs → T1–T11) in the report. Suggested order: XP curve for
T9/T10 first, then `ownedWeight`/`magnet` to recover T8 if slower levelling hurts it, then
`hpMulScale` for T7, then `bossHp` for T11 within T5/T6.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0.
4. `npm run balance -- --seed-start 101 --seeds 8 --jobs 3 --out balance-report/pass2-holdout.json`
   exits 0 and prints 11 target rows (the final tuning run).
5. `npm run balance -- --seeds 10 --jobs 3 --out balance-report/pass2.json` (seeds 1–10, not used
   for tuning) exits 0 and prints 11 target rows. Report both tables; any miss is reported with its
   measured value.
6. Every knob's final value is inside its range (final table in the report), and
   `grep -c 'allowed range' src/content/tuning.ts` prints ≥ 8.
7. `git status --porcelain` lists only files from **Files to touch** (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside **Files to touch** when it has to (the clone is discarded), but
  list every such file in the report under "outside the plan", one line each with why.
- Do not add npm dependencies.
- The only checks to run are the **Acceptance** commands plus tuning runs; don't write or run extra
  end-to-end tests.
- **Only the knobs in Step 2 may change, only within their ranges.** Frozen: upgrade effects and
  ranks, weapons, enemy stats (except `bossHp`), gem values, elites, imp spit, rings, the event
  schedule, boss attacks, the enemy cap, the bots, and targets T1–T8.
- Never meet a target by removing, hiding, shrinking or making rare the feature it measures.
  A failing target is an acceptable outcome; a bent game is not.
- Never tune on seeds 1–20: they are the verification set.
- Run time: an 8-seed run takes a few minutes. Before starting any balance run, append one line to
  `.handoff/progress.log` saying which run and knob values, so a file changes while it executes.

## Out of scope

Bot changes, new mechanics, upgrade-pool changes (relics are a later milestone), committing report files.

## If blocked

If no combination in range passes a target, keep the best values by the priority above, report
the measured values per iteration, and stop.
