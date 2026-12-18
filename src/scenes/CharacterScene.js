// The screen you pass on the way into a run: every character on a cream card
// with a big portrait from the hero kit, its numbers in dark brown ink, and
// what is still locked (and how to unlock it). The pick is saved immediately,
// so it is still selected the next time the game opens.

import { computeLayout } from '../ui/layout.js';
import { COLORS, FONT } from '../ui/style.js';
import { makeButton, vermilionButton } from '../ui/widgets.js';
import { sharpenText } from '../ui/text.js';
import { applyCameraZoom, viewSize } from '../ui/view.js';
import { haptic } from '../haptics.js';
import { CHARACTERS, getCharacter } from '../game/characters.js';
import { CHARACTER_SKINS, loadMeta, equipCharacterSkin } from '../game/meta.js';
import {
  loadProgress,
  isUnlocked,
  selectCharacter,
  clearedDifficulty
} from '../game/progress.js';
import { metaCharacterUnlocked } from '../game/meta.js';
import { startMusic } from '../game/audio.js';
import { preloadCharacterArt } from '../art/textures.js';

// 奶油纸卡: drawn after the shop cards — cream paper, a thin dark wood
// frame; the chosen card wears a vermilion frame and an 「已选」 chip.
const PAPER = 0xf8dbae;
const PAPER_LOCK = 0xcfb996;
const PAPER_CHOSEN = 0xffeecb;
const FRAME = 0x2f1c12;
const CHOSEN = 0xd03616;
const INK = '#2f1c12';
const SUB_INK = '#6d3b21';
const SKILL_LABEL = '#8a4a10';
const TAG_INK = '#ffe9c4';

/// A near-black version of a colour, for a chip that carries light text.
function shade(color, factor) {
  const r = Math.round(((color >> 16) & 0xff) * factor);
  const g = Math.round(((color >> 8) & 0xff) * factor);
  const b = Math.round((color & 0xff) * factor);
  return (r << 16) | (g << 8) | b;
}

export class CharacterScene extends Phaser.Scene {
  constructor() {
    super('Character');
  }

  preload() {
    // The select room and the five portraits load here, not at boot.
    preloadCharacterArt(this);
  }

  init(data) {
    this.dailyDate = data && data.daily ? data.daily : null;
    this.starterKey = data && data.starterKey ? data.starterKey : null;
  }

