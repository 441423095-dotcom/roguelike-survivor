// 扩大场地 + 重做地图: the arena is three screens wide and three screens tall.
// The village is pre-rendered once into a canvas texture from the ui-library
// tilesets (stone plaza, dirt roads, grass, pond, houses, bamboo, fences and
// lanterns), and its solid pieces are handed back as obstacle rectangles for
// the physics blockers.

export const WORLD_SCREENS = 3;

export function worldSize(viewW, viewH) {
  return {
    width: Math.max(320, Math.round(viewW * WORLD_SCREENS)),
    height: Math.max(320, Math.round(viewH * WORLD_SCREENS))
  };
}

// 素材: the tileset sheets this map is built from, loaded from ui-library.
export const TILESET_KEYS = {
  floor: 'Backgrounds-Tilesets-TilesetFloor',
  house: 'Backgrounds-Tilesets-TilesetHouse',
  nature: 'Backgrounds-Tilesets-TilesetNature',
  water: 'Backgrounds-Tilesets-TilesetWater',
  field: 'Backgrounds-Tilesets-TilesetField'
};

const TILE = 16;

function lcg(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// ---------------------------------------------------------------- tile pick

// One analysis canvas is reused for every tile sample.
let probe = null;

function tileStats(img, tx, ty) {
  if (!probe) {
    probe = document.createElement('canvas');
    probe.width = TILE;
    probe.height = TILE;
  }
  const ctx = probe.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, TILE, TILE);
  ctx.drawImage(img, tx * TILE, ty * TILE, TILE, TILE, 0, 0, TILE, TILE);
  const d = ctx.getImageData(0, 0, TILE, TILE).data;
  let cov = 0;
  let r = 0;
  let g = 0;
  let b = 0;
  let sq = 0;
  let n = 0;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a < 128) continue;
    const lr = d[i];
    const lg = d[i + 1];
    const lb = d[i + 2];
    cov += 1;
    r += lr;
    g += lg;
    b += lb;
    n += 1;
  }
  if (n === 0) return null;
  r /= n;
  g /= n;
  b /= n;
  const lum = (r + g + b) / 3;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue;
    const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
    sq += (l - lum) * (l - lum);
  }
  return {
    tx,
    ty,
    cov: cov / (TILE * TILE),
    r,
    g,
    b,
    lum,
    flat: Math.sqrt(sq / n)
  };
}

function scan(img) {
  if (!img) return [];
  const cols = Math.floor(img.width / TILE);
  const rows = Math.floor(img.height / TILE);
  const out = [];
  for (let ty = 0; ty < rows; ty++) {
    for (let tx = 0; tx < cols; tx++) {
      const s = tileStats(img, tx, ty);
      if (s && s.cov > 0.9 && s.cov < 1.7) out.push(s);
    }
  }
  return out;
}

function bestBlock(img, cols, rows, score) {
  if (!img) return null;
  const gw = Math.floor(img.width / TILE);
  const gh = Math.floor(img.height / TILE);
  if (gw < cols || gh < rows) return null;
  let best = null;
  let top = -1;
  for (let ty = 0; ty + rows <= gh; ty++) {
    for (let tx = 0; tx + cols <= gw; tx++) {
      let v = 0;
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const s = tileStats(img, tx + i, ty + j);
          v += s ? s.cov : 0;
        }
      }
      v = v / (cols * rows);
      const adjustment = score ? score(tx, ty) : 0;
      if (v + adjustment > top) {
        top = v + adjustment;
        best = { img, sx: tx * TILE, sy: ty * TILE, w: cols * TILE, h: rows * TILE };
      }
    }
  }
  return best;
}

