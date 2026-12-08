import type { ThemeId } from './audio';
import menu from '../../music/menu.song?raw';
import ashen from '../../music/ashen.song?raw';
import whisper from '../../music/whisper.song?raw';
import frost from '../../music/frost.song?raw';

/** Song text for each theme. Replace a theme's entry when its real song lands. */
export const THEME_SONGS: Record<ThemeId, string> = {
  menu: menu,
  ashen: ashen,
  whisper: whisper,
  frost: frost,
};

/** Loop range per theme; themes not listed loop all numbered bars. */
export const THEME_LOOPS: Partial<Record<ThemeId, { fromBar: number; toBar: number }>> = {
  menu: { fromBar: 5, toBar: 32 },
  ashen: { fromBar: 1, toBar: 48 },
  whisper: { fromBar: 1, toBar: 48 },
  frost: { fromBar: 1, toBar: 48 },
};

/** Gain in dB per theme so every song's base layer has the same perceived loudness (K-weighted, gated; target LEVEL_TARGET_LUFS in tools/music-check.mjs). */
export const THEME_GAIN_DB: Record<ThemeId, number> = {
  menu: -3.5,
  ashen: -5,
  whisper: -5,
  frost: -5,
};
