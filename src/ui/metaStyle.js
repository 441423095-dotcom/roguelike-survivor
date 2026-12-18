// The material language the out-of-run screens share: the shop's cream paper,
// thin dark wood frame and dark brown inks, over the home village's night
// picture. The archive, the meta shop, the daily screen and the bestiary all
// paint themselves with these helpers.

// 配色: sampled from the shop kit — cream paper, dark wood, dark brown ink.
export const PAPER = 0xf8dbae;
export const PAPER_DIM = 0xdfc49c;
export const PAPER_TILE = 0xfbf1da;
export const TILE_EDGE = 0x5d3521;
export const FRAME = 0x2f1c12;
export const INK = '#3a2114';
export const SUB_INK = '#6d3b21';
export const GOLD_INK = '#8a4a10';
export const CREAM = '#fff3da';
export const CREAM_SUB = '#e8dcc0';

/// 夜景背景: the home village picture, cover-fit, under a dusk veil. If the
/// picture has not been loaded (a deep link straight into this screen) a plain
/// dark room stands in.
export function paintNightBackdrop(scene, W, H) {
  if (scene.textures.exists('home-bg')) {
    const bg = scene.add.image(W / 2, H / 2, 'home-bg').setDepth(0);
    bg.setScale(Math.max(W / bg.width, H / bg.height));
  } else {
    scene.add.rectangle(W / 2, H / 2, W, H, 0x241708, 1).setDepth(0);
  }
  scene.add.rectangle(W / 2, H / 2, W, H, 0x140c06, 0.62).setDepth(1);
}

/// 宣纸卡: cream paper with the cards' thin dark wood frame.
export function paintPaper(g, x, y, w, h, radius = 12, opts = {}) {
  const line = opts.line || 2;
  g.fillStyle(opts.fill || PAPER, opts.alpha !== undefined ? opts.alpha : 0.97);
  g.fillRoundedRect(x, y, w, h, radius);
  g.lineStyle(line, FRAME, 0.95);
  g.strokeRoundedRect(x + line / 2, y + line / 2, w - line, h - line, radius);
  if (opts.rim) {
    g.lineStyle(1.5, opts.rim, 0.6);
    g.strokeRoundedRect(x + 4, y + 4, w - 8, h - 8, Math.max(4, radius - 4));
  }
}

/// 图标小砖: the shop icon box — a small cream tile with its brown rim.
export function paintIconTile(g, x, y, size, radius) {
  g.fillStyle(PAPER_TILE, 1);
  g.fillRoundedRect(x - size / 2, y - size / 2, size, size, radius);
  g.lineStyle(1.5, TILE_EDGE, 0.9);
  g.strokeRoundedRect(x - size / 2, y - size / 2, size, size, radius);
}

/// 素材图: the item-library picture for a goal, never the line-drawn symbol.
/// Falls back through the upgrade art, the pack icon and finally the symbol.
export function artIcon(scene, name, x, y, size, depth = 3) {
  const key = scene.textures.exists(`art-${name}`)
    ? `art-${name}`
    : scene.textures.exists(`up-${name}`)
      ? `up-${name}`
      : scene.textures.exists(`item-${name}`)
        ? `item-${name}`
        : `icon-${name}`;

  if (scene.textures.exists(key) && Phaser.Textures.FilterMode) {
    const texture = scene.textures.get(key);
    if (texture && texture.setFilter) {
      texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
  }

  const img = scene.add.image(x, y, key).setDepth(depth);
  const scale = size / Math.max(img.width, img.height);
  img.setScale(scale);
  return img;
}
