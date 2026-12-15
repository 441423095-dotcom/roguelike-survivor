// 每日挑战: one date, one seed and one rule.
//
// The screen reads the day straight from the calendar and the record from the
// local archive, so a new day resets both without anything to clear: the date
// is the key. The first result of the day is the only one that counts.

import { computeLayout } from '../ui/layout.js';
import { COLORS, FONT } from '../ui/style.js';
import { makeButton } from '../ui/widgets.js';
import { TEXT_RESOLUTION, sharpenText } from '../ui/text.js';
import { haptic } from '../haptics.js';
import { applyCameraZoom, viewSize } from '../ui/view.js';
import { startMusic } from '../game/audio.js';
import { formatDuration } from '../game/progress.js';
import { difficultyFor } from '../game/difficulty.js';
import {
  dayKey,
  formatDay,
  dailyRuleFor,
  todayRecord,
  dailyStreak
} from '../game/daily.js';

export class DailyScene extends Phaser.Scene {
  constructor() {
    super('Daily');
  }

  create() {
    applyCameraZoom(this);
    startMusic(this, 'menu');
    this.sheet = null;
    this.build();

    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.onResize, this);
    });
  }

  onResize() {
    this.tweens.killAll();
    this.children.removeAll(true);
    this.sheet = null;
    this.build();
  }

  build() {
    const W = viewSize(this).width;
    const H = viewSize(this).height;
    const L = computeLayout(W, H);
    const s = L.uiScale;

    const today = dayKey();
    const rule = dailyRuleFor(today);
    const record = todayRecord(today);
    const streak = dailyStreak(today);

    this.add.rectangle(W / 2, H / 2, W, H, 0x1d130b, 1).setDepth(0);

    const titleY = Math.max(46 * s, H * 0.11);

    this.add
      .text(W / 2, titleY, '每日挑战', {
        fontFamily: FONT,
        fontSize: `${Math.round(25 * s)}px`,
        color: COLORS.ink,
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(2);

    this.add
      .text(W / 2, titleY + 27 * s, formatDay(today), {
        fontFamily: FONT,
        fontSize: `${Math.round(12 * s)}px`,
        color: COLORS.dim
      })
      .setOrigin(0.5)
      .setDepth(2);

    const cardW = Math.min(W - 32, 430 * s);
    const gap = Math.round(12 * s);
    const ruleH = Math.max(64, Math.round(Math.min(104 * s, H * 0.15)));
    const statH = Math.max(62, Math.round(Math.min(98 * s, H * 0.14)));
    const blockH = ruleH + gap + statH;

    // The cards sit in the middle of the room between the date and the way in,
    // so the screen reads as one balanced column instead of a top-heavy stack.
    const mainH = Math.round(46 * s);
    const mainY = H - 52 * s - 54 * s;
    const roomTop = titleY + 44 * s;
    const roomBottom = mainY - mainH / 2 - 12 * s;
    const blockTop =
      roomTop + Math.max(0, (roomBottom - roomTop - blockH) / 2);

    this.buildRuleCard(rule, W / 2, blockTop, cardW, ruleH, s);

    const statY = blockTop + ruleH + gap + statH / 2;
    const statW = (cardW - gap) / 2;

    this.buildBestCard(
      record,
      W / 2 - statW / 2 - gap / 2,
      statY,
      statW,
      statH,
      s
    );
    this.buildStreakCard(
      streak,
      W / 2 + statW / 2 + gap / 2,
      statY,
      statW,
      statH,
      s
    );

    makeButton(this, {
      x: W / 2,
      y: H - 52 * s - 54 * s,
      width: Math.min(W - 60, 250 * s),
      height: Math.round(46 * s),
      icon: record ? 'medal' : 'play',
      label: record ? '查看成绩' : '开始挑战',
      fontSize: Math.round(16 * s),
      accent: record ? 0xffd166 : 0xc8402a,
      depth: 3,
      onPress: () => this.pressMain(record)
    });

    makeButton(this, {
      x: W / 2,
      y: H - 52 * s,
      width: Math.min(W - 60, 210 * s),
      height: Math.round(40 * s),
      icon: 'chevron-left',
      label: '返回',
      fontSize: Math.round(14 * s),
      accent: 0xc8402a,
      depth: 3,
      onPress: () => this.goBack()
    });

    sharpenText(this);
  }

  /// The day's rule: a dark rounded card with a cyan edge, one icon on the
  /// left and the two lines of text on the right.
  buildRuleCard(rule, cx, top, w, h, s) {
    const left = cx - w / 2;

    const card = this.add.graphics().setDepth(2);
    card.fillStyle(0x382716, 0.97);
    card.fillRoundedRect(left, top, w, h, 16);
    card.lineStyle(2, 0x39e6cd, 0.6);
    card.strokeRoundedRect(left, top, w, h, 16);

    const iconX = left + 34 * s;
    const iconY = top + h / 2;
    const radius = Math.min(h * 0.3, 20 * s);

    const disc = this.add.circle(iconX, iconY, radius, 0x3d2a18).setDepth(3);
    disc.setStrokeStyle(2, rule.color, 0.85);

    this.add
      .image(iconX, iconY, `icon-${rule.icon}`)
      .setDisplaySize(radius * 1.1, radius * 1.1)
      .setTint(rule.color)
      .setDepth(4);

    const textX = left + 66 * s;
    const textW = Math.max(80, w - 66 * s - 16 * s);

    this.add
      .text(textX, top + h * 0.3, rule.name, {
        fontFamily: FONT,
        fontSize: `${Math.round(17 * s)}px`,
        color: COLORS.ink,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(3);

    const desc = this.add
      .text(textX, top + h * 0.68, rule.desc, {
        fontFamily: FONT,
        fontSize: `${Math.round(12 * s)}px`,
        color: COLORS.dim,
        wordWrap: { width: textW, useAdvancedWrap: true },
        lineSpacing: Math.round(2 * s)
      })
      .setOrigin(0, 0.5)
      .setDepth(3);
    desc.setResolution(TEXT_RESOLUTION);
  }

  /// 今日最佳: the big number and the difficulty it was set on. Before the day
  /// has been played the number is a dash.
  buildBestCard(record, cx, cy, w, h, s) {
    const card = this.add.graphics().setDepth(2);
    card.fillStyle(0x382716, 0.97);
    card.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 16);
    card.lineStyle(2, 0xc8402a, 0.4);
    card.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 16);

    this.add
      .text(cx, cy - h * 0.3, '今日最佳', {
        fontFamily: FONT,
        fontSize: `${Math.round(11 * s)}px`,
        color: COLORS.dim
      })
      .setOrigin(0.5)
      .setDepth(3);

    const big = this.add
      .text(cx, cy + h * 0.02, record ? `第 ${record.wave} 波` : '—', {
        fontFamily: FONT,
        fontSize: `${Math.round(22 * s)}px`,
        color: record ? COLORS.goldHex : COLORS.dim,
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(3);
    big.setResolution(TEXT_RESOLUTION);

    this.add
      .text(
        cx,
        cy + h * 0.34,
        record ? difficultyFor(record.difficulty).name : '还没挑战',
        {
          fontFamily: FONT,
          fontSize: `${Math.round(11 * s)}px`,
          color: record ? COLORS.ink : '#8a7a5c'
        }
      )
      .setOrigin(0.5)
      .setDepth(3);
  }

  /// 连续参与: the flame and the days in a row the challenge has been played.
  buildStreakCard(days, cx, cy, w, h, s) {
    const card = this.add.graphics().setDepth(2);
    card.fillStyle(0x382716, 0.97);
    card.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 16);
    card.lineStyle(2, 0xc8402a, 0.4);
    card.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 16);

    this.add
      .text(cx, cy - h * 0.3, '连续参与', {
        fontFamily: FONT,
        fontSize: `${Math.round(11 * s)}px`,
        color: COLORS.dim
      })
      .setOrigin(0.5)
      .setDepth(3);

    const big = this.add
      .text(cx, cy + h * 0.02, `${days} 天`, {
        fontFamily: FONT,
        fontSize: `${Math.round(22 * s)}px`,
        color: days > 0 ? COLORS.goldHex : COLORS.dim,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(3);
    big.setResolution(TEXT_RESOLUTION);

    const iconW = 18 * s;
    const gap = 6 * s;
    const total = iconW + gap + big.width;
    const startX = cx - total / 2;

    this.add
      .image(startX + iconW / 2, cy + h * 0.02, 'icon-flame')
      .setDisplaySize(iconW, iconW)
      .setTint(0xff7a1f)
      .setDepth(3);

    big.setX(startX + iconW + gap);
  }

  pressMain(record) {
    if (record) this.showResult();
    else this.startChallenge();
  }

  startChallenge() {
    haptic('tick');
    this.scene.start('Starter', { daily: dayKey() });
  }

  /// 查看成绩: today's result on one small sheet, over the dimmed screen.
  showResult() {
    if (this.sheet) return;

    const today = dayKey();
    const record = todayRecord(today);
    if (!record) return;

    haptic('tick');

    const W = viewSize(this).width;
    const H = viewSize(this).height;
    const s = computeLayout(W, H).uiScale;
    const items = [];

    const dim = this.add
      .rectangle(W / 2, H / 2, W, H, 0x03060a, 0.84)
      .setDepth(10)
      .setInteractive();
    dim.on('pointerdown', () => this.closeSheet());
    items.push(dim);

    const panelW = Math.min(W - 40, 320 * s);
    const panelH = Math.round(250 * s);
    const left = W / 2 - panelW / 2;
    const top = H / 2 - panelH / 2;

    const panel = this.add.graphics().setDepth(11);
    panel.fillStyle(0x2a1d12, 0.99);
    panel.fillRoundedRect(left, top, panelW, panelH, 16);
    panel.lineStyle(2, 0xc8402a, 0.45);
    panel.strokeRoundedRect(left, top, panelW, panelH, 16);
    items.push(panel);

    // Taps on the sheet itself do nothing; its edge closes it.
    const shield = this.add
      .zone(W / 2, H / 2, panelW, panelH)
      .setDepth(11)
      .setInteractive()
      .on('pointerdown', () => {});
    items.push(shield);

    items.push(
      this.add
        .text(W / 2, top + 26 * s, '今日成绩', {
          fontFamily: FONT,
          fontSize: `${Math.round(17 * s)}px`,
          color: COLORS.ink,
          fontStyle: 'bold'
        })
        .setOrigin(0.5)
        .setDepth(12)
    );

    const rows = [
      ['到达波次', `第 ${record.wave} 波`],
      ['击杀数量', `${record.kills}`],
      ['存活时间', formatDuration(record.time)],
      ['难度', difficultyFor(record.difficulty).name]
    ];

    rows.forEach((row, index) => {
      const y = top + (66 + index * 26) * s;

      const label = this.add
        .text(left + 24 * s, y, row[0], {
          fontFamily: FONT,
          fontSize: `${Math.round(13 * s)}px`,
          color: COLORS.dim
        })
        .setOrigin(0, 0.5)
        .setDepth(12);
      label.setResolution(TEXT_RESOLUTION);
      items.push(label);

      const value = this.add
        .text(left + panelW - 24 * s, y, row[1], {
          fontFamily: FONT,
          fontSize: `${Math.round(14 * s)}px`,
          color: COLORS.ink,
          fontStyle: 'bold'
        })
        .setOrigin(1, 0.5)
        .setDepth(12);
      value.setResolution(TEXT_RESOLUTION);
      items.push(value);
    });

    const close = makeButton(this, {
      x: W / 2,
      y: top + panelH - 34 * s,
      width: panelW - 60 * s,
      height: Math.round(38 * s),
      label: '关闭',
      fontSize: Math.round(13 * s),
      accent: 0xc8402a,
      depth: 12,
      onPress: () => this.closeSheet()
    });
    items.push(...close.items);

    this.sheet = items;
  }

  closeSheet() {
    if (!this.sheet) return;
    for (const item of this.sheet) {
      if (item && item.active) item.destroy();
    }
    this.sheet = null;
  }

  goBack() {
    haptic('tick');
    this.scene.start('Title');
  }
}