  create() {
    applyCameraZoom(this);
    startMusic(this, 'menu');
    const progress = loadProgress();
    const saved = getCharacter(progress.character);
    if (!isUnlocked(progress, saved) && !metaCharacterUnlocked(saved.key)) {
      progress.character = 'spud';
    }

    this.progress = progress;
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

    this.buildBackdrop(W, H);

    const titleY = Math.max(30 * s, H * 0.055);

    this.add
      .text(W / 2, titleY, '选择角色', {
        fontFamily: FONT,
        fontSize: `${Math.round(21 * s)}px`,
        color: '#fff3da',
        fontStyle: 'bold',
        stroke: '#2a1408',
        strokeThickness: Math.max(2, Math.round(21 * s * 0.12))
      })
      .setOrigin(0.5)
      .setDepth(2);

    // The line under the title belongs to the selected character: its own
    // sentence lives up here, so every card keeps three short lines and all
    // five of them fit on the panel without touching.
    this.subtitle = this.add
      .text(W / 2, titleY + 20 * s, '', {
        fontFamily: FONT,
        fontSize: `${Math.round(11 * s)}px`,
        color: '#e8dcc0',
        align: 'center'
      })
      .setOrigin(0.5, 0)
      .setDepth(2)
      .setStroke('#221208', Math.max(1.5, Math.round(11 * s * 0.18)));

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

    const btnH = Math.round(46 * s);
    // 出发按钮: pinned inside the panel's bottom edge with real air under it,
    // so no screen shape can push it off the panel.
    const bottomAir = Math.max(10, Math.round(H * 0.03));
    const btnY = H - bottomAir - btnH / 2;
    const gap = Math.max(3, Math.round(6 * s));
    // 换装行: the owned outfits of the chosen hero sit under the subtitle, so
    // a swap never leaves the character screen.
    const wardrobeH = this.wardrobeCount() > 0 ? Math.round(54 * s) : 0;
    const top = titleY + 42 * s + wardrobeH;
    // The cards stop above the 出发 button with a little air to spare.
    const bottom = btnY - btnH / 2 - 10 * s;
    const count = CHARACTERS.length;
    const avail = Math.max(120, bottom - top);
    // The height is shared out evenly between the five cards, and the block is
    // never allowed to run taller than the room between the title and the
    // button — on a short panel every card compresses instead of the last one
    // sliding under the button.
    const cardH = Math.min(
      Math.max(46, Math.round(84 * s)),
      Math.max(40, (avail - gap * (count - 1)) / count)
    );
    const groupH = cardH * count + gap * (count - 1);
    const startY = top + Math.max(0, (avail - groupH) / 2);
    const cardW = Math.min(W - 32, 430 * s);

    CHARACTERS.forEach((character, index) => {
      const cy = startY + index * (cardH + gap) + cardH / 2;
      // 卡片容错: one bad card must never kill the screen and leave the player
      // stranded without the 出发 button.
      try {
        this.buildCard(character, W / 2, cy, cardW, cardH, s);
      } catch (error) {
        console.warn('Character card failed:', character.key, error);
      }
    });

    this.paintSubtitle();
    this.paintWardrobe(W, titleY, s);

    vermilionButton(this, {
      x: W / 2,
      y: btnY,
      width: Math.min(W - 60, 240 * s),
      height: btnH,
      icon: 'play',
      label: '出发',
      fontSize: Math.round(16 * s),
      depth: 3,
      primary: true,
      onPress: () => this.startRun()
    });

    sharpenText(this);
  }

  /// The kit's room picture, cover-fit, under a dusk veil — never a plain
  /// black backdrop.
  buildBackdrop(W, H) {
    if (this.textures.exists('select-bg')) {
      const bg = this.add.image(W / 2, H / 2, 'select-bg').setDepth(0);
      bg.setScale(Math.max(W / bg.width, H / bg.height));
    } else {
      this.add.rectangle(W / 2, H / 2, W, H, 0x241708, 1).setDepth(0);
    }
    this.add.rectangle(W / 2, H / 2, W, H, 0x140c06, 0.5).setDepth(1);
  }

  /// The selected character's own sentence, under the title.
  paintSubtitle() {
    if (!this.subtitle) return;
    const selected = getCharacter(this.progress.character);
    this.subtitle.setText(selected.desc || '');
  }

  /// How many outfits the chosen hero owns: the wardrobe row only exists when
  /// there is something to swap into.
  wardrobeCount() {
    const meta = loadMeta();
    return CHARACTER_SKINS.filter(
      (skin) =>
        skin.character === this.progress.character &&
        meta.skinOwned.indexOf(skin.key) !== -1
    ).length;
  }

