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

/// Pack sprite icon for a weapon/passive key, sized to fit a square box.
export function addItemIcon(scene, x, y, key, size, depth = 3) {
  const tex = `item-${key}`;
  const img = scene.add
    .image(x, y, scene.textures.exists(tex) ? tex : 'item-blaster')
    .setDepth(depth);
  const scale = size / Math.max(img.width, img.height);
  img.setScale(scale);
  return img;
}
