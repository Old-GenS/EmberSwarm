/**
 * Every sound in public/sounds.sfx belongs to one group, and the group sets how loud it may be:
 * danger is clearest, rewards are musical, attacks are one soft family, constant sounds are barely there.
 * `npm run check:mix` holds the bank to this in simulated fights.
 */
export type SoundGroup = 'danger' | 'reward' | 'attack' | 'constant' | 'interface';

export const SOUND_GROUPS: Record<string, SoundGroup> = {
  hurt: 'danger', heartbeat: 'danger', boss: 'danger', toll: 'danger', telegraph: 'danger', slam: 'danger', charge: 'danger', fuse: 'danger', chill: 'danger',
  levelup: 'reward', chest: 'reward', victory: 'reward', defeat: 'reward',
  shrine1: 'reward', shrine2: 'reward', shrine3: 'reward', shrine4: 'reward', shrine5: 'reward', shrine6: 'reward',
  bolt: 'attack', lance: 'attack', slash: 'attack', shade: 'attack', cleave: 'attack', nova: 'attack', explode: 'attack', wrath: 'attack', blaze: 'attack', dash: 'attack', ward: 'attack',
  hit: 'constant', kill: 'constant', ember: 'constant', spit: 'constant', shatter: 'constant',
  click: 'interface', back: 'interface', select: 'interface',
};
