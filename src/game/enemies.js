// Enemy kinds and how a wave mixes them. Radii and offsets line up with the
// texture sizes built in src/art/textures.js so the physics circle always sits
// in the middle of the sprite: the drawn sprites are 42–80px frames, the
// actor-library sheets are 16px frames, so a sheet enemy carries a small
// source-pixel radius and a bigger scale (both are multiplied by ART_SCALE when
// the body is built).
//
// `behaviour` drives the AI in GameScene: 'chase' walks straight at the player,
// 'ranged' keeps its distance and fires orbs, 'boss' runs the boss AI picked by
// `variant`.

import { rand } from './daily.js';

export const ENEMY_TYPES = {
  // 史莱姆: the baseline blob. Slow, thick enough to take a couple of shots.
  grunt: {
    kind: 'grunt',
    texture: 'grunt',
    hp: 12,
    speed: 70,
    damage: 12,
    radius: 14,
    xp: 1,
    coins: 1,
    coinChance: 0.35,
    weaponChance: 0.03,
    color: 0xa884d0,
    behaviour: 'chase'
  },
  // 红蜘蛛: thin, fast and quick to flank.
  rusher: {
    kind: 'rusher',
    texture: 'rusher',
    hp: 7,
    speed: 138,
    damage: 9,
    radius: 13,
    scale: 0.85,
    xp: 2,
    coins: 1,
    coinChance: 0.35,
    weaponChance: 0.03,
    color: 0xff5a72,
    behaviour: 'chase'
  },
  // 蘑菇怪: thick and slow — a wall that walks, not a chase.
  mushroom: {
    kind: 'mushroom',
    texture: 'act-bear',
    hp: 58,
    speed: 46,
    damage: 16,
    radius: 6,
    scale: 2.9,
    shadow: 1.1,
    xp: 3,
    coins: 2,
    coinChance: 0.5,
    weaponChance: 0.06,
    color: 0xd9b36a,
    behaviour: 'chase'
  },
  // 蓝蝙蝠: the fastest of the early horde, flying straight at the player.
  sprinter: {
    kind: 'sprinter',
    texture: 'sprinter',
    hp: 8,
    speed: 200,
    damage: 7,
    radius: 12,
    scale: 0.85,
    xp: 2,
    coins: 1,
    coinChance: 0.3,
    weaponChance: 0.02,
    color: 0x8fd8ff,
    behaviour: 'chase'
  },
  // 灯笼妖: keeps its distance and spits a fireball.
  caster: {
    kind: 'caster',
    texture: 'caster',
    hp: 26,
    speed: 66,
    damage: 10,
    radius: 13,
    xp: 3,
    coins: 1,
    coinChance: 0.45,
    weaponChance: 0.05,
    color: 0xc9a6ff,
    behaviour: 'ranged',
    keepNear: 150,
    keepFar: 250,
    shootInterval: 1900,
    shotDamage: 11
  },
  // 蛇: slithers in a wide S-curve, so bullets keep slipping past it.
  snake: {
    kind: 'snake',
    texture: 'act-fishred',
    hp: 20,
    speed: 96,
    damage: 12,
    radius: 5,
    scale: 2.7,
    shadow: 0.9,
    weave: 0.85,
    xp: 2,
    coins: 1,
    coinChance: 0.4,
    weaponChance: 0.04,
    color: 0x7ad06a,
    behaviour: 'chase'
  },
  // 骷髅: falls, then stands back up two seconds later at half health.
  skull: {
    kind: 'skull',
    texture: 'act-skull',
    hp: 32,
    speed: 62,
    damage: 14,
    radius: 5,
    scale: 2.6,
    shadow: 1.0,
    revive: 1,
    xp: 3,
    coins: 2,
    coinChance: 0.5,
    weaponChance: 0.06,
    color: 0xf0ece0,
    behaviour: 'chase'
  },
  // 河童: plods along until the player comes close, then breaks into a run.
  kappa: {
    kind: 'kappa',
    texture: 'act-kappa',
    hp: 26,
    speed: 68,
    damage: 12,
    radius: 5,
    scale: 2.5,
    shadow: 0.95,
    nearSpeed: 1.7,
    nearRange: 150,
    xp: 2,
    coins: 1,
    coinChance: 0.45,
    weaponChance: 0.05,
    color: 0x7ad0a0,
    behaviour: 'chase'
  },
  // 幽灵: see-through, and every few seconds it fades clean out of reach.
  spirit: {
    kind: 'spirit',
    texture: 'act-spirit',
    hp: 24,
    speed: 76,
    damage: 11,
    radius: 5,
    scale: 2.6,
    shadow: 0.9,
    ghost: true,
    xp: 2,
    coins: 1,
    coinChance: 0.45,
    weaponChance: 0.05,
    color: 0xbfe9ff,
    behaviour: 'chase'
  },
  // 章鱼: stays back and spits ink that slows the player's feet.
  octopus: {
    kind: 'octopus',
    texture: 'act-octopus',
    hp: 30,
    speed: 58,
    damage: 8,
    radius: 6,
    scale: 2.6,
    shadow: 1.2,
    xp: 3,
    coins: 2,
    coinChance: 0.5,
    weaponChance: 0.06,
    color: 0xb48cff,
    behaviour: 'ranged',
    keepNear: 140,
    keepFar: 230,
    shootInterval: 2400,
    shotDamage: 7,
    ink: true
  },
  // 独眼怪: charges a beam with a warning line, then fires straight down it.
  eye: {
    kind: 'eye',
    texture: 'act-cyclope',
    hp: 34,
    speed: 58,
    damage: 9,
    radius: 6,
    scale: 2.6,
    shadow: 1.0,
    xp: 3,
    coins: 2,
    coinChance: 0.5,
    weaponChance: 0.06,
    color: 0xffd166,
    behaviour: 'ranged',
    keepNear: 150,
    keepFar: 260,
    shootInterval: 2600,
    shotDamage: 12,
    laser: true
  },
  // 红毛兽: thick, slow, and one touch is a chunk of the bar.
  brute: {
    kind: 'brute',
    texture: 'brute',
    hp: 52,
    speed: 56,
    damage: 24,
    radius: 15,
    scale: 1.35,
    xp: 6,
    coins: 2,
    coinChance: 0.8,
    weaponChance: 0.15,
    color: 0x8f1f33,
    behaviour: 'chase'
  },
  // 小龙: breathes a fan of fire orbs instead of a single shot.
  dragon: {
    kind: 'dragon',
    texture: 'act-dragon',
    hp: 42,
    speed: 62,
    damage: 10,
    radius: 6,
    scale: 2.9,
    shadow: 1.2,
    xp: 4,
    coins: 2,
    coinChance: 0.6,
    weaponChance: 0.1,
    color: 0xff9a3f,
    behaviour: 'ranged',
    keepNear: 130,
    keepFar: 220,
    shootInterval: 2400,
    shotDamage: 8,
    fanCount: 5,
    fanSpread: 1.1
  },
  // 独眼精英: a big elite that always leaves a box behind.
  elite: {
    kind: 'elite',
    texture: 'elite',
    hp: 85,
    speed: 56,
    damage: 28,
    radius: 17,
    scale: 1.7,
    xp: 4,
    gems: 3,
    coins: 4,
    coinChance: 1,
    weaponChance: 0.4,
    chestDrop: 1,
    color: 0xff3d8b,
    behaviour: 'chase',
    aura: 124,
    auraColor: 0xff3d8b
  },
  // 霸王龙: a wall of health on short legs, and every few seconds a stomp
  // shakes the whole arena.
  trex: {
    kind: 'trex',
    texture: 'act-trex',
    hp: 260,
    speed: 42,
    damage: 26,
    radius: 7,
    scale: 3.4,
    shadow: 1.8,
    stomp: true,
    xp: 10,
    gems: 2,
    coins: 4,
    coinChance: 1,
    weaponChance: 0.2,
    color: 0x8fae6a,
    behaviour: 'chase'
  },
  // 小史莱姆: what the giant slime splits into at half health.
  minislime: {
    kind: 'minislime',
    texture: 'act-axolot',
    hp: 14,
    speed: 96,
    damage: 8,
    radius: 5,
    scale: 2.1,
    shadow: 0.8,
    // 史莱姆: the axolotl sheet is flat and wide, so it is drawn a third
    // taller to sit plump rather than squashed.
    stretch: 1.35,
    xp: 2,
    gems: 1,
    coins: 1,
    coinChance: 0.5,
    weaponChance: 0.03,
    color: 0x7ad0ff,
    behaviour: 'chase'
  },
  // 宝鼠: tiny, very fast, and worth a fat purse to whoever catches it. It
  // never joins a wave — GameScene sends it out at a low chance — so it has no
  // place in the spawn table below.
  mouse: {
    kind: 'mouse',
    texture: 'mouse',
    hp: 8,
    speed: 250,
    damage: 5,
    radius: 11,
    scale: 0.7,
    xp: 1,
    gems: 1,
    coins: 6,
    coinChance: 1,
    weaponChance: 0,
    color: 0xf0a05a,
    behaviour: 'chase'
  },
  // Kept for the bestiary's boss page: the real stats live in the rosters below.
  boss: {
    kind: 'boss',
    texture: 'act-boss-demon',
    hp: 340,
    speed: 62,
    damage: 15,
    radius: 32,
    scale: 1.25,
    xp: 6,
    gems: 8,
    coins: 12,
    coinChance: 1,
    weaponChance: 1,
    color: 0xff3d6e,
    behaviour: 'boss',
    aura: 190,
    auraColor: 0xff3d6e,
    shotDamage: 9
  }
};

