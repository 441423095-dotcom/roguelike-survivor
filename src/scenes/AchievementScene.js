// The achievement archive: every goal, how far along it is, and a check for the
// ones already earned. The list scrolls by dragging it up and down.

import { computeLayout } from '../ui/layout.js';
import { FONT } from '../ui/style.js';
import { TEXT_RESOLUTION, sharpenText } from '../ui/text.js';
import { haptic } from '../haptics.js';
import { DPR, applyCameraZoom, viewSize } from '../ui/view.js';
import { achievementState, claimReward } from '../game/achievements.js';
import { addShards } from '../game/meta.js';
import { Sfx, startMusic } from '../game/audio.js';
import { preloadHomeBackdrop } from '../art/textures.js';
import {
  paintNightBackdrop,
  paintPaper,
  paintIconTile,
  artIcon,
  INK,
  SUB_INK,
  GOLD_INK,
  CREAM,
  CREAM_SUB
} from '../ui/metaStyle.js';
import { paperButton } from '../ui/widgets.js';

export class AchievementScene extends Phaser.Scene {
  constructor() {
    super('Achievement');
  }

  preload() {
    // 夜景忍者村: the archive's room picture, shared with the title screen.
    preloadHomeBackdrop(this);
  }

  create() {
    applyCameraZoom(this);
    startMusic(this, 'menu');
    this.scrollY = 0;
    this.maxScroll = 0;
    this.dragging = false;
    this.dragDistance = 0;
    this.build();

    this.input.on('pointerdown', this.onDragStart, this);
    this.input.on('pointermove', this.onDragMove, this);
    this.input.on('pointerup', this.onDragEnd, this);
    this.input.on('pointerupoutside', this.onDragEnd, this);

    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.onResize, this);
      this.input.off('pointerdown', this.onDragStart, this);
      this.input.off('pointermove', this.onDragMove, this);
      this.input.off('pointerup', this.onDragEnd, this);
      this.input.off('pointerupoutside', this.onDragEnd, this);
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

    const state = achievementState();

    paintNightBackdrop(this, W, H);

    const titleY = Math.max(46 * s, H * 0.08);

    this.add
      .text(W / 2, titleY, '成就', {
        fontFamily: FONT,
        fontSize: `${Math.round(24 * s)}px`,
        color: CREAM,
        fontStyle: 'bold',
        stroke: '#2a1408',
        strokeThickness: Math.max(2, Math.round(24 * s * 0.12))
      })
      .setOrigin(0.5)
      .setDepth(2);