/// Picks the ground and object tiles out of the tileset pictures by reading
/// their pixels once: green flat tiles for grass, brown for the dirt road, low
/// colour for the flagstones, blue for the pond; the densest blocks of the
/// house and nature sheets are the houses and the bamboo.
export function pickTiles(images) {
  const floor = scan(images.floor);
  const water = scan(images.water);
  const pick = (list, test, limit) =>
    list.filter(test).slice(0, limit).map((s) => ({ img: images.floor, sx: s.tx * TILE, sy: s.ty * TILE }));

  let grass = pick(
    floor,
    (s) => s.g > s.r + 8 && s.g > s.b + 8 && s.flat < 46,
    6
  );
  let dirt = pick(
    floor,
    (s) => s.r >= s.g && s.r > s.b + 22 && s.flat < 42,
    4
  );
  let stone = pick(
    floor,
    (s) => Math.max(s.r, s.g, s.b) - Math.min(s.r, s.g, s.b) < 30 && s.lum > 80 && s.lum < 200 && s.flat < 44,
    6
  );

  const anyFloor = floor.map((s) => ({ img: images.floor, sx: s.tx * TILE, sy: s.ty * TILE }));
  if (grass.length === 0 && anyFloor.length > 0) grass = [anyFloor[0]];
  if (dirt.length === 0) dirt = grass;
  if (stone.length === 0) stone = anyFloor.length > 0 ? anyFloor.slice(0, 2) : dirt;

  let pond = water
    .filter((s) => s.b > s.r + 18 && s.b >= s.g - 6)
    .slice(0, 4)
    .map((s) => ({ img: images.water, sx: s.tx * TILE, sy: s.ty * TILE }));
  if (pond.length === 0) pond = stone;

  const house =
    bestBlock(images.house, 4, 3, null) || bestBlock(images.house, 3, 2, null);
  const bamboo = bestBlock(
    images.nature,
    2,
    3,
    (tx, ty) => {
      const s = tileStats(images.nature, tx, ty);
      return s && s.g > s.r ? 0.25 : 0;
    }
  );

  // 栅栏 and 灯笼: a fence is a light, partly open tile from the field sheet;
  // a lantern is the warmest bright tile of the house sheet.
  let fence = null;
  if (images.field) {
    let best = null;
    let score = -1;
    const cols = Math.floor(images.field.width / TILE);
    const rows = Math.floor(images.field.height / TILE);
    for (let ty = 0; ty < rows; ty++) {
      for (let tx = 0; tx < cols; tx++) {
        const s = tileStats(images.field, tx, ty);
        if (!s || s.cov < 0.3 || s.cov > 0.9 || s.lum < 60) continue;
        const v = s.cov - Math.abs(s.flat - 30) / 100;
        if (v > score) {
          score = v;
          fence = { img: images.field, sx: tx * TILE, sy: ty * TILE };
        }
      }
    }
  }
  if (!fence) fence = bamboo || house || null;

  let lantern = null;
  if (images.house) {
    let best = -1;
    const cols = Math.floor(images.house.width / TILE);
    const rows = Math.floor(images.house.height / TILE);
    for (let ty = 0; ty < rows; ty++) {
      for (let tx = 0; tx < cols; tx++) {
        const s = tileStats(images.house, tx, ty);
        if (!s || s.cov < 0.5) continue;
        const warm = s.r + s.g * 0.6 - s.b * 1.4;
        if (s.r > 150 && warm > best) {
          best = warm;
          lantern = { img: images.house, sx: tx * TILE, sy: ty * TILE };
        }
      }
    }
  }
  if (!lantern) lantern = fence;

  return { grass, dirt, stone, pond, house, bamboo, fence, lantern };
}

// ------------------------------------------------------------------ layout

