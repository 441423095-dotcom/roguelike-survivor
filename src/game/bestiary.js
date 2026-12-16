// The bestiary: every monster in the game, what it looks like, when it starts
// showing up, and whether the player has met it yet. Discoveries are stored in
// the browser so the archive fills up across runs.

import { ENEMY_TYPES, BOSS_TYPES, ENDLESS_BOSSES } from './enemies.js';

const KEY = 'meat-battle-bestiary';

// Every boss has its own entry: the one generic "首领" page used to hide all
// nine of them behind a single placeholder with the wrong numbers.
export const BESTIARY = [
  {
    key: 'grunt',
    name: '史莱姆',
    wave: 1,
    desc: '最基本的妖怪，数量多、速度慢，靠堆数量把你围住。'
  },
  {
    key: 'rusher',
    name: '红蜘蛛',
    wave: 2,
    desc: '又瘦又快，会斜插到你前面，专门堵走位。'
  },
  {
    key: 'mushroom',
    name: '蘑菇怪',
    wave: 3,
    desc: '腿短肉厚，走得慢吞吞，挨上一下却不轻，别让它贴脸。'
  },
  {
    key: 'sprinter',
    name: '蓝蝙蝠',
    wave: 4,
    desc: '全场上最快的杂兵，几乎贴着你跑，必须靠冲刺甩开。'
  },
  {
    key: 'frog',
    name: '巨蛙长老',
    wave: 5,
    desc: '第 5 波的首领：蹲下瞄准一块地，再整只跳过去砸下来。'
  },
  {
    key: 'slime',
    name: '巨型史莱姆',
    wave: 10,
    desc: '第 10 波的首领：半血时裂成四只小史莱姆，小怪清完才算结束。'
  },
  {
    key: 'tengu',
    name: '红天狗',
    wave: 15,
    desc: '第 15 波的首领：绕着圈扇火，再蓄力俯冲一条直线。'
  },
  {
    key: 'demon',
    name: '独眼魔王',
    wave: 20,
    desc: '第 20 波的首领：血量分三阶段，先弹幕、再召唤、最后狂暴追击。'
  },
  {
    key: 'dragonblue',
    name: '蓝龙',
    wave: 25,
    desc: '无尽模式的首领：扇形火球与整圈弹幕交替。'
  },
  {
    key: 'samurai',
    name: '赤武士大将',
    wave: 30,
    desc: '无尽模式的首领：锁定你所在的位置，蓄力后直冲一条线。'
  },
  {
    key: 'giantspirit',
    name: '巨大幽灵',
    wave: 35,
    desc: '无尽模式的首领：边追边召唤小怪，夹着成圈的弹幕。'
  },
  {
    key: 'gladiator',
    name: '赤鬼大将',
    wave: 40,
    desc: '无尽模式的首领：绕着你转圈，再蓄力俯冲，扇火封路。'
  },
  {
    key: 'frostgiant',
    name: '冰霜巨人',
    wave: 45,
    desc: '无尽模式的首领：挥出一扇会减速的冰晶碎片；狂暴后走过之处留下冰面，冰晶变成两扇齐发。'
  },
  {
    key: 'caster',
    name: '灯笼妖',
    wave: 6,
    desc: '远远站住朝你喷火球，冲刺的无敌帧能直接穿过去。'
  },
  {
    key: 'snake',
    name: '蛇',
    wave: 7,
    desc: '走起路来左扭右摆，大半个身子都在晃，子弹常常从它身边擦过去。'
  },
  {
    key: 'skull',
    name: '骷髅',
    wave: 8,
    desc: '倒下后两秒又站起来，只剩一半血，得再补一轮才算数。'
  },
  {
    key: 'kappa',
    name: '河童',
    wave: 9,
    desc: '平时慢慢吞吞，你一靠近就撒腿狂奔，想风筝就拉开距离。'
  },
  {
    key: 'minislime',
    name: '小史莱姆',
    wave: 10,
    desc: '巨型史莱姆半血分裂出来的小家伙，个头小，跑得不慢。'
  },
  {
    key: 'spirit',
    name: '幽灵',
    wave: 11,
    desc: '半透明的身子，每隔几秒就整个虚化一秒，那一下什么都打不中。'
  },
  {
    key: 'octopus',
    name: '章鱼',
    wave: 12,
    desc: '躲在后面喷墨汁，被溅到脚下会慢上一阵。'
  },
  {
    key: 'eye',
    name: '独眼怪',
    wave: 13,
    desc: '先亮起一条预警线，再沿着那条线射出光束，横着走开就行。'
  },
  {
    key: 'brute',
    name: '红毛兽',
    wave: 14,
    desc: '血厚、动作慢，撞上来一下就见红，绕着打。'
  },
  {
    key: 'dragon',
    name: '小龙',
    wave: 16,
    desc: '会朝你喷出一整扇火球，站远了左右挪，别正面接。'
  },
  {
    key: 'elite',
    name: '独眼精英',
    wave: 17,
    desc: '体型巨大的精英妖怪，击杀后掉落大量宝石和一个宝箱。'
  },
  {
    key: 'trex',
    name: '霸王龙',
    wave: 18,
    desc: '血厚走得慢，靠近了就跺脚，震得整块地都在抖。'
  },
  {
    key: 'mouse',
    name: '宝鼠',
    wave: 0,
    desc: '叼着金币乱窜的老鼠，脆但极快，击杀能换一大把金币。'
  }
];

function blank() {
  return { seen: [] };
}

export function loadBestiary() {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return blank();

    const data = JSON.parse(raw);
    return { seen: Array.isArray(data.seen) ? data.seen : [] };
  } catch (error) {
    return blank();
  }
}

function save(data) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(data));
  } catch (error) {
    // No storage: discoveries just will not survive a reload.
  }
}

/// Records a meeting with a monster and reports whether it is the first time.
export function markDiscovered(key) {
  if (!key) return false;

  const data = loadBestiary();
  if (data.seen.indexOf(key) !== -1) return false;

  data.seen.push(key);
  save(data);
  return true;
}

// A boss definition lives in one of the rosters, not in ENEMY_TYPES.
const BOSS_BY_KEY = Object.fromEntries(
  BOSS_TYPES.concat(ENDLESS_BOSSES).map((def) => [def.key, def])
);

/// Everything the archive needs: each entry with its stats and discovery state.
export function bestiaryState() {
  const data = loadBestiary();

  const items = BESTIARY.map((entry) => {
    const def = ENEMY_TYPES[entry.key] || BOSS_BY_KEY[entry.key];
    return {
      key: entry.key,
      name: entry.name,
      wave: entry.wave,
      desc: entry.desc,
      texture: def ? def.texture : 'grunt',
      stats: {
        hp: def ? def.hp : 0,
        speed: def ? def.speed : 0,
        damage: def ? def.damage : 0
      },
      done: data.seen.indexOf(entry.key) !== -1
    };
  });

  // The archive reads in the order the run meets them: wave by wave, with the
  // summoned mouse (wave 0) last.
  const rank = (wave) => (wave > 0 ? wave : 999);
  items.sort((a, b) => rank(a.wave) - rank(b.wave));

  return {
    total: items.length,
    found: items.filter((item) => item.done).length,
    items
  };
}
