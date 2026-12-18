// Weapons. The player carries at most three at once and each one auto-fires on
// its own cooldown at the nearest enemy in its own range.
//
// Every gun belongs to a style — bullets, energy, explosives or blades — which
// shop items can boost, so a run drifts into an archetype instead of being a
// pile of unrelated numbers. 第三期: every gun also carries one of the six
// schools (`school`), an item-library icon (`icon`, loaded as `item-<key>`) and
// the fx-library projectile it throws (`projectile`, loaded as `proj-*`).
//
// Level-up cards raise the global damage / rate / range figures that every
// weapon scales from, so a weapon's numbers are always derived here rather than
// stored twice.

import { rarityBonus } from './rarities.js';
import { elementFor } from './elements.js';

export const WEAPON_SLOTS = 5;

// The figures a fresh run starts with. Every upgrade multiplies these, and the
// ratios are applied to each weapon's own base below.
export const BASE_STATS = {
  damage: 12,
  fireInterval: 460,
  projectiles: 1,
  range: 300,
  bulletSpeed: 480
};

export const WEAPONS = {
  blaster: {
    key: 'blaster',
    name: '手里剑',
    icon: 'Items-Equipment-Weapon-Shuriken2',
    style: 'bullet',
    school: 'blade',
    projectile: 'proj-shuriken',
    note: '基础 14 伤害，射速均衡的起手枪',
    color: 0x39e6cd,
    interval: 460,
    damage: 14,
    speed: 480,
    range: 300,
    count: 1,
    spread: 0.15,
    bodyRadius: 5,
    bodyOffset: 3
  },
  shotgun: {
    key: 'shotgun',
    name: '千本散射',
    icon: 'Items-Equipment-Weapon-Arrow2',
    style: 'bullet',
    school: 'blade',
    projectile: 'proj-kunai',
    note: '三连千本，每根 7 伤害，贴脸最痛',
    color: 0xffb038,
    interval: 820,
    damage: 7,
    speed: 430,
    range: 230,
    count: 3,
    spread: 0.3,
    bodyRadius: 4,
    bodyOffset: 4
  },
  piercer: {
    key: 'piercer',
    name: '穿心箭',
    icon: 'Items-Equipment-Weapon-Sword',
    style: 'energy',
    school: 'blade',
    projectile: 'proj-arrow',
    note: '单发 18 伤害，一箭穿透 2 个敌人',
    color: 0xc86bff,
    interval: 640,
    damage: 18,
    speed: 640,
    range: 360,
    count: 1,
    spread: 0.1,
    pierce: 2,
    bodyRadius: 5,
    bodyOffset: 3
  },
  smg: {
    key: 'smg',
    name: '连发苦无',
    icon: 'Items-Equipment-Weapon-Kunai',
    style: 'bullet',
    school: 'blade',
    projectile: 'proj-kunai',
    note: '0.18 秒一发的速射，单发 6 伤害',
    color: 0x8ef0b0,
    interval: 180,
    damage: 6,
    speed: 560,
    range: 250,
    count: 1,
    spread: 0.2,
    bodyRadius: 4,
    bodyOffset: 4
  },
  sniper: {
    key: 'sniper',
    name: '重型苦无',
    icon: 'Items-Projectile-Arrow',
    style: 'energy',
    school: 'blade',
    projectile: 'proj-bigkunai',
    note: '单发 55 伤害的远程狙击，还能穿 1 个敌人',
    color: 0x9fb3c4,
    interval: 1250,
    damage: 55,
    speed: 960,
    range: 470,
    count: 1,
    spread: 0,
    pierce: 1,
    bodyRadius: 7,
    bodyOffset: 5
  },
  laser: {
    key: 'laser',
    name: '气功波',
    icon: 'Items-Magic-WaterCanon',
    style: 'energy',
    school: 'summon',
    projectile: 'proj-energyball',
    color: 0x63ffe0,
    note: '单发 11 伤害的光波，连穿 3 个敌人',
    interval: 700,
    damage: 11,
    speed: 820,
    range: 380,
    count: 1,
    spread: 0.05,
    pierce: 3,
    bodyRadius: 6,
    bodyOffset: 6
  },
  rocket: {
    key: 'rocket',
    name: '爆裂弹',
    icon: 'Items-Projectile-Bomb',
    projectile: 'proj-canonball',
    color: 0xff7a1f,
    style: 'explosive',
    school: 'fire',
    note: '单发 34 伤害，落点炸开一片',
    interval: 1500,
    damage: 34,
    speed: 380,
    range: 400,
    count: 1,
    spread: 0,
    splash: 70,
    bodyRadius: 8,
    bodyOffset: 4
  },
  frost: {
    key: 'frost',
    name: '冰锥术',
    icon: 'Items-Resource-feather',
    projectile: 'proj-icespike',
    color: 0x9ce6ff,
    style: 'energy',
    school: 'ice',
    note: '单发 8 伤害，命中让敌人减速 45%',
    interval: 600,
    damage: 8,
    speed: 460,
    range: 300,
    count: 1,
    spread: 0.12,
    slow: 0.45,
    bodyRadius: 5,
    bodyOffset: 3
  },
  venom: {
    key: 'venom',
    name: '毒千本',
    icon: 'Items-Object-ScrollPlant',
    projectile: 'proj-plant',
    color: 0x7fe36b,
    style: 'bullet',
    school: 'poison',
    element: 'poison',
    note: '双发 5 伤害毒针，附带减速，每根针都叠一层中毒',
    interval: 420,
    damage: 5,
    speed: 520,
    range: 270,
    count: 2,
    spread: 0.35,
    slow: 0.25,
    bodyRadius: 5,
    bodyOffset: 3
  },
  disc: {
    key: 'disc',
    name: '回旋手里剑',
    icon: 'Items-Equipment-Ring-RingShurikenDark',
    projectile: 'proj-bigshuriken',
    color: 0xd9a8ff,
    style: 'blade',
    school: 'blade',
    behaviour: 'boomerang',
    note: '14 伤害的回旋镖，来回穿过 4 个敌人',
    interval: 900,
    damage: 14,
    speed: 560,
    range: 260,
    count: 1,
    spread: 0.9,
    pierce: 4,
    bodyRadius: 6,
    bodyOffset: 2
  },
  pan: {
    key: 'pan',
    name: '铁扇',
    icon: 'Items-Equipment-Weapon-MagicSword',
    projectile: null,
    color: 0xc9d6e2,
    style: 'blade',
    school: 'blade',
    behaviour: 'swing',
    note: '近身横扫 34 伤害，范围很宽，把敌人打飞并拖住脚步',
    interval: 720,
    damage: 34,
    speed: 0,
    range: 150,
    count: 1,
    spread: 0,
    bodyRadius: 5,
    bodyOffset: 3
  },
  knife: {
    key: 'knife',
    name: '飞苦无',
    icon: 'Items-Projectile-Kunai',
    projectile: 'proj-kunai',
    color: 0xe8f4ff,
    style: 'blade',
    school: 'blade',
    note: '飞苦无 8 伤害，能穿过 3 个敌人',
    interval: 330,
    damage: 8,
    speed: 780,
    range: 400,
    count: 1,
    spread: 0.05,
    pierce: 3,
    bodyRadius: 4,
    bodyOffset: 4
  },
  cactus: {
    key: 'cactus',
    name: '荆棘球',
    icon: 'Items-Projectile-Caltrop',
    projectile: null,
    color: 0x7fe36b,
    style: 'blade',
    school: 'poison',
    behaviour: 'cactus',
    note: '插在地上持续扎人，每次 14 伤害',
    interval: 3200,
    damage: 14,
    speed: 0,
    range: 60,
    count: 1,
    spread: 0,
    bodyRadius: 5,
    bodyOffset: 3
  },
  staff: {
    key: 'staff',
    name: '雷遁杖',
    icon: 'Items-Object-ScrollThunder',
    projectile: null,
    color: 0xffe066,
    style: 'energy',
    school: 'thunder',
    behaviour: 'smite',
    note: '每 2.2 秒随机劈 3 个敌人，每个 20 伤害',
    interval: 2200,
    damage: 20,
    speed: 0,
    range: 520,
    count: 3,
    spread: 0,
    bodyRadius: 5,
    bodyOffset: 3
  },
  mushroom: {
    key: 'mushroom',
    name: '毒蘑菇',
    icon: 'Items-Food-Nut',
    projectile: null,
    color: 0x9be564,
    style: 'bullet',
    school: 'poison',
    behaviour: 'puddle',
    element: 'poison',
    note: '脚边留一大滩毒液，踩上去每次掉 7 点血，并叠一层中毒',
    interval: 2200,
    damage: 7,
    speed: 0,
    range: 200,
    count: 1,
    spread: 0,
    bodyRadius: 5,
    bodyOffset: 3
  },

  // ---------------------------------------------------- late-run artillery
  void: {
    key: 'void',
    name: '旋风丸',
    icon: 'Items-Equipment-Book-BookWind',
    projectile: 'proj-bigenergyball',
    style: 'energy',
    school: 'summon',
    color: 0xb07bff,
    note: '一发 48 伤害，穿透 4 个敌人并炸开',
    interval: 1100,
    damage: 48,
    speed: 560,
    range: 430,
    count: 1,
    spread: 0,
    pierce: 4,
    splash: 40,
    bodyRadius: 7,
    bodyOffset: 4
  },
  plasma: {
    key: 'plasma',
    name: '气功散射',
    icon: 'Items-Projectile-Shuriken',
    projectile: 'proj-energyball',
    style: 'energy',
    school: 'summon',
    color: 0x63ffe0,
    note: '三股 26 伤害气功，各穿透 2 个敌人',
    interval: 900,
    damage: 26,
    speed: 700,
    range: 380,
    count: 3,
    spread: 0.22,
    pierce: 2,
    bodyRadius: 6,
    bodyOffset: 3
  },
  rail: {
    key: 'rail',
    name: '贯穿苦无',
    icon: 'Items-Equipment-Weapon-Sword2',
    projectile: 'proj-bigkunai',
    style: 'energy',
    school: 'blade',
    color: 0xe8f4ff,
    note: '一发 92 伤害，极慢但能穿透整条队伍',
    interval: 1600,
    damage: 92,
    speed: 1250,
    range: 560,
    count: 1,
    spread: 0,
    pierce: 6,
    bodyRadius: 8,
    bodyOffset: 4
  },
  storm: {
    key: 'storm',
    name: '雷火弹',
    icon: 'Items-Magic-Explosion',
    projectile: 'proj-fireball',
    style: 'explosive',
    school: 'fire',
    color: 0xffd166,
    note: '两发 38 伤害炮弹，落点炸开一片',
    interval: 1400,
    damage: 38,
    speed: 420,
    range: 430,
    count: 2,
    spread: 0.24,
    splash: 85,
    bodyRadius: 8,
    bodyOffset: 4
  },

  // 召唤流: a summon weapon. It never fires a bullet itself; it launches a
  // paper crane that homes at the nearest enemy and pops.
  plane: {
    key: 'plane',
    name: '起爆纸鹤',
    icon: 'Items-Object-Paper',
    projectile: null,
    style: 'explosive',
    school: 'fire',
    color: 0xffd166,
    behaviour: 'plane',
    build: 'summon',
    minRank: 2,
    note: '每 5 秒放出一只纸鹤，撞上敌人炸开一片',
    interval: 5000,
    damage: 26,
    speed: 0,
    range: 460,
    count: 1,
    spread: 0,
    splash: 64,
    bodyRadius: 5,
    bodyOffset: 3
  }
};

