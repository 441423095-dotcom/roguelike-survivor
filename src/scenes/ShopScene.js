// 忍具铺: the between-wave shop, redrawn after the shop kit. The shop-room
// picture fills the screen, a cat shopkeeper sits beside the title, cards are
// cream paper with a thin dark wood frame, and every key is a vermilion one.
// A short tap on a card buys it at once; a long press — or the small "?" in the
// card's top-right corner — opens the detail sheet with the whole effect, the
// school's bond progress, the price and the buy key. A tap outside puts it away.

import { computeLayout } from '../ui/layout.js';
import { COLORS, FONT } from '../ui/style.js';
import { addItemIcon } from '../ui/widgets.js';
import { TEXT_RESOLUTION, sharpenText } from '../ui/text.js';
import { haptic } from '../haptics.js';
import { SCHOOL_BY_KEY, schoolCounts } from '../game/schools.js';
import { Sfx } from '../game/audio.js';
import { SHOP_REFRESH_COST } from '../game/shop.js';
import { WEAPONS, WEAPON_SLOTS, weaponDef, weaponStats } from '../game/weapons.js';
import { nextRarity, rarityFor, weaponName } from '../game/rarities.js';
import { ITEM_BY_KEY } from '../game/passives.js';
import { ELEMENTS } from '../game/elements.js';
import { openStatsPanel } from '../ui/statsPanel.js';
import { DPR, applyCameraZoom, viewSize } from '../ui/view.js';
import { preloadShopArt } from '../art/textures.js';

// 配色: sampled from the shop kit's card and button pictures — cream paper,
// thin dark wood frame, dark slate icon tile, vermilion key.
const PAPER = 0xf8dbae;
const PAPER_SOLD = 0xdcc49a;
const FRAME = 0x2f1c12;
const FRAME_LOCKED = 0xc5912a;
const ICON_BOX = 0xfbf1da;
const ICON_EDGE = 0x5d3521;
const ICON_EDGE_CREAM = 0xd9b585;
const INK = '#3a2114';
const SUB_INK = '#6d3b21';
const PRICE_INK = '#8a4a10';
const PRICE_LOW_INK = '#b0281a';
const TAG_INK = '#ffe9c4';
const TAG_NONE = 0x8a6a44;

const BUTTON_FILL = 0xd03616;
const BUTTON_TOP = 0xef4e22;
const BUTTON_SHADE = 0x7a1a0b;
const BUTTON_EDGE = 0x3a120c;
const BUTTON_BASE = 0x5a2e16;
const BUTTON_INK = '#ffe9c4';

// 长按: how long a finger rests on a card before its detail sheet opens.
const LONG_PRESS = 440;

// 店主的话: what the shopkeeper says when something is bought or sold.
const KEEPER_BUY = [
  '好眼光！',
  '拿稳了，别丢了。',
  '成交，用得顺手就好。',
  '这可是件好东西。'
];
const KEEPER_SELL = '回收啦，多谢惠顾。';
const KEEPER_SWAP = '换上这把，趁手多了。';

export class ShopScene extends Phaser.Scene {
  constructor() {
    super('Shop');
  }

  preload() {
    // The shop room and the shopkeeper cat load here, not at boot.
    preloadShopArt(this);
  }

  init(data) {
    this.wave = (data && data.wave) || 1;
    this.items = (data && data.items) || [];
    this.refs = [];
    this.ownedRefs = [];
    this.replaceItem = null;
    this.pickedSlot = null;
    this.busy = false;
    this.detailIndex = null;
    this.sellTarget = null;
    this.sayText = null;
    this.sayUntil = 0;
    this.sayTimer = null;
    this.keeperPos = null;
    this.dragArmed = null;
    this.dragTarget = null;
  }

