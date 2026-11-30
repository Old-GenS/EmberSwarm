// DOM overlay: HUD, level-up choices, banners, boss bar, pause, death and victory.
// DOM is fine here: it changes a few times per second, not per entity.
import { BOSS_TYPE, DASH, ENEMIES, HEROES } from '../content/defs';
import { relicById } from '../content/relics';
import { PACTS } from '../content/pacts';
import { audio } from '../audio/audio';
import type { World } from '../sim/world';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

const PACT_STORAGE = 'emberswarm.pacts';
const HERO_STORAGE = 'emberswarm.hero';

const HERO_SUMMARIES: Record<string, string> = {
  pyromancer: 'Bolts of ember from afar.',
  shadowblade: 'Close-range arcs; a dash that cuts.',
};

/** Read the hero picked on the start screen; unknown/missing storage means Pyromancer. */
export function readSavedHero(): string {
  try {
    const raw = localStorage.getItem(HERO_STORAGE);
    if (raw && HEROES[raw]) return raw;
  } catch { /* ignore unavailable storage */ }
  return 'pyromancer';
}

function saveHero(id: string): void {
  try {
    localStorage.setItem(HERO_STORAGE, id);
  } catch { /* ignore unavailable storage */ }
}

/** Read the pacts picked on the start screen; malformed/unavailable storage is empty. */
export function readSavedPacts(): string[] {
  try {
    const raw = localStorage.getItem(PACT_STORAGE);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    const ids = new Set(parsed.filter((id): id is string => typeof id === 'string'));
    return PACTS.filter((p) => ids.has(p.id)).map((p) => p.id);
  } catch {
    return [];
  }
}

function savePacts(ids: Iterable<string>): void {
  try {
    const chosen = new Set(ids);
    localStorage.setItem(PACT_STORAGE, JSON.stringify(PACTS.filter((p) => chosen.has(p.id)).map((p) => p.id)));
  } catch { /* ignore unavailable storage */ }
}

const KIND_TAG: Record<string, string> = {
  weapon: 'Weapon',
  modifier: 'Modifier',
  stat: 'Boon',
  resonance: 'Resonance',
};

/** Keys pressed this soon after a level-up or chest opens are ignored (they were meant for movement). */
const CHOICE_GRACE_MS = 300;

export class Hud {
  private choiceOpenedAt = 0;
  private hpFill = $('#hp-fill');
  private xpFill = $('#xp-fill');
  private timer = $('#timer');
  private speedBadge = $('#speed-badge');
  private level = $('#level');
  private kills = $('#kills');
  private levelup = $('#levelup');
  private cards = $('#cards');
  private chest = $('#chest');
  private relicCards = $('#relic-cards');
  private relicPills = $('#relic-pills');
  private pauseRelicsWrap = $('#pause-relics-wrap');
  private pauseRelics = $('#pause-relics');
  private chestRelicCount = 0;
  private shownChestChoices: unknown = null;
  private shownRelics = '';
  private death = $('#death');
  private deathStats = $('#death-stats');
  private victory = $('#victory');
  private victoryStats = $('#victory-stats');
  private pause = $('#pause');
  private start = $('#start');
  private heroCards = $('#hero-cards');
  private heroButtons = new Map<string, HTMLButtonElement>();
  private selectedHero = 'pyromancer';
  private pactCards = $('#pact-cards');
  private pactRank = $('#pact-rank');
  private pactButtons = new Map<string, HTMLButtonElement>();
  private chosenPacts = new Set(readSavedPacts());
  private shownPactRank = -1;
  private hurt = $('#hurt');
  private banner = $('#banner');
  private dashBtn = $('#dash-btn') as HTMLButtonElement;
  private dashPip = $('#dash-pip');
  private lastDashProgress = -1;
  private lastDashReady: boolean | null = null;
  private boss = $('#boss');
  private bossFill = $('#boss-fill');
  private bossName = $('#boss-name');
  private rerollBtn = $('#reroll-btn') as HTMLButtonElement;
  private banishBtn = $('#banish-btn') as HTMLButtonElement;
  private skipBtn = $('#skip-btn') as HTMLButtonElement;
  private banishMode = false;
  private rerolls = 0;
  private banishes = 0;
  private shownChoices: unknown = null;
  private last = '';
  private bannerUntil = 0;
  private musicOn = true;
  private sfxOn = true;

