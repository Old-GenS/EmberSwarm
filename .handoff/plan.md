# EmberSwarm: unique map traps and shrines per realm, snowier Frostveil

## Goal

Each realm's map should look and play distinct. Today all three realms share one shrine image, the
Frostveil's black ice is drawn with the Whisperwood's thicket texture tinted blue, and the Ashen Reach
has no trap. Make:

1. **Per-realm shrines:** Ashen `assets/objects/shrine-ashen.webp`, Whisperwood
   `assets/objects/shrine-wood.webp`, Frostveil keeps `assets/objects/shrine.webp` (files already in
   the repo).
2. **Frostveil black ice drawn as ice:** a procedural glassy ice-sheet texture, not the thicket.
3. **Ashen Reach lava vents:** a new trap object using `assets/objects/lava-crack.webp` (in the repo).
   Each vent periodically glows (telegraph), then erupts, burning everything standing on it: the
   player and enemies. Players can lure swarms onto vents.
4. **A snowier Frostveil:** more and slightly larger snowflakes. (Its brighter ground tile is already
   committed.)

Read `AGENTS.md` (map-object rules: sparse, every object does something; Balance workflow; dsh runs
must never lose work) first.

## Files to touch

- `src/content/realms.ts` (shrine file per realm; Ashen object weights)
- `src/content/objects.ts` (VENT constants), `src/content/tuning.ts` (vent knobs)
- `src/sim/objects.ts` (vent placement and cycle), `src/sim/world.ts` (vent eruptions damaging
  enemies), `src/sim/bot.ts` only if vents need a mild cost like thickets
- `src/render/bake.ts` (ice-sheet texture), `src/render/renderer.ts` (shrine per realm, ice sheet,
  vent decal and glow, snow count/size)
- `tools/balance/cli.ts` (ladder `--realms` filter, Step 7)
- `tools/mechanics-check.ts`, `docs/BALANCE.md`, `AGENTS.md`

## Steps

1. `npm ci`. Create `.handoff/results/`. After every step, append one line to `.handoff/report.md`
   with the step number and its outcome (write the full report at the end too).
2. **Identity references** (Whisperwood and Frostveil sims must not change), saved under
   `.handoff/results/`: for each hero `pyromancer`, `shadowblade`, `warden`:
   `npm run balance -- --seeds 3 --jobs 3 --hero <hero> --realm whisperwood --out .handoff/results/ref-w-<hero>.json`
   and the same with `--realm frostveil --out .handoff/results/ref-f-<hero>.json`.
3. **Shrines:** add `shrine: string` to `RealmDef` with the three files above; the renderer loads the
   realm's shrine texture in `init` and in `setRealm` (replacing the single `shrineTex`). Keep
   `SHRINE.drawHeight`, anchors and the charge ring/flame/burst effects as they are.
4. **Ice sheet:** add `bakeIceSheet()` to `src/render/bake.ts`: a soft-edged irregular rounded patch
   (~256 px), translucent deep blue to pale blue gradient, a few thin white crack lines and one soft
   white highlight, transparent outside. Black-ice patches use it (alpha ~0.75) instead of the tinted
   thicket texture. Drop `ICE.tint` if unused.
5. **Lava vents** (Ashen Reach only):
   - Object kind `vent`, placed by the existing hashed placement like thickets (no `rng` draws). Ashen
     weights become `{ blocker: 0.45, vent: 0.25, shrine: 0.3 }`. `VENT = { radius: 62, drawDiameter:
     150, period: 6, telegraph: 1.0 }` in `objects.ts`; each vent's cycle offset comes from its hash.
   - Every `period` seconds an active vent starts a telegraphed circle hazard on itself
     (`addHazard('circle', x, y, VENT.radius, 0, 0, VENT.telegraph, TUNING.vent.playerDamage)`) and
     marks it to also hit enemies: when that hazard lands, every enemy inside takes
     `TUNING.vent.enemyDamage` (new damage source `'vent'`, `bigTargetMul.vent: 0.5`, allowed range
     0.5–2.0). Knobs in `tuning.ts`: `vent.playerDamage: 14` (allowed 8–24), `vent.enemyDamage: 45`
     (allowed 20–80).
   - Render: the lava-crack decal on the ground, a faint ember glow that brightens over the
     telegraph second and flashes on eruption (existing glow or fx textures, tinted; no new images).
     The existing hazard telegraph also shows, as for other circle hazards.
   - Vents never block movement. The skilled bot already avoids telegraphed hazards; add a mild cost
     like thickets only if needed.