export const WEAPON_KEYS = Object.keys(WEAPONS);

// 初始武器: the six starters a run can open with — one for each school, so the
// first pick sets the school the shelf will lean towards.
export const STARTER_WEAPONS = ['blaster', 'rocket', 'frost', 'staff', 'venom', 'laser'];

// A merged gun takes its name, icon and school from the pair that made it.
const EVOLUTIONS = {
  'blaster+shotgun': {
    name: '万花手里剑',
    icon: 'Items-Equipment-Ring-RingShurikenCopper',
    projectile: 'proj-bigshuriken',
    style: 'bullet',
    school: 'blade'
  },
  'piercer+shotgun': {
    name: '裂空千本',
    icon: 'Items-Equipment-Tool-Hook',
    projectile: 'proj-arrow',
    style: 'energy',
    school: 'blade'
  },
  'laser+smg': {
    name: '雷遁·千鸟流',
    icon: 'Items-Equipment-Book-BookThunder',
    projectile: 'proj-energyball',
    style: 'energy',
    school: 'thunder'
  },
  'piercer+sniper': {
    name: '穿心一箭',
    icon: 'Items-Projectile-Arrow',
    projectile: 'proj-arrow',
    style: 'energy',
    school: 'blade'
  },
  'frost+rocket': {
    name: '冰爆起爆符',
    icon: 'Items-Equipment-Book-BookIce',
    projectile: 'proj-icespike',
    style: 'explosive',
    school: 'ice'
  },
  'frost+venom': {
    name: '毒冰双绝',
    icon: 'Items-Object-ScrollPlant',
    projectile: 'proj-plant',
    style: 'energy',
    school: 'poison'
  },
  'disc+laser': {
    name: '回旋风魔刃',
    icon: 'Items-Equipment-Ring-RingSpikeGold',
    projectile: 'proj-shuriken-magic',
    style: 'blade',
    school: 'blade'
  }
};

