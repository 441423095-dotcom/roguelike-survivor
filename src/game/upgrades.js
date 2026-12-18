// The level-up pool: Brotato's shape — pure character stats, four at a time,
// never trinkets (those live in the shop). Every card is rolled at one of five
// tiers, and the tier decides how big the number is and the colour of the rim:
// 白 → 绿 → 蓝 → 紫 → 红.
//
// A stat's `apply` takes the rolled amount, so the card really is worth what it
// says. The newer columns (近战 / 远程 / 元素 / 工程 / 收获) are read by the
// weapon stats, the summon gadgets and the wave payout in GameScene.

import { rand } from './daily.js';

// 品质五档: the same ladder the shop's weapons ride, white through red.
export const STAT_TIERS = [
  { key: 'common', label: '普通', color: 0xd7e3ea, hex: '#d7e3ea' },
  { key: 'uncommon', label: '优秀', color: 0x53f08a, hex: '#53f08a' },
  { key: 'rare', label: '稀有', color: 0x4fb8ff, hex: '#4fb8ff' },
  { key: 'epic', label: '史诗', color: 0xb07bff, hex: '#b07bff' },
  { key: 'legendary', label: '传说', color: 0xff4d4d, hex: '#ff4d4d' }
];

// Each tier's share of the roll, blended by the wave. The gates keep a deep
// tier out of an early level-up: blue from wave four, purple from eight, red
// from fourteen.
const TIER_CURVE = [
  { wave: 1, weights: [92, 8, 0, 0, 0] },
  { wave: 4, weights: [74, 20, 6, 0, 0] },
  { wave: 8, weights: [58, 26, 12, 4, 0] },
  { wave: 14, weights: [44, 30, 18, 6, 2] },
  { wave: 20, weights: [32, 32, 22, 10, 4] },
  { wave: 30, weights: [22, 30, 26, 15, 7] }
];

function blendWeights(wave) {
  const w = Math.max(1, wave);
  const first = TIER_CURVE[0];
  const last = TIER_CURVE[TIER_CURVE.length - 1];

  if (w <= first.wave) return first.weights.slice();
  if (w >= last.wave) return last.weights.slice();

  for (let i = 1; i < TIER_CURVE.length; i++) {
    const from = TIER_CURVE[i - 1];
    const to = TIER_CURVE[i];
    if (w <= to.wave) {
      const t = (w - from.wave) / (to.wave - from.wave);
      return from.weights.map((v, rank) => v + (to.weights[rank] - v) * t);
    }
  }
  return last.weights.slice();
}

function rollTier(weights, luckBonus) {
  // 幸运 tilts the roll towards the deep tiers without emptying the shallow
  // ones: the top two weights grow, the bottom two shrink a little.
  const tilted = weights.map((weight, rank) =>
    rank >= 3
      ? weight + luckBonus
      : rank <= 1
        ? Math.max(2, weight - luckBonus * 0.6)
        : weight
  );

  let total = 0;
  for (const weight of tilted) total += weight;

  let roll = rand() * total;
  for (let rank = 0; rank < tilted.length; rank++) {
    roll -= tilted[rank];
    if (roll <= 0) return rank;
  }
  return 0;
}

/// Four stat cards in random order, each at its own rolled tier. Trinkets are
/// deliberately absent: those are bought in the shop, never handed out here.
export function rollCards(stacks, count, wave = 1, luck = 0) {
  const pool = UPGRADE_POOL.filter(
    (item) => !item.max || (stacks[item.key] || 0) < item.max
  );

  const weights = blendWeights(wave);
  const luckBonus = Math.min(6, Math.max(0, luck) * 0.12);

  const picked = [];
  while (picked.length < count && pool.length > 0) {
    const index = Math.floor(rand() * pool.length);
    const stat = pool.splice(index, 1)[0];
    const tier = rollTier(weights, luckBonus);
    const value = stat.values[tier];

    picked.push({
      key: stat.key,
      name: stat.name,
      desc: stat.desc(value),
      icon: stat.icon,
      value,
      rarity: STAT_TIERS[tier].key,
      rarityLabel: STAT_TIERS[tier].label,
      color: STAT_TIERS[tier].color,
      hex: STAT_TIERS[tier].hex,
      level: (stacks[stat.key] || 0) + 1
    });
  }

  return picked;
}

