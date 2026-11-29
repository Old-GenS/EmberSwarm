// DOM overlay: HUD, level-up choices, banners, boss bar, pause, death and victory.
// DOM is fine here: it changes a few times per second, not per entity.
import { BOSS_TYPE, ENEMIES } from '../content/defs';
import type { World } from '../sim/world';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

const KIND_TAG: Record<string, string> = {
  weapon: 'Weapon',
  modifier: 'Modifier',
  stat: 'Boon',
  resonance: 'Resonance',
};

export class Hud {
  private hpFill = $('#hp-fill');
  private xpFill = $('#xp-fill');
  private timer = $('#timer');
  private level = $('#level');
  private kills = $('#kills');
  private levelup = $('#levelup');
  private cards = $('#cards');
  private death = $('#death');
  private deathStats = $('#death-stats');
  private victory = $('#victory');
  private victoryStats = $('#victory-stats');
  private pause = $('#pause');
  private hurt = $('#hurt');
  private banner = $('#banner');
  private boss = $('#boss');
  private bossFill = $('#boss-fill');
  private bossName = $('#boss-name');
  private shownChoices: unknown = null;
  private last = '';
  private bannerUntil = 0;

  constructor(
    private onChoose: (i: number) => void,
    private onRestart: () => void,
    private onResume: () => void,
  ) {
    $('#restart').addEventListener('click', () => this.onRestart());
    $('#victory-restart').addEventListener('click', () => this.onRestart());
    $('#resume').addEventListener('click', () => this.onResume());
    window.addEventListener('keydown', (e) => {
      if (!this.levelup.hidden && /^Digit[1-3]$/.test(e.code)) this.onChoose(Number(e.code.slice(5)) - 1);
      if (!this.death.hidden && (e.code === 'Enter' || e.code === 'Space')) this.onRestart();
      if (!this.victory.hidden && (e.code === 'Enter' || e.code === 'Space')) this.onRestart();
    });
  }

  update(w: World, paused: boolean): void {
    const hp = Math.max(0, w.hp / w.stats.maxHp);
    const xp = w.xp / w.xpNext;
    const time = fmtTime(w.time);
    const key = `${hp.toFixed(3)}|${xp.toFixed(3)}|${time}|${w.level}|${w.kills}`;
    if (key !== this.last) {
      this.last = key;
      this.hpFill.style.transform = `scaleX(${hp})`;
      this.xpFill.style.transform = `scaleX(${xp})`;
      this.timer.textContent = time;
      this.level.textContent = `Lv ${w.level}`;
      this.kills.textContent = `${w.kills}`;
    }
    if (w.events.playerHurt > 0) {
      this.hurt.classList.remove('flash');
      void this.hurt.offsetWidth; // restart the CSS animation
      this.hurt.classList.add('flash');
    }

    // Banner: the latest scheduled line holds for 2.5 s, then fades.
    const banners = w.events.banners;
    if (banners.length > 0) {
      this.banner.textContent = banners[banners.length - 1];
      this.bannerUntil = performance.now() + 2500;
      this.banner.classList.add('show');
    } else if (performance.now() > this.bannerUntil) {
      this.banner.classList.remove('show');
    }

    // Boss bar.
    const bossAlive = w.bossSlot >= 0 && w.ealive[w.bossSlot] === 1;
    this.boss.hidden = !bossAlive;
    if (bossAlive) {
      this.bossName.textContent = ENEMIES[BOSS_TYPE].name;
      this.bossFill.style.transform = `scaleX(${Math.max(0, Math.min(1, w.ehp[w.bossSlot] / w.emaxHp[w.bossSlot]))})`;
    }

    this.pause.hidden = !paused || w.state !== 'playing';

    if (w.state === 'levelup' && this.shownChoices !== w.choices) {
      this.shownChoices = w.choices;
      this.cards.replaceChildren(
        ...w.choices.map((u, i) => {
          const b = document.createElement('button');
          b.className = `card ${u.kind}`;
          const rank = (w.ranks[u.id] ?? 0) + 1;
          b.innerHTML = `<span class="key">${i + 1}</span><span class="tag"></span><h3></h3><p></p><span class="rank"></span>`;
          b.querySelector('.tag')!.textContent = KIND_TAG[u.kind] ?? u.kind;
          b.querySelector('h3')!.textContent = u.name;
          b.querySelector('p')!.textContent = u.desc(rank);
          b.querySelector('.rank')!.textContent = rank === 1 ? 'New' : `Rank ${rank}`;
          b.addEventListener('click', () => this.onChoose(i));
          return b;
        }),
      );
    }
    this.levelup.hidden = w.state !== 'levelup';
    if (w.state !== 'levelup') this.shownChoices = null;

    if (w.state === 'dead' && this.death.hidden) {
      this.deathStats.textContent = `Survived ${fmtTime(w.time)} · Level ${w.level} · ${w.kills} slain`;
    }
    this.death.hidden = w.state !== 'dead';

    if (w.state === 'won' && this.victory.hidden) {
      this.victoryStats.textContent = `Survived ${fmtTime(w.time)} · Level ${w.level} · ${w.kills} slain`;
    }
    this.victory.hidden = w.state !== 'won';
  }
}

export function fmtTime(t: number): string {
  return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
}
