// 空旷战场: the fighting ground is a clean, quiet earth-green with no props,
// speckles or border bands scattered over it. The only things set on the ground
// are a few breakables — a tree or a clay pot — that refresh now and then and
// break under the hero's shots for coins or a healing fruit.

// 场地大小: one and a half screens each way, so the village is a tight scrap.
export const WORLD_SCREENS = 1.5;

export function worldSize(viewW, viewH) {
  return {
    width: Math.max(320, Math.round(viewW * WORLD_SCREENS)),
    height: Math.max(320, Math.round(viewH * WORLD_SCREENS))
  };
}

// 地图装饰: the village props are gone — nothing decorative stands on the
// ground any more, so no whole-picture sprites are loaded for the map.
export const WORLD_SPRITES = {};

// 可破坏物: a whole tree and a clay pot from the item library. They sit on the
// clean ground and break under the hero's shots for coins or a healing fruit;
// neither blocks a path or a body, they only take hits.
export const BREAKABLE_TYPES = {
  tree: { key: 'prop-tree', scale: 2.2, radius: 16 },
  pot: { key: 'prop-pot', scale: 1.2, radius: 10 }
};

const EMPTY_PLAN_OPEN = 0.27;

export const GROUND_COLOR = 0x4a5642;
export const GROUND_HEX = '#4a5642';

function lcg(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/// The village plan: no props, no decor, no obstacles — just the empty ground
/// and its open middle, sized for the panel.
export function buildVillage(width, height, seed = 20261215) {
  return {
    width,
    height,
    cx: width / 2,
    cy: height / 2,
    openR: Math.min(width, height) * EMPTY_PLAN_OPEN,
    obstacles: [],
    props: [],
    decor: []
  };
}

/// 地面: one clean, flat earth-green. No blotches, speckle, rim or grass marks
/// — the floor stays quiet under the fight.
export function paintVillage(canvas, plan) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.fillStyle = GROUND_HEX;
  ctx.fillRect(0, 0, plan.width, plan.height);
}

/// 偶尔刷新: most waves bring one to three breakables — a tree or a pot —
/// off the central fighting ground and well clear of each other. The seed
/// follows the wave, so every wave scatters them somewhere new. Each copy of
/// 园艺手册 lifts how often a wave refreshes at all, and how often a second
/// or a third one turns up. The whole map never holds more than three.
export function buildDestructibles(
  width,
  height,
  seed = 20261215,
  wave = 1,
  obstacles = [],
  manual = 0
) {
  const rnd = lcg((seed + wave * 7919 + 13) % 2147483647);
  const cx = width / 2;
  const cy = height / 2;
  const openR = Math.min(width, height) * EMPTY_PLAN_OPEN;
  const inset = 42;
  const list = [];

  const blocked = (x, y, r) => {
    for (const o of obstacles) {
      if (
        Math.abs(x - o.x) < o.w / 2 + r + 6 &&
        Math.abs(y - o.y) < o.h / 2 + r + 6
      ) {
        return true;
      }
    }
    for (const d of list) {
      if (Math.hypot(x - d.x, y - d.y) < r + d.radius + 60) return true;
    }
    return false;
  };

  const m = Math.max(0, manual || 0);
  if (rnd() > Math.min(0.95, 0.55 + 0.18 * m)) return list;

  const roll = rnd() + 0.12 * m;
  const count = roll < 0.62 ? 1 : roll < 0.93 ? 2 : 3;
  const kinds = ['tree', 'pot'];

  for (let i = 0; i < count; i++) {
    const type = kinds[Math.floor(rnd() * kinds.length)];
    const def = BREAKABLE_TYPES[type];
    if (!def) continue;

    for (let attempt = 0; attempt < 40; attempt++) {
      const x = inset + rnd() * Math.max(1, width - inset * 2);
      const y = inset + rnd() * Math.max(1, height - inset * 2);
      // 不挡路: the middle of the field stays an open fighting ground.
      if (Math.hypot(x - cx, y - cy) < openR * 1.04) continue;
      if (blocked(x, y, def.radius)) continue;
      list.push({
        type,
        key: def.key,
        x,
        y,
        scale: def.scale,
        radius: def.radius,
        dir: rnd() < 0.5 ? -1 : 1
      });
      break;
    }
  }

  return list;
}