// The four bosses of the normal run, one every fifth wave: the frog that leaps
// and slams, the giant slime that splits in four, the red tengu that dives and
// fans its feathers, and the one-eyed demon that changes twice before it falls.
// Each has its own rhythm, so a boss wave always asks a different question.
export const BOSS_TYPES = [
  {
    key: 'frog',
    name: '巨蛙长老',
    variant: 'frog',
    texture: 'act-boss-frog',
    hp: 1150,
    speed: 58,
    damage: 9,
    radius: 7,
    scale: 4.4,
    shadow: 2.0,
    xp: 8,
    gems: 8,
    coins: 14,
    coinChance: 1,
    weaponChance: 1,
    color: 0x7dff8a,
    behaviour: 'boss',
    aura: 110,
    auraColor: 0x7dff8a,
    shotDamage: 6
  },
  {
    key: 'slime',
    name: '巨型史莱姆',
    variant: 'slime',
    texture: 'act-boss-slime',
    hp: 1100,
    speed: 42,
    damage: 8,
    radius: 7,
    scale: 4.6,
    shadow: 2.1,
    // 史莱姆: the same third taller, so the boss sits plump, not squashed.
    stretch: 1.35,
    xp: 8,
    gems: 8,
    coins: 14,
    coinChance: 1,
    weaponChance: 1,
    color: 0x6fd0ff,
    behaviour: 'boss',
    aura: 116,
    auraColor: 0x6fd0ff,
    shotDamage: 6,
    // 分裂: at half health it tears open into four small slimes.
    split: 0.5,
    splitType: 'minislime',
    splitCount: 4
  },
  {
    key: 'tengu',
    name: '红天狗',
    variant: 'tengu',
    texture: 'act-boss-tengu',
    hp: 1200,
    speed: 74,
    damage: 8,
    radius: 7,
    scale: 4.4,
    shadow: 2.0,
    xp: 8,
    gems: 8,
    coins: 14,
    coinChance: 1,
    weaponChance: 1,
    color: 0xff5a5a,
    behaviour: 'boss',
    aura: 110,
    auraColor: 0xff5a5a,
    shotDamage: 6
  },
  {
    key: 'demon',
    name: '独眼魔王',
    variant: 'demon',
    texture: 'act-boss-demon',
    hp: 1350,
    speed: 48,
    damage: 9,
    radius: 7,
    scale: 4.8,
    shadow: 2.2,
    xp: 10,
    gems: 10,
    coins: 18,
    coinChance: 1,
    weaponChance: 1,
    color: 0xb07bff,
    behaviour: 'boss',
    aura: 124,
    auraColor: 0xb07bff,
    shotDamage: 6
  }
];

