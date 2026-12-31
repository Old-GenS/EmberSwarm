// Headless mechanics checks: one scenario per design rule. Prints exactly one
// `ok   <name>` or `FAIL <name>: <detail>` line per scenario and exits 1 on failure.
import { applyUpgrade, requirementsMet, rollChoices, UPGRADES } from '../src/sim/upgrades';
import { HERALD, spawnBoss } from '../src/sim/boss';
import { BOTS, botInput, botPick, chestPick, chestRelicPick, pickBy } from '../src/sim/bot';
import { MAX_ENEMIES, MAX_GEMS, World, type Hazard, type Input } from '../src/sim/world';
import { TUNING } from '../src/content/tuning';
import { EMBER_BOLT } from '../src/sim/weapons';
import { AFFIXES, AFFIX_ORDER, CHILL, DASH, ELITE_HP_MUL, ENEMIES, FROST_WRAITH_TYPE, HEROES, ICE_GOLEM_TYPE, ROOTER, SHATTER } from '../src/content/defs';
import { REALMS, isRealmUnlocked, realmById, type RealmDef } from '../src/content/realms';
import { hpMulAt } from '../src/content/waves';
import { FORMATION_EXTENT, ICE, OBJECT_CELL, SHRINE, THICKET, VENT } from '../src/content/objects';
import {
  formationAt,
  districtStyleAt, blockerPieceAt,
  objectCellKey,
  objectKindAt,
  objectPositionAt,
  shrineKindAt,
  type ObjectKind,
} from '../src/sim/objects';

const STILL: Input = { mx: 0, my: 0 };

function make(seed = 1, invulnerable = true): World {
  const w = new World(seed);
  w.directorEnabled = false;
  w.invulnerable = invulnerable;
  return w;
}

function put(w: World, type: number, hpMul: number, x: number, y: number): number {
  const i = w.spawnEnemy(type, hpMul, w.px + x, w.py + y);
  return i;
}

function chain(): string | null {
  const w = make();
  applyUpgrade(w, 'forked-flame');
  applyUpgrade(w, 'forked-flame');
  const ids = [put(w, 0, 100, 120, 0), put(w, 0, 100, 200, 0), put(w, 0, 100, 200, 90)];
  const hp = ids.map((i) => w.ehp[i]);
  const damaged = new Set<number>();
  for (let s = 0; s < 180; s++) {
    w.step(STILL);
    for (let k = 0; k < ids.length; k++) if (w.ehp[ids[k]] < hp[k]) damaged.add(ids[k]);
    w.clearEvents();
  }
  return damaged.size >= 3 ? null : `only ${damaged.size} of 3 imps damaged`;
}

function orbit(): string | null {
  const w = make();
  applyUpgrade(w, 'cinder-orbit');
  const i = put(w, 0, 100, 64, 0);
  const hp = w.ehp[i];
  for (let s = 0; s < 90; s++) {
    w.step(STILL);
    w.clearEvents();
  }
  return w.ehp[i] < hp ? null : 'imp at orbit radius took no damage';
}

function nova(): string | null {
  const w = make();
  applyUpgrade(w, 'ash-nova');
  const i = put(w, 0, 100, 60, 0);
  const hp = w.ehp[i];
  let fired = false;
  for (let s = 0; s < 204; s++) {
    w.step(STILL);
    if (w.events.novas.length > 0) fired = true;
    w.clearEvents();
  }
  const drop = hp - w.ehp[i];
  if (!fired) return 'no nova event within 3.4 s';
  if (drop < 13.8) return `imp hp dropped ${drop.toFixed(2)} < 13.8`;
  return null;
}

function burn(): string | null {
  const w = make();
  w.weaponsEnabled = false;
  applyUpgrade(w, 'kindled-wounds');
  const i = put(w, 0, 100, 300, 0);
  const hp = w.ehp[i];
  w.damageEnemy(i, 1, 0, 0, 'bolt');
  for (let s = 0; s < 120; s++) w.step(STILL);
  const drop = hp - w.ehp[i];
  return Math.abs(drop - 9) <= 1.5 ? null : `hp dropped ${drop.toFixed(2)}, expected 9 ± 1.5`;
}

function pyre(): string | null {
  const w = make();
  w.weaponsEnabled = false;
  applyUpgrade(w, 'pyre');
  applyUpgrade(w, 'pyre');
  applyUpgrade(w, 'pyre');
  const pairA: number[] = [];
  for (let k = 0; k < 40; k++) {
    const bx = 500 + (k % 10) * 220;
    const by = -400 + Math.floor(k / 10) * 220;
    const a = w.spawnEnemy(0, 1, bx - 10, by);
    const b = w.spawnEnemy(0, 1, bx + 10, by);
    w.ehp[a] = 1;
    w.ehp[b] = 1;
    pairA.push(a);
  }
  for (const i of pairA) w.damageEnemy(i, 999, 0, 0, 'bolt');
  const n = w.events.explosions.length / 3;
  return n >= 10 ? null : `only ${n} explosions from 40 kills`;
}

function splinter(): string | null {
  const w = make();
  applyUpgrade(w, 'splinter');
  put(w, 0, 0.1, 100, 0); // hp = 1
  for (let s = 0; s < 60; s++) {
    w.step(STILL);
    let shards = 0;
    for (let b = 0; b < w.balive.length; b++) if (w.balive[b] && w.bkind[b] === 1) shards++;
    w.clearEvents();
    if (shards >= 2) return null;
  }
  return 'never saw 2 live shards within 1 s';
}

function resonance(): string | null {
  const w = make();
  w.ranks['cinder-orbit'] = 1;
  w.ranks['forked-flame'] = 1;
  for (let k = 0; k < 20; k++) {
    if (!rollChoices(w).some((u) => u.id === 'wheel-of-cinders')) return 'wheel-of-cinders missing at rank 1 requirements';
  }
  w.ranks['cinder-orbit'] = 0;
  w.ranks['forked-flame'] = 0;
  for (let k = 0; k < 20; k++) {
    if (rollChoices(w).some((u) => u.id === 'wheel-of-cinders')) return 'wheel-of-cinders offered below rank 1';
  }
  return null;
}

function bigTarget(): string | null {
  const w = make();
  w.weaponsEnabled = false;
  const mul = TUNING.bigTargetMul as unknown as Record<string, number>;
  const previous = mul.bolt;
  mul.bolt = 2;
  try {
    const boss = spawnBoss(w, 100, 0);
    const elite = put(w, 0, 100, 100, 0);
    const regular = put(w, 0, 100, -100, 0);
    w.eelite[elite] = 1;
    w.ehp[boss] = 1000;
    w.ehp[elite] = 1000;
    w.ehp[regular] = 1000;
    w.damageEnemy(boss, 10, 0, 0, 'bolt');
    w.damageEnemy(elite, 10, 0, 0, 'bolt');
    w.damageEnemy(regular, 10, 0, 0, 'bolt');
    const bossLoss = 1000 - w.ehp[boss];
    const eliteLoss = 1000 - w.ehp[elite];
    const regularLoss = 1000 - w.ehp[regular];
    if (Math.abs(bossLoss - 20) > 1e-6) return `boss lost ${bossLoss}, expected 20`;
    if (Math.abs(eliteLoss - 10) > 1e-6) return `elite lost ${eliteLoss}, expected 10`;
    if (Math.abs(regularLoss - 10) > 1e-6) return `regular lost ${regularLoss}, expected 10`;
    return null;
  } finally {
    mul.bolt = previous;
  }
}

function eliteHp(): string | null {
  const w = new World(1);
  w.directorEnabled = true;
  w.weaponsEnabled = false;
  w.invulnerable = true;
  let elite = -1;
  let spawnedAt = 0;
  while (w.time < 130 && elite < 0) {
    if (w.state !== 'playing') break;
    w.step(STILL);
    for (let i = 0; i < MAX_ENEMIES; i++) {
      if (w.ealive[i] && w.eelite[i] === 1) {
        elite = i;
        spawnedAt = w.time;
        break;
      }
    }
    w.clearEvents();
  }
  if (elite < 0) return 'no elite spawned by 130 s';
  if (w.etype[elite] !== 2) return `elite type ${w.etype[elite]}, expected 2 (brute)`;
  const regular = w.spawnEnemy(2, hpMulAt(spawnedAt), w.px + 100, w.py);
  if (regular < 0) return 'regular brute did not spawn';
  const expected = ENEMIES[2].hp * hpMulAt(spawnedAt) * ELITE_HP_MUL * w.pactHpMul;
  if (Math.abs(w.ehp[elite] - expected) > 1e-3) return `elite hp ${w.ehp[elite]}, expected ${expected}`;
  const ratio = w.ehp[elite] / w.ehp[regular];
  if (Math.abs(ratio - ELITE_HP_MUL) > 1e-6) return `elite hp is ${ratio.toFixed(3)}× a regular brute, expected ${ELITE_HP_MUL}×`;
  const mul = TUNING.bigTargetMul as unknown as Record<string, number>;
  const previous = mul.bolt;
  mul.bolt = 2;
  try {
    w.eaffix[elite] = 0;
    const hp0 = w.ehp[elite];
    w.damageEnemy(elite, 10, 0, 0, 'bolt');
    const loss = hp0 - w.ehp[elite];
    if (Math.abs(loss - 10) > 1e-6) return `bolt lost ${loss} on the elite, expected 10 (no big-target multiplier)`;
  } finally {
    mul.bolt = previous;
  }
  return null;
}

const SCHEDULE: { text: string; at: number; elite?: boolean }[] = [
  { text: 'They close in', at: 90 },
  { text: 'An elite stirs', at: 120, elite: true },
  { text: 'They close in', at: 210 },
  { text: 'An elite stirs', at: 240, elite: true },
  { text: 'They close in', at: 330 },
  { text: 'An elite stirs', at: 360, elite: true },
  { text: 'They close in', at: 450 },
  { text: 'An elite stirs', at: 480, elite: true },
  { text: 'The ground grows hot', at: 570 },
  { text: 'The Molten Warden rises', at: 600 },
];

function director(): string | null {
  const w = new World(1);
  w.directorEnabled = true;
  w.invulnerable = true;
  const seen: { text: string; time: number }[] = [];
  let lullSpawns = 0;
  const before = new Uint8Array(MAX_ENEMIES);
  while (w.time < 601) {
    if (w.state === 'chest') {
      chestPick(w);
      continue;
    }
    if (w.state === 'levelup') {
      w.choose(botPick(w));
      continue;
    }
    if (w.state !== 'playing') break;
    // Clot deaths spawn imps (a new behaviour), which are not director spawns.
    // Keep clots alive across the lull so this still measures the rate table.
    if (w.time > 569.9) {
      for (let i = 0; i < MAX_ENEMIES; i++) if (w.ealive[i] && w.etype[i] === 8) w.ehp[i] = 1e9;
    }
    const window = w.time > 570.1 && w.time < 599.9;
    if (window) before.set(w.ealive);
    w.step(botInput(w));
    for (const text of w.events.banners) {
      // Shrines add their own banners; this check only covers director events.
      if (text.startsWith('Shrine of ')) continue;
      seen.push({ text, time: w.time });
    }
    if (window && w.time > 570.1 && w.time < 599.9) {
      for (let i = 0; i < MAX_ENEMIES; i++) if (!before[i] && w.ealive[i]) lullSpawns++;
    }
    w.clearEvents();
  }
  if (seen.length !== SCHEDULE.length) return `saw ${seen.length} banners, expected ${SCHEDULE.length}`;
  for (let i = 0; i < SCHEDULE.length; i++) {
    const expected = SCHEDULE[i];
    const actual = seen[i].text;
    if (expected.elite) {
      const prefix = 'An elite stirs — ';
      if (!actual.startsWith(prefix)) return `banner ${i} was "${actual}", expected a named elite banner`;
      const names = actual.slice(prefix.length).split(', ');
      const want = expected.at >= 360 ? 2 : 1;
      if (names.length !== want) return `banner ${i} named ${names.length} affixes, expected ${want}`;
      if (new Set(names).size !== names.length) return `banner ${i} repeated an affix: "${actual}"`;
      for (const name of names) {
        if (!AFFIX_ORDER.some((id) => AFFIXES[id].name === name)) return `banner ${i} had unknown affix "${name}"`;
      }
    } else if (actual !== expected.text) {
      return `banner ${i} was "${actual}", expected "${expected.text}"`;
    }
    if (Math.abs(seen[i].time - expected.at) > 0.1) return `banner "${actual}" at ${seen[i].time.toFixed(2)}, expected ${expected.at}`;
  }
  if (lullSpawns > 0) return `${lullSpawns} regular spawns during the lull`;
  if (w.bossSlot < 0) return 'no boss at t=601';
  return null;
}

function bossTelegraph(): string | null {
  const w = make(1, false);
  w.hp = 1e6;
  w.invulnerable = false;
  spawnBoss(w, 150, 0);
  let cleaveHits = 0;
  let eruptionHits = 0;
  let bad = '';
  for (let s = 0; s < 2400 && !bad; s++) {
    const snap: Hazard[] = w.hazards.filter((h) => h.alive).map((h) => ({ ...h }));
    const px = w.px;
    const py = w.py;
    w.step(STILL);
    const hits = w.events.hazardHits;
    const used = new Set<number>();
    for (let e = 0; e < hits.length; e += 3) {
      let found = -1;
      for (let k = 0; k < snap.length; k++) {
        if (used.has(k)) continue;
        const h = snap[k];
        if (h.x === hits[e] && h.y === hits[e + 1] && h.r === hits[e + 2]) {
          found = k;
          break;
        }
      }
      if (found < 0) continue;
      used.add(found);
      const h = snap[found];
      if (h.damage <= 0) continue;
      if (w.time - h.born < 0.8 - 1e-6) bad = `${h.kind} hazard hit ${(w.time - h.born).toFixed(2)} s after creation`;
      const dx = px - h.x;
      const dy = py - h.y;
      const d = Math.hypot(dx, dy);
      let inside = d < h.r;
      if (inside && h.kind === 'cone') {
        let da = Math.atan2(dy, dx) - h.angle;
        da = Math.atan2(Math.sin(da), Math.cos(da));
        inside = Math.abs(da) < h.arc / 2;
      }
      if (inside && h.kind === 'cone') cleaveHits++;
      else if (inside) eruptionHits++;
    }
    w.clearEvents();
  }
  if (bad) return bad;
  if (cleaveHits < 1) return 'no cleave connected in 40 s';
  if (eruptionHits < 1) return 'no eruption connected in 40 s';
  return null;
}

