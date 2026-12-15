// The start screen: the game's name over the arena artwork, one glowing way into
// the fight, and the side doors into the meta screens. The backdrop picture is
// optional — without it the screen falls back to the procedural grid and stars.

import { computeLayout } from '../ui/layout.js';
import { COLORS, FONT } from '../ui/style.js';
import { makeButton } from '../ui/widgets.js';
import { haptic } from '../haptics.js';
import { loadProgress, formatDuration, clearProgress } from '../game/progress.js';
import { loadMeta } from '../game/meta.js';
import { initAudio, startMusic } from '../game/audio.js';
import { CHARACTERS } from '../game/characters.js';
import { sharpenText } from '../ui/text.js';
import { applyCameraZoom, viewSize } from '../ui/view.js';

const GAME_TITLE = '忍者村保卫战';
const STORY_KICKER = '妖怪夜袭';
const STORY_TEXT =
  '月黑风高，妖怪大军包围了忍者村。没有救援，没有退路。' +
  '拿起手里剑和稀奇古怪的道具，守住村子，杀出一条血路。';
const VERSION_LABEL = '忍者村保卫战 · 素材试看版';

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  preload() {
    // No backdrop picture: the old one carried a generator watermark and did
    // not match the game. The grid, stars and nebula below are the backdrop.
  }

  create() {
    applyCameraZoom(this);
    this.cameras.main.setBackgroundColor(0x4a3520);
    this.build();

    initAudio(this);
    startMusic(this, 'menu');

    // The game is on screen: dismiss the boot panel in index.html.
    if (window.gameReady) window.gameReady();

    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.onResize, this);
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

    this.buildBackdrop(W, H);

    // Everything is stacked top to bottom in one column: the wordmark and its
    // story, the squad, the way in, the two rows of side doors and the records.
    // Each block is placed under the one before it, never on a fixed fraction
    // of the panel, so a shorter screen can never drop one row onto another.
    const titleY = H * 0.195;
    const size = Math.round(Math.min(W * 0.125, 50 * s));
    const storyBottom = this.buildTitle(W, H, s, titleY, size);

    const rosterSize = Math.min(50 * s, H * 0.058);
    const rosterTop = Math.max(storyBottom + 10 * s, H * 0.42);
    this.buildRoster(W, H, s, rosterTop, rosterSize);

    const btnW = Math.min(W - 84, 272 * s);
    const btnH = Math.round(52 * s);
    const ringPad = Math.round(14 * s);
    const btnY = Math.max(
      H * 0.575,
      rosterTop + rosterSize * 1.15 + 6 * s + 8 * s + ringPad + btnH / 2
    );
    this.buildStart(W, H, s, btnY, btnW, btnH);

    const secH = Math.round(38 * s);
    const secY = btnY + btnH / 2 + ringPad + 8 * s + secH / 2;
    this.buildSecondary(W, H, s, secY);

    const sideH = Math.round(32 * s);
    const sideY = secY + secH / 2 + 8 * s + sideH / 2;
    this.buildSide(W, H, s, sideY, sideH);

    const recordsH = Math.round(50 * s);
    const recordsY = Math.max(
      H * 0.83,
      sideY + sideH / 2 + 8 * s + recordsH / 2
    );
    this.buildRecords(W, H, s, recordsY);
    this.buildVersion(W, H, s);

    sharpenText(this);
  }

  // ---------------------------------------------------------------- backdrop

  /// The arena artwork, when it is there, fills the screen behind everything:
  /// cover-fit, with a dark veil over it and the procedural grid, stars and
  /// watermark kept at a whisper so the picture stays the backdrop.
  buildBackdrop(W, H) {
    this.add
      .tileSprite(0, 0, W, H, 'floor')
      .setOrigin(0, 0)
      .setDepth(-40);
    // A dusk veil keeps the wordmark and story readable over the grass.
    this.add.rectangle(W / 2, H / 2, W, H, 0x101f0c, 0.45).setDepth(-39);
    const treeKeys = ['decor-tree', 'decor-pine', 'decor-tree2'];
    for (let i = 0; i < 8; i++) {
      const x = (i / 7) * W;
      this.add
        .image(x, H * 0.06 + (i % 2) * 18, treeKeys[i % 3])
        .setDepth(-38)
        .setAlpha(0.9);
      this.add
        .image(x + 24, H * 0.96 - (i % 2) * 18, treeKeys[(i + 1) % 3])
        .setDepth(-38)
        .setAlpha(0.9);
    }
  }

  // ------------------------------------------------------------------- title

  buildTitle(W, H, s, titleY, size) {
    const glow = this.add
      .text(W / 2, titleY, GAME_TITLE, {
        fontFamily: FONT,
        fontSize: `${size}px`,
        color: '#e8b34b',
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setAlpha(0.34)
      .setDepth(1);
    glow.setShadow(0, 0, '#c8402a', 22, true, true);

    this.tweens.add({
      targets: glow,
      alpha: 0.16,
      duration: 2600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });

    const title = this.add
      .text(W / 2, titleY, GAME_TITLE, {
        fontFamily: FONT,
        fontSize: `${size}px`,
        color: '#fff6e0',
        fontStyle: 'bold',
        stroke: '#08222a',
        strokeThickness: Math.max(4, Math.round(size * 0.08))
      })
      .setOrigin(0.5)
      .setDepth(2);
    title.setShadow(0, Math.round(size * 0.16), '#01040a', 14, false, true);

    // A hairline under the wordmark, like a title plate.
    const lineW = Math.min(W * 0.52, 200 * s);
    const lineY = titleY + size * 0.72;
    const line = this.add.graphics().setDepth(2);
    line.lineStyle(2, 0xc8402a, 0.45);
    line.lineBetween(W / 2 - lineW / 2, lineY, W / 2 + lineW / 2, lineY);
    line.lineStyle(1, 0xc8402a, 0.18);
    line.lineBetween(
      W / 2 - lineW * 0.3,
      lineY + 5 * s,
      W / 2 + lineW * 0.3,
      lineY + 5 * s
    );

    // The story sits under the wordmark, on a soft scrim so it stays readable
    // whatever is behind it.
    const storyTop = titleY + size * 1.06;
    const storyW = Math.min(W - 56, 330 * s);

    this.add
      .text(W / 2, storyTop, STORY_KICKER, {
        fontFamily: FONT,
        fontSize: `${Math.round(12 * s)}px`,
        color: COLORS.accentHex,
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(2);

    const story = this.add
      .text(W / 2, storyTop + 16 * s, STORY_TEXT, {
        fontFamily: FONT,
        fontSize: `${Math.round(12 * s)}px`,
        color: '#dcc9a0',
        align: 'center',
        wordWrap: { width: storyW, useAdvancedWrap: true },
        lineSpacing: Math.round(4 * s)
      })
      .setOrigin(0.5, 0)
      .setDepth(2);

    const scrimPad = Math.round(14 * s);
    this.add
      .rectangle(
        W / 2,
        story.y + story.height / 2,
        storyW + 34 * s,
        story.height + scrimPad * 2,
        0x1d130b,
        0.42
      )
      .setDepth(1);

    // Where the story ends, so the column below can start under it.
    return story.y + story.height + scrimPad;
  }

  // ------------------------------------------------------------------ roster

  /// A few of the game's own heroes on a neon baseline, each holding a gun: the
  /// title screen shows what a run actually looks like. `top` is the top of the
  /// row and `size` the width of one hero, so the column above and below can
  /// measure the row exactly.
  buildRoster(W, H, s, top, size) {
    const squad = CHARACTERS.slice(0, 4);
    const gap = Math.min((W - 72) / squad.length, size * 1.45);
    const span = gap * (squad.length - 1);
    const startX = W / 2 - span / 2;
    const edge = size * 0.62;
    const cy = top + size / 2 + 6 * s;

    const base = this.add.graphics().setDepth(0);
    base.lineStyle(2, 0xc8402a, 0.22);
    base.lineBetween(
      startX - edge,
      cy + size * 0.55,
      startX + span + edge,
      cy + size * 0.55
    );
    base.lineStyle(1, 0xe8b34b, 0.1);
    base.lineBetween(
      startX - edge,
      cy + size * 0.62,
      startX + span + edge,
      cy + size * 0.62
    );

    squad.forEach((character, i) => {
      const x = startX + gap * i;
      const y = cy + (i % 2 === 0 ? -2 : 2) * s;

      this.add
        .ellipse(
          x,
          cy + size * 0.52,
          size * 0.95,
          size * 0.3,
          character.color,
          0.14
        )
        .setDepth(0);

      const unit = this.add.container(x, y).setDepth(1);

      const hero = this.add
        .image(0, 0, character.texture)
        .setDisplaySize(size, size);
      const gun = this.add
        .image(size * 0.44, size * 0.12, 'gun')
        .setDisplaySize(size * 0.36, size * 0.36);

      unit.add([hero, gun]);

      this.tweens.add({
        targets: unit,
        y: y - 3 * s,
        duration: 1500 + i * 170,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut'
      });
    });
  }

  // ----------------------------------------------------------------- buttons

  buildStart(W, H, s, btnY, btnW, btnH) {
    // The square neon halo from the arena artwork, kept quiet on purpose: a
    // chamfered tube with a whisper of glow, breathing rather than blazing.
    const ring = this.add.graphics().setDepth(1);

    const left = W / 2 - btnW / 2 - 26 * s;
    const right = W / 2 + btnW / 2 + 26 * s;
    const top = btnY - btnH / 2 - 18 * s;
    const bottom = btnY + btnH / 2 + 18 * s;
    const cut = Math.min(28 * s, (bottom - top) * 0.42);

    const path = () => {
      ring.beginPath();
      ring.moveTo(left + cut, top);
      ring.lineTo(right - cut, top);
      ring.lineTo(right, top + cut);
      ring.lineTo(right, bottom - cut);
      ring.lineTo(right - cut, bottom);
      ring.lineTo(left + cut, bottom);
      ring.lineTo(left, bottom - cut);
      ring.lineTo(left, top + cut);
      ring.closePath();
    };

    path();
    ring.fillStyle(0x071018, 0.2);
    ring.fillPath();

    // Three passes: a wide haze, a dim mid glow, then the thin tube itself.
    path();
    ring.lineStyle(16 * s, 0xc8402a, 0.04);
    ring.strokePath();

    path();
    ring.lineStyle(5 * s, 0xc8402a, 0.11);
    ring.strokePath();

    path();
    ring.lineStyle(1.6 * s, 0xe8b34b, 0.4);
    ring.strokePath();

    // Two short bright ticks on the chamfers, so the frame has an edge without
    // turning into a light box.
    ring.lineStyle(2 * s, 0xf2c14e, 0.42);
    ring.lineBetween(left + cut, top, right - cut, top);
    ring.lineBetween(left, bottom - cut, left, top + cut);

    this.tweens.add({
      targets: ring,
      alpha: { from: 0.6, to: 1 },
      duration: 2400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });

    makeButton(this, {
      x: W / 2,
      y: btnY,
      width: btnW,
      height: btnH,
      icon: 'play',
      label: '开始游戏',
      fontSize: Math.round(19 * s),
      accent: 0xc8402a,
      depth: 3,
      onPress: () => this.startRun()
    });
  }

  buildSecondary(W, H, s, y) {
    const gap = 12 * s;
    const width = Math.min((W - 60 - gap) / 2, 152 * s);
    const height = Math.round(38 * s);

    makeButton(this, {
      x: W / 2 - width / 2 - gap / 2,
      y,
      width,
      height,
      icon: 'book-open',
      label: '玩法说明',
      fontSize: Math.round(12 * s),
      accent: 0x8fd8ff,
      depth: 3,
      onPress: () => this.openHowTo()
    });

    makeButton(this, {
      x: W / 2 + width / 2 + gap / 2,
      y,
      width,
      height,
      icon: 'medal',
      label: '图鉴 / 成就',
      fontSize: Math.round(12 * s),
      accent: 0xffd166,
      depth: 3,
      onPress: () => this.openCompendium()
    });
  }

  /// Star dust is spent here, never inside a run, and the daily challenge
  /// sits beside the shop it shares its row with.
  buildSide(W, H, s, y, height) {
    const gap = Math.round(10 * s);
    const width = Math.min((W - 84 - gap) / 2, 168 * s);

    makeButton(this, {
      x: W / 2 - width / 2 - gap / 2,
      y,
      width,
      height,
      icon: 'sparkles',
      label: `忍具商店 · ${loadMeta().shards}`,
      fontSize: Math.round(12 * s),
      accent: 0xffd166,
      depth: 3,
      onPress: () => this.openMetaShop()
    });

    makeButton(this, {
      x: W / 2 + width / 2 + gap / 2,
      y,
      width,
      height,
      icon: 'calendar',
      label: '每日挑战',
      fontSize: Math.round(12 * s),
      accent: 0x39e6cd,
      depth: 3,
      onPress: () => this.openDaily()
    });
  }

  // ------------------------------------------------------------------ sheets

  /// One dark sheet for the small screens that ride on top of the title.
  buildSheet(title, lines, actions) {
    const W = viewSize(this).width;
    const H = viewSize(this).height;
    const s = computeLayout(W, H).uiScale;

    const dim = this.add
      .rectangle(W / 2, H / 2, W, H, 0x03060a, 0.84)
      .setDepth(10)
      .setInteractive();
    dim.on('pointerdown', () => this.rebuild());

    const panelW = Math.min(W - 40, 340 * s);
    const bodyH = Math.max(1, lines.length) * Math.round(24 * s);
    const panelH = Math.round(112 * s + bodyH + 56 * s);
    const left = W / 2 - panelW / 2;
    const top = H / 2 - panelH / 2;

    const panel = this.add.graphics().setDepth(11);
    panel.fillStyle(0x2a1d12, 0.99);
    panel.fillRoundedRect(left, top, panelW, panelH, 16);
    panel.lineStyle(2, 0xc8402a, 0.45);
    panel.strokeRoundedRect(left, top, panelW, panelH, 16);

    // Taps on the sheet itself do nothing; only its edge closes it, so the
    // buttons underneath always keep their own taps.
    this.add
      .zone(W / 2, H / 2, panelW, panelH)
      .setDepth(11)
      .setInteractive()
      .on('pointerdown', () => {});

    this.add
      .text(W / 2, top + 26 * s, title, {
        fontFamily: FONT,
        fontSize: `${Math.round(17 * s)}px`,
        color: COLORS.ink,
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(12);

    lines.forEach((line, index) => {
      this.add
        .text(left + 20 * s, top + 54 * s + index * Math.round(24 * s), line, {
          fontFamily: FONT,
          fontSize: `${Math.round(12 * s)}px`,
          color: '#e8dcc0',
          wordWrap: { width: panelW - 40 * s, useAdvancedWrap: true },
          lineSpacing: Math.round(2 * s)
        })
        .setOrigin(0, 0)
        .setDepth(12);
    });

    const buttons =
      actions && actions.length > 0
        ? actions
        : [{ label: '知道了', accent: 0xc8402a, onPress: () => this.rebuild() }];

    const sideGap = 10 * s;
    const buttonW = (panelW - sideGap * (buttons.length + 1)) / buttons.length;
    buttons.forEach((action, index) => {
      makeButton(this, {
        x: left + sideGap * (index + 1) + buttonW * (index + 0.5),
        y: top + panelH - 32 * s,
        width: buttonW,
        height: Math.round(38 * s),
        label: action.label,
        fontSize: Math.round(13 * s),
        accent: action.accent,
        depth: 12,
        onPress: action.onPress
      });
    });

    sharpenText(this);
  }

  openHowTo() {
    haptic('tick');
    this.buildSheet('玩法说明', [
      '滑动屏幕任意处走位，松手就停，不用找摇杆。',
      '武器会自动开火；右下角闪电是闪现，闪现期间无敌。',
      '每波结束进补给站，用金币买奇葩道具和更强的武器。',
      '同名同品质的武器可以免费合成升阶，最多带 5 把。',
      '第 5、10、15… 波会来首领，撑住就继续下一波。'
    ]);
  }

  openCompendium() {
    haptic('tick');
    this.buildSheet('图鉴 / 成就', [], [
      {
        label: '怪物图鉴',
        accent: 0xe8b34b,
        onPress: () => this.scene.start('Bestiary')
      },
      {
        label: '成就档案',
        accent: 0xffd166,
        onPress: () => this.scene.start('Achievement')
      },
      { label: '关闭', accent: 0xcbb489, onPress: () => this.rebuild() }
    ]);
  }

  // ---------------------------------------------------------------- records

  /// The archive strip above the footer, plus the (deliberately tucked away)
  /// way to wipe it.
  buildRecords(W, H, s, y) {
    const progress = loadProgress();
    const panelW = Math.min(W - 44, 340 * s);
    const panelH = Math.round(50 * s);
    const panelX = (W - panelW) / 2;
    const panelY = y - panelH / 2;

    const g = this.add.graphics().setDepth(2);
    g.fillStyle(0x2a1d12, 0.7);
    g.fillRoundedRect(panelX, panelY, panelW, panelH, 12);
    g.lineStyle(1, 0xc8402a, 0.22);
    g.strokeRoundedRect(panelX, panelY, panelW, panelH, 12);

    const entries = [
      ['最高波次', `第 ${progress.bestWave} 波`, progress.bestWave > 0],
      ['最多击杀', `${progress.bestKills}`, progress.bestKills > 0],
      ['最长存活', formatDuration(progress.bestTime), progress.bestTime > 0]
    ];

    entries.forEach((entry, index) => {
      const cx = panelX + (panelW / 3) * (index + 0.5);

      this.add
        .text(cx, y - 8 * s, entry[0], {
          fontFamily: FONT,
          fontSize: `${Math.round(9.5 * s)}px`,
          color: COLORS.dim
        })
        .setOrigin(0.5)
        .setDepth(3);

      this.add
        .text(cx, y + 9 * s, entry[1], {
          fontFamily: FONT,
          fontSize: `${Math.round(13 * s)}px`,
          color: entry[2] ? COLORS.goldHex : COLORS.ink,
          fontStyle: 'bold'
        })
        .setOrigin(0.5)
        .setDepth(3);
    });

    this.clearArmed = false;
    this.clearText = this.add
      .text(W - 14 * s, H - 12 * s, '清空记录', {
        fontFamily: FONT,
        fontSize: `${Math.round(10 * s)}px`,
        color: COLORS.dim
      })
      .setOrigin(1, 1)
      .setDepth(3)
      .setInteractive();

    this.clearText.on('pointerdown', () => this.tapClear());
  }

  buildVersion(W, H, s) {
    this.add
      .text(14 * s, H - 12 * s, VERSION_LABEL, {
        fontFamily: FONT,
        fontSize: `${Math.round(10 * s)}px`,
        color: '#5f7d89'
      })
      .setOrigin(0, 1)
      .setDepth(3);
  }

  // ------------------------------------------------------------- navigation

  startRun() {
    haptic('tick');
    this.scene.start('Difficulty');
  }

  openMetaShop() {
    haptic('tick');
    this.scene.start('MetaShop');
  }

  openDaily() {
    haptic('tick');
    this.scene.start('Daily');
  }

  /// Wiping is destructive, so the first tap only arms it.
  tapClear() {
    if (!this.clearArmed) {
      this.clearArmed = true;
      this.clearText.setText('再点一次确认清空');
      this.clearText.setColor(COLORS.dangerHex);

      this.time.delayedCall(3200, () => {
        if (!this.clearArmed) return;
        this.clearArmed = false;
        if (this.clearText && this.clearText.active) {
          this.clearText.setText('清空记录');
          this.clearText.setColor(COLORS.dim);
        }
      });
      return;
    }

    this.clearArmed = false;
    clearProgress();
    haptic('impact');
    this.rebuild();
  }
}