    this.add
      .text(W / 2, titleY + 26 * s, `已达成 ${state.done}/${state.total}`, {
        fontFamily: FONT,
        fontSize: `${Math.round(13 * s)}px`,
        color: CREAM_SUB,
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(2)
      .setStroke('#221208', Math.max(1.5, Math.round(13 * s * 0.18)));

    // 返回: a cream key pinned inside the bottom edge, never over the list.
    const btnH = Math.round(40 * s);
    const backY = H - Math.max(10, Math.round(H * 0.03)) - btnH / 2;
    const listTop = titleY + 58 * s;
    const listBottom = backY - btnH / 2 - 10 * s;
    const cardW = Math.min(W - 32, 430 * s);
    const rowH = Math.max(52, Math.round(60 * s));
    const gap = Math.max(6, Math.round(9 * s));

    this.listTop = listTop;
    this.listBottom = listBottom;
    this.rowH = rowH;
    this.rowGap = gap;
    this.rows = [];

    state.items.forEach((item, index) => {
      const row = this.buildRow(item, cardW, rowH, s);
      const claimable = item.done && !item.claimed;

      const zone = this.add
        .zone(W / 2, listTop + index * (rowH + gap) + rowH / 2, cardW, rowH)
        .setDepth(3)
        .setOrigin(0.5);
      zone.setInteractive();

      if (claimable) {
        zone.on('pointerup', () => {
          if (this.dragDistance > 14) return;
          this.claim(item);
        });
      } else if (zone.input) {
        zone.input.enabled = false;
      }

      this.rows.push({ node: row, zone, index, claimable });
    });

    const contentH = state.items.length * (rowH + gap) - gap;
    this.maxScroll = Math.max(0, contentH - (listBottom - listTop));
    this.scrollY = Phaser.Math.Clamp(this.scrollY, -this.maxScroll, 0);
    this.applyScroll();

    if (this.maxScroll > 0) {
      this.add
        .text(W / 2, backY - btnH / 2 - 12 * s, '上下拖动查看全部', {
          fontFamily: FONT,
          fontSize: `${Math.round(11 * s)}px`,
          color: CREAM_SUB
        })
        .setOrigin(0.5)
        .setDepth(2)
        .setStroke('#221208', Math.max(1.5, Math.round(11 * s * 0.18)));
    }

    paperButton(this, {
      x: W / 2,
      y: backY,
      width: Math.min(W - 60, 210 * s),
      height: btnH,
      icon: 'chevron-left',
      label: '返回标题',
      fontSize: Math.round(14 * s),
      depth: 3,
      onPress: () => this.goBack()
    });

    sharpenText(this);
  }

  buildRow(item, cardW, rowH, s) {
    const half = cardW / 2;
    const halfH = rowH / 2;

    // 宣纸卡: cream paper and the dark wood frame; a done card wears a thin
    // gold rim inside the frame.
    const card = this.add.graphics();
    paintPaper(card, -half, -halfH, cardW, rowH, 12, {
      fill: item.done ? undefined : 0xdfc49c,
      rim: item.done ? 0xc5912a : null
    });

    const iconX = -half + 30 * s;
    const iconR = Math.min(halfH - 6 * s, 16 * s);

    const disc = this.add.circle(iconX, 0, iconR, 0xfbf1da);
    disc.setStrokeStyle(1.5, 0x5d3521, 0.9);

    const icon = artIcon(this, item.icon, iconX, 0, iconR * 1.35);

    const textX = -half + 30 * s + iconR + 14 * s;

    const name = this.add
      .text(textX, -rowH * 0.18, item.name, {
        fontFamily: FONT,
        fontSize: `${Math.round(15 * s)}px`,
        color: INK,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5);
    name.setResolution(TEXT_RESOLUTION);

    const desc = this.add
      .text(textX, rowH * 0.18, item.desc, {
        fontFamily: FONT,
        fontSize: `${Math.round(11 * s)}px`,
        color: SUB_INK,
        wordWrap: { width: Math.max(80, cardW - (textX + half) - 90 * s) }
      })
      .setOrigin(0, 0.5);
    desc.setResolution(TEXT_RESOLUTION);

    const parts = [card, disc, icon, name, desc];

    if (!item.done) {
      const progress = this.add
        .text(half - 20 * s, 0, `${item.value}/${item.goal}`, {
          fontFamily: FONT,
          fontSize: `${Math.round(12 * s)}px`,
          color: GOLD_INK,
          fontStyle: 'bold'
        })
        .setOrigin(1, 0.5);
      progress.setResolution(TEXT_RESOLUTION);
      parts.push(progress);
    } else if (item.claimed) {
      const check = this.add
        .image(half - 30 * s, -8 * s, 'icon-check')
        .setDisplaySize(18 * s, 18 * s)
        .setTint(0x8a4a10);

      const claimed = this.add
        .text(half - 16 * s, 12 * s, '已领取', {
          fontFamily: FONT,
          fontSize: `${Math.round(10 * s)}px`,
          color: SUB_INK
        })
        .setOrigin(1, 0.5);
      claimed.setResolution(TEXT_RESOLUTION);

      parts.push(check, claimed);
    } else {
      const coin = this.add
        .image(half - 74 * s, -8 * s, 'pick-coin')
        .setDisplaySize(15 * s, 15 * s);
      const amount = this.add
        .text(half - 62 * s, -8 * s, `+${item.reward}`, {
          fontFamily: FONT,
          fontSize: `${Math.round(13 * s)}px`,
          color: GOLD_INK,
          fontStyle: 'bold'
        })
        .setOrigin(0, 0.5);
      amount.setResolution(TEXT_RESOLUTION);

      const hint = this.add
        .text(half - 16 * s, 12 * s, '点击领取', {
          fontFamily: FONT,
          fontSize: `${Math.round(10 * s)}px`,
          color: SUB_INK
        })
        .setOrigin(1, 0.5);
      hint.setResolution(TEXT_RESOLUTION);

      parts.push(coin, amount, hint);
    }

    const container = this.add.container(0, 0, parts);
    container.setDepth(2);
    return container;
  }

  /// Places every row at its scrolled position and hides the ones outside the
  /// visible strip, so the list never spills over the title or the button.
  applyScroll() {
    const W = viewSize(this).width;
    const step = this.rowH + this.rowGap;
    const top = this.listTop;

    for (const row of this.rows) {
      const centre = top + row.index * step + this.rowH / 2 + this.scrollY;
      row.node.setPosition(W / 2, centre);
      row.zone.setPosition(W / 2, centre);

      const visible =
        centre + this.rowH / 2 > top - 2 && centre - this.rowH / 2 < this.listBottom + 2;
      row.node.setVisible(visible);
      if (row.zone.input) row.zone.input.enabled = visible && row.claimable;
    }
  }

  onDragStart(pointer) {
    this.dragging = true;
    this.dragDistance = 0;
    this.dragStartY = pointer.y / DPR;
  }

  onDragMove(pointer) {
    if (!this.dragging) return;

    const delta = pointer.y / DPR - this.dragStartY;
    this.dragDistance += Math.abs(delta);
    this.dragStartY = pointer.y / DPR;

    if (this.maxScroll <= 0) return;

    const next = Phaser.Math.Clamp(this.scrollY + delta, -this.maxScroll, 0);
    if (next === this.scrollY) return;

    this.scrollY = next;
    this.applyScroll();
  }

  onDragEnd() {
    this.dragging = false;
  }

  /// Pays one earned achievement into the star dust purse.
  claim(item) {
    const amount = claimReward(item.key);
    if (amount <= 0) return;

    addShards(amount);
    haptic('impact');
    Sfx.coin();

    this.rebuild();
    this.showToast(amount);
  }

  showToast(amount) {
    const W = viewSize(this).width;
    const H = viewSize(this).height;
    const s = Math.min(1.6, Math.max(0.9, W / 420));

    const label = this.add
      .text(W / 2, H * 0.16, `领取 ${amount} 忍具币`, {
        fontFamily: FONT,
        fontSize: `${Math.round(16 * s)}px`,
        color: CREAM,
        fontStyle: 'bold',
        stroke: '#2a1408',
        strokeThickness: Math.max(2, Math.round(16 * s * 0.14))
      })
      .setOrigin(0.5)
      .setDepth(30)
      .setAlpha(0);
    label.setResolution(TEXT_RESOLUTION);

    this.tweens.add({
      targets: label,
      alpha: 1,
      y: '-=20',
      duration: 220,
      ease: 'Cubic.out'
    });

    this.time.delayedCall(1400, () => {
      if (!label.active) return;
      this.tweens.add({
        targets: label,
        alpha: 0,
        duration: 300,
        onComplete: () => label.destroy()
      });
    });
  }

  goBack() {
    haptic('tick');
    this.scene.start('Title');
  }
}
