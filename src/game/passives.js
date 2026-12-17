// The shop's shelf. Level-ups hand out numbers; the shop hands out habits,
// trades, pests and gadgets.
//
// 第三期: every trinket is named in ninja style, wears an item-library icon
// (`icon`, loaded by src/art/textures.js as `item-<key>`) and carries one of the
// six schools (`school`, see src/game/schools.js). Keys never changed, so old
// saves still load.
//
// Passive items are always on. Active items carry a cooldown: they fire
// themselves every few seconds and show a recharge ring in the HUD column. The
// ones that touch the arena — the frog's gas, the teapot's mice, the piggy
// bank's doubled coins, every active — are driven by GameScene, which reads the
// stack count out of its item table.

/// The frog winds up only while the player is actually walking, and every extra
/// copy winds it tighter.
export function frogInterval(stacks) {
  return Math.max(3, 7 - 2.5 * (Math.max(1, stacks) - 1));
}

/// Two teapots scream twice as often, and a mouse at a time is plenty.
export function teapotInterval(stacks) {
  return Math.max(2, 4 - 1.5 * (Math.max(1, stacks) - 1));
}

// Seconds between triggers, by stack count.
const ACTIVE_COOLDOWNS = {
  flamer: [5, 3.5],
  mine: [3.5, 2.5],
  totem: [12, 9],
  emp: [9, 7],
  chicken: [10, 8],
  blackhole: [15, 12],
  lifepot: [16, 12]
};

export function activeCooldown(key, stacks) {
  const pair = ACTIVE_COOLDOWNS[key] || [8, 8];
  const index = Math.min(1, Math.max(0, (stacks || 1) - 1));
  return pair[index];
}

