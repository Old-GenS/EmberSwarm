# Dev mode

Dev mode is for playtesting later realms, bosses and big builds without playing through earlier
runs. It works on desktop and phone, and it never affects bots or balance runs.

## Turning it on and off

- Tap or click the start-screen title five times within three seconds (a `Dev mode on` /
  `Dev mode off` toast confirms it), or
- open the game with `?dev=1` (`?dev=0` turns it off).

The setting is remembered on the device (`localStorage['emberswarm.dev']`). While it is on, a small
`DEV` badge sits in the bottom-left corner; clicking it on the start screen turns dev mode off.

## Start screen

- Every realm card is selectable, locks ignored.
- **God mode:** the run starts invulnerable.
- **Start at:** `0:00`, `5:00` or `9:30 (boss)`. The early minutes are played by the skilled bot
  (invulnerable, focused upgrade picks) in fast-forward slices while a `Fast-forwarding… m:ss`
  toast counts up; you then take over with the bot's build.
- **Start level:** `1`, `10` or `20`; missing levels arrive as normal level-up choices.

These choices are saved in `localStorage['emberswarm.devopts']` and only apply while dev mode is on.

Quickest way to the Pale Stag: dev mode on, The Whisperwood, Start at 9:30.

## Pause / Build screen

- **God mode** on or off.
- **+1 level** and **+5 levels** (the level-up screens open on resume).
- **Summon boss:** spawns the realm's boss next to you, without free upgrades.
- **Speed:** cycles 1× / 2× / 4×.
- **Build tester** (expand it under Dev): every upgrade the current hero can take, grouped by kind,
  with its rank and three buttons: **+** adds a rank (requirements ignored, for testing), **−**
  removes one (weapons, modifiers and resonances; stat boons cannot be removed mid-run), and
  **Offers: on/off** stops it appearing on level-ups for this run. Use it to set up a build and test
  it without waiting for the right offers.

## URL flags

Combine with `&`:

| Flag | Effect |
|---|---|
| `?realm=whisperwood` | pick a realm, locks ignored |
| `?hero=shadowblade` / `?hero=warden` | pick a hero |
| `?god=1` | no contact damage |
| `?speed=N` | game speed 1–16 |
| `?seed=N` | fixed run seed |
| `?bot=1` | autopilot with focused picks |
| `?debug=1` | console hooks on `window.__game`: `world`, `boss()`, `grant(id, ranks)`, `stress(n)`, `bot()` |
| `?dev=1` / `?dev=0` | switch and remember dev mode |

`?debug`, `?bot`, `?god` and `?seed` skip the start screen.
