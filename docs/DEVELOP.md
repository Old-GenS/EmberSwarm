# Developing EmberSwarm

## Setup and commands

Needs Node 22 or newer.

```
npm install
npm run dev              # local dev server (Vite, reachable on the LAN)
npm run build            # fails if a song was edited but not baked; typecheck + production build into dist/
npm test                 # headless sim check + mechanics checks
npm run balance          # balance harness: bots over seeded runs, 11 targets, HTML report
npm run bake             # after editing a song: saves it as audio files (needs ffmpeg and Chromium)
npm run check:sfx        # sound bank check (loudness, clipping, repeat stacking)
npm run check:audio      # browser audio check
npm run check:perf       # browser performance check
```

`npm run balance` takes `--hero`, `--realm`, `--seeds`, `--seed-start`, `--jobs` and `--compare`;
see [BALANCE.md](BALANCE.md) for the targets and workflow.

## Stack and deploys

Web, TypeScript, Vite and PixiJS, with music and sound from
[Toneweft](https://github.com/Old-GenS/toneweft). The simulation (`src/sim`) is deterministic and
DOM-free, so bots and the balance harness run it headless.

Songs are text in `public/music/`. While you edit one it plays live; `npm run bake` then saves the audio
files that players hear, which are committed.

- **Website:** Cloudflare (Workers with static assets) builds and serves
  https://emberswarm.ogsapps.cc on every push to `main`.
- **Test pages:** Cloudflare also builds every other branch. A comment on the pull request links to the page
  that follows the branch; Cloudflare's own comment links to one fixed version.
- **itch.io:** `.github/workflows/itch.yml` builds and uploads the same build to
  https://uncleruckus19.itch.io/emberswarm with butler (needs the `BUTLER_API_KEY` repo secret).
- **Branch rules:** `main` cannot be deleted or force-pushed; outside contributors open a pull
  request.

## More docs

- [DEV-MODE.md](DEV-MODE.md): dev mode and URL flags for playtesting later content.
- [BALANCE.md](BALANCE.md): balance targets, knobs and history.
- [../AGENTS.md](../AGENTS.md): the brief, decisions, project layout and lessons for contributors
  (human or agent).
