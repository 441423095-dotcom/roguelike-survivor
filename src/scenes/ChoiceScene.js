// The upgrade picker, used both on level-up and after a cleared wave. It freezes
// the run behind it and hands the choice back to the game scene when tapped.
// 宣纸卡: the shop's own material language — cream paper, a thin dark wood
// frame, dark brown ink, and the item-library picture of the stat (never the
// line-drawn symbols). The pick waits for the player's own tap; nothing on this
// screen ever closes itself.
//
// 换一批: a reroll of the cards costs a flat slice of the purse.

import { computeLayout } from '../ui/layout.js';
import { FONT } from '../ui/style.js';
import { sharpenText } from '../ui/text.js';
import { applyCameraZoom, viewSize } from '../ui/view.js';
import { haptic } from '../haptics.js';
import { paperButton } from '../ui/widgets.js';
import { Sfx } from '../game/audio.js';

// 配色: the shop cards' own cream paper, wood frame and inks.
const PAPER = 0xf8dbae;
const PAPER_SOLD = 0xe4c9a0;
const FRAME = 0x2f1c12;
const INK = '#3a2114';
const SUB_INK = '#6d3b21';
const LEVEL_INK = '#8a4a10';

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

    // 背景: the frozen battle behind a dusk veil — the shop's own hush.
    this.add.rectangle(W / 2, H / 2, W, H, 0x140c06, 0.86).setDepth(1);

    const titleY = Math.max(30 * s, H * 0.075);

    this.add
      .text(W / 2, titleY, this.heading, {
        fontFamily: FONT,
        fontSize: `${Math.round(20 * s)}px`,
        color: '#fff3da',
        fontStyle: 'bold',
        stroke: '#2a1408',
        strokeThickness: Math.max(2, Math.round(20 * s * 0.12))
      })
      .setOrigin(0.5)
      .setDepth(2);

    this.add
      .text(
        W / 2,
        titleY + 22 * s,
        this.kind === 'wave' ? '清场奖励 · 选一项强化' : '选一项强化，继续战斗',
        {
          fontFamily: FONT,
          fontSize: `${Math.round(11 * s)}px`,
          color: '#e8dcc0'
        }
      )
      .setOrigin(0.5)
      .setDepth(2)
      .setStroke('#221208', Math.max(1.5, Math.round(11 * s * 0.18)));

    // 呼吸感: narrower cards with real air between them, so the paper never
    // fills the whole panel.
    const cardW = Math.min(W - 44, 400 * s);
    const gap = Math.round(9 * s);
    const topY = titleY + 44 * s;
    const count = Math.max(1, this.cards.length);

    // 换一批: the reroll key keeps a fixed strip at the foot of the panel, so
    // the cards give up the room for it and never slide underneath.
    const rerollH = Math.max(24, Math.round(32 * s));
    const rerollY = H - Math.max(10, Math.round(H * 0.03)) - rerollH / 2;
    const availH = Math.max(
      40,
      rerollY - rerollH / 2 - Math.max(6, Math.round(8 * s)) - topY
    );
    const cardH = Math.max(
      52,
      Math.min(86 * s, (availH - gap * (count - 1)) / count)
    );

    this.cards.forEach((card, index) => {
      const cy = topY + index * (cardH + gap) + cardH / 2;
      // 卡片容错: one bad card never strands the screen without the reroll key.
      try {
        this.buildCard(card, W / 2, cy, cardW, cardH, s);
      } catch (error) {
        console.warn('Choice card failed:', card && card.key, error);
      }
    });

    const noteSize = Math.max(9, Math.round(11 * s));
    this.rerollNote = this.add
      .text(W / 2, rerollY - rerollH / 2 - Math.max(4, Math.round(7 * s)), '', {
        fontFamily: FONT,
        fontSize: `${noteSize}px`,
        color: '#e8dcc0'
      })
      .setOrigin(0.5)
      .setDepth(4)
      .setStroke('#221208', Math.max(1.5, Math.round(noteSize * 0.18)));

    paperButton(this, {
      x: W / 2,
      y: rerollY,
      width: Math.min(W - 44, 240 * s),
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

  buildCard(card, cx, cy, w, h, s) {
    const colour = Number.isFinite(card.color) ? card.color : 0x39e6cd;
    const left = cx - w / 2;
    const top = cy - h / 2;
    const right = cx + w / 2;
    const radius = Math.max(6, Math.round(Math.min(w, h) * 0.13));

    // 宣纸卡: cream paper, a thin dark wood frame, and a hairline of the tier's
    // own colour just inside it — quiet, not a thick neon border.
    const g = this.add.graphics().setDepth(2);
    g.fillStyle(PAPER, 0.98);
    g.fillRoundedRect(left, top, w, h, radius);
    g.lineStyle(2, FRAME, 1);
    g.strokeRoundedRect(left + 1, top + 1, w - 2, h - 2, radius);
    g.lineStyle(1.5, colour, 0.6);
    g.strokeRoundedRect(left + 4, top + 4, w - 8, h - 8, Math.max(4, radius - 4));

    // 素材图标: the item-library picture of the stat, untinted, on a small
    // cream tile like the shop cards'.
    const iconSize = Math.min(Math.round(h - 14 * s), Math.round(46 * s));
    const iconX = left + 12 * s + iconSize / 2;
    const tileG = this.add.graphics().setDepth(3);
    tileG.fillStyle(0xfbf1da, 1);
    tileG.fillRoundedRect(
      iconX - iconSize / 2 - 3,
      cy - iconSize / 2 - 3,
      iconSize + 6,
      iconSize + 6,
      Math.max(4, Math.round(iconSize * 0.16))
    );
    tileG.lineStyle(1.5, 0x5d3521, 0.9);
    tileG.strokeRoundedRect(
      iconX - iconSize / 2 - 3,
      cy - iconSize / 2 - 3,
      iconSize + 6,
      iconSize + 6,
      Math.max(4, Math.round(iconSize * 0.16))
    );

    const artKey =
      this.textures.exists(`up-${card.icon}`)
        ? `up-${card.icon}`
        : this.textures.exists(`art-${card.icon}`)
          ? `art-${card.icon}`
          : this.textures.exists(`item-${card.icon}`)
            ? `item-${card.icon}`
            : `icon-${card.icon}`;
    const use = this.textures.exists(artKey) ? artKey : `icon-${card.icon}`;
    if (Phaser.Textures.FilterMode && this.textures.exists(use)) {
      const texture = this.textures.get(use);
      if (texture && texture.setFilter) {
        texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
      }
    }
    const icon = this.add.image(iconX, cy, use).setDepth(4);
    const scale = iconSize / Math.max(icon.width, icon.height);
    icon.setScale(scale);

    const textX = iconX + iconSize / 2 + Math.round(11 * s);

    // Name row: the card's name in dark ink, the tier label at the right end
    // with a small dot of its own colour.
    const nameY = top + h * 0.3;
    const nameSize = Math.max(11, Math.round(14 * s));
    const name = this.add
      .text(textX, nameY, card.name, {
        fontFamily: FONT,
        fontSize: `${nameSize}px`,
        color: INK,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(4);

    let labelW = 0;
    if (card.rarityLabel) {
      const label = this.add
        .text(right - 10 * s, nameY, card.rarityLabel, {
          fontFamily: FONT,
          fontSize: `${Math.max(9, Math.round(10.5 * s))}px`,
          color: '#8a4a10',
          fontStyle: 'bold'
        })
        .setOrigin(1, 0.5)
        .setDepth(4);
      labelW = label.width + Math.round(10 * s);
      this.add
        .circle(
          label.x - label.width - Math.round(5 * s),
          nameY,
          Math.max(2.5, Math.round(3 * s)),
          colour,
          1
        )
        .setDepth(4);
    }

    // A long name steps down rather than running into the tier label.
    const nameRoom = Math.max(40, right - 10 * s - labelW - textX);
    if (name.width > nameRoom) {
      name.setFontSize(Math.max(9, Math.round(nameSize * (nameRoom / name.width))));
    }

    // Desc row: wrapped inside the paper, stepped down in size before it is
    // ever trimmed.
    const descY = top + h * 0.68;
    const descSize = Math.max(9, Math.round(11 * s));
    const levelW = card.level > 1 ? Math.round(32 * s) : 0;
    const desc = this.add
      .text(textX, descY, '', {
        fontFamily: FONT,
        fontSize: `${descSize}px`,
        color: SUB_INK,
        wordWrap: { width: Math.max(60, right - 10 * s - levelW - textX) },
        lineSpacing: Math.round(1 * s)
      })
      .setOrigin(0, 0.5)
      .setDepth(4);

    desc.setText(card.desc || '');
    const descTopEdge = descY - desc.height / 2;
    const descRoom = Math.max(12, top + h - 5 * s - descTopEdge);
    let shown = card.desc || '';
    let size = descSize;
    while (desc.height > descRoom && size > 8) {
      size = Math.max(8, size - 1);
      desc.setFontSize(size);
    }
    while (desc.height > descRoom && shown.length > 1) {
      shown = shown.slice(0, -1);
      desc.setText(`${shown}…`);
    }

    if (card.level > 1) {
      this.add
        .text(right - 10 * s, descY, `Lv${card.level}`, {
          fontFamily: FONT,
          fontSize: `${Math.max(9, Math.round(10.5 * s))}px`,
          color: LEVEL_INK,
          fontStyle: 'bold'
        })
        .setOrigin(1, 0.5)
        .setDepth(4);
    }

    const zone = this.add.zone(cx, cy, w, h).setDepth(8).setInteractive();
    zone.on('pointerdown', () => this.pick(card));
  }

  pick(card) {
    if (this.picked) return;
    this.picked = true;
    haptic('tick');

    const run = this.scene.get('Game');
    if (run && run.applyUpgrade) run.applyUpgrade(card.key, card.value);
    if (this.kind === 'wave' && run && run.startNextWave) run.startNextWave();

    this.time.delayedCall(160, () => {
      this.scene.stop();
      if (run && run.finishChoice) run.finishChoice();
    });
  }
}
