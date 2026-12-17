// A wide, tappable button styled as a wooden sign board: dark wood face,
// carved edge and a thin gold inner line, pressed state darkens the wood.
// Input is handled by a Zone on top, which is a plain rectangle hit area and
// never fights the graphics.
//
// Returns { items, zone } so callers can show or hide the whole button at once.

import { FONT } from './style.js';

export function makeButton(scene, opts) {
  const {
    x,
    y,
    width,
    height,
    icon = null,
    label = '',
    accent = 0xc8402a,
    fill = 0x3a2817,
    fontSize = 17,
    depth = 10,
    // A quiet button is a physical key rather than a lit sign: no halo, a
    // near-black face at half strength and a hairline edge. quietStrength
    // scales the edge brightness so one of a row can read as the primary.
    quiet = false,
    quietStrength = 1,
    textColor = null,
    onPress
  } = opts;

  const radius = Math.min(10, Math.round(height * 0.22));
  const left = x - width / 2;
  const top = y - height / 2;
  const items = [];

  const g = scene.add.graphics().setDepth(depth);
  items.push(g);

  const paint = (pressed) => {
    g.clear();
    // Drop shadow, then the board.
    g.fillStyle(0x140b05, 0.45);
    g.fillRoundedRect(left, top + 3, width, height, radius);
    g.fillStyle(pressed ? 0x54381e : fill, quiet ? 0.78 : 0.96);
    g.fillRoundedRect(left, top, width, height, radius);
    // Wood grain: two faint horizontal streaks.
    g.lineStyle(1, 0x000000, 0.14);
    g.lineBetween(left + 8, top + height * 0.34, left + width - 8, top + height * 0.34);
    g.lineBetween(left + 8, top + height * 0.68, left + width - 8, top + height * 0.68);
    // Carved outer edge in the accent, thin gold inner line.
    g.lineStyle(2.5, accent, quiet ? 0.55 * quietStrength : 0.95);
    g.strokeRoundedRect(left + 1, top + 1, width - 2, height - 2, radius);
    g.lineStyle(1, 0xe8b34b, quiet ? 0.3 * quietStrength : 0.55);
    g.strokeRoundedRect(left + 4, top + 4, width - 8, height - 8, Math.max(3, radius - 3));
  };

  const ink = textColor || (quiet ? '#e0d2ae' : '#fff3d6');

  paint(false);

  const iconSize = Math.min(height * 0.5, 26);
  let image = null;
  if (icon) {
    image = scene.add
      .image(label ? left + height * 0.52 : x, y, `icon-${icon}`)
      .setDisplaySize(iconSize, iconSize)
      .setTint(accent)
      .setDepth(depth);
    items.push(image);
  }

  let text = null;
  if (label) {
    text = scene.add
      .text(icon ? left + height * 0.95 : x, y, label, {
        fontFamily: FONT,
        fontSize: `${fontSize}px`,
        color: ink,
        fontStyle: '600'
      })
      .setOrigin(icon ? 0 : 0.5, 0.5)
      .setDepth(depth);
    text.setShadow(0, 1, '#140b05', 2, false, true);
    items.push(text);
  }

  const zone = scene.add.zone(x, y, width, height).setDepth(depth).setInteractive();

  const setPressed = (pressed) => {
    paint(pressed);
    if (image) image.setAlpha(pressed ? 1 : 0.9);
    if (text) {
      text.setColor(pressed ? '#ffffff' : ink);
    }
  };

  zone.on('pointerdown', () => {
    setPressed(true);
    if (onPress) onPress();
  });
  zone.on('pointerup', () => setPressed(false));
  zone.on('pointerout', () => setPressed(false));
  items.push(zone);

  return { items, zone, paint: setPressed };
}

// 朱红大按钮: drawn in code after shop-button.png — a vermilion key with a
// lit top band, a darker seam, a wooden base under a primary key and bold
// cream text. Shared by the title, the character select and the shop.
const BUTTON_FILL = 0xd03616;
const BUTTON_TOP = 0xef4e22;
const BUTTON_SHADE = 0x7a1a0b;
const BUTTON_EDGE = 0x3a120c;
const BUTTON_BASE = 0x5a2e16;
const BUTTON_INK = '#ffe9c4';

