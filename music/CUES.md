# Emberswarm cue sheet

Toneweft songs in this folder. One looping `.song` per theme; the game plays it with
`audio.playMusic(theme, boss)`, and the boss layer fades in over 1.5 s with
`audio.setBossLayer(true)`. Keys, modes, bars and tempos are Emberfall's measured songs, reused
unchanged.

| Cue | Plays on | Key / mode | BPM | Bars (loop) | Style | Mood and base layer | Boss layer adds |
|---|---|---|---|---|---|---|---|
| `ashen` — The Ashen Reach | the run | D minor | 84 | 48 (1–48) | cinematic | Smouldering ruin: the falling ember motif on cello over organ and choir, a low-strings ostinato, a tolling bell, half-time toms and timpani. | Driving low toms and crash accents on each beat, low brass stabs, the motif doubled an octave up — The Molten Warden (from 10:00). |
| `menu` | death and victory screens | D minor | 72 | 32 (5–32) | ambient | Embers of a dead kingdom: sparse piano-like lead, wide pad, no drums. A 4-bar intro, then the main motif. | — (no boss) |

## Reserved for later realms

| Cue | Realm | Key / mode | BPM | Bars | Style | Emberfall cue description |
|---|---|---|---|---|---|---|
| `map` | map between battles, rewards | E minor | 66 | 32 | orchestral | A lonely road through ruins: low bowed-string ostinato, organ-like pad, a distant tolling bell lead (high, sparse), a muffled low tom on beat 1 every other bar. |
| `whisper` | The Whisperwood | A minor | 72 | 48 | ambient | The forest is listening: slow plucked arpeggio in the low-mid register, breathy choir-like pad, a hesitant lead with long rests, a faint rim/low-tom heartbeat. |
| `frost` | The Frostveil Peaks | E minor | 76 | 48 | cinematic | Silence carved in ice: bell-like arpeggio, glassy pad, a motif descending from high E, timpani-like low tom on bar downbeats only. |
| `sanctum` | The Sunken Sanctum | C# harmonic minor | 60 | 48 | orchestral | What the tide kept: a slow drowned hymn in organ-like four-part chords, a deep slow bass on a chromatic lament line, a solemn lead. |
| `throne` | The Ember Throne | C Phrygian | 96 | 64 | cinematic | The last light before the dark: a gothic organ ostinato, a tolling bell on each bar, a choir pad, a heavy half-time kick/tom pattern, a stern lead with the ♭2 everywhere. |

## Mix

Levels reuse Emberfall's measured `THEME_GAIN_DB` and `TONEWEFT_TRIM` in `src/audio/audio.ts` and
`src/audio/music.ts`: the music base layer sits at about −38.5 LUFS on the music bus, and combat SFX
at about −36.6 LUFS, so music is roughly 2 LU under the hits. Do not change those constants without
re-measuring perceived (K-weighted, gated) loudness.
