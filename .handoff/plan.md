# Emberswarm: realm framework (Ashen Reach becomes realm 1)

## Goal

Prepare for a second realm (The Whisperwood, next chunk) without changing the Ashen Reach. Every
run takes place in one realm chosen on the start screen; a realm can be locked until another is
beaten. Move everything that is Ashen-Reach-specific behind a realm definition. The Ashen Reach must
play byte-identically (balance compare `identical: yes` for both heroes). Read `AGENTS.md` first.

## Files to touch

- `src/content/realms.ts` — new: `RealmDef`, `REALMS`, `realmById`, unlock helper.
- `src/content/waves.ts`, `src/content/defs.ts`, `src/content/objects.ts` — Ashen data moves into
  or is referenced by the Ashen realm entry (keep existing exports working as aliases if that keeps
  the diff small).
- `src/sim/world.ts`, `src/sim/director.ts`, `src/sim/boss.ts`, `src/sim/objects.ts`
- `src/render/renderer.ts`, `src/ui/hud.ts`, `index.html`, `src/style.css`, `src/main.ts`
- `src/audio/audio.ts`, `src/audio/sfx-router.ts`
- `tools/balance/cli.ts`, `tools/balance/run.ts`, `tools/mechanics-check.ts`, `tools/sim-check.ts`
  (only if they construct `World` and need the realm argument)
- `AGENTS.md`, `README.md`

## Steps

1. `npm ci`. References before any change:
   `npm run balance -- --seeds 3 --jobs 3 --out /tmp/ref-p.json` and
   `npm run balance -- --hero shadowblade --seeds 3 --jobs 3 --out /tmp/ref-s.json`.
2. **`RealmDef`** (pure data in `src/content/realms.ts`): `id`, `name`, `subtitle`, `ground`
   (texture path), `colors` (the current `REALM` fields `ground`, `groundLit`, `accent`), `music`
   (theme id), `phases` (base phase table; the tuning multipliers are applied the same way as today),
   `enemies` (the enemy type indexes its phase `mix` columns refer to, in column order), `bossType`,
   `bossBanner` (`'The Molten Warden rises'`), `districtThemes`, `unlockedBy` (`null` or a realm id).
   `REALMS` holds one entry today, `ashen-reach`, filled with exactly the current values
   (`ashen-ground.webp`, `'ashen'` music, `BASE_PHASES`, enemy columns imp/hound/brute/charger/
   caster/bomber/crawler/clot, `BOSS_TYPE`, the current district themes, `unlockedBy: null`).
   `realmById(id)` falls back to `ashen-reach` for unknown ids.
3. **Sim.** `new World(seed, heroId, pacts, realmId = 'ashen-reach')`; `world.realm` is the def.
   The director, phase lookups, spawn mix, boss spawn, boss banner and district themes read from
   `world.realm`. `boss.ts` dispatches the boss's update by `world.realm.bossType` through a small
   `BOSS_AI` map (only the Molten Warden entry exists now). No new randomness and no change to call
   order, so runs stay byte-identical.
4. **Renderer/HUD/audio.** Ground texture and colours come from the realm; the boss bar name from
   `ENEMIES[world.realm.bossType]`; `ThemeId` widens to `'menu' | <realm music ids>` and the
   sfx router plays `world.realm.music` and recognises `world.realm.bossBanner`.
5. **Start screen.** A realm row above the hero cards: one card per realm (name, subtitle, accent
   border). Locked realms show a padlock line `Defeat <unlockedBy name> to enter` and cannot be
   picked. The chosen realm is saved in `localStorage['emberswarm.realm']` (try/catch like the other
   keys). A win records the realm id in `localStorage['emberswarm.cleared']` (JSON array).
   `?realm=ID` selects a realm and ignores locks (for testing). With one realm the row shows its
   single card selected.
6. **Harness.** `npm run balance` takes `--realm ID` (default `ashen-reach`) and passes it to
   `World`; record it in the report JSON.
7. **Mechanics.** Add `realms`: `realmById('nope').id === 'ashen-reach'`; a `World` built without a
   realm and one built with `'ashen-reach'` step identically for 600 steps with the skilled bot
   (same `kills`, `level`, `px/py`); the unlock helper reports a realm with `unlockedBy: 'ashen-reach'`
   as locked until `'ashen-reach'` is in the cleared list (test the helper with a fake list).
8. **Docs.** `AGENTS.md` Project layout (`realms.ts`, realm flow, `?realm=`, `--realm`, mechanics
   count) and `README.md` (start screen realm choice).
9. Identity: `npm run balance -- --seeds 3 --jobs 3 --compare /tmp/ref-p.json --out /tmp/c-p.json`
   and the Shadowblade equivalent against `/tmp/ref-s.json` both print `identical: yes`.
10. `npm run build`, then `node tools/perf-check.mjs --only desktop-bot --seconds 10 --shots .handoff/shots`.

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0; every mechanics line `ok`, including `realms`.
4. Step 9 prints `identical: yes` twice.
5. `npm run check:audio` exits 0.
6. `.handoff/shots/desktop-bot.png` exists.
7. `git status --short` lists only files from Files to touch (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- No gameplay, balance, art or sound changes for the Ashen Reach. Do not change
  `src/content/tuning.ts` or balance targets.
- Before each balance or perf run, append one line to `.handoff/progress.log`.
- The only checks to run are the Acceptance commands and Step 10. If something outside Acceptance
  fails, note it in the report and finish.

## Out of scope

- Whisperwood content, new enemies, new bosses, new art, chained realms.

## If blocked

Stop and report what failed, with the command output.