export function vermilionButton(scene, opt) {
  const {
    x,
    y,
    width,
    height,
    icon = null,
    label = '',
    fontSize = 17,
    depth = 10,
    primary = true,
    onPress
  } = opt;

  const radius = Math.min(11, Math.round(height * 0.3));
  const left = x - width / 2;
  const top = y - height / 2;
  const lift = primary ? Math.max(2, Math.round(height * 0.14)) : 1;
  const items = [];

  const g = scene.add.graphics().setDepth(depth);
  items.push(g);

  const paint = (pressed) => {
    g.clear();
    // Drop shadow, then the wooden base under a primary key.
    g.fillStyle(0x0d0604, 0.45);
    g.fillRoundedRect(left + 1, top + lift + 2, width, height, radius);
    if (primary) {
      g.fillStyle(BUTTON_BASE, 0.98);
      g.fillRoundedRect(left + 2, top + lift, width - 4, height - 2, radius);
    }
    // Body, pressed a shade darker.
    const bodyTop = top + (pressed ? 1 : 0);
    g.fillStyle(pressed ? 0xb02a10 : primary ? BUTTON_FILL : 0x7a2c18, 1);
    g.fillRoundedRect(
      left + 1,
      bodyTop + 1,
      width - 2,
      height - lift - 2,
      radius
    );
    // Lit top band and the dark seam across the lower third.
    g.fillStyle(
      pressed ? 0xc8401c : primary ? BUTTON_TOP : 0x98442c,
      primary ? 0.95 : 0.75
    );
    g.fillRoundedRect(
      left + 4,
      bodyTop + Math.max(2, height * 0.09),
      width - 8,
      Math.max(2, height * 0.2),
      Math.min(radius, 6)
    );
    g.fillStyle(BUTTON_SHADE, primary ? 0.72 : 0.55);
    g.fillRoundedRect(
      left + 3,
      bodyTop + height * 0.68,
      width - 6,
      Math.max(2, height * 0.2),
      Math.min(radius, 6)
    );
    // Carved outline.
    g.lineStyle(Math.max(1.5, height * 0.055), BUTTON_EDGE, 0.95);
    g.strokeRoundedRect(
      left + 1,
      bodyTop + 1,
      width - 2,
      height - lift - 2,
      radius
    );
  };
  paint(false);

  const iconSize = Math.round(Math.min(height * 0.46, 26));
  const centerY = y - (primary ? lift * 0.4 : 0);

  let image = null;
  if (icon) {
    image = scene.add
      .image(x, centerY, `icon-${icon}`)
      .setDisplaySize(iconSize, iconSize)
      .setTint(primary ? 0xffe9c4 : 0xffd6b0)
      .setDepth(depth + 1);
    items.push(image);
  }

  let text = null;
  if (label) {
    text = scene.add
      .text(x, centerY, label, {
        fontFamily: FONT,
        fontSize: `${fontSize}px`,
        color: BUTTON_INK,
        fontStyle: 'bold'
      })
      .setOrigin(0.5, 0.5)
      .setDepth(depth + 1)
      .setStroke('#4a1108', Math.max(1, Math.round(fontSize * 0.14)));
    items.push(text);
  }

  // Center the icon and the label as one pair, and step the label down if
  // it would still run over the button's own edge.
  const gap = Math.max(3, Math.round(fontSize * 0.35));
  if (image && text) {
    const room = width - 8 - iconSize - gap;
    if (text.width > room) {
      text.setFontSize(Math.max(8, Math.round(fontSize * (room / text.width))));
    }
    const total = iconSize + gap + text.width;
    const startX = x - total / 2;
    image.setX(startX + iconSize / 2);
    text.setX(startX + iconSize + gap);
    text.setOrigin(0, 0.5);
  } else if (image) {
    image.setX(x);
  } else if (text) {
    const room = width - 8;
    if (text.width > room) {
      text.setFontSize(Math.max(8, Math.round(fontSize * (room / text.width))));
    }
  }

  const zone = scene.add
    .zone(x, y, width, height)
    .setDepth(depth)
    .setInteractive();
  zone.on('pointerdown', () => {
    paint(true);
    if (image) image.setAlpha(0.92);
    if (onPress) onPress();
  });
  zone.on('pointerup', () => {
    paint(false);
    if (image) image.setAlpha(1);
  });
  zone.on('pointerout', () => {
    paint(false);
    if (image) image.setAlpha(1);
  });
  items.push(zone);

  return { items, zone, paint };
}