// 无尽模式: every fifth wave past the end of the normal run brings back one of
// these in turn — a blue dragon, a red samurai, a giant spirit, a red gladiator
// and a frost giant — so the horde never repeats the same fight twice in a row.
export const ENDLESS_BOSSES = [
  {
    key: 'dragonblue',
    name: '蓝龙',
    variant: 'dragon',
    texture: 'act-boss-dragonblue',
    hp: 1300,
    speed: 54,
    damage: 9,
    radius: 7,
    scale: 4.6,
    shadow: 2.1,
    xp: 10,
    gems: 9,
    coins: 16,
    coinChance: 1,
    weaponChance: 1,
    color: 0x5aa8ff,
    behaviour: 'boss',
    aura: 116,
    auraColor: 0x5aa8ff,
    shotDamage: 6
  },
  {
    key: 'samurai',
    name: '赤武士大将',
    variant: 'charge',
    texture: 'act-boss-samurai',
    hp: 1200,
    speed: 64,
    damage: 9,
    radius: 7,
    scale: 4.6,
    shadow: 2.0,
    xp: 10,
    gems: 9,
    coins: 16,
    coinChance: 1,
    weaponChance: 1,
    color: 0xff5a5a,
    behaviour: 'boss',
    aura: 112,
    auraColor: 0xff5a5a,
    shotDamage: 6
  },
  {
    key: 'giantspirit',
    name: '巨大幽灵',
    variant: 'summon',
    texture: 'act-boss-spirit',
    hp: 1400,
    speed: 48,
    damage: 8,
    radius: 7,
    scale: 4.8,
    shadow: 2.1,
    xp: 10,
    gems: 9,
    coins: 16,
    coinChance: 1,
    weaponChance: 1,
    color: 0x63ffe0,
    behaviour: 'boss',
    aura: 120,
    auraColor: 0x63ffe0,
    shotDamage: 5
  },
  {
    key: 'gladiator',
    name: '赤鬼大将',
    variant: 'tengu',
    texture: 'act-boss-gladiator',
    hp: 1250,
    speed: 72,
    damage: 9,
    radius: 7,
    scale: 4.6,
    shadow: 2.0,
    xp: 10,
    gems: 9,
    coins: 16,
    coinChance: 1,
    weaponChance: 1,
    color: 0xff8a3f,
    behaviour: 'boss',
    aura: 112,
    auraColor: 0xff8a3f,
    shotDamage: 6
  },
  {
    key: 'frostgiant',
    name: '冰霜巨人',
    variant: 'frost',
    texture: 'act-boss-frost',
    hp: 1350,
    speed: 40,
    damage: 9,
    radius: 8,
    scale: 4.4,
    shadow: 2.2,
    xp: 10,
    gems: 9,
    coins: 16,
    coinChance: 1,
    weaponChance: 1,
    color: 0x9fe8ff,
    behaviour: 'boss',
    aura: 120,
    auraColor: 0x9fe8ff,
    shotDamage: 6
  }
];