/// The definition for a carried weapon — an evolved gun keeps its own def on the
/// slot, everything else is looked up by key.
export function weaponDef(slot) {
  if (!slot) return null;
  return slot.def || WEAPONS[slot.key] || null;
}

/// Two level-3 guns can be welded into one: bigger, faster and both of the parts
/// rolled into a single slot.
export function evolvedWeapon(a, b) {
  const da = weaponDef(a);
  const db = weaponDef(b);
  if (!da || !db) return null;

  const pair = `${a.key}+${b.key}`;
  const reverse = `${b.key}+${a.key}`;
  const recipe = EVOLUTIONS[pair] || EVOLUTIONS[reverse];

  return {
    key: `evo:${pair}`,
    name: recipe ? recipe.name : `${da.name}·改`,
    icon: recipe ? recipe.icon : da.icon,
    projectile: recipe ? recipe.projectile : da.projectile,
    style: recipe ? recipe.style : da.style || 'bullet',
    school: recipe ? recipe.school : da.school || db.school || null,
    texture: 'evo',
    color: 0xffd166,
    interval: Math.max(120, Math.min(da.interval, db.interval) * 0.78),
    damage: Math.max(da.damage, db.damage) * 1.6,
    speed: Math.max(da.speed, db.speed) * 1.15,
    range: Math.max(da.range, db.range) * 1.1,
    count: Math.max(da.count, db.count) + 1,
    spread: Math.max(da.spread, db.spread),
    pierce: (da.pierce || 0) + (db.pierce || 0) + 1,
    splash: Math.max(da.splash || 0, db.splash || 0),
    slow: Math.max(da.slow || 0, db.slow || 0),
    bodyRadius: 7,
    bodyOffset: 5,
    evolved: true
  };
}

