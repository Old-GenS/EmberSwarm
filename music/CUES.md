# Emberswarm cue sheet

One looping Toneweft song per theme. The ones the game plays are in `public/music/`, with the audio files
`npm run bake` makes; the ones for later realms wait in this folder. The game plays a song with
`audio.playMusic(theme)`, and the boss layer fades in over 1.5 s with `audio.setIntensity(true)`. Keys, modes and
tempos are Emberfall's measured songs. The realm songs loop only their first two sections, and all are baked in
mono, because a decoded song stays in the player's memory: 33 to 39 MB each, where the full stereo songs would
take about 100.

| Cue | Plays on | Key / mode | BPM | Bars (loop) | Style | Mood and base layer | Boss layer adds |
|---|---|---|---|---|---|---|---|
| `ashen` — The Ashen Reach | the run | D minor | 84 | 48 (1–32) | cinematic | Smouldering ruin: the falling ember motif on cello over organ and choir, a low-strings ostinato, a tolling bell, half-time toms and timpani. | Driving low toms and crash accents on each beat, low brass stabs, the motif doubled an octave up — The Molten Warden (from 10:00). |
| `whisper` — The Whisperwood | the run | A minor | 72 | 48 (1–32) | ambient | The forest is listening: slow plucked arpeggio, breathy choir-like pad, a hesitant lead with long rests, a faint rim/low-tom heartbeat. | A heavier low-tom pulse, a low organ pedal and a darting bell line — The Pale Stag. |
| `frost` — The Frostveil Peaks | the run | E minor | 76 | 48 (1–28) | cinematic | Silence carved in ice: a bell arpeggio over a glassy pad, a high bowed line falling from E, one low timpani on the downbeat. | Eighth-note low strings, timpani rolls, a higher choir, low brass stabs — The Winter's Herald. |
| `menu` | death and victory screens | D minor | 72 | 32 (5–32) | ambient | Embers of a dead kingdom: sparse piano-like lead, wide pad, no drums. A 4-bar intro, then the main motif. | — (no boss) |

## Reserved for later realms

| Cue | Realm | Key / mode | BPM | Bars | Style | Emberfall cue description |
|---|---|---|---|---|---|---|
| `map` | map between battles, rewards | E minor | 66 | 32 | orchestral | A lonely road through ruins: low bowed-string ostinato, organ-like pad, a distant tolling bell lead (high, sparse), a muffled low tom on beat 1 every other bar. |
| `sanctum` | The Sunken Sanctum | C# harmonic minor | 60 | 48 | orchestral | What the tide kept: a slow drowned hymn in organ-like four-part chords, a deep slow bass on a chromatic lament line, a solemn lead. |
| `throne` | The Ember Throne | C Phrygian | 96 | 64 | cinematic | The last light before the dark: a gothic organ ostinato, a tolling bell on each bar, a choir pad, a heavy half-time kick/tom pattern, a stern lead with the ♭2 everywhere. |

## Mix

The mix is `GameAudio`'s default, as in Emberfall: the music base layer sits about 2 LU under the
combat SFX. Each theme's gain is `gainDb` in `src/audio/audio.ts`. Do not change them without
re-measuring perceived (K-weighted, gated) loudness.