  constructor(
    private onChoose: (i: number) => void,
    private onBanish: (i: number) => void,
    private onReroll: () => void,
    private onSkip: () => void,
    private onTakeRelic: (i: number) => void,
    private onTakeChestLevel: () => void,
    private onRestart: () => void,
    private onResume: () => void,
    private onPauseToggle: () => void,
    private onRise: () => void,
    private onPacts: () => void,
    initialHero = 'pyromancer',
  ) {
    try {
      const raw = localStorage.getItem('emberswarm.audio');
      if (raw) {
        const saved = JSON.parse(raw) as { music?: unknown; sfx?: unknown };
        if (typeof saved.music === 'boolean') this.musicOn = saved.music;
        if (typeof saved.sfx === 'boolean') this.sfxOn = saved.sfx;
      }
    } catch { /* ignore unavailable or malformed storage */ }
    audio.setMusicOn(this.musicOn);
    audio.setSfxOn(this.sfxOn);
    this.updateAudioLabels();
    if (HEROES[initialHero]) this.selectedHero = initialHero;
    this.buildHeroCards();
    this.syncHeroSelection();
    this.buildPactCards();
    this.syncPactSelection();

    $('#rise-btn').addEventListener('click', () => {
      audio.sfx('click');
      this.rise();
    });
    for (const button of Array.from(document.querySelectorAll<HTMLButtonElement>('.pacts-btn'))) {
      button.addEventListener('click', () => {
        audio.sfx('click');
        this.onPacts();
      });
    }

    $('#pause-btn').addEventListener('click', () => {
      audio.sfx('click');
      this.onPauseToggle();
    });
    $('#restart').addEventListener('click', () => {
      audio.sfx('click');
      this.onRestart();
    });
    $('#victory-restart').addEventListener('click', () => {
      audio.sfx('click');
      this.onRestart();
    });
    $('#resume').addEventListener('click', () => {
      audio.sfx('click');
      this.onResume();
    });
    $('#toggle-music').addEventListener('click', () => {
      audio.sfx('click');
      this.musicOn = !this.musicOn;
      audio.setMusicOn(this.musicOn);
      this.saveAudioPrefs();
      this.updateAudioLabels();
    });
    $('#toggle-sfx').addEventListener('click', () => {
      audio.sfx('click');
      this.sfxOn = !this.sfxOn;
      audio.setSfxOn(this.sfxOn);
      this.saveAudioPrefs();
      this.updateAudioLabels();
    });
    this.rerollBtn.addEventListener('click', () => {
      if (this.rerolls <= 0) return;
      audio.sfx('click');
      this.onReroll();
    });
    this.banishBtn.addEventListener('click', () => {
      if (this.banishes <= 0) return;
      audio.sfx('click');
      this.setBanishMode(!this.banishMode);
    });
    this.skipBtn.addEventListener('click', () => {
      audio.sfx('click');
      this.setBanishMode(false);
      this.onSkip();
    });
    window.addEventListener('keydown', (e) => {
      if (!this.start.hidden) {
        if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
          e.preventDefault();
          const ids = Object.keys(HEROES);
          const at = Math.max(0, ids.indexOf(this.selectedHero));
          const dir = e.code === 'ArrowRight' ? 1 : -1;
          this.selectHero(ids[(at + dir + ids.length) % ids.length]);
        } else if (e.code === 'Enter') {
          e.preventDefault();
          this.rise();
        }
        return;
      }
      // Movement keys are held while dodging: ignore auto-repeats and anything pressed in the first
      // moments after a choice screen opens, so a level-up or chest can't be taken or skipped by accident.
      const choiceScreen = !this.levelup.hidden || !this.chest.hidden;
      if (choiceScreen && (e.repeat || performance.now() - this.choiceOpenedAt < CHOICE_GRACE_MS)) return;
      if (!this.levelup.hidden) {
        if (/^Digit[1-3]$/.test(e.code)) {
          const i = Number(e.code.slice(5)) - 1;
          if (this.banishMode) {
            audio.sfx('click');
            this.setBanishMode(false);
            this.onBanish(i);
          } else {
            audio.sfx('select');
            this.onChoose(i);
          }
        } else if (e.code === 'KeyR') {
          if (this.rerolls > 0) {
            audio.sfx('click');
            this.onReroll();
          }
        } else if (e.code === 'KeyB') {
          if (this.banishes > 0) {
            audio.sfx('click');
            this.setBanishMode(!this.banishMode);
          }
        } else if (e.code === 'KeyX') {
          audio.sfx('click');
          this.setBanishMode(false);
          this.onSkip();
        } else if (e.code === 'Escape' && this.banishMode) {
          this.setBanishMode(false);
        }
      }
      if (!this.chest.hidden && /^Digit[1-3]$/.test(e.code)) {
        const i = Number(e.code.slice(5)) - 1;
        if (i < this.chestRelicCount) {
          audio.sfx('select');
          this.onTakeRelic(i);
        } else if (i === this.chestRelicCount) {
          audio.sfx('select');
          this.onTakeChestLevel();
        }
      }
      if (!this.death.hidden && (e.code === 'Enter' || e.code === 'Space')) this.onRestart();
      if (!this.victory.hidden && (e.code === 'Enter' || e.code === 'Space')) this.onRestart();
    });
  }

  /** Rebuild the start screen's five pact toggles from the content data. */
  private buildPactCards(): void {
    const cards: HTMLButtonElement[] = [];
    for (const pact of PACTS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pact-card';
      const name = document.createElement('span');
      name.className = 'pact-name';
      name.textContent = pact.name;
      const burden = document.createElement('span');
      burden.className = 'pact-burden';
      burden.style.color = '#b85c55';
      burden.textContent = pact.burden;
      const boon = document.createElement('span');
      boon.className = 'pact-reward';
      boon.textContent = pact.boon;
      b.append(name, burden, boon);
      b.addEventListener('click', () => {
        audio.sfx('click');
        if (this.chosenPacts.has(pact.id)) this.chosenPacts.delete(pact.id);
        else this.chosenPacts.add(pact.id);
        savePacts(this.chosenPacts);
        this.syncPactSelection();
      });
      this.pactButtons.set(pact.id, b);
      cards.push(b);
    }
    this.pactCards.replaceChildren(...cards);
  }

  /** Rebuild the start screen's hero cards from the content data. */
  private buildHeroCards(): void {
    const cards: HTMLButtonElement[] = [];
    for (const hero of Object.values(HEROES)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'hero-card';
      const img = document.createElement('img');
      img.src = hero.portrait;
      img.alt = '';
      const info = document.createElement('span');
      info.className = 'hero-info';
      const name = document.createElement('span');
      name.className = 'hero-name';
      name.textContent = hero.name;
      const title = document.createElement('span');
      title.className = 'hero-title';
      title.textContent = hero.title;
      const summary = document.createElement('span');
      summary.className = 'hero-summary';
      summary.textContent = HERO_SUMMARIES[hero.id] ?? '';
      info.append(name, title, summary);
      b.append(img, info);
      b.addEventListener('click', () => {
        audio.sfx('click');
        this.selectHero(hero.id);
      });
      this.heroButtons.set(hero.id, b);
      cards.push(b);
    }
    this.heroCards.replaceChildren(...cards);
  }

  private selectHero(id: string): void {
    if (!HEROES[id]) return;
    this.selectedHero = id;
    saveHero(id);
    this.syncHeroSelection();
  }

  private syncHeroSelection(): void {
    for (const [id, button] of this.heroButtons) {
      button.setAttribute('aria-pressed', String(id === this.selectedHero));
    }
  }

  /** The hero the player has selected on the start screen. */
  selectedHeroId(): string {
    return this.selectedHero;
  }

  private syncPactSelection(): void {
    for (const [id, button] of this.pactButtons) {
      const on = this.chosenPacts.has(id);
      button.setAttribute('aria-pressed', String(on));
    }
    this.pactRank.textContent = `Pact rank ${this.chosenPacts.size}`;
  }

  /** The pacts the player has toggled on, in canonical content order. */
  selectedPactIds(): string[] {
    return PACTS.filter((p) => this.chosenPacts.has(p.id)).map((p) => p.id);
  }

  /** Cover the realm with the start screen without stepping the sim. */
  showStartScreen(): void {
    this.syncPactSelection();
    this.start.hidden = false;
  }

  private rise(): void {
    if (this.start.hidden) return;
    savePacts(this.chosenPacts);
    this.start.hidden = true;
    this.onRise();
  }

  private setBanishMode(on: boolean): void {
    this.banishMode = on;
    this.banishBtn.classList.toggle('active', on);
    for (const card of Array.from(this.cards.children)) card.classList.toggle('banish-target', on);
  }

  private buildChest(w: World): void {
    this.chestRelicCount = w.relicChoices.length;
    const cards: HTMLButtonElement[] = [];
    w.relicChoices.forEach((id, i) => {
      const def = relicById(id);
      const b = document.createElement('button');
      b.className = 'card relic';
      b.innerHTML = `<span class="key">${i + 1}</span><span class="tag">Relic</span><h3></h3><p></p><span class="cost"></span>`;
      b.querySelector('h3')!.textContent = def?.name ?? id;
      b.querySelector('p')!.textContent = def?.boon ?? '';
      b.querySelector('.cost')!.textContent = def?.cost ?? '';
      b.addEventListener('click', () => {
        audio.sfx('select');
        this.onTakeRelic(i);
      });
      cards.push(b);
    });
    const level = document.createElement('button');
    level.className = 'card level';
    level.innerHTML = `<span class="key">${w.relicChoices.length + 1}</span><span class="tag">Level</span><h3>Take a level instead</h3><p>Gain one level-up, as before.</p>`;
    level.addEventListener('click', () => {
      audio.sfx('select');
      this.onTakeChestLevel();
    });
    cards.push(level);
    this.relicCards.replaceChildren(...cards);
  }

  private updateRelics(w: World): void {
    this.relicPills.hidden = w.relics.length === 0;
    const pills: HTMLElement[] = [];
    for (const id of w.relics.slice(0, 4)) {
      const pill = document.createElement('span');
      pill.className = 'relic-pill';
      pill.textContent = relicById(id)?.name ?? id;
      pills.push(pill);
    }
    if (w.relics.length > 4) {
      const more = document.createElement('span');
      more.className = 'relic-pill more';
      more.textContent = `+${w.relics.length - 4}`;
      pills.push(more);
    }
    this.relicPills.replaceChildren(...pills);

    this.pauseRelicsWrap.hidden = w.relics.length === 0;
    this.pauseRelics.replaceChildren(
      ...w.relics.map((id) => {
        const def = relicById(id);
        const row = document.createElement('div');
        row.className = 'pause-relic';
        row.innerHTML = '<h4></h4><p></p><span class="cost"></span>';
        row.querySelector('h4')!.textContent = def?.name ?? id;
        row.querySelector('p')!.textContent = def?.boon ?? '';
        row.querySelector('.cost')!.textContent = def?.cost ?? '';
        return row;
      }),
    );
  }

  private saveAudioPrefs(): void {
    try {
      localStorage.setItem('emberswarm.audio', JSON.stringify({ music: this.musicOn, sfx: this.sfxOn }));
    } catch { /* ignore unavailable storage */ }
  }

  private updateAudioLabels(): void {
    $('#toggle-music').textContent = `Music: ${this.musicOn ? 'On' : 'Off'}`;
    $('#toggle-sfx').textContent = `Sound: ${this.sfxOn ? 'On' : 'Off'}`;
  }

  update(w: World, paused: boolean, speed = 1): void {
    const hp = Math.max(0, w.hp / w.stats.maxHp);
    const xp = w.xp / w.xpNext;
    const time = fmtTime(w.time);
    const key = `${hp.toFixed(3)}|${xp.toFixed(3)}|${time}|${w.level}|${w.kills}|${speed}`;
    if (key !== this.last) {
      this.last = key;
      this.hpFill.style.transform = `scaleX(${hp})`;
      this.xpFill.style.transform = `scaleX(${xp})`;
      this.timer.textContent = time;
      this.speedBadge.hidden = speed === 1;
      this.speedBadge.textContent = `×${speed % 1 === 0 ? speed : speed.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')}`;
      this.level.textContent = `Lv ${w.level}`;
      this.kills.textContent = `${w.kills}`;
    }
    const relicKey = w.relics.join('|');
    if (relicKey !== this.shownRelics) {
      this.shownRelics = relicKey;
      this.updateRelics(w);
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

    if (w.pactRank !== this.shownPactRank) {
      this.shownPactRank = w.pactRank;
      const label = `Pact rank ${w.pactRank}`;
      for (const sel of ['#death-pact-rank', '#victory-pact-rank', '#pause-pact-rank']) {
        const el = $(sel);
        el.textContent = label;
        el.hidden = w.pactRank === 0;
      }
    }

    this.pause.hidden = !paused || w.state !== 'playing';
    $('#pause-btn').hidden = w.state !== 'playing';
    this.dashBtn.hidden = paused || w.state !== 'playing';

    // Dash cooldown: touch ring and desktop pip. Only touch the DOM when the value changes.
    const dashProgress = Math.max(0, Math.min(1, w.dashCooldown / (DASH.cooldown * w.dashCooldownMul)));
    const rounded = Math.round(dashProgress * 100) / 100;
    if (rounded !== this.lastDashProgress) {
      this.lastDashProgress = rounded;
      this.dashBtn.style.setProperty('--dash-progress', `${rounded}`);
    }
    const dashReady = w.dashCooldown <= 0;
    if (dashReady !== this.lastDashReady) {
      this.lastDashReady = dashReady;
      this.dashPip.classList.toggle('ready', dashReady);
    }

    if (w.state === 'levelup') {
      this.rerolls = w.rerolls;
      this.banishes = w.banishes;
      this.rerollBtn.textContent = `Reroll (${w.rerolls})`;
      this.banishBtn.textContent = `Banish (${w.banishes})`;
      this.rerollBtn.disabled = w.rerolls <= 0;
      this.banishBtn.disabled = w.banishes <= 0;
    } else if (this.banishMode) {
      this.setBanishMode(false);
    }

    if (w.state === 'levelup' && this.shownChoices !== w.choices) {
      this.shownChoices = w.choices;
      this.cards.replaceChildren(
        ...w.choices.map((u, i) => {
          const b = document.createElement('button');
          b.className = `card ${u.kind}${this.banishMode ? ' banish-target' : ''}`;
          const rank = (w.ranks[u.id] ?? 0) + 1;
          b.innerHTML = `<span class="key">${i + 1}</span><span class="tag"></span><h3></h3><p></p><span class="rank"></span>`;
          b.querySelector('.tag')!.textContent = KIND_TAG[u.kind] ?? u.kind;
          b.querySelector('h3')!.textContent = u.name;
          b.querySelector('p')!.textContent = u.desc(rank);
          b.querySelector('.rank')!.textContent = rank === 1 ? 'New' : `Rank ${rank}`;
          b.addEventListener('click', () => {
            if (this.banishMode) {
              audio.sfx('click');
              this.setBanishMode(false);
              this.onBanish(i);
            } else {
              audio.sfx('select');
              this.onChoose(i);
            }
          });
          return b;
        }),
      );
    }
    const levelupOpen = w.state === 'levelup';
    if (levelupOpen && this.levelup.hidden) this.choiceOpenedAt = performance.now();
    this.levelup.hidden = !levelupOpen;
    if (w.state !== 'levelup') this.shownChoices = null;

    if (w.state === 'chest' && this.shownChestChoices !== w.relicChoices) {
      this.shownChestChoices = w.relicChoices;
      this.buildChest(w);
    }
    const chestOpen = w.state === 'chest';
    if (chestOpen && this.chest.hidden) this.choiceOpenedAt = performance.now();
    this.chest.hidden = !chestOpen;
    if (w.state !== 'chest') {
      this.shownChestChoices = null;
      this.chestRelicCount = 0;
    }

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
