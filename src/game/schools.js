// 流派: the six builds a run can lean into. Every weapon and every trinket
// carries one school tag; carrying pieces of the same school lights its bond at
// two pieces and its full bond at four. Arms and trinkets both count.
//
// The bonds themselves live in GameScene (fire, ice, thunder, poison, blade and
// summon), read from `schoolTiers` — the tier this module works out.

import { ITEM_BY_KEY } from './passives.js';

export const SCHOOLS = [
  {
    key: 'fire',
    name: '烈火流',
    color: 0xff5a3f,
    hex: '#ff5a3f',
    icon: 'flame',
    bond2: '燃烧伤害 +30%',
    bond4: '燃烧的敌人死亡时爆炸，波及周围'
  },
  {
    key: 'ice',
    name: '寒冰流',
    color: 0x6fb8ff,
    hex: '#6fb8ff',
    icon: 'snowflake',
    bond2: '冰冻减速 +20%',
    bond4: '冰冻的敌人受击有概率碎裂，范围伤害'
  },
  {
    key: 'thunder',
    name: '雷电流',
    color: 0xffe066,
    hex: '#ffe066',
    icon: 'zap',
    bond2: '雷电连锁 +1',
    bond4: '每 5 秒天降落雷劈最密的敌群'
  },
  {
    key: 'poison',
    name: '剧毒流',
    color: 0x7fe36b,
    hex: '#7fe36b',
    icon: 'droplet',
    bond2: '中毒伤害 +30%',
    bond4: '中毒层数上限 +3，满层敌人移速大降'
  },
  {
    key: 'blade',
    name: '暗器流',
    color: 0xb07bff,
    hex: '#b07bff',
    icon: 'swords',
    bond2: '暗器弹速 +20%，穿透 +1',
    bond4: '暗器命中后有概率分裂成两枚小暗器'
  },
  {
    key: 'summon',
    name: '召唤流',
    color: 0x39e6cd,
    hex: '#39e6cd',
    icon: 'users',
    bond2: '召唤物伤害 +25%',
    bond4: '召唤物数量 +1'
  }
];

export const SCHOOL_BY_KEY = Object.fromEntries(
  SCHOOLS.map((school) => [school.key, school])
);

/// The school a weapon or trinket belongs to, or null when it carries none.
export function schoolOf(def) {
  if (!def || !def.school) return null;
  return SCHOOL_BY_KEY[def.school] || null;
}

/// How many pieces of each school the run carries: every carried weapon and
/// every owned trinket counts as one piece, whatever its stack count.
export function schoolCounts(owned, loadout, weaponDefFor) {
  const counts = {};
  for (const school of SCHOOLS) counts[school.key] = 0;

  for (const key of Object.keys(owned || {})) {
    if (!owned[key]) continue;
    const def = ITEM_BY_KEY[key];
    const school = def && def.school ? def.school : null;
    if (school && counts[school] !== undefined) counts[school] += 1;
  }

  for (const slot of loadout || []) {
    if (!slot) continue;
    const def = slot.def || (weaponDefFor ? weaponDefFor(slot) : null);
    const school = def && def.school ? def.school : null;
    if (school && counts[school] !== undefined) counts[school] += 1;
  }

  return counts;
}

/// Turns a piece count into its bond tier: two pieces light the first bond,
/// four light the full one.
export function tierFor(count) {
  const n = Math.max(0, count || 0);
  if (n >= 4) return 4;
  if (n >= 2) return 2;
  return 0;
}

/// The bond tier of every school at once, keyed by school.
export function schoolTiers(owned, loadout, weaponDefFor) {
  const counts = schoolCounts(owned, loadout, weaponDefFor);
  const tiers = {};
  for (const school of SCHOOLS) tiers[school.key] = tierFor(counts[school.key]);
  return tiers;
}

/// What the shop and the character sheet show for one school: its name, colour
/// and how close the run is to its next bond.
export function schoolProgress(def, counts) {
  const school = schoolOf(def);
  if (!school) return null;

  const have = (counts && counts[school.key]) || 0;
  const tier = tierFor(have);
  const next = tier >= 4 ? 0 : tier >= 2 ? 4 - have : 2 - have;

  return {
    key: school.key,
    name: school.name,
    color: school.color,
    hex: school.hex,
    have,
    tier,
    next,
    bond:
      tier >= 4
        ? `4件：${school.bond4}`
        : tier >= 2
          ? `2件：${school.bond2} · 再 ${4 - have} 件触发 4 件羁绊`
          : `已 ${have} 件 · 再 ${Math.max(0, 2 - have)} 件触发 2 件羁绊`
  };
}