export const PASSIVE_POOL = [
  {
    key: 'frog',
    name: '式神蛙',
    icon: 'Items-Equipment-Hat-MaskFrog',
    color: 0x7fe36b,
    hex: '#7fe36b',
    school: 'summon',
    max: 3,
    basePrice: 24,
    desc: (level) =>
      `每移动 ${frogInterval(level)} 秒，在原地放个屁：小范围毒气伤害`
  },
  {
    key: 'rustycoin',
    name: '招财钱袋',
    icon: 'Items-Treasure-Money',
    color: 0xffc94d,
    hex: '#ffc94d',
    max: 1,
    basePrice: 24,
    desc: () => '所有掉落的金币 ×2，金币不再有上限'
  },
  {
    key: 'teapot',
    name: '鸣笛壶',
    icon: 'Items-Object-Pot',
    color: 0x63ffe0,
    hex: '#63ffe0',
    max: 2,
    basePrice: 26,
    desc: (level) =>
      `攻速 +20%，每 ${teapotInterval(level)} 秒钻出一只小老鼠（打死掉金币）`,
    apply(state) {
      state.fireInterval = Math.max(80, state.fireInterval * 0.833);
    }
  },
  {
    key: 'coupon',
    name: '商人令牌',
    icon: 'Items-Treasure-GoldCup',
    color: 0xffd166,
    hex: '#ffd166',
    max: 2,
    basePrice: 20,
    desc: () => '商店所有商品便宜 15%，买第二张再便宜 15%'
  },
  {
    key: 'membercard',
    name: '贵宾符',
    icon: 'Items-Other-Letter2',
    color: 0x63ffe0,
    hex: '#63ffe0',
    max: 1,
    basePrice: 28,
    desc: () => '商店的刷新费用 -40%'
  },
  {
    key: 'bandaid',
    name: '毒绷带',
    icon: 'Items-Equipment-Hand-BandageBlood',
    color: 0xff5a72,
    hex: '#ff5a72',
    school: 'poison',
    max: 3,
    basePrice: 22,
    desc: () => '吸血 +5%，但生命上限 -20',
    apply(state) {
      state.lifesteal += 0.05;
      state.maxHp = Math.max(30, state.maxHp - 20);
      state.hp = Math.min(state.hp, state.maxHp);
    }
  },
  {
    key: 'frost',
    name: '寒冰玉',
    icon: 'Items-Resource-BarSilver',
    color: 0x9ce6ff,
    hex: '#9ce6ff',
    school: 'ice',
    max: 1,
    basePrice: 22,
    desc: () => '子弹类武器改打冰弹：命中减速 40%，并附加冰冻',
    apply(state) {
      state.slowOnHit = 0.6;
      // 元素改写: any bullet gun starts freezing what it hits.
      state.elementOverride.bullet = 'frost';
    }
  },
  {
    key: 'pillow',
    name: '榻榻米枕',
    icon: 'Items-Object-Bag',
    color: 0xc79df0,
    hex: '#c79df0',
    max: 2,
    basePrice: 22,
    desc: () => '3 秒没受伤后，每秒回复 2 点生命',
    apply(state) {
      state.outRegen += 2;
    }
  },
  {
    key: 'dice',
    name: '灌铅骰子',
    icon: 'Items-Object-Dice 6',
    color: 0xb07bff,
    hex: '#b07bff',
    max: 1,
    basePrice: 28,
    desc: () => '每次多发射一颗子弹，但单发伤害 -35%',
    apply(state) {
      state.projectiles += 1;
      state.damage *= 0.65;
    }
  },

  // ---------------------------------------------------- style synergy
  {
    key: 'chip',
    name: '忍术卷轴',
    icon: 'Items-Object-Scroll',
    color: 0x39e6cd,
    hex: '#39e6cd',
    max: 3,
    basePrice: 24,
    desc: () => '子弹类武器（手里剑、千本散射、连发苦无、毒千本）伤害 +20%',
    apply(state) {
      state.styleBonus.bullet = (state.styleBonus.bullet || 1) * 1.2;
    }
  },
  {
    key: 'capacitor',
    name: '查克拉珠',
    icon: 'Items-Resource-GemGreen',
    color: 0x8fd8ff,
    hex: '#8fd8ff',
    max: 2,
    basePrice: 26,
    desc: () => '能量类武器伤害 +15%，且所有子弹额外穿透 1 个敌人',
    apply(state) {
      state.styleBonus.energy = (state.styleBonus.energy || 1) * 1.15;
      state.pierceBonus += 1;
    }
  },
  {
    key: 'boom',
    name: '起爆符',
    icon: 'Items-Projectile-Dynamite',
    color: 0xff7a1f,
    hex: '#ff7a1f',
    school: 'fire',
    max: 2,
    basePrice: 26,
    desc: () => '爆炸类武器伤害 +25%，所有溅射范围 +20',
    apply(state) {
      state.styleBonus.explosive = (state.styleBonus.explosive || 1) * 1.25;
      state.splashBonus += 20;
    }
  },
  {
    key: 'link',
    name: '千本囊',
    icon: 'Items-Equipment-Belt-BeltPouch',
    color: 0xffd166,
    hex: '#ffd166',
    school: 'blade',
    max: 3,
    basePrice: 25,
    desc: () => '每多带一把武器，全部武器伤害 +8%（带满武器收益最高）',
    apply(state) {
      state.weaponSynergy += 0.08;
    }
  },
  {
    key: 'coolant',
    name: '寒霜粉',
    icon: 'Items-Potion-EmptyPot',
    color: 0x9ce6ff,
    hex: '#9ce6ff',
    school: 'ice',
    max: 2,
    basePrice: 26,
    desc: () => '被减速的敌人受到的伤害 +25%',
    apply(state) {
      state.slowBonus += 0.25;
    }
  },
  {
    key: 'chain',
    name: '引雷针',
    icon: 'Items-Equipment-Belt-BeltPouchDark',
    color: 0xff9a3f,
    hex: '#ff9a3f',
    school: 'thunder',
    max: 2,
    basePrice: 27,
    desc: () => '击杀敌人时引发小爆炸，波及周围敌人',
    apply(state) {
      state.chainKill += 1;
    }
  },

  // ---------------------------------------------------- summons
  {
    key: 'turret',
    name: '守卫灯笼',
    icon: 'Items-Other-Moon',
    color: 0x39e6cd,
    hex: '#39e6cd',
    school: 'summon',
    max: 2,
    basePrice: 30,
    desc: (level) =>
      `每波开始时在身旁架起 ${Math.min(2, level)} 盏守卫灯笼，自动射击靠近的敌人，波次结束后收起`
  },
  {
    key: 'pet',
    name: '忍鼠',
    icon: 'Items-Equipment-Hat-MaskRaccoon',
    color: 0xffd166,
    hex: '#ffd166',
    school: 'summon',
    max: 2,
    basePrice: 26,
    desc: () => '一只跟着你的忍鼠，会扑上去撕咬靠近的敌人，咬完再跑回来'
  },
  {
    key: 'orb',
    name: '式神火',
    icon: 'Items-Symbol-Sun',
    color: 0x8fd8ff,
    hex: '#8fd8ff',
    school: 'summon',
    max: 2,
    basePrice: 26,
    desc: () => '一团绕着身体旋转的式神火，碰到敌人就造成伤害'
  },
  {
    key: 'drone',
    name: '守卫纸鹤',
    icon: 'Items-Object-Book',
    color: 0x63ffe0,
    hex: '#63ffe0',
    school: 'summon',
    max: 2,
    basePrice: 30,
    desc: () => '跟着你的守卫纸鹤，自动向最近的敌人吐出光弹'
  },
  {
    key: 'mania',
    name: '兴奋丸',
    icon: 'Items-Potion-Medipack',
    color: 0xff5a72,
    hex: '#ff5a72',
    max: 2,
    basePrice: 26,
    desc: () => '攻速 +30%，但每次攻击都会扣掉自己 1 点生命',
    apply(state) {
      state.fireInterval = Math.max(80, state.fireInterval * 0.77);
    }
  },

  // ---------------------------------------------------- late-run power
  {
    key: 'core',
    name: '封印石',
    icon: 'Items-Resource-Rock',
    color: 0xb07bff,
    hex: '#b07bff',
    max: 1,
    basePrice: 34,
    desc: () => '弹丸 +1，并且所有子弹额外穿透 1 个敌人',
    apply(state) {
      state.projectiles += 1;
      state.pierceBonus += 1;
    }
  },
  {
    key: 'crown',
    name: '大名冠',
    icon: 'Items-Equipment-Helmet-HelmetKnightGold',
    color: 0xffd166,
    hex: '#ffd166',
    max: 2,
    basePrice: 32,
    desc: () => '全部武器伤害 +25%',
    apply(state) {
      state.damage *= 1.25;
    }
  },
  {
    key: 'whetstone',
    name: '淬火磨刀石',
    icon: 'Items-Equipment-Tool-Anvil',
    color: 0xd7e3ea,
    hex: '#d7e3ea',
    school: 'blade',
    max: 2,
    basePrice: 30,
    desc: () => '近战类武器伤害 +35%，且刀口烧红：命中附加燃烧',
    apply(state) {
      state.styleBonus.blade = (state.styleBonus.blade || 1) * 1.35;
      // 元素改写: a blade off the whetstone is still glowing.
      state.elementOverride.blade = 'burn';
    }
  },
  {
    key: 'overclock',
    name: '疾风符',
    icon: 'Items-Object-ScrollEmpty',
    color: 0xff7a1f,
    hex: '#ff7a1f',
    max: 3,
    basePrice: 30,
    desc: () => '所有武器攻速 +12%',
    apply(state) {
      state.fireInterval = Math.max(80, state.fireInterval * 0.893);
    }
  },

  // ---------------------------------------------------- build cores
  {
    key: 'collar',
    name: '式神铃',
    icon: 'Items-Equipment-Jewelry-PendantJewelGold',
    color: 0x53f08a,
    hex: '#53f08a',
    school: 'summon',
    minRank: 1,
    max: 2,
    basePrice: 28,
    desc: () => '所有召唤物（忍鼠、守卫灯笼、守卫纸鹤、式神火、起爆纸鹤）攻速 +30%',
    apply(state) {
      state.minionRate = (state.minionRate || 1) * 0.77;
    }
  },
  {
    key: 'bounce',
    name: '回旋符',
    icon: 'Items-Equipment-Ring-RingShurikenGold',
    color: 0x4fb8ff,
    hex: '#4fb8ff',
    school: 'blade',
    minRank: 2,
    max: 1,
    basePrice: 34,
    desc: () => '子弹碰到屏幕边缘会反弹，每次反弹伤害 +15%',
    apply(state) {
      state.bounceShots = 1;
    }
  },
  {
    key: 'giantcore',
    name: '巨力丹',
    icon: 'Items-Food-Nut2',
    color: 0xb07bff,
    hex: '#b07bff',
    max: 1,
    basePrice: 36,
    desc: () => '所有子弹与弹射物体积 +100%，但射程 -20%',
    apply(state) {
      state.giantShots = 1;
      state.range *= 0.8;
    }
  },
  {
    key: 'berserk',
    name: '修罗血',
    icon: 'Items-Resource-GemRed',
    color: 0xb07bff,
    hex: '#b07bff',
    max: 1,
    basePrice: 38,
    desc: () => '每损失 10% 生命，全局伤害 +15%（满血没有加成）',
    apply(state) {
      state.berserk = 1;
    }
  },
  {
    key: 'thorncoat',
    name: '刺甲',
    icon: 'Items-Equipment-Armor-ArmorNinjaDark',
    color: 0x4fb8ff,
    hex: '#4fb8ff',
    max: 1,
    basePrice: 34,
    desc: () => '受到伤害时，对全屏敌人反弹一次等额的伤害',
    apply(state) {
      state.thorncoat = 1;
    }
  },
  {
    key: 'luckycoin',
    name: '幸运硬币',
    icon: 'Items-Treasure-Coin2',
    color: 0x53f08a,
    hex: '#53f08a',
    max: 2,
    basePrice: 30,
    desc: () => '暴击率 +20%，暴击伤害 +50%，但每次攻击有 5% 概率丢 2 金币',
    apply(state) {
      state.critChance = Math.min(0.9, (state.critChance || 0) + 0.2);
      state.critMult += 0.5;
    }
  },
  {
    key: 'treasury',
    name: '金库',
    icon: 'Items-Object-CrateEmpty',
    color: 0xb07bff,
    hex: '#b07bff',
    max: 1,
    basePrice: 36,
    desc: () => '每拥有 10 个金币，攻击力 +1',
    apply(state) {
      state.greedyBonus = (state.greedyBonus || 0) + 1;
    }
  },

  // ---------------------------------------------------- 16 new trinkets
  {
    key: 'scrollfire',
    name: '火遁卷轴',
    icon: 'Items-Object-ScrollFire',
    color: 0xff5a3f,
    hex: '#ff5a3f',
    school: 'fire',
    minRank: 1,
    max: 1,
    basePrice: 28,
    desc: () => '展开即燃，火势不等人。火焰武器伤害 +20%，燃烧持续 +1 秒',
    apply(state) {
      state.fireWeaponBonus = (state.fireWeaponBonus || 1) * 1.2;
      state.burnDuration = (state.burnDuration || 0) + 1000;
    }
  },
  {
    key: 'scrollice',
    name: '冰遁卷轴',
    icon: 'Items-Object-ScrollIce',
    color: 0x6fb8ff,
    hex: '#6fb8ff',
    school: 'ice',
    minRank: 1,
    max: 1,
    basePrice: 28,
    desc: () => '寒气逼人，脚步都慢了。冰冻减速效果 +15%',
    apply(state) {
      state.frostSlowBonus = (state.frostSlowBonus || 1) * 1.15;
    }
  },
  {
    key: 'scrollthunder',
    name: '雷遁卷轴',
    icon: 'Items-Object-ScrollThunder',
    color: 0xffe066,
    hex: '#ffe066',
    school: 'thunder',
    minRank: 1,
    max: 1,
    basePrice: 28,
    desc: () => '天雷滚滚，专劈扎堆的。雷电连锁目标 +1',
    apply(state) {
      state.thunderChain = (state.thunderChain || 0) + 1;
    }
  },
  {
    key: 'scrollrock',
    name: '土遁卷轴',
    icon: 'Items-Object-ScrollRock',
    color: 0xd9b36a,
    hex: '#d9b36a',
    school: 'poison',
    minRank: 1,
    max: 1,
    basePrice: 28,
    desc: () => '脚下生刺，寸步难行。地刺 / 荆棘类伤害 +25%',
    apply(state) {
      state.rockBonus = (state.rockBonus || 1) * 1.25;
    }
  },
  {
    key: 'gourd',
    name: '葫芦酒',
    icon: 'Items-Object-Gourd',
    color: 0xffb038,
    hex: '#ffb038',
    max: 2,
    basePrice: 24,
    desc: () => '喝一口，胆气壮三分。最大生命 +20，移速 +5%',
    apply(state) {
      state.maxHp += 20;
      state.hp += 20;
      state.speed *= 1.05;
    }
  },
  {
    key: 'mirror',
    name: '铜镜',
    icon: 'Items-Object-Mirror',
    color: 0xc9d6e2,
    hex: '#c9d6e2',
    max: 2,
    basePrice: 26,
    desc: () => '妖怪最怕照镜子。10% 概率反弹飞来的投射物',
    apply(state) {
      state.mirrorChance = (state.mirrorChance || 0) + 0.1;
    }
  },
  {
    key: 'hourglass',
    name: '沙漏',
    icon: 'Items-Object-Hourglass',
    color: 0xe8c66d,
    hex: '#e8c66d',
    max: 1,
    basePrice: 30,
    desc: () => '时间站在你这边。主动技能冷却 -10%',
    apply(state) {
      state.cooldownMult = (state.cooldownMult || 1) * 0.9;
    }
  },
  {
    key: 'goldkey',
    name: '金钥匙',
    icon: 'Items-Treasure-GoldKey',
    color: 0xffd166,
    hex: '#ffd166',
    max: 1,
    basePrice: 32,
    desc: () => '宝箱见了都要让路。宝箱奖励 +50%',
    apply(state) {
      state.chestBonus = (state.chestBonus || 1) * 1.5;
    }
  },
  {
    key: 'silvercup',
    name: '银杯',
    icon: 'Items-Treasure-SilverCup',
    color: 0xc9d6e2,
    hex: '#c9d6e2',
    max: 2,
    basePrice: 26,
    desc: () => '村长家的传家宝。每波结束 +10 金币',
    apply(state) {
      state.waveCoins = (state.waveCoins || 0) + 10;
    }
  },
  {
    key: 'milkpot',
    name: '牛奶壶',
    icon: 'Items-Potion-MilkPot',
    color: 0xf0ece0,
    hex: '#f0ece0',
    max: 2,
    basePrice: 24,
    desc: () => '长身体的时候。每波回复 5 点生命',
    apply(state) {
      state.waveHeal = (state.waveHeal || 0) + 5;
    }
  },
  {
    key: 'dice20',
    name: '骰子·二十面',
    icon: 'Items-Object-Dice 20',
    color: 0xb07bff,
    hex: '#b07bff',
    max: 2,
    basePrice: 28,
    desc: () => '运气也是实力的一部分。暴击率 +8%',
    apply(state) {
      state.critChance = Math.min(0.9, (state.critChance || 0) + 0.08);
    }
  },
  {
    key: 'panflute',
    name: '排箫',
    icon: 'Items-Object-PanFlute',
    color: 0x8fd8ff,
    hex: '#8fd8ff',
    max: 2,
    basePrice: 28,
    desc: () => '吹起来，妖怪都犯困。全场敌人移速 -8%',
    apply(state) {
      state.enemySlow = (state.enemySlow || 1) * 0.92;
    }
  },
  {
    key: 'moneybag',
    name: '钱袋',
    icon: 'Items-Object-MoneyBag',
    color: 0xffc94d,
    hex: '#ffc94d',
    max: 2,
    basePrice: 26,
    desc: () => '沉甸甸的，听个响。金币获取 +15%',
    apply(state) {
      state.coinBonus = (state.coinBonus || 1) * 1.15;
    }
  },
  {
    key: 'skullhead',
    name: '骷髅头',
    icon: 'Items-Object-Skull',
    color: 0x7fe36b,
    hex: '#7fe36b',
    school: 'poison',
    minRank: 1,
    max: 2,
    basePrice: 28,
    desc: () => '以毒攻毒。中毒伤害 +30%',
    apply(state) {
      state.poisonBonus = (state.poisonBonus || 1) * 1.3;
    }
  },
  {
    key: 'waterbottle',
    name: '水壶',
    icon: 'Items-Resource-Water',
    color: 0x63d8ff,
    hex: '#63d8ff',
    school: 'poison',
    max: 2,
    basePrice: 26,
    desc: () => '浇花也浇妖怪。毒系 / 植物系特效范围 +20%',
    apply(state) {
      state.plantRange = (state.plantRange || 1) * 1.2;
    }
  },
  {
    key: 'gardenbook',
    name: '园艺手册',
    icon: 'Items-Equipment-Book-BookPlant',
    color: 0x8fd06a,
    hex: '#8fd06a',
    school: 'poison',
    max: 3,
    basePrice: 26,
    desc: () => '翻翻手册，侍弄草木更顺手。可破坏的树和罐子刷新更勤，打碎它们掉果子的概率提高，可以叠加买',
    apply(state) {
      state.gardenManual = (state.gardenManual || 0) + 1;
    }
  }
];

