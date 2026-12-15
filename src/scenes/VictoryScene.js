// 通关结算: the summary shown when wave twenty is cleared. It is the end of
// the normal run and the door into the endless mode — or the way home with the
// rewards banked.

import { computeLayout } from '../ui/layout.js';
import { COLORS, FONT } from '../ui/style.js';
import { makeButton } from '../ui/widgets.js';
import { sharpenText } from '../ui/text.js';
import { applyCameraZoom, viewSize } from '../ui/view.js';
import { formatDuration } from '../game/progress.js';
import { ENDLESS_FROM } from '../game/enemies.js';
import { haptic } from '../haptics.js';
import { Sfx } from '../game/audio.js';

export class VictoryScene extends Phaser.Scene {
  constructor() {
    super('Victory');
  }

  init(data) {
    this.summary = data || { wave: ENDLESS_FROM, kills: 0, time: 0, shards: 0 };
  }

  create() {
    applyCameraZoom(this);
    this.build();
    haptic('level_up');
    Sfx.waveClear();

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

    this.add.rectangle(W / 2, H / 2, W, H, 0x140f0b, 0.86).setDepth(1);

    const panelW = Math.min(W - 48, 330 * s);
    const panelH = Math.round(372 * s);
    const cx = W / 2;
    const cy = H / 2;
    const top = cy - panelH / 2;

    const panel = this.add.graphics().setDepth(2);
    panel.fillStyle(0x2a1d12, 0.98);
    panel.fillRoundedRect(cx - panelW / 2, top, panelW, panelH, 20);
    panel.lineStyle(2, 0xffd166, 0.55);
    panel.strokeRoundedRect(cx - panelW / 2, top, panelW, panelH, 20);

    this.add
      .text(cx, top + 42 * s, '守住了！', {
        fontFamily: FONT,
        fontSize: `${Math.round(27 * s)}px`,
        color: COLORS.goldHex,
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(3);

    this.add
      .text(cx, top + 76 * s, `第 ${ENDLESS_FROM} 波通关 · 妖怪退散`, {
        fontFamily: FONT,
        fontSize: `${Math.round(12 * s)}px`,
        color: COLORS.dim
      })
      .setOrigin(0.5)
      .setDepth(3);

    const rows = [
      ['击败妖怪', `${this.summary.kills || 0}`],
      ['存活时间', formatDuration(this.summary.time)],
      ['忍具币收入', `+${this.summary.shards || 0}`]
    ];

    rows.forEach((row, index) => {
      const y = top + (108 + index * 25) * s;
      this.add
        .text(cx - panelW / 2 + 26 * s, y, row[0], {
          fontFamily: FONT,
          fontSize: `${Math.round(13 * s)}px`,
          color: COLORS.dim
        })
        .setOrigin(0, 0.5)
        .setDepth(3);
      this.add
        .text(cx + panelW / 2 - 26 * s, y, row[1], {
          fontFamily: FONT,
          fontSize: `${Math.round(14 * s)}px`,
          color: index === 2 ? COLORS.goldHex : COLORS.ink,
          fontStyle: 'bold'
        })
        .setOrigin(1, 0.5)
        .setDepth(3);
    });

    this.add
      .text(
        cx,
        top + 204 * s,
        '进入无尽模式后波次继续编号，每 5 波会来一位随机首领，越打越强。',
        {
          fontFamily: FONT,
          fontSize: `${Math.round(11 * s)}px`,
          color: COLORS.dim,
          align: 'center',
          lineSpacing: 2,
          wordWrap: { width: Math.max(60, panelW - 44 * s) }
        }
      )
      .setOrigin(0.5)
      .setDepth(3);

    const btnW = panelW - 48 * s;
    const btnH = Math.round(46 * s);

    makeButton(this, {
      x: cx,
      y: top + panelH - 106 * s,
      width: btnW,
      height: btnH,
      icon: 'infinity',
      label: '进入无尽模式',
      fontSize: Math.round(16 * s),
      accent: 0xffd166,
      depth: 3,
      onPress: () => this.enterEndless()
    });

    makeButton(this, {
      x: cx,
      y: top + panelH - 52 * s,
      width: btnW,
      height: btnH,
      icon: 'chevron-left',
      label: '结束本局',
      fontSize: Math.round(16 * s),
      accent: 0xc8402a,
      depth: 3,
      onPress: () => this.finishRun()
    });

    sharpenText(this);
  }

  enterEndless() {
    haptic('level_up');
    const run = this.scene.get('Game');
    if (run && run.enterEndless) run.enterEndless();
  }

  finishRun() {
    haptic('tick');
    const run = this.scene.get('Game');
    if (run && run.finishVictory) run.finishVictory();
  }
}