function bossWin(): string | null {
  const w = make();
  spawnBoss(w, 150, 0);
  if (w.bossSlot < 0) return 'boss did not spawn';
  w.ehp[w.bossSlot] = 1;
  w.damageEnemy(w.bossSlot, 10, 0, 0, 'bolt');
  if (w.state !== 'won') return `state is ${w.state}, expected won`;
  const t = w.time;
  w.step(STILL);
  return w.time === t ? null : `time advanced to ${w.time} after winning`;
}

function impSpit(): string | null {
  const w = make();
  w.weaponsEnabled = false;
  w.time = 200;
  const i = put(w, 0, 1, 250, 0);
  let windStep = -1;
  let shotStep = -1;
  for (let s = 0; s < 420; s++) {
    w.step(STILL);
    if (windStep < 0 && w.ewind[i] > 0) windStep = s;
    if (shotStep < 0 && w.events.enemyShots > 0) shotStep = s;
    w.clearEvents();
    if (shotStep >= 0 && windStep >= 0) break;
  }
  if (shotStep < 0) return 'no enemy shot within 7 s';
  if (windStep < 0) return 'no windup observed';
  return windStep < shotStep ? null : 'windup was not observed before the shot';
}

function lance(): string | null {
  const w = make();
  applyUpgrade(w, 'ember-lance');
  w.ranks['ember-bolt'] = 0; // isolate the lance from bolt hits
  const ids: number[] = [];
  for (let k = 0; k < 5; k++) ids.push(put(w, 0, 100, 80 + k * 40, 0));
  const far = put(w, 0, 100, 600, 0);
  const hp = ids.map((i) => w.ehp[i]);
  const farHp = w.ehp[far];
  w.step({ mx: 1, my: 0 });
  for (let s = 0; s < 90; s++) {
    w.step(STILL);
    w.clearEvents();
  }
  const damaged = ids.filter((i, k) => w.ehp[i] < hp[k]).length;
  if (damaged !== 5) return `only ${damaged} of 5 imps damaged`;
  if (w.ehp[far] < farHp) return 'imp beyond the full length took damage';
  return null;
}

function lanceOnce(): string | null {
  const w = make();
  applyUpgrade(w, 'ember-lance');
  w.ranks['ember-bolt'] = 0;
  const imp = put(w, 0, 100, 150, 0);
  const hp = w.ehp[imp];
  w.step({ mx: 1, my: 0 });
  for (let s = 0; s < 29; s++) w.step(STILL);
  const drop = hp - w.ehp[imp];
  const expected = TUNING.lanceDamage;
  return Math.abs(drop - expected) <= 0.01 ? null : `one thrust dropped ${drop.toFixed(2)} hp, expected ${expected}`;
}

function bell(): string | null {
  const w = make();
  applyUpgrade(w, 'brimstone-bell');
  for (let k = 0; k < 3; k++) put(w, 0, 100, 100 + k * 40, 20);
  const tolls: number[] = [];
  const impacts: number[] = [];
  for (let s = 0; s < Math.ceil(4.6 * 60); s++) {
    w.step(STILL);
    if (w.events.bells > 0) tolls.push(w.time);
    for (let e = 0; e < w.events.meteors.length; e += 3) impacts.push(w.time);
    w.clearEvents();
  }
  if (impacts.length < 3) return `only ${impacts.length} meteor impacts in 4.6 s`;
  for (const t of impacts) {
    let last = -Infinity;
    for (const toll of tolls) if (toll <= t && toll > last) last = toll;
    if (last === -Infinity || t - last < 0.5 - 1e-6) {
      return `impact at ${t.toFixed(3)} was ${(t - last).toFixed(3)} s after its toll`;
    }
  }
  return null;
}

function echo(): string | null {
  const w = make();
  w.weaponsEnabled = false;
  applyUpgrade(w, 'ashen-echo');
  const b = w.spawnBullet(0, 0, 380, 0, 12, 0, 0.2, 0, 0);
  let lastX = w.bx[b];
  let lastY = w.by[b];
  for (let s = 0; s < 40; s++) {
    lastX = w.bx[b];
    lastY = w.by[b];
    w.step(STILL);
    const ex = w.events.explosions;
    if (ex.length > 0) {
      const d = Math.hypot(ex[0] - lastX, ex[1] - lastY);
      return d < 5 ? null : `explosion ${d.toFixed(1)} units from the bolt`;
    }
    w.clearEvents();
  }
  return 'no explosion when the bolt expired';
}

function cinderfall(): string | null {
  const w = make();
  w.weaponsEnabled = false;
  applyUpgrade(w, 'kindled-wounds');
  applyUpgrade(w, 'cinderfall');
  const first = put(w, 0, 0.1, 100, 0); // hp = 1
  const second = put(w, 0, 100, 110, 0);
  w.damageEnemy(first, 0, 0, 0, 'bolt'); // set the burn without damaging
  let sawPatch = false;
  for (let s = 0; s < 120; s++) {
    w.step(STILL);
    if (w.patchAlive.some((a) => a === 1)) sawPatch = true;
    if (sawPatch && w.eburn[second] > 0) return null;
    w.clearEvents();
  }
  return sawPatch ? 'second imp never caught fire' : 'no patch after a burn kill';
}

function lastRite(): string | null {
  const w = make();
  for (let k = 0; k < 3; k++) applyUpgrade(w, 'brimstone-bell');
  applyUpgrade(w, 'pyre');
  applyUpgrade(w, 'pyre');
  applyUpgrade(w, 'last-rite');
  put(w, 0, 0.1, 150, 0);
  put(w, 0, 0.1, 150, 150);
  let explosions = 0;
  for (let s = 0; s < 360; s++) {
    w.boltCooldown = 999; // isolate meteor kills from Ember Bolt kills
    w.step(STILL);
    explosions += w.events.explosions.length / 3;
    w.clearEvents();
    if (w.kills >= 2 && explosions >= 2) return null;
  }
  return `${w.kills} meteor kills produced ${explosions} explosions`;
}

function dawnLance(): string | null {
  const w = make();
  for (let k = 0; k < 3; k++) applyUpgrade(w, 'ember-lance');
  applyUpgrade(w, 'forked-flame');
  applyUpgrade(w, 'forked-flame');
  applyUpgrade(w, 'dawn-lance');
  w.weaponsEnabled = false;
  w.spawnThrust(0, 0, 1, 0, 360, 10, 30);
  for (let s = 0; s < 40; s++) {
    w.step(STILL);
    let kind0 = 0;
    for (let b = 0; b < w.balive.length; b++) if (w.balive[b] && w.bkind[b] === 0) kind0++;
    if (kind0 >= 3) return null;
    w.clearEvents();
  }
  return 'thrust expiry did not spawn 3 kind-0 bullets';
}

function dashMove(): string | null {
  const w = make();
  w.weaponsEnabled = false;
  const x0 = w.px;
  const y0 = w.py;
  w.step({ mx: 1, my: 0, dash: true });
  for (let s = 0; s < 12; s++) w.step(STILL);
  const dx = w.px - x0;
  if (dx < 100) return `moved ${dx.toFixed(1)} units along +x, expected at least 100`;
  if (Math.abs(w.py - y0) > 1) return `drifted ${(w.py - y0).toFixed(1)} units off +x`;
  return null;
}

function dashInvuln(): string | null {
  const w = make(1, false);
  w.weaponsEnabled = false;
  put(w, 0, 100, 0, 0); // an imp standing on the player
  const hp0 = w.hp;
  w.step({ mx: 1, my: 0, dash: true });
  for (let s = 0; s < 12; s++) {
    w.step(STILL);
    if (w.hp < hp0) return `hp dropped to ${w.hp} during the invulnerability window`;
  }
  const hpAfter = w.hp;
  for (let s = 0; s < 60; s++) {
    w.step({ mx: -1, my: 0 }); // walk back into the imp once the window ends
    if (w.hp < hpAfter) return null;
  }
  return 'contact damage did not return within 1 s of the window ending';
}

function dashCooldown(): string | null {
  const w = make();
  w.weaponsEnabled = false;
  w.step({ mx: 0, my: 0, dash: true });
  const first = w.events.dashes;
  w.clearEvents();
  let extra = 0;
  for (let s = 0; s < 120; s++) {
    w.step({ mx: 1, my: 0, dash: true });
    extra += w.events.dashes;
    w.clearEvents();
  }
  if (first !== 1) return `first dash raised ${first} events, expected 1`;
  if (extra !== 0) return `${extra} extra dashes within 2.0 s of the first`;
  for (let s = 0; s < 36; s++) {
    w.step({ mx: 1, my: 0, dash: true });
    extra += w.events.dashes;
    w.clearEvents();
  }
  return extra === 1 ? null : `${extra} further dashes by 2.6 s, expected 1`;
}

function dashCharges(): string | null {
  const sb = new World(1, 'shadowblade');
  sb.directorEnabled = false;
  sb.invulnerable = true;
  sb.weaponsEnabled = false;
  sb.step({ mx: 1, my: 0, dash: true });
  sb.step({ mx: 1, my: 0, dash: true });
  if (sb.events.dashes !== 2) return `Shadowblade raised ${sb.events.dashes} dash events on two consecutive steps, expected 2`;
  if (sb.dashCharges !== 0) return `Shadowblade has ${sb.dashCharges} charges after two dashes, expected 0`;
  sb.clearEvents();
  sb.step({ mx: 1, my: 0, dash: true });
  if (Number(sb.events.dashes) !== 0) return 'Shadowblade dashed a third time with no charges';

  const expected = DASH.cooldown * sb.dashCooldownMul;
  const tolerance = 2 / 60;
  let steps = 0;
  while (sb.dashCharges < 1 && steps < 240) {
    sb.step(STILL);
    steps++;
  }
  if (Number(sb.dashCharges) !== 1) return 'Shadowblade never got its first charge back';
  if (Math.abs(steps / 60 - expected) > tolerance) {
    return `first charge took ${(steps / 60).toFixed(3)} s, expected about ${expected.toFixed(2)} s`;
  }
  while (sb.dashCharges < 2 && steps < 480) {
    sb.step(STILL);
    steps++;
  }
  if (Number(sb.dashCharges) !== 2) return 'Shadowblade never got its second charge back';
  if (Math.abs(steps / 60 - expected * 2) > tolerance) {
    return `second charge took ${(steps / 60).toFixed(3)} s, expected about ${(expected * 2).toFixed(2)} s`;
  }

  const pyro = new World(1, 'pyromancer');
  pyro.directorEnabled = false;
  pyro.invulnerable = true;
  pyro.weaponsEnabled = false;
  pyro.step({ mx: 1, my: 0, dash: true });
  pyro.step({ mx: 1, my: 0, dash: true });
  if (pyro.dashChargesMax !== 1) return `Pyromancer holds ${pyro.dashChargesMax} charges, expected 1`;
  if (pyro.events.dashes !== 1) return `Pyromancer dashed ${pyro.events.dashes} times in a row, expected 1`;
  return null;
}

function charger(): string | null {
  const w = make(1, true);
  w.weaponsEnabled = false;
  const i = put(w, 4, 100, 200, 0);
  let telegraphAt = -1;
  let dashStep = -1;
  let dashX = 0;
  let dashY = 0;
  for (let s = 1; s <= 420; s++) {
    w.step(STILL);
    if (telegraphAt < 0 && w.echarge[i] === 1) telegraphAt = s;
    if (w.echarge[i] === 2 && dashStep < 0) {
      dashStep = s;
      dashX = w.ex[i];
      dashY = w.ey[i];
    }
    if (dashStep >= 0 && s - dashStep >= 36) {
      const moved = Math.hypot(w.ex[i] - dashX, w.ey[i] - dashY);
      if (moved >= 200) return null;
    }
    if (telegraphAt < 0 && s > 360) return 'no telegraph within 6 s';
  }
  if (telegraphAt < 0) return 'never entered telegraph';
  if (dashStep < 0) return 'telegraph never became a dash';
  const moved = Math.hypot(w.ex[i] - dashX, w.ey[i] - dashY);
  return `moved only ${moved.toFixed(1)} units within 0.6 s of the dash`;
}

function caster(): string | null {
  const w = make(1, true);
  w.weaponsEnabled = false;
  const i = put(w, 5, 100, 150, 0);
  let grew = false;
  let fan = 0;
  for (let s = 1; s <= 360; s++) {
    w.step(STILL);
    const d = Math.hypot(w.ex[i] - w.px, w.ey[i] - w.py);
    if (d > 250) grew = true;
    if (w.events.enemyShots > fan) fan = w.events.enemyShots;
    w.clearEvents();
    if (grew && fan >= 3) return null;
  }
  if (!grew) return 'caster never opened the distance past 250';
  return `only ${fan} enemy shots in one step`;
}