6. **Snow:** `SNOW_FLAKES` 70 → 160, flake scale range ×1.4, fall speed ×1.25. Keep them under the
   units and at most alpha 0.6.
7. **Ladder filter:** `npm run balance -- --ladder --realms ashen-reach` runs only the listed realms
   (comma-separated ids) but keeps the same table, bands and step-down check for the realms shown.
8. **Mechanics checks:** `vent-cycle` (a vent telegraphs, then damages the player and an imp standing
   on it), `vent-placement` (vents appear only in the Ashen Reach), `realm-shrines` (each realm's
   `shrine` file differs). Update the count and list in `AGENTS.md`.
9. **Identity:** the Step 2 references print `identical: yes` for all six (`--compare`).
10. **Ashen ladder:** `npm run balance -- --ladder --realms ashen-reach --jobs 3 --out .handoff/results/ladder-ashen.json`.
    Report each hero's Ashen win %; before this change they were Pyromancer 48, Shadowblade 60,
    Warden 52 (band 40–60). Do not tune; just report.
11. **Docs:** `docs/BALANCE.md` (vent knobs, History row with the Ashen ladder numbers), `AGENTS.md`
    (Project layout: vents, per-realm shrines, ice sheet, snow; Playtest decisions: "Each realm has
    its own trap: Ashen lava vents, Whisperwood thorn thickets, Frostveil black ice (2026-12-08)").
12. `npm run build`, then screenshots with playwright-core (system Chromium at
    `/usr/lib64/chromium-browser/chromium-browser`) over `dist/` with a tiny static server (script in
    `/tmp`), saved to `.handoff/results/`: `ashen-vent.png` (`?debug=1&seed=1&god=1&bot=1&speed=4`
    about 1 minute in, showing a vent and a shrine), `frost.png` (`&realm=frostveil`, showing black
    ice and snow), `wood-shrine.png` (`&realm=whisperwood`, showing a shrine).

## Acceptance

1. `npm ci` exits 0.
2. `npm run build` exits 0.
3. `npm test` exits 0; every mechanics line `ok`, including `vent-cycle`, `vent-placement`,
   `realm-shrines`.
4. Step 9 prints `identical: yes` six times.
5. `.handoff/results/ladder-ashen.json` exists and the report lists each hero's Ashen win %.
6. The three screenshots exist in `.handoff/results/`.
7. `npm run check:sfx` exits 0.
8. `git status --short` lists only files from Files to touch (plus `.handoff/`).

## Parallel work

None — do it sequentially.

## Constraints

- Do not commit, push, or switch branches.
- A step may touch a file outside Files to touch when it has to; list every such file in the report
  under "outside the plan", one line each saying why.
- Write all outputs under `.handoff/results/`, never `/tmp` (the VM's `/tmp` is lost if it stops).
  Append each step's outcome to `.handoff/report.md` as soon as it finishes.
- `src/sim` stays DOM-free and deterministic (no `Math.random`, no clock, no new `rng` draws).
- No change to heroes, enemies, other knobs, the Whisperwood or Frostveil simulation.
- The only checks to run are the Acceptance commands, the Step 2/9/10 balance runs and Step 12. If
  something outside Acceptance fails, note it in the report and finish.

## Out of scope

- New Krea art, balance tuning, other realms' traps.

## If blocked

Stop and report what failed, with the command output.