// 园艺手册: how a broken tree or pot grows back while its wave still runs,
// how often a wave refreshes its breakables, and how often a broken one
// leaves a healing fruit. Every copy lifts all three, so a gardener's shelf
// keeps giving without ever flooding the map.
export function propRegrowChance(manual) {
  return Math.min(0.9, 0.15 + 0.3 * Math.max(0, manual || 0));
}

export function propRegrowDelay(manual) {
  return Math.max(2000, Math.round((5 - 1.25 * Math.max(0, manual || 0)) * 1000));
}

export function fruitDropChance(manual) {
  return Math.min(0.95, 0.5 + 0.2 * Math.max(0, manual || 0));
}

export const ACTIVE_POOL = [
  {
    key: 'flamer',
    name: '火遁葫芦',
    icon: 'Items-Equipment-Book-BookFire',
    color: 0xff7a1f,
    hex: '#ff7a1f',
    school: 'fire',
    active: true,
    max: 2,
    basePrice: 26,
    desc: (level) => `每 ${activeCooldown('flamer', level)} 秒喷出葫芦火，灼烧身边的敌人`
  },
  {
    key: 'mine',
    name: '引爆符',
    icon: 'Items-Projectile-CrateDynamite',
    color: 0xff5a72,
    hex: '#ff5a72',
    school: 'fire',
    active: true,
    max: 2,
    basePrice: 24,
    desc: (level) =>
      `每 ${activeCooldown('mine', level)} 秒埋一张引爆符，踩到就爆炸`
  },
  {
    key: 'totem',
    name: '药师像',
    icon: 'Items-Equipment-Jewelry-TiaraGold',
    color: 0x39e6cd,
    hex: '#39e6cd',
    active: true,
    max: 2,
    basePrice: 28,
    desc: (level) => `每 ${activeCooldown('totem', level)} 秒回复 12 点生命`
  },
  {
    key: 'emp',
    name: '雷遁符',
    icon: 'Items-Equipment-Book-BookLight',
    color: 0x8fd8ff,
    hex: '#8fd8ff',
    school: 'thunder',
    active: true,
    max: 2,
    basePrice: 30,
    desc: (level) =>
      `每 ${activeCooldown('emp', level)} 秒落一道雷环，伤害并减速敌人`
  },
  {
    key: 'chicken',
    name: '忍鸡',
    icon: 'Items-Food-Yakitori',
    color: 0xffd166,
    hex: '#ffd166',
    active: true,
    max: 2,
    basePrice: 28,
    desc: (level) =>
      `每 ${activeCooldown('chicken', level)} 秒尖叫：伤害并减速全场敌人`
  },
  {
    key: 'blackhole',
    name: '封印壶',
    icon: 'Items-Magic-AlchemyCircle',
    color: 0xb07bff,
    hex: '#b07bff',
    active: true,
    max: 2,
    basePrice: 32,
    desc: (level) =>
      `每 ${activeCooldown('blackhole', level)} 秒开一道封印，吸住敌人再炸开`
  },
  {
    key: 'lifepot',
    name: '生命药水',
    icon: 'Items-Potion-LifePot',
    color: 0x39ff9e,
    hex: '#39ff9e',
    active: true,
    max: 2,
    basePrice: 26,
    desc: (level) =>
      `每 ${activeCooldown('lifepot', level)} 秒喝一口：立即回复 30% 生命`
  }
];