function bomber(): string | null {
  const w = make(1, true);
  w.weaponsEnabled = false;
  const b = put(w, 6, 100, 120, 0);
  const impA = put(w, 0, 1, 0, 0);
  const impB = put(w, 0, 1, 10, 0);
  let sawHazard = false;
  for (let s = 1; s <= 300; s++) {
    w.step(STILL);
    if (w.hazards.some((h) => h.alive && h.damage === 20)) sawHazard = true;
    w.clearEvents();
    if (sawHazard && !w.ealive[b] && !w.ealive[impA] && !w.ealive[impB]) return null;
  }
  if (!sawHazard) return 'bomber never lit a hazard';
  if (w.ealive[b]) return 'bomber survived its own fuse';
  return 'an imp next to the blast survived';
}

function crawler(): string | null {
  const w = make(1, true);
  w.weaponsEnabled = false;
  put(w, 7, 100, 300, 0);
  for (let s = 0; s < 120; s++) {
    w.step(STILL);
    w.clearEvents();
  }
  let patches = 0;
  let first = -1;
  for (let i = 0; i < w.epatchAlive.length; i++) {
    if (!w.epatchAlive[i]) continue;
    patches++;
    if (first < 0) first = i;
  }
  if (patches < 3) return `only ${patches} enemy patches after 2 s`;
  if (first < 0) return 'no live patch to stand in';
  w.px = w.epatchX[first];
  w.py = w.epatchY[first];
  w.invulnerable = false;
  w.hp = 1e6;
  w.iframes = 0;
  w.lastHurtBy = 'none';
  const hp0 = w.hp;
  w.step(STILL);
  if (w.hp >= hp0) return 'standing in a patch did not hurt the player';
  return (w.lastHurtBy as string) === 'hazard' ? null : `lastHurtBy was ${w.lastHurtBy}`;
}

function clot(): string | null {
  const w = make(1, true);
  w.weaponsEnabled = false;
  const c = put(w, 8, 100, 100, 0);
  const cx = w.ex[c];
  const cy = w.ey[c];
  w.ehp[c] = 1;
  w.damageEnemy(c, 10, 0, 0, 'bolt');
  if (w.ealive[c]) return 'clot survived a killing blow';
  let imps = 0;
  let bad = 0;
  for (let k = 0; k < w.aliveList.length; k++) {
    const i = w.aliveList[k];
    if (w.etype[i] !== 0) continue;
    imps++;
    const d = Math.hypot(w.ex[i] - cx, w.ey[i] - cy);
    if (Math.abs(d - 20) > 0.5) bad++;
  }
  if (imps !== 3) return `${imps} imps spawned, expected exactly 3`;
  return bad === 0 ? null : `${bad} imps were not 20 units from the clot`;
}

function affixHasted(): string | null {
  const w = make();
  w.weaponsEnabled = false;
  const normal = put(w, 2, 100, 300, 0);
  const hasted = put(w, 2, 100, -300, 0);
  w.eelite[normal] = 1;
  w.eelite[hasted] = 1;
  w.eaffix[hasted] = AFFIXES.hasted.bit;
  const nx = w.ex[normal];
  const ny = w.ey[normal];
  const hx = w.ex[hasted];
  const hy = w.ey[hasted];
  for (let s = 0; s < 60; s++) w.step(STILL);
  const normalDist = Math.hypot(w.ex[normal] - nx, w.ey[normal] - ny);
  const hastedDist = Math.hypot(w.ex[hasted] - hx, w.ey[hasted] - hy);
  return hastedDist >= normalDist * 1.35 ? null : `hasted moved ${hastedDist.toFixed(1)}, normal ${normalDist.toFixed(1)} (< 1.35×)`;
}

function affixTrail(): string | null {
  const w = make();
  w.weaponsEnabled = false;
  const elite = put(w, 2, 100, 300, 0);
  w.eelite[elite] = 1;
  w.eaffix[elite] = AFFIXES.moltenTrail.bit;
  for (let s = 0; s < 120; s++) {
    w.step(STILL);
    w.clearEvents();
  }
  let patches = 0;
  for (let i = 0; i < w.epatchAlive.length; i++) if (w.epatchAlive[i]) patches++;
  return patches >= 4 ? null : `only ${patches} patches after 2 s of trail`;
}

function affixWarding(): string | null {
  const w = make();
  w.weaponsEnabled = false;
  const elite = put(w, 2, 100, 0, 0);
  w.eelite[elite] = 1;
  w.eaffix[elite] = AFFIXES.warding.bit;
  w.step(STILL); // refresh the per-step warding list
  const near = put(w, 0, 100, 100, 0);
  const far = put(w, 0, 100, 400, 0);
  const nearHp = w.ehp[near];
  const farHp = w.ehp[far];
  w.damageEnemy(near, 10, 0, 0, 'bolt');
  w.damageEnemy(far, 10, 0, 0, 'bolt');
  const nearLoss = nearHp - w.ehp[near];
  const farLoss = farHp - w.ehp[far];
  if (Math.abs(nearLoss - 5) > 1e-6) return `warded imp lost ${nearLoss}, expected 5`;
  if (Math.abs(farLoss - 10) > 1e-6) return `unwarded imp lost ${farLoss}, expected 10`;
  return null;
}

function affixNova(): string | null {
  const w = make();
  w.weaponsEnabled = false;
  const elite = put(w, 2, 1, 500, 0);
  w.eelite[elite] = 1;
  w.eaffix[elite] = AFFIXES.deathNova.bit;
  w.ehp[elite] = 1;
  w.damageEnemy(elite, 10, 0, 0, 'bolt');
  let warning = false;
  for (const h of w.hazards) {
    if (h.alive && h.damage === 0 && h.r === AFFIXES.deathNova.radius && Math.abs(h.telegraph - AFFIXES.deathNova.telegraph) < 1e-6) {
      warning = true;
      break;
    }
  }
  if (!warning) return 'no death-nova warning hazard';
  let shots = 0;
  for (let s = 0; s < 45 && shots < AFFIXES.deathNova.shots; s++) {
    w.step(STILL);
    shots = 0;
    for (let i = 0; i < w.salive.length; i++) if (w.salive[i]) shots++;
  }
  return shots === AFFIXES.deathNova.shots ? null : `${shots} enemy shots 0.5 s after the warning`;
}

function openPick(w: World): boolean {
  w.pendingLevels = 1;
  w.step(STILL);
  return w.state === 'levelup';
}

function reroll(): string | null {
  const w = make();
  if (!openPick(w)) return 'level-up did not open';
  const before = w.rerolls;
  w.reroll();
  if (w.rerolls !== before - 1) return `rerolls ${w.rerolls}, expected ${before - 1}`;
  if (w.state !== 'levelup') return `state is ${w.state}, expected levelup`;
  w.rerolls = 0;
  const choices = w.choices;
  const ids = w.choices.map((u) => u.id).join(',');
  w.reroll();
  if (w.rerolls !== 0) return `rerolls ${w.rerolls} after a free reroll`;
  if (w.choices !== choices || w.choices.map((u) => u.id).join(',') !== ids) return 'reroll with no charges changed the offers';
  return null;
}

function banish(): string | null {
  const w = make();
  if (!openPick(w)) return 'level-up did not open';
  const id = w.choices[0].id;
  const before = w.banishes;
  w.banish(0);
  if (w.banishes !== before - 1) return `banishes ${w.banishes}, expected ${before - 1}`;
  if (!w.banished.includes(id)) return `banished list does not contain ${id}`;
  for (let k = 0; k < 50; k++) {
    if (rollChoices(w).some((u) => u.id === id)) return `${id} was offered again after banish`;
  }
  return null;
}

function skip(): string | null {
  const w = make();
  w.stats.maxHp = 100;
  w.hp = 50;
  if (!openPick(w)) return 'level-up did not open';
  w.skip();
  if (w.hp !== 65) return `hp ${w.hp}, expected 65`;
  if (w.state !== 'playing') return `state is ${w.state}, expected playing`;
  return w.pendingLevels === 0 ? null : `${w.pendingLevels} pending levels after skip`;
}

function chestReroll(): string | null {
  const w = make();
  const before = w.rerolls;
  (w as unknown as { spawnChest(x: number, y: number): void }).spawnChest(w.px, w.py);
  w.step(STILL);
  const granted = w.rerolls === before + 1 ? null : `rerolls ${w.rerolls}, expected ${before + 1}`;
  if (w.state === 'chest') chestPick(w);
  return granted;
}

function takeRelic(w: World, id: string): void {
  w.state = 'chest';
  w.relicChoices = [id];
  w.takeRelic(0);
}

function chestChoice(): string | null {
  const w = make();
  const before = w.rerolls;
  (w as unknown as { spawnChest(x: number, y: number): void }).spawnChest(w.px, w.py);
  w.step(STILL);
  if (w.state !== 'chest') return `state ${w.state}, expected chest`;
  if (w.relicChoices.length !== 2) return `${w.relicChoices.length} relic choices, expected 2`;
  if (new Set(w.relicChoices).size !== 2) return `relic choices repeat: ${w.relicChoices.join(',')}`;
  if (w.relics.length !== 0) return `already owns ${w.relics.join(',')}`;
  if (w.rerolls !== before + 1) return `rerolls ${w.rerolls}, expected ${before + 1}`;
  w.takeChestLevel();
  if (w.pendingLevels !== 1) return `${w.pendingLevels} pending levels, expected 1`;
  if ((w.state as string) !== 'levelup') return `state ${w.state} after taking the level, expected levelup`;
  return null;
}

function relicPolicy(): string | null {
  const offered = make();
  offered.state = 'chest';
  offered.relicChoices = ['glass-ember', 'hollow-crown'];
  const took = chestRelicPick(offered, 'glass-ember');
  if (!took) return 'helper declined an offered relic';
  if (!offered.hasRelic('glass-ember')) return `relics [${offered.relics.join(',')}], expected glass-ember`;
  if ((offered.state as string) !== 'playing') return `state ${offered.state} after taking the relic, expected playing`;

  const missing = make();
  missing.state = 'chest';
  missing.relicChoices = ['hollow-crown', 'wick-of-haste'];
  const tookMissing = chestRelicPick(missing, 'glass-ember');
  if (tookMissing) return 'helper took a relic the chest did not offer';
  if (missing.pendingLevels !== 1) return `${missing.pendingLevels} pending levels, expected 1`;
  if ((missing.state as string) !== 'levelup') return `state ${missing.state} after the level-up, expected levelup`;
  return null;
}

function glassEmber(): string | null {
  const w = make();
  const damage0 = w.stats.damageMul;
  const hp0 = w.stats.maxHp;
  takeRelic(w, 'glass-ember');
  if (Math.abs(w.stats.damageMul / damage0 - 1.5) > 1e-9) return `damage multiplier ${w.stats.damageMul}, expected 1.5`;
  if (Math.abs(w.stats.maxHp - hp0 * 0.7) > 1e-9) return `max health ${w.stats.maxHp}, expected ${hp0 * 0.7}`;
  return w.hp <= w.stats.maxHp + 1e-9 ? null : `hp ${w.hp} exceeds max ${w.stats.maxHp}`;
}

function hollowCrown(): string | null {
  const w = make();
  takeRelic(w, 'hollow-crown');
  put(w, 0, 1000, 100, 0);
  for (let s = 0; s < 90; s++) {
    w.step(STILL);
    if (w.events.shots > 0) return w.events.shots === 2 ? null : `${w.events.shots} bolts per volley, expected 2`;
    w.clearEvents();
  }
  return 'Ember Bolt never fired';
}

function wickOfHaste(): string | null {
  const w = make();
  takeRelic(w, 'wick-of-haste');
  w.step({ mx: 0, my: 0, dash: true });
  const expected = DASH.cooldown * 1.4;
  return Math.abs(w.dashCooldown - expected) < 1e-9 ? null : `dash cooldown ${w.dashCooldown}, expected ${expected}`;
}

function martyrsBell(): string | null {
  const w = make(1, false);
  w.weaponsEnabled = false;
  w.hp = 100;
  takeRelic(w, 'martyrs-bell');
  put(w, 0, 100, 0, 0);
  const hp0 = w.hp;
  w.step(STILL);
  const expected = 6 * TUNING.enemyDamageMul * 1.2;
  if (Math.abs(hp0 - w.hp - expected) > 1e-9) return `took ${(hp0 - w.hp).toFixed(2)} damage, expected ${expected.toFixed(2)}`;
  return w.events.novas.length >= 3 ? null : 'no nova burst on taking damage';
}

function thornedCrown(): string | null {
  const w = make(1, false);
  w.weaponsEnabled = false;
  w.hp = 1000;
  takeRelic(w, 'thorned-crown');
  const imp = put(w, 0, 100, 0, 0);
  const hp0 = w.ehp[imp];
  w.step(STILL);
  const loss = hp0 - w.ehp[imp];
  if (Math.abs(loss - 30) > 1e-6) return `imp lost ${loss}, expected 30`;
  return w.banishes === 1 ? null : `banishes ${w.banishes}, expected 1`;
}

function pactEmbers(): string | null {
  const plain = make();
  const pacted = new World(1, 'pyromancer', ['pact-embers']);
  pacted.directorEnabled = false;
  pacted.invulnerable = true;
  const a = plain.spawnEnemy(0, 1, 100, 0);
  const b = pacted.spawnEnemy(0, 1, 100, 0);
  if (a < 0 || b < 0) return 'imp did not spawn';
  const ratio = pacted.ehp[b] / plain.ehp[a];
  return Math.abs(ratio - 1.25) < 1e-9 ? null : `hp ratio ${ratio}, expected 1.25`;
}