// 奶油纸面按钮: the shop-card look as a key — cream paper, a thin dark wood
// frame, a lit band along the top and dark brown ink. The title's side doors
// wear this instead of the old neon outlines.
export function paperButton(scene, opt) {
  const {
    x,
    y,
    width,
    height,
    icon = null,
    label = '',
    fontSize = 13,
    depth = 10,
    onPress
  } = opt;

  const radius = Math.min(9, Math.round(height * 0.28));
  const left = x - width / 2;
  const top = y - height / 2;
  const items = [];

  const g = scene.add.graphics().setDepth(depth);
  items.push(g);

  const paint = (pressed) => {
    g.clear();
    g.fillStyle(0x140b05, 0.4);
    g.fillRoundedRect(left + 1, top + 2, width, height, radius);
    g.fillStyle(pressed ? 0xecc791 : 0xf8dbae, 0.98);
    g.fillRoundedRect(left, top, width, height, radius);
    g.fillStyle(0xfff0d0, 0.55);
    g.fillRoundedRect(
      left + 3,
      top + 2,
      width - 6,
      Math.max(2, height * 0.18),
      Math.min(radius, 6)
    );
    g.lineStyle(2, 0x2f1c12, 0.95);
    g.strokeRoundedRect(left + 1, top + 1, width - 2, height - 2, radius);
  };
  paint(false);

  const iconSize = Math.min(height * 0.46, 24);
  let image = null;
  if (icon) {
    image = scene.add
      .image(label ? left + height * 0.52 : x, y, `icon-${icon}`)
      .setDisplaySize(iconSize, iconSize)
      .setTint(0x8a4a10)
      .setDepth(depth + 1);
    items.push(image);
  }

  let text = null;
  if (label) {
    text = scene.add
      .text(icon ? left + height * 0.95 : x, y, label, {
        fontFamily: FONT,
        fontSize: `${fontSize}px`,
        color: '#3a2114',
        fontStyle: 'bold'
      })
      .setOrigin(icon ? 0 : 0.5, 0.5)
      .setDepth(depth + 1);
    text.setShadow(0, 1, '#d8b98a', 1, false, true);
    items.push(text);
  }

  const zone = scene.add
    .zone(x, y, width, height)
    .setDepth(depth)
    .setInteractive();
  const setPressed = (pressed) => {
    paint(pressed);
    if (image) image.setAlpha(pressed ? 1 : 0.9);
  };
  zone.on('pointerdown', () => {
    setPressed(true);
    if (onPress) onPress();
  });
  zone.on('pointerup', () => setPressed(false));
  zone.on('pointerout', () => setPressed(false));
  items.push(zone);

  return { items, zone, paint: setPressed };
}

/// Pack sprite icon for a weapon/passive key, sized to fit a square box.
export function addItemIcon(scene, x, y, key, size, depth = 3) {
  const tex = `item-${key}`;
  const use = scene.textures.exists(tex) ? tex : 'item-blaster';

  // 像素清晰: the library icons are small pixel pictures shown large on a
  // card; nearest filtering keeps their pixels crisp instead of blurring them.
  if (scene.textures.exists(use) && Phaser.Textures.FilterMode) {
    const texture = scene.textures.get(use);
    if (texture && texture.setFilter) {
      texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
    }
  }

  const img = scene.add.image(x, y, use).setDepth(depth);
  const scale = size / Math.max(img.width, img.height);
  img.setScale(scale);
  return img;
}