  /// 换装行: the chosen hero's owned outfits plus the classic look, each a
  /// small sprite of the character art itself. A tap equips it at once.
  paintWardrobe(W, titleY, s) {
    const count = this.wardrobeCount();
    if (count === 0) return;

    const character = getCharacter(this.progress.character);
    const meta = loadMeta();
    const equipped = meta.characterSkins[character.key] || null;
    const skins = CHARACTER_SKINS.filter(
      (skin) =>
        skin.character === character.key &&
        meta.skinOwned.indexOf(skin.key) !== -1
    );

    const size = Math.round(34 * s);
    const step = size + Math.round(12 * s);
    const labelSize = Math.max(9, Math.round(10 * s));
    const label = this.add
      .text(0, 0, '装扮', {
        fontFamily: FONT,
        fontSize: `${labelSize}px`,
        color: '#ffd9a0',
        fontStyle: 'bold'
      })
      .setOrigin(1, 0.5)
      .setDepth(3)
      .setStroke('#221208', Math.max(1.5, Math.round(labelSize * 0.18)));

    const options = [{ key: null, name: '经典', sheet: character.texture }].concat(
      skins.map((skin) => ({ key: skin.key, name: skin.name, sheet: skin.sheet }))
    );

    const totalW = label.width + Math.round(10 * s) + options.length * step - Math.round(12 * s);
    let x = W / 2 - totalW / 2 + label.width + Math.round(10 * s);
    const y = titleY + 42 * s + Math.round(22 * s);

    label.setX(x - Math.round(10 * s));

    for (const option of options) {
      const cx = x + size / 2;
      x += step;

      const active = option.key === equipped;
      const g = this.add.graphics().setDepth(3);
      g.fillStyle(0xfbf1da, active ? 1 : 0.85);
      g.fillCircle(cx, y, size / 2);
      g.lineStyle(active ? 2.5 : 1.5, active ? 0xd03616 : 0x5d3521, 0.95);
      g.strokeCircle(cx, y, size / 2);

      if (this.textures.exists(option.sheet)) {
        if (Phaser.Textures.FilterMode) {
          const texture = this.textures.get(option.sheet);
          if (texture && texture.setFilter) {
            texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
          }
        }
        const body = this.add.sprite(cx, y, option.sheet, 0).setDepth(4);
        body.setScale((size * 0.78) / Math.max(body.height, 1));
      }

      const name = this.add
        .text(cx, y + size / 2 + Math.round(7 * s), option.name, {
          fontFamily: FONT,
          fontSize: `${Math.max(7, Math.round(8 * s))}px`,
          color: active ? '#ffd9a0' : '#e8dcc0',
          fontStyle: 'bold'
        })
        .setOrigin(0.5, 0)
        .setDepth(3)
        .setStroke('#221208', Math.max(1, Math.round(8 * s * 0.18)));

      const zone = this.add
        .zone(cx, y, size + 8 * s, size + 8 * s)
        .setDepth(5)
        .setInteractive();
      zone.on('pointerdown', () => this.wardrobePick(option.key));
    }
  }

  wardrobePick(key) {
    if (!equipCharacterSkin(this.progress.character, key)) return;
    haptic('tick');
    this.tweens.killAll();
    this.children.removeAll(true);
    this.refs = [];
    this.build();
  }

