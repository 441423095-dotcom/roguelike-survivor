// 扩大场地 + 重做地图 (v2): the arena is three screens wide and three screens
// tall. The ground is one quiet, solid earth-green with a whisper of noise — no
// tile pattern at all — and every prop is a whole picture set down as it is,
// kept sparse and around the edges so the middle of the village stays an open
// fighting ground.

export const WORLD_SCREENS = 3;

export function worldSize(viewW, viewH) {
  return {
    width: Math.max(320, Math.round(viewW * WORLD_SCREENS)),
    height: Math.max(320, Math.round(viewH * WORLD_SCREENS))
  };
}

// 素材: whole pictures, never tileset slices. `fw`/`fh` only cut a single
// complete frame out of an animated sheet (a mill, a water ripple); every other
// prop is loaded as one plain image and drawn at its own natural size.
export const WORLD_SPRITES = {
  'map-house': {
    lib: 'ui',
    name: 'Backgrounds-Animated-WaterMill-Watermill_A_34x36',
    fw: 34,
    fh: 36,
    scale: 2.1
  },
  'map-pond': {
    lib: 'ui',
    name: 'Backgrounds-Animated-Water Ripples-SpriteSheet16x16',
    fw: 16,
    fh: 16,
    scale: 4.4
  },
  'map-fence': {
    lib: 'ui',
    name: 'Ui-Receptacle-Receptacle Rectangle-BackgroundBamboo',
    scale: 0.95
  },
  'map-lantern': {
    lib: 'ui',
    name: 'Ui-Receptacle-Receptacle Sphere-BackgroundRed',
    scale: 0.95
  },
  'map-tree': { lib: 'item', name: 'Items-Resource-Bush', scale: 1.9 },
  'map-tree2': { lib: 'item', name: 'Items-Resource-Plant', scale: 1.7 },
  'map-bamboo': { lib: 'fx', name: 'Particle-Bamboo', scale: 1.9 }
};

// The quiet ground: one muted deep green, with this much faint speckle.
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

  // 房屋: four corners and one on the top edge, each a whole mill picture.
  const houses = [
    [padX, padY + 20],
    [width - padX, padY + 20],
    [padX + 10, height - padY - 30],
    [width - padX - 10, height - padY - 30],
    [cx + (rnd() < 0.5 ? -1 : 1) * width * 0.2, padY * 0.9]
  ];
  for (const [x, y] of houses) {
    if (!free(x, y, 46)) continue;
    addProp('map-house', x, y, 68, 72, true);
  }

  // 竹林: two whole bamboo rows, away from the houses.
  const groves = [
    [width * 0.14, cy - height * 0.12],
    [width * 0.86, cy + height * 0.24],
    [cx, height - padY * 0.8]
  ];
  for (const [gx, gy] of groves) {
    if (!free(gx, gy, 70)) continue;
    addProp('map-bamboo', gx, gy, 150, 34, true);
  }

  // 水池: one wide patch of water on the right, two whole ripple frames.
  const pond = {
    x: width - padX - 30,
    y: cy + height * 0.02,
    rx: 62,
    ry: 76
  };
  if (free(pond.x, pond.y, 60)) {
    props.push({ key: 'map-pond', x: pond.x - 16, y: pond.y - 22, scale: 4.8, dir: 1 });
    props.push({ key: 'map-pond', x: pond.x + 14, y: pond.y + 6, scale: 4.8, dir: -1 });
    props.push({ key: 'map-pond', x: pond.x - 12, y: pond.y + 38, scale: 4.8, dir: 1 });
    obstacles.push({ x: pond.x, y: pond.y, w: 104, h: 124, kind: 'pond' });
  }

  // 栅栏: three short runs of two whole bamboo panels each.
  const fences = [
    [pond.x - 20, pond.y - 88, 1],
    [cx - width * 0.26, cy + height * 0.18, 0],
    [cx + width * 0.28, cy - height * 0.2, 0]
  ];
  for (const [fx, fy, vertical] of fences) {
    if (!free(fx, fy, 44)) continue;
    for (let i = 0; i < 2; i++) {
      const x = fx + (vertical ? 0 : (i === 0 ? -18 : 18));
      const y = fy + (vertical ? (i === 0 ? -24 : 24) : 0);
      props.push({ key: 'map-fence', x, y, scale: 0.95, dir: 1 });
    }
    obstacles.push({
      x: fx,
      y: fy,
      w: vertical ? 34 : 76,
      h: vertical ? 86 : 52,
      kind: 'fence'
    });
  }

  // 树: a handful of whole shrubs near the edges, each a small blocker.
  let trees = 0;
  for (let i = 0; i < 30 && trees < 7; i++) {
    const x = 60 + rnd() * (width - 120);
    const y = 60 + rnd() * (height - 120);
    if (!free(x, y, 24)) continue;
    addProp(rnd() < 0.55 ? 'map-tree' : 'map-tree2', x, y, 30, 30, true);
    trees += 1;
  }

  // 灯笼: a few whole lanterns along the edges, no collision.
  let lanterns = 0;
  for (let i = 0; i < 30 && lanterns < 6; i++) {
    const edge = Math.floor(rnd() * 4);
    const t = 0.12 + rnd() * 0.76;
    const inset = 76;
    const x =
      edge === 1 ? inset : edge === 3 ? width - inset : inset + t * (width - inset * 2);
    const y =
      edge === 0 ? inset : edge === 2 ? height - inset - 8 : inset + t * (height - inset * 2);
    if (!free(x, y, 16)) continue;
    props.push({ key: 'map-lantern', x, y, scale: 0.95, dir: 1 });
    lanterns += 1;
  }

  // Decor tufts on the ground: only in the drawn noise, never as a pattern.
  for (let i = 0; i < 26; i++) {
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
