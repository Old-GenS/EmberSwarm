import type { GameTheme } from 'toneweft';
import type { RealmMusicId } from '../content/realms';
import menu from '../../music/menu.song?raw';
import ashen from '../../music/ashen.song?raw';
import whisper from '../../music/whisper.song?raw';
import frost from '../../music/frost.song?raw';

/** Each theme's song, the bars it loops, and the gain that makes them all equally loud (measured in Emberfall). */
export const THEMES: Record<'menu' | RealmMusicId, GameTheme> = {
  menu: { song: menu, loop: { fromBar: 5, toBar: 32 }, gainDb: -2.5 },
  ashen: { song: ashen, loop: { fromBar: 1, toBar: 48 }, gainDb: -5 },
  whisper: { song: whisper, loop: { fromBar: 1, toBar: 48 }, gainDb: 1.5 },
  frost: { song: frost, loop: { fromBar: 1, toBar: 48 }, gainDb: 1 },
};
