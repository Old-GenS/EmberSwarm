/* Emberswarm audio: Toneweft's game mixer with this game's songs (music/) and sounds
   (sfx/emberswarm.sfx). */
import { GameAudio } from 'toneweft';
import { THEMES } from './music';
import sfxText from '../../sfx/emberswarm.sfx?raw';

export type ThemeId = keyof typeof THEMES;

/** Shorter reverbs than the defaults and no level meters: the synth shares a phone's CPU with the swarm. */
export const audio = new GameAudio<ThemeId>({
  themes: THEMES,
  sfx: sfxText,
  reverbSeconds: 1.6,
  engine: { reverbMaxSeconds: 1.6, meters: false },
});

if (typeof window !== 'undefined' && (new URLSearchParams(location.search).has('audiodebug') || new URLSearchParams(location.search).has('debug'))) {
  (window as any).__audio = audio;
}
