// 扩大场地 + 重做地图 (v2): the arena is three screens wide and three screens
// tall. The ground is one quiet, solid earth-green with a whisper of noise — no
// tile pattern at all — and every prop is a whole picture set down as it is,
// kept sparse and around the edges so the middle of the village stays an open
// fighting ground.

// 场地大小: one and a half screens each way — half the last map's width and
// height — so the village is a tight scrap rather than a long trek.
export const WORLD_SCREENS = 1.5;

export function worldSize(viewW, viewH) {
  return {
    width: Math.max(320, Math.round(viewW * WORLD_SCREENS)),
    height: Math.max(320, Math.round(viewH * WORLD_SCREENS))
  };
}

// 素材: only whole, recognisable pictures. The libraries have no whole house,
// pond, fence or lantern art (only tilesets and UI panels), so per "认不准的
// 宁可不放" the village is dotted with a few whole plants, bushes and rocks.
export const WORLD_SPRITES = {
  'map-tree': { lib: 'item', name: 'Items-Resource-Plant', scale: 1.9 },
  'map-tree2': { lib: 'item', name: 'Items-Resource-Bush', scale: 1.8 },
  'map-rock': { lib: 'item', name: 'Items-Resource-Rock', scale: 2.0 }
};

// 可破坏物: whole item-library pictures that sit on the village ground and
// break under the hero's shots — a grass tuft, a bush, a clay pot and a wooden
// tub. None of them blocks a path or a body; they only take hits.
export const BREAKABLE_TYPES = {
  grass: { key: 'prop-grass', scale: 1.5, radius: 8 },
  bush: { key: 'prop-bush', scale: 1.25, radius: 11 },
  pot: { key: 'prop-pot', scale: 1.15, radius: 10 },
  tub: { key: 'prop-tub', scale: 1.6, radius: 11 }
};

// 数量克制: a restrained set per wave — grass, bush, pot and tub — so the
// field never turns into a hedge maze and the fighting stays readable. Cut
// down on request: five breakables a wave, one grass tuft among them.
const BREAKABLE_KINDS = [
  'grass',
  'bush', 'bush',
  'pot',
  'tub'
];