export const ITEM_POOL = PASSIVE_POOL.concat(ACTIVE_POOL);

// 一句话简述: what a shop card shows under its name — one short line per item,
// while the full desc(level) stays for the detail sheet. Cards never carry the
// whole paragraph.
const ITEM_BRIEFS = {
  frog: '移动时放毒气，范围伤害',
  rustycoin: '掉落金币 ×2，不再有上限',
  teapot: '攻速 +20%，定时放出忍鼠',
  coupon: '商店商品便宜 15%',
  membercard: '商店刷新费用 -40%',
  bandaid: '吸血 +5%，生命上限 -20',
  frost: '子弹改冰弹，命中减速',
  pillow: '3 秒没受伤后每秒回血',
  dice: '弹丸 +1，单发伤害 -35%',
  chip: '子弹类武器伤害 +20%',
  capacitor: '能量武器伤害 +15%，穿透 +1',
  boom: '爆炸武器伤害 +25%，溅射 +20',
  link: '每多带一把武器，伤害 +8%',
  coolant: '对减速的敌人伤害 +25%',
  chain: '击杀敌人时引发小爆炸',
  turret: '开波架起自动射击的灯笼',
  pet: '忍鼠跟着你撕咬靠近的敌人',
  orb: '绕身火球，碰到敌人就伤害',
  drone: '纸鹤跟着你吐出光弹',
  mania: '攻速 +30%，攻击时自伤 1',
  core: '弹丸 +1，所有子弹穿透 +1',
  crown: '全部武器伤害 +25%',
  whetstone: '近战武器 +35%，命中燃烧',
  overclock: '所有武器攻速 +12%',
  collar: '所有召唤物攻速 +30%',
  bounce: '子弹碰壁反弹并增伤',
  giantcore: '子弹体积 +100%，射程 -20%',
  berserk: '每损失 10% 生命，伤害 +15%',
  thorncoat: '受伤时反弹全屏伤害',
  luckycoin: '暴击 +20%，暴伤 +50%',
  treasury: '每 10 个金币，攻击 +1',
  scrollfire: '火焰武器 +20%，燃烧更久',
  scrollice: '冰冻减速效果 +15%',
  scrollthunder: '雷电连锁目标 +1',
  scrollrock: '地刺与荆棘伤害 +25%',
  gourd: '最大生命 +20，移速 +5%',
  mirror: '10% 概率反弹飞来的子弹',
  hourglass: '主动技能冷却 -10%',
  goldkey: '宝箱奖励 +50%',
  silvercup: '每波结束 +10 金币',
  milkpot: '每波回复 5 点生命',
  dice20: '暴击率 +8%',
  panflute: '全场敌人移速 -8%',
  moneybag: '金币获取 +15%',
  skullhead: '中毒伤害 +30%',
  waterbottle: '毒系与植物特效范围 +20%',
  gardenbook: '可破坏的树和罐子刷新更勤，更易掉果子',
  flamer: '定时喷火，灼烧身边敌人',
  mine: '定时埋符，踩到就爆炸',
  totem: '定时回复 12 点生命',
  emp: '定时落雷，伤害并减速',
  chicken: '定时尖叫，伤害减速全场',
  blackhole: '定时吸住敌人再炸开',
  lifepot: '定时回复 30% 生命'
};

