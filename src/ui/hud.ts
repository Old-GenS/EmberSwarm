// DOM overlay: HUD, level-up choices, banners, boss bar, pause, death and victory.
// DOM is fine here: it changes a few times per second, not per entity.
import { DASH, ENEMIES, HEROES } from '../content/defs';
import { REALMS, isRealmUnlocked, realmById } from '../content/realms';
import { relicById } from '../content/relics';
import { PACTS, pactById } from '../content/pacts';
import { TUNING } from '../content/tuning';
import { audio } from '../audio/audio';
import { UPGRADES, applyUpgrade } from '../sim/upgrades';
import type { UpgradeDef } from '../sim/upgrades';
import type { World } from '../sim/world';

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

const PACT_STORAGE = 'emberswarm.pacts';
const HERO_STORAGE = 'emberswarm.hero';
const DMG_STORAGE = 'emberswarm.dmg';
const REALM_STORAGE = 'emberswarm.realm';
const CLEARED_STORAGE = 'emberswarm.cleared';
const DEV_STORAGE = 'emberswarm.dev';
const DEV_OPTS_STORAGE = 'emberswarm.devopts';

export type DamageMode = 'off' | 'big' | 'all';
const DAMAGE_MODES: DamageMode[] = ['off', 'big', 'all'];
const DAMAGE_LABELS: Record<DamageMode, string> = { off: 'Off', big: 'Big targets', all: 'All' };

/** Read the saved damage-number mode; default is Big targets. */
export function readSavedDamageMode(): DamageMode {
  try {
    const raw = localStorage.getItem(DMG_STORAGE);
    if (raw === 'off' || raw === 'big' || raw === 'all') return raw;
  } catch { /* ignore unavailable storage */ }
  return 'big';
}

function saveDamageMode(mode: DamageMode): void {
  try {
    localStorage.setItem(DMG_STORAGE, mode);
  } catch { /* ignore unavailable storage */ }
}

/** Dev-mode start choices, persisted only for the device that switched dev mode on. */
export interface DevOptions {
  god: boolean;
  /** Fast-forward target in seconds: 0, 300 (5:00) or 570 (9:30). */
  startAt: number;
  /** Minimum level to grant after the fast-forward: 1, 10 or 20. */
  startLevel: number;
}

export const DEV_START_AT = [0, 300, 570] as const;
export const DEV_START_LEVEL = [1, 10, 20] as const;
const DEV_DEFAULTS: DevOptions = { god: false, startAt: 0, startLevel: 1 };

/** Dev mode is remembered per device; malformed/unavailable storage means off. */
export function readDevMode(): boolean {
  try {
    return localStorage.getItem(DEV_STORAGE) === '1';
  } catch {
    return false;
  }
}

/** Save the dev-mode switch (`?dev=1` / `?dev=0` also land here). */
export function writeDevMode(on: boolean): void {
  try {
    localStorage.setItem(DEV_STORAGE, on ? '1' : '0');
  } catch { /* ignore unavailable storage */ }
}

