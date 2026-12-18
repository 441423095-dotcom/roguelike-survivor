// The monster archive: one card per creature, with its portrait, when it shows
// up and a line of advice. Tapping a known entry expands its raw numbers; a
// boss's page also lays its moves and its 狂暴 line under the description.
// The ones not met yet stay a black silhouette. The list scrolls by dragging.

import { computeLayout } from '../ui/layout.js';
import { FONT } from '../ui/style.js';
import { TEXT_RESOLUTION, sharpenText } from '../ui/text.js';
import { haptic } from '../haptics.js';
import { DPR, applyCameraZoom, viewSize } from '../ui/view.js';
import { bestiaryState } from '../game/bestiary.js';
import { startMusic } from '../game/audio.js';
import { preloadHomeBackdrop } from '../art/textures.js';
import {
  paintNightBackdrop,
  paintPaper,
  INK,
  SUB_INK,
  GOLD_INK,
  CREAM,
  CREAM_SUB
} from '../ui/metaStyle.js';
import { paperButton } from '../ui/widgets.js';

export class BestiaryScene extends Phaser.Scene {
  constructor() {
    super('Bestiary');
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
    this.expanded = null;
    this.dragging = false;
    this.dragDistance = 0;

    this.onDragStart = this.onDragStart.bind(this);
    this.onDragMove = this.onDragMove.bind(this);
    this.onDragEnd = this.onDragEnd.bind(this);

    this.build();

    this.input.on('pointerdown', this.onDragStart);
    this.input.on('pointermove', this.onDragMove);
    this.input.on('pointerup', this.onDragEnd);
    this.input.on('pointerupoutside', this.onDragEnd);

    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.onResize, this);
      this.input.off('pointerdown', this.onDragStart);
      this.input.off('pointermove', this.onDragMove);
      this.input.off('pointerup', this.onDragEnd);
      this.input.off('pointerupoutside', this.onDragEnd);
    });
  }

  onResize() {
    this.rebuild();
  }

  rebuild() {
    this.tweens.killAll();
    this.children.removeAll(true);
    this.build();
  }

  build() {
    const W = viewSize(this).width;
    const H = viewSize(this).height;
    const L = computeLayout(W, H);
    const s = L.uiScale;

    const state = bestiaryState();

    paintNightBackdrop(this, W, H);

    const titleY = Math.max(44 * s, H * 0.07);

    this.add
      .text(W / 2, titleY, '怪物图鉴', {
        fontFamily: FONT,
        fontSize: `${Math.round(23 * s)}px`,
        color: CREAM,
        fontStyle: 'bold',
        stroke: '#2a1408',
        strokeThickness: Math.max(2, Math.round(23 * s * 0.12))
      })
      .setOrigin(0.5)
      .setDepth(2);

    this.add
      .text(W / 2, titleY + 25 * s, `已发现 ${state.found}/${state.total}`, {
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
    const listTop = titleY + 56 * s;
    const listBottom = backY - btnH / 2 - 10 * s;
    const cardW = Math.min(W - 28, 430 * s);
    const gap = Math.max(6, Math.round(8 * s));

    this.listTop = listTop;
    this.listBottom = listBottom;
    this.cardW = cardW;
    this.gap = gap;
    this.rows = [];
    this.zones = [];

    let cursor = 0;
    for (const item of state.items) {
      const layout = this.rowLayout(item, cardW, s);
      const height = layout.height;
      const centre = listTop + cursor + height / 2;

      const node = this.buildRow(item, cardW, layout, s);
      node.setPosition(W / 2, centre);
      node.setDepth(2);

      const zone = this.add
        .zone(W / 2, centre, cardW, height)
        .setDepth(3)
        .setOrigin(0.5);
      zone.setInteractive();

      if (item.done) {
        zone.on('pointerup', () => {
          if (this.dragDistance > 14) return;
          this.toggle(item.key);
        });
      }

      this.rows.push({ node, zone, centre, height, offset: cursor });
      cursor += height + gap;
    }

    const contentH = Math.max(0, cursor - gap);
    this.maxScroll = Math.max(0, contentH - (listBottom - listTop));
    this.scrollY = Phaser.Math.Clamp(this.scrollY, -this.maxScroll, 0);
    this.applyScroll();

    const hintLines = this.maxScroll > 0
      ? '上下拖动查看全部 · 点卡片展开招式与数值'
      : '点卡片展开招式与数值';
    this.add
      .text(W / 2, backY - btnH / 2 - 12 * s, hintLines, {
        fontFamily: FONT,
        fontSize: `${Math.round(11 * s)}px`,
        color: CREAM_SUB
      })
      .setOrigin(0.5)
      .setDepth(2)
      .setStroke('#221208', Math.max(1.5, Math.round(11 * s * 0.18)));

    paperButton(this, {
      x: W / 2,
      y: backY,
      width: Math.min(W - 60, 210 * s),
      height: btnH,
      icon: 'chevron-left',
      label: '返回标题',
      fontSize: Math.round(14 * s),
      depth: 4,
      onPress: () => this.goBack()
    });

    sharpenText(this);
  }

  /// 招式纸页: an expanded boss page lays its moves under the description,
  /// with the 狂暴 line last, and grows the card to seat them. Every height
  /// below is measured from the card's top edge, so a wrapped line can never
  /// run out of the bottom. Ordinary monsters keep just the numbers.
  rowLayout(item, cardW, s) {
    const base = Math.max(62, Math.round(74 * s));
    const half = cardW / 2;
    const textX = -half + 66 * s;
    const wrapWidth = Math.max(90, cardW - 66 * s - 26 * s);
    const size = Math.max(9, Math.round(11 * s));
    const lineH = Math.max(12, Math.round(14 * s));

    const open = item.done && this.expanded === item.key;
    if (!open) {
      return { height: base, textX, wrapWidth, size, lineH, open, lines: [] };
    }

    const descLines = this.wrapLines(item.desc, size, wrapWidth);
    const lines = [];
    for (const move of item.moves || []) {
      for (const part of this.wrapLines(`· ${move}`, size, wrapWidth)) {
        lines.push({ text: part, rage: false });
      }
    }
    if (item.rage) {
      for (const part of this.wrapLines(item.rage, size, wrapWidth)) {
        lines.push({ text: part, rage: true });
      }
    }

    // The description sits under the wave label, the numbers under that, then
    // the moves and the 狂暴 line, with a little room under the last one.
    const descTop = 44 * s;
    const descH = descLines.length * lineH;
    const statsY = descTop + descH + 6 * s + lineH / 2;
    const notesTop = statsY + lineH / 2 + 5 * s;
    const notesH = lines.length * lineH;
    const height = Math.max(base, Math.round(notesTop + notesH + 12 * s));

    return {
      height,
      textX,
      wrapWidth,
      size,
      lineH,
      open,
      descLines,
      lines,
      descTop,
      statsY,
      notesTop
    };
  }

  wrapLines(text, size, width) {
    const perLine = Math.max(5, Math.floor(width / Math.max(1, size)) - 1);
    const lines = [];
    let line = '';
    for (const ch of text) {
      if (line.length >= perLine) {
        lines.push(line);
        line = '';
      }
      line += ch;
    }
    if (line.length > 0) lines.push(line);
    return lines.length > 0 ? lines : [''];
  }

  buildRow(item, cardW, layout, s) {
    const height = layout.height;
    const half = cardW / 2;
    const halfH = height / 2;
    const top = -halfH;
    const textX = layout.textX;
    const wrapWidth = layout.wrapWidth;

    const card = this.add.graphics();
    paintPaper(
      card,
      -half,
      -halfH,
      cardW,
      height,
      12,
      item.done
        ? { rim: this.expanded === item.key ? 0xc5912a : null }
        : { fill: 0xdfc49c, alpha: 0.9 }
    );

    const spriteX = -half + 36 * s;
    const spriteSize = Math.min(44 * s, height - 18 * s);
    const portraitY = layout.open ? top + 34 * s : 0;

    const portrait = this.add
      .image(spriteX, portraitY, item.texture)
      .setDisplaySize(spriteSize, spriteSize);

    if (!item.done) portrait.setTint(0x0a0d12);

    const nameY = layout.open ? top + 16 * s : -height * 0.26;
    const waveY = layout.open ? top + 34 * s : -height * 0.02;
    const descY = layout.open ? top + layout.descTop : height * 0.2;

    const name = this.add
      .text(textX, nameY, item.done ? item.name : '？？？', {
        fontFamily: FONT,
        fontSize: `${Math.round(15 * s)}px`,
        color: item.done ? INK : SUB_INK,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5);
    name.setResolution(TEXT_RESOLUTION);

    const waveLabel = !item.done
      ? '出现于：——'
      : item.wave > 0
        ? `出现于：第 ${item.wave} 波起`
        : '出现于：道具召唤';

    const wave = this.add
      .text(textX, waveY, waveLabel, {
        fontFamily: FONT,
        fontSize: `${Math.round(11 * s)}px`,
        color: GOLD_INK,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5);
    wave.setResolution(TEXT_RESOLUTION);

    const desc = this.add
      .text(
        textX,
        descY,
        item.done ? (layout.open ? layout.descLines.join('\n') : item.desc) : '未发现',
        {
          fontFamily: FONT,
          fontSize: `${layout.size}px`,
          color: SUB_INK,
          wordWrap: layout.open ? null : { width: wrapWidth }
        }
      )
      .setOrigin(0, layout.open ? 0 : 0.5);
    desc.setResolution(TEXT_RESOLUTION);

    const parts = [card, portrait, name, wave, desc];

    if (item.done) {
      const hint = this.add
        .text(
          half - 16 * s,
          layout.open ? top + 16 * s : -height * 0.26,
          this.expanded === item.key ? '收起' : '展开',
          {
            fontFamily: FONT,
            fontSize: `${Math.round(11 * s)}px`,
            color: GOLD_INK,
            fontStyle: 'bold'
          }
        )
        .setOrigin(1, 0.5);
      hint.setResolution(TEXT_RESOLUTION);
      parts.push(hint);
    }

    if (layout.open) {
      const stats = this.add
        .text(
          textX,
          top + layout.statsY,
          `生命 ${item.stats.hp}    移动速度 ${item.stats.speed}    伤害 ${item.stats.damage}`,
          {
            fontFamily: FONT,
            fontSize: `${layout.size}px`,
            color: GOLD_INK,
            fontStyle: 'bold'
          }
        )
        .setOrigin(0, 0.5);
      stats.setResolution(TEXT_RESOLUTION);
      parts.push(stats);

      layout.lines.forEach((line, index) => {
        const note = this.add
          .text(
            textX,
            top + layout.notesTop + index * layout.lineH,
            line.text,
            {
              fontFamily: FONT,
              fontSize: `${layout.size}px`,
              color: line.rage ? '#a02a1a' : SUB_INK,
              fontStyle: line.rage ? 'bold' : 'normal'
            }
          )
          .setOrigin(0, 0);
        note.setResolution(TEXT_RESOLUTION);
        parts.push(note);
      });
    }

    return this.add.container(0, 0, parts);
  }

  /// Places every card at its scrolled position and hides the ones outside the
  /// visible strip so nothing spills over the title or the buttons.
  applyScroll() {
    const W = viewSize(this).width;

    for (const row of this.rows) {
      const y = row.centre + this.scrollY;
      row.node.setPosition(W / 2, y);
      row.zone.setPosition(W / 2, y);

      const visible =
        y + row.height / 2 > this.listTop - 2 &&
        y - row.height / 2 < this.listBottom + 2;

      row.node.setVisible(visible);
      if (row.zone.input) row.zone.input.enabled = visible;
    }
  }

  toggle(key) {
    haptic('tick');
    this.expanded = this.expanded === key ? null : key;
    this.rebuild();
  }

  onDragStart(pointer) {
    this.dragging = true;
    this.dragDistance = 0;
    this.dragStartY = pointer.y / DPR;
    this.dragStartScroll = this.scrollY;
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

  goBack() {
    haptic('tick');
    this.scene.start('Title');
  }
}