  create() {
    applyCameraZoom(this);

    // 像素清晰: the room and cat pictures are drawn at the panel's device
    // pixels; nearest filtering keeps their pixels crisp instead of smearing
    // them across a larger screen.
    for (const key of ['shop-bg2', 'shop-bg', 'shop-cat2']) {
      if (!this.textures.exists(key) || !Phaser.Textures.FilterMode) continue;
      const texture = this.textures.get(key);
      if (texture && texture.setFilter) {
        texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      }
    }

    // 拖动合成: a carried gun can be dragged onto its twin to fuse them, so
    // the strip listens to the pointer even after a chip was pressed.
    this.input.on('pointermove', this.onOwnedDragMove, this);
    this.input.on('pointerup', this.onOwnedDragUp, this);
    this.input.on('pointerupoutside', this.onOwnedDragUp, this);

    this.build();

    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.onResize, this);
      this.input.off('pointermove', this.onOwnedDragMove, this);
      this.input.off('pointerup', this.onOwnedDragUp, this);
      this.input.off('pointerupoutside', this.onOwnedDragUp, this);
    });
  }

  onResize() {
    this.tweens.killAll();
    this.children.removeAll(true);
    this.refs = [];
    this.build();
  }

  rebuild() {
    this.tweens.killAll();
    this.children.removeAll(true);
    this.refs = [];
    // Anything the sheet was holding went with the children above.
    this.statsPanel = null;
    this.build();
  }

  run() {
    return this.scene.get('Game');
  }

  coins() {
    const run = this.run();
    return run && run.state ? Math.floor(run.state.coins) : 0;
  }

  /// The purse reads "34/50" once 招财钱袋 has locked it, so the cap is never a
  /// surprise.
  purse() {
    const run = this.run();
    const cap = run && run.state ? run.state.coinCap : Infinity;
    const coins = this.coins();
    return Number.isFinite(cap) ? `${coins}/${cap}` : String(coins);
  }

  /// A note in the header while 商人令牌 is working, so a cheaper shelf is
  /// explained rather than looking like a bug.
  discountNote() {
    const run = this.run();
    const coupons = run && run.items ? run.items.coupon || 0 : 0;
    return coupons > 0 ? ` · 打折中 -${coupons * 15}%` : '';
  }

  /// What the next re-roll costs right now: it climbs with every refresh in
  /// this visit and 贵宾符 takes its slice off.
  refreshCost() {
    const run = this.run();
    if (run && run.refreshCost) return run.refreshCost();
    return SHOP_REFRESH_COST;
  }

  /// How many of this item the run already owns, read live so the card's price
  /// and the detail sheet never go stale.
  owned(key) {
    const run = this.run();
    return run && run.items ? run.items[key] || 0 : 0;
  }

  /// The run owns the stock, so a refresh shows up here as soon as it is made.
  stock() {
    const run = this.run();
    if (run && Array.isArray(run.shopItems) && run.shopItems.length > 0) {
      return run.shopItems;
    }
    return this.items;
  }

  /// 商店尺度: the shop's own unit. It follows the panel's UI scale but never
  /// outgrows what the height can seat, so a wide, short panel gets the same
  /// full cards as a phone instead of eight thin strips with cut-off text.
  shopScale(W, H) {
    return Math.min(computeLayout(W, H).uiScale, H / 860);
  }

  /// 弹窗尺度: sheets and keys over the frozen shop use the panel's own UI
  /// scale, so they stay readable on a short panel as well.
  overlayScale(W, H) {
    return computeLayout(W, H).uiScale;
  }

  // ------------------------------------------------------------------ build

  build() {
    const W = viewSize(this).width;
    const H = viewSize(this).height;
    const s = this.shopScale(W, H);
    const items = this.stock();

    // 店内: the whole shop-room picture hangs from the top and fills the
    // width, so the lanterns at the top of the picture are never cropped —
    // the panel only ever cuts into the wooden floor below. Kit v2's room
    // already carries the bigger lanterns, so it is preferred when loaded.
    this.add.rectangle(W / 2, H / 2, W, H, 0x121414, 1).setDepth(-21);
    const bgKey = this.textures.exists('shop-bg2') ? 'shop-bg2' : 'shop-bg';
    if (this.textures.exists(bgKey)) {
      const bg = this.add.image(W / 2, 0, bgKey).setOrigin(0.5, 0).setDepth(-20);
      bg.setScale(W / bg.width);
    } else {
      this.add.rectangle(W / 2, H / 2, W, H, 0x121414, 1).setDepth(-20);
    }

    // 内容区: one centred column, never stretched out to a wide screen's
    // corners.
    const contentW = Math.min(W - 24 * s, 560);
    const contentX = (W - contentW) / 2;

    const topPad = Math.max(8 * s, H * 0.016);
    const headH = Math.max(22, Math.round(30 * s));
    const titleSize = Math.max(15, Math.round(22 * s));
    const catH = Math.max(24, Math.round(H * 0.15));
    const rowH = Math.max(headH, catH, titleSize + 4);
    const titleY = topPad + rowH / 2;

    // 标题与店长: the title with the shopkeeper cat beside it, the pair
    // centred on the panel.
    const titleText = this.add
      .text(0, titleY, '忍具铺', {
        fontFamily: FONT,
        fontSize: `${titleSize}px`,
        color: '#fff3da',
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(3)
      .setStroke('#2a1408', Math.max(2, Math.round(titleSize * 0.16)))
      .setShadow(0, 2, '#140b05', 3, false, true);

    const catKey = this.textures.exists('shop-cat2') ? 'shop-cat2' : 'shop-cat';
    const hasCat = this.textures.exists(catKey);
    const catSrc = hasCat ? this.textures.get(catKey).getSourceImage() : null;
    const catW =
      hasCat && catSrc && catSrc.width
        ? Math.round((catH * catSrc.width) / catSrc.height)
        : 0;
    const catGap = catW > 0 ? Math.max(3, Math.round(6 * s)) : 0;
    const pairW = catW + catGap + titleText.width;
    const pairLeft = W / 2 - pairW / 2;
    if (hasCat) {
      this.add
        .image(pairLeft + catW / 2, titleY, catKey)
        .setDisplaySize(catW, catH)
        .setDepth(3);
    }
    titleText.setX(pairLeft + catW + catGap);
    this.keeperPos = { left: pairLeft + catW * 0.2, right: pairLeft + pairW, y: titleY };

    // 顶栏: two vermilion keys for the character sheet and a refresh.
    const headW = Math.min(contentW * 0.3, 108 * s);
    this.vermilionButton({
      x: contentX + headW / 2,
      y: titleY,
      width: headW,
      height: headH,
      icon: 'gauge',
      label: '角色属性',
      fontSize: Math.max(9, Math.round(12 * s)),
      depth: 10,
      primary: false,
      onPress: () => this.openStats()
    });
    this.vermilionButton({
      x: contentX + contentW - headW / 2,
      y: titleY,
      width: headW,
      height: headH,
      icon: 'rotate-ccw',
      label: `刷新 ${this.refreshCost()}`,
      fontSize: Math.max(9, Math.round(12 * s)),
      depth: 10,
      primary: false,
      onPress: () => this.refreshItems()
    });

    // 副标题: the wave and shelf note, cream on the room with a dark edge.
    const subSize = Math.max(10, Math.round(12 * s));
    const subY = topPad + rowH + Math.max(4, Math.round(6 * s)) + subSize * 0.55;
    const subText = this.add
      .text(
        W / 2,
        subY,
        `第 ${this.wave} 波结束 · 道具在上，武器在下${this.discountNote()}`,
        {
          fontFamily: FONT,
          fontSize: `${subSize}px`,
          color: '#f2e2c4',
          fontStyle: 'bold'
        }
      )
      .setOrigin(0.5)
      .setDepth(3)
      .setStroke('#221208', Math.max(1.5, Math.round(subSize * 0.2)))
      .setShadow(0, 1, '#140b05', 2, false, true);
    if (subText.width > contentW - 6) {
      subText.setFontSize(
        Math.max(8, Math.round(subSize * ((contentW - 6) / subText.width)))
      );
    }

    // 金币: a coin pile and the purse, centred under the note.
    const purseSize = Math.max(13, Math.round(18 * s));
    const purseIcon = Math.max(13, Math.round(18 * s));
    const purseY =
      subY + subSize * 0.58 + Math.max(4, Math.round(8 * s)) + purseSize * 0.5;

    this.coinText = this.add
      .text(0, purseY, this.purse(), {
        fontFamily: FONT,
        fontSize: `${purseSize}px`,
        color: '#ffe08a',
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(3)
      .setStroke('#2a1408', Math.max(1.5, Math.round(purseSize * 0.16)));

    const purseGap = Math.max(3, Math.round(5 * s));
    const purseW = purseIcon + purseGap + this.coinText.width;
    const purseLeft = W / 2 - purseW / 2;

    this.add
      .image(purseLeft + purseIcon / 2, purseY, 'pick-coin')
      .setDisplaySize(purseIcon, purseIcon)
      .setDepth(3);
    this.coinText.setX(purseLeft + purseIcon + purseGap);

    let headerBottom = purseY + purseSize * 0.5 + Math.max(4, Math.round(6 * s));

    // A mergeable pair gets its own paper strip above the cards.
    const pairs = this.mergePairs();
    const bannerH = Math.max(26, Math.round(38 * s));
    if (pairs.length > 0) {
      const bannerY = headerBottom + bannerH / 2 + Math.max(3, Math.round(5 * s));
      this.buildMergeBanner(
        pairs[0],
        W / 2,
        bannerY,
        Math.min(contentW, 430 * s),
        bannerH,
        s
      );
      headerBottom = bannerY + bannerH / 2;
    }

    // 底部: the hint, the continue key and the owned strip are measured from
    // the bottom up, so the cards above them can never slide under them.
    const hintSize = Math.max(9, Math.round(11 * s));
    const hintY = H - Math.max(10, Math.round(20 * s)) - hintSize * 0.5;

    const contW = Math.min(contentW, 250 * s);
    const contH = Math.max(28, Math.round(42 * s));
    const contY =
      hintY - hintSize * 0.5 - Math.max(6, Math.round(12 * s)) - contH / 2;

    const replacing = !!this.replaceItem;
    // 流派行: the owned strip keeps a row under each icon for its name and
    // school, and a line at the bottom for the school progress, so it is tall;
    // the cards above give up the room for it.
    const barH = Math.round((replacing ? 92 : 118) * s);
    const barTop =
      contY - contH / 2 - Math.max(4, Math.round(8 * s)) - barH;

    const areaTop = headerBottom + Math.max(4, Math.round(8 * s));
    const areaBottom = barTop - Math.max(4, Math.round(8 * s));

    // Trinkets on the top shelf, weapons under them, in a two-column grid.
    const entries = items.map((item, index) => ({ item, index }));
    const trinkets = entries.filter((entry) => entry.item.kind !== 'weapon');
    const guns = entries.filter((entry) => entry.item.kind === 'weapon');

    const shelves = [];
    if (trinkets.length > 0) {
      shelves.push({ label: `道具 · ${trinkets.length}`, cards: trinkets });
    }
    if (guns.length > 0) {
      shelves.push({ label: `武器 · ${guns.length}`, cards: guns });
    }

    const cardW = contentW;
    const colGap = Math.round(14 * s);
    const cellW = (cardW - colGap) / 2;
    const labelH = Math.round(18 * s);
    const rowGap = Math.round(12 * s);
    const shelfGap = Math.round(14 * s);

    const rowsFor = (count) => Math.ceil(count / 2);
    const totalRows = shelves.reduce(
      (sum, shelf) => sum + rowsFor(shelf.cards.length),
      0
    );
    const labelTotal = labelH * shelves.length;
    const gapTotal =
      rowGap * Math.max(0, totalRows - shelves.length) +
      shelfGap * Math.max(0, shelves.length - 1);
    const avail = Math.max(0, areaBottom - areaTop);

    // 卡高: a card only carries the icon, the name, the school tag, the price
    // and one brief line — so the floor is lower than the old full-text card,
    // and the wider gaps let the grid breathe on the room picture.
    const minCell = Math.ceil(70 * s);
    const maxCell = Math.round(96 * s);
    const rawH = (avail - labelTotal - gapTotal) / Math.max(1, totalRows);
    const cellH = Math.max(minCell, Math.min(maxCell, Math.round(rawH)));

    const usedH = labelTotal + gapTotal + cellH * totalRows;
    let y = areaTop + Math.max(0, (avail - usedH) / 2);

    shelves.forEach((shelf) => {
      const rows = rowsFor(shelf.cards.length);
      const warm = shelf.label.startsWith('道具');

      this.add
        .text(W / 2 - cardW / 2 + 4 * s, y + labelH / 2, shelf.label, {
          fontFamily: FONT,
          fontSize: `${Math.max(10, Math.round(12 * s))}px`,
          color: warm ? '#ffd9a0' : '#bfe2ff',
          fontStyle: 'bold'
        })
        .setOrigin(0, 0.5)
        .setDepth(3)
        .setStroke('#1f120a', Math.max(2, Math.round(3 * s)))
        .setShadow(0, 1, '#140b05', 2, false, true);
      y += labelH;

      shelf.cards.forEach((entry, index) => {
        const col = index % 2;
        const row = Math.floor(index / 2);
        const cx = W / 2 - cardW / 2 + cellW / 2 + col * (cellW + colGap);
        const cy = y + row * (cellH + rowGap) + cellH / 2;
        this.buildCard(entry.item, entry.index, cx, cy, cellW, cellH, s);
      });

      y += rows * cellH + (rows - 1) * rowGap + shelfGap;
    });

    // What the run already carries, right where the thumb already is.
    this.buildOwnedBar(W, H, s, contentW, barTop, barH);

    // 继续战斗: always on top of the shop, at a fixed spot at the foot of the
    // panel, so neither the cards nor the owned strip can ever hide it.
    this.vermilionButton({
      x: W / 2,
      y: contY,
      width: contW,
      height: contH,
      icon: 'play',
      label: '继续战斗',
      fontSize: Math.max(12, Math.round(16 * s)),
      depth: 30,
      primary: true,
      onPress: () => this.leave()
    });

    this.add
      .text(W / 2, hintY, '不买也可以继续，金币会留到下次', {
        fontFamily: FONT,
        fontSize: `${hintSize}px`,
        color: '#f0e0c4'
      })
      .setOrigin(0.5)
      .setDepth(3)
      .setStroke('#221208', Math.max(1.5, Math.round(hintSize * 0.2)))
      .setShadow(0, 1, '#140b05', 2, false, true);

    // 店主的话: the speech bubble is painted after the rebuild, never lost to
    // it, and fades on its own a moment later.
    this.paintKeeperSay(W, s);

    sharpenText(this);
  }

  // ------------------------------------------------------------- materials

  /// 纸面板: a cream paper sheet with a thin dark wood frame — the detail, the
  /// sell sheet and the merge strip all wear the cards' own material.
  paperPanel(g, x, y, w, h, opt = {}) {
    const radius = opt.radius !== undefined ? opt.radius : 12;
    const line = opt.line !== undefined ? opt.line : 2.5;
    const alpha = opt.alpha !== undefined ? opt.alpha : 0.99;

    g.fillStyle(PAPER, alpha);
    g.fillRoundedRect(x, y, w, h, radius);
    g.lineStyle(line, FRAME, 0.95);
    g.strokeRoundedRect(x + line / 2, y + line / 2, w - line, h - line, radius);
    // 高光: a hairline of light along the inside of the top edge.
    g.lineStyle(1, 0xfff0d0, 0.55);
    g.lineBetween(x + radius, y + line + 2, x + w - radius, y + line + 2);
  }

  /// 朱红按钮: drawn in code after shop-button.png — a vermilion key with a
  /// lit top band, a darker seam, a wooden base and bold cream text. `primary`
  /// keys are bright vermilion; the rest wear a darker red.
  vermilionButton(opt) {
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

    const g = this.add.graphics().setDepth(depth);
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
      g.fillStyle(
        pressed ? 0xb02a10 : primary ? BUTTON_FILL : 0x7a2c18,
        1
      );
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
      image = this.add
        .image(x, centerY, `icon-${icon}`)
        .setDisplaySize(iconSize, iconSize)
        .setTint(primary ? 0xffe9c4 : 0xffd6b0)
        .setDepth(depth + 1);
      items.push(image);
    }

    let text = null;
    if (label) {
      text = this.add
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
        text.setFontSize(
          Math.max(8, Math.round(fontSize * (room / text.width)))
        );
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
        text.setFontSize(
          Math.max(8, Math.round(fontSize * (room / text.width)))
        );
      }
    }

    const zone = this.add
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

  /// 流派标签: a pill in the school's own colour at the top-right of a card,
  /// darkened just enough for cream text to read; a trinket without a school
  /// wears a quiet 通用 tag. Anchored by its right edge at `x`.
  addSchoolTag(opt) {
    const { x, y, school, fontSize, depth = 4 } = opt;
    const label = school ? school.name : '通用';
    const padX = Math.max(3, Math.round(fontSize * 0.45));
    const padY = Math.max(1.5, Math.round(fontSize * 0.2));

    const text = this.add
      .text(x - padX, y, label, {
        fontFamily: FONT,
        fontSize: `${fontSize}px`,
        color: TAG_INK,
        fontStyle: 'bold'
      })
      .setOrigin(1, 0.5)
      .setDepth(depth + 1)
      .setStroke('#2a0f06', Math.max(1, Math.round(fontSize * 0.12)));

    const w = text.width + padX * 2;
    const h = text.height + padY * 2;
    const radius = Math.min(6, h / 2);
    const fill = school ? this.shade(school.color, 0.62) : TAG_NONE;

    const g = this.add.graphics().setDepth(depth);
    g.fillStyle(fill, 0.96);
    g.fillRoundedRect(x - w, y - h / 2, w, h, radius);
    g.lineStyle(1, FRAME, 0.9);
    g.strokeRoundedRect(x - w, y - h / 2, w, h, radius);

    return { text, g, w, h, left: x - w, right: x };
  }

  /// 小问号: the round key in a card's top-right corner. A tap opens the
  /// detail sheet; it never buys.
  addHelpMark(opt) {
    const { x, y, size, depth = 5 } = opt;
    const r = size / 2;

    const g = this.add.graphics().setDepth(depth);
    g.fillStyle(FRAME, 1);
    g.fillCircle(x, y, r);
    g.lineStyle(Math.max(1.5, r * 0.26), ICON_EDGE, 1);
    g.strokeCircle(x, y, r - 1);

    const text = this.add
      .text(x, y - Math.max(0.5, r * 0.08), '?', {
        fontFamily: FONT,
        fontSize: `${Math.max(9, Math.round(size * 0.78))}px`,
        color: TAG_INK,
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(depth + 1);

    return { g, text, x, y, r };
  }

  /// A colour dropped towards a dark tone, keeping its hue, so cream text on
  /// the school tag always reads.
  shade(color, strength) {
    const r = Math.round(((color >> 16) & 0xff) * strength);
    const g = Math.round(((color >> 8) & 0xff) * strength);
    const b = Math.round((color & 0xff) * strength);
    return (r << 16) | (g << 8) | b;
  }

  /// 店主的话: the speech bubble beside the title — next to the cat on the
  /// right, or left of it when the right-hand refresh key is in the way.
  paintKeeperSay(W, s) {
    const pos = this.keeperPos;
    if (!pos) return;
    if (!this.sayText || this.time.now >= this.sayUntil) return;

    const fontSize = Math.max(9, Math.round(12 * s));
    const label = this.add
      .text(0, 0, this.sayText, {
        fontFamily: FONT,
        fontSize: `${fontSize}px`,
        color: INK,
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(12);
    label.setResolution(TEXT_RESOLUTION);

    const padX = Math.max(5, Math.round(8 * s));
    const padY = Math.max(3, Math.round(5 * s));
    const bw = label.width + padX * 2;
    const bh = label.height + padY * 2;
    const gapX = Math.max(4, Math.round(6 * s));

    let bx = pos.right + gapX + bw / 2;
    let tailLeft = true;
    if (bx + bw / 2 > W - 6) {
      bx = Math.max(pos.left - gapX - bw / 2, bw / 2 + 6);
      tailLeft = false;
    }
    const by = Math.max(bh / 2 + 2, pos.y);
    label.setPosition(bx, by);

    const g = this.add.graphics().setDepth(11);
    const radius = Math.min(8, bh / 2);
    g.fillStyle(PAPER, 0.98);
    g.fillRoundedRect(bx - bw / 2, by - bh / 2, bw, bh, radius);
    g.lineStyle(1.5, FRAME, 0.95);
    g.strokeRoundedRect(bx - bw / 2, by - bh / 2, bw, bh, radius);
    // A little tail pointing back at the cat.
    const tail = Math.max(3, Math.round(5 * s));
    g.fillStyle(PAPER, 0.98);
    if (tailLeft) {
      g.fillTriangle(
        bx - bw / 2 + 1,
        by - tail,
        bx - bw / 2 - tail - 1,
        by,
        bx - bw / 2 + 1,
        by + tail
      );
    } else {
      g.fillTriangle(
        bx + bw / 2 - 1,
        by - tail,
        bx + bw / 2 + tail + 1,
        by,
        bx + bw / 2 - 1,
        by + tail
      );
    }
  }

  /// Say a line beside the title: the bubble shows on the rebuilt shop and
  /// fades a moment later.
  keeperSay(text) {
    this.sayText = text;
    this.sayUntil = this.time.now + 1500;
    if (this.sayTimer) {
      this.sayTimer.remove();
      this.sayTimer = null;
    }
    this.sayTimer = this.time.delayedCall(1600, () => {
      this.sayTimer = null;
      this.sayText = null;
      if (this.scene && this.scene.isActive()) this.scheduleRebuild();
    });
    this.scheduleRebuild();
  }

  // --------------------------------------------------------------- the strip

  /// One carried gun as a thumb-sized button: rarity ring, picture, name and
  /// level. `highlight` paints it as the one picked for a swap.
  buildWeaponChip(slot, index, opt) {
    const { cx, cy, width, height, radius, nameSize, levelSize, highlight } =
      opt;
    const s = opt.s;
    const def = weaponDef(slot);
    const rarity = rarityFor(slot.rarity || 'common');

    const g = this.add.graphics().setDepth(7);
    g.fillStyle(highlight ? 0x2a2413 : 0x332414, 0.96);
    g.fillRoundedRect(cx - width / 2, cy - height / 2, width, height, 10);
    g.lineStyle(
      highlight ? 3 : 2,
      highlight ? 0xffd166 : rarity.color,
      highlight ? 1 : 0.6
    );
    g.strokeRoundedRect(cx - width / 2, cy - height / 2, width, height, 10);

    const iconY = cy - height / 2 + 5 * s + radius;
    g.fillStyle(0x1d130b, 0.9);
    g.fillCircle(cx, iconY, radius);
    g.lineStyle(2, rarity.color, 1);
    g.strokeCircle(cx, iconY, radius);

    addItemIcon(this, cx, iconY, slot.key, radius * 1.5, 8);

    const nameY = iconY + radius + 3 * s;
    this.add
      .text(cx, nameY, weaponName(def, slot.rarity), {
        fontFamily: FONT,
        fontSize: `${Math.max(8, Math.round(nameSize))}px`,
        color: highlight ? COLORS.goldHex : rarity.hex,
        fontStyle: 'bold'
      })
      .setOrigin(0.5, 0)
      .setDepth(8);

    this.add
      .text(cx, nameY + nameSize + 2 * s, `Lv${slot.level || 1}`, {
        fontFamily: FONT,
        fontSize: `${Math.max(7, Math.round(levelSize))}px`,
        color: COLORS.dim
      })
      .setOrigin(0.5, 0)
      .setDepth(8);

    const zone = this.add
      .zone(cx, cy, width, height)
      .setDepth(9)
      .setInteractive();
    zone.on('pointerdown', () => this.tapWeapon(index));
  }

  /// The replace view: the three guns side by side and named, with the picked
  /// one lit up in gold. A second tap on that same gun confirms the swap.
  buildReplaceStrip(run, x, top, barW, barH, s) {
    const pending = (this.stock() || [])[this.replaceItem.index];
    const pendingName = pending ? pending.name : '新武器';
    const price = pending ? pending.price : 0;
    const affordable = this.coins() >= price;
    const picked = run.state.weapons[this.pickedSlot];

    const headY = top + 13 * s;
    const headLine = picked
      ? `再点一次「${weaponName(weaponDef(picked), picked.rarity)}」换上`
      : affordable
        ? `换下哪一把？${pendingName} · ${price} 金币`
        : `金币不够：${pendingName} 要 ${price}`;

    const head = this.add
      .text(x + 10 * s, headY, headLine, {
        fontFamily: FONT,
        fontSize: `${Math.max(9, Math.round(11 * s))}px`,
        color: picked
          ? PRICE_LOW_INK
          : affordable
            ? INK
            : '#b0281a',
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(7);
    // The instruction keeps clear of the 取消 key at the strip's right end.
    const headRoom = Math.max(60, barW - Math.round(60 * s));
    if (head.width > headRoom) {
      head.setFontSize(
        Math.max(
          8,
          Math.round(
            Math.max(9, Math.round(11 * s)) * (headRoom / head.width)
          )
        )
      );
    }

    this.add
      .text(x + barW - 10 * s, headY, '取消', {
        fontFamily: FONT,
        fontSize: `${Math.max(9, Math.round(11 * s))}px`,
        color: '#8a2a1a',
        fontStyle: 'bold'
      })
      .setOrigin(1, 0.5)
      .setDepth(8)
      .setInteractive()
      .on('pointerdown', () => {
        this.replaceItem = null;
        this.pickedSlot = null;
        Sfx.cancel();
        haptic('tick');
        this.scheduleRebuild();
      });

    const weapons = run.state.weapons.slice(0, WEAPON_SLOTS);
    const count = Math.max(1, weapons.length);
    const gap = 8 * s;
    const usableW = barW - 20 * s;
    const chipTop = top + 24 * s;
    const chipH = top + barH - 8 * s - chipTop;
    const chipW = (usableW - gap * (count - 1)) / count;

    weapons.forEach((slot, index) => {
      this.buildWeaponChip(slot, index, {
        cx: x + 10 * s + chipW / 2 + index * (chipW + gap),
        cy: chipTop + chipH / 2,
        width: chipW,
        height: chipH,
        radius: Math.min(14 * s, chipH * 0.26),
        nameSize: 9.5 * s,
        levelSize: 8.5 * s,
        highlight: this.pickedSlot === index,
        s
      });
    });
  }

  /// 已拥有栏: a cream paper strip with the cards' dark frame. Every carried
  /// gun and trinket is a big square tile — icon large enough to read, the
  /// name under it in the quality's own colour, the school's small word under
  /// that, and the tile rimmed in the quality colour. Two identical guns at
  /// one rarity breathe together, and dragging one onto the other fuses them.
  buildOwnedBar(W, H, s, barW, barTop, barH) {
    const run = this.run();
    if (!run || !run.state) return;

    const replacing = !!this.replaceItem;
    const x = (W - barW) / 2;

    const g = this.add.graphics().setDepth(6);
    this.paperPanel(g, x, barTop, barW, barH, {
      radius: 12,
      line: Math.max(2, Math.round(2.5 * s)),
      alpha: 0.96
    });
    if (replacing) {
      g.lineStyle(2.5, BUTTON_FILL, 0.9);
      g.strokeRoundedRect(x + 1, barTop + 1, barW - 2, barH - 2, 12);
    }

    if (replacing) {
      this.buildReplaceStrip(run, x, barTop, barW, barH, s);
      return;
    }

    // Split the strip in half with a hairline.
    g.lineStyle(1, 0x8a6a44, 0.55);
    g.lineBetween(
      x + barW / 2,
      barTop + 6 * s,
      x + barW / 2,
      barTop + barH - 6 * s
    );

    // 三行: the captions own the top row, the tiles the middle, and the names
    // and school words the rows under each tile.
    const labelSize = Math.max(8, Math.round(10 * s));
    const labelY = barTop + 4 * s + labelSize * 0.55;
    const tileTop = barTop + 4 * s + labelSize * 1.15 + 3 * s;
    const nameSize = Math.max(8, Math.round(9.5 * s));
    const schoolSize = Math.max(7, Math.round(8 * s));
    const nameRow = tileTop + Math.round(34 * s) + 7 * s;
    const schoolRow = nameRow + nameSize + 1 * s;

    const chipG = this.add.graphics().setDepth(7);
    this.dragGfx = this.add.graphics().setDepth(12);
    this.ownedRefs = [];

    this.add
      .text(x + 10 * s, labelY, '武器', {
        fontFamily: FONT,
        fontSize: `${labelSize}px`,
        color: INK,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(8);

    this.add
      .text(x + barW / 2 + 10 * s, labelY, '道具', {
        fontFamily: FONT,
        fontSize: `${labelSize}px`,
        color: INK,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(8);

    const weapons = run.state.weapons.slice(0, WEAPON_SLOTS);
    const halfW = barW / 2;
    const tileSide = Math.round(34 * s);
    const glowRects = [];

    const step = Math.min(
      tileSide + 10 * s,
      Math.max(
        tileSide + 2 * s,
        (halfW - 22 * s) / Math.max(1, weapons.length)
      )
    );

    const pairs = this.mergePairs();
    const paired = new Set();
    for (const pair of pairs) {
      paired.add(pair.a);
      paired.add(pair.b);
    }

    weapons.forEach((slot, index) => {
      const cx = x + 14 * s + tileSide / 2 + index * step;
      const cy = tileTop + tileSide / 2;
      const rarity = rarityFor(slot.rarity || 'common');
      const def = weaponDef(slot);

      // 品质框: the tile wears the quality's own colour, so a carried gun's
      // tier reads at a glance.
      chipG.fillStyle(0x33241f, 0.96);
      chipG.fillRoundedRect(cx - tileSide / 2, cy - tileSide / 2, tileSide, tileSide, 9);
      chipG.lineStyle(2.5, rarity.color, 0.95);
      chipG.strokeRoundedRect(cx - tileSide / 2, cy - tileSide / 2, tileSide, tileSide, 9);

      addItemIcon(this, cx, cy, slot.key, tileSide * 0.78, 8);

      // 等级角标: a small gold level pinned to the tile's corner.
      this.add
        .text(cx + tileSide * 0.4, cy + tileSide * 0.4, `${slot.level || 1}`, {
          fontFamily: FONT,
          fontSize: `${Math.max(8, Math.round(9 * s))}px`,
          color: COLORS.goldHex,
          fontStyle: 'bold'
        })
        .setOrigin(0.5)
        .setDepth(9);

      // 名字与流派: the name in the quality's colour, the school's short word
      // under it in the school's own.
      const nameText = this.add
        .text(cx, nameRow, weaponName(def, slot.rarity), {
          fontFamily: FONT,
          fontSize: `${nameSize}px`,
          color: rarity.hex,
          fontStyle: 'bold'
        })
        .setOrigin(0.5, 0)
        .setDepth(9);
      const nameRoom = Math.max(30, step - 4 * s);
      if (nameText.width > nameRoom) {
        nameText.setFontSize(
          Math.max(7, Math.round(nameSize * (nameRoom / nameText.width)))
        );
      }

      const wSchool = def && def.school ? SCHOOL_BY_KEY[def.school] : null;
      this.add
        .text(
          cx,
          schoolRow,
          wSchool ? wSchool.name.replace('流', '') : '通用',
          {
            fontFamily: FONT,
            fontSize: `${schoolSize}px`,
            color: wSchool ? wSchool.hex : COLORS.dim,
            fontStyle: 'bold'
          }
        )
        .setOrigin(0.5, 0)
        .setDepth(9);

      this.ownedRefs.push({
        kind: 'weapon',
        index,
        cx,
        cy,
        r: tileSide / 2
      });

      if (paired.has(index)) {
        glowRects.push({ cx, cy, side: tileSide });
      }

      // 短点看详情或出售，拖着不放则可与孪生武器合成。
      const zone = this.add
        .zone(cx, cy, tileSide + 6 * s, tileSide + 6 * s)
        .setDepth(10)
        .setInteractive();
      zone.on('pointerdown', (pointer) => this.beginOwnedDrag(index, pointer));
      zone.on('pointerup', (pointer) => this.finishOwnedDrag(index, pointer));
    });

    // 合成提示: every fusable tile breathes in the next tier's colour, so a
    // pair announces itself before a finger ever touches it.
    for (const glow of glowRects) {
      const ring = this.add.graphics().setDepth(8);
      const paintGlow = (strength) => {
        ring.clear();
        ring.lineStyle(3, BUTTON_FILL, 0.35 + 0.5 * strength);
        ring.strokeRoundedRect(
          glow.cx - glow.side / 2 - 4 * s,
          glow.cy - glow.side / 2 - 4 * s,
          glow.side + 8 * s,
          glow.side + 8 * s,
          12
        );
      };
      paintGlow(0.5);
      this.tweens.add({
        targets: ring,
        alpha: { from: 1, to: 0.25 },
        duration: 760,
        yoyo: true,
        repeat: -1,
        onUpdate: () => paintGlow(0.5)
      });
    }

    // Items, right half: the same big tile, rimmed in the trinket's own colour.
    const keys = Object.keys(run.items).filter((key) => run.items[key] > 0);
    const itemStep = tileSide + 6 * s;
    const maxShown = Math.max(2, Math.floor((halfW - 24 * s) / itemStep));
    const shown = keys.slice(0, maxShown);

    shown.forEach((key, index) => {
      const def = ITEM_BY_KEY[key];
      if (!def) return;

      const cx = x + halfW + 14 * s + tileSide / 2 + index * itemStep;
      const cy = tileTop + tileSide / 2;

      chipG.fillStyle(0x33241f, 0.96);
      chipG.fillRoundedRect(cx - tileSide / 2, cy - tileSide / 2, tileSide, tileSide, 9);
      chipG.lineStyle(2.5, def.color, 0.95);
      chipG.strokeRoundedRect(cx - tileSide / 2, cy - tileSide / 2, tileSide, tileSide, 9);

      addItemIcon(this, cx, cy, key, tileSide * 0.78, 8);

      const nameText = this.add
        .text(cx, nameRow, def.name, {
          fontFamily: FONT,
          fontSize: `${nameSize}px`,
          color: def.hex,
          fontStyle: 'bold'
        })
        .setOrigin(0.5, 0)
        .setDepth(9);
      const nameRoom = Math.max(30, itemStep - 2 * s);
      if (nameText.width > nameRoom) {
        nameText.setFontSize(
          Math.max(7, Math.round(nameSize * (nameRoom / nameText.width)))
        );
      }

      const tSchool = def.school ? SCHOOL_BY_KEY[def.school] : null;
      this.add
        .text(
          cx,
          schoolRow,
          tSchool ? tSchool.name.replace('流', '') : '通用',
          {
            fontFamily: FONT,
            fontSize: `${schoolSize}px`,
            color: tSchool ? tSchool.hex : COLORS.dim,
            fontStyle: 'bold'
          }
        )
        .setOrigin(0.5, 0)
        .setDepth(9);

      this.ownedRefs.push({
        kind: 'item',
        key,
        cx,
        cy,
        r: tileSide / 2
      });

      const zone = this.add
        .zone(cx, cy, tileSide + 4 * s, tileSide + 4 * s)
        .setDepth(10)
        .setInteractive();
      zone.on('pointerdown', () => this.tapItem(key));
    });

    if (keys.length > shown.length) {
      this.add
        .text(
          x + barW - 8 * s,
          tileTop + tileSide / 2,
          `+${keys.length - shown.length}`,
          {
            fontFamily: FONT,
            fontSize: `${Math.max(8, Math.round(10 * s))}px`,
            color: INK,
            fontStyle: 'bold'
          }
        )
        .setOrigin(1, 0.5)
        .setDepth(8);
    }

    // 流派进度: one line at the foot of the strip — each school the run
    // already carries, how many pieces it has, and how many a full bond takes.
    const counts = schoolCounts(run.items || {}, run.state.weapons || [], weaponDef);
    const picked = [];
    for (const school of Object.keys(counts)) {
      if (counts[school] <= 0) continue;
      const def = SCHOOL_BY_KEY[school];
      if (!def) continue;
      picked.push({
        name: def.name.replace('流', ''),
        count: Math.min(4, counts[school])
      });
    }
    picked.sort((a, b) => b.count - a.count);

    const line = picked.length
      ? `流派：${picked.map((entry) => `${entry.name} ${entry.count}/4`).join(' · ')}`
      : '流派：还没有同流派的两件';
    const lineSize = Math.max(8, Math.round(9.5 * s));
    const progress = this.add
      .text(W / 2, barTop + barH - 8 * s, line, {
        fontFamily: FONT,
        fontSize: `${lineSize}px`,
        color: picked.length ? COLORS.goldHex : SUB_INK,
        fontStyle: 'bold'
      })
      .setOrigin(0.5, 0.5)
      .setDepth(8);
    const room = Math.max(80, barW - 24 * s);
    if (progress.width > room) {
      progress.setFontSize(Math.max(6, Math.floor((lineSize * room) / progress.width)));
    }
  }

  // ------------------------------------------------------- 拖动合成

  /// A press on a carried gun arms a drag; a gun with a twin on the strip can
  /// be dragged onto it, and a plain tap still falls through to the sell sheet.
  beginOwnedDrag(index, pointer) {
    if (!pointer || !this.ownedRefs) return;

    this.dragArmed = {
      id: pointer.id,
      index,
      x: pointer.x / DPR,
      y: pointer.y / DPR,
      moved: false
    };
    this.dragTarget = null;
  }

  /// Follows an armed drag: past a short distance it becomes a drag, and the
  /// twin the finger currently hovers over lights up.
  onOwnedDragMove(pointer) {
    const drag = this.dragArmed;
    if (!drag || pointer.id !== drag.id) return;

    const px = pointer.x / DPR;
    const py = pointer.y / DPR;
    const dist = Phaser.Math.Distance.Between(drag.x, drag.y, px, py);
    if (!drag.moved && dist < 12) return;
    drag.moved = true;

    let target = null;
    for (const ref of this.ownedRefs) {
      if (ref.kind !== 'weapon' || ref.index === drag.index) continue;
      if (
        Math.abs(ref.cx - px) <= ref.r * 1.15 &&
        Math.abs(ref.cy - py) <= ref.r * 1.6
      ) {
        target = ref.index;
        break;
      }
    }

    const pairs = this.mergePairs();
    const valid = target != null &&
      pairs.some(
        (pair) =>
          (pair.a === drag.index && pair.b === target) ||
          (pair.a === target && pair.b === drag.index)
      );

    this.dragTarget = valid ? target : null;

    const gfx = this.dragGfx;
    if (!gfx || !gfx.active) return;
    gfx.clear();
    if (valid) {
      const ref = this.ownedRefs.find((entry) => entry.index === target);
      if (ref) {
        gfx.lineStyle(3.5, 0xffd166, 1);
        gfx.strokeRoundedRect(
          ref.cx - ref.r - 3,
          ref.cy - ref.r - 3,
          ref.r * 2 + 6,
          ref.r * 2 + 6,
          11
        );
      }
    }
  }

  /// A drag released anywhere else on the panel melts away: the glow ring
  /// goes out and nothing is fused.
  onOwnedDragUp(pointer) {
    const drag = this.dragArmed;
    if (!drag || !pointer || pointer.id !== drag.id) return;
    if (!drag.moved) return;

    this.dragArmed = null;
    this.dragTarget = null;
    if (this.dragGfx && this.dragGfx.active) this.dragGfx.clear();
  }

  /// The drag ends: over the twin it fuses them, short of it a plain tap opens
  /// the gun's own sheet.
  finishOwnedDrag(index, pointer) {
    const drag = this.dragArmed;
    if (!drag || drag.index !== index) return;
    if (pointer && pointer.id !== drag.id) return;

    const moved = drag.moved;
    const target = this.dragTarget;
    this.dragArmed = null;
    this.dragTarget = null;

    if (this.dragGfx && this.dragGfx.active) this.dragGfx.clear();

    if (moved && target != null) {
      const pair = this.mergePairs().find(
        (entry) =>
          (entry.a === index && entry.b === target) ||
          (entry.a === target && entry.b === index)
      );
      if (pair) {
        const ref = this.ownedRefs.find((entry) => entry.index === target);
        this.merge(pair, ref ? { x: ref.cx, y: ref.cy } : null);
      }
      return;
    }

    if (!moved) this.tapWeapon(index);
  }

  /// 合成礼花: a ring of light where the two guns welded together, before the
  /// strip re-renders without the pair.
  mergeFx(x, y, color = 0xffd166) {
    const ring = this.add.circle(x, y, 12, color, 0.45).setDepth(14);
    this.tweens.add({
      targets: ring,
      radius: 46,
      alpha: 0,
      duration: 340,
      ease: 'Cubic.out',
      onComplete: () => ring.destroy()
    });

    for (let i = 0; i < 6; i++) {
      const spark = this.add
        .star(x, y, 4, 3, 6, color)
        .setDepth(14)
        .setAlpha(0.95);
      const angle = (i / 6) * Math.PI * 2;
      this.tweens.add({
        targets: spark,
        x: x + Math.cos(angle) * 34,
        y: y + Math.sin(angle) * 34,
        alpha: 0,
        scale: 0.4,
        duration: 380,
        ease: 'Cubic.out',
        onComplete: () => spark.destroy()
      });
    }
  }

  /// Tapping a carried gun opens its sheet. In replace mode the first tap picks
  /// the gun and a second tap on the same one confirms, so the swap is never a
  /// guess about which slot is about to change.
  tapWeapon(index) {
    const run = this.run();
    if (!run || !run.state) return;

    if (this.replaceItem) {
      if (this.pickedSlot === index) {
        this.confirmReplace(index);
        return;
      }

      this.pickedSlot = index;
      haptic('tick');
      this.scheduleRebuild();
      return;
    }

    const slot = run.state.weapons[index];
    if (!slot) return;

    const def = weaponDef(slot);

    this.openSell({
      kind: 'weapon',
      index,
      name: weaponName(def, slot.rarity),
      price: run.weaponSellPrice(slot),
      desc: this.weaponDetail(slot)
    });
  }

  tapItem(key) {
    const run = this.run();
    if (!run) return;

    const def = ITEM_BY_KEY[key];
    if (!def) return;

    this.openSell({
      kind: 'item',
      key,
      name: def.name,
      price: run.itemSellPrice(key),
      desc: def.desc(this.owned(key) || 1)
    });
  }

  /// Performs the swap the player picked, charging only once it has landed.
  confirmReplace(slotIndex) {
    const pending = this.replaceItem;
    const run = this.run();
    if (!pending || !run || !run.replaceWeaponSlot) return;

    const item = (this.stock() || [])[pending.index];
    if (!item || item.sold) {
      this.replaceItem = null;
      this.pickedSlot = null;
      this.scheduleRebuild();
      return;
    }

    if (this.coins() < item.price) {
      this.toast(`金币不够：${item.name} 要 ${item.price}`);
      haptic('tick');
      return;
    }

    let swapped = false;
    try {
      swapped = run.replaceWeaponSlot(slotIndex, pending.index) === true;
    } catch (error) {
      console.warn('Weapon replace failed:', error);
    }

    if (!swapped) {
      this.toast('替换失败，再试一次');
      haptic('tick');
      return;
    }

    this.replaceItem = null;
    this.pickedSlot = null;
    haptic('impact');
    Sfx.buy();
    this.keeperSay(KEEPER_SWAP);
  }

  /// The small sheet for one owned weapon or item: sell it back for coins, or
  /// keep it. Nothing is automatic.
  openSell(target) {
    this.sellTarget = target;

    const W = viewSize(this).width;
    const H = viewSize(this).height;
    const ds = this.overlayScale(W, H);

    const panelW = Math.min(W - 28 * ds, 320 * ds);
    const panelH = Math.round(246 * ds);
    const cx = W / 2;
    const cy = H / 2;
    const left = cx - panelW / 2;
    const top = cy - panelH / 2;
    const pad = Math.max(8, Math.round(14 * ds));

    const dim = this.add
      .rectangle(cx, cy, W, H, 0x081014, 0.7)
      .setDepth(20)
      .setInteractive();
    dim.on('pointerdown', () => this.closeSell());

    const panel = this.add.graphics().setDepth(21);
    this.paperPanel(panel, left, top, panelW, panelH, {
      radius: Math.max(8, Math.round(14 * ds)),
      line: Math.max(2, Math.round(3 * ds))
    });

    // A tap on the sheet itself does nothing; only the dim edge closes it.
    this.add
      .zone(cx, cy, panelW, panelH)
      .setDepth(21)
      .setInteractive()
      .on('pointerdown', () => {});

    this.add
      .text(cx, top + 26 * ds, target.name, {
        fontFamily: FONT,
        fontSize: `${Math.max(13, Math.round(16 * ds))}px`,
        color: INK,
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(22);

    // Only fusing two identical guns raises a tier; money cannot buy one, so
    // the sheet says so instead of offering an upgrade.
    this.add
      .text(
        cx,
        top + 54 * ds,
        target.kind === 'weapon'
          ? '只能靠合成两把同品质武器来升阶'
          : '卖掉会让它彻底离开这一局',
        {
          fontFamily: FONT,
          fontSize: `${Math.max(10, Math.round(13 * ds))}px`,
          color: SUB_INK
        }
      )
      .setOrigin(0.5)
      .setDepth(22);

    const coinSize = Math.max(12, Math.round(15 * ds));
    const priceSize = Math.max(12, Math.round(14 * ds));
    const priceY = top + 78 * ds;
    const priceText = this.add
      .text(0, priceY, `出售返还 ${target.price} 金币`, {
        fontFamily: FONT,
        fontSize: `${priceSize}px`,
        color: PRICE_INK,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(22);
    const priceLeft = cx - (coinSize + Math.round(5 * ds) + priceText.width) / 2;
    this.add
      .image(priceLeft + coinSize / 2, priceY, 'pick-coin')
      .setDisplaySize(coinSize, coinSize)
      .setDepth(22);
    priceText.setX(priceLeft + coinSize + Math.round(5 * ds));

    // The full detail line, so an owned gun can be inspected as well as sold.
    // It hangs from the panel's centre line, so a long line can never spill
    // over the paper's left edge.
    if (target.desc) {
      const sellDesc = this.add
        .text(cx, top + 104 * ds, '', {
          fontFamily: FONT,
          fontSize: `${Math.max(10, Math.round(12 * ds))}px`,
          color: SUB_INK,
          align: 'center',
          wordWrap: { width: panelW - pad * 2, useAdvancedWrap: true },
          lineSpacing: Math.round(2 * ds)
        })
        .setOrigin(0.5, 0)
        .setDepth(22);

      this.fitLines(sellDesc, target.desc, 3);
      if (sellDesc.y + sellDesc.height > buttonY - buttonH / 2 - 4) {
        sellDesc.y = buttonY - buttonH / 2 - 4 - sellDesc.height;
      }
    }

    // Sell it or keep it — the choice is always the player's.
    const buttonH = Math.max(24, Math.round(34 * ds));
    const sideGap = Math.max(6, Math.round(10 * ds));
    const buttonW = (panelW - sideGap * 3) / 2;
    const buttonY = cy + panelH / 2 - sideGap - buttonH / 2;

    this.vermilionButton({
      x: left + sideGap + buttonW / 2,
      y: buttonY,
      width: buttonW,
      height: buttonH,
      label: `出售 ${target.price}`,
      fontSize: Math.max(9, Math.round(12 * ds)),
      depth: 22,
      primary: true,
      onPress: () => this.confirmSell()
    });
    this.vermilionButton({
      x: left + sideGap * 2 + buttonW * 1.5,
      y: buttonY,
      width: buttonW,
      height: buttonH,
      label: '取消',
      fontSize: Math.max(9, Math.round(12 * ds)),
      depth: 22,
      primary: false,
      onPress: () => this.closeSell()
    });

    sharpenText(this);
  }

  closeSell() {
    this.sellTarget = null;
    Sfx.cancel();
    this.scheduleRebuild();
  }

  confirmSell() {
    const target = this.sellTarget;
    const run = this.run();
    if (!target || !run) {
      this.closeSell();
      return;
    }

    const refund =
      target.kind === 'weapon'
        ? run.sellWeapon(target.index)
        : run.sellItem(target.key);

    if (!refund) {
      haptic('tick');
      this.closeSell();
      return;
    }

    haptic('impact');
    Sfx.sell();
    this.sellTarget = null;
    this.keeperSay(KEEPER_SELL);
  }

  /// Identical guns at the same rarity, straight from the run's weapon slots.
  mergePairs() {
    const run = this.run();
    if (!run || !run.mergeablePairs) return [];
    return run.mergeablePairs();
  }

  /// The paper strip that offers the pair merge, with its vermilion key.
  buildMergeBanner(pair, cx, cy, w, h, s) {
    const run = this.run();
    if (!run || !run.state) return;

    const slotA = run.state.weapons[pair.a];
    if (!slotA) return;

    const def = WEAPONS[slotA.key];
    const next = nextRarity(pair.rarity);
    if (!def || !next) return;

    const g = this.add.graphics().setDepth(2);
    this.paperPanel(g, cx - w / 2, cy - h / 2, w, h, {
      radius: Math.min(12, Math.round(h * 0.36)),
      line: Math.max(2, Math.round(2.5 * s))
    });

    const bannerText = this.add
      .text(
        cx - w / 2 + 12 * s,
        cy,
        `可合成：${weaponName(def, pair.rarity)} ×2 → ${weaponName(def, next.key)}`,
        {
          fontFamily: FONT,
          fontSize: `${Math.max(9, Math.round(11 * s))}px`,
          color: INK,
          fontStyle: 'bold'
        }
      )
      .setOrigin(0, 0.5)
      .setDepth(3);
    // The line keeps clear of the 合成 key at the strip's right end.
    const bannerRoom = Math.max(60, w - Math.round(118 * s));
    if (bannerText.width > bannerRoom) {
      bannerText.setFontSize(
        Math.max(
          8,
          Math.round(
            Math.max(9, Math.round(11 * s)) * (bannerRoom / bannerText.width)
          )
        )
      );
    }

    this.vermilionButton({
      x: cx + w / 2 - 46 * s,
      y: cy,
      width: Math.round(84 * s),
      height: Math.round(30 * s),
      label: '免费合成',
      fontSize: Math.max(9, Math.round(12 * s)),
      depth: 4,
      primary: true,
      onPress: () => this.merge(pair)
    });
  }

  merge(pair, at = null) {
    const run = this.run();
    if (!run || !run.mergeWeaponPair) return;

    if (!run.mergeWeaponPair(pair.a, pair.b)) {
      haptic('tick');
      return;
    }

    haptic('impact');
    // 合成礼花: the weld is celebrated where the finger let go, and the run's
    // own level-up chime rings underneath.
    if (at) this.mergeFx(at.x, at.y, nextRarity(pair.rarity)?.color || 0xffd166);
    this.scheduleRebuild();
  }

  // ---------------------------------------------------------------- cards

  buildCard(item, index, cx, cy, w, h, s) {
    const left = cx - w / 2;
    const top = cy - h / 2;
    const right = cx + w / 2;
    const radius = Math.max(5, Math.round(Math.min(w, h) * 0.16));
    const edge = Math.max(1.5, Math.round(2 * s));
    const pad = Math.max(4, Math.round(6 * s));

    // 木框纸面: cream paper, thin dark wood frame — drawn in code after
    // shop-card.png, never a thick orange frame picture.
    const g = this.add.graphics().setDepth(2);

    // 图标: the dark slate tile at the left, holding the item's picture.
    const boxSize = Math.min(Math.round(h - pad * 2), Math.round(74 * s));
    const boxX = left + pad + boxSize / 2;
    const boxY = cy;
    const tileG = this.add.graphics().setDepth(3);
    const iconImg = addItemIcon(this, boxX, boxY, item.key, boxSize * 0.74, 4);

    const textX = boxX + boxSize / 2 + Math.max(5, Math.round(9 * s));

    // 问号: the small round key at the top-right corner opens the details.
    const cornerPad = Math.max(4, Math.round(5 * s));
    const helpSize = Math.max(13, Math.round(16 * s));
    const helpX = right - cornerPad - helpSize / 2;
    const helpY = top + cornerPad + helpSize / 2;
    const help = this.addHelpMark({
      x: helpX,
      y: helpY,
      size: helpSize,
      depth: 5
    });

    // 锁定键: a fat round key left of the "?". One tap pins the card — through
    // a refresh and into the next wave's shop — another tap frees it. The lock
    // shows on the card itself, no detail sheet needed.
    const lockSize = Math.max(19, Math.round(24 * s));
    const lockX = helpX - helpSize / 2 - Math.max(3, Math.round(5 * s)) - lockSize / 2;
    const lockY = helpY;
    const lockG = this.add.graphics().setDepth(5);
    const lockIcon = this.add
      .image(lockX, lockY, 'icon-lock')
      .setDepth(6);

    // 流派: the tag in the school's own colour, left of the lock key, which is
    // itself left of the little "?".
    const nameY = Math.max(top + pad + Math.round(boxSize * 0.2), helpY + helpSize * 0.1);
    const school = item.school ? SCHOOL_BY_KEY[item.school] : null;
    const tag = this.addSchoolTag({
      x: lockX - lockSize / 2 - Math.max(2, Math.round(4 * s)),
      y: nameY,
      school,
      fontSize: Math.max(9, Math.round(10.5 * s)),
      depth: 4
    });

    const nameSize = Math.max(10, Math.round(13.5 * s));
    const nameRoom = Math.max(28, tag.left - Math.round(4 * s) - textX);
    const nameText = this.add
      .text(textX, nameY, item.name, {
        fontFamily: FONT,
        fontSize: `${nameSize}px`,
        color: INK,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(4);
    if (nameText.width > nameRoom) {
      nameText.setFontSize(
        Math.max(8, Math.round(nameSize * (nameRoom / nameText.width)))
      );
    }

    // 价格: bottom-right of the paper, its own coin pile.
    const priceRowY = top + Math.round(h * 0.73);
    const priceSize = Math.max(10, Math.round(12 * s));
    const coinSize = Math.max(11, Math.round(14 * s));
    const priceText = this.add
      .text(right - pad, priceRowY, String(item.price), {
        fontFamily: FONT,
        fontSize: `${priceSize}px`,
        color: PRICE_INK,
        fontStyle: 'bold'
      })
      .setOrigin(1, 0.5)
      .setDepth(4);
    const coinIcon = this.add
      .image(0, priceRowY, 'pick-coin')
      .setDisplaySize(coinSize, coinSize)
      .setDepth(4);

    const soldText = this.add
      .text(right - pad, priceRowY, '已购买', {
        fontFamily: FONT,
        fontSize: `${Math.max(9, Math.round(11 * s))}px`,
        color: '#8a2a1a',
        fontStyle: 'bold'
      })
      .setOrigin(1, 0.5)
      .setDepth(4)
      .setVisible(false);

    // 简述: one line only, from the icon box to the price column — never the
    // whole paragraph the detail sheet carries.
    const coinGap = Math.max(3, Math.round(4 * s));
    const priceColW = coinSize + coinGap + priceText.width;
    const briefMax = Math.max(
      30,
      right - pad - priceColW - textX - Math.max(3, Math.round(4 * s))
    );
    const briefText = this.add
      .text(textX, priceRowY, '', {
        fontFamily: FONT,
        fontSize: `${Math.max(9, Math.round(11 * s))}px`,
        color: SUB_INK,
        wordWrap: { width: briefMax, useAdvancedWrap: true },
        lineSpacing: Math.round(2 * s)
      })
      .setOrigin(0, 0.5)
      .setDepth(4);
    // 完整显示: the whole brief wraps over two lines, never cut off — the
    // briefs themselves are kept short enough for two lines.
    this.fitLines(briefText, item.brief || item.desc || '', 2);

    const content = [
      tileG,
      iconImg,
      nameText,
      briefText,
      priceText,
      coinIcon,
      tag.g,
      tag.text
    ];

    const paint = () => {
      const affordable = this.coins() >= item.price;
      const locked = !!item.locked;

      g.clear();
      // 纸面: cream paper, dimmed once sold.
      g.fillStyle(item.sold ? PAPER_SOLD : PAPER, 0.98);
      g.fillRoundedRect(left, top, w, h, radius);
      // 木框: thin dark wood frame; a pinned card wears a gold one.
      g.lineStyle(edge, locked ? FRAME_LOCKED : FRAME, locked ? 1 : 0.95);
      g.strokeRoundedRect(
        left + edge / 2,
        top + edge / 2,
        w - edge,
        h - edge,
        radius
      );
      // A hairline of light along the inside of the top edge.
      g.lineStyle(1, 0xfff0d0, 0.5);
      g.lineBetween(left + radius, top + edge + 2, right - radius, top + edge + 2);

      // 图标底: the dark slate tile with its brown rim.
      const boxRadius = Math.max(4, Math.round(boxSize * 0.14));
      tileG.clear();
      tileG.fillStyle(ICON_BOX, 1);
      tileG.fillRoundedRect(
        boxX - boxSize / 2,
        boxY - boxSize / 2,
        boxSize,
        boxSize,
        boxRadius
      );
      tileG.lineStyle(Math.max(1.5, Math.round(2 * s)), ICON_EDGE_CREAM, 1);
      tileG.strokeRoundedRect(
        boxX - boxSize / 2,
        boxY - boxSize / 2,
        boxSize,
        boxSize,
        boxRadius
      );

      for (const obj of content) obj.setAlpha(item.sold ? 0.4 : 1);

      // 买不起: the price turns red; a tap shakes it.
      priceText
        .setVisible(!item.sold)
        .setText(String(item.price))
        .setColor(affordable ? PRICE_INK : PRICE_LOW_INK);
      coinIcon
        .setVisible(!item.sold)
        .setAlpha(item.sold ? 0.4 : affordable ? 1 : 0.75);
      coinIcon.x = right - pad - priceText.width - coinGap - coinSize / 2;

      soldText.setVisible(item.sold);
      briefText.setVisible(!item.sold);
      help.g.setVisible(!item.sold);
      help.text.setVisible(!item.sold);

      // 锁定键: gold while pinned, a quiet cream key while free.
      lockG.clear();
      lockG.fillStyle(locked ? FRAME_LOCKED : 0xfbf1da, 1);
      lockG.fillCircle(lockX, lockY, lockSize / 2);
      lockG.lineStyle(1.5, locked ? 0x8a5a12 : 0x5d3521, 0.95);
      lockG.strokeCircle(lockX, lockY, lockSize / 2 - 1);
      lockIcon.setDisplaySize(lockSize * 0.52, lockSize * 0.52);
      lockIcon.setTint(locked ? 0xffe9c4 : 0x8a6a44);
      lockG.setVisible(!item.sold);
      lockIcon.setVisible(!item.sold);
    };

    paint();

    // 短按买入，长按看详情: a quick tap buys at once; holding for LONG_PRESS
    // opens the detail sheet instead.
    const zone = this.add.zone(cx, cy, w, h).setDepth(6).setInteractive();
    let timer = null;
    const cancel = () => {
      if (timer) {
        timer.remove();
        timer = null;
      }
    };
    zone.on('pointerdown', () => {
      if (item.sold) return;
      cancel();
      timer = this.time.delayedCall(LONG_PRESS, () => {
        timer = null;
        haptic('tick');
        this.openDetail(index);
      });
    });
    zone.on('pointerup', () => {
      if (!timer) return;
      cancel();
      this.buy(index);
    });
    zone.on('pointerout', cancel);

    // 小问号: its own zone sits above the card, so a tap opens the details
    // instead of buying.
    const helpZone = this.add
      .zone(helpX, helpY, helpSize + 8 * s, helpSize + 8 * s)
      .setDepth(8)
      .setInteractive();
    helpZone.on('pointerdown', () => {
      if (item.sold) return;
      haptic('tick');
      this.openDetail(index);
    });

    // 锁定键: its own zone above the card too — a tap pins or frees the card.
    const lockZone = this.add
      .zone(lockX, lockY, lockSize + 10 * s, lockSize + 10 * s)
      .setDepth(8)
      .setInteractive();
    lockZone.on('pointerdown', () => {
      if (item.sold) return;
      this.toggleLock(index);
    });

    this.refs.push({
      item,
      paint,
      priceObjs: [priceText, coinIcon],
      // 翻动: everything the card paints, so a refresh can flip the shelf over.
      flipObjs: [
        g,
        tileG,
        iconImg,
        nameText,
        briefText,
        priceText,
        coinIcon,
        soldText,
        tag.g,
        tag.text,
        help.g,
        help.text,
        lockG,
        lockIcon
      ]
    });
  }

  /// 一行: trims a one-line label with an ellipsis until it fits the width.
  fitLine(label, text, maxWidth) {
    label.setText(text);
    let shown = text;
    let guard = 0;

    while (label.width > maxWidth && shown.length > 1 && guard++ < 200) {
      shown = shown.slice(0, -1);
      label.setText(`${shown}…`);
    }
  }

  /// 多行: measures the wrapped height and, if it still needs more room than it
  /// was given, trims it and ends it with an ellipsis.
  fitRoom(label, text, room) {
    label.setText(text);
    let shown = text;
    let guard = 0;

    while (label.height > room && shown.length > 1 && guard++ < 200) {
      shown = shown.slice(0, -1);
      label.setText(`${shown}…`);
    }
  }

  fitLines(label, text, maxLines) {
    label.setText('M');
    const lineH = Math.max(1, label.height);
    const spacing = Number(label.lineSpacing) || 0;
    const room = lineH * maxLines + spacing * Math.max(0, maxLines - 1) + 1;
    this.fitSoftRoom(label, text, room);
  }

  /// 软排版: the text first steps its own type down until it fits the room it
  /// was given, and only a very long line is trimmed at the end — nothing
  /// overflows its paper.
  fitSoftRoom(label, text, room, baseSize = null) {
    let base = baseSize;
    if (!base) {
      const style = label.style && label.style.fontSize;
      base = style ? Math.round(parseFloat(style) || 12) : 12;
    }
    for (const factor of [1, 0.88, 0.78, 0.68, 0.58]) {
      label.setFontSize(Math.max(8, Math.round(base * factor)));
      label.setText(text);
      if (label.height <= room) return;
    }
    this.fitRoom(label, text, room);
  }

  /// Pins or unpins a card straight from the shelf key. A locked card stays on
  /// the shelf through a refresh and through the next wave's shop until it is
  /// bought.
  toggleLock(index) {
    const run = this.run();
    const item = (this.stock() || [])[index];
    if (!run || !run.toggleShopLock || !item || item.sold) return;

    const locked = run.toggleShopLock(index);
    haptic('tick');
    Sfx.click();

    // Repaint just this card: a full rebuild would wipe the toast that says
    // what just happened.
    const ref = this.refs.find((entry) => entry.item === item);
    if (ref) ref.paint();

    this.toast(locked ? `已锁定：${item.name}` : `已解锁：${item.name}`);
  }

  /// Pins or unpins a card from the detail sheet.
  toggleLock(index) {
    const run = this.run();
    const item = (this.stock() || [])[index];
    if (!run || !run.toggleShopLock || !item || item.sold) return;

    const locked = run.toggleShopLock(index);
    haptic('tick');

    // Repaint just this card: a full rebuild would wipe the toast that says
    // what just happened.
    const ref = this.refs.find((entry) => entry.item === item);
    if (ref) ref.paint();

    this.toast(locked ? `已锁定：${item.name}` : `已解锁：${item.name}`);
  }

  /// The numbers a gun is actually shooting at, plus its flavour line.
  weaponDetail(slot) {
    const run = this.run();
    const def = weaponDef(slot);
    if (!def) return '';

    const parts = [];
    if (run && run.state) {
      const stats = weaponStats(slot, run.state);
      if (stats) {
        parts.push(`伤害 ${Math.round(stats.damage)}`);
        parts.push(`间隔 ${(stats.interval / 1000).toFixed(2)} 秒`);
        parts.push(`射程 ${Math.round(stats.range)}`);
        if (stats.pierce) parts.push(`穿透 ${stats.pierce}`);
        // 元素: the mark a gun's hits leave, so the choice can be made on it.
        const element = ELEMENTS[stats.element];
        if (element) parts.push(`${element.name}`);
      }
    }
    if (def.note) parts.push(def.note);
    return parts.join(' · ');
  }

  /// One line for the second row of a sheet: level for a gun, kind and stack
  /// count for a trinket.
  itemGrade(item) {
    if (item.kind === 'weapon') return `Lv${item.level || 1}`;
    const stacks = Math.max(1, item.stacks || 1);
    return `${item.active ? '主动' : '被动'}${stacks > 1 ? ` ×${stacks}` : ''}`;
  }

  /// Everything the card does, for the detail sheet.
  itemDetail(item) {
    if (item.kind === 'weapon') {
      return this.weaponDetail({
        key: item.key,
        level: item.level || 1,
        rarity: item.rarity
      });
    }
    return item.desc;
  }

  /// 羁绊进度: how many pieces of the card's school the run carries right
  /// now, and how many more its next bond asks for.
  bondNote(item) {
    if (!item || !item.school) return '';
    const run = this.run();
    if (!run || !run.state) return '';

    const school = SCHOOL_BY_KEY[item.school];
    if (!school) return '';

    const counts = schoolCounts(
      run.items || {},
      run.state.weapons || [],
      weaponDef
    );
    const have = counts[school.key] || 0;

    if (have >= 4) return `已凑 ${have} 件 · 4 件羁绊已达成`;
    const goal = have >= 2 ? 4 : 2;
    return `已凑 ${have} 件 · 还差 ${goal - have} 件凑满 ${goal} 件`;
  }

  /// 详情: long-press or the little "?" opens this sheet — big icon, name,
  /// school, rarity, the whole effect, the bond progress, the price and the
  /// buy key. A tap outside the sheet puts it away.
  openDetail(index) {
    const item = (this.stock() || [])[index];
    if (!item || item.sold) return;

    this.detailIndex = index;

    const W = viewSize(this).width;
    const H = viewSize(this).height;
    const ds = this.overlayScale(W, H);
    const rarity = rarityFor(item.rarity || 'common');

    const panelW = Math.min(W - 28 * ds, 360 * ds);
    const panelH = Math.min(H - 90 * ds, 330 * ds);
    const cx = W / 2;
    const cy = H / 2;
    const left = cx - panelW / 2;
    const top = cy - panelH / 2;
    const right = cx + panelW / 2;
    const bottom = cy + panelH / 2;
    const pad = Math.max(8, Math.round(14 * ds));

    const dim = this.add
      .rectangle(cx, cy, W, H, 0x081014, 0.72)
      .setDepth(20)
      .setInteractive();
    dim.on('pointerdown', () => this.closeDetail());

    const panel = this.add.graphics().setDepth(21);
    this.paperPanel(panel, left, top, panelW, panelH, {
      radius: Math.max(8, Math.round(14 * ds)),
      line: Math.max(2, Math.round(3 * ds))
    });

    // A tap on the sheet itself does nothing; only the dim edge closes it, so
    // the buy, lock and close keys always keep their own taps.
    this.add
      .zone(cx, cy, panelW, panelH)
      .setDepth(21)
      .setInteractive()
      .on('pointerdown', () => {});

    // 大图标: the slate tile, larger than on the card, top-left of the sheet.
    const boxSize = Math.min(Math.round(60 * ds), Math.round(panelH * 0.24));
    const boxX = left + pad + boxSize / 2;
    const boxY = top + pad + boxSize / 2;
    const boxRadius = Math.max(4, Math.round(boxSize * 0.16));
    const tileG = this.add.graphics().setDepth(22);
    tileG.fillStyle(ICON_BOX, 1);
    tileG.fillRoundedRect(
      boxX - boxSize / 2,
      boxY - boxSize / 2,
      boxSize,
      boxSize,
      boxRadius
    );
    tileG.lineStyle(Math.max(1.5, Math.round(2.2 * ds)), ICON_EDGE_CREAM, 1);
    tileG.strokeRoundedRect(
      boxX - boxSize / 2,
      boxY - boxSize / 2,
      boxSize,
      boxSize,
      boxRadius
    );
    addItemIcon(this, boxX, boxY, item.key, boxSize * 0.76, 23);

    const textX = boxX + boxSize / 2 + Math.max(8, Math.round(12 * ds));
    const nameSize = Math.max(14, Math.round(21 * ds));
    const nameY = top + pad + nameSize * 0.52;
    const nameText = this.add
      .text(textX, nameY, item.name, {
        fontFamily: FONT,
        fontSize: `${nameSize}px`,
        color: INK,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(22);

    // A long name steps down in size rather than running over the sheet.
    const nameRoom = Math.max(40, right - pad - textX);
    if (nameText.width > nameRoom) {
      nameText.setFontSize(
        Math.max(10, Math.round(nameSize * (nameRoom / nameText.width)))
      );
    }

    // 流派 · 稀有度: the school in its own colour, then the tier in its own,
    // both on the line under the name.
    const school = item.school ? SCHOOL_BY_KEY[item.school] : null;
    const subSize = Math.max(10, Math.round(12 * ds));
    const schoolY = nameY + nameSize * 0.62 + Math.round(3 * ds) + subSize * 0.4;
    const schoolText = this.add
      .text(textX, schoolY, school ? school.name : '通用', {
        fontFamily: FONT,
        fontSize: `${subSize}px`,
        color: school ? this.hexOf(this.shade(school.color, 0.8)) : '#7a5a34',
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(22);

    const rarityLine = this.add
      .text(
        schoolText.x + schoolText.width + Math.round(6 * ds),
        schoolY,
        `· ${rarity.name} · ${this.itemGrade(item)}`,
        {
          fontFamily: FONT,
          fontSize: `${subSize}px`,
          color: this.hexOf(this.shade(rarity.color, 0.72)),
          fontStyle: 'bold'
        }
      )
      .setOrigin(0, 0.5)
      .setDepth(22);
    if (rarityLine.x + rarityLine.width > right - pad) {
      rarityLine.setFontSize(
        Math.max(
          9,
          Math.round(subSize * ((right - pad - rarityLine.x) / rarityLine.width))
        )
      );
    }

    // Bottom block measured from the bottom up: the keys first, then the price
    // row, then the bond line; the effect text takes the room above them.
    const buttonH = Math.max(24, Math.round(34 * ds));
    const buttonY = bottom - pad - buttonH / 2;
    const priceSize = Math.max(12, Math.round(15 * ds));
    const coinSize = Math.max(12, Math.round(15 * ds));
    const priceY = buttonY - buttonH / 2 - Math.round(14 * ds);

    const bond = this.bondNote(item);
    const bondSize = Math.max(10, Math.round(12 * ds));
    let bondY = priceY - priceSize * 0.55 - Math.round(10 * ds);
    if (bond) {
      const bondText = this.add
        .text(left + pad, bondY, `羁绊：${bond}`, {
          fontFamily: FONT,
          fontSize: `${bondSize}px`,
          color: '#4a2c18',
          fontStyle: 'bold'
        })
        .setOrigin(0, 0.5)
        .setDepth(22);
      const bondMax = panelW - pad * 2;
      if (bondText.width > bondMax) {
        bondText.setFontSize(
          Math.max(9, Math.round(bondSize * (bondMax / bondText.width)))
        );
      }
      bondY -= bondSize * 0.6;
    }

    // 完整效果: the whole description, dark on the paper, trimmed only when
    // the sheet itself has no more room for it.
    const descSize = Math.max(10, Math.round(12.5 * ds));
    const descTop =
      Math.max(boxY + boxSize / 2, schoolY + subSize * 0.55) +
      Math.round(10 * ds);
    const descRoom = Math.max(
      descSize,
      bondY - Math.round(6 * ds) - descTop
    );
    const detailText = this.add
      .text(left + pad, descTop, '', {
        fontFamily: FONT,
        fontSize: `${descSize}px`,
        color: INK,
        wordWrap: { width: panelW - pad * 2, useAdvancedWrap: true },
        lineSpacing: Math.round(2 * ds)
      })
      .setOrigin(0, 0)
      .setDepth(22);
    this.fitSoftRoom(detailText, this.itemDetail(item), descRoom, descSize);

    // 价格: the coin pile and the price, on the row above the keys.
    const priceText = this.add
      .text(0, priceY, String(item.price), {
        fontFamily: FONT,
        fontSize: `${priceSize}px`,
        color: PRICE_INK,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(22);
    const coinGap = Math.max(3, Math.round(5 * ds));
    const coinIcon = this.add
      .image(left + pad + coinSize / 2, priceY, 'pick-coin')
      .setDisplaySize(coinSize, coinSize)
      .setDepth(22);
    priceText.setX(left + pad + coinSize + coinGap);

    const full = this.blockReason(index) === 'full';
    const actions = [
      {
        label: full ? '更换…' : `购买 ${item.price}`,
        primary: true,
        onPress: () => {
          this.detailIndex = null;
          this.buy(index, { priceObjs: [priceText, coinIcon] });
        }
      },
      {
        label: item.locked ? '解锁' : '锁定',
        primary: false,
        onPress: () => {
          const locked = this.run().toggleShopLock(index);
          this.detailIndex = null;
          haptic('tick');
          this.toast(locked ? `已锁定：${item.name}` : `已解锁：${item.name}`);
          this.scheduleRebuild();
        }
      },
      {
        label: '关闭',
        primary: false,
        onPress: () => this.closeDetail()
      }
    ];

    const sideGap = Math.max(5, Math.round(10 * ds));
    const buttonW = (panelW - sideGap * (actions.length + 1)) / actions.length;
    actions.forEach((action, i) => {
      this.vermilionButton({
        x: left + sideGap * (i + 1) + buttonW * (i + 0.5),
        y: buttonY,
        width: buttonW,
        height: buttonH,
        label: action.label,
        fontSize: Math.max(9, Math.round(12 * ds)),
        depth: 22,
        primary: action.primary,
        onPress: action.onPress
      });
    });

    sharpenText(this);
  }

  closeDetail() {
    this.detailIndex = null;
    Sfx.cancel();
    this.scheduleRebuild();
  }

  /// Why a card cannot be bought right now: '' when it can, otherwise a code
  /// the shop turns into a sentence. Nothing is charged before this passes.
  blockReason(index) {
    const run = this.run();
    const item = (this.stock() || [])[index];

    if (!run || !run.state || !item || item.sold) return 'gone';
    if (this.coins() < item.price) return 'coins';

    if (item.kind === 'item') {
      const def = ITEM_BY_KEY[item.key];
      const stacks = Math.max(1, item.stacks || 1);
      if (!def || this.owned(item.key) + stacks > (def.max || 1)) return 'max';
    }

    if (item.kind === 'weapon') {
      const same =
        run.weaponMergeIndex &&
        run.weaponMergeIndex(item.key, item.rarity) >= 0;
      if (!same && run.state.weapons.length >= WEAPON_SLOTS) return 'full';
    }

    return '';
  }

  hexOf(color) {
    return `#${Number(color).toString(16).padStart(6, '0')}`;
  }

  /// 抖动: a price that could not be paid shakes on its spot, so the refusal
  /// is felt as well as read.
  shakePrice(objs) {
    const list = (Array.isArray(objs) ? objs : [objs]).filter(
      (obj) => obj && obj.active
    );
    if (list.length === 0) return;
    if (list[0].getData && list[0].getData('shaking')) return;

    const W = viewSize(this).width;
    const H = viewSize(this).height;
    const amp = Math.max(2, Math.round(3 * this.shopScale(W, H)));

    for (const obj of list) {
      if (obj.setData) obj.setData('shaking', 1);
      const baseX = obj.x;
      this.tweens.add({
        targets: obj,
        x: baseX + amp,
        duration: 50,
        yoyo: true,
        repeat: 3,
        onComplete: () => {
          if (!obj.active) return;
          obj.x = baseX;
          if (obj.setData) obj.setData('shaking', 0);
        }
      });
    }
  }

  /// A short line so a tap that does not go through always says why instead of
  /// looking dead — a cream paper slip with dark text, like the cards.
  toast(text) {
    const W = viewSize(this).width;
    const H = viewSize(this).height;
    const ds = this.overlayScale(W, H);
    const fontSize = Math.max(10, Math.round(14 * ds));

    const label = this.add
      .text(W / 2, H * 0.56, text, {
        fontFamily: FONT,
        fontSize: `${fontSize}px`,
        color: INK,
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(31);
    label.setResolution(TEXT_RESOLUTION);

    const padX = Math.max(8, Math.round(14 * ds));
    const padY = Math.max(5, Math.round(9 * ds));
    const bw = label.width + padX * 2;
    const bh = label.height + padY * 2;
    const bx = W / 2;
    const by = H * 0.56;
    const g = this.add.graphics().setDepth(30);
    g.fillStyle(PAPER, 0.98);
    g.fillRoundedRect(bx - bw / 2, by - bh / 2, bw, bh, Math.min(10, bh / 2));
    g.lineStyle(2, FRAME, 0.95);
    g.strokeRoundedRect(bx - bw / 2, by - bh / 2, bw, bh, Math.min(10, bh / 2));

    this.tweens.add({
      targets: [label, g],
      alpha: 0,
      delay: 900,
      duration: 260,
      onComplete: () => {
        if (label.active) label.destroy();
        if (g.active) g.destroy();
      }
    });
  }

  /// A shop re-renders, it does not tear itself down inside the tap that asked
  /// for it: rebuilding on the next tick keeps every tap after it alive.
  scheduleRebuild() {
    this.busy = true;

    this.time.delayedCall(0, () => {
      this.busy = false;
      if (this.scene && this.scene.isActive() && this.children) this.rebuild();
    });
  }

  buy(index, source = null) {
    const run = this.run();
    if (!run || !run.buyShopItem || this.busy) return;

    const item = (this.stock() || [])[index];
    if (!item) return;

    const reason = this.blockReason(index);
    const ref = this.refs.find((entry) => entry.item === item);

    // A full loadout does not fail: it asks which gun to give up instead.
    if (reason === 'full') {
      if (this.coins() < item.price) {
        this.toast(`金币不够：${item.name} 要 ${item.price}`);
        if (ref) {
          ref.paint();
          this.shakePrice(ref.priceObjs);
        }
        if (source && source.priceObjs) this.shakePrice(source.priceObjs);
        haptic('tick');
        return;
      }

      this.replaceItem = { index };
      this.pickedSlot = null;
      haptic('tick');
      this.scheduleRebuild();
      return;
    }

    // 买不起: the number turns red and shakes on the card, or in the sheet.
    if (reason === 'coins') {
      this.toast(`金币不够：${item.name} 要 ${item.price}`);
      if (ref) {
        ref.paint();
        this.shakePrice(ref.priceObjs);
      }
      if (source && source.priceObjs) this.shakePrice(source.priceObjs);
      haptic('tick');
      return;
    }

    if (reason === 'max') {
      this.toast('这件道具已经拿满了');
      haptic('tick');
      return;
    }

    if (reason) return;

    let bought = false;
    try {
      bought = run.buyShopItem(index) === true;
    } catch (error) {
      console.warn('Shop purchase failed:', error);
    }

    if (!bought) {
      this.toast('没能买下，再试一次');
      haptic('tick');
      return;
    }

    haptic('impact');
    Sfx.buy();
    // 店主的话: the shopkeeper calls out to the buyer as the shelf re-renders.
    this.keeperSay(
      KEEPER_BUY[Phaser.Math.Between(0, KEEPER_BUY.length - 1)]
    );
  }

  /// The character sheet, over the frozen shop.
  openStats() {
    if (this.statsPanel) {
      this.statsPanel.close();
      this.statsPanel = null;
    }
    this.statsPanel = openStatsPanel(this);
  }

  refreshItems() {
    const run = this.run();
    if (!run || !run.refreshShopItems) return;

    const cost = this.refreshCost();

    if (!run.refreshShopItems()) {
      this.toast(`刷新要 ${cost} 金币`);
      haptic('tick');
      return;
    }

    // 明确反馈: the key's own riffle rings out, the shelf flips over card by
    // card, and the new stock renders once the old one is flat.
    Sfx.refresh();
    haptic('impact');

    const refs = this.refs.filter((ref) => ref.flipObjs && ref.flipObjs.length);
    refs.forEach((ref, i) => {
      this.tweens.add({
        targets: ref.flipObjs,
        scaleY: 0.04,
        duration: 130,
        delay: i * 26,
        ease: 'Cubic.in'
      });
    });

    this.time.delayedCall(
      150 + refs.length * 26,
      () => {
        if (this.scene && this.scene.isActive() && this.children) this.rebuild();
      }
    );
  }

  leave() {
    Sfx.confirm();
    haptic('tick');
    const run = this.run();
    this.scene.stop();
    if (run && run.leaveShop) run.leaveShop();
  }
}