function pactHaste(): string | null {
  const plain = make();
  const pacted = new World(1, 'pyromancer', ['pact-haste']);
  pacted.directorEnabled = false;
  pacted.invulnerable = true;
  const a = put(plain, 0, 1, 300, 0);
  const b = put(pacted, 0, 1, 300, 0);
  for (let s = 0; s < 60; s++) {
    plain.step(STILL);
    pacted.step(STILL);
    plain.clearEvents();
    pacted.clearEvents();
  }
  const movedA = Math.hypot(300 - plain.ex[a], -plain.ey[a]);
  const movedB = Math.hypot(300 - pacted.ex[b], -pacted.ey[b]);
  if (movedA <= 0) return 'imp without the pact did not move';
  const ratio = movedB / movedA;
  return Math.abs(ratio - 1.15) < 1e-6 ? null : `moved ${ratio.toFixed(3)}× as far, expected 1.15×`;
}

function pactTeeth(): string | null {
  const plain = make(1, false);
  const pacted = new World(1, 'pyromancer', ['pact-teeth']);
  pacted.directorEnabled = false;
  pacted.invulnerable = false;
  plain.weaponsEnabled = false;
  pacted.weaponsEnabled = false;
  // This scenario isolates the damage burden; armour is checked by pact-boons.
  pacted.stats.armour = 0;
  plain.hp = 100;
  pacted.hp = 100;
  put(plain, 0, 100, 0, 0);
  put(pacted, 0, 100, 0, 0);
  const hpA = plain.hp;
  const hpB = pacted.hp;
  plain.step(STILL);
  pacted.step(STILL);
  const dmgA = hpA - plain.hp;
  const dmgB = hpB - pacted.hp;
  if (dmgA <= 0) return 'contact without the pact dealt no damage';
  const ratio = dmgB / dmgA;
  return Math.abs(ratio - 1.3) < 1e-9 ? null : `took ${ratio.toFixed(3)}× the damage, expected 1.3×`;
}

function pactAsh(): string | null {
  const w = new World(1, 'pyromancer', ['pact-ash']);
  w.directorEnabled = false;
  w.invulnerable = true;
  w.stats.maxHp = 100;
  w.hp = 50;
  if (!openPick(w)) return 'level-up did not open';
  w.skip();
  return Math.abs(w.hp - 57.5) < 1e-9 ? null : `hp ${w.hp}, expected 57.5`;
}

function pactBoonChecks(): string | null {
  const plain = new World(1, 'pyromancer');
  if (plain.stats.damageMul !== 1) return `pactless damage ${plain.stats.damageMul}, expected 1`;
  if (plain.stats.cooldownMul !== 1) return `pactless cooldown ${plain.stats.cooldownMul}, expected 1`;
  if (plain.stats.areaMul !== 1) return `pactless area ${plain.stats.areaMul}, expected 1`;
  if (plain.stats.speedMul !== 1) return `pactless speed ${plain.stats.speedMul}, expected 1`;
  if (plain.stats.magnet !== TUNING.magnet) return `pactless magnet ${plain.stats.magnet}, expected ${TUNING.magnet}`;
  if (plain.stats.maxHp !== HEROES.pyromancer.maxHp) return `pactless max hp ${plain.stats.maxHp}, expected ${HEROES.pyromancer.maxHp}`;
  if (plain.stats.armour !== 0) return `pactless armour ${plain.stats.armour}, expected 0`;
  if (plain.dashCooldownMul !== 1) return `pactless dash cooldown multiplier ${plain.dashCooldownMul}, expected 1`;

  const embers = new World(1, 'pyromancer', ['pact-embers']);
  if (Math.abs(embers.stats.damageMul - 1.2) > 1e-9) return `pact-embers damage ${embers.stats.damageMul}, expected 1.2`;

  const haste = new World(1, 'pyromancer', ['pact-haste']);
  if (Math.abs(haste.stats.speedMul - 1.15) > 1e-9) return `pact-haste speed ${haste.stats.speedMul}, expected 1.15`;
  haste.directorEnabled = false;
  haste.step({ mx: 0, my: 0, dash: true });
  const dashExpected = DASH.cooldown * 0.85;
  if (Math.abs(haste.dashCooldown - dashExpected) > 1e-9) return `pact-haste dash cooldown ${haste.dashCooldown}, expected ${dashExpected}`;

  const teeth = new World(1, 'pyromancer', ['pact-teeth']);
  teeth.directorEnabled = false;
  if (teeth.stats.maxHp !== HEROES.pyromancer.maxHp + 50) return `pact-teeth max hp ${teeth.stats.maxHp}, expected ${HEROES.pyromancer.maxHp + 50}`;
  if (teeth.hp !== teeth.stats.maxHp) return `pact-teeth started at ${teeth.hp} hp, expected full ${teeth.stats.maxHp}`;
  if (teeth.stats.armour !== 2) return `pact-teeth armour ${teeth.stats.armour}, expected 2`;
  // A hit that is 10 after all multipliers loses 2 to armour, so it deals 8.
  const raw = 10 / (TUNING.enemyDamageMul * teeth.damageTakenMul);
  teeth.addHazard('circle', teeth.px, teeth.py, 20, 0, 0, 0, raw);
  const hp0 = teeth.hp;
  teeth.step(STILL);
  const taken = hp0 - teeth.hp;
  if (Math.abs(taken - 8) > 1e-9) return `pact-teeth 10-damage hit took ${taken}, expected 8 after armour`;

  const horde = new World(1, 'pyromancer', ['pact-horde']);
  if (Math.abs(horde.stats.cooldownMul - 0.85) > 1e-9) return `pact-horde cooldown ${horde.stats.cooldownMul}, expected 0.85`;

  const ash = new World(1, 'pyromancer', ['pact-ash']);
  if (Math.abs(ash.stats.areaMul - 1.2) > 1e-9) return `pact-ash area ${ash.stats.areaMul}, expected 1.2`;
  const magnetExpected = TUNING.magnet * 1.3;
  if (Math.abs(ash.stats.magnet - magnetExpected) > 1e-9) return `pact-ash magnet ${ash.stats.magnet}, expected ${magnetExpected}`;
  return null;
}

function shadeArc(): string | null {
  const w = new World(7, 'shadowblade');
  w.directorEnabled = false;
  w.invulnerable = true;
  const rear = put(w, 0, 100, -60, 0);
  const front = put(w, 0, 100, 55, 0);
  const frontHp = w.ehp[front];
  const rearHp = w.ehp[rear];
  let fired = false;
  for (let s = 0; s < 120; s++) {
    w.step(STILL);
    const slashed = w.events.slashes.length > 0;
    w.clearEvents();
    if (slashed) {
      fired = true;
      break;
    }
  }
  if (!fired) return 'no slash within 2 s';
  if (!(w.ehp[front] < frontHp)) return 'the imp in front took no damage';
  if (w.ehp[rear] !== rearHp) return 'the imp behind took arc damage';
  return null;
}

function umbralStep(): string | null {
  const w = new World(13, 'shadowblade');
  w.directorEnabled = false;
  w.invulnerable = true;
  w.weaponsEnabled = false;
  const imp = put(w, 0, 100, 60, 0);
  const hp0 = w.ehp[imp];
  w.step({ mx: 1, my: 0, dash: true });
  if (Math.abs(w.dashCooldown - 1.5) > 1e-9) return `dash cooldown ${w.dashCooldown}, expected 1.5`;
  for (let s = 0; s < 30; s++) {
    w.step(STILL);
    w.clearEvents();
  }
  const expected = TUNING.shadowblade.dashCutDamage * (1 + w.level * TUNING.shadowblade.dashCutLevelScale);
  const lost = hp0 - w.ehp[imp];
  return Math.abs(lost - expected) <= 1e-3 ? null : `imp lost ${lost} hp, expected ${expected} once`;
}

function afterimage(): string | null {
  const w = new World(23, 'shadowblade');
  w.directorEnabled = false;
  w.invulnerable = true;
  w.weaponsEnabled = false;
  applyUpgrade(w, 'afterimage');
  const imp = put(w, 0, 100, 30, 0);
  const hp0 = w.ehp[imp];
  w.step({ mx: -1, my: 0, dash: true });
  for (let s = 0; s < 20; s++) {
    w.step({ mx: -1, my: 0 });
    w.clearEvents();
  }
  const lost = hp0 - w.ehp[imp];
  const expected = TUNING.shadowblade.afterimageDamage;
  return Math.abs(lost - expected) <= 1e-6 ? null : `imp lost ${lost} hp from the shade, expected ${expected}`;
}

function crescent(): string | null {
  const w = new World(29, 'shadowblade');
  w.directorEnabled = false;
  w.invulnerable = true;
  applyUpgrade(w, 'crescent');
  applyUpgrade(w, 'crescent');
  const imp = put(w, 0, 100, 200, 0);
  const hp0 = w.ehp[imp];
  for (let s = 0; s < 42; s++) {
    w.step(STILL);
    w.clearEvents();
  }
  const lost = hp0 - w.ehp[imp];
  const expected = TUNING.shadowblade.crescentDamage;
  if (lost < expected - 1e-6) return `imp 200 units ahead lost ${lost.toFixed(2)} hp, expected the wave to deal ${expected}`;
  return null;
}

function eclipse(): string | null {
  const run = (withEclipse: boolean): number => {
    const w = new World(31, 'shadowblade');
    w.directorEnabled = false;
    w.invulnerable = true;
    w.ranks['shade-arc'] = 0;
    applyUpgrade(w, 'cinder-orbit');
    if (withEclipse) applyUpgrade(w, 'eclipse');
    const imp = put(w, 0, 1000, 64, 0);
    const hp0 = w.ehp[imp];
    for (let s = 0; s < 60; s++) {
      w.step(STILL);
      w.clearEvents();
    }
    return hp0 - w.ehp[imp];
  };
  const plain = run(false);
  const eclipsed = run(true);
  const ratio = plain > 0 ? eclipsed / plain : 0;
  return Math.abs(ratio - TUNING.shadowblade.eclipseMul) <= 1e-3
    ? null
    : `Eclipse orbit dealt ${ratio.toFixed(3)}× the plain orbit, expected ${TUNING.shadowblade.eclipseMul}×`;
}

function umbralScale(): string | null {
  const run = (level: number): number => {
    const w = new World(37, 'shadowblade');
    w.directorEnabled = false;
    w.invulnerable = true;
    w.weaponsEnabled = false;
    w.level = level;
    const imp = put(w, 0, 100, 20, 0);
    const hp0 = w.ehp[imp];
    w.step({ mx: 1, my: 0, dash: true });
    w.step(STILL);
    return hp0 - w.ehp[imp];
  };
  const low = run(1);
  const high = run(10);
  const expectedLow = TUNING.shadowblade.dashCutDamage * (1 + 1 * TUNING.shadowblade.dashCutLevelScale);
  const expectedHigh = TUNING.shadowblade.dashCutDamage * (1 + 10 * TUNING.shadowblade.dashCutLevelScale);
  if (Math.abs(low - expectedLow) > 1e-3) return `level 1 cut ${low}, expected ${expectedLow}`;
  if (Math.abs(high - expectedHigh) > 1e-3) return `level 10 cut ${high}, expected ${expectedHigh}`;
  if (!(high > low)) return `level 10 cut ${high} did not exceed level 1 cut ${low}`;
  return null;
}

function shadowbladeBans(): string | null {
  const w = new World(13, 'shadowblade');
  w.directorEnabled = false;
  for (let k = 0; k < 200; k++) {
    for (const u of rollChoices(w)) {
      if (u.id === 'long-fuse' || u.id === 'splinter' || u.id === 'dawn-lance') {
        return `${u.id} was offered to the Shadowblade despite the ban`;
      }
    }
  }
  return null;
}

function shadowbladeHeal(): string | null {
  const w = new World(17, 'shadowblade');
  w.directorEnabled = false;
  w.invulnerable = true;
  w.weaponsEnabled = false;
  w.time = 0;
  w.hp = 50;
  for (let k = 0; k < 3; k++) {
    const i = put(w, 0, 0.1, 40 + k * 30, 0);
    w.damageEnemy(i, 999, 0, 0, 'slash');
  }
  const expectedFirst = 50 + 3 * TUNING.shadowblade.healPerKill;
  if (Math.abs(w.hp - expectedFirst) > 1e-9) return `after 3 slash kills hp ${w.hp}, expected ${expectedFirst}`;
  w.time = 1;
  for (let k = 0; k < 10; k++) {
    const i = put(w, 0, 0.1, -40 - k * 30, 0);
    w.damageEnemy(i, 999, 0, 0, 'slash');
  }
  const expectedSecond = expectedFirst + TUNING.shadowblade.healCapPerSec;
  return Math.abs(w.hp - expectedSecond) > 1e-9 ? `next second hp ${w.hp}, expected ${expectedSecond}` : null;
}

function cleave(): string | null {
  const w = new World(3, 'warden');
  w.directorEnabled = false;
  w.invulnerable = true;
  const front = put(w, 0, 100, 80, 0);
  const rear = put(w, 0, 100, -80, 0);
  const frontHp = w.ehp[front];
  const rearHp = w.ehp[rear];
  const frontX = w.ex[front];
  w.step(STILL);
  if (!(w.ehp[front] < frontHp)) return 'the imp in front took no cleave damage';
  if (w.ehp[rear] !== rearHp) return 'the imp behind took cleave damage';
  if (!(w.ex[front] > frontX + 1)) return `the imp in front was not knocked back (x ${w.ex[front].toFixed(1)} from ${frontX.toFixed(1)})`;
  return null;
}

function cleaveSlam(): string | null {
  const w = new World(5, 'warden');
  w.directorEnabled = false;
  w.invulnerable = true;
  const front = put(w, 0, 100, 70, 0);
  const rear = put(w, 0, 100, -70, 0);
  w.ranks['sunsteel-cleave'] = 5;
  w.cleaveSwings = 2; // the next swing is the third
  w.step(STILL);
  if (!(w.ehp[front] < 1000)) return 'the front imp took no slam damage';
  if (!(w.ehp[rear] < 1000)) return 'the imp behind took no damage from the 360° slam';
  return null;
}