for (const def of ITEM_POOL) {
  def.brief = ITEM_BRIEFS[def.key] || def.name;
}

export const PASSIVE_BY_KEY = Object.fromEntries(
  PASSIVE_POOL.map((def) => [def.key, def])
);

export const ACTIVE_BY_KEY = Object.fromEntries(
  ACTIVE_POOL.map((def) => [def.key, def])
);

export const ITEM_BY_KEY = Object.fromEntries(
  ITEM_POOL.map((def) => [def.key, def])
);

/// Prices climb a little each wave and a lot each time the player already owns
/// one, so the third frog costs more than the first.
export function itemPrice(def, owned, wave) {
  const base = (def.basePrice || 20) + Math.max(0, owned) * 6 + wave * 2.2;
  return Math.min(60, Math.max(15, Math.round(base / 5) * 5));
}

/// How much 商人令牌 takes off the shelf: 15% a copy, with a floor so a couple
/// of them cannot make the shop free.
export function shopDiscount(owned) {
  const coupons = owned && owned.coupon ? owned.coupon : 0;
  return Math.max(0.6, 1 - 0.15 * coupons);
}

/// How much 贵宾符 takes off a re-roll.
export function refreshDiscount(owned) {
  return owned && owned.membercard ? 0.6 : 1;
}
