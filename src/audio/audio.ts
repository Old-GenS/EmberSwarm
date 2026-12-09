/* Emberswarm audio engine. Music is Toneweft songs from music/ (see src/audio/music.ts); sound
   effects are Toneweft sounds from sfx/emberswarm.sfx. Ported from Emberfall with the same bus
   structure and gains, so its measured loudness carries over. */

import { Engine, Sfx, parseSfx, parseSong, type Song } from 'toneweft';
import type { RealmMusicId } from '../content/realms';
import { THEME_SONGS, THEME_LOOPS, THEME_GAIN_DB } from './music';
import sfxText from '../../sfx/emberswarm.sfx?raw';

export type ThemeId = 'menu' | RealmMusicId;

// Music bus trim: puts the music (-38.5 LUFS, see tools/music-check.mjs) about 2 LU under the combat SFX.
const TONEWEFT_TRIM = 1.64;

export class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicBus!: GainNode;
  private sfxBus!: GainNode;
  private reverb!: ConvolverNode;
  private reverbGain!: GainNode;
  private sfxVerb!: GainNode;
  private musicLevel = 1; // 0..1, on/off
  private sfxLevel = 1;
  private currentTheme: ThemeId | null = null;
  private playing = false;
  private boss = false;
  private tw: Engine | null = null;
  private fx: Sfx | null = null;
  private twTrim!: GainNode;
  private twSongs = new Map<ThemeId, Song>();
  private twTheme: ThemeId | null = null;

  /** Actual accepted plays per sound name (debug/check hook); cheap to maintain. */
  readonly counts: Record<string, number> = {};

  get ready(): boolean { return this.ctx !== null; }
  /** AudioContext state, or 'none' before init. */
  get state(): string { return this.ctx?.state ?? 'none'; }
  /** Currently requested theme, or null before the first playMusic. */
  get theme(): ThemeId | null { return this.currentTheme; }
  /** Last requested boss-layer state. */
  get bossLayer(): boolean { return this.boss; }

  /** Hidden tab: suspend the whole audio graph so music synthesis stops costing CPU. */
  async suspendForHidden(): Promise<void> {
    if (this.ctx && this.ctx.state === 'running') await this.ctx.suspend();
  }

  /** Tab visible again: resume the audio graph if it was suspended. */
  async resumeFromHidden(): Promise<void> {
    if (this.ctx && this.ctx.state === 'suspended') await this.ctx.resume();
  }

  async init(): Promise<void> {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') await this.ctx.resume();
      return;
    }
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx: AudioContext = new Ctx();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 20;
    comp.ratio.value = 6;
    comp.attack.value = 0.004;
    comp.release.value = 0.25;
    this.master.connect(comp).connect(ctx.destination);

    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.22 * this.musicLevel;
    this.musicBus.connect(this.master);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.55 * this.sfxLevel;
    this.sfxBus.connect(this.master);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.makeImpulse(1.6, 2.2); // was 2.8 s; shorter tail, lighter convolution
    this.reverbGain = ctx.createGain();
    this.reverbGain.gain.value = 0.5;
    this.reverbGain.connect(this.reverb).connect(this.master);
    this.sfxVerb = ctx.createGain();
    this.sfxVerb.gain.value = this.sfxLevel;
    this.sfxVerb.connect(this.reverbGain);
    this.twTrim = ctx.createGain();
    this.twTrim.gain.value = TONEWEFT_TRIM;
    this.twTrim.connect(this.musicBus);
    // Toneweft has its own reverb, so it goes straight to the music bus and skips ours.
    // Lighter live playback: a 1.6 s reverb tail instead of the style's 2.8 s, and no level meters.
    this.tw = new Engine(ctx, { destination: this.twTrim, masterChain: false, reverbMaxSeconds: 1.6, meters: false });
    const sounds = parseSfx(sfxText);
    if (sounds.ok) {
      this.fx = new Sfx(ctx, { destination: this.sfxBus, reverb: this.sfxVerb });
      this.fx.load(sounds.bank);
    } else {
      console.error('toneweft: could not parse sfx/emberswarm.sfx', sounds.errors);
    }
    if (ctx.state === 'suspended') await ctx.resume();
    if (this.playing && this.currentTheme && this.musicLevel > 0) this.startToneweft(this.currentTheme, this.boss);
  }

  private makeImpulse(duration: number, decay: number): AudioBuffer {
    const ctx = this.ctx!;
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
    }
    return buf;
  }

  /** Music level 0..1 (squared so on/off reuses the slider curve). */
  setMusicLevel(v: number) {
    const wasOn = this.musicLevel > 0;
    this.musicLevel = v * v;
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(0.22 * this.musicLevel, this.ctx.currentTime, 0.08);
    // Music off stops synthesis (muting alone kept every voice rendering); on resumes the theme.
    const isOn = this.musicLevel > 0;
    if (wasOn && !isOn) {
      this.tw?.pause();
      this.twTheme = null;
    } else if (!wasOn && isOn && this.playing && this.currentTheme) {
      this.startToneweft(this.currentTheme, this.boss);
    }
  }
  /** Sound-effect level 0..1, same curve. */
  setSfxLevel(v: number) {
    this.sfxLevel = v * v;
    if (!this.ctx) return;
    this.sfxBus.gain.setTargetAtTime(0.55 * this.sfxLevel, this.ctx.currentTime, 0.05);
    this.sfxVerb.gain.setTargetAtTime(this.sfxLevel, this.ctx.currentTime, 0.05);
  }

  setMusicOn(on: boolean): void {
    this.setMusicLevel(on ? 1 : 0);
  }

  setSfxOn(on: boolean): void {
    this.setSfxLevel(on ? 1 : 0);
  }

  /** Fade the song's boss layer in (true) or out (false) over 1.5 s. */
  setBossLayer(on: boolean): void {
    this.boss = on;
    this.tw?.setLayerVolume('boss', on ? 1 : 0, 1.5);
  }

  playMusic(theme: ThemeId, boss = false): void {
    if (this.currentTheme === theme && this.playing && this.boss === boss) return;
    this.currentTheme = theme;
    this.boss = boss;
    this.playing = true;
    if (!this.ctx || this.musicLevel <= 0) return;
    this.startToneweft(theme, boss);
  }

  stopMusic(): void {
    this.playing = false;
    this.tw?.pause();
    this.twTheme = null;
  }

  private startToneweft(theme: ThemeId, boss: boolean): void {
    const tw = this.tw;
    if (!tw) return;
    if (theme !== this.twTheme) {
      let song = this.twSongs.get(theme);
      if (!song) {
        const parsed = parseSong(THEME_SONGS[theme]);
        if (!parsed.ok) {
          console.error(`toneweft: could not parse the ${theme} song`, parsed.errors);
          return;
        }
        song = parsed.song;
        this.twSongs.set(theme, song);
      }
      tw.load(song);
      const numbered = song.bars.filter((bar) => bar.number >= 1);
      tw.setLoop(
        THEME_LOOPS[theme] ?? {
          fromBar: numbered[0].number,
          toBar: numbered[numbered.length - 1].number,
        },
      );
      tw.setLayerVolume('boss', boss ? 1 : 0);
      this.twTrim.gain.setValueAtTime(TONEWEFT_TRIM * Math.pow(10, THEME_GAIN_DB[theme] / 20), this.ctx!.currentTime);
      tw.play();
      this.twTheme = theme;
    } else {
      tw.setLayerVolume('boss', boss ? 1 : 0, 1.5);
      if (!tw.playing) tw.play();
    }
  }

  /* ----------------------------------- SFX ----------------------------------- */

  /** Plays a named sound from sfx/emberswarm.sfx; unknown names are ignored. */
  sfx(name: string): void {
    if (!this.ctx || this.sfxLevel <= 0) return;
    if (this.fx?.play(name)) this.counts[name] = (this.counts[name] ?? 0) + 1;
  }
}

export const audio = new AudioEngine();
if (typeof window !== 'undefined' && (new URLSearchParams(location.search).has('audiodebug') || new URLSearchParams(location.search).has('debug'))) {
  (window as any).__audio = audio;
}
