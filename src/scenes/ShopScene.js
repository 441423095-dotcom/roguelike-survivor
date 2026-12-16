// The between-wave shop: a shelf of odd passive trinkets, plus a paid refresh.
// It sits over the frozen run and lets the player buy as much as their purse
// allows — or walk away with the coins. Plain stat cards live in the level-up
// picks, never here.

import { computeLayout } from '../ui/layout.js';
import { COLORS, FONT } from '../ui/style.js';
import { makeButton, addItemIcon } from '../ui/widgets.js';
import { sharpenText } from '../ui/text.js';
import { haptic } from '../haptics.js';
import { SCHOOL_BY_KEY } from '../game/schools.js';
import { Sfx } from '../game/audio.js';
import { SHOP_REFRESH_COST } from '../game/shop.js';
import { WEAPONS, WEAPON_SLOTS, weaponDef, weaponStats } from '../game/weapons.js';
import { nextRarity, rarityFor, weaponName } from '../game/rarities.js';
import { ITEM_BY_KEY } from '../game/passives.js';
import { ELEMENTS } from '../game/elements.js';
import { openStatsPanel } from '../ui/statsPanel.js';
import { applyCameraZoom, viewSize } from '../ui/view.js';
import { addCardFrame, addSchoolChip } from '../ui/cardFrame.js';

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

  init(data) {
    this.wave = (data && data.wave) || 1;
    this.items = (data && data.items) || [];
    this.refs = [];
    this.replaceItem = null;
    this.pickedSlot = null;
    this.busy = false;
    this.detailIndex = null;
    this.sellTarget = null;
    this.sayText = null;
    this.sayUntil = 0;
    this.sayTimer = null;
    this.keeperPos = null;
  }

  create() {
    applyCameraZoom(this);
    this.build();

    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.onResize, this);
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

  /// The purse reads "34/50" once 生锈的硬币 has locked it, so the cap is never a
  /// surprise.
  purse() {
    const run = this.run();
    const cap = run && run.state ? run.state.coinCap : Infinity;
    const coins = this.coins();
    return Number.isFinite(cap) ? `${coins}/${cap}` : String(coins);
  }

  /// A note in the header while 打折券 is working, so a cheaper shelf is
  /// explained rather than looking like a bug.
  discountNote() {
    const run = this.run();
    const coupons = run && run.items ? run.items.coupon || 0 : 0;
    return coupons > 0 ? ` · 打折中 -${coupons * 15}%` : '';
  }

  /// What the next re-roll costs right now: it climbs with every refresh in
  /// this visit and 会员卡 takes its slice off.
  refreshCost() {
    const run = this.run();
    if (run && run.refreshCost) return run.refreshCost();
    return SHOP_REFRESH_COST;
  }

  /// How many of this item the run already owns, read live so the card's tag
  /// updates the moment a copy is bought.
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
  /// outgrows what the height can seat, so a wide, short panel (an unfolded
  /// foldable, a tablet lying down) gets the same full cards as a phone instead
  /// of eight thin strips with their text cut off.
  shopScale(W, H) {
    return Math.min(computeLayout(W, H).uiScale, H / 860);
  }

  build() {
    const W = viewSize(this).width;
    const H = viewSize(this).height;
    const s = this.shopScale(W, H);
    const items = this.stock();

    // 内容区: the shelf stops widening once a tablet has room for the two
    // columns, and the column stays centred, so nothing stretches out to the
    // corners of a wide screen.
    const contentW = Math.min(W - 24 * s, 560);
    const contentX = (W - contentW) / 2;

    // 店内: the shop is a timber room — back wall, wooden beam and hanging
    // gourds, the shopkeeper and the wooden counter — every piece a whole
    // library picture.
    const bandH = Math.round(44 * s);
    this.paintShopRoom(W, H, contentX, contentW, bandH, s);

    const topPad = bandH + Math.max(8 * s, H * 0.018);
    const titleSize = Math.round(21 * s);
    const titleY = topPad + titleSize * 0.62;

    this.add
      .text(W / 2, titleY, '忍具铺', {
        fontFamily: FONT,
        fontSize: `${titleSize}px`,
        color: COLORS.ink,
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(2)
      .setShadow(0, 2, '#140b05', 3, false, true);

    // 顶栏: the two buttons share the title's own height and line up with the
    // edges of the content column, never with the far corners of the panel.
    const headH = Math.round(30 * s);
    const headW = Math.min(contentW * 0.32, 112 * s);

    makeButton(this, {
      x: contentX + headW / 2,
      y: titleY,
      width: headW,
      height: headH,
      icon: 'gauge',
      label: '角色属性',
      fontSize: Math.round(12 * s),
      accent: 0xe8b34b,
      depth: 3,
      onPress: () => this.openStats()
    });

    makeButton(this, {
      x: contentX + contentW - headW / 2,
      y: titleY,
      width: headW,
      height: headH,
      icon: 'rotate-ccw',
      label: `刷新 ${this.refreshCost()}`,
      fontSize: Math.round(12 * s),
      accent: 0xe8b34b,
      depth: 3,
      onPress: () => this.refreshItems()
    });

    const subSize = Math.round(12 * s);
    const subY = titleY + headH / 2 + 6 * s + subSize * 0.55;

    this.add
      .text(
        W / 2,
        subY,
        `第 ${this.wave} 波结束 · 道具在上，武器在下${this.discountNote()}`,
        {
          fontFamily: FONT,
          fontSize: `${subSize}px`,
          color: COLORS.dim
        }
      )
      .setOrigin(0.5)
      .setDepth(2)
      .setShadow(0, 1, '#140b05', 2, false, true);

    // 金币栏: one small line — a coin and the number — instead of a heavy
    // capsule, so the header stays light and the cards keep the room.
    const purseSize = Math.round(17 * s);
    const purseIcon = Math.round(16 * s);
    const purseY = subY + subSize * 0.6 + 9 * s;

    this.coinText = this.add
      .text(0, purseY, this.purse(), {
        fontFamily: FONT,
        fontSize: `${purseSize}px`,
        color: COLORS.goldHex,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(3);

    const purseGap = Math.round(6 * s);
    const purseW = purseIcon + purseGap + this.coinText.width;
    const purseLeft = W / 2 - purseW / 2;

    this.add
      .image(purseLeft + purseIcon / 2, purseY, 'pick-coin')
      .setDisplaySize(purseIcon, purseIcon)
      .setDepth(3);
    this.coinText.setX(purseLeft + purseIcon + purseGap);

    let headerBottom = purseY + purseSize * 0.6 + 6 * s;

    // A mergeable pair gets its own strip above the cards.
    const pairs = this.mergePairs();
    const bannerH = pairs.length > 0 ? Math.round(34 * s) : 0;

    if (pairs.length > 0) {
      const bannerY = headerBottom + bannerH / 2 + 4 * s;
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

    // 底部: the hint, the continue button and the owned strip are measured
    // from the bottom up first, so the shelf above them can never slide under
    // them however short the panel is.
    const hintSize = Math.round(11 * s);
    const hintY = H - 8 * s - hintSize * 0.5;

    const contW = Math.min(contentW, 250 * s);
    const contH = Math.round(40 * s);
    const contY = hintY - hintSize * 0.5 - 8 * s - contH / 2;

    const replacing = !!this.replaceItem;
    const barH = Math.round((replacing ? 92 : 48) * s);
    const barTop = contY - contH / 2 - 8 * s - barH;

    const areaTop = headerBottom + 8 * s;
    const areaBottom = barTop - 8 * s;

    // Trinkets on the top shelf, weapons under them, both in a two-column grid.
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
    const colGap = Math.round(12 * s);
    const cellW = (cardW - colGap) / 2;
    const labelH = Math.round(15 * s);
    const rowGap = Math.round(8 * s);
    const shelfGap = Math.round(10 * s);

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

    // 卡高: the floor is what a card needs for its icon, its name, two lines
    // of desc and its price. The header, the purse and the buttons already
    // gave their room up, so that floor is met on every panel; the ceiling
    // stops the cards from growing past what the shelf can breathe around.
    const minCell = Math.ceil(90 * s);
    const maxCell = Math.round(104 * s);
    const rawH = (avail - labelTotal - gapTotal) / Math.max(1, totalRows);
    const cellH = Math.max(minCell, Math.min(maxCell, Math.round(rawH)));

    const usedH = labelTotal + gapTotal + cellH * totalRows;
    let y = areaTop + Math.max(0, (avail - usedH) / 2);

    shelves.forEach((shelf) => {
      const rows = rowsFor(shelf.cards.length);
      const warm = shelf.label.startsWith('道具');
      const shelfRowsH = rows * cellH + (rows - 1) * rowGap;

      // 货架: a dark cubby behind the whole shelf and a wooden board under
      // every row, so the cards sit on wood instead of floating on the wall.
      if (this.textures.exists('bench-shelf')) {
        this.add
          .image(
            W / 2,
            y + labelH + shelfRowsH / 2 + Math.max(1, Math.round(2 * s)),
            'bench-shelf'
          )
          .setDisplaySize(cardW + 12 * s, shelfRowsH + Math.max(8, Math.round(12 * s)))
          .setDepth(0);
      }
      for (let r = 0; r < rows; r++) {
        const boardY =
          y + labelH + r * (cellH + rowGap) + cellH + Math.max(2, Math.round(3 * s));
        if (this.textures.exists('shop-wood')) {
          this.add
            .image(W / 2, boardY, 'shop-wood')
            .setDisplaySize(cardW + 4 * s, Math.max(5, Math.round(8 * s)))
            .setTint(0x8a5a38)
            .setDepth(1);
        }
        this.add
          .rectangle(
            W / 2,
            boardY + Math.max(2, Math.round(3 * s)),
            cardW,
            Math.max(2, Math.round(3 * s)),
            0x3a2414,
            0.7
          )
          .setDepth(1);
      }

      this.add
        .text(W / 2 - cardW / 2 + 4 * s, y + labelH / 2, shelf.label, {
          fontFamily: FONT,
          fontSize: `${Math.round(11 * s)}px`,
          color: warm ? '#f0b06a' : '#8fc8ff',
          fontStyle: 'bold'
        })
        .setOrigin(0, 0.5)
        .setDepth(2)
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

    // 柜台: the wooden counter the owned strip and the continue button rest on.
    this.buildCounter(W, H, barTop, contY, contH, s);

    // What the run already carries, right where the thumb already is.
    this.buildOwnedBar(W, H, s, contentW, barTop, barH);

    makeButton(this, {
      x: W / 2,
      y: contY,
      width: contW,
      height: contH,
      icon: 'play',
      label: '继续战斗',
      fontSize: Math.round(16 * s),
      depth: 3,
      onPress: () => this.leave()
    });

    this.add
      .text(W / 2, hintY, '不买也可以继续，金币会留到下次', {
        fontFamily: FONT,
        fontSize: `${hintSize}px`,
        color: COLORS.dim
      })
      .setOrigin(0.5)
      .setDepth(3)
      .setShadow(0, 1, '#140b05', 2, false, true);

    // 店主的话: the speech bubble is painted after the rebuild, never lost
    // to it, and fades on its own a moment later.
    this.paintKeeperSay(W, s);

    sharpenText(this);
  }

  /// 店内: the shop is a timber back wall with a wooden counter at the bottom,
  /// a wooden beam and two hanging gourds across the top and the shopkeeper at
  /// its right end — whole library pictures throughout.
  paintShopRoom(W, H, contentX, contentW, bandH, s) {
    // Deep base, then the timber wall tiled at a steady pixel size.
    this.add.rectangle(W / 2, H / 2, W, H, 0x1a1109, 1).setDepth(-20);
    if (this.textures.exists('shop-wall')) {
      this.add
        .tileSprite(W / 2, H / 2, W, H, 'shop-wall')
        .setTileScale(2.4 * s, 2.4 * s)
        .setTint(0xc2a184)
        .setDepth(-19);
      // Calm the wall down so cards and words stay clearly in front of it.
      this.add
        .rectangle(W / 2, H / 2, W, H, 0x1a1109, 0.38)
        .setDepth(-18);
    }

    this.buildShopFront(W, contentX, contentW, bandH, s);
  }

  /// 店头: a wooden lintel across the top of the shop, two gourds hung from it
  /// at the left and the shopkeeper standing at its right end. The libraries
  /// hold no whole lantern or cloth-curtain picture, so those two were left out
  /// rather than faked — the wall, the beam, the gourds and the keeper are all
  /// whole library pictures.
  buildShopFront(W, contentX, contentW, bandH, s) {
    const beamH = Math.max(4, Math.round(7 * s));
    const beamY = beamH / 2 + 1;

    // 木梁: the wooden lintel across the full width, with its shade below.
    if (this.textures.exists('shop-wood')) {
      this.add
        .image(W / 2, beamY, 'shop-wood')
        .setDisplaySize(W, beamH)
        .setTint(0x8a5a34)
        .setDepth(-6);
    } else {
      this.add.rectangle(W / 2, beamY, W, beamH, 0x6a4426, 1).setDepth(-6);
    }
    this.add
      .rectangle(
        W / 2,
        beamY + beamH / 2 + Math.max(1, 1.5 * s),
        W,
        Math.max(2, Math.round(4 * s)),
        0x2a1a10,
        0.4
      )
      .setDepth(-7);

    // 葫芦: two gourds hung from the beam at the left end, each on its cord.
    if (this.textures.exists('shop-gourd')) {
      const g1 = Math.max(18, Math.round(26 * s));
      const g2 = Math.max(13, Math.round(19 * s));
      const cord = this.add.graphics().setDepth(-5);
      cord.lineStyle(Math.max(1, 1.2 * s), 0x2a1a10, 0.95);
      const hang = (x, size, drop) => {
        const cy = beamY + beamH / 2 + drop + size / 2;
        cord.lineBetween(x, beamY + beamH / 2, x, cy - size / 2 + 1);
        this.add
          .image(x, cy, 'shop-gourd')
          .setDisplaySize(size, size)
          .setDepth(-4);
      };
      hang(contentX + g1 * 0.55, g1, Math.max(1, 2 * s));
      hang(contentX + g1 * 1.15 + g2 * 0.55, g2, Math.max(3, 5 * s));
    }

    // 店主: the shopkeeper at the right end, standing behind the counter with
    // a soft shadow under his feet and a slow breath as he waits.
    const kh = Math.max(16, Math.min(bandH - Math.round(2 * s), Math.round(38 * s)));
    const kw = Math.round((kh * 16) / 28);
    const kx = contentX + contentW - kw / 2 - Math.round(2 * s);
    const ky = bandH - kh / 2 - 1;
    this.keeperPos = { x: kx, y: ky, w: kw, h: kh, bandH, W, s };
    if (this.textures.exists('shop-keeper')) {
      this.add
        .ellipse(
          kx,
          ky + kh / 2 - 1,
          kw * 1.15,
          Math.max(3, kh * 0.14),
          0x000000,
          0.35
        )
        .setDepth(-3.5);
      const keeper = this.add
        .sprite(kx, ky, 'shop-keeper', 0)
        .setDisplaySize(kw, kh)
        .setDepth(-3);
      this.tweens.add({
        targets: keeper,
        y: ky - Math.max(1, 1.5 * s),
        duration: 1100,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut'
      });
    }
  }

  /// 柜台: a wooden counter across the bottom — its plank top carries the
  /// owned strip and the continue button, its dark front runs to the panel edge.
  buildCounter(W, H, barTop, contY, contH, s) {
    const top = barTop - Math.max(2, Math.round(4 * s));
    const height = H - top;
    if (height <= 0) return;

    if (this.textures.exists('shop-wood')) {
      this.add
        .tileSprite(W / 2, top + height / 2, W, height, 'shop-wood')
        .setTileScale(2.2, 2.2)
        .setTint(0x7a5636)
        .setDepth(1);
    } else {
      this.add.rectangle(W / 2, top + height / 2, W, height, 0x3a2614, 1).setDepth(1);
    }

    // 台面: a lit lip along the top edge, and a dark seam under it.
    this.add
      .rectangle(
        W / 2,
        top + Math.max(1, Math.round(2 * s)),
        W,
        Math.max(2, Math.round(3 * s)),
        0xc08a5a,
        0.85
      )
      .setDepth(2);
    this.add
      .rectangle(
        W / 2,
        top + Math.max(3, Math.round(5 * s)),
        W,
        Math.max(1, Math.round(2 * s)),
        0x3a2414,
        0.6
      )
      .setDepth(2);
  }

  /// 店主的话: the speech bubble beside the shopkeeper, kept inside the top
  /// band so it never lands on the title or the first row of cards.
  paintKeeperSay(W, s) {
    const pos = this.keeperPos;
    if (!pos) return;
    if (!this.sayText || this.time.now >= this.sayUntil) return;

    const fontSize = Math.max(8, Math.round(11 * s));
    const label = this.add
      .text(0, 0, this.sayText, {
        fontFamily: FONT,
        fontSize: `${fontSize}px`,
        color: '#3a2817',
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(12);

    const padX = Math.max(4, Math.round(7 * s));
    const padY = Math.max(2, Math.round(4 * s));
    const bw = label.width + padX * 2;
    const bh = label.height + padY * 2;
    const room = pos.x - pos.w / 2 - Math.max(3, Math.round(4 * s));
    const bx = Math.max(bw / 2 + 4, room - bw / 2);
    const by = Math.max(bh / 2 + 2, Math.min(pos.bandH - bh / 2 - 2, pos.y));
    label.setPosition(bx, by);

    const g = this.add.graphics().setDepth(11);
    const radius = Math.min(8, bh / 2);
    g.fillStyle(0xf7ead0, 0.98);
    g.fillRoundedRect(bx - bw / 2, by - bh / 2, bw, bh, radius);
    g.lineStyle(1.5, 0x8a5a34, 0.95);
    g.strokeRoundedRect(bx - bw / 2, by - bh / 2, bw, bh, radius);
    // A little tail pointing at the shopkeeper.
    const tail = Math.max(3, Math.round(5 * s));
    g.fillStyle(0xf7ead0, 0.98);
    g.fillTriangle(
      bx + bw / 2 - 1,
      by - tail,
      bx + bw / 2 + tail + 1,
      by,
      bx + bw / 2 - 1,
      by + tail
    );
  }

  /// Say a line above the counter: the bubble shows on the rebuilt shop and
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
    const head = picked
      ? `再点一次「${weaponName(weaponDef(picked), picked.rarity)}」换上`
      : affordable
        ? `换下哪一把？${pendingName} · ${price} 金币`
        : `金币不够：${pendingName} 要 ${price}`;

    this.add
      .text(x + 10 * s, headY, head, {
        fontFamily: FONT,
        fontSize: `${Math.round(11 * s)}px`,
        color: picked
          ? COLORS.goldHex
          : affordable
            ? COLORS.ink
            : COLORS.dangerHex,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(7);

    this.add
      .text(x + barW - 10 * s, headY, '取消', {
        fontFamily: FONT,
        fontSize: `${Math.round(11 * s)}px`,
        color: COLORS.dim
      })
      .setOrigin(1, 0.5)
      .setDepth(8)
      .setInteractive()
      .on('pointerdown', () => {
        this.replaceItem = null;
        this.pickedSlot = null;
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

  /// The gear strip under the shelves. Normally it lists the carried guns on
  /// the left and the trinkets on the right; in replace mode it hands the whole
  /// strip to the guns, named and levelled, so there is never a doubt about
  /// which one is going out.
  ///
  /// 已拥有栏: only a framed circle, its icon and its level number sit in the
  /// strip — no names and no prices — and the whole strip is drawn above the
  /// cards, so no ghost text can ever bleed through from the shelf behind it.
  buildOwnedBar(W, H, s, barW, barTop, barH) {
    const run = this.run();
    if (!run || !run.state) return;

    const replacing = !!this.replaceItem;
    const x = (W - barW) / 2;

    const g = this.add.graphics().setDepth(6);
    g.fillStyle(0x2a1d12, 1);
    g.fillRoundedRect(x, barTop, barW, barH, 12);
    g.lineStyle(2, replacing ? 0xffd166 : 0xc8402a, replacing ? 0.85 : 0.3);
    g.strokeRoundedRect(x, barTop, barW, barH, 12);

    if (replacing) {
      this.buildReplaceStrip(run, x, barTop, barW, barH, s);
      return;
    }

    // Split the strip in half with a hairline.
    g.lineStyle(1, 0xc8402a, 0.18);
    g.lineBetween(
      x + barW / 2,
      barTop + 6 * s,
      x + barW / 2,
      barTop + barH - 6 * s
    );

    // 两行: the group captions own the top row and the chips the row under
    // it, so a caption can never land on an icon.
    const labelSize = Math.max(8, Math.round(10 * s));
    const labelY = barTop + 4 * s + labelSize * 0.55;
    const chipsTop = barTop + 4 * s + labelSize * 1.15 + 3 * s;
    const chipY = chipsTop + (barTop + barH - 5 * s - chipsTop) / 2;

    const chipG = this.add.graphics().setDepth(7);

    this.add
      .text(x + 10 * s, labelY, '武器', {
        fontFamily: FONT,
        fontSize: `${labelSize}px`,
        color: COLORS.dim
      })
      .setOrigin(0, 0.5)
      .setDepth(8);

    this.add
      .text(x + barW / 2 + 10 * s, labelY, '道具', {
        fontFamily: FONT,
        fontSize: `${labelSize}px`,
        color: COLORS.dim
      })
      .setOrigin(0, 0.5)
      .setDepth(8);

    // Weapons, left half: a framed circle with its icon and its level number
    // on the rim. The full name and numbers live in the sheet a tap opens.
    const weapons = run.state.weapons.slice(0, WEAPON_SLOTS);
    const chipR = Math.min(
      Math.round(14 * s),
      Math.max(6, Math.round((barTop + barH - 5 * s - chipsTop) / 2))
    );
    const halfW = barW / 2;

    const step = Math.min(
      chipR * 2 + 10 * s,
      Math.max(
        chipR * 2 + 2 * s,
        (halfW - 22 * s) / Math.max(1, weapons.length)
      )
    );

    weapons.forEach((slot, index) => {
      const cx = x + 14 * s + chipR + index * step;
      const rarity = rarityFor(slot.rarity || 'common');

      chipG.fillStyle(0x332414, 0.92);
      chipG.fillCircle(cx, chipY, chipR);
      chipG.lineStyle(2, rarity.color, 0.9);
      chipG.strokeCircle(cx, chipY, chipR);

      addItemIcon(this, cx, chipY, slot.key, chipR * 1.4, 8);

      this.add
        .text(cx + chipR * 0.66, chipY + chipR * 0.66, `${slot.level || 1}`, {
          fontFamily: FONT,
          fontSize: `${Math.max(8, Math.round(9 * s))}px`,
          color: COLORS.goldHex,
          fontStyle: 'bold'
        })
        .setOrigin(0.5)
        .setDepth(9);

      const zone = this.add
        .zone(cx, chipY, Math.max(20, chipR * 2 + 4), Math.max(20, chipR * 2 + 4))
        .setDepth(10)
        .setInteractive();
      zone.on('pointerdown', () => this.tapWeapon(index));
    });

    // Items, right half: the same framed circle, no caption on top of it.
    const r = chipR;
    const keys = Object.keys(run.items).filter((key) => run.items[key] > 0);
    const shown = keys.slice(0, 5);
    const itemStep = r * 2 + 5 * s;

    shown.forEach((key, index) => {
      const def = ITEM_BY_KEY[key];
      if (!def) return;

      const cx = x + halfW + 14 * s + r + index * itemStep;

      chipG.fillStyle(0x332414, 0.92);
      chipG.fillCircle(cx, chipY, r);
      chipG.lineStyle(2, def.color, 0.75);
      chipG.strokeCircle(cx, chipY, r);

      addItemIcon(this, cx, chipY, key, r * 1.4, 8);

      const zone = this.add
        .zone(cx, chipY, Math.max(20, r * 2 + 4), Math.max(20, r * 2 + 4))
        .setDepth(10)
        .setInteractive();
      zone.on('pointerdown', () => this.tapItem(key));
    });

    if (keys.length > shown.length) {
      this.add
        .text(
          x + barW - 8 * s,
          chipY,
          `+${keys.length - shown.length}`,
          {
            fontFamily: FONT,
            fontSize: `${Math.max(8, Math.round(10 * s))}px`,
            color: COLORS.dim
          }
        )
        .setOrigin(1, 0.5)
        .setDepth(8);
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

  /// The small sheet for one owned weapon or item: pay to push a gun up a
  /// rarity tier, sell it back for coins, or keep it. Nothing is automatic.
  openSell(target) {
    this.sellTarget = target;

    const W = viewSize(this).width;
    const H = viewSize(this).height;
    const s = this.shopScale(W, H);

    const panelW = Math.min(W - 60, 320 * s);
    const panelH = Math.round(246 * s);
    const cx = W / 2;
    const cy = H / 2;

    const dim = this.add
      .rectangle(cx, cy, W, H, 0x1d130b, 0.7)
      .setDepth(20)
      .setInteractive();
    dim.on('pointerdown', () => this.closeSell());

    const panel = this.add.graphics().setDepth(21);
    panel.fillStyle(0x332414, 0.99);
    panel.fillRoundedRect(cx - panelW / 2, cy - panelH / 2, panelW, panelH, 16);
    panel.lineStyle(2, 0xc8402a, 0.4);
    panel.strokeRoundedRect(cx - panelW / 2, cy - panelH / 2, panelW, panelH, 16);

    // A tap on the sheet itself does nothing; only the dim edge closes it, so
    // a button underneath the overlay always keeps its own tap.
    this.add
      .zone(cx, cy, panelW, panelH)
      .setDepth(21)
      .setInteractive()
      .on('pointerdown', () => {});

    this.add
      .text(cx, cy - panelH / 2 + 26 * s, target.name, {
        fontFamily: FONT,
        fontSize: `${Math.round(16 * s)}px`,
        color: COLORS.ink,
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(22);

    // Only fusing two identical guns raises a tier; money cannot buy one, so
    // the sheet says so instead of offering an upgrade.
    this.add
      .text(
        cx,
        cy - panelH / 2 + 54 * s,
        target.kind === 'weapon'
          ? '只能靠合成两把同品质武器来升阶'
          : '卖掉会让它彻底离开这一局',
        {
          fontFamily: FONT,
          fontSize: `${Math.round(13 * s)}px`,
          color: COLORS.dim
        }
      )
      .setOrigin(0.5)
      .setDepth(22);

    this.add
      .text(cx, cy - panelH / 2 + 78 * s, `出售返还 ${target.price} 金币`, {
        fontFamily: FONT,
        fontSize: `${Math.round(13 * s)}px`,
        color: COLORS.goldHex
      })
      .setOrigin(0.5)
      .setDepth(22);

    // The full detail line, so an owned gun can be inspected as well as sold.
    if (target.desc) {
      const sellDesc = this.add
        .text(cx, cy - panelH / 2 + 104 * s, '', {
          fontFamily: FONT,
          fontSize: `${Math.round(11 * s)}px`,
          color: '#e8dcc0',
          align: 'center',
          wordWrap: { width: panelW - 30 * s, useAdvancedWrap: true },
          lineSpacing: Math.round(3 * s)
        })
        .setOrigin(0.5, 0)
        .setDepth(22);

      this.fitLines(sellDesc, target.desc, 3);
    }

    // Sell it or keep it — the choice is always the player's.
    const actions = [];
    actions.push({
      label: `出售 ${target.price}`,
      accent: COLORS.gold,
      onPress: () => this.confirmSell()
    });
    actions.push({
      label: '取消',
      accent: 0xc8402a,
      onPress: () => this.closeSell()
    });

    const buttonY = cy + panelH / 2 - 34 * s;
    const sideGap = 10 * s;
    const buttonW = (panelW - sideGap * (actions.length + 1)) / actions.length;

    actions.forEach((action, index) => {
      makeButton(this, {
        x: cx - panelW / 2 + sideGap * (index + 1) + buttonW * (index + 0.5),
        y: buttonY,
        width: buttonW,
        height: Math.round(36 * s),
        label: action.label,
        fontSize: Math.round(12 * s),
        accent: action.accent,
        depth: 22,
        onPress: action.onPress
      });
    });

    sharpenText(this);
  }

  closeSell() {
    this.sellTarget = null;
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
    Sfx.buy();
    this.keeperSay(KEEPER_SELL);
    this.sellTarget = null;
  }

  /// Identical guns at the same rarity, straight from the run's weapon slots.
  mergePairs() {
    const run = this.run();
    if (!run || !run.mergeablePairs) return [];
    return run.mergeablePairs();
  }

  /// The strip that offers the pair merge, with its price and a tap target.
  buildMergeBanner(pair, cx, cy, w, h, s) {
    const run = this.run();
    if (!run || !run.state) return;

    const slotA = run.state.weapons[pair.a];
    if (!slotA) return;

    const def = WEAPONS[slotA.key];
    const next = nextRarity(pair.rarity);
    if (!def || !next) return;

    const g = this.add.graphics().setDepth(2);
    g.fillStyle(0x2a2413, 0.92);
    g.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 12);
    g.lineStyle(2, next.color, 0.6);
    g.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 12);

    this.add
      .text(
        cx - w / 2 + 12 * s,
        cy,
        `可合成：${weaponName(def, pair.rarity)} ×2 → ${weaponName(def, next.key)}`,
        {
          fontFamily: FONT,
          fontSize: `${Math.round(11 * s)}px`,
          color: COLORS.ink,
          fontStyle: 'bold'
        }
      )
      .setOrigin(0, 0.5)
      .setDepth(3);

    makeButton(this, {
      x: cx + w / 2 - 46 * s,
      y: cy,
      width: Math.round(84 * s),
      height: Math.round(30 * s),
      label: '免费合成',
      fontSize: Math.round(12 * s),
      accent: next.color,
      depth: 4,
      onPress: () => this.merge(pair)
    });
  }

  merge(pair) {
    const run = this.run();
    if (!run || !run.mergeWeaponPair) return;

    if (!run.mergeWeaponPair(pair.a, pair.b)) {
      haptic('tick');
      return;
    }

    haptic('impact');
    this.scheduleRebuild();
  }

  buildCard(item, index, cx, cy, w, h, s) {
    const rarity = rarityFor(item.rarity || 'common');
    // 描边: the rim around the wooden frame is the tier — white, green, blue,
    // purple, gold — and nothing else on the card has to spell it out.
    const color = rarity.color;

    // 木框纸面: the card is the shop's whole wooden frame picture with its
    // parchment face, not a flat drawn rectangle.
    const base = addCardFrame(this, { cx, cy, w, h, color, depth: 2 });
    const frame = base.frame;
    const inner = base.inner;
    const pad = Math.max(2, Math.round(4 * s));

    // 锁定: a small square in the top-right corner of the paper, on the name's
    // own row, so it can never meet the price down in the bottom-right corner.
    const lockSize = Math.max(11, Math.round(14 * s));
    const lockX = inner.right - pad - lockSize / 2;
    const lockY = inner.top + pad + lockSize / 2;

    const lockG = this.add.graphics().setDepth(5);
    const lockIcon = this.add
      .image(lockX, lockY, 'icon-lock')
      .setDisplaySize(lockSize * 0.72, lockSize * 0.72)
      .setDepth(6);

    // 图标: a square tile at the top-left of the paper.
    const iconSize = Math.min(
      Math.round(26 * s),
      Math.max(14, Math.round(h * 0.25))
    );
    const iconX = inner.left + pad + iconSize / 2;
    const iconY = inner.top + pad + iconSize / 2;
    const tileG = this.add.graphics().setDepth(3);
    tileG.fillStyle(0x3a2817, 1);
    tileG.fillRoundedRect(
      iconX - iconSize / 2,
      iconY - iconSize / 2,
      iconSize,
      iconSize,
      6
    );
    const iconImg = addItemIcon(this, iconX, iconY, item.key, iconSize * 0.82, 4);

    // 流派: a chip in the school's own colour, right before the lock.
    const school = item.school ? SCHOOL_BY_KEY[item.school] : null;
    const chip = school
      ? addSchoolChip(this, {
          x: lockX - lockSize / 2 - Math.round(3 * s),
          y: iconY,
          school,
          fontSize: Math.max(7, Math.round(8.5 * s)),
          depth: 3
        })
      : null;

    const textX = iconX + iconSize / 2 + Math.max(4, Math.round(6 * s));
    const nameSize = Math.max(9, Math.round(12 * s));

    // The name steps down in size if it would run under the chip or the lock.
    const nameRoom = Math.max(
      20,
      (chip ? chip.left : lockX - lockSize / 2) - Math.round(3 * s) - textX
    );
    const nameText = this.add
      .text(textX, iconY, item.name, {
        fontFamily: FONT,
        fontSize: `${nameSize}px`,
        color: '#3a2817',
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(4);
    if (nameText.width > nameRoom) {
      nameText.setFontSize(
        Math.max(7, Math.round(nameSize * (nameRoom / nameText.width)))
      );
    }

    // 价格: pinned to the bottom-right of the paper, with its own row under the
    // desc when the card is tall enough; on a short panel the price shares the
    // desc's row and the text wraps to the left of it, so nothing covers it.
    const priceRowH = Math.max(11, Math.round(13 * s));
    const priceX = inner.right - pad;
    const priceY = inner.bottom - pad - priceRowH / 2;

    const coinSize = Math.max(8, Math.round(11 * s));
    const coinIcon = this.add
      .image(priceX - 24 * s, priceY, 'pick-coin')
      .setDisplaySize(coinSize, coinSize)
      .setDepth(4);

    const priceText = this.add
      .text(priceX, priceY, String(item.price), {
        fontFamily: FONT,
        fontSize: `${Math.max(9, Math.round(12 * s))}px`,
        color: '#8a5a12',
        fontStyle: 'bold'
      })
      .setOrigin(1, 0.5)
      .setDepth(4);

    const soldText = this.add
      .text(priceX, priceY, '已购买', {
        fontFamily: FONT,
        fontSize: `${Math.max(8, Math.round(11 * s))}px`,
        color: COLORS.accentHex,
        fontStyle: 'bold'
      })
      .setOrigin(1, 0.5)
      .setDepth(4)
      .setVisible(false);

    // 说明: under the icon row, across the paper, always with at least two
    // lines when there is room for them. On a short card the price column is
    // kept clear on the right; on a tall one the price keeps its own row under.
    const descSize = Math.max(8, Math.round(10 * s));
    const descTop = iconY + iconSize / 2 + Math.max(2, Math.round(3 * s));
    const priceColW = coinSize + Math.round(4 * s) + priceText.width;
    const stackedRoom =
      priceY - priceRowH / 2 - Math.round(2 * s) - descTop;
    const compact =
      stackedRoom < Math.max(8, Math.round(10 * s)) * 2.1;
    const descWidth = compact
      ? Math.max(40, inner.width - pad * 2 - priceColW - Math.round(3 * s))
      : Math.max(40, inner.width - pad * 2);
    const descText = this.add
      .text(inner.left + pad, descTop, '', {
        fontFamily: FONT,
        fontSize: `${descSize}px`,
        color: '#5c4a34',
        wordWrap: { width: descWidth, useAdvancedWrap: true },
        lineSpacing: Math.round(1 * s)
      })
      .setOrigin(0, 0)
      .setDepth(4);

    // 流派: the chip above already names the school; the line carries the
    // gun's level and what the card does.
    const shown =
      item.kind === 'weapon'
        ? `Lv${item.level || 1} · ${item.desc}`
        : item.desc;
    const descRoom = Math.max(
      descSize,
      compact
        ? inner.bottom - pad - descTop
        : stackedRoom
    );
    this.fitRoom(descText, shown, descRoom);

    const content = [
      tileG,
      iconImg,
      nameText,
      descText,
      priceText,
      coinIcon
    ];
    if (chip) content.push(chip.g, chip.text);

    const paintLock = () => {
      const locked = !!item.locked;
      const usable = !item.sold;

      lockG.clear();
      lockG.setVisible(usable);
      lockIcon.setVisible(usable);
      if (!usable) return;

      lockG.fillStyle(locked ? 0xe8b34b : 0x8a6a42, locked ? 0.95 : 0.25);
      lockG.fillRoundedRect(
        lockX - lockSize / 2,
        lockY - lockSize / 2,
        lockSize,
        lockSize,
        5
      );
      lockG.lineStyle(1.5, locked ? 0x8a5a12 : 0x8a6a42, locked ? 1 : 0.4);
      lockG.strokeRoundedRect(
        lockX - lockSize / 2,
        lockY - lockSize / 2,
        lockSize,
        lockSize,
        5
      );

      // Quiet grey while it is a hint; gold only once the card is pinned.
      lockIcon.setTint(locked ? 0x3a2817 : 0x6b543a);
      lockIcon.setAlpha(locked ? 1 : 0.5);
    };

    const paint = () => {
      const affordable = this.coins() >= item.price;

      // A sold card turns its frame and content down to a ghost.
      if (frame) {
        frame.clearTint();
        frame.setAlpha(item.sold ? 0.5 : 1);
      }
      base.rim.setAlpha(item.sold ? 0.3 : 1);
      for (const obj of content) obj.setAlpha(item.sold ? 0.38 : 1);

      // 买不起: only the number turns red — no dark bar is drawn over it.
      priceText
        .setVisible(!item.sold)
        .setText(String(item.price))
        .setColor(affordable ? '#8a5a12' : '#c8402a');
      coinIcon
        .setVisible(!item.sold)
        .setAlpha(item.sold ? 0.38 : affordable ? 1 : 0.6);
      // Keep the coin hugging whatever width the number ended up being.
      coinIcon.x = priceX - priceText.width - Math.round(4 * s) - coinSize / 2;

      soldText.setVisible(item.sold);

      descText.setVisible(!item.sold);

      paintLock();
    };

    paint();

    // Pressing a card opens its details; buying happens from there, so a stray
    // tap can never spend coins by accident.
    const zone = this.add.zone(cx, cy, w, h).setDepth(7).setInteractive();
    zone.on('pointerdown', () => this.openDetail(index));

    // Created after the card's own zone, so a tap on the lock pins the card
    // instead of buying it.
    const lockZone = this.add
      .zone(lockX, lockY, lockSize + 10 * s, lockSize + 10 * s)
      .setDepth(8)
      .setInteractive();
    lockZone.on('pointerdown', () => this.toggleLock(index));

    this.refs.push({ item, paint });
  }

  /// A near-black version of a colour: the card's fill is its own tier colour
  /// dropped to a whisper, never flat grey.
  darkTint(color, strength) {
    const r = Math.round(((color >> 16) & 0xff) * strength);
    const g = Math.round(((color >> 8) & 0xff) * strength);
    const b = Math.round((color & 0xff) * strength);
    return (r << 16) | (g << 8) | b;
  }

  /// Phaser's basic wrap never breaks a Chinese sentence (there are no spaces
  /// to break on), which is what let long card text run over the border. This
  /// measures the wrapped height and, if it still needs more room than it was
  /// given, trims it and ends it with an ellipsis.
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
    // The tallest a block of `maxLines` lines can be: every line plus the gaps
    // between them, so a wrapped line is not trimmed just for its line spacing.
    const room =
      lineH * maxLines + spacing * Math.max(0, maxLines - 1) + 1;
    this.fitRoom(label, text, room);
  }

  /// Pins or unpins a card. A locked card stays on the shelf through a refresh
  /// and through the next wave's shop until it is bought.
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

  /// One line for the second row of a card's sheet: level for a gun, kind and
  /// stack count for a trinket.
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

  /// Pressing a card shows what it is before any money moves: full description,
  /// live numbers for a gun, price, and the buy / lock / close buttons.
  openDetail(index) {
    const item = (this.stock() || [])[index];
    if (!item || item.sold) return;

    this.detailIndex = index;

    const W = viewSize(this).width;
    const H = viewSize(this).height;
    const s = this.shopScale(W, H);
    const rarity = rarityFor(item.rarity || 'common');

    const panelW = Math.min(W - 40, 340 * s);
    const panelH = Math.round(250 * s);
    const cx = W / 2;
    const cy = H / 2;
    const left = cx - panelW / 2;
    const top = cy - panelH / 2;

    const dim = this.add
      .rectangle(cx, cy, W, H, 0x1d130b, 0.72)
      .setDepth(20)
      .setInteractive();
    dim.on('pointerdown', () => this.closeDetail());

    const panel = this.add.graphics().setDepth(21);
    panel.fillStyle(0x332414, 0.99);
    panel.fillRoundedRect(left, top, panelW, panelH, 16);
    panel.lineStyle(2, rarity.color, 0.55);
    panel.strokeRoundedRect(left, top, panelW, panelH, 16);

    // A tap on the sheet itself does nothing; only the dim edge closes it, so
    // the buy / lock / close buttons always keep their own taps.
    this.add
      .zone(cx, cy, panelW, panelH)
      .setDepth(21)
      .setInteractive()
      .on('pointerdown', () => {});

    addItemIcon(this, left + 34 * s, top + 34 * s, item.key, 40 * s, 22);

    const nameText = this.add
      .text(left + 62 * s, top + 27 * s, item.name, {
        fontFamily: FONT,
        fontSize: `${Math.round(21 * s)}px`,
        color: COLORS.ink,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(22);

    // A long name steps down in size rather than running over the sheet.
    const nameRoom = panelW - 84 * s;
    if (nameText.width > nameRoom) {
      nameText.setFontSize(
        Math.max(12, Math.round(21 * s * (nameRoom / nameText.width)))
      );
    }

    this.add
      .text(left + 62 * s, top + 50 * s, `${rarity.name} · ${this.itemGrade(item)}`, {
        fontFamily: FONT,
        fontSize: `${Math.round(11 * s)}px`,
        color: rarity.hex
      })
      .setOrigin(0, 0.5)
      .setDepth(22);

    const detailText = this.add
      .text(left + 18 * s, top + 72 * s, '', {
        fontFamily: FONT,
        fontSize: `${Math.round(11 * s)}px`,
        color: '#e8dcc0',
        wordWrap: { width: panelW - 36 * s, useAdvancedWrap: true },
        lineSpacing: Math.round(3 * s)
      })
      .setOrigin(0, 0)
      .setDepth(22);

    this.fitLines(detailText, this.itemDetail(item), 5);

    this.add
      .image(left + 26 * s, cy + panelH / 2 - 66 * s, 'pick-coin')
      .setDisplaySize(14 * s, 14 * s)
      .setDepth(22);
    this.add
      .text(left + 38 * s, cy + panelH / 2 - 66 * s, String(item.price), {
        fontFamily: FONT,
        fontSize: `${Math.round(15 * s)}px`,
        color: COLORS.goldHex,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(22);

    const full = this.blockReason(index) === 'full';
    const actions = [
      {
        label: full ? '更换…' : `购买 ${item.price}`,
        // The primary key: still quiet, only a shade warmer and brighter.
        accent: 0xb8912f,
        strength: 1.25,
        textColor: '#e6d6a4',
        onPress: () => {
          this.detailIndex = null;
          this.buy(index);
        }
      },
      {
        label: item.locked ? '解锁' : '锁定',
        accent: 0xcbb489,
        strength: 0.85,
        textColor: '#d8c9a8',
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
        accent: 0x3d7a80,
        strength: 0.85,
        textColor: '#d0be96',
        onPress: () => this.closeDetail()
      }
    ];

    const sideGap = 14 * s;
    const buttonW = (panelW - sideGap * (actions.length + 1)) / actions.length;
    const buttonH = Math.round(32 * s);
    actions.forEach((action, i) => {
      makeButton(this, {
        x: left + sideGap * (i + 1) + buttonW * (i + 0.5),
        y: cy + panelH / 2 - 14 * s - buttonH / 2,
        width: buttonW,
        height: buttonH,
        label: action.label,
        fontSize: Math.round(12 * s),
        accent: action.accent,
        textColor: action.textColor,
        fill: 0x05080b,
        quiet: true,
        quietStrength: action.strength,
        depth: 22,
        onPress: action.onPress
      });
    });

    sharpenText(this);
  }

  closeDetail() {
    this.detailIndex = null;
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

  /// A short line so a tap that does not go through always says why instead of
  /// looking dead.
  toast(text) {
    const W = viewSize(this).width;
    const H = viewSize(this).height;
    const s = this.shopScale(W, H);

    const label = this.add
      .text(W / 2, H * 0.56, text, {
        fontFamily: FONT,
        fontSize: `${Math.round(14 * s)}px`,
        color: '#ffd166',
        fontStyle: 'bold',
        backgroundColor: '#1a1424',
        padding: { x: Math.round(10 * s), y: Math.round(6 * s) }
      })
      .setOrigin(0.5)
      .setDepth(31);

    this.tweens.add({
      targets: label,
      alpha: 0,
      delay: 900,
      duration: 260,
      onComplete: () => label.destroy()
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

  buy(index) {
    const run = this.run();
    if (!run || !run.buyShopItem || this.busy) return;

    const item = (this.stock() || [])[index];
    if (!item) return;

    const reason = this.blockReason(index);

    // A full loadout does not fail: it asks which gun to give up instead.
    if (reason === 'full') {
      if (this.coins() < item.price) {
        this.toast(`金币不够：${item.name} 要 ${item.price}`);
        haptic('tick');
        return;
      }

      this.replaceItem = { index };
      this.pickedSlot = null;
      haptic('tick');
      this.scheduleRebuild();
      return;
    }

    if (reason === 'coins') {
      this.toast(`金币不够：${item.name} 要 ${item.price}`);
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

    haptic('impact');
    this.scheduleRebuild();
  }

  leave() {
    haptic('tick');
    const run = this.run();
    this.scene.stop();
    if (run && run.leaveShop) run.leaveShop();
  }
}
