# Emberswarm: tuning pass for T8, T9 (both heroes) and Pyromancer T6

## Goal

On seeds 1–20 the Pyromancer passes 8/11 (fails T6 1.7×, T8 30%, T9 23.0) and the Shadowblade
9/11 (fails T8 30%, T9 23.5). Read `AGENTS.md` and `docs/BALANCE.md` first. Retune knobs in
`src/content/tuning.ts` so both heroes pass T8 and T9, and the Pyromancer passes T6, while every
target that passes today keeps passing for both heroes.

## Files to touch

- `src/content/tuning.ts` — knob values only.
- `docs/BALANCE.md` — Knobs table, Current result (both heroes), a History row, Open findings.

## Steps

1. `npm ci`. Read `AGENTS.md`, `docs/BALANCE.md`, `src/content/tuning.ts`, `tools/balance/*.ts`.
2. Tune only these knobs, each within the allowed range written in its comment in `tuning.ts`:
   `xpBase`, `xpLinear`, `xpPow`, `ownedWeight`, `magnet`, and the nine `bigTargetMul` values.
   Everything else (including the whole `shadowblade` group) is frozen.
3. Each round run **both** heroes on held-out seeds:
   `npm run balance -- --seed-start 101 --seeds 16 --jobs 3 --out /tmp/p-N.json` and
   `npm run balance -- --hero shadowblade --seed-start 101 --seeds 16 --jobs 3 --out /tmp/s-N.json`.
   Priority: keep every target that passes today passing for both heroes; then T9, T8, T6.
   Start with T9 (level at minute 6 must be 15–22; aim for about 20 so T10 and T8 keep margin):
   raise the XP curve a little (`xpLinear` and/or `xpBase`). For T8 try `ownedWeight` 4. For
   Pyromancer T6 adjust only `bigTargetMul` values, checking the Shadowblade's T5/T6/T11 each round.
   Log every round (knobs → both heroes' T1–T11) in the report. At most 8 rounds.
4. Final: the same two commands with `--seeds 20`, `--out balance-report/t89-pyro.json` and
   `--out balance-report/t89-sb.json`. Update `docs/BALANCE.md` with the values and both tables.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0 (52 mechanics checks).
4. Both final 20-seed held-out commands exit 0; report both tables.
5. Every knob inside its allowed range (final knob table in the report).
6. `git diff --stat` shows only `src/content/tuning.ts` and `docs/BALANCE.md` (plus `.handoff/`
   and the two `balance-report/t89-*.json` files).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- Only the knobs in Step 2 may change, only within range. Never meet a target by removing, hiding,
  shrinking or making rare the feature it measures; a failing target is acceptable, a bent game is not.
- Never run balance on seeds 1–20. Before each balance run, append one line to `.handoff/progress.log`.
- The only checks to run are the Acceptance commands and the tuning rounds.

## Out of scope

- Any code change outside `tuning.ts`, new knobs, changes to targets, bots or the harness.

## If blocked

Keep the best values by the priority above, report per-round values, and stop.