/// A weapon's live numbers: its own base, lifted by its own levels, then scaled
/// by the run-wide upgrades, by the item bonuses to its style and by how many
/// guns are carried at once.
///
/// 流派 bonds also land here: 暗器流 2 件 gives its guns +20% shot speed and +1
/// pierce, 火遁卷轴 lifts burning guns' damage, 水壶 widens plant splash and a
/// 2-piece 召唤流 lifts the damage of the summons a gun throws.
export function weaponStats(slot, state) {
  const def = weaponDef(slot);
  if (!def) return null;

  const level = Math.max(1, slot.level || 1);
  const levelDamage = 1 + 0.2 * (level - 1);
  const levelRate = Math.max(0.5, 1 - 0.08 * (level - 1));

  const styleBonus = (state.styleBonus && state.styleBonus[def.style]) || 1;
  // 近战/远程专精: the level-up stats deepen one family of guns without
  // touching the others. Explosive guns ride the general damage instead.
  const meleeBonus =
    def.style === 'blade' ? state.meleeDmg || 1 : 1;
  const rangedBonus =
    def.style === 'bullet' || def.style === 'energy'
      ? state.rangedDmg || 1
      : 1;
  const synergy = 1 + (state.weaponSynergy || 0) * Math.max(0, carries(state) - 1);
  const rarity = rarityBonus(slot.rarity);
  const tiers = state.schoolTiers || {};
  const element = elementFor(def, state);

  // 贪婪金库: a flat attack bonus that grows with the purse.
  const treasury =
    (state.greedyBonus || 0) * Math.floor(Math.max(0, state.coins || 0) / 10);

  // 流派: 暗器流 2 件 and 火遁卷轴 / 土遁卷轴 / 水壶.
  const bladeTier = def.school === 'blade' ? tiers.blade || 0 : 0;
  const summonTier = tiers.summon || 0;
  const fireBonus =
    element === 'burn' ? state.fireWeaponBonus || 1 : 1;
  const rockBonus =
    def.behaviour === 'cactus' ? state.rockBonus || 1 : 1;
  const waterBonus =
    element === 'poison' ? state.plantRange || 1 : 1;

  // 统御流 summons fire on the same clock as the minions do, and 工程学
  // deepens the summons a gun throws.
  const summonRate = def.behaviour === 'plane' ? state.minionRate || 1 : 1;
  const summonBonus =
    def.behaviour === 'plane'
      ? (1 + (state.engineering || 0)) * (summonTier >= 2 ? 1.25 : 1)
      : 1;

  return {
    def,
    damage:
      def.damage *
      levelDamage *
      (state.damage / BASE_STATS.damage) *
      styleBonus *
      meleeBonus *
      rangedBonus *
      synergy *
      rarity.damage *
      fireBonus *
      rockBonus *
      summonBonus +
      treasury,
    interval: Math.max(
      80,
      def.interval *
        levelRate *
        (state.fireInterval / BASE_STATS.fireInterval) *
        summonRate
    ),
    count:
      def.count +
      Math.max(0, state.projectiles - BASE_STATS.projectiles) +
      rarity.projectiles,
    spread: def.spread,
    speed:
      def.speed *
      (state.bulletSpeed / BASE_STATS.bulletSpeed) *
      (bladeTier >= 2 ? 1.2 : 1),
    range: def.range * (state.range / BASE_STATS.range),
    pierce:
      (def.pierce || 0) +
      (level >= 3 ? 1 : 0) +
      rarity.pierce +
      (bladeTier >= 2 ? 1 : 0),
    slow: def.slow || 0,
    splash: ((def.splash || 0) + (state.splashBonus || 0) + rarity.splash) * waterBonus,
    // 元素: whatever this gun's shots carry. Explosive guns light fires, energy
    // guns freeze, and a few weapons (毒针枪, 毒液蘑菇) poison instead.
    element,
    school: def.school || null,
    behaviour: def.behaviour || 'gun'
  };
}

function carries(state) {
  return state.weapons ? state.weapons.length : 1;
}