/// Wave 20 is the last of the normal run: from 21 on the horde never stops.
export const ENDLESS_FROM = 20;

/// The boss standing in front of this wave: frog, giant slime, tengu and demon
/// through the normal run, and past wave twenty the endless five in turn,
/// starting with the blue dragon at wave twenty-five and the frost giant after
/// the red gladiator.
export function bossForWave(wave) {
  const w = Math.max(1, wave);
  const index = Math.max(0, Math.ceil(w / 5) - 1);

  if (w > ENDLESS_FROM) {
    const first = ENDLESS_FROM / 5;
    return ENDLESS_BOSSES[(index - first) % ENDLESS_BOSSES.length];
  }
  return BOSS_TYPES[index % BOSS_TYPES.length];
}

/// 首领返场: in the stretch between the first boss and the second, the wave-five
/// frog sometimes crawls back out of the floor as a big elite — smaller than a
/// real boss, tougher than the rank and file, and worth a fat purse of coins.
export function recallBossForWave(wave) {
  if (wave < 6 || wave > 10) return null;

  const source = BOSS_TYPES[0];
  return {
    key: 'recall-frog',
    name: '巨蛙·残影',
    texture: source.texture,
    hp: 260,
    speed: 78,
    damage: 6,
    radius: 6,
    scale: 2.9,
    shadow: 1.5,
    xp: 6,
    gems: 3,
    coins: 9,
    coinChance: 1,
    weaponChance: 0.3,
    color: source.color,
    behaviour: 'chase',
    aura: 118,
    auraColor: source.color
  };
}

/// Every fifth wave is a boss wave: one huge enemy ends the wave, and half of
/// the usual horde still trickles in beside it.
export function isBossWave(wave) {
  return wave % 5 === 0;
}

export function isEndlessWave(wave) {
  return wave > ENDLESS_FROM;
}

/// How long a wave lasts, in seconds: about thirty at the start, forty-five
/// through the middle and sixty in the late run. A boss wave has no clock —
/// it ends when the boss falls.
export function waveDuration(wave) {
  const w = Math.max(1, wave);
  if (w <= 5) return 30;
  if (w <= 10) return 45;
  return 60;
}

