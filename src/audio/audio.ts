/* Emberswarm audio: Toneweft's game mixer with this game's songs (public/music/) and sounds
   (public/sounds.sfx). A song plays from the files `npm run bake` made, or live after an edit. The bake makes every song equally loud. */
import { GameAudio } from 'toneweft/game';
import type { RealmMusicId } from '../content/realms';

export type ThemeId = 'menu' | RealmMusicId;

export const audio = new GameAudio<ThemeId>({
  music: 'music/',
  sfx: 'sounds.sfx',
  reverbSeconds: 1.6,
});

if (typeof window !== 'undefined' && (new URLSearchParams(location.search).has('audiodebug') || new URLSearchParams(location.search).has('debug'))) {
  (window as any).__audio = audio;
}