function sunWardBlock(): string | null {
  const w = new World(5, 'warden');
  w.directorEnabled = false;
  w.invulnerable = false;
  w.hp = 1000;
  w.ranks['sun-ward'] = 1;
  const front = w.spawnEnemyShot(w.px + 70, w.py, -140, 0, 8, 4);
  if (front < 0) return 'front shot did not spawn';
  w.step(STILL);
  if (w.salive[front]) return 'the shot from the front was not blocked';
  if (w.events.wardBlocks !== 1) return `${w.events.wardBlocks} ward blocks, expected 1`;
  const hp0 = w.hp;
  const rear = w.spawnEnemyShot(w.px - 70, w.py, 140, 0, 8, 4);
  if (rear < 0) return 'rear shot did not spawn';
  for (let s = 0; s < 60; s++) {
    w.step(STILL);
    w.clearEvents();
  }
  if (!(w.hp < hp0)) return 'the shot from behind was blocked instead of hitting';
  return null;
}

function sunWardReflect(): string | null {
  const w = new World(7, 'warden');
  w.directorEnabled = false;
  w.invulnerable = true;
  w.ranks['sun-ward'] = 3;
  const shot = w.spawnEnemyShot(w.px + 70, w.py, -140, 0, 8, 4);
  if (shot < 0) return 'shot did not spawn';
  w.step(STILL);
  if (w.salive[shot]) return 'the blocked shot was not removed at rank 3';
  let shard = -1;
  for (let b = 0; b < w.balive.length; b++) if (w.balive[b] && w.bkind[b] === 1) shard = b;
  if (shard < 0) return 'no player shard was spawned by the block';
  if (w.bvx[shard] <= 0) return `the reflected shard flies the wrong way (vx ${w.bvx[shard].toFixed(1)})`;
  const expected = TUNING.warden.wardDamage * 2 * w.stats.damageMul;
  return Math.abs(w.bdmg[shard] - expected) <= 1e-6 ? null : `shard damage ${w.bdmg[shard]}, expected ${expected}`;
}

function sunBastion(): string | null {
  const w = new World(11, 'warden');
  w.directorEnabled = false;
  w.invulnerable = true;
  w.ranks['sunsteel-cleave'] = 3;
  w.ranks['sun-ward'] = 2;
  w.ranks['sun-bastion'] = 1;
  const imp = put(w, 0, 100, 60, 0);
  const hp0 = w.ehp[imp];
  const x0 = w.ex[imp];
  w.step(STILL);
  const lost = hp0 - w.ehp[imp];
  const expected = TUNING.warden.cleaveDamage * 1.3 + TUNING.warden.wardDamage * 1.4;
  if (Math.abs(lost - expected) > 0.2) return `the band foe lost ${lost.toFixed(2)} hp, expected ${expected.toFixed(2)}`;
  if (!(w.ex[imp] > x0 + 120)) return `the band foe was only pushed to x ${w.ex[imp].toFixed(1)} from ${x0.toFixed(1)}`;
  return null;
}

function wardenBans(): string | null {
  const w = new World(13, 'warden');
  w.directorEnabled = false;
  for (let k = 0; k < 200; k++) {
    for (const u of rollChoices(w)) {
      if (u.id === 'ember-lance' || u.id === 'dawn-lance' || u.id === 'long-fuse') {
        return `${u.id} was offered to the Warden despite the ban`;
      }
    }
  }
  return null;
}

function wrath(): string | null {
  const w = new World(5, 'warden');
  w.directorEnabled = false;
  w.weaponsEnabled = false;
  w.invulnerable = false;
  w.hp = 10000;
  const imp = put(w, 0, 100, 60, 0);
  const hp0 = w.ehp[imp];
  // 400: the Warden braces against ground hazards (half damage), and one hit must still fill Wrath.
  w.addHazard('circle', w.px, w.py, 100, 0, 0, 0, 400);
  w.step(STILL);
  if (w.events.wraths !== 1) return `${w.events.wraths} Wrath shockwaves, expected 1`;
  if (w.wrath !== 0) return `Wrath is ${w.wrath} after the shockwave, expected 0`;
  const lost = hp0 - w.ehp[imp];
  return lost >= 59 ? null : `the nearby imp lost ${lost.toFixed(2)} hp, expected about 60`;
}

function shieldCharge(): string | null {
  const w = new World(7, 'warden');
  w.directorEnabled = false;
  w.invulnerable = true;
  w.weaponsEnabled = false;
  const imp = put(w, 0, 100, 60, 0);
  const hp0 = w.ehp[imp];
  w.step({ mx: 1, my: 0, dash: true });
  for (let s = 0; s < 20; s++) {
    w.step(STILL);
    w.clearEvents();
  }
  const lost = hp0 - w.ehp[imp];
  if (Math.abs(lost - TUNING.warden.chargeDamage) > 1e-6) {
    return `the imp lost ${lost.toFixed(2)} hp, expected ${TUNING.warden.chargeDamage} once`;
  }
  return Math.abs(w.ey[imp]) > 20 ? null : `the imp stayed on the dash line (y ${w.ey[imp].toFixed(1)})`;
}

function thornguard(): string | null {
  const w = new World(9, 'warden');
  w.directorEnabled = false;
  w.invulnerable = false;
  w.weaponsEnabled = false;
  w.hp = 1000;
  applyUpgrade(w, 'thornguard');
  const imp = put(w, 0, 100, 0, 0);
  const hp0 = w.ehp[imp];
  w.step(STILL);
  const lost = hp0 - w.ehp[imp];
  return Math.abs(lost - 8) <= 1e-6 ? null : `the attacker lost ${lost.toFixed(2)} hp, expected 8`;
}

function wardenIdentity(): string | null {
  for (const hero of ['pyromancer', 'shadowblade']) {
    const w = new World(11, hero);
    w.directorEnabled = false;
    w.invulnerable = false;
    w.weaponsEnabled = false;
    w.hp = 1000;
    put(w, 0, 100, 0, 0);
    for (let s = 0; s < 30; s++) w.step(STILL);
    if (w.wrath !== 0) return `${hero} has ${w.wrath} Wrath`;
  }
  return null;
}

function kindlingHeat(): string | null {
  const w = make();
  w.weaponsEnabled = false;
  const perKill = TUNING.pyromancer.heatPerKill * (1 + w.level * TUNING.pyromancer.heatLevelScale);
  w.heat = 100 - perKill * 0.5;
  const victim = put(w, 0, 100, 80, 0);
  w.damageEnemy(victim, 99999, 0, 0, 'bolt');
  if (w.blaze <= 0) return `a kill at full heat left blaze ${w.blaze}`;
  if (Math.abs(w.blaze - TUNING.pyromancer.blazeTime) > 1e-9) return `blaze ${w.blaze}, expected ${TUNING.pyromancer.blazeTime}`;
  if (w.heat !== 0) return `heat ${w.heat} after Blaze started, expected 0`;
  if (w.events.blazes !== 1) return `${w.events.blazes} blaze events, expected 1`;

  // Firing rate over 2 s: Blaze must make Ember Bolt fire more often.
  const hot = make();
  const cold = make();
  hot.blaze = TUNING.pyromancer.blazeTime;
  const targetHot = put(hot, 0, 10000, 300, 0);
  const targetHotHp = hot.ehp[targetHot];
  put(cold, 0, 10000, 300, 0);
  // A kill during Blaze must not add heat.
  const during = put(hot, 0, 0.1, 80, 0);
  hot.damageEnemy(during, 999, 0, 0, 'bolt');
  if (hot.heat !== 0) return `heat ${hot.heat} built during Blaze`;
  let hotShots = 0;
  let coldShots = 0;
  for (let s = 0; s < 120; s++) {
    hot.step(STILL);
    cold.step(STILL);
    hotShots += hot.events.shots;
    coldShots += cold.events.shots;
    hot.clearEvents();
    cold.clearEvents();
  }
  if (hotShots <= coldShots) return `Blaze fired ${hotShots} bolts in 2 s, no-Blaze ${coldShots}`;
  if (!(hot.ehp[targetHot] < targetHotHp)) return 'the Blaze target took no damage';
  return null;
}

function seekingEmbers(): string | null {
  const w = make();
  w.weaponsEnabled = false;
  applyUpgrade(w, 'seeking-embers');
  const imp = put(w, 0, 100, 300, 40);
  const hp0 = w.ehp[imp];
  const b = w.spawnBullet(w.px, w.py - 18, EMBER_BOLT.speed, 0, 12, 0, 1.4, 0, 0, 6);
  if (b < 0) return 'no bullet slot';
  w.bember[b] = 1;
  for (let s = 0; s < 120; s++) {
    w.step(STILL);
    w.clearEvents();
    if (w.ehp[imp] < hp0) return null;
  }
  return 'the bolt flew past the off-line imp instead of seeking it';
}

function cinderBrand(): string | null {
  const w = make();
  w.weaponsEnabled = false;
  applyUpgrade(w, 'cinder-brand');
  const branded = put(w, 0, 1000, 300, 0);
  const plain = put(w, 0, 1000, 500, 0);
  const b = w.spawnBullet(w.px, w.py - 18, EMBER_BOLT.speed, 0, 12, 0, 1.4, 0, 0, 6);
  if (b < 0) return 'no bullet slot';
  w.bember[b] = 1;
  for (let s = 0; s < 90 && w.ebrand[branded] <= 0; s++) {
    w.step(STILL);
    w.clearEvents();
  }
  if (w.ebrand[branded] <= 0) return 'the Ember Bolt did not brand its target';
  const brandedHp = w.ehp[branded];
  const plainHp = w.ehp[plain];
  w.damageEnemy(branded, 100, 0, 0, 'nova');
  w.damageEnemy(plain, 100, 0, 0, 'nova');
  const brandedLoss = brandedHp - w.ehp[branded];
  const plainLoss = plainHp - w.ehp[plain];
  const expected = 100 * (1 + TUNING.pyromancer.brandBonus[0]);
  if (Math.abs(brandedLoss - expected) > 1e-6) return `branded imp took ${brandedLoss}, expected ${expected}`;
  if (Math.abs(plainLoss - 100) > 1e-6) return `unbranded imp took ${plainLoss}, expected 100`;
  return null;
}

function sunfall(): string | null {
  const w = make();
  w.weaponsEnabled = false;
  applyUpgrade(w, 'sunfall');
  const b = w.spawnBullet(w.px, w.py, 1, 0, 1, 0, 5, 0, 0, 6);
  if (b < 0) return 'no bullet slot';
  w.bember[b] = 1;
  for (let k = 0; k < 4; k++) {
    const i = put(w, 0, 0.1, 60 + k * 25, 0);
    w.damageEnemy(i, 999, 0, 0, 'bolt', b);
  }
  let meteors = 0;
  for (let i = 0; i < w.malive.length; i++) if (w.malive[i]) meteors++;
  if (meteors !== 0) return `${meteors} meteors after 4 Ember Bolt kills, expected 0`;
  const fifth = put(w, 0, 0.1, 160, 0);
  w.damageEnemy(fifth, 999, 0, 0, 'bolt', b);
  meteors = 0;
  for (let i = 0; i < w.malive.length; i++) if (w.malive[i]) meteors++;
  if (meteors !== 1) return `${meteors} meteors after the 5th Ember Bolt kill, expected 1`;
  if (w.sunfallKills !== 0) return `Sunfall counter ${w.sunfallKills} after the meteor, expected 0`;
  return null;
}

function heroBans(): string | null {
  const banned = 'kindling';
  const hero = HEROES.pyromancer;
  hero.bannedUpgrades.push(banned);
  try {
    const w = make();
    for (let k = 0; k < 200; k++) {
      for (const u of rollChoices(w)) {
        if (u.id === banned) return `${banned} was offered despite the hero ban`;
      }
    }
  } finally {
    hero.bannedUpgrades.pop();
  }
  return null;
}

function offerWeights(): string | null {
  const w = new World(3, 'shadowblade');
  w.directorEnabled = false;
  let forked = 0;
  let cinder = 0;
  for (let k = 0; k < 400; k++) {
    for (const u of rollChoices(w)) {
      if (u.id === 'forked-flame') forked++;
      if (u.id === 'cinder-orbit') cinder++;
    }
  }
  if (cinder === 0) return 'cinder-orbit was never offered';
  return forked < cinder / 2 ? null : `forked-flame ${forked} vs cinder-orbit ${cinder}, expected less than half`;
}

/** The pre-hero weighted draw, kept here as the reference the Pyromancer must match. */
function legacyRoll(w: World): string {
  const pool = UPGRADES.filter(
    (u) =>
      (!u.hero || u.hero === w.hero.id) &&
      (w.ranks[u.id] ?? 0) < u.maxRank && requirementsMet(w, u) && !w.banished.includes(u.id) && !w.hero.bannedUpgrades.includes(u.id),
  );
  const picks: string[] = [];
  const resonances = pool.filter((u) => u.kind === 'resonance');
  if (resonances.length > 0) {
    const r = resonances.splice(w.rng.int(resonances.length), 1)[0];
    picks.push(r.id);
    const at = pool.indexOf(r);
    if (at >= 0) pool.splice(at, 1);
  }
  while (picks.length < 3 && pool.length > 0) {
    let total = 0;
    for (const u of pool) total += (w.ranks[u.id] ?? 0) >= 1 ? TUNING.ownedWeight : 1;
    let r = w.rng.next() * total;
    let index = 0;
    for (; index < pool.length - 1; index++) {
      const weight = (w.ranks[pool[index].id] ?? 0) >= 1 ? TUNING.ownedWeight : 1;
      if (r < weight) break;
      r -= weight;
    }
    picks.push(pool.splice(index, 1)[0].id);
  }
  return picks.join(',');
}