/// The whole curve in one place, so the late run cannot drift out of control:
/// health compounds up to wave 20, then keeps climbing more gently so an endless
/// run stays a mountain to climb rather than a brick wall.
///
/// The horde also thickens in step with the arsenal: a run that has grown from
/// three guns to five brings roughly half again the damage, so health rises to
/// match over the first few waves and settles there.
export function waveScaling(wave) {
  const w = Math.max(1, wave);
  const endless = Math.max(0, w - ENDLESS_FROM);
  const armsRace = 1 + 0.55 * Math.min(1, (w - 1) / 6);

  return {
    // 成长: blood and bite climb hard enough that wave four already demands
    // real footwork, and standing still in the late run is death.
    hp:
      armsRace *
      Math.pow(1.16, Math.min(w - 1, ENDLESS_FROM - 1)) *
      Math.pow(1.06, endless),
    speed: Math.min(2.2, 1 + (w - 1) * 0.042),
    damage: Math.min(2.8, 1 + (w - 1) * 0.105),
    count: Math.min(90, Math.round(24 * Math.pow(1.12, w - 1)))
  };
}

/// How often a spawn tick fires, how many it drops and how many may be alive.
/// One smooth curve for the whole run: the live ceiling grows by about 12% a
/// wave from ten bodies to seventy-two, and the number dropped per tick follows
/// that ceiling in a few steps rather than any single wave jumping. There is no
/// cliff at wave six any more — the horde thickens steadily instead.
export function waveSpawnPlan(wave) {
  const w = Math.max(1, wave);

  const growth = Math.pow(1.12, w - 1);
  const endless = Math.max(0, w - ENDLESS_FROM);
  // 时长: the wave lasts one and a half to three times as long as the old
  // twenty-second clock, so the horde grows by the same share and the longer
  // fight never turns into a poorer one.
  const timeScale = waveDuration(w) / 20;
  const baseCap = Math.min(72, Math.round(10 * growth)) + endless;
  const cap = Math.min(150, Math.round(baseCap * timeScale));

  // One body a tick at first, then two, three and more as the ceiling rises.
  const count = Math.max(1, Math.min(8, Math.ceil(cap / 20)));

  // The gap between ticks shortens a little each wave, so the ceiling is
  // actually reached instead of the wave ending half full.
  const delay = Math.max(700, Math.round(1750 - (w - 1) * 55));

  return { delay, count, cap };
}

/// 小怪减半: a boss wave brings the boss and half of the usual horde, dropped
/// at a slower tick so the boss stays the fight and the minions stay pressure.
export function bossSpawnPlan(wave) {
  const full = waveSpawnPlan(wave);

  return {
    delay: Math.min(2600, Math.round(full.delay * 1.7)),
    count: Math.max(1, Math.ceil(full.count * 0.5)),
    cap: Math.max(4, Math.round(full.cap * 0.5))
  };
}

/// Which kinds can show up, and how often, following the wave table in
/// docs/design-20-waves.md: one new kind climbs in almost every wave, and from
/// wave seventeen on the elite's share keeps rising while every kind mixes in.
function tableForWave(wave) {
  const table = [['grunt', 10]];

  if (wave >= 2) table.push(['rusher', wave >= 4 ? 6 : 4]);
  if (wave >= 3) table.push(['mushroom', 5]);
  if (wave >= 4) table.push(['sprinter', wave >= 8 ? 5 : 3]);
  if (wave >= 6) table.push(['caster', 3]);
  if (wave >= 7) table.push(['snake', 4]);
  if (wave >= 8) table.push(['skull', 4]);
  if (wave >= 9) table.push(['kappa', 4]);
  if (wave >= 11) table.push(['spirit', 4]);
  if (wave >= 12) table.push(['octopus', 3]);
  if (wave >= 13) table.push(['eye', 3]);
  if (wave >= 14) table.push(['brute', 4]);
  if (wave >= 16) table.push(['dragon', 3]);
  if (wave >= 17) {
    // 决战前夜: the elite's share climbs a step every other wave.
    const weight = wave >= 19 ? Math.min(8, 5 + Math.floor((wave - 19) / 2)) : 3;
    table.push(['elite', weight]);
  }
  if (wave >= 18) table.push(['trex', 1]);

  return table;
}

/// Picks an enemy kind for this wave, weighted by how deep in the run we are.
export function pickEnemyType(wave) {
  const table = tableForWave(wave);
  let total = 0;
  for (const entry of table) total += entry[1];

  let roll = rand() * total;
  for (const entry of table) {
    roll -= entry[1];
    if (roll <= 0) return entry[0];
  }
  return 'grunt';
}