/// The village plan, seeded so every run builds the same plaza: a stone square
/// in the middle, dirt roads out to the four edges, a pond, six houses, three
/// bamboo groves, fences along the water and lanterns down the roads.
export function buildVillage(width, height, seed = 20261215) {
  const rnd = lcg(seed);
  const cx = width / 2;
  const cy = height / 2;
  const r = Math.round(Math.min(width, height) * 0.24);
  const road = Math.round(Math.min(width, height) * 0.035);
  const plaza = { x: cx, y: cy, r };
  const pond = {
    x: Math.round(width * 0.74),
    y: Math.round(height * 0.2),
    rx: Math.round(Math.min(width, height) * 0.13),
    ry: Math.round(Math.min(width, height) * 0.09)
  };

  const obstacles = [];
  const houses = [];
  const bamboo = [];
  const fences = [];
  const lanterns = [];
  const decor = [];

  // Houses ring the plaza, kept clear of the roads and the pond.
  const houseW = 76;
  const houseH = 58;
  const baseAngles = [0.5, 1.15, 1.9, 2.55, 3.3, 4.0, 4.7, 5.4];
  for (let i = 0; i < baseAngles.length && houses.length < 6; i++) {
    const a = baseAngles[i] + (rnd() - 0.5) * 0.18;
    const d = r + 120 + rnd() * 40;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    if (x < 70 || x > width - 70 || y < 80 || y > height - 80) continue;
    if (onRoad(x, y, cx, cy, road + 26)) continue;
    const pw = pond.rx + houseW / 2 + 24;
    const ph = pond.ry + houseH / 2 + 24;
    if (Math.abs(x - pond.x) < pw && Math.abs(y - pond.y) < ph) continue;
    const rect = { kind: 'house', x, y, w: houseW, h: houseH };
    houses.push(rect);
    obstacles.push(rect);
  }

  // Bamboo groves in the corners.
  const corners = [
    [0.13, 0.1, 3],
    [0.87, 0.44, 3],
    [0.14, 0.62, 3],
    [0.82, 0.86, 4]
  ];
  for (const [fx, fy, count] of corners) {
    for (let i = 0; i < count; i++) {
      const x = Math.round(width * (fx + (rnd() - 0.5) * 0.1));
      const y = Math.round(height * (fy + (rnd() - 0.5) * 0.05));
      if (clusterBlocked(x, y, 22, obstacles, plaza, pond)) continue;
      if (onRoad(x, y, cx, cy, road + 22)) continue;
      const rect = { kind: 'bamboo', x, y, w: 32, h: 48 };
      bamboo.push(rect);
      obstacles.push(rect);
    }
  }

  // Pond body is a solid ellipse drawn from the tile map, so its obstacle is a
  // rectangle just inside the water's edge.
  obstacles.push({
    kind: 'pond',
    x: pond.x,
    y: pond.y,
    w: Math.round(pond.rx * 1.45),
    h: Math.round(pond.ry * 1.45)
  });

  // Fences beside the pond and along one road, low and solid.
  const fence = (x, y, w, h) => {
    const rect = { kind: 'fence', x, y, w, h };
    fences.push(rect);
    obstacles.push(rect);
  };
  fence(pond.x, pond.y + pond.ry + 12, Math.min(96, pond.rx * 1.4), 10);
  fence(cx + road + 30, cy - r - 60, 10, 64);
  fence(cx - road - 30, cy + r + 60, 10, 64);

  // Lanterns line the two roads, out of everyone's way.
  for (let d = r + 70; d < Math.max(width, height) * 0.55; d += 170) {
    for (const s of [-1, 1]) {
      const lx = cx + s * (road + 16);
      const ly = cy + d;
      if (ly < height - 40) lanterns.push({ x: lx, y: ly });
      const hx = cx + d;
      const hy = cy + s * (road + 16);
      if (hx < width - 40) lanterns.push({ x: hx, y: hy });
    }
  }

  // Decor tufts: sparse, away from the plaza, the roads and the obstacles.
  for (let i = 0; i < 70; i++) {
    const x = 24 + rnd() * (width - 48);
    const y = 24 + rnd() * (height - 48);
    const dp = Math.hypot(x - cx, y - cy);
    if (dp < r + 20) continue;
    if (onRoad(x, y, cx, cy, road + 8) && rnd() < 0.8) continue;
    if (clusterBlocked(x, y, 12, obstacles, plaza, pond)) continue;
    decor.push({ x, y, t: rnd() < 0.5 ? 0 : 1, a: 0.55 + rnd() * 0.3 });
  }

  return {
    width,
    height,
    plaza,
    pond,
    road,
    houses,
    bamboo,
    fences,
    lanterns,
    decor,
    obstacles
  };
}

function onRoad(x, y, cx, cy, half) {
  return Math.abs(x - cx) <= half || Math.abs(y - cy) <= half;
}

function clusterBlocked(x, y, pad, obstacles, plaza, pond) {
  if (Math.hypot(x - plaza.x, y - plaza.y) < plaza.r + pad) return true;
  const px = (x - pond.x) / (pond.rx + pad);
  const py = (y - pond.y) / (pond.ry + pad);
  if (px * px + py * py < 1) return true;
  for (const o of obstacles) {
    if (
      Math.abs(x - o.x) < o.w / 2 + pad &&
      Math.abs(y - o.y) < o.h / 2 + pad
    ) {
      return true;
    }
  }
  return false;
}

// ------------------------------------------------------------------ painter

function drawTile(ctx, t, x, y, scale = 1) {
  if (!t) return;
  ctx.drawImage(t.img, t.sx, t.sy, TILE, TILE, x, y, TILE * scale, TILE * scale);
}