export const UPGRADE_POOL = [
  // ------------------------------------------------------------- survival
  {
    key: 'maxhp',
    name: '强健体魄',
    icon: 'heart',
    max: 12,
    values: [8, 12, 18, 26, 38],
    desc: (v) => `生命上限 +${v}`,
    apply(s, v) {
      s.maxHp += v;
      s.hp = Math.min(s.maxHp, s.hp + v);
    }
  },
  {
    key: 'regen',
    name: '自愈组织',
    icon: 'sparkles',
    max: 10,
    values: [0.6, 1, 1.5, 2.2, 3.2],
    desc: (v) => `每秒回复 ${v} 点生命`,
    apply(s, v) {
      s.regen += v;
    }
  },
  {
    key: 'lifesteal',
    name: '嗜血獠牙',
    icon: 'heart',
    max: 8,
    values: [0.015, 0.025, 0.04, 0.055, 0.08],
    desc: (v) => `造成伤害的 ${Math.round(v * 100)}% 转化为生命`,
    apply(s, v) {
      s.lifesteal = Math.min(0.2, s.lifesteal + v);
    }
  },
  {
    key: 'armor',
    name: '合金护板',
    icon: 'shield',
    max: 8,
    values: [0.02, 0.035, 0.05, 0.07, 0.1],
    desc: (v) => `受到的伤害 -${Math.round(v * 100)}%`,
    apply(s, v) {
      s.armor = Math.min(0.6, s.armor + v);
    }
  },
  {
    key: 'dodge',
    name: '残影步',
    icon: 'footprints',
    max: 8,
    values: [0.04, 0.06, 0.09, 0.13, 0.18],
    desc: (v) => `${Math.round(v * 100)}% 概率闪避伤害`,
    apply(s, v) {
      s.dodge = Math.min(0.5, (s.dodge || 0) + v);
    }
  },

  // ------------------------------------------------------------ offence
  {
    key: 'damage',
    name: '暴力改装',
    icon: 'swords',
    max: 10,
    values: [0.06, 0.1, 0.15, 0.22, 0.32],
    desc: (v) => `整体伤害 +${Math.round(v * 100)}%`,
    apply(s, v) {
      s.damage *= 1 + v;
    }
  },
  {
    key: 'melee',
    name: '近战淬炼',
    icon: 'swords',
    max: 8,
    values: [0.08, 0.13, 0.2, 0.28, 0.4],
    desc: (v) => `近战类武器（铁扇、苦无等）伤害 +${Math.round(v * 100)}%`,
    apply(s, v) {
      s.meleeDmg = (s.meleeDmg || 1) + v;
    }
  },
  {
    key: 'ranged',
    name: '远程校准',
    icon: 'crosshair',
    max: 8,
    values: [0.07, 0.12, 0.18, 0.26, 0.38],
    desc: (v) => `远程类武器（手里剑、气功等）伤害 +${Math.round(v * 100)}%`,
    apply(s, v) {
      s.rangedDmg = (s.rangedDmg || 1) + v;
    }
  },
  {
    key: 'element',
    name: '元素亲和',
    icon: 'flame',
    max: 8,
    values: [0.08, 0.14, 0.2, 0.3, 0.45],
    desc: (v) => `燃烧与蒸汽爆发的伤害 +${Math.round(v * 100)}%`,
    apply(s, v) {
      s.elementUp = (s.elementUp || 0) + v;
    }
  },
  {
    key: 'firerate',
    name: '超频供弹',
    icon: 'zap',
    max: 10,
    values: [0.07, 0.11, 0.17, 0.24, 0.34],
    desc: (v) => `攻击速度 +${Math.round(v * 100)}%`,
    apply(s, v) {
      s.fireInterval = Math.max(60, s.fireInterval * (1 - v));
    }
  },
  {
    key: 'crit',
    name: '致命瞄准',
    icon: 'target',
    max: 10,
    values: [0.04, 0.06, 0.09, 0.13, 0.18],
    desc: (v) => `暴击率 +${Math.round(v * 100)}%`,
    apply(s, v) {
      s.critChance = Math.min(0.9, s.critChance + v);
    }
  },
  {
    key: 'engineering',
    name: '工程学',
    icon: 'gear',
    max: 8,
    values: [0.12, 0.2, 0.3, 0.42, 0.6],
    desc: (v) => `炮塔、召唤物与引爆符的伤害 +${Math.round(v * 100)}%`,
    apply(s, v) {
      s.engineering = (s.engineering || 0) + v;
    }
  },
  {
    key: 'range',
    name: '千里眼',
    icon: 'crosshair',
    max: 8,
    values: [0.06, 0.1, 0.15, 0.22, 0.3],
    desc: (v) => `武器射程 +${Math.round(v * 100)}%`,
    apply(s, v) {
      s.range *= 1 + v;
    }
  },

  // ------------------------------------------------------------- utility
  {
    key: 'speed',
    name: '轻盈步伐',
    icon: 'footprints',
    max: 8,
    values: [0.05, 0.08, 0.12, 0.17, 0.25],
    desc: (v) => `移动速度 +${Math.round(v * 100)}%`,
    apply(s, v) {
      s.speed *= 1 + v;
    }
  },
  {
    key: 'magnet',
    name: '磁力核心',
    icon: 'magnet',
    max: 6,
    values: [0.15, 0.25, 0.35, 0.5, 0.7],
    desc: (v) => `拾取范围 +${Math.round(v * 100)}%`,
    apply(s, v) {
      s.pickupRadius *= 1 + v;
    }
  },
  {
    key: 'luck',
    name: '幸运硬币',
    icon: 'coins',
    max: 10,
    values: [4, 6, 10, 15, 22],
    desc: (v) => `幸运 +${v}：商店与掉落的品质更好`,
    apply(s, v) {
      s.luck = (s.luck || 0) + v;
    }
  },
  {
    key: 'harvest',
    name: '丰收祈愿',
    icon: 'coins',
    max: 10,
    values: [2, 3, 5, 8, 12],
    desc: (v) => `每波结束时额外收获 ${v} 金币`,
    apply(s, v) {
      s.harvest = (s.harvest || 0) + v;
    }
  }
];

export const UPGRADE_BY_KEY = Object.fromEntries(
  UPGRADE_POOL.map((item) => [item.key, item])
);
