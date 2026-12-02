# Emberswarm: big-target multipliers for close-range play (nova, burn)

## Goal

`bigTargetMul.nova` and `bigTargetMul.burn` are 2.0 (boss-only damage multipliers in
`src/content/tuning.ts`). They were tuned while the Pyromancer's bot stayed 200–330 units from the
boss, outside Ash Nova's radius. The Shadowblade's melee bot stands inside it, and his arc-nova path
kills the boss in ~36 s (T11 needs ≥ 45 s; T6 1.9×). Read `AGENTS.md` and `docs/BALANCE.md` first.
Retune the boss multipliers so both heroes pass T5, T6 and T11, keeping everything else.

## Files to touch

- `src/content/tuning.ts` — `bigTargetMul` values only.
- `docs/BALANCE.md` — Knobs table, Current result (both heroes), a History row, Open findings.

## Steps

1. `npm ci`. Read `AGENTS.md`, `docs/BALANCE.md`, `src/content/tuning.ts`, `tools/balance/*.ts`.
2. Tune only these knobs, each within 0.5–2.0: `bigTargetMul.nova`, `.burn`, `.explosion`,
   `.slash`, `.shard`, `.orbit`, `.bolt`, `.lance`, `.meteor`. Everything else is frozen.
3. Each round run **both** heroes on held-out seeds:
   `npm run balance -- --seed-start 101 --seeds 16 --jobs 3 --out /tmp/p-N.json` and
   `npm run balance -- --hero shadowblade --seed-start 101 --seeds 16 --jobs 3 --out /tmp/s-N.json`.
   Priority: keep every target that passes today passing for both heroes; then T11, T6, T5 for both.
   Start by lowering `nova` and `burn`; log every round (knobs → both heroes' T1–T11).
4. Final: the same two commands with `--seeds 20`, `--out balance-report/bt-pyro.json` and
   `--out balance-report/bt-sb.json`. Update `docs/BALANCE.md` with the values and both tables.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0 (52 mechanics checks).
4. Both final 20-seed held-out commands exit 0; report both tables.
5. Every knob inside 0.5–2.0 (final table in the report).
6. `git diff --stat` shows only `src/content/tuning.ts` and `docs/BALANCE.md` (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- Only the knobs in Step 2 may change, only within range. Never meet a target by removing, hiding,
  shrinking or making rare the feature it measures; a failing target is acceptable, a bent game is not.
- Never run balance on seeds 1–20. Before each balance run, append one line to `.handoff/progress.log`.
- The only checks to run are the Acceptance commands and the tuning rounds.

## If blocked

Keep the best values by the priority above, report per-round values, and stop.
