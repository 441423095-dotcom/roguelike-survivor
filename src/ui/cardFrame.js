// 卡框: the wooden frame with its parchment face. One whole library picture is
// baked into a wide frame by textures.js, so the shop cards and the level-up
// scrolls wear the very same wood-and-paper border, each with its own
// rarity-coloured rim and, on the shelf, its school's coloured chip.

import { FONT } from './style.js';

// Where the paper starts inside the baked frame, as a share of the card's size.
export const CARD_INSET = { x: 0.05, top: 0.14, bottom: 0.125 };

/// Paints the card base and its rarity rim, and hands back the paper area the
/// card's content is laid out in. `scroll` picks the taller scroll frame.
export function addCardFrame(scene, opt) {
  const { cx, cy, w, h, color, scroll = false, depth = 2 } = opt;
  const left = cx - w / 2;
  const top = cy - h / 2;
  const key = scroll ? 'bench-scroll' : 'bench-card';
  const hasFrame = scene.textures.exists(key);
  const hasSource = !hasFrame && scene.textures.exists('shop-frame');

  const frame =
    hasFrame || hasSource
      ? scene.add
          .image(cx, cy, hasFrame ? key : 'shop-frame')
          .setDisplaySize(w, h)
          .setDepth(depth)
      : null;

  const rim = scene.add.graphics().setDepth(depth + 1);
  const radius = Math.max(3, Math.min(9, h * 0.12));
  rim.lineStyle(Math.max(1.5, Math.round(w * 0.011)), color, 0.95);
  rim.strokeRoundedRect(left + 1, top + 1, w - 2, h - 2, radius);

  const inner = {
    left: left + w * CARD_INSET.x,
    right: left + w * (1 - CARD_INSET.x),
    top: top + h * CARD_INSET.top,
    bottom: top + h * (1 - CARD_INSET.bottom)
  };
  inner.width = inner.right - inner.left;
  inner.height = inner.bottom - inner.top;

  return { frame, rim, inner };
}

/// 流派标签: a chip in the school's own colour, anchored by its right edge at
/// `x` and centred on `y`. Returns null when the card carries no school.
export function addSchoolChip(scene, opt) {
  const { x, y, school, fontSize, depth = 3 } = opt;
  if (!school) return null;

  const padX = Math.round(fontSize * 0.62);
  const padY = Math.round(fontSize * 0.3);

  const text = scene.add
    .text(x - padX, y, school.name, {
      fontFamily: FONT,
      fontSize: `${fontSize}px`,
      color: '#1c130c',
      fontStyle: 'bold'
    })
    .setOrigin(1, 0.5)
    .setDepth(depth + 1);

  const w = text.width + padX * 2;
  const h = text.height + padY * 2;
  const radius = Math.min(h / 2, 7);

  const g = scene.add.graphics().setDepth(depth);
  g.fillStyle(school.color, 0.95);
  g.fillRoundedRect(x - w, y - h / 2, w, h, radius);
  g.lineStyle(1, 0x2a1b0f, 0.5);
  g.strokeRoundedRect(x - w, y - h / 2, w, h, radius);

  return { text, g, width: w, height: h, left: x - w };
}