function pyromancerSame(): string | null {
  const w = new World(11, 'pyromancer');
  if (JSON.stringify(w.ranks) !== JSON.stringify({ 'ember-bolt': 1 })) {
    return `start ranks ${JSON.stringify(w.ranks)}, expected {"ember-bolt":1}`;
  }
  if (Object.keys(HEROES.pyromancer.offerWeights).length !== 0) return 'Pyromancer offer weights are not empty';
  const legacy = new World(11, 'pyromancer');
  for (let k = 0; k < 20; k++) {
    const now = rollChoices(w).map((u) => u.id).join(',');
    const old = legacyRoll(legacy);
    if (now !== old) return `offer ${k + 1} is ${now}, old-way ${old}`;
  }
  return null;
}

/** Nearby unpulled embers fold into one gem and keep every point of value. */
function gemMerge(): string | null {
  const w = make();
  w.weaponsEnabled = false;
  const spawnGem = (w as unknown as { spawnGem: (x: number, y: number, val: number) => void }).spawnGem.bind(w);
  const cx = w.px + 300;
  const cy = w.py + 300;
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    spawnGem(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10, 1);
  }
  for (let s = 0; s < 60; s++) {
    w.step(STILL);
    w.clearEvents();
  }
  let count = 0;
  let total = 0;
  for (let g = 0; g < MAX_GEMS; g++) {
    if (!w.galive[g]) continue;
    if (Math.abs(w.gx[g] - cx) > 40 || Math.abs(w.gy[g] - cy) > 40) continue;
    count++;
    total += w.gval[g];
  }
  if (count !== 1) return `${count} gems remain near the merge point, expected 1`;
  if (total !== 10) return `merged gem value is ${total}, expected 10`;
  return null;
}


// ---------------------------------------------------------------- map objects

interface CellAt {
  cx: number;
  cy: number;
}

/** First cell (by ring distance) holding the requested object kind. */
function findObjectCell(seed: number, kind: ObjectKind, maxRing = 20, weights?: Parameters<typeof objectKindAt>[3]): CellAt | null {
  for (let ring = 0; ring <= maxRing; ring++) {
    for (let cy = -ring; cy <= ring; cy++) {
      for (let cx = -ring; cx <= ring; cx++) {
        if (Math.max(Math.abs(cx), Math.abs(cy)) !== ring) continue;
        if (objectKindAt(seed, cx, cy, weights) === kind) return { cx, cy };
      }
    }
  }
  return null;
}

/** Teleport into a cell and step once so its object is active. */
function activateCell(w: World, cell: CellAt): void {
  w.px = (cell.cx + 0.5) * OBJECT_CELL;
  w.py = (cell.cy + 0.5) * OBJECT_CELL;
  w.step(STILL);
  w.clearEvents();
}

function objectsPlace(): string | null {
  const seed = 7;
  if (objectKindAt(seed, 0, 0) !== null) return 'cell (0,0) holds an object';
  let occupied = 0;
  for (let cy = 0; cy < 40; cy++) {
    for (let cx = 0; cx < 40; cx++) {
      const kind = objectKindAt(seed, cx, cy);
      const kindAgain = objectKindAt(seed, cx, cy);
      if (kind !== kindAgain) return `cell ${cx},${cy} changed between reads (${kind} -> ${kindAgain})`;
      const pos = objectPositionAt(seed, cx, cy);
      const posAgain = objectPositionAt(seed, cx, cy);
      if (pos.x !== posAgain.x || pos.y !== posAgain.y) return `cell ${cx},${cy} position is not stable`;
      if (kind === 'blocker' && JSON.stringify(formationAt(seed, cx, cy)) !== JSON.stringify(formationAt(seed, cx, cy))) {
        return `cell ${cx},${cy} blocker layout changed between reads`;
      }
      if (kind) occupied++;
    }
  }
  const fraction = occupied / 1600;
  if (fraction < 0.67 || fraction > 0.83) return `object-cell fraction ${fraction.toFixed(3)}, expected 0.67–0.83`;
  return null;
}

function districts(): string | null {
  const seed = 7;
  if (districtStyleAt(seed, 0, 0) !== 0) return 'origin district is not the pillar';
  const styles = new Set<number>();
  for (let dy = -6; dy < 6; dy++) {
    for (let dx = -6; dx < 6; dx++) {
      styles.add(districtStyleAt(seed, dx * 2400, dy * 2400));
    }
  }
  if (styles.size < 3) return `only ${styles.size} district styles over 12×12, expected at least 3`;
  // Each theme mixes pieces: over many positions in one district, its signature and every sibling appear.
  const pieces = new Set<number>();
  for (let k = 0; k < 400; k++) pieces.add(blockerPieceAt(seed, -1000 + (k % 20) * 100, -1000 + Math.floor(k / 20) * 100));
  if (pieces.size !== 4) return `origin district used ${pieces.size} blocker pieces, expected all 4 cathedral pieces`;
  return null;
}

function blockerPlayer(): string | null {
  const w = make(7);
  w.weaponsEnabled = false;
  const cell = findObjectCell(7, 'blocker');
  if (!cell) return 'no blocker cell found';
  activateCell(w, cell);
  const key = objectCellKey(cell.cx, cell.cy);
  const b = w.objects.blockers.find((x) => x.cellKey === key);
  if (!b) return 'blocker did not activate';
  const min = b.r + w.hero.radius;
  w.px = b.x - min - 80;
  w.py = b.y;
  for (let s = 0; s < 120; s++) {
    w.step({ mx: 1, my: 0 });
    w.clearEvents();
  }
  const d = Math.hypot(w.px - b.x, w.py - b.y);
  return d >= min - 1e-6 ? null : `ended ${d.toFixed(2)} from the blocker, need ≥ ${min}`;
}

function blockerEnemy(): string | null {
  const w = make(7);
  w.weaponsEnabled = false;
  const cell = findObjectCell(7, 'blocker');
  if (!cell) return 'no blocker cell found';
  activateCell(w, cell);
  const key = objectCellKey(cell.cx, cell.cy);
  const b = w.objects.blockers.find((x) => x.cellKey === key);
  if (!b) return 'blocker did not activate';
  w.px = b.x - 80;
  w.py = b.y;
  const imp = w.spawnEnemy(0, 100, b.x + 80, b.y);
  if (imp < 0) return 'imp did not spawn';
  let reached = false;
  for (let s = 0; s < 360; s++) {
    w.step(STILL);
    w.clearEvents();
    if (!w.ealive[imp]) return `imp died at step ${s}`;
    for (const other of w.objects.blockers) {
      const d = Math.hypot(w.ex[imp] - other.x, w.ey[imp] - other.y);
      if (d < other.r + w.erad[imp] - 1e-4) return `imp entered a blocker at step ${s} (${d.toFixed(2)} < ${(other.r + w.erad[imp]).toFixed(2)})`;
    }
    if (Math.hypot(w.ex[imp] - w.px, w.ey[imp] - w.py) <= 60) reached = true;
  }
  return reached ? null : 'imp did not reach within 60 of the player within 6 s';
}

function blockerShot(): string | null {
  const w = make(7);
  w.weaponsEnabled = false;
  const cell = findObjectCell(7, 'blocker');
  if (!cell) return 'no blocker cell found';
  activateCell(w, cell);
  const key = objectCellKey(cell.cx, cell.cy);
  const b = w.objects.blockers.find((x) => x.cellKey === key);
  if (!b) return 'blocker did not activate';
  w.px = b.x;
  w.py = b.y + 200;
  const shot = w.spawnEnemyShot(b.x - 100, b.y, 140, 0, 8, 4);
  if (shot < 0) return 'shot did not spawn';
  for (let s = 0; s < 60; s++) {
    w.step(STILL);
    w.clearEvents();
    if (!w.salive[shot]) return null;
  }
  return 'shot survived flying through a blocker';
}

function formations(): string | null {
  const seed = 7;
  const counts = new Set<number>();
  const shapes = new Set<string>();
  let blockers = 0;
  for (let ring = 0; ring < 40 && blockers < 400; ring++) {
    for (let cy = -ring; cy <= ring && blockers < 400; cy++) {
      for (let cx = -ring; cx <= ring && blockers < 400; cx++) {
        if (Math.max(Math.abs(cx), Math.abs(cy)) !== ring) continue;
        if (objectKindAt(seed, cx, cy) !== 'blocker') continue;
        blockers++;
        const f = formationAt(seed, cx, cy);
        counts.add(f.pieces.length);
        shapes.add(f.shape);
        for (let a = 0; a < f.pieces.length; a++) {
          const pa = f.pieces[a];
          if (Math.hypot(pa.x - f.anchorX, pa.y - f.anchorY) > FORMATION_EXTENT) {
            return `cell ${cx},${cy} piece ${a} is outside FORMATION_EXTENT`;
          }
          if (Math.hypot(pa.x, pa.y) < 200) return `cell ${cx},${cy} piece ${a} is within 200 of the origin`;
          for (let b = a + 1; b < f.pieces.length; b++) {
            const pb = f.pieces[b];
            const d = Math.hypot(pa.x - pb.x, pa.y - pb.y);
            if (d < pa.r + pb.r + 20 - 1e-6) {
              return `cell ${cx},${cy} pieces ${a}/${b} are ${d.toFixed(2)} apart, need ≥ ${(pa.r + pb.r + 20).toFixed(2)}`;
            }
          }
        }
      }
    }
  }
  if (blockers < 400) return `only ${blockers} blocker cells found`;
  for (let n = 1; n <= 10; n++) if (!counts.has(n)) return `no formation with ${n} piece(s) among 400 blocker cells`;
  if (!shapes.has('line')) return 'no line formation among 400 blocker cells';
  if (!shapes.has('ring')) return 'no ring formation among 400 blocker cells';
  return null;
}

function shrineBuff(): string | null {
  const w = make(7);
  w.weaponsEnabled = false;
  const cell = findObjectCell(7, 'shrine');
  if (!cell) return 'no shrine cell found';
  activateCell(w, cell);
  const key = objectCellKey(cell.cx, cell.cy);
  const shrine = w.objects.shrines.find((s) => s.cellKey === key);
  if (!shrine) return 'shrine did not activate';
  const kind = shrineKindAt(7, cell.cx, cell.cy);
  const stat = kind === 'fury' ? 'damageMul' : kind === 'haste' ? 'cooldownMul' : 'speedMul';
  const factor = kind === 'fury' ? SHRINE.buffs.fury : kind === 'haste' ? SHRINE.buffs.haste : SHRINE.buffs.swift;
  const original = w.stats[stat];
  w.px = shrine.x;
  w.py = shrine.y;
  for (let s = 0; s < 182; s++) {
    w.step(STILL);
    w.clearEvents();
  }
  if (w.shrineBuff !== kind) return `buff is ${w.shrineBuff}, expected ${kind}`;
  if (Math.abs(w.stats[stat] - original * factor) > 1e-9) {
    return `${stat} is ${w.stats[stat]}, expected ${original * factor}`;
  }
  for (let s = 0; s < 1810; s++) {
    w.step(STILL);
    w.clearEvents();
  }
  if (w.shrineBuff !== null) return `buff still active after 30 s`;
  if (Math.abs(w.stats[stat] - original) > 1e-9) return `${stat} is ${w.stats[stat]} after expiry, expected ${original}`;
  return null;
}

function ventPlacement(): string | null {
  const seed = 7;
  const ashen = realmById('ashen-reach');
  const cell = findObjectCell(seed, 'vent', 20, ashen.objectWeights);
  if (!cell) return 'no lava-vent cell in the Ashen Reach';
  for (const id of ['whisperwood', 'frostveil']) {
    const realm = realmById(id);
    for (let ring = 0; ring <= 20; ring++) {
      for (let cy = -ring; cy <= ring; cy++) {
        for (let cx = -ring; cx <= ring; cx++) {
          if (Math.max(Math.abs(cx), Math.abs(cy)) !== ring) continue;
          if (objectKindAt(seed, cx, cy, realm.objectWeights) === 'vent') return `${id} placed a vent at ${cx},${cy}`;
        }
      }
    }
  }
  return null;
}

function ventCycle(): string | null {
  const w = new World(1, 'pyromancer', [], 'ashen-reach');
  w.directorEnabled = false;
  w.weaponsEnabled = false;
  w.invulnerable = false;
  w.hp = 1000;
  const cell = findObjectCell(1, 'vent', 20, w.realm.objectWeights);
  if (!cell) return 'no lava-vent cell in the Ashen Reach';
  activateCell(w, cell);
  const key = objectCellKey(cell.cx, cell.cy);
  const vent = w.objects.vents.find((v) => v.cellKey === key);
  if (!vent) return 'lava vent did not activate';
  // Stand just inside the circle (but away from contact) with a hound pinned on the centre.
  w.px = vent.x + 55;
  w.py = vent.y;
  const type = ENEMIES.findIndex((e) => e.id === 'ash-hound');
  const imp = w.spawnEnemy(type, 1, vent.x, vent.y);
  if (imp < 0) return 'hound did not spawn';
  w.ehp[imp] = 10000;
  w.emaxHp[imp] = 10000;
  let sawTelegraph = false;
  let playerHit = false;
  let enemyHit = false;
  let hp = w.hp;
  let ehp = w.ehp[imp];
  const limit = Math.round((VENT.period + VENT.telegraph + 1) * 60);
  for (let s = 0; s < limit && !(playerHit && enemyHit); s++) {
    // Pin the hound on the vent; it is melee-only and the player is outside contact range.
    w.ex[imp] = vent.x;
    w.ey[imp] = vent.y;
    w.step(STILL);
    for (const h of w.hazards) if (h.alive && h.vent && h.telegraph > 0) sawTelegraph = true;
    if (w.hp < hp - 1e-6) {
      hp = w.hp;
      if (w.lastHurtBy === 'hazard') playerHit = true;
    }
    if (w.ehp[imp] < ehp - 1e-6) {
      ehp = w.ehp[imp];
      enemyHit = true;
    }
    w.clearEvents();
  }
  if (!sawTelegraph) return 'vent never showed a live telegraphed circle';
  if (!playerHit) return 'vent eruption never damaged the player standing on it';
  if (!enemyHit) return 'vent eruption never damaged the hound standing on it';
  return null;
}