  buildCard(character, cx, cy, w, h, s) {
    const g = this.add.graphics().setDepth(2);

    // 大立绘: the hero kit's whole portrait, as tall as the card on the left
    // — never the game's small pixel sprite in a square tile.
    const pKey = `hero-portrait-${character.key}`;
    const hasPortrait = this.textures.exists(pKey);
    const portraitH = h - 10 * s;
    const portraitW = hasPortrait
      ? Math.min(portraitH * 0.62, w * 0.24)
      : Math.min(h - 14 * s, 60 * s);
    const portraitX = cx - w / 2 + 9 * s + portraitW / 2;

    const portrait = hasPortrait
      ? this.add
          .image(portraitX, cy, pKey)
          .setDisplaySize(portraitW, portraitH)
          .setDepth(3)
      : this.add
          .image(portraitX, cy, character.texture)
          .setDisplaySize(portraitW * 0.9, portraitW * 0.9)
          .setDepth(3);

    const textX = cx - w / 2 + 9 * s + portraitW + 10 * s;
    // Leave the right edge free for the lock icon and the "已选" chip.
    const textW = Math.max(80, cx + w / 2 - 44 * s - textX);
    const top = cy - h / 2;

    // 缩排: a compressed card steps its rows and its type down together, so
    // three lines of text always stay inside the paper even on a short panel.
    const k = Math.max(0.72, Math.min(1, h / (84 * s)));
    const nameY = top + h * 0.22;
    const statsY = top + h * 0.47;
    const skillY = top + h * 0.63;
    const fs = (size) => Math.max(8, Math.round(size * s * k));

    const name = this.add
      .text(textX, nameY, character.name, {
        fontFamily: FONT,
        fontSize: `${fs(15)}px`,
        color: INK,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(3);

    // 职业标签: the class on a small chip in the character's own colour,
    // right of the name.
    const tagline = this.add
      .text(name.x + name.width + 12 * s, nameY, character.tagline, {
        fontFamily: FONT,
        fontSize: `${fs(9.5)}px`,
        color: TAG_INK,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0.5)
      .setDepth(5);
    const tagW = tagline.width + 9 * s;
    const tagH = Math.max(13, 14.5 * s * k);

    // A locked card says how it is earned on the name's own row, just before
    // the lock, so the card keeps the same three lines as an unlocked one.
    let unlock = null;
    if (character.unlock && !this.characterUnlocked(character)) {
      unlock = this.add
        .text(cx + w / 2 - 36 * s, nameY, character.unlock.text, {
          fontFamily: FONT,
          fontSize: `${fs(10)}px`,
          color: '#8a4a10',
          fontStyle: 'bold'
        })
        .setOrigin(1, 0.5)
        .setDepth(3);
      // The condition never steps on the hero's own name.
      const unlockRoom = Math.max(
        30,
        cx + w / 2 - 36 * s - (name.x + name.width) - 10 * s
      );
      if (unlock.width > unlockRoom) {
        unlock.setFontSize(
          Math.max(7, Math.round(fs(10) * (unlockRoom / unlock.width)))
        );
      }
    }

    const stats = this.add
      .text(textX, statsY, this.statLine(character), {
        fontFamily: FONT,
        fontSize: `${fs(10)}px`,
        color: SUB_INK
      })
      .setOrigin(0, 0.5)
      .setDepth(3);

    // The exclusive skill, the reason to pick this character: a dark label
    // and its rule beside it, two lines at most.
    const skillLabel = this.add
      .text(textX, skillY, '专属', {
        fontFamily: FONT,
        fontSize: `${fs(10)}px`,
        color: SKILL_LABEL,
        fontStyle: 'bold'
      })
      .setOrigin(0, 0)
      .setDepth(3);

    const skillText = this.add
      .text(
        textX + skillLabel.width + 6 * s,
        skillY,
        `${character.skill.name}：${character.skill.text}`,
        {
          fontFamily: FONT,
          fontSize: `${fs(10)}px`,
          color: SUB_INK,
          fontStyle: 'bold',
          wordWrap: { width: textW - skillLabel.width - 6 * s },
          lineSpacing: Math.round(1 * s)
        }
      )
      .setOrigin(0, 0)
      .setDepth(3);
    // A skill taller than the card's own room steps its type down first, and
    // only a very small card lets it clip at the bottom edge.
    const skillRoom = Math.max(14, h - (skillY - top) - 5 * s);
    let skillSize = fs(10);
    while (skillText.height > skillRoom && skillSize > 8) {
      skillSize = Math.max(8, skillSize - 1);
      skillText.setFontSize(skillSize);
    }

    const lockIcon = this.add
      .image(cx + w / 2 - 20 * s, cy, 'icon-lock')
      .setDisplaySize(16 * s, 16 * s)
      .setTint(0x8a6a44)
      .setDepth(3);

    // 已选: a vermilion chip at the card's right end.
    const chosen = this.add
      .text(0, nameY, '已选', {
        fontFamily: FONT,
        fontSize: `${fs(10.5)}px`,
        color: TAG_INK,
        fontStyle: 'bold'
      })
      .setOrigin(1, 0.5)
      .setDepth(5);

    // 通关记录: each hero shows the hardest danger it has cleared, on the
    // stats row's free right-hand end — pinned inside the card, never off it.
    const cleared = clearedDifficulty(this.progress, character.key);
    const clearY = statsY;
    const clearHead = this.add
      .text(cx + w / 2 - 12 * s, clearY, cleared ? `已通关 ${cleared.name}` : '未通关', {
        fontFamily: FONT,
        fontSize: `${fs(9)}px`,
        color: cleared ? cleared.hex : SUB_INK,
        fontStyle: 'bold'
      })
      .setOrigin(1, 0.5)
      .setDepth(3);
    // The record never steps on the numbers line.
    const clearRoom = Math.max(
      30,
      cx + w / 2 - 12 * s - (textX + stats.width) - 8 * s
    );
    if (clearHead.width > clearRoom) {
      clearHead.setFontSize(
        Math.max(7, Math.round(fs(9) * (clearRoom / clearHead.width)))
      );
    }
    const clearName = null;

    const chipG = this.add.graphics().setDepth(4);
    const chosenG = this.add.graphics().setDepth(4);

    const paint = () => {
      const unlocked = this.characterUnlocked(character);
      const selected =
        this.progress.character === character.key && unlocked;

      g.clear();
      // 纸面与木框: cream paper, a thin dark wood frame; the chosen card
      // wears a vermilion frame instead. Clean paper — no highlight band
      // ghosting above the name.
      g.fillStyle(unlocked ? (selected ? PAPER_CHOSEN : PAPER) : PAPER_LOCK, 0.98);
      g.fillRoundedRect(cx - w / 2, top, w, h, 12);
      g.lineStyle(selected ? 2.6 : 2, selected ? CHOSEN : FRAME, 1);
      g.strokeRoundedRect(cx - w / 2 + 1, top + 1, w - 2, h - 2, 12);

      // The class chip behind its text, dimmed on a locked card.
      chipG.clear();
      chipG.setVisible(unlocked);
      chipG.fillStyle(shade(character.color, unlocked ? 0.62 : 0.45), 0.96);
      chipG.fillRoundedRect(
        tagline.x - 4.5 * s,
        nameY - tagH / 2,
        tagW,
        tagH,
        tagH / 2
      );

      // The 已选 chip, only on the chosen card.
      chosen.setX(cx + w / 2 - 12 * s);
      chosenG.clear();
      chosenG.setVisible(selected);
      chosenG.fillStyle(CHOSEN, 0.98);
      chosenG.fillRoundedRect(
        chosen.x - chosen.width - 5 * s,
        nameY - 9.5 * s,
        chosen.width + 10 * s,
        19 * s,
        9.5 * s
      );

      portrait.setTint(unlocked ? 0xffffff : 0x6f6f6f);
      portrait.setAlpha(unlocked ? 1 : 0.55);
      name.setColor(unlocked ? INK : '#6d5a44');
      tagline.setVisible(unlocked);
      stats.setColor(unlocked ? SUB_INK : '#8a7a5c');
      skillLabel.setColor(unlocked ? SKILL_LABEL : '#9a8a6a');
      skillText.setColor(unlocked ? SUB_INK : '#8a7a5c');
      clearHead.setVisible(unlocked);

      if (unlock) unlock.setVisible(!unlocked);
      lockIcon.setVisible(!unlocked);
      chosen.setVisible(selected);
    };

    paint();

    const zone = this.add.zone(cx, cy, w, h).setInteractive();
    zone.on('pointerdown', () => this.pick(character.key));

    this.refs.push({ paint });
  }

  /// A character counts as unlocked if the run condition was met or star dust
  /// bought them in the meta shop.
  characterUnlocked(character) {
    return isUnlocked(this.progress, character) || metaCharacterUnlocked(character.key);
  }

  statLine(character) {
    return (
      `生命 ${character.hp} · 攻击 ${character.damage} · ` +
      `攻速 ${(1000 / character.fireInterval).toFixed(1)} · 移速 ${character.speed}`
    );
  }

  pick(key) {
    const character = getCharacter(key);

    if (!this.characterUnlocked(character)) {
      haptic('tick');
      return;
    }

    this.progress = selectCharacter(key);
    haptic('tick');
    for (const ref of this.refs) ref.paint();
    this.paintSubtitle();
    // 换装行 follows the chosen hero, so it re-renders with the pick.
    this.tweens.killAll();
    this.children.removeAll(true);
    this.refs = [];
    this.build();
  }

  startRun() {
    haptic('tick');
    // 进入游戏: the starter gun and the chosen character go in together.
    this.scene.start('Game', {
      daily: this.dailyDate,
      starterKey: this.starterKey
    });
  }

  back() {
    haptic('tick');
    this.scene.start('Starter', {
      daily: this.dailyDate,
      starterKey: this.starterKey
    });
  }
}