/// Paints the whole village onto one canvas, once: stone plaza with a rim, dirt
/// roads out to the edges, textured grass with darker and lighter patches, the
/// pond, then the houses, bamboo, fences, lanterns and decor on top.
export function paintVillage(canvas, plan, tiles) {
  const ctx = canvas.getContext('2d');
  const { width, height, plaza, pond, road } = plan;
  const rnd = lcg(9973);

  ctx.fillStyle = '#8a6a3c';
  ctx.fillRect(0, 0, width, height);

  const noiseAt = (x, y) => {
    const a = Math.sin(x * 0.011 + 1.7) + Math.sin(y * 0.013 + 0.4);
    const b = Math.sin((x + y) * 0.027 + 2.2) + Math.sin((x - y) * 0.021 + 0.9);
    return (a + b * 0.5) / 3;
  };

  for (let y = 0; y < height; y += TILE) {
    for (let x = 0; x < width; x += TILE) {
      const mx = x + TILE / 2;
      const my = y + TILE / 2;
      const pd = Math.hypot(mx - plaza.x, my - plaza.y);
      const inPond =
        ((mx - pond.x) * (mx - pond.x)) / (pond.rx * pond.rx) +
          ((my - pond.y) * (my - pond.y)) / (pond.ry * pond.ry) <
        1;
      const onPath =
        Math.abs(mx - plaza.x) <= road || Math.abs(my - plaza.y) <= road;
      const n = noiseAt(x, y);
      const pick = (list) => list[Math.floor(rnd() * list.length)];

      let tile;
      if (inPond) {
        tile = pick(tiles.pond);
      } else if (pd <= plaza.r) {
        // 石板广场: stone with a darker ring near the edge.
        tile = pick(tiles.stone);
        if (pd > plaza.r - 18) {
          ctx.fillStyle = 'rgba(20,12,6,0.28)';
          ctx.fillRect(x, y, TILE, TILE);
        }
      } else if (onPath) {
        tile = pick(tiles.dirt);
        if (Math.abs(mx - plaza.x) > road - 4 || Math.abs(my - plaza.y) > road - 4) {
          ctx.fillStyle = 'rgba(60,38,16,0.22)';
          ctx.fillRect(x, y, TILE, TILE);
        }
      } else {
        // 草地: mixed shades, with a darker patch where the noise dips.
        tile = pick(tiles.grass);
        if (n < -0.25) {
          ctx.fillStyle = 'rgba(24,60,20,0.22)';
          ctx.fillRect(x, y, TILE, TILE);
        } else if (n > 0.35) {
          ctx.fillStyle = 'rgba(255,240,160,0.08)';
          ctx.fillRect(x, y, TILE, TILE);
        } else if (n > 0.2 && rnd() < 0.3) {
          tile = pick(tiles.dirt);
        }
      }
      drawTile(ctx, tile, x, y);
    }
  }

  // 木屋
  if (tiles.house) {
    for (const h of plan.houses) {
      ctx.fillStyle = 'rgba(20,10,4,0.35)';
      ctx.fillRect(h.x - h.w / 2 + 4, h.y - h.h / 2 + 6, h.w, h.h);
      ctx.drawImage(tiles.house.img, tiles.house.sx, tiles.house.sy, tiles.house.w, tiles.house.h, h.x - h.w / 2, h.y - h.h / 2, h.w, h.h);
    }
  }

  // 竹林
  if (tiles.bamboo) {
    for (const b of plan.bamboo) {
      ctx.fillStyle = 'rgba(20,10,4,0.3)';
      ctx.fillRect(b.x - b.w / 2 + 3, b.y - b.h / 2 + 5, b.w, b.h);
      ctx.drawImage(tiles.bamboo.img, tiles.bamboo.sx, tiles.bamboo.sy, tiles.bamboo.w, tiles.bamboo.h, b.x - b.w / 2, b.y - b.h / 2, b.w, b.h);
    }
  }

  // 栅栏
  if (tiles.fence) {
    for (const f of plan.fences) {
      const horiz = f.w >= f.h;
      const step = TILE;
      const len = horiz ? f.w : f.h;
      for (let d = 0; d < len; d += step) {
        const x = horiz ? f.x - f.w / 2 + d : f.x - TILE / 2;
        const y = horiz ? f.y - TILE / 2 : f.y - f.h / 2 + d;
        drawTile(ctx, tiles.fence, x, y);
        ctx.fillStyle = 'rgba(20,10,4,0.25)';
        ctx.fillRect(x, horiz ? y + TILE - 3 : y, horiz ? TILE : 3, horiz ? 3 : TILE);
      }
    }
  }

  // 灯笼 (and a warm patch under each one)
  if (tiles.lantern) {
    for (const l of plan.lanterns) {
      ctx.fillStyle = 'rgba(255,190,90,0.16)';
      ctx.beginPath();
      ctx.arc(l.x, l.y, 14, 0, Math.PI * 2);
      ctx.fill();
      drawTile(ctx, tiles.lantern, l.x - TILE / 2, l.y - TILE / 2, 1.2);
    }
  }

  // Decor tufts, sparse.
  if (tiles.grass.length > 0) {
    for (const d of plan.decor) {
      ctx.globalAlpha = d.a;
      const t = tiles.grass[d.t % tiles.grass.length];
      ctx.drawImage(t.img, t.sx, t.sy, TILE, TILE, d.x - TILE / 2, d.y - TILE / 2, TILE, TILE);
      ctx.globalAlpha = 1;
    }
  }
}