function realmShrines(): string | null {
  const files = REALMS.map((realm) => realm.shrine);
  if (files.some((file) => !file)) return `a realm has no shrine file: ${JSON.stringify(files)}`;
  if (new Set(files).size !== files.length) return `shrine files repeat: ${JSON.stringify(files)}`;
  if (realmById('ashen-reach').shrine !== 'assets/objects/shrine-ashen.webp') {
    return `Ashen shrine is ${realmById('ashen-reach').shrine}`;
  }
  if (realmById('whisperwood').shrine !== 'assets/objects/shrine-wood.webp') {
    return `Whisperwood shrine is ${realmById('whisperwood').shrine}`;
  }
  if (realmById('frostveil').shrine !== 'assets/objects/shrine.webp') {
    return `Frostveil shrine is ${realmById('frostveil').shrine}`;
  }
  return null;
}

function realms(): string | null {
  if (realmById('nope').id !== 'ashen-reach') return `unknown realm id fell back to ${realmById('nope').id}`;

  const implicit = new World(1);
  const explicit = new World(1, 'pyromancer', [], 'ashen-reach');
  for (let s = 0; s < 600; s++) {
    for (const w of [implicit, explicit]) {
      if (w.state === 'levelup') w.choose(botPick(w));
      else if (w.state === 'chest') chestPick(w);
      w.clearEvents();
    }
    implicit.step(BOTS.skilled(implicit));
    explicit.step(BOTS.skilled(explicit));
  }
  if (implicit.kills !== explicit.kills || implicit.level !== explicit.level || implicit.px !== explicit.px || implicit.py !== explicit.py) {
    return `default realm run differs from explicit ashen-reach (kills ${implicit.kills}/${explicit.kills}, level ${implicit.level}/${explicit.level})`;
  }

  const gated: RealmDef = { ...REALMS[0], id: 'gated-test', unlockedBy: 'ashen-reach' };
  if (isRealmUnlocked(gated, [])) return 'a gated realm is open with nothing cleared';
  if (!isRealmUnlocked(gated, ['ashen-reach'])) return 'a gated realm stayed locked after its prerequisite was cleared';
  if (!isRealmUnlocked(REALMS[0], [])) return 'the always-open first realm is locked';
  return null;
}


function rooter(): string | null {
  const w = new World(1, 'pyromancer', [], 'whisperwood');
  w.directorEnabled = false;
  w.weaponsEnabled = false;
  w.invulnerable = false;
  w.hp = 1000;
  const type = ENEMIES.findIndex((e) => e.id === 'hollow-treant');
  if (type < 0) return 'no hollow-treant enemy';
  const i = w.spawnEnemy(type, 1, w.px + 300, w.py);
  if (i < 0) return 'treant did not spawn';
  let placed: Hazard | null = null;
  const limit = Math.round((ROOTER.firstMax + 0.1) * 60);
  for (let s = 0; s < limit; s++) {
    w.step(STILL);
    for (const h of w.hazards) {
      if (h.alive && h.kind === 'circle' && h.damage === ROOTER.damage) {
        placed = h;
        break;
      }
    }
    w.clearEvents();
    if (placed) break;
  }
  if (!placed) return `no rooter hazard within ${ROOTER.firstMax + 0.1} s`;
  const d = Math.hypot(placed.x - w.px, placed.y - w.py);
  if (d > 1e-6) return `rooter hazard landed ${d.toFixed(2)} from the player`;
  const before = w.damageTaken;
  for (let s = 0; s < Math.ceil((ROOTER.telegraph + 0.1) * 60); s++) w.step(STILL);
  const dealt = w.damageTaken - before;
  const expected = ROOTER.damage * TUNING.enemyDamageMul * w.damageTakenMul;
  if (Math.abs(dealt - expected) > 1e-6) return `rooter dealt ${dealt.toFixed(2)}, expected ${expected.toFixed(2)}`;
  return w.lastHurtBy === 'hazard' ? null : `lastHurtBy was ${w.lastHurtBy}`;
}

function lineHazard(): string | null {
  const expected = 22 * TUNING.enemyDamageMul;
  const run = (inside: boolean): { w: World; dealt: number } => {
    const w = make(1, false);
    w.weaponsEnabled = false;
    w.hp = 100;
    w.px = 200;
    w.py = inside ? 0 : 100;
    w.addLineHazard(100, 0, 0, 200, 40, 0.2, 22);
    for (let s = 0; s < 30; s++) w.step(STILL);
    return { w, dealt: w.damageTaken };
  };
  const hit = run(true);
  const miss = run(false);
  if (Math.abs(hit.dealt - expected) > 1e-6) return `inside line took ${hit.dealt.toFixed(2)}, expected ${expected.toFixed(2)}`;
  if (hit.w.lastHurtBy !== 'hazard') return `inside line lastHurtBy was ${hit.w.lastHurtBy}`;
  if (miss.dealt !== 0) return `outside line took ${miss.dealt.toFixed(2)}`;
  return null;
}

function thicketSlow(): string | null {
  const w = new World(3, 'pyromancer', [], 'whisperwood');
  w.directorEnabled = false;
  w.weaponsEnabled = false;
  let cell: CellAt | null = null;
  for (let ring = 0; ring <= 20 && !cell; ring++) {
    for (let cy = -ring; cy <= ring && !cell; cy++) {
      for (let cx = -ring; cx <= ring; cx++) {
        if (Math.max(Math.abs(cx), Math.abs(cy)) !== ring) continue;
        if (objectKindAt(3, cx, cy, w.realm.objectWeights) === 'thicket') {
          cell = { cx, cy };
          break;
        }
      }
    }
  }
  if (!cell) return 'no thicket cell found';
  activateCell(w, cell);
  const key = objectCellKey(cell.cx, cell.cy);
  const thicket = w.objects.thickets.find((t) => t.cellKey === key);
  if (!thicket) return 'thicket did not activate';
  // Isolate the walk from landmarks and shrines in neighbouring cells.
  w.objects.blockers.length = 0;
  w.px = thicket.x - (THICKET.radius - 1);
  w.py = thicket.y;
  const start = w.px;
  for (let s = 0; s < 60; s++) {
    w.step({ mx: 1, my: 0 });
    w.clearEvents();
  }
  const moved = w.px - start;
  const expected = w.hero.speed * w.stats.speedMul * TUNING.thicketSlow;
  if (Math.abs(moved - expected) > expected * 0.02) {
    return `moved ${moved.toFixed(2)} in 1 s, expected ${expected.toFixed(2)} ± 2%`;
  }
  return null;
}

function paleStag(): string | null {
  const w = new World(1, 'pyromancer', [], 'whisperwood');
  w.directorEnabled = false;
  w.weaponsEnabled = false;
  w.invulnerable = true;
  const i = spawnBoss(w, 150, 0);
  if (i < 0) return 'stag did not spawn';
  const kinds = new Set<string>();
  for (let s = 0; s < 600; s++) {
    w.step(STILL);
    kinds.add(w.bossKind);
    w.clearEvents();
  }
  if (!kinds.has('rush')) return 'no Antler Rush within 10 s';
  if (!kinds.has('stampede')) return 'no Moonlit Stampede within 10 s';

  const max = w.emaxHp[i];
  w.ehp[i] = max * 0.49;
  const below = w.ehp[i];
  let graceBanner = false;
  w.step(STILL);
  for (const banner of w.events.banners) if (banner === 'The Pale Stag shimmers') graceBanner = true;
  w.clearEvents();
  if (!graceBanner) return 'Moonlit Grace banner did not fire below 50%';
  const healed = w.ehp[i] - below;
  if (Math.abs(healed - max * 0.1) > 1e-3) return `Moonlit Grace healed ${healed.toFixed(1)}, expected ${(max * 0.1).toFixed(1)}`;
  if (w.bossSpeedMul !== 1.5) return `Moonlit Grace speed is ${w.bossSpeedMul}, expected 1.5`;

  w.ehp[i] = max * 0.49;
  const again = w.ehp[i];
  let secondBanner = false;
  w.step(STILL);
  for (const banner of w.events.banners) if (banner === 'The Pale Stag shimmers') secondBanner = true;
  w.clearEvents();
  if (secondBanner) return 'Moonlit Grace fired twice';
  if (w.ehp[i] - again > 1e-6) return 'Moonlit Grace healed twice';
  return null;
}

function whisperwoodRun(): string | null {
  const w = new World(1, 'pyromancer', [], 'whisperwood');
  w.invulnerable = true;
  let sawBoss = false;
  const steps = 660 * 60;
  for (let s = 0; s < steps; s++) {
    if (w.state === 'chest') chestPick(w);
    while (w.state === 'levelup') w.choose(botPick(w));
    if (w.state === 'dead' || w.state === 'won') break;
    w.step(BOTS.skilled(w));
    if (w.bossSlot >= 0) sawBoss = true;
    for (const banner of w.events.banners) if (banner === w.realm.bossBanner) sawBoss = true;
    if (!Number.isFinite(w.px) || !Number.isFinite(w.py) || !Number.isFinite(w.hp) || !Number.isFinite(w.time)) {
      return `non-finite state at t=${w.time}`;
    }
    w.clearEvents();
  }
  if (!sawBoss) return `boss never spawned (t=${w.time.toFixed(1)}, state ${w.state})`;
  return null;
}


function frostveilRealm(): string | null {
  const realm = realmById('frostveil');
  if (realm.id !== 'frostveil') return 'frostveil realm missing';
  if (realm.name !== 'The Frostveil') return `name is ${realm.name}`;
  if (realm.subtitle !== 'Nothing here thaws') return `subtitle is ${realm.subtitle}`;
  if (realm.ground !== 'assets/realms/frost-ground.webp') return `ground is ${realm.ground}`;
  if (realm.colors.ground !== '#070b12' || realm.colors.groundLit !== '#1d2c40' || realm.colors.accent !== '#9fe6ff') {
    return `colours are ${JSON.stringify(realm.colors)}`;
  }
  if (realm.music !== 'frost') return `music is ${realm.music}`;
  if (realm.unlockedBy !== 'whisperwood') return `unlockedBy is ${realm.unlockedBy}`;
  if (realm.bossBanner !== "The Winter's Herald descends") return `boss banner is ${realm.bossBanner}`;
  if (ENEMIES[realm.bossType].id !== 'winters-herald') return `boss is ${ENEMIES[realm.bossType].id}`;
  const ids = realm.enemies.map((t) => ENEMIES[t].id).join(',');
  if (ids !== 'rime-imp,rime-wolf,frost-wraith,ice-golem,frost-bomber') return `enemy columns are ${ids}`;
  if (realm.objectWeights.blocker !== 0.35 || realm.objectWeights.ice !== 0.35 || realm.objectWeights.shrine !== 0.3) {
    return `object weights are ${JSON.stringify(realm.objectWeights)}`;
  }
  if (realm.districtThemes.map((d) => d.id).join(',') !== 'glacier,shrine-field') return 'district themes are wrong';
  if (isRealmUnlocked(realm, [])) return 'the Frostveil is open with nothing cleared';
  if (isRealmUnlocked(realm, ['ashen-reach'])) return 'the Frostveil is open after only the Ashen Reach';
  if (!isRealmUnlocked(realm, ['ashen-reach', 'whisperwood'])) return 'the Frostveil stays locked after the Whisperwood';
  return null;
}

function blackIce(): string | null {
  const w = new World(3, 'pyromancer', [], 'frostveil');
  w.directorEnabled = false;
  w.weaponsEnabled = false;
  w.invulnerable = true;
  const cell = findObjectCell(3, 'ice', 20, w.realm.objectWeights);
  if (!cell) return 'no black-ice cell found';
  activateCell(w, cell);
  const key = objectCellKey(cell.cx, cell.cy);
  const ice = w.objects.ices.find((p) => p.cellKey === key);
  if (!ice) return 'black ice did not activate';
  // Isolate the patch: no landmarks and no other ice cells in play.
  w.objects.blockers.length = 0;
  w.objects.ices.length = 0;
  w.objects.ices.push(ice);

  // Terminal speed on the ice is faster than the hero's normal speed.
  w.px = ice.x;
  w.py = ice.y;
  w.pvx = 0;
  w.pvy = 0;
  for (let s = 0; s < 60; s++) {
    w.px = ice.x;
    w.py = ice.y;
    w.step({ mx: 1, my: 0 });
    w.clearEvents();
  }
  const normal = w.hero.speed * w.stats.speedMul;
  const icySpeed = Math.abs(w.pvx);
  if (icySpeed <= normal * 1.1) return `icy speed ${icySpeed.toFixed(2)} is not clearly above ${normal.toFixed(2)}`;

  // Turning from full right to full left eases: one step still carries rightward momentum.
  w.pvx = normal * TUNING.iceSpeedMul;
  w.pvy = 0;
  w.px = ice.x;
  w.py = ice.y;
  w.step({ mx: -1, my: 0 });
  if (w.pvx <= 0) return `turn was instant (pvx ${w.pvx.toFixed(2)} after one step)`;
  w.clearEvents();

  // An enemy standing on ice moves faster than the same enemy off it.
  w.px = ice.x - 400;
  w.py = ice.y;
  w.pvx = 0;
  w.pvy = 0;
  const off = w.spawnEnemy(16, 1, ice.x + 400, ice.y);
  const on = w.spawnEnemy(16, 1, ice.x, ice.y);
  if (off < 0 || on < 0) return 'rime wolves did not spawn';
  const offStart = w.ex[off];
  const onStart = w.ex[on];
  w.step(STILL);
  const offMoved = offStart - w.ex[off];
  const onMoved = onStart - w.ex[on];
  if (!(onMoved > offMoved * 1.15)) return `ice moved ${onMoved.toFixed(2)}, off-ice ${offMoved.toFixed(2)}`;
  return null;
}