/** Read the dev start options; unknown values fall back to the defaults. */
export function readDevOptions(): DevOptions {
  try {
    const raw = localStorage.getItem(DEV_OPTS_STORAGE);
    if (!raw) return { ...DEV_DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<DevOptions> | null;
    if (!parsed || typeof parsed !== 'object') return { ...DEV_DEFAULTS };
    const startAt = (DEV_START_AT as readonly number[]).includes(parsed.startAt as number)
      ? (parsed.startAt as number)
      : DEV_DEFAULTS.startAt;
    const startLevel = (DEV_START_LEVEL as readonly number[]).includes(parsed.startLevel as number)
      ? (parsed.startLevel as number)
      : DEV_DEFAULTS.startLevel;
    return { god: parsed.god === true, startAt, startLevel };
  } catch {
    return { ...DEV_DEFAULTS };
  }
}

function saveDevOptions(options: DevOptions): void {
  try {
    localStorage.setItem(DEV_OPTS_STORAGE, JSON.stringify(options));
  } catch { /* ignore unavailable storage */ }
}

const HERO_SUMMARIES: Record<string, string> = {
  pyromancer: 'Bolts of ember from afar; kills stoke a Blaze.',
  shadowblade: 'Close-range arcs; a double dash that cuts.',
  warden: 'A heavy cleaving sword and a warding shield; wrath when struck.',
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

/** Read cleared realm ids; malformed/unavailable storage is empty. */
export function readClearedRealms(): string[] {
  try {
    const raw = localStorage.getItem(CLEARED_STORAGE);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === 'string');
  } catch {
    return [];
  }
}

/** Record a realm win once so locked realms open. */
export function recordRealmCleared(id: string): void {
  try {
    const cleared = readClearedRealms();
    if (cleared.includes(id)) return;
    cleared.push(id);
    localStorage.setItem(CLEARED_STORAGE, JSON.stringify(cleared));
  } catch { /* ignore unavailable storage */ }
}

/** Read the realm picked on the start screen; unknown/missing storage means the Ashen Reach. */
export function readSavedRealm(): string {
  try {
    const raw = localStorage.getItem(REALM_STORAGE);
    if (raw && REALMS.some((realm) => realm.id === raw)) return raw;
  } catch { /* ignore unavailable storage */ }
  return REALMS[0].id;
}

function saveRealm(id: string): void {
  try {
    localStorage.setItem(REALM_STORAGE, id);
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

/** Build-screen groups, in display order. Only groups with an owned upgrade are shown. */
const BUILD_GROUPS: { kind: UpgradeDef['kind']; label: string }[] = [
  { kind: 'weapon', label: 'Weapons' },
  { kind: 'modifier', label: 'Modifiers' },
  { kind: 'stat', label: 'Boons' },
  { kind: 'resonance', label: 'Resonances' },
];

/** Named hero passives, written for the build screen. */
const HERO_PASSIVES: Record<string, string> = {
  'kindling-heat':
    'Kindling Heat — kills build heat (faster as you level); at full heat, Blaze: weapons fire faster for a few seconds',
  'umbral-step':
    'Umbral Step — two dash charges (press Space twice); dash cooldown ×0.6; dashing through foes cuts them; the cut grows with level',
  bulwark:
    'Bulwark — taking damage fills Wrath; at full, a shockwave blasts foes away. Dash is a Shield Charge that hits and shoves foes aside; ground hazards deal him half damage',
};

/** Keys pressed this soon after a level-up or chest opens are ignored (they were meant for movement). */
const CHOICE_GRACE_MS = 300;

export class Hud {
  private choiceOpenedAt = 0;
  private hpFill = $('#hp-fill');
  private wrathBar = $('#wrath-bar');
  private wrathFill = $('#wrath-fill');
  private wrathGlowUntil = 0;
  private heatBar = $('#heat-bar');
  private heatFill = $('#heat-fill');
  private heatGlowUntil = 0;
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
  private shrinePill = $('#shrine-pill');
  private buildHero = $('#build-hero');
  private buildUpgrades = $('#build-upgrades');
  private buildRelics = $('#build-relics');
  private buildRelicList = $('#build-relic-list');
  private buildPacts = $('#build-pacts');
  private buildPactList = $('#build-pact-list');
  private buildStats = $('#build-stats');
  private pauseWasHidden = true;
  private chestRelicCount = 0;
  private shownChestChoices: unknown = null;
  private shownRelics = '';
  private death = $('#death');
  private deathStats = $('#death-stats');
  private deathBuild = $('#death-build');
  private victory = $('#victory');
  private victoryStats = $('#victory-stats');
  private victoryBuild = $('#victory-build');
  private pause = $('#pause');
  private start = $('#start');
  private startSubtitle = $('#start-subtitle');
  private realmCards = $('#realm-cards');
  private realmButtons = new Map<string, HTMLButtonElement>();
  private selectedRealm = REALMS[0].id;
  private heroCards = $('#hero-cards');
  private heroButtons = new Map<string, HTMLButtonElement>();
  private selectedHero = 'pyromancer';
  private pactCards = $('#pact-cards');
  private pactRank = $('#pact-rank');
  private pactButtons = new Map<string, HTMLButtonElement>();
  private chosenPacts = new Set(readSavedPacts());
  private shownPactRank = -1;
  private hurt = $('#hurt');
  private bleed = $('#bleed');
  private bleedState = '';
  private heartbeatAt = 0;
  private banner = $('#banner');
  private dashBtn = $('#dash-btn') as HTMLButtonElement;
  private dashPip = $('#dash-pip');
  private dashDots = $('#dash-dots');
  private lastDashProgress = -1;
  private lastDashCharges = -1;
  private lastDashChargesMax = -1;
  private boss = $('#boss');
  /** Whether the music is turned down for the pause screen. */
  private musicPaused = false;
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
  private damageMode: DamageMode = 'big';
  private devMode = readDevMode();
  private devOpts: DevOptions = readDevOptions();
  private devBadge = $('#dev-badge') as HTMLButtonElement;
  private devToast = $('#dev-toast');
  private devStart = $('#dev-start');
  private devPanel = $('#dev-panel');
  private devBuildList = $('#dev-build-list');
  private devGodStart = $('#dev-god-start') as HTMLButtonElement;
  private devAtButtons = new Map<number, HTMLButtonElement>();
  private devLevelButtons = new Map<number, HTMLButtonElement>();
  private devGodPause = $('#dev-god-pause') as HTMLButtonElement;
  private devSpeed = $('#dev-speed') as HTMLButtonElement;
  private devWorld: World | null = null;
  private currentSpeed = 1;
  private titleTaps: number[] = [];
  private toastTimer = 0;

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
    initialRealm = REALMS[0].id,
    private realmLocksIgnored = false,
    private onDamageMode: (mode: DamageMode) => void = () => {},
    initialDamage: DamageMode = readSavedDamageMode(),
    private onCycleSpeed: () => number = () => 1,
  ) {
    this.damageMode = initialDamage;
    try {
      const raw = localStorage.getItem('emberswarm.audio');
      if (raw) {
        const saved = JSON.parse(raw) as { music?: unknown; sfx?: unknown };
        if (typeof saved.music === 'boolean') this.musicOn = saved.music;
        if (typeof saved.sfx === 'boolean') this.sfxOn = saved.sfx;
      }
    } catch { /* ignore unavailable or malformed storage */ }
    this.applyMusicLevel();
    audio.setSfxLevel(this.sfxOn ? 1 : 0);
    this.updateAudioLabels();
    this.updateDamageLabel();
    if (HEROES[initialHero]) this.selectedHero = initialHero;
    this.buildRealmCards(initialRealm);
    this.buildHeroCards();
    this.syncHeroSelection();
    this.buildPactCards();
    this.syncPactSelection();
    this.buildDevControls();
    this.syncDevUi();

    const title = this.start.querySelector('h1');
    title?.addEventListener('click', () => {
      const now = performance.now();
      this.titleTaps = this.titleTaps.filter((at) => now - at <= 3000);
      this.titleTaps.push(now);
      if (this.titleTaps.length >= 5) {
        this.titleTaps = [];
        this.setDevMode(!this.devMode);
      }
    });
    this.devBadge.addEventListener('click', () => {
      if (this.start.hidden) return;
      audio.sfx('click');
      this.setDevMode(false);
    });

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
      this.applyMusicLevel();
      this.saveAudioPrefs();
      this.updateAudioLabels();
    });
    $('#toggle-sfx').addEventListener('click', () => {
      audio.sfx('click');
      this.sfxOn = !this.sfxOn;
      audio.setSfxLevel(this.sfxOn ? 1 : 0);
      this.saveAudioPrefs();
      this.updateAudioLabels();
    });
    $('#toggle-dmg').addEventListener('click', () => {
      audio.sfx('click');
      const at = DAMAGE_MODES.indexOf(this.damageMode);
      this.damageMode = DAMAGE_MODES[(at + 1) % DAMAGE_MODES.length];
      saveDamageMode(this.damageMode);
      this.updateDamageLabel();
      this.onDamageMode(this.damageMode);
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

  /** The dev-mode start choices, read when a run begins. */
  devOptions(): DevOptions {
    return { ...this.devOpts };
  }

  /** Whether the player switched dev mode on for this device. */
  isDevMode(): boolean {
    return this.devMode;
  }

  private buildDevControls(): void {
    const atLabels: Record<number, string> = { 0: '0:00', 300: '5:00', 570: '9:30 (boss)' };
    const atRow = $('#dev-start-at');
    for (const value of DEV_START_AT) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dev-choice';
      b.textContent = atLabels[value];
      b.addEventListener('click', () => {
        audio.sfx('click');
        this.devOpts = { ...this.devOpts, startAt: value };
        saveDevOptions(this.devOpts);
        this.syncDevStartOptions();
      });
      this.devAtButtons.set(value, b);
      atRow.append(b);
    }
    const levelRow = $('#dev-start-level');
    for (const value of DEV_START_LEVEL) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dev-choice';
      b.textContent = String(value);
      b.addEventListener('click', () => {
        audio.sfx('click');
        this.devOpts = { ...this.devOpts, startLevel: value };
        saveDevOptions(this.devOpts);
        this.syncDevStartOptions();
      });
      this.devLevelButtons.set(value, b);
      levelRow.append(b);
    }
    this.devGodStart.addEventListener('click', () => {
      audio.sfx('click');
      this.devOpts = { ...this.devOpts, god: !this.devOpts.god };
      saveDevOptions(this.devOpts);
      this.syncDevStartOptions();
    });

    this.devGodPause.addEventListener('click', () => {
      audio.sfx('click');
      if (!this.devWorld) return;
      this.devWorld.invulnerable = !this.devWorld.invulnerable;
      this.syncPauseDevLabels();
    });
    $('#dev-level1').addEventListener('click', () => {
      audio.sfx('click');
      this.devWorld?.devGrantLevels(1);
    });
    $('#dev-level5').addEventListener('click', () => {
      audio.sfx('click');
      this.devWorld?.devGrantLevels(5);
    });
    $('#dev-boss').addEventListener('click', () => {
      audio.sfx('click');
      this.devWorld?.devSummonBoss();
    });
    this.devSpeed.addEventListener('click', () => {
      audio.sfx('click');
      this.currentSpeed = this.onCycleSpeed();
      this.syncPauseDevLabels();
    });
  }

  private syncDevUi(): void {
    this.devBadge.hidden = !this.devMode;
    this.devStart.hidden = !this.devMode;
    this.devPanel.hidden = !this.devMode;
    this.syncDevStartOptions();
  }

  private syncDevStartOptions(): void {
    this.devGodStart.textContent = `God mode: ${this.devOpts.god ? 'On' : 'Off'}`;
    this.devGodStart.setAttribute('aria-pressed', String(this.devOpts.god));
    for (const [value, button] of this.devAtButtons) {
      button.setAttribute('aria-pressed', String(value === this.devOpts.startAt));
    }
    for (const [value, button] of this.devLevelButtons) {
      button.setAttribute('aria-pressed', String(value === this.devOpts.startLevel));
    }
  }

  private syncPauseDevLabels(): void {
    if (!this.devWorld) return;
    this.devGodPause.textContent = `God mode: ${this.devWorld.invulnerable ? 'On' : 'Off'}`;
    this.devGodPause.setAttribute('aria-pressed', String(this.devWorld.invulnerable));
    this.devSpeed.textContent = `Speed: ${this.currentSpeed}×`;
  }

  private setDevMode(on: boolean): void {
    this.devMode = on;
    writeDevMode(on);
    this.showDevToast(on ? 'Dev mode on' : 'Dev mode off');
    this.buildRealmCards(this.selectedRealm);
    this.syncDevUi();
  }

  /** Dev fast-forward progress: a persistent toast while `text` is non-empty. */
  showDevStatus(text: string): void {
    window.clearTimeout(this.toastTimer);
    this.devToast.textContent = text;
    this.devToast.classList.toggle('show', text !== '');
  }

  private showDevToast(text: string): void {
    this.devToast.textContent = text;
    this.devToast.classList.add('show');
    window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => this.devToast.classList.remove('show'), 1800);
  }

  /** Rebuild the start screen's realm row from the content data. */
  private buildRealmCards(initialRealm: string): void {
    this.realmButtons.clear();
    const cleared = readClearedRealms();
    const lockedIds = new Set(
      REALMS.filter((realm) => !this.realmLocksIgnored && !this.devMode && !isRealmUnlocked(realm, cleared)).map(
        (realm) => realm.id,
      ),
    );
    const selected = REALMS.find((realm) => realm.id === initialRealm && !lockedIds.has(realm.id)) ?? REALMS.find((realm) => !lockedIds.has(realm.id)) ?? REALMS[0];
    this.selectedRealm = selected.id;
    const cards: HTMLButtonElement[] = [];
    for (const realm of REALMS) {
      const locked = lockedIds.has(realm.id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'realm-card';
      b.style.setProperty('--realm-accent', realm.colors.accent);
      b.disabled = locked;
      if (locked) b.classList.add('locked');
      const name = document.createElement('span');
      name.className = 'realm-name';
      name.textContent = realm.name;
      const subtitle = document.createElement('span');
      subtitle.className = 'realm-subtitle';
      subtitle.textContent = realm.subtitle;
      b.append(name, subtitle);
      if (this.devMode) {
        const dev = document.createElement('span');
        dev.className = 'realm-lock realm-dev';
        dev.textContent = 'dev';
        b.append(dev);
      } else if (locked) {
        const lock = document.createElement('span');
        lock.className = 'realm-lock';
        lock.textContent = `Defeat ${realmById(realm.unlockedBy).name.replace(/^The /, 'the ')} to enter`;
        b.append(lock);
      }
      b.addEventListener('click', () => {
        if (locked) return;
        audio.sfx('click');
        this.selectRealm(realm.id);
      });
      this.realmButtons.set(realm.id, b);
      cards.push(b);
    }
    this.realmCards.replaceChildren(...cards);
    this.syncRealmSelection();
  }

  private selectRealm(id: string): void {
    if (!REALMS.some((realm) => realm.id === id)) return;
    this.selectedRealm = id;
    saveRealm(id);
    this.syncRealmSelection();
  }

  private syncRealmSelection(): void {
    for (const [id, button] of this.realmButtons) {
      button.setAttribute('aria-pressed', String(id === this.selectedRealm));
    }
    const realm = realmById(this.selectedRealm);
    if (this.startSubtitle) this.startSubtitle.textContent = realm.name;
  }

  /** The realm the player has selected on the start screen. */
  selectedRealmId(): string {
    return this.selectedRealm;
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
    this.syncRealmSelection();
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
  }

  /** Rebuild the whole Build screen from the run state. Called only when the pause overlay opens. */
  /**
   * Dev build tester (dev mode only): grant or remove ranks of any upgrade the hero can take, and
   * switch each one's level-up offers on or off (off = banished for this run). Stat boons change
   * stats once when taken, so they can be added but not removed mid-run.
   */
  private renderDevBuild(w: World): void {
    if (!this.devMode) return;
    const rows: HTMLElement[] = [];
    for (const group of BUILD_GROUPS) {
      const ups = UPGRADES.filter((u) => u.kind === group.kind && (!u.hero || u.hero === w.hero.id) && !w.hero.bannedUpgrades.includes(u.id));
      if (ups.length === 0) continue;
      const head = document.createElement('div');
      head.className = 'dev-build-group';
      head.textContent = group.label;
      rows.push(head);
      for (const u of ups) {
        const rank = w.ranks[u.id] ?? 0;
        const row = document.createElement('div');
        row.className = 'dev-build-row';
        const name = document.createElement('span');
        name.className = 'dev-build-name';
        name.textContent = `${u.name} ${rank}/${u.maxRank}`;
        const minus = document.createElement('button');
        minus.type = 'button';
        minus.className = 'btn small';
        minus.textContent = '−';
        minus.disabled = rank <= 0 || u.kind === 'stat';
        if (u.kind === 'stat') minus.title = 'Stat boons cannot be removed mid-run';
        minus.addEventListener('click', () => {
          audio.sfx('click');
          const r = w.ranks[u.id] ?? 0;
          if (r <= 1) delete w.ranks[u.id];
          else w.ranks[u.id] = r - 1;
          this.buildScreen(w);
        });
        const plus = document.createElement('button');
        plus.type = 'button';
        plus.className = 'btn small';
        plus.textContent = '+';
        plus.disabled = rank >= u.maxRank;
        plus.addEventListener('click', () => {
          audio.sfx('click');
          applyUpgrade(w, u.id);
          this.buildScreen(w);
        });
        const offered = !w.banished.includes(u.id);
        const offers = document.createElement('button');
        offers.type = 'button';
        offers.className = 'btn small';
        offers.textContent = offered ? 'Offers: on' : 'Offers: off';
        offers.setAttribute('aria-pressed', String(!offered));
        offers.addEventListener('click', () => {
          audio.sfx('click');
          const at = w.banished.indexOf(u.id);
          if (at >= 0) w.banished.splice(at, 1);
          else w.banished.push(u.id);
          this.buildScreen(w);
        });
        row.append(name, minus, plus, offers);
        rows.push(row);
      }
    }
    this.devBuildList.replaceChildren(...rows);
  }

  private buildScreen(w: World): void {
    this.renderDevBuild(w);
    const hero = w.hero;
    const portrait = document.createElement('img');
    portrait.src = hero.portrait;
    portrait.alt = '';
    portrait.className = 'build-hero-portrait';
    const info = document.createElement('div');
    info.className = 'build-hero-info';
    const name = document.createElement('span');
    name.className = 'build-hero-name';
    name.textContent = hero.name;
    const title = document.createElement('span');
    title.className = 'build-hero-title';
    title.textContent = hero.title;
    info.append(name, title);
    const passive = hero.passive ? HERO_PASSIVES[hero.passive] : undefined;
    if (passive) {
      const line = document.createElement('span');
      line.className = 'build-hero-passive';
      line.textContent = passive;
      info.append(line);
    }
    this.buildHero.replaceChildren(portrait, info);

    const groups: HTMLElement[] = [];
    for (const { kind, label } of BUILD_GROUPS) {
      const owned = UPGRADES.filter((u) => u.kind === kind && (w.ranks[u.id] ?? 0) > 0).sort(
        (a, b) =>
          (w.ranks[b.id] ?? 0) - (w.ranks[a.id] ?? 0) || a.name.localeCompare(b.name),
      );
      if (owned.length === 0) continue;
      const section = document.createElement('div');
      section.className = 'build-section';
      const heading = document.createElement('h3');
      heading.textContent = label;
      const rows = owned.map((u) => {
        const rank = w.ranks[u.id] ?? 0;
        const row = document.createElement('div');
        row.className = 'build-upgrade';
        const head = document.createElement('div');
        head.className = 'build-upgrade-head';
        const upgradeName = document.createElement('span');
        upgradeName.className = 'build-upgrade-name';
        upgradeName.textContent = u.name;
        const pips = document.createElement('span');
        pips.className = 'rank-pips';
        const shownMax = u.kind === 'resonance' ? 1 : u.maxRank;
        pips.textContent = '●'.repeat(rank) + '○'.repeat(Math.max(0, shownMax - rank));
        pips.setAttribute('aria-label', `${rank} of ${shownMax} ranks`);
        head.append(upgradeName, pips);
        const now = document.createElement('p');
        now.className = 'build-upgrade-now';
        now.textContent = u.desc(rank);
        row.append(head, now);
        return row;
      });
      section.append(heading, ...rows);
      groups.push(section);
    }
    this.buildUpgrades.replaceChildren(...groups);

    this.buildRelics.hidden = w.relics.length === 0;
    this.buildRelicList.replaceChildren(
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

    this.buildPacts.hidden = w.pacts.length === 0;
    const pactRows: HTMLElement[] = [];
    for (const id of w.pacts) {
      const def = pactById(id);
      if (!def) continue;
      const row = document.createElement('div');
      row.className = 'build-pact';
      row.innerHTML = '<h4></h4><p class="build-pact-burden"></p><p class="build-pact-boon"></p>';
      row.querySelector('h4')!.textContent = def.name;
      row.querySelector('.build-pact-burden')!.textContent = def.burden;
      row.querySelector('.build-pact-boon')!.textContent = def.boon;
      pactRows.push(row);
    }
    if (w.pactRank > 0) {
      const rank = document.createElement('p');
      rank.className = 'build-pact-rank';
      rank.textContent = `Pact rank ${w.pactRank}`;
      pactRows.push(rank);
    }
    this.buildPactList.replaceChildren(...pactRows);

    const stats: [string, string][] = [
      ['Damage', `×${w.stats.damageMul.toFixed(2)}`],
      ['Cooldowns', `×${w.stats.cooldownMul.toFixed(2)}`],
      ['Area', `×${w.stats.areaMul.toFixed(2)}`],
      ['Move speed', `${Math.round(w.hero.speed * w.stats.speedMul)}`],
      ['Dash charges', `${w.dashChargesMax}`],
      ['Max health', `${Math.round(w.stats.maxHp)}`],
    ];
    if (w.stats.armour > 0) stats.push(['Armour', `${w.stats.armour}`]);
    if (w.hero.passive === 'bulwark') stats.push(['Wrath', `${Math.round(w.wrath)}%`]);
    if (w.hero.passive === 'kindling-heat') stats.push(['Heat', `${Math.round(w.heat)}%`]);
    stats.push(
      ['Pickup radius', `${Math.round(w.stats.magnet)}`],
      ['Rerolls left', `${w.rerolls}`],
      ['Banishes left', `${w.banishes}`],
    );
    const cells: HTMLElement[] = [];
    for (const [label, value] of stats) {
      const key = document.createElement('span');
      key.className = 'build-stat-label';
      key.textContent = label;
      const val = document.createElement('span');
      val.className = 'build-stat-value';
      val.textContent = value;
      cells.push(key, val);
    }
    this.buildStats.replaceChildren(...cells);
  }

  /** One-line build summary for the death and victory screens. */
  private buildSummary(w: World): string {
    const parts = [w.hero.name];
    const byRankThenName = (a: UpgradeDef, b: UpgradeDef): number =>
      (w.ranks[b.id] ?? 0) - (w.ranks[a.id] ?? 0) || a.name.localeCompare(b.name);
    for (const u of UPGRADES.filter((u) => u.kind === 'weapon' && (w.ranks[u.id] ?? 0) > 0).sort(byRankThenName)) {
      parts.push(`${u.name} ${w.ranks[u.id] ?? 0}`);
    }
    for (const u of UPGRADES.filter((u) => u.kind === 'resonance' && (w.ranks[u.id] ?? 0) > 0).sort(byRankThenName)) {
      parts.push(u.name);
    }
    if (w.relics.length > 0) parts.push(`${w.relics.length} relic${w.relics.length === 1 ? '' : 's'}`);
    return parts.join(' · ');
  }

  /** Music on or off, and half as loud under the pause screen (levels are squared: 0.7 is -6 dB). */
  private applyMusicLevel(): void {
    audio.setMusicLevel(!this.musicOn ? 0 : this.musicPaused ? 0.7 : 1);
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

  private updateDamageLabel(): void {
    $('#toggle-dmg').textContent = `Damage: ${DAMAGE_LABELS[this.damageMode]}`;
  }

  update(w: World, paused: boolean, speed = 1): void {
    this.devWorld = w;
    this.currentSpeed = speed;
    const hp = Math.max(0, w.hp / w.stats.maxHp);
    // The bleeding vignette is display only: strongest just above death, gone off the field.
    const bleedVisible = this.start.hidden && w.state !== 'dead' && w.state !== 'won';
    const critical = bleedVisible && hp > 0 && hp < 0.15;
    const low = bleedVisible && hp < 0.3;
    const bleedState = critical ? 'critical' : low ? 'low' : '';
    if (bleedState !== this.bleedState) {
      this.bleedState = bleedState;
      this.bleed.classList.toggle('low', bleedState === 'low');
      this.bleed.classList.toggle('critical', bleedState === 'critical');
    }
    if ((critical || low) && !paused && w.state === 'playing') {
      const now = performance.now();
      const interval = critical ? 1100 : 1800;
      if (this.heartbeatAt === 0 || now - this.heartbeatAt >= interval) {
        this.heartbeatAt = now;
        audio.sfx('heartbeat');
      }
    } else {
      this.heartbeatAt = 0;
    }
    const xp = w.xp / w.xpNext;
    const time = fmtTime(w.time);
    const key = `${hp.toFixed(3)}|${xp.toFixed(3)}|${time}|${w.level}|${w.kills}|${speed}|${Math.round(w.wrath)}`;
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
    const wrathOn = w.hero.passive === 'bulwark';
    this.wrathBar.hidden = !wrathOn;
    if (wrathOn) {
      if (w.events.wraths > 0) this.wrathGlowUntil = performance.now() + 320;
      this.wrathFill.style.transform = `scaleX(${Math.max(0, Math.min(1, w.wrath / 100))})`;
      this.wrathBar.classList.toggle('release', performance.now() < this.wrathGlowUntil);
    } else {
      this.wrathBar.classList.remove('release');
    }
    const heatOn = w.hero.passive === 'kindling-heat';
    this.heatBar.hidden = !heatOn;
    if (heatOn) {
      const blazing = w.blaze > 0;
      if (w.events.blazes > 0) this.heatGlowUntil = performance.now() + 500;
      // While Blaze burns, the bar shows its remaining time draining; otherwise it shows heat.
      const fill = blazing ? w.blaze / TUNING.pyromancer.blazeTime : w.heat / 100;
      this.heatFill.style.transform = `scaleX(${Math.max(0, Math.min(1, fill))})`;
      this.heatBar.classList.toggle('blaze', blazing || performance.now() < this.heatGlowUntil);
    } else {
      this.heatBar.classList.remove('blaze');
    }
    const relicKey = w.relics.join('|');
    if (relicKey !== this.shownRelics) {
      this.shownRelics = relicKey;
      this.updateRelics(w);
    }
    const shrineLabel =
      w.shrineBuff === 'fury' ? 'Fury' : w.shrineBuff === 'haste' ? 'Haste' : w.shrineBuff === 'swift' ? 'Swift' : null;
    this.shrinePill.hidden = shrineLabel === null;
    if (shrineLabel) this.shrinePill.textContent = `${shrineLabel} ${Math.ceil(w.shrineTimer)}s`;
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
      this.bossName.textContent = ENEMIES[w.realm.bossType].name;
      this.bossFill.style.transform = `scaleX(${Math.max(0, Math.min(1, w.ehp[w.bossSlot] / w.emaxHp[w.bossSlot]))})`;
    }

    if (w.pactRank !== this.shownPactRank) {
      this.shownPactRank = w.pactRank;
      const label = `Pact rank ${w.pactRank}`;
      for (const sel of ['#death-pact-rank', '#victory-pact-rank']) {
        const el = $(sel);
        el.textContent = label;
        el.hidden = w.pactRank === 0;
      }
    }

    const pauseOpen = paused && w.state === 'playing';
    if (pauseOpen !== this.musicPaused) {
      this.musicPaused = pauseOpen;
      this.applyMusicLevel();
    }
    if (pauseOpen && this.pauseWasHidden) this.buildScreen(w);
    if (pauseOpen && this.devMode) this.syncPauseDevLabels();
    this.pauseWasHidden = !pauseOpen;
    this.pause.hidden = !pauseOpen;
    $('#pause-btn').hidden = w.state !== 'playing';
    this.dashBtn.hidden = paused || w.state !== 'playing';

    // Dash refill ring and one bar per charge; the next charge's bar fills as it refills. Only touch the DOM when a value changes.
    const dashProgress = Math.max(0, Math.min(1, w.dashCooldown / (DASH.cooldown * w.dashCooldownMul)));
    const rounded = Math.round(dashProgress * 100) / 100;
    if (rounded !== this.lastDashProgress) {
      this.lastDashProgress = rounded;
      this.dashBtn.style.setProperty('--dash-progress', `${rounded}`);
      this.dashPip.style.setProperty('--dash-progress', `${rounded}`);
    }
    if (w.dashChargesMax !== this.lastDashChargesMax) {
      this.lastDashChargesMax = w.dashChargesMax;
      this.dashPip.replaceChildren(
        ...Array.from({ length: w.dashChargesMax }, () => {
          const pip = document.createElement('span');
          pip.className = 'dash-charge';
          return pip;
        }),
      );
      this.dashDots.replaceChildren(
        ...Array.from({ length: w.dashChargesMax }, () => {
          const dot = document.createElement('span');
          dot.className = 'dash-dot';
          return dot;
        }),
      );
      this.dashDots.hidden = w.dashChargesMax <= 1;
      this.lastDashCharges = -1;
    }
    if (w.dashCharges !== this.lastDashCharges) {
      this.lastDashCharges = w.dashCharges;
      this.dashBtn.classList.toggle('empty', w.dashCharges === 0);
      for (let i = 0; i < this.dashPip.children.length; i++) {
        this.dashPip.children[i].classList.toggle('ready', i < w.dashCharges);
        this.dashPip.children[i].classList.toggle('charging', i === w.dashCharges);
      }
      for (let i = 0; i < this.dashDots.children.length; i++) {
        this.dashDots.children[i].classList.toggle('ready', i < w.dashCharges);
      }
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
      this.deathBuild.textContent = this.buildSummary(w);
    }
    this.death.hidden = w.state !== 'dead';

    if (w.state === 'won' && this.victory.hidden) {
      this.victoryStats.textContent = `Survived ${fmtTime(w.time)} · Level ${w.level} · ${w.kills} slain`;
      this.victoryBuild.textContent = this.buildSummary(w);
    }
    this.victory.hidden = w.state !== 'won';
  }
}

export function fmtTime(t: number): string {
  return `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
}
