// The start screen, drawn after home-mockup.jpg: the game's name on a wooden
// plaque, the five heroes as one whole picture from the kit, one vermilion way
// into the fight and four cream side doors. The kit's background picture fills
// the screen; without it the screen falls back to a dark wood wash.

import { computeLayout } from '../ui/layout.js';
import { COLORS, FONT } from '../ui/style.js';
import { makeButton, vermilionButton, paperButton } from '../ui/widgets.js';
import { haptic } from '../haptics.js';
import { loadProgress, formatDuration, clearProgress } from '../game/progress.js';
import { loadMeta } from '../game/meta.js';
import {
  initAudio,
  startMusic,
  isMusicOn,
  setMusicOn
} from '../game/audio.js';
import { sharpenText } from '../ui/text.js';
import { applyCameraZoom, viewSize } from '../ui/view.js';
import { preloadTitleArt } from '../art/textures.js';

const GAME_TITLE = '忍者村保卫战';
const VERSION_LABEL = '忍者村保卫战 · 素材试看版';

// 木牌: the plaque behind the title, drawn in code after the shop cards' wood.
const PLAQUE_WOOD = 0x5a3a1e;
const PLAQUE_WOOD_LIT = 0x7a5326;
const WOOD_EDGE = 0x2f1c12;

// 战绩条: dark and half see-through over the room picture.
const RECORDS_FILL = 0x140b05;
const RECORDS_EDGE = 0x2f1c12;

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title');
  }

  preload() {
    // The home room and heroes group load here, not at boot, so the first
    // screen of the game opens before megabytes of ui art are decoded.
    preloadTitleArt(this);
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

    // Everything is stacked top to bottom in one column: the plaque, the
    // heroes row, the way in, the two rows of side doors and the records.
    // Each block is placed under the one before it, never on a fixed fraction
    // of the panel, so a shorter screen can never drop one row onto another.
    const titleY = Math.max(38 * s, H * 0.1);
    const size = Math.round(Math.min(W * 0.115, 44 * s));
    const plaqueBottom = this.buildTitle(W, H, s, titleY, size);

    // 人物排: the five heroes as one whole picture — about nine-tenths of the
    // screen wide, never taller than a quarter of it, always at the picture's
    // own aspect so the art is never stretched. The column stacks it between
    // the plaque and the way in, so it can never cover a button.
    const heroesSrc = this.textures.exists('home-heroes')
      ? this.textures.get('home-heroes').getSourceImage()
      : null;
    const rosterAspect =
      heroesSrc && heroesSrc.width ? heroesSrc.width / heroesSrc.height : 2.97;
    let rosterW = Math.min(W * 0.9, 520 * s);
    let rosterH = rosterW / rosterAspect;
    const rosterHMax = H * 0.25;
    if (rosterH > rosterHMax) {
      rosterH = rosterHMax;
      rosterW = rosterH * rosterAspect;
    }
    const rosterTop = plaqueBottom + 8 * s;
    this.buildRoster(W, H, s, rosterTop, rosterW, rosterH);

    const btnW = Math.min(W - 72, 280 * s);
    const btnH = Math.round(54 * s);
    const btnY = rosterTop + rosterH + 14 * s + btnH / 2;
    this.buildStart(W, H, s, btnY, btnW, btnH);

    const secH = Math.round(44 * s);
    const gap = 12 * s;
    const secY = btnY + btnH / 2 + 10 * s + secH / 2;
    this.buildSecondary(W, H, s, secY, secH, gap);

    const sideY = secY + secH / 2 + 10 * s + secH / 2;
    this.buildSide(W, H, s, sideY, secH, gap);

    const recordsH = Math.round(50 * s);
    const recordsY = Math.max(
      H * 0.84,
      sideY + secH / 2 + 12 * s + recordsH / 2
    );
    this.buildRecords(W, H, s, recordsY);
    this.buildVersion(W, H, s);

    sharpenText(this);
  }

  // ---------------------------------------------------------------- backdrop

  /// The kit's room picture fills the screen behind everything, cover-fit,
  /// under a dusk veil so the plaque and the cream cards stay readable.
  buildBackdrop(W, H) {
    if (this.textures.exists('home-bg')) {
      const bg = this.add.image(W / 2, H / 2, 'home-bg').setDepth(-40);
      bg.setScale(Math.max(W / bg.width, H / bg.height));
    } else {
      this.add.rectangle(W / 2, H / 2, W, H, 0x241708, 1).setDepth(-40);
    }
    this.add.rectangle(W / 2, H / 2, W, H, 0x140c06, 0.38).setDepth(-39);
  }

  // ------------------------------------------------------------------- title

  /// 木牌: the game's name on a hanging wooden plaque — two planks, a dark
  /// carved edge and four corner nails. Returns the plaque's bottom so the
  /// column below can start under it.
  buildTitle(W, H, s, titleY, size) {
    const title = this.add
      .text(W / 2, titleY, GAME_TITLE, {
        fontFamily: FONT,
        fontSize: `${size}px`,
        color: '#fff3da',
        fontStyle: 'bold',
        stroke: '#2a1408',
        strokeThickness: Math.max(3, Math.round(size * 0.12))
      })
      .setOrigin(0.5)
      .setDepth(4);
    title.setShadow(0, 2, '#140b05', 3, false, true);

    const plaqueW = title.width + 52 * s;
    const plaqueH = size * 1.62;
    const left = W / 2 - plaqueW / 2;
    const right = W / 2 + plaqueW / 2;
    const top = titleY - plaqueH / 2;

    const g = this.add.graphics().setDepth(2);
    // Drop shadow, then the two planks and the carved edge.
    g.fillStyle(0x140b05, 0.42);
    g.fillRoundedRect(left + 2, top + 5, plaqueW, plaqueH, 10);
    g.fillStyle(PLAQUE_WOOD, 1);
    g.fillRoundedRect(left, top, plaqueW, plaqueH, 10);
    g.fillStyle(PLAQUE_WOOD_LIT, 0.55);
    g.fillRoundedRect(left + 3, top + 3, plaqueW - 6, plaqueH * 0.2, 8);
    g.lineStyle(1, 0x000000, 0.25);
    g.lineBetween(W / 2, top + 4, W / 2, top + plaqueH - 4);
    g.lineBetween(left + 6, top + plaqueH * 0.62, right - 6, top + plaqueH * 0.62);
    g.lineStyle(3, WOOD_EDGE, 1);
    g.strokeRoundedRect(left + 1.5, top + 1.5, plaqueW - 3, plaqueH - 3, 10);
    // Four corner nails.
    g.fillStyle(0xd8b98a, 0.9);
    const nail = 2.2 * s;
    for (const [nx, ny] of [
      [left + 8 * s, top + 8 * s],
      [right - 8 * s, top + 8 * s],
      [left + 8 * s, top + plaqueH - 8 * s],
      [right - 8 * s, top + plaqueH - 8 * s]
    ]) {
      g.fillCircle(nx, ny, nail);
    }

    return top + plaqueH;
  }

  // ------------------------------------------------------------------ roster

  /// 人物排: the five heroes as one whole transparent picture from the kit,
  /// under the plaque — never the game's own pixel sprites.
  buildRoster(W, H, s, top, w, h) {
    if (!this.textures.exists('home-heroes')) return;
    this.add
      .image(W / 2, top + h / 2, 'home-heroes')
      .setDisplaySize(w, h)
      .setDepth(1);
  }

  // ----------------------------------------------------------------- buttons

  /// 开始游戏: one vermilion key, the shop's primary style.
  buildStart(W, H, s, btnY, btnW, btnH) {
    vermilionButton(this, {
      x: W / 2,
      y: btnY,
      width: btnW,
      height: btnH,
      icon: 'play',
      label: '开始游戏',
      fontSize: Math.round(19 * s),
      depth: 3,
      primary: true,
      onPress: () => this.startRun()
    });
  }

  buildSecondary(W, H, s, y, height, gap) {
    const width = Math.min((W - 60 - gap) / 2, 168 * s);

    paperButton(this, {
      x: W / 2 - width / 2 - gap / 2,
      y,
      width,
      height,
      icon: 'book-open',
      label: '玩法说明',
      fontSize: Math.round(12.5 * s),
      depth: 3,
      onPress: () => this.openHowTo()
    });

    paperButton(this, {
      x: W / 2 + width / 2 + gap / 2,
      y,
      width,
      height,
      icon: 'medal',
      label: '图鉴 / 成就',
      fontSize: Math.round(12.5 * s),
      depth: 3,
      onPress: () => this.openCompendium()
    });
  }

  /// Star dust is spent here, never inside a run, and the daily challenge
  /// sits beside the shop it shares its row with.
  buildSide(W, H, s, y, height, gap) {
    const width = Math.min((W - 60 - gap) / 2, 168 * s);

    paperButton(this, {
      x: W / 2 - width / 2 - gap / 2,
      y,
      width,
      height,
      icon: 'sparkles',
      label: `忍具商店 · ${loadMeta().shards}`,
      fontSize: Math.round(12.5 * s),
      depth: 3,
      onPress: () => this.openMetaShop()
    });

    paperButton(this, {
      x: W / 2 + width / 2 + gap / 2,
      y,
      width,
      height,
      icon: 'calendar',
      label: '每日挑战',
      fontSize: Math.round(12.5 * s),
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
    panel.lineStyle(2, 0x2f1c12, 0.9);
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

  /// 设置: today just the music, kept apart from the effects and on by default.
  openSettings() {
    haptic('tick');
    const on = isMusicOn();
    this.buildSheet(
      '设置',
      [
        `背景音乐：${on ? '开' : '关'}`,
        '音乐与音效分开，音效始终保留。',
        '手机浏览器在第一次点击后才出声。'
      ],
      [
        {
          label: on ? '关闭音乐' : '开启音乐',
          accent: 0xe8b34b,
          onPress: () => this.toggleMusic()
        },
        { label: '关闭', accent: 0xcbb489, onPress: () => this.rebuild() }
      ]
    );
  }

  toggleMusic() {
    setMusicOn(!isMusicOn());
    haptic('tick');
    this.rebuild();
    this.openSettings();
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

  /// The archive strip above the footer, dark and half see-through over the
  /// room picture, plus the (deliberately tucked away) way to wipe it.
  buildRecords(W, H, s, y) {
    const progress = loadProgress();
    const panelW = Math.min(W - 44, 340 * s);
    const panelH = Math.round(50 * s);
    const panelX = (W - panelW) / 2;
    const panelY = y - panelH / 2;

    const g = this.add.graphics().setDepth(2);
    g.fillStyle(RECORDS_FILL, 0.62);
    g.fillRoundedRect(panelX, panelY, panelW, panelH, 12);
    g.lineStyle(1, RECORDS_EDGE, 0.6);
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

    // 设置: tucked beside the wipe, the only place the music switch lives.
    this.add
      .text(W - 14 * s, H - 30 * s, '设置', {
        fontFamily: FONT,
        fontSize: `${Math.round(10 * s)}px`,
        color: COLORS.dim
      })
      .setOrigin(1, 1)
      .setDepth(3)
      .setInteractive()
      .on('pointerdown', () => this.openSettings());
  }

  buildVersion(W, H, s) {
    this.add
      .text(14 * s, H - 12 * s, VERSION_LABEL, {
        fontFamily: FONT,
        fontSize: `${Math.round(10 * s)}px`,
        color: '#c9b18a'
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
