/**
 * Every sound in public/sounds.sfx belongs to one group, and the group decides how loud it may be:
 * danger is clearest, rewards are musical, attacks are one soft family, constant sounds are barely there.
 * `npm run check:mix` holds the set to this in simulated fights.
 */
export type SoundGroup = 'danger' | 'reward' | 'attack' | 'constant' | 'interface';

export const SOUND_GROUPS = {
  hurt: 'danger',
  heartbeat: 'danger',
  boss: 'danger',
  toll: 'danger',
  telegraph: 'danger',
  slam: 'danger',
  windup: 'danger',
  chest: 'reward',
  levelup: 'reward',
  shrine: 'reward',
  victory: 'reward',
  defeat: 'reward',
  shot: 'attack',
  swing: 'attack',
  burst: 'attack',
  surge: 'attack',
  dash: 'attack',
  hit: 'constant',
  kill: 'constant',
  ember: 'constant',
  click: 'interface',
  select: 'interface',
} as const satisfies Record<string, SoundGroup>;

export type SoundName = keyof typeof SOUND_GROUPS;
