# Emberswarm: Shadowblade double dash (dash charges)

## Goal

Give the Shadowblade two dash charges: he can dash twice in a row, and one charge refills at a time
over his normal dash cooldown (`DASH.cooldown × dashCooldownMul`, 1.5 s for him today). Umbral
Step's dash cut applies on every dash. The Pyromancer keeps one charge and must behave exactly as
today (byte-identical balance runs). Read `AGENTS.md` first.

## Files to touch

- `src/content/defs.ts` — `HeroDef.dashCharges: number`; Pyromancer 1, Shadowblade 2.
- `src/sim/world.ts` — charge state and refill.
- `src/sim/bot.ts` — `wantsDash` checks charges instead of the cooldown.
- `src/ui/hud.ts`, `index.html`, `src/style.css` — charge display.
- `tools/mechanics-check.ts` — new `dash-charges` check; existing dash checks keep passing.
- `AGENTS.md`, `README.md`, `docs/BALANCE.md`.

## Steps

1. `npm ci`. Reference before any change:
   `npm run balance -- --seeds 3 --jobs 3 --out /tmp/ref-p.json`.
2. **World.** Add `dashCharges` (current) and `dashChargesMax = hero.dashCharges`, starting full.
   Keep `dashCooldown` as the refill timer of the next charge (so the HUD ring and existing checks
   keep their meaning):
   - Each step: if `dashCooldown > 0`, subtract `dt`; when it reaches ≤ 0 and
     `dashCharges < dashChargesMax`, add one charge, and if still below max set
     `dashCooldown += DASH.cooldown * dashCooldownMul` (carry the overshoot), else leave it ≤ 0.
   - A dash is allowed when `dashCharges >= 1` (instead of `dashCooldown <= 0`). It spends one
     charge; if the refill timer is idle (`dashCooldown <= 0`) it starts it at
     `DASH.cooldown * dashCooldownMul`; if a refill is already running it is not reset.
   - Everything else about a dash (distance, invulnerability, trail, `dashHit` reset, Umbral Step
     cut, `events.dashes`) is unchanged and happens on every dash.
   - With `dashChargesMax = 1` this must reproduce today's behaviour step for step.
3. **Bot.** `wantsDash` returns false when `w.dashCharges < 1` (instead of `w.dashCooldown > 0`).
   No other bot change.
4. **HUD.** The desktop `#dash-pip` becomes one pip per charge (two small pips side by side for the
   Shadowblade, one for the Pyromancer, same `ready` styling per pip). The touch `#dash-btn` keeps
   its refill ring and shows the current charge count as small dots under the icon when
   `dashChargesMax > 1`. Only touch the DOM when a value changes, like the existing code.
5. **Mechanics** (`tools/mechanics-check.ts`): add `dash-charges`: a Shadowblade dashes twice on
   consecutive allowed steps (both happen, `events.dashes` counts 2), a third immediate dash is
   refused, one charge is back after `DASH.cooldown × dashCooldownMul` and the second after twice
   that; a Pyromancer's second immediate dash is refused. Existing dash, dash-cooldown, umbral-step
   and pact checks must still pass unchanged.
6. **Docs.** `AGENTS.md` (Project layout: dash charges; playtest decision line "The Shadowblade has
   two dash charges"), `README.md` controls/heroes line, `docs/BALANCE.md` History row with the
   Step 8 results.
7. Identity check for the Pyromancer:
   `npm run balance -- --seeds 3 --jobs 3 --compare /tmp/ref-p.json --out /tmp/c-p.json` prints
   `identical: yes`.
8. Balance (findings, no tuning):
   `npm run balance -- --hero shadowblade --seed-start 101 --seeds 20 --jobs 3 --out balance-report/dd-sb.json`.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0; every mechanics line `ok`, including `dash-charges`.
4. Step 7 prints `identical: yes`.
5. Step 8 exits 0; report the T1–T11 table.
6. `git status --short` lists only files from Files to touch, `balance-report/dd-sb.*` and
   `.handoff/`.

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- Do not change `src/content/tuning.ts`, dash distance/duration/invulnerability/cooldown values, or
  balance targets. No tuning.
- Before each balance run, append one line to `.handoff/progress.log`.
- The only checks to run are the Acceptance commands. If something outside Acceptance fails, note it
  in the report and finish.

## Out of scope

- Dash charges for the Pyromancer, new art or sounds, relics/pacts that add charges.

## If blocked

Stop and report what failed, with the command output.