function chill(): string | null {
  const w = new World(4, 'pyromancer', [], 'frostveil');
  w.directorEnabled = false;
  w.weaponsEnabled = false;
  w.invulnerable = false;
  w.hp = 1000;
  const i = w.spawnEnemy(FROST_WRAITH_TYPE, 1, w.px + 300, w.py);
  if (i < 0) return 'frost wraith did not spawn';
  w.ecastCd[i] = 0;
  let hit = false;
  for (let s = 0; s < 600 && !hit; s++) {
    w.step(STILL);
    if (w.chillTimer > 0) hit = true;
    w.clearEvents();
  }
  if (!hit) return 'a wraith fan never chilled the player';
  if (w.chillTimer < CHILL.time - 0.1) return `chill is ${w.chillTimer.toFixed(2)} s, expected ${CHILL.time}`;
  // The chill slows movement by the advertised fraction.
  w.damageEnemy(i, 1e9, 0, 0, 'bolt');
  w.px = 0;
  w.py = 0;
  w.chillTimer = CHILL.time;
  w.step({ mx: 1, my: 0 });
  const expected = w.hero.speed * w.stats.speedMul * (1 - CHILL.slow);
  if (Math.abs(w.pvx - expected) > 1e-6) return `chilled speed ${w.pvx.toFixed(2)}, expected ${expected.toFixed(2)}`;
  // Refreshing, not stacking: it expires 1.5 s after the last application.
  w.px = 10000;
  for (let s = 0; s < Math.ceil((CHILL.time + 0.1) * 60); s++) w.step(STILL);
  if (w.chillTimer !== 0) return `chill still ${w.chillTimer.toFixed(2)} s after ${CHILL.time + 0.1} s`;
  return null;
}

function shatter(): string | null {
  const w = new World(5, 'pyromancer', [], 'frostveil');
  w.directorEnabled = false;
  w.weaponsEnabled = false;
  w.invulnerable = true;
  const i = w.spawnEnemy(ICE_GOLEM_TYPE, 1, w.px + 300, w.py);
  if (i < 0) return 'ice golem did not spawn';
  w.damageEnemy(i, 1e9, 0, 0, 'bolt');
  w.clearEvents();
  let shots = 0;
  for (let k = 0; k < w.salive.length; k++) {
    if (!w.salive[k]) continue;
    shots++;
    const speed = Math.hypot(w.svx[k], w.svy[k]);
    if (Math.abs(speed - SHATTER.speed) > 1e-4) return `shatter shot speed ${speed.toFixed(2)}, expected ${SHATTER.speed}`;
    if (Math.abs(w.sdmg[k] - SHATTER.damage) > 1e-6) return `shatter shot damage ${w.sdmg[k]}, expected ${SHATTER.damage}`;
  }
  if (shots !== SHATTER.shots) return `golem death spawned ${shots} shots, expected ${SHATTER.shots}`;
  // The six shots point in six different directions (no overlapping ring).
  const dirs = new Set<number>();
  for (let k = 0; k < w.salive.length; k++) {
    if (!w.salive[k]) continue;
    dirs.add(Math.round(Math.atan2(w.svy[k], w.svx[k]) * 1e4));
  }
  if (dirs.size !== SHATTER.shots) return `shatter directions ${dirs.size}, expected ${SHATTER.shots}`;
  return null;
}

function herald(): string | null {
  const w = new World(6, 'pyromancer', [], 'frostveil');
  w.directorEnabled = false;
  w.weaponsEnabled = false;
  w.invulnerable = true;
  const i = spawnBoss(w, 150, 0);
  if (i < 0) return 'herald did not spawn';
  const seen = new Set<string>();
  const firstStep = new Map<string, number>();
  let lastKinds = '';
  let shotsBefore = 0;
  let tombHazards = 0;
  for (let s = 0; s < 900; s++) {
    w.step(STILL);
    const kinds = w.bossKind;
    if (kinds !== lastKinds) lastKinds = kinds;
    if (kinds !== 'blizzard' && kinds !== 'spikes' && kinds !== 'tomb') {
      shotsBefore += w.events.enemyShots;
      w.clearEvents();
      continue;
    }
    if (!seen.has(kinds)) {
      seen.add(kinds);
      firstStep.set(kinds, s);
      let telegraph = false;
      let damaging = 0;
      for (const h of w.hazards) {
        if (!h.alive || h.telegraph <= 0) continue;
        telegraph = true;
        if (h.damage > 0) damaging++;
      }
      if (!telegraph) return `${kinds} started with no live telegraph`;
      if ((kinds === 'spikes' || kinds === 'tomb') && damaging === 0) return `${kinds} telegraph does not threaten damage`;
    }
    if (kinds === 'blizzard') {
      const start = firstStep.get('blizzard') ?? s;
      if (w.events.enemyShots > 0 && shotsBefore === 0 && s - start < Math.floor(0.85 * 60)) {
        return `blizzard shots fired ${(s - start) / 60}s after the telegraph began`;
      }
    }
    if (kinds === 'tomb') {
      for (const h of w.hazards) {
        if (h.alive && h.kind === 'circle' && h.damage > 0 && h.telegraph > 0 && h.r === HERALD.tomb.radius) tombHazards++;
      }
    }
    shotsBefore += w.events.enemyShots;
    w.clearEvents();
  }
  for (const kind of ['blizzard', 'spikes', 'tomb']) if (!seen.has(kind)) return `no ${kind} attack in 15 s`;
  if (tombHazards === 0) return 'no Frozen Tomb circle telegraphs';
  // Long Night: below half health, cooldowns tighten and two frost wraiths join.
  w.ehp[i] = w.emaxHp[i] * 0.49;
  w.step(STILL);
  const wraiths = w.aliveList.filter((j) => ENEMIES[w.etype[j]].id === 'frost-wraith').length;
  const banner = w.events.banners.includes('The Long Night deepens');
  w.clearEvents();
  if (!w.bossNightDone || !banner) return 'Long Night did not trigger below 50%';
  if (wraiths < 2) return `Long Night summoned ${wraiths} wraiths, expected 2`;
  return null;
}

function frostveilRun(): string | null {
  const w = new World(1, 'pyromancer', [], 'frostveil');
  w.invulnerable = true;
  let sawBoss = false;
  const steps = 12 * 60 * 60;
  for (let s = 0; s < steps; s++) {
    if (w.state === 'chest') chestPick(w);
    while (w.state === 'levelup') w.choose(pickBy('focused', w));
    if (w.state === 'dead' || w.state === 'won') break;
    w.step(BOTS.skilled(w));
    if (w.bossSlot >= 0) sawBoss = true;
    for (const banner of w.events.banners) if (banner === w.realm.bossBanner) sawBoss = true;
    if (!Number.isFinite(w.px) || !Number.isFinite(w.py) || !Number.isFinite(w.hp) || !Number.isFinite(w.time)) {
      return `non-finite state at t=${w.time}`;
    }
    w.clearEvents();
  }
  if (!sawBoss) return `Herald never spawned (t=${w.time.toFixed(1)}, state ${w.state})`;
  if (w.state !== 'won') return `Herald not killed in 12 min (t=${w.time.toFixed(1)}, state ${w.state})`;
  return null;
}

function devTools(): string | null {
  const w = make();
  const level0 = w.level;
  const pending0 = w.pendingLevels;
  const ranks0 = JSON.stringify(w.ranks);
  w.devGrantLevels(5);
  if (w.level !== level0 + 5) return `devGrantLevels(5) left level at ${w.level}, expected ${level0 + 5}`;
  if (w.pendingLevels !== pending0 + 5) {
    return `devGrantLevels(5) left ${w.pendingLevels} pending levels, expected ${pending0 + 5}`;
  }
  if (JSON.stringify(w.ranks) !== ranks0) return 'devGrantLevels changed upgrade ranks';
  w.devSummonBoss();
  if (w.bossSlot < 0 || w.ealive[w.bossSlot] !== 1) return 'devSummonBoss did not spawn a live boss';
  if (JSON.stringify(w.ranks) !== ranks0) return 'devSummonBoss changed upgrade ranks';
  return null;
}

/** The warning bell is for bosses alone, and the slam for rare attacks: three times an everyday attack rang all run long. */
function warningBell(): string | null {
  for (const realm of REALMS) {
    const w = new World(5, 'pyromancer', [], realm.id);
    w.invulnerable = true;
    let bells = 0;
    let slams = 0;
    while (w.time < 590) {
      if (w.state === 'chest') chestPick(w);
      else if (w.state === 'levelup') w.choose(pickBy('focused', w));
      w.step(BOTS.skilled(w));
      if (w.events.telegraphs > 0) bells++;
      if (w.events.hazardHits.length / 3 > w.events.quietHits) slams++;
      w.clearEvents();
    }
    if (bells > 0 || slams > 40) return `${realm.id} rings the bell ${bells} times and slams ${slams} times before the boss`;
  }
  return null;
}

const SCENARIOS: [string, () => string | null][] = [  ['chain', chain],
  ['orbit', orbit],
  ['nova', nova],
  ['burn', burn],
  ['pyre', pyre],
  ['splinter', splinter],
  ['resonance', resonance],
  ['director', director],
  ['boss-telegraph', bossTelegraph],
  ['boss-win', bossWin],
  ['imp-spit', impSpit],
  ['lance', lance],
  ['lance-once', lanceOnce],
  ['bell', bell],
  ['echo', echo],
  ['cinderfall', cinderfall],
  ['last-rite', lastRite],
  ['dawn-lance', dawnLance],
  ['big-target', bigTarget],
  ['elite-hp', eliteHp],
  ['dash-move', dashMove],
  ['dash-invuln', dashInvuln],
  ['dash-cooldown', dashCooldown],
  ['dash-charges', dashCharges],
  ['charger', charger],
  ['caster', caster],
  ['bomber', bomber],
  ['crawler', crawler],
  ['clot', clot],
  ['affix-hasted', affixHasted],
  ['affix-trail', affixTrail],
  ['affix-warding', affixWarding],
  ['affix-nova', affixNova],
  ['reroll', reroll],
  ['banish', banish],
  ['skip', skip],
  ['chest-reroll', chestReroll],
  ['chest-choice', chestChoice],
  ['relic-policy', relicPolicy],
  ['glass-ember', glassEmber],
  ['hollow-crown', hollowCrown],
  ['wick-of-haste', wickOfHaste],
  ['martyrs-bell', martyrsBell],
  ['thorned-crown', thornedCrown],
  ['pact-embers', pactEmbers],
  ['pact-haste', pactHaste],
  ['pact-teeth', pactTeeth],
  ['pact-ash', pactAsh],
  ['pact-boons', pactBoonChecks],
  ['shade-arc', shadeArc],
  ['umbral-step', umbralStep],
  ['shadowblade-heal', shadowbladeHeal],
  ['afterimage', afterimage],
  ['crescent', crescent],
  ['eclipse', eclipse],
  ['umbral-scale', umbralScale],
  ['shadowblade-bans', shadowbladeBans],
  ['cleave', cleave],
  ['cleave-slam', cleaveSlam],
  ['sun-ward-block', sunWardBlock],
  ['sun-ward-reflect', sunWardReflect],
  ['sun-bastion', sunBastion],
  ['warden-bans', wardenBans],
  ['wrath', wrath],
  ['shield-charge', shieldCharge],
  ['thornguard', thornguard],
  ['warden-identity', wardenIdentity],
  ['kindling-heat', kindlingHeat],
  ['seeking-embers', seekingEmbers],
  ['cinder-brand', cinderBrand],
  ['sunfall', sunfall],
  ['hero-bans', heroBans],
  ['offer-weights', offerWeights],
  ['pyromancer-same', pyromancerSame],
  ['gem-merge', gemMerge],
  ['objects-place', objectsPlace],
  ['districts', districts],
  ['blocker-player', blockerPlayer],
  ['blocker-enemy', blockerEnemy],
  ['blocker-shot', blockerShot],
  ['formations', formations],
  ['shrine-buff', shrineBuff],
  ['vent-cycle', ventCycle],
  ['vent-placement', ventPlacement],
  ['realm-shrines', realmShrines],
  ['realms', realms],
  ['rooter', rooter],
  ['line-hazard', lineHazard],
  ['thicket-slow', thicketSlow],
  ['pale-stag', paleStag],
  ['whisperwood-run', whisperwoodRun],
  ['frostveil-realm', frostveilRealm],
  ['black-ice', blackIce],
  ['chill', chill],
  ['shatter', shatter],
  ['herald', herald],
  ['frostveil-run', frostveilRun],
  ['warning-bell', warningBell],
  ['dev-tools', devTools],
];

let failed = false;
for (const [name, fn] of SCENARIOS) {
  const detail = fn();
  if (detail) {
    console.log(`FAIL ${name}: ${detail}`);
    failed = true;
  } else {
    console.log(`ok   ${name}`);
  }
}
process.exit(failed ? 1 : 0);
