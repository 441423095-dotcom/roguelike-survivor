// 每日挑战: one date, one seed and one rule.
//
// The screen reads the day straight from the calendar and the record from the
// local archive, so a new day resets both without anything to clear: the date
// is the key. The first result of the day is the only one that counts.

import { computeLayout } from '../ui/layout.js';
import { FONT } from '../ui/style.js';
import { vermilionButton, paperButton } from '../ui/widgets.js';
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
import { preloadHomeBackdrop } from '../art/textures.js';
import {
  paintNightBackdrop,
  paintPaper,
  artIcon,
  INK,
  SUB_INK,
  GOLD_INK,
  CREAM,
  CREAM_SUB
} from '../ui/metaStyle.js';

export class DailyScene extends Phaser.Scene {
  constructor() {
    super('Daily');
  }

  preload() {
    // 夜景忍者村: the challenge's room picture, shared with the title screen.
    preloadHomeBackdrop(this);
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

    paintNightBackdrop(this, W, H);

    const titleY = Math.max(46 * s, H * 0.11);

    this.add
      .text(W / 2, titleY, '每日挑战', {
        fontFamily: FONT,
        fontSize: `${Math.round(25 * s)}px`,
        color: CREAM,
        fontStyle: 'bold',
        stroke: '#2a1408',
        strokeThickness: Math.max(2, Math.round(25 * s * 0.12))
      })
      .setOrigin(0.5)
      .setDepth(2);

    this.add
      .text(W / 2, titleY + 27 * s, formatDay(today), {
        fontFamily: FONT,
        fontSize: `${Math.round(12 * s)}px`,
        color: CREAM_SUB
      })
      .setOrigin(0.5)
      .setDepth(2)
      .setStroke('#221208', Math.max(1.5, Math.round(12 * s * 0.18)));

    const cardW = Math.min(W - 32, 430 * s);
    const gap = Math.round(12 * s);
    const ruleH = Math.max(64, Math.round(Math.min(104 * s, H * 0.15)));
    const statH = Math.max(62, Math.round(Math.min(98 * s, H * 0.14)));
    const blockH = ruleH + gap + statH;

    // Two keys at the foot: the main one above the cream return key, both
    // pinned inside the panel's bottom edge.
    const backH = Math.round(40 * s);
    const backY = H - Math.max(10, Math.round(H * 0.03)) - backH / 2;
    const mainH = Math.round(46 * s);
    const mainY = backY - backH / 2 - 12 * s - mainH / 2;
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

    if (record) {
      paperButton(this, {
        x: W / 2,
        y: mainY,
        width: Math.min(W - 60, 250 * s),
        height: mainH,
        icon: 'medal',
        label: '查看成绩',
        fontSize: Math.round(16 * s),
        depth: 3,
        onPress: () => this.pressMain(record)
      });
    } else {
      vermilionButton(this, {
        x: W / 2,
        y: mainY,
        width: Math.min(W - 60, 250 * s),
        height: mainH,
        icon: 'play',
        label: '开始挑战',
        fontSize: Math.round(16 * s),
        depth: 3,
        primary: true,
        onPress: () => this.pressMain(record)
      });
    }

    paperButton(this, {
      x: W / 2,
      y: backY,
      width: Math.min(W - 60, 210 * s),
      height: backH,
      icon: 'chevron-left',
      label: '返回',
      fontSize: Math.round(14 * s),
      depth: 3,
      onPress: () => this.goBack()
    });

    sharpenText(this);
  }

  /// The day's rule: a paper card with one art icon on the left and the two
  /// lines of text on the right.
  buildRuleCard(rule, cx, top, w, h, s) {
    const left = cx - w / 2;

    const card = this.add.graphics().setDepth(2);
    paintPaper(card, left, top, w, h, 14, { rim: rule.color });

    const iconX = left + 34 * s;
    const iconY = top + h / 2;
    const radius = Math.min(h * 0.3, 20 * s);

    const disc = this.add.circle(iconX, iconY, radius, 0xfbf1da).setDepth(3);
    disc.setStrokeStyle(1.5, 0x5d3521, 0.9);

    artIcon(this, rule.icon, iconX, iconY, radius * 1.25, 4);

    const textX = left + 66 * s;
    const textW = Math.max(80, w - 66 * s - 16 * s);

    this.add
      .text(textX, top + h * 0.3, rule.name, {
        fontFamily: FONT,
        fontSize: `${Math.round(17 * s)}px`,
        color: INK,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(3);

    const desc = this.add
      .text(textX, top + h * 0.68, rule.desc, {
        fontFamily: FONT,
        fontSize: `${Math.round(12 * s)}px`,
        color: SUB_INK,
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
    paintPaper(card, cx - w / 2, cy - h / 2, w, h, 14);

    this.add
      .text(cx, cy - h * 0.3, '今日最佳', {
        fontFamily: FONT,
        fontSize: `${Math.round(11 * s)}px`,
        color: SUB_INK,
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(3);

    const big = this.add
      .text(cx, cy + h * 0.02, record ? `第 ${record.wave} 波` : '—', {
        fontFamily: FONT,
        fontSize: `${Math.round(22 * s)}px`,
        color: record ? GOLD_INK : SUB_INK,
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
          color: record ? INK : SUB_INK
        }
      )
      .setOrigin(0.5)
      .setDepth(3);
  }

  /// 连续参与: the flame and the days in a row the challenge has been played.
  buildStreakCard(days, cx, cy, w, h, s) {
    const card = this.add.graphics().setDepth(2);
    paintPaper(card, cx - w / 2, cy - h / 2, w, h, 14);

    this.add
      .text(cx, cy - h * 0.3, '连续参与', {
        fontFamily: FONT,
        fontSize: `${Math.round(11 * s)}px`,
        color: SUB_INK,
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(3);

    const big = this.add
      .text(cx, cy + h * 0.02, `${days} 天`, {
        fontFamily: FONT,
        fontSize: `${Math.round(22 * s)}px`,
        color: days > 0 ? GOLD_INK : SUB_INK,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(3);
    big.setResolution(TEXT_RESOLUTION);

    const iconW = 20 * s;
    const gap = 6 * s;
    const total = iconW + gap + big.width;
    const startX = cx - total / 2;

    artIcon(this, 'flame', startX + iconW / 2, cy + h * 0.02, iconW, 3);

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
    panel.fillStyle(0xf8dbae, 0.98);
    panel.fillRoundedRect(left, top, panelW, panelH, 16);
    panel.lineStyle(2, 0x2f1c12, 0.95);
    panel.strokeRoundedRect(left + 1, top + 1, panelW - 2, panelH - 2, 16);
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
          color: '#3a2114',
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
          color: '#6d3b21'
        })
        .setOrigin(0, 0.5)
        .setDepth(12);
      label.setResolution(TEXT_RESOLUTION);
      items.push(label);

      const value = this.add
        .text(left + panelW - 24 * s, y, row[1], {
          fontFamily: FONT,
          fontSize: `${Math.round(14 * s)}px`,
          color: '#3a2114',
          fontStyle: 'bold'
        })
        .setOrigin(1, 0.5)
        .setDepth(12);
      value.setResolution(TEXT_RESOLUTION);
      items.push(value);
    });

    const close = paperButton(this, {
      x: W / 2,
      y: top + panelH - 34 * s,
      width: panelW - 60 * s,
      height: Math.round(38 * s),
      label: '关闭',
      fontSize: Math.round(13 * s),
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
