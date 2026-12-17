// 初始武器选择: one starter gun picks the road a run takes. The six starters
// cover the six schools; the chosen gun is carried from the first wave and the
// shop shelf leans towards its school for the rest of the run.

import { computeLayout } from '../ui/layout.js';
import { COLORS, FONT } from '../ui/style.js';
import { makeButton, addItemIcon } from '../ui/widgets.js';
import { sharpenText } from '../ui/text.js';
import { applyCameraZoom, viewSize } from '../ui/view.js';
import { haptic } from '../haptics.js';
import { WEAPONS, STARTER_WEAPONS } from '../game/weapons.js';
import { SCHOOL_BY_KEY } from '../game/schools.js';
import { startMusic } from '../game/audio.js';

export class StarterScene extends Phaser.Scene {
  constructor() {
    super('Starter');
  }

  init(data) {
    this.dailyDate = data && data.daily ? data.daily : null;
    this.starterKey =
      data && WEAPONS[data.starterKey] ? data.starterKey : STARTER_WEAPONS[0];
  }

  create() {
    applyCameraZoom(this);
    startMusic(this, 'menu');
    this.refs = [];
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

  build() {
    const W = viewSize(this).width;
    const H = viewSize(this).height;
    const L = computeLayout(W, H);
    const s = L.uiScale;

    this.add.rectangle(W / 2, H / 2, W, H, 0x1d130b, 0.9).setDepth(1);

    const titleY = Math.max(30 * s, H * 0.055);

    this.add
      .text(W / 2, titleY, '选择初始武器', {
        fontFamily: FONT,
        fontSize: `${Math.round(21 * s)}px`,
        color: COLORS.ink,
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(2);

    this.add
      .text(W / 2, titleY + 20 * s, '第一把武器决定本局商店的流派走向', {
        fontFamily: FONT,
        fontSize: `${Math.round(11 * s)}px`,
        color: COLORS.dim
      })
      .setOrigin(0.5, 0)
      .setDepth(2);

    makeButton(this, {
      x: 34 * s + 12,
      y: titleY,
      width: Math.round(44 * s),
      height: Math.round(34 * s),
      icon: 'chevron-left',
      accent: 0xc8402a,
      depth: 2,
      onPress: () => this.back()
    });

    const btnH = Math.round(44 * s);
    // 出发按钮: pinned inside the bottom edge with real air under it.
    const btnY = H - Math.max(10, Math.round(H * 0.03)) - btnH / 2;
    const gap = Math.max(4, Math.round(8 * s));
    const top = titleY + 46 * s;
    const bottom = btnY - btnH / 2 - 10 * s;
    const avail = Math.max(120, bottom - top);

    const cols = 2;
    const rows = Math.ceil(STARTER_WEAPONS.length / cols);
    const cardW = Math.min(W - 32, 430 * s);
    const colW = (cardW - gap) / cols;
    // Three rows share the room evenly; on a short panel every row
    // compresses instead of the last one sliding under the button.
    const rowH = Math.min(
      Math.max(46, Math.round(96 * s)),
      Math.max(42, (avail - gap * (rows - 1)) / rows)
    );
    const left = (W - cardW) / 2;
    const blockH = rowH * rows + gap * (rows - 1);
    const startY = top + Math.max(0, (avail - blockH) / 2);

    STARTER_WEAPONS.forEach((key, index) => {
      const def = WEAPONS[key];
      if (!def) return;
      const col = index % cols;
      const row = Math.floor(index / cols);
      const cx = left + colW / 2 + col * (colW + gap);
      const cy = startY + rowH / 2 + row * (rowH + gap);
      this.buildCard(key, def, cx, cy, colW, rowH, s);
    });

    this.startButton = makeButton(this, {
      x: W / 2,
      y: btnY,
      width: Math.min(W - 64, 260 * s),
      height: btnH,
      icon: 'play',
      label: `出发 · ${(WEAPONS[this.starterKey] || WEAPONS.blaster).name}`,
      fontSize: Math.round(16 * s),
      accent: 0xe8b34b,
      depth: 3,
      onPress: () => this.start()
    });
    this.refs.push({ paint: () => {} });

    let label = null;
    if (this.startButton.items) {
      for (const item of this.startButton.items) {
        if (item && typeof item.setText === 'function') label = item;
      }
    }
    this.startLabel = label;

    sharpenText(this);
  }

  buildCard(key, def, cx, cy, w, h, s) {
    const school = SCHOOL_BY_KEY[def.school] || null;
    const colour = school ? school.color : def.color || COLORS.accent;

    const g = this.add.graphics().setDepth(2);
    const icon = addItemIcon(this, 0, 0, key, 0, 4);
    const iconSize = Math.min(44 * s, h - 22 * s);
    const iconX = cx - w / 2 + 10 * s + iconSize / 2;
    const iconY = cy;
    icon.setPosition(iconX, iconY);
    icon.setDisplaySize(iconSize, iconSize);

    const name = this.add
      .text(iconX + iconSize / 2 + 10 * s, cy - h * 0.22, def.name, {
        fontFamily: FONT,
        fontSize: `${Math.round(14 * s)}px`,
        color: COLORS.ink,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(3);

    const tag = this.add
      .text(iconX + iconSize / 2 + 10 * s, cy + 1 * s, school ? school.name : '通用', {
        fontFamily: FONT,
        fontSize: `${Math.round(11 * s)}px`,
        color: school ? school.hex : COLORS.goldHex,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(3);

    const info = this.add
      .text(iconX + iconSize / 2 + 10 * s, cy + h * 0.24, def.note || '', {
        fontFamily: FONT,
        fontSize: `${Math.round(9.5 * s)}px`,
        color: COLORS.dim,
        wordWrap: { width: Math.max(40, cx + w / 2 - 8 * s - (iconX + iconSize / 2 + 10 * s)) }
      })
      .setOrigin(0, 0.5)
      .setDepth(3);
    // A long note steps its type down inside a compressed card instead of
    // wrapping past the paper's bottom edge.
    const infoRoom = Math.max(12, h * 0.6);
    let infoSize = Math.round(9.5 * s);
    while (info.height > infoRoom && infoSize > 8) {
      infoSize = Math.max(8, infoSize - 1);
      info.setFontSize(infoSize);
    }

    const paint = () => {
      const selected = this.starterKey === key;
      g.clear();
      g.fillStyle(selected ? 0x14303a : 0x382716, 0.97);
      g.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 14);
      g.lineStyle(2, selected ? colour : 0xc8402a, selected ? 1 : 0.3);
      g.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 14);
      if (selected) {
        g.lineStyle(2, 0xe8b34b, 0.8);
        g.strokeRoundedRect(
          cx - w / 2 + 4,
          cy - h / 2 + 4,
          w - 8,
          h - 8,
          Math.max(4, 10 * s)
        );
      }
      name.setColor(selected ? '#ffffff' : COLORS.ink);
      tag.setAlpha(selected ? 1 : 0.85);
      info.setColor(selected ? COLORS.dim : '#8a7a5c');
    };

    paint();

    const zone = this.add.zone(cx, cy, w, h).setDepth(5).setInteractive();
    zone.on('pointerdown', () => this.pick(key));

    this.refs.push({ paint });
  }

  pick(key) {
    if (!WEAPONS[key]) return;
    this.starterKey = key;
    haptic('tick');
    for (const ref of this.refs) ref.paint();
    if (this.startLabel) {
      this.startLabel.setText(`出发 · ${WEAPONS[key].name}`);
    }
  }

  start() {
    haptic('level_up');
    // 开局顺序: a daily run keeps its own short road (the daily has no danger
    // picker), while an ordinary run goes on to pick its character next.
    if (this.dailyDate) {
      this.scene.start('Game', {
        daily: this.dailyDate,
        starterKey: this.starterKey
      });
      return;
    }
    this.scene.start('Character', {
      daily: null,
      starterKey: this.starterKey
    });
  }

  back() {
    haptic('tick');
    if (this.dailyDate) this.scene.start('Daily');
    else this.scene.start('Difficulty');
  }
}
