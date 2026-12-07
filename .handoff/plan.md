# Emberswarm: dev mode (play any realm and jump ahead without grinding)

## Goal

The owner wants to playtest later content (the Whisperwood, bosses, big builds) without playing
through earlier runs, on desktop and phone. Add a **dev mode** that is easy to switch on without
URL flags, remembered on the device, and clearly marked when on. It is UI only: bots and balance
runs never use it (Ashen balance stays byte-identical). Read `AGENTS.md` first.

## Files to touch

- `src/ui/hud.ts`, `index.html`, `src/style.css`, `src/main.ts`
- `src/sim/world.ts` — only a public `devGrantLevels(n)` helper and a public `devSummonBoss()`
  wrapper if needed (no change to `step`, spawning or RNG use).
- `tools/mechanics-check.ts` — one new `dev-tools` check.
- `AGENTS.md`, `README.md`

## Steps

1. `npm ci`. Reference: `npm run balance -- --seeds 3 --jobs 3 --out /tmp/ref-p.json`.
2. **Switching on.** Dev mode is on when `localStorage['emberswarm.dev'] === '1'` (try/catch like the
   other keys). Ways to toggle it: tapping/clicking the start screen's title five times within 3 s
   (shows a short toast `Dev mode on` / `Dev mode off`), or the URL `?dev=1` / `?dev=0` (which also
   saves the value). While on, a small fixed badge `DEV` sits in the bottom-left corner of the start
   screen and the HUD; clicking it on the start screen turns dev mode off (with the same toast).
3. **Start screen (dev on).** Every realm card is selectable (locks ignored, the padlock line hidden
   and replaced by `dev`). A dev row under the hero cards offers: `God mode` (toggle; the run starts
   with `world.invulnerable = true`), `Start at` with choices `0:00`, `5:00`, `9:30 (boss)`, and
   `Start level` with choices `1`, `10`, `20`. These choices persist in localStorage under
   `emberswarm.devopts` (JSON) and only apply while dev mode is on.
   - `Start at 5:00`: when the run starts, advance the simulation with the player invulnerable and
     the skilled bot (`BOTS.skilled`) driving and level-ups auto-picked with `pickBy('focused')`,
     until `world.time >= 300`, then restore the chosen god-mode setting and hand control to the
     player. Run this fast-forward before the first frame (or across a few frames with a
     `Fast-forwarding…` banner, keeping the page responsive).
   - `Start at 9:30 (boss)`: the same fast-forward to `world.time >= 570`.
   - `Start level N`: after any fast-forward, if the level is below N, add XP until it reaches N and
     let the normal level-up screens appear (the player picks).
4. **Pause/Build screen (dev on).** A `Dev` section under the toggles with buttons: `God mode: On/Off`
   (toggles `world.invulnerable`), `+1 level` (adds exactly the XP to the next level; the level-up
   screen opens on resume like a normal level-up), `+5 levels`, `Summon boss` (spawns the realm's
   boss 250 units to the right via `spawnBoss` and closes the director, like the existing debug
   `boss()` hook but **without** granting any upgrades), `Speed: 1×/2×/4×` (cycles the existing game
   speed used by `?speed`).
5. **Isolation.** Nothing in dev mode runs unless it is on. `tools/balance` and `npm run sim` never
   read localStorage or dev options. `World` changes are limited to the helpers in Files to touch.
6. **Mechanics.** `dev-tools`: on a fresh `World`, `devGrantLevels(5)` raises `pendingLevels` by 5 and
   `level` by 5; `devSummonBoss()` sets `bossSlot >= 0` and leaves upgrade ranks unchanged.
7. **Docs.** `AGENTS.md` (Project layout: dev mode, how to toggle, what it offers; mechanics count)
   and `README.md` (a short "Dev mode" section).
8. Identity: `npm run balance -- --seeds 3 --jobs 3 --compare /tmp/ref-p.json --out /tmp/c-p.json`
   prints `identical: yes`.
9. `npm run build`, then a screenshot check with playwright-core (system Chromium at
   `/usr/lib64/chromium-browser/chromium-browser`) over `dist/` served by a tiny static server: open
   the page with `?dev=1`, screenshot the start screen to `.handoff/shots/dev-start.png`; start a run
   with `Start at 5:00`, wait until play begins, press Escape, screenshot to
   `.handoff/shots/dev-pause.png`. Put the script in `/tmp`, not in the repo.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0; every mechanics line `ok`, including `dev-tools`.
4. Step 8 prints `identical: yes`.
5. `.handoff/shots/dev-start.png` and `.handoff/shots/dev-pause.png` exist; the report states the
   game time shown on the pause screenshot (it must be ≥ 5:00).
6. `npm run check:audio` exits 0.
7. `git status --short` lists only files from Files to touch (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- No gameplay or balance change outside dev mode; do not change tuning or targets.
- Before each balance run, append one line to `.handoff/progress.log`.
- The only checks to run are the Acceptance commands and Step 9. If something outside Acceptance
  fails, note it in the report and finish.

## Out of scope

- Granting specific upgrades or relics from the UI, a console, cheats for normal players.

## If blocked

Stop and report what failed, with the command output.
