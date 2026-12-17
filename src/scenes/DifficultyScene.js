// 选择难度: five danger tiers, what each one multiplies and the best wave
// reached on it. Only 危险1 is open at first; clearing wave twenty opens the
// next, and a locked card wears a lock and says what will open it. The choice
// is remembered for the next run.

import { computeLayout } from '../ui/layout.js';
import { COLORS, FONT } from '../ui/style.js';
import { makeButton } from '../ui/widgets.js';
import { TEXT_RESOLUTION, sharpenText } from '../ui/text.js';
import { haptic } from '../haptics.js';
import { applyCameraZoom, viewSize } from '../ui/view.js';
import { DIFFICULTIES, CLEAR_WAVE } from '../game/difficulty.js';
import {
  loadProgress,
  selectDifficulty,
  isDifficultyUnlocked
} from '../game/progress.js';
import { startMusic } from '../game/audio.js';

export class DifficultyScene extends Phaser.Scene {
  constructor() {
    super('Difficulty');
  }

  create() {
    applyCameraZoom(this);
    startMusic(this, 'menu');
    this.build();

    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.onResize, this);
    });
  }

  onResize() {
    this.tweens.killAll();
    this.children.removeAll(true);
    this.build();
  }

  build() {
    const W = viewSize(this).width;
    const H = viewSize(this).height;
    const L = computeLayout(W, H);
    const s = L.uiScale;

    const progress = loadProgress();

    this.add.rectangle(W / 2, H / 2, W, H, 0x1d130b, 1).setDepth(0);

    const titleY = Math.max(38 * s, H * 0.085);

    this.add
      .text(W / 2, titleY, '选择难度', {
        fontFamily: FONT,
        fontSize: `${Math.round(23 * s)}px`,
        color: COLORS.ink,
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(2);

    this.add
      .text(
        W / 2,
        titleY + 24 * s,
        `通关 ${CLEAR_WAVE} 波解锁下一危险 · 各危险记录分开保存`,
        {
          fontFamily: FONT,
          fontSize: `${Math.round(11 * s)}px`,
          color: COLORS.dim
        }
      )
      .setOrigin(0.5)
      .setDepth(2);

    const cardW = Math.min(W - 32, 430 * s);
    const gap = Math.max(4, Math.round(8 * s));
    const btnH = Math.round(40 * s);
    // 返回按钮: pinned inside the bottom edge with real air under it, so no
    // screen shape can push it off the panel.
    const backY = H - Math.max(10, Math.round(H * 0.03)) - btnH / 2;
    const top = titleY + 54 * s;
    const bottom = backY - btnH / 2 - 12 * s;
    const count = DIFFICULTIES.length;
    const avail = Math.max(120, bottom - top);
    // Five cards share the room evenly; on a short panel every card
    // compresses instead of the last one sliding under the button.
    const cardH = Math.min(
      Math.max(46, Math.round(108 * s)),
      Math.max(42, (avail - gap * (count - 1)) / count)
    );
    const blockH = cardH * count + gap * (count - 1);
    const startY = top + Math.max(0, (avail - blockH) / 2);

    DIFFICULTIES.forEach((def, index) => {
      const cy = startY + index * (cardH + gap) + cardH / 2;
      this.buildCard(def, index, progress, W / 2, cy, cardW, cardH, s);
    });

    makeButton(this, {
      x: W / 2,
      y: backY,
      width: Math.min(W - 60, 210 * s),
      height: btnH,
      icon: 'chevron-left',
      label: '返回',
      fontSize: Math.round(14 * s),
      accent: 0xc8402a,
      depth: 3,
      onPress: () => this.goBack()
    });

    sharpenText(this);
  }

  buildCard(def, index, progress, cx, cy, w, h, s) {
    const unlocked = isDifficultyUnlocked(progress, def.key);
    const selected = unlocked && progress.difficulty === def.key;
    const best = progress.bests[def.key] || { wave: 0 };

    const card = this.add.graphics().setDepth(2);
    card.fillStyle(unlocked ? 0x382716 : 0x241a10, unlocked ? 0.97 : 0.9);
    card.fillRoundedRect(cx - w / 2, cy - h / 2, w, h, 16);
    card.lineStyle(
      2,
      selected ? 0xffd166 : def.color,
      selected ? 0.95 : unlocked ? 0.45 : 0.22
    );
    card.strokeRoundedRect(cx - w / 2, cy - h / 2, w, h, 16);

    const iconX = cx - w / 2 + 34 * s;
    const radius = Math.min(h * 0.26, 20 * s);

    const disc = this.add.circle(iconX, cy, radius, 0x3d2a18).setDepth(3);
    disc.setStrokeStyle(2, def.color, unlocked ? 0.85 : 0.35);

    this.add
      .image(iconX, cy, `icon-${unlocked ? def.icon : 'lock'}`)
      .setDisplaySize(radius * 1.1, radius * 1.1)
      .setTint(unlocked ? def.color : 0x9a8a70)
      .setDepth(4);

    const textX = cx - w / 2 + 66 * s;
    const wrapWidth = Math.max(80, w - 66 * s - 96 * s);

    this.add
      .text(textX, cy - h * 0.26, def.name, {
        fontFamily: FONT,
        fontSize: `${Math.round(17 * s)}px`,
        color: unlocked ? COLORS.ink : COLORS.dim,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(3);

    const multSize = Math.max(8, Math.round(10 * s));
    const multipliers = this.add
      .text(
        textX,
        cy - h * 0.02,
        unlocked
          ? `血${def.hp} 伤${def.damage} 数${def.count} 金${def.coin} 经${def.xp}`
          : '解锁后开启这一档',
        {
          fontFamily: FONT,
          fontSize: `${multSize}px`,
          color: unlocked ? def.hex : '#9a8a70'
        }
      )
      .setOrigin(0, 0.5)
      .setDepth(3);
    multipliers.setResolution(TEXT_RESOLUTION);
    const multRoom = Math.max(80, w - 66 * s - 16 * s);
    if (multipliers.width > multRoom) {
      multipliers.setFontSize(
        Math.max(7, Math.floor((multSize * multRoom) / multipliers.width))
      );
    }

    const previous = index > 0 ? DIFFICULTIES[index - 1] : null;
    const descText = unlocked
      ? def.desc
      : previous
        ? `解锁：在${previous.name}通关 ${CLEAR_WAVE} 波`
        : '';

    const desc = this.add
      .text(textX, cy + h * 0.24, descText, {
        fontFamily: FONT,
        fontSize: `${Math.max(9, Math.round(11 * s))}px`,
        color: unlocked ? COLORS.dim : COLORS.goldHex,
        wordWrap: { width: wrapWidth }
      })
      .setOrigin(0, 0.5)
      .setDepth(3);
    desc.setResolution(TEXT_RESOLUTION);

    const bestLabel = this.add
      .text(
        cx + w / 2 - 14 * s,
        cy - h * 0.24,
        unlocked
          ? best.wave > 0
            ? `最好：第 ${best.wave} 波`
            : '最好：暂无记录'
          : '未解锁',
        {
          fontFamily: FONT,
          fontSize: `${Math.max(8, Math.round(10 * s))}px`,
          color:
            unlocked && best.wave > 0
              ? COLORS.goldHex
              : unlocked
                ? COLORS.dim
                : '#a8926a'
        }
      )
      .setOrigin(1, 0.5)
      .setDepth(3);
    bestLabel.setResolution(TEXT_RESOLUTION);

    if (selected) {
      const tag = this.add
        .text(cx + w / 2 - 14 * s, cy + h * 0.22, '上次选择', {
          fontFamily: FONT,
          fontSize: `${Math.max(8, Math.round(10 * s))}px`,
          color: COLORS.goldHex
        })
        .setOrigin(1, 0.5)
        .setDepth(3);
      tag.setResolution(TEXT_RESOLUTION);
    }

    const zone = this.add.zone(cx, cy, w, h).setInteractive();
    zone.on('pointerdown', () => this.choose(def.key));
  }

  choose(key) {
    const progress = loadProgress();
    if (!isDifficultyUnlocked(progress, key)) {
      haptic('tick');
      return;
    }

    haptic('tick');
    selectDifficulty(key);
    this.scene.start('Starter', { daily: null });
  }

  goBack() {
    haptic('tick');
    this.scene.start('Title');
  }
}