/// A fresh wave's breakables: spaced out, off the central fighting ground and
/// well clear of every obstacle, so they never block a path. The seed follows
/// the wave, so every wave scatters them somewhere new.
export function buildDestructibles(width, height, seed = 20261215, wave = 1, obstacles = []) {
  const rnd = lcg((seed + wave * 7919 + 13) % 2147483647);
  const cx = width / 2;
  const cy = height / 2;
  const openR = Math.min(width, height) * 0.27;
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
      if (Math.hypot(x - d.x, y - d.y) < r + d.radius + 30) return true;
    }
    return false;
  };

  for (let i = 0; i < BREAKABLE_KINDS.length; i++) {
    const def = BREAKABLE_TYPES[BREAKABLE_KINDS[i]];
    if (!def) continue;

    for (let attempt = 0; attempt < 40; attempt++) {
      const x = inset + rnd() * Math.max(1, width - inset * 2);
      const y = inset + rnd() * Math.max(1, height - inset * 2);
      // 不挡路: the middle of the field stays an open fighting ground.
      if (Math.hypot(x - cx, y - cy) < openR * 1.04) continue;
      if (blocked(x, y, def.radius)) continue;
      list.push({
        type: BREAKABLE_KINDS[i],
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

/// The village plan: five houses and two bamboo groves hugging the edges, a
/// pond on the right, a handful of trees, three short fence runs and a few
/// lanterns. The middle of the field is left wide open for the fight.
export function buildVillage(width, height, seed = 20261215) {
  const rnd = lcg(seed);
  const cx = width / 2;
  const cy = height / 2;
  const openR = Math.min(width, height) * 0.27;
  const padX = Math.max(70, width * 0.08);
  const padY = Math.max(90, height * 0.07);

  const obstacles = [];
  const props = [];
  const decor = [];

  const free = (x, y, r) => {
    if (x < 44 + r || y < 44 + r) return false;
    if (x > width - 44 - r || y > height - 44 - r) return false;
    if (Math.hypot(x - cx, y - cy) < openR + r) return false;
    for (const o of obstacles) {
      if (
        Math.abs(x - o.x) < o.w / 2 + r + 26 &&
        Math.abs(y - o.y) < o.h / 2 + r + 26
      ) {
        return false;
      }
    }
    return true;
  };

  const addProp = (key, x, y, w, h, solid = true) => {
    const def = WORLD_SPRITES[key];
    const scale = def ? def.scale : 1;
    props.push({ key, x, y, scale, dir: rnd() < 0.5 ? -1 : 1 });
    if (solid) {
      const rect = { x, y, w, h, kind: key };
      obstacles.push(rect);
    }
  };

  // 点缀: a few whole plants, bushes and rocks along the edges and corners —
  // every one is a picture you can name, and each one is a small blocker.
  // Kept down to five so the edges read as quiet ground, not a hedge.
  let placed = 0;
  for (let i = 0; i < 60 && placed < 5; i++) {
    const edge = Math.floor(rnd() * 4);
    const t = 0.08 + rnd() * 0.84;
    const inset = 74;
    const x =
      edge === 1
        ? inset
        : edge === 3
          ? width - inset
          : inset + t * (width - inset * 2);
    const y =
      edge === 0
        ? inset
        : edge === 2
          ? height - inset
          : inset + t * (height - inset * 2);
    if (!free(x, y, 26)) continue;
    const roll = rnd();
    const key = roll < 0.45 ? 'map-tree' : roll < 0.75 ? 'map-tree2' : 'map-rock';
    addProp(key, x, y, 26, 26, true);
    placed += 1;
  }

  // Decor tufts on the ground: only in the drawn noise, never as a pattern —
  // a dozen quiet marks, not a meadow.
  for (let i = 0; i < 12; i++) {
    const x = 30 + rnd() * (width - 60);
    const y = 30 + rnd() * (height - 60);
    decor.push({ x, y, a: 0.05 + rnd() * 0.06, r: 8 + rnd() * 20 });
  }

  return { width, height, cx, cy, openR, obstacles, props, decor };
}

/// Paints the ground once onto one canvas: a quiet, solid earth-green with a
/// whisper of speckle and a soft darker rim — no tile pattern anywhere.
export function paintVillage(canvas, plan) {
  const ctx = canvas.getContext('2d');
  const { width, height, cx, cy, openR, decor } = plan;
  const rnd = lcg(7717);

  ctx.fillStyle = GROUND_HEX;
  ctx.fillRect(0, 0, width, height);

  // Very faint broad blotches, so the floor is not one dead flat colour.
  for (let i = 0; i < 28; i++) {
    const x = rnd() * width;
    const y = rnd() * height;
    const r = 90 + rnd() * 190;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const light = rnd() < 0.5;
    g.addColorStop(0, light ? 'rgba(210,220,170,0.05)' : 'rgba(10,20,10,0.06)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // The open middle is a touch lighter, the rim a touch darker.
  const mid = ctx.createRadialGradient(cx, cy, openR * 0.4, cx, cy, height * 0.62);
  mid.addColorStop(0, 'rgba(230,235,200,0.05)');
  mid.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = mid;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = 'rgba(0,0,0,0.26)';
  ctx.fillRect(0, 0, width, 26);
  ctx.fillRect(0, height - 26, width, 26);
  ctx.fillRect(0, 0, 26, height);
  ctx.fillRect(width - 26, 0, 26, height);

  // Faint speckle: a few thousand tiny dots at very low alpha.
  const dots = Math.round((width * height) / 900);
  for (let i = 0; i < dots; i++) {
    const x = rnd() * width;
    const y = rnd() * height;
    const light = rnd() < 0.5;
    ctx.fillStyle = light ? 'rgba(220,225,190,0.07)' : 'rgba(10,16,10,0.09)';
    ctx.fillRect(x, y, 2, 2);
  }

  // Soft dark patches under the props are left to the scene; the ground also
  // carries a handful of very quiet grass marks.
  for (const d of decor) {
    ctx.fillStyle = `rgba(18,26,14,${d.a})`;
    ctx.beginPath();
    ctx.ellipse(d.x, d.y, d.r, d.r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
