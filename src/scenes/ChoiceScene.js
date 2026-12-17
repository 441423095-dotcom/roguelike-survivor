// The upgrade picker, used both on level-up and after a cleared wave. It freezes
// the run behind it and hands the choice back to the game scene when tapped.
// 卷轴: every choice is a scroll — the shop's wooden frame and parchment hung
// between two wooden rollers, with its rarity rim and its tier named on top.

import { computeLayout } from '../ui/layout.js';
import { COLORS, FONT } from '../ui/style.js';
import { addCardFrame } from '../ui/cardFrame.js';
import { sharpenText } from '../ui/text.js';
import { applyCameraZoom, viewSize } from '../ui/view.js';
import { haptic } from '../haptics.js';
import { paperButton } from '../ui/widgets.js';
import { Sfx } from '../game/audio.js';

// 换一批: a reroll of the cards costs a flat slice of the purse.
const REROLL_COST = 12;

export class ChoiceScene extends Phaser.Scene {
  constructor() {
    super('Choice');
  }

  init(data) {
    this.kind = (data && data.kind) || 'level';
    this.heading = (data && data.title) || '选择强化';
    this.cards = (data && data.cards) || [];
    this.picked = false;
    this.rerollNote = null;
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
    this.build();
  }

  build() {
    const W = viewSize(this).width;
    const H = viewSize(this).height;
    const L = computeLayout(W, H);
    const s = L.uiScale;

    this.add.rectangle(W / 2, H / 2, W, H, 0x1d130b, 0.82).setDepth(1);

    const titleY = Math.max(50 * s, H * 0.1);
    this.add
      .text(W / 2, titleY, this.heading, {
        fontFamily: FONT,
        fontSize: `${Math.round(23 * s)}px`,
        color: COLORS.ink,
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(2)
      .setShadow(0, 2, '#140b05', 3, false, true);

    this.add
      .text(
        W / 2,
        titleY + 27 * s,
        this.kind === 'wave' ? '清场奖励 · 选一项强化' : '选一项强化，继续战斗',
        {
          fontFamily: FONT,
          fontSize: `${Math.round(13 * s)}px`,
          color: COLORS.dim
        }
      )
      .setOrigin(0.5)
      .setDepth(2);

    const cardW = Math.min(W - 32, 430 * s);
    const gap = Math.round(10 * s);
    const topY = titleY + 54 * s;
    const count = Math.max(1, this.cards.length);

    // 换一批: the reroll key keeps a fixed strip at the foot of the panel, so
    // the cards give up the room for it and never slide underneath.
    const rerollH = Math.max(24, Math.round(34 * s));
    const rerollY = H - Math.max(12, Math.round(18 * s)) - rerollH / 2;
    const availH = Math.max(
      40,
      H - topY - rerollH - Math.max(34, Math.round(52 * s))
    );
    const cardH = Math.max(
      58,
      Math.min(112 * s, (availH - gap * (count - 1)) / count)
    );

    this.cards.forEach((card, index) => {
      const cy = topY + index * (cardH + gap) + cardH / 2;
      this.buildCard(card, W / 2, cy, cardW, cardH, s);
    });

    const noteSize = Math.max(9, Math.round(11 * s));
    this.rerollNote = this.add
      .text(W / 2, rerollY - rerollH / 2 - Math.max(4, Math.round(7 * s)), '', {
        fontFamily: FONT,
        fontSize: `${noteSize}px`,
        color: COLORS.dim
      })
      .setOrigin(0.5)
      .setDepth(4);

    paperButton(this, {
      x: W / 2,
      y: rerollY,
      width: Math.min(W - 32, 250 * s),
      height: rerollH,
      icon: 'rotate-ccw',
      label: `换一批 ${REROLL_COST} 金币`,
      fontSize: Math.max(10, Math.round(13 * s)),
      depth: 5,
      onPress: () => this.reroll()
    });

    sharpenText(this);
  }

  /// 换一批: pays the run for a fresh set of cards and re-renders the picker;
  /// a purse that cannot cover it says so instead of sitting still.
  reroll() {
    if (this.picked) return;

    const run = this.scene.get('Game');
    if (!run || !run.rerollChoice) return;

    const cards = run.rerollChoice();
    if (!cards || cards.length === 0) {
      haptic('tick');
      if (this.rerollNote && this.rerollNote.active) {
        this.rerollNote.setText('金币不够，换一批要 ' + REROLL_COST + ' 金币');
        this.time.delayedCall(1100, () => {
          if (this.rerollNote && this.rerollNote.active) this.rerollNote.setText('');
        });
      }
      return;
    }

    Sfx.refresh();
    haptic('tick');
    this.cards = cards;

    this.tweens.killAll();
    this.children.removeAll(true);
    this.rerollNote = null;
    this.build();
  }

  /// 轴杆: the two wooden rollers the scroll is wound on, each the whole
  /// wooden bar picture stood on its end, capped with a dark knob.
  buildRollers(cx, cy, w, h, s) {
    if (!this.textures.exists('shop-wood')) return;

    const thick = Math.max(6, Math.round(9 * s));
    const len = h + Math.round(8 * s);
    const knob = Math.max(3, Math.round(thick * 0.55));
    const left = cx - w / 2;
    const right = cx + w / 2;

    for (const x of [left - thick * 0.22, right + thick * 0.22]) {
      this.add
        .image(x, cy, 'shop-wood')
        .setDisplaySize(len, thick)
        .setAngle(90)
        .setTint(0xc98f5a)
        .setDepth(6);
      for (const end of [-1, 1]) {
        this.add
          .rectangle(x, cy + (end * len) / 2, thick * 1.06, knob, 0x4a2a16, 1)
          .setDepth(6);
      }
    }
  }

  buildCard(card, cx, cy, w, h, s) {
    const colour = Number.isFinite(card.color) ? card.color : COLORS.accent;
    const hex = card.hex || COLORS.accentHex;

    // 卷轴: the shop's wooden frame and paper, held by two rollers.
    const base = addCardFrame(this, {
      cx,
      cy,
      w,
      h,
      color: colour,
      scroll: true,
      depth: 2
    });
    const inner = base.inner;
    const rim = base.rim;
    const left = cx - w / 2;
    const top = cy - h / 2;
    const radius = Math.max(3, Math.min(9, h * 0.12));

    const paint = (highlight) => {
      rim.clear();
      rim.lineStyle(
        highlight
          ? Math.max(2.5, Math.round(w * 0.016))
          : Math.max(1.5, Math.round(w * 0.011)),
        highlight ? 0xffd166 : colour,
        highlight ? 1 : 0.95
      );
      rim.strokeRoundedRect(left + 1, top + 1, w - 2, h - 2, radius);
    };
    paint(false);

    this.buildRollers(cx, cy, w, h, s);

    const iconSize = Math.min(
      Math.round(inner.height * 0.58),
      Math.round(40 * s)
    );
    const iconX = inner.left + Math.round(4 * s) + iconSize / 2;
    this.add
      .image(iconX, cy, `icon-${card.icon}`)
      .setDisplaySize(iconSize, iconSize)
      .setTint(colour)
      .setDepth(4);

    const textX = iconX + iconSize / 2 + Math.round(12 * s);
    const nameSize = Math.round(17 * s);
    const nameY = inner.top + inner.height * 0.27;

    // The tier label sits at the top-right of the paper, and the level under
    // it; the desc is wrapped inside what is left of the row.
    let labelW = 0;
    if (card.rarityLabel) {
      const label = this.add
        .text(inner.right - Math.round(8 * s), nameY, card.rarityLabel, {
          fontFamily: FONT,
          fontSize: `${Math.max(9, Math.round(11 * s))}px`,
          color: '#3a2817',
          fontStyle: 'bold'
        })
        .setOrigin(1, 0.5)
        .setDepth(4);
      labelW = Math.max(labelW, label.width);
      // A small dot in the rarity's own colour marks the tier on the paper.
      this.add
        .circle(
          label.x - label.width - Math.round(5 * s),
          nameY,
          Math.max(2.5, Math.round(3.5 * s)),
          colour,
          1
        )
        .setDepth(4);
      labelW += Math.round(12 * s);
    }

    const name = this.add
      .text(textX, nameY, card.name, {
        fontFamily: FONT,
        fontSize: `${nameSize}px`,
        color: '#3a2817',
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(4);

    // A long name steps down in size rather than running into the tier label.
    const nameRoom = Math.max(
      40,
      inner.right - Math.round(8 * s) - labelW - textX
    );
    if (name.width > nameRoom) {
      name.setFontSize(
        Math.max(9, Math.round(nameSize * (nameRoom / name.width)))
      );
    }

    const descY = inner.top + inner.height * 0.69;
    const descSize = Math.max(9, Math.round(12.5 * s));
    // The desc keeps clear of the level label's column and the paper's edge.
    const levelW = card.level > 1 ? Math.round(34 * s) : 0;
    const wrapWidth = Math.max(
      60,
      inner.right - Math.round(8 * s) - levelW - textX
    );
    const descRoom = Math.max(
      descSize,
      inner.bottom - Math.round(5 * s) - (descY - descSize * 0.8)
    );
    const desc = this.add
      .text(textX, descY, '', {
        fontFamily: FONT,
        fontSize: `${descSize}px`,
        color: '#5c4a34',
        wordWrap: { width: wrapWidth, useAdvancedWrap: true },
        lineSpacing: Math.round(1 * s)
      })
      .setOrigin(0, 0.5)
      .setDepth(4);

    // Trimmed to the paper if a card ever runs long.
    desc.setText(card.desc || '');
    let shown = card.desc || '';
    let guard = 0;
    while (desc.height > descRoom && shown.length > 1 && guard++ < 200) {
      shown = shown.slice(0, -1);
      desc.setText(`${shown}…`);
    }

    if (card.level > 1) {
      this.add
        .text(inner.right - Math.round(8 * s), descY, `Lv${card.level}`, {
          fontFamily: FONT,
          fontSize: `${Math.max(9, Math.round(11 * s))}px`,
          color: '#8a5a12',
          fontStyle: 'bold'
        })
        .setOrigin(1, 0.5)
        .setDepth(4);
    }

    const zone = this.add.zone(cx, cy, w, h).setDepth(8).setInteractive();
    zone.on('pointerdown', () => this.pick(card, paint));
  }

  pick(card, paint) {
    if (this.picked) return;
    this.picked = true;
    haptic('tick');
    if (paint) paint(true);

    const run = this.scene.get('Game');
    if (run && run.applyUpgrade) run.applyUpgrade(card.key, card.value);
    if (this.kind === 'wave' && run && run.startNextWave) run.startNextWave();

    this.time.delayedCall(160, () => {
      this.scene.stop();
      if (run && run.finishChoice) run.finishChoice();
    });
  }
}
