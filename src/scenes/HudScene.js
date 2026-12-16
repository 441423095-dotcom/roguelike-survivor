// The overlay HUD: health, XP, the wave clock and a pause control. It reads the
// live run state out of the game scene each frame instead of keeping a copy, so
// there is only ever one source of truth.

import { computeLayout, hudGeometry } from '../ui/layout.js';
import { COLORS, FONT } from '../ui/style.js';
import { makeButton } from '../ui/widgets.js';
import { sharpenText } from '../ui/text.js';
import { haptic } from '../haptics.js';
import { initAudio, startMusic, Sfx } from '../game/audio.js';
import { openStatsPanel } from '../ui/statsPanel.js';
import { applyCameraZoom, viewSize } from '../ui/view.js';

// 连杀赏金: the chain closes three seconds after the last kill, and the
// HUD drains the line over exactly that long.
const COMBO_WINDOW = 3000;

// 狂暴: while a boss is enraged its bar turns from its own colour toward a hot
// red-orange and pulses, so the turn reads at a glance from anywhere.
function enrageColor(color) {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  const mix = (c, to) => Math.round(c * 0.4 + to * 0.6);
  return (mix(r, 255) << 16) | (mix(g, 55) << 8) | mix(b, 40);
}

export class HudScene extends Phaser.Scene {
  constructor() {
    super('Hud');
  }

  create() {
    applyCameraZoom(this);
    this.layout = computeLayout(
      viewSize(this).width,
      viewSize(this).height
    );
    this.pauseShown = false;
    this.nextBeat = 0;
    this.build();

    // Battle music lives on the HUD, which keeps running while the run is paused
    // behind a shop or a choice screen.
    initAudio(this);
    startMusic(this, 'battle');

    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.onResize, this);
    });
  }

  onResize() {
    const view = viewSize(this);
    this.layout = computeLayout(view.width, view.height);
    this.tweens.killAll();
    this.children.removeAll(true);
    this.pauseShown = false;
    this.statsPanel = null;
    this.build();
  }

  build() {
    const L = this.layout;
    const hud = hudGeometry(L);
    const top = hud.stripTop;
    const stripH = hud.stripH;

    // The health strip, wave label and clock are drawn by the game scene itself
    // (below its sprites). Only the controls and the boss bar live up here.
    const pauseR = Math.max(11, Math.round(14 * L.uiScale));
    const pauseX = 10 + (L.width - 20) - pauseR - 10;
    const pauseY = top + stripH / 2;

    makeButton(this, {
      x: pauseX,
      y: pauseY,
      width: pauseR * 2,
      height: pauseR * 2,
      icon: 'pause',
      accent: 0xc8402a,
      depth: 3,
      onPress: () => this.togglePause()
    });

    // The boss bar sits just under the strip, at the top of the level. It is
    // hidden until a boss wave is actually underway. It stops short of the left
    // edge so the boss's name has room beside it.
    const bossBarW = Math.min(
      L.width - 128 * L.uiScale,
      Math.round(300 * L.uiScale)
    );
    const bossBarH = Math.max(10, Math.round(12 * L.uiScale));
    const bossBarX = (L.width - bossBarW) / 2;
    const bossBarY = hud.timerY + hud.timerH + 6;

    this.bossLabel = this.add
      .text(bossBarX - 8 * L.uiScale, bossBarY, '首领', {
        fontFamily: FONT,
        fontSize: `${Math.round(11 * L.uiScale)}px`,
        color: '#ff9db0',
        fontStyle: 'bold'
      })
      .setOrigin(1, 0.5)
      .setDepth(2);

    this.bossBack = this.add
      .rectangle(bossBarX, bossBarY, bossBarW, bossBarH, 0x4f3820)
      .setOrigin(0, 0.5)
      .setDepth(2);

    this.bossFill = this.add
      .rectangle(bossBarX, bossBarY, bossBarW, bossBarH, 0xff3d8b)
      .setOrigin(0, 0.5)
      .setDepth(2);

    this.bossItems = [this.bossLabel, this.bossBack, this.bossFill];
    for (const item of this.bossItems) item.setVisible(false);
    this.bossShown = false;

    this.buildCombo();
    this.buildDangerLayer();
    this.buildPauseLayer();
    sharpenText(this);
  }

  /// 连杀赏金: one thin neon line tucked under the boss bar, with the chain
  /// count and the coin bonus over it. It only shows while a chain is running.
  buildCombo() {
    const L = this.layout;
    const s = L.uiScale;
    const hud = hudGeometry(L);
    const bossBarH = Math.max(10, Math.round(12 * s));
    const y =
      hud.timerY + hud.timerH + 6 + bossBarH + Math.round(12 * s);

    this.comboY = y;
    this.comboW = Math.min(L.width - 120 * s, Math.round(210 * s));
    this.comboH = Math.max(2, Math.round(2.5 * s));
    this.comboShown = 0;

    this.comboGfx = this.add.graphics().setDepth(2);
    this.comboText = this.add
      .text(L.width / 2, y - Math.round(8 * s), '', {
        fontFamily: FONT,
        fontSize: `${Math.round(12 * s)}px`,
        color: COLORS.goldHex,
        fontStyle: 'bold'
      })
      .setOrigin(0.5, 1)
      .setDepth(3)
      .setAlpha(0);
  }

  /// The chain bar, read live off the run: the line drains as the three-second
  /// window closes, and it flares for a moment after a twenty or fifty burst.
  updateCombo(run) {
    const g = this.comboGfx;
    const text = this.comboText;
    if (!g || !text) return;

    const busy =
      !run.running ||
      run.shopOpen ||
      run.choiceOpen ||
      run.pausedByUser ||
      run.victoryOpen;
    const combo = busy ? 0 : run.combo || 0;

    if (combo <= 0) {
      if (this.comboShown !== 0) {
        this.comboShown = 0;
        g.clear();
        text.setAlpha(0);
        text.setText('');
        text.setScale(1);
      }
      return;
    }

    const now = run.time.now;
    const bonus = Math.min(100, Math.floor(combo / 5) * 10);

    if (this.comboShown !== combo) {
      this.comboShown = combo;
      text.setText(`连杀 ${combo} · 金币 +${bonus}%`);
      text.setAlpha(1);
    }

    // The milestone flare: twenty or fifty kills in a row lights the line up.
    const burst = Math.max(0, 1 - (now - (run.comboBurstAt || 0)) / 600);
    text.setScale(1 + 0.22 * burst);

    const left = Math.max(0, (run.comboUntil || 0) - now);
    const frac = Math.max(0, Math.min(1, left / COMBO_WINDOW));

    const w = this.comboW;
    const h = this.comboH;
    const x = (this.layout.width - w) / 2;
    const y = this.comboY;

    g.clear();
    // The track, a dim hairline, then the glow and the bright line on top.
    g.fillStyle(0x1d2a3a, 0.6);
    g.fillRect(x, y, w, h);

    g.fillStyle(0x39e6cd, 0.16 + 0.22 * burst);
    g.fillRect(x - 2, y - h, w + 4, h * 3);

    g.fillStyle(0x39e6cd, 0.92);
    g.fillRect(x, y, Math.max(0.0001, w * frac), h);

    // A bright head on the line while the window is still open.
    if (frac > 0.01) {
      g.fillStyle(0xffffff, 0.75 + 0.25 * burst);
      g.fillRect(x + w * frac - 2, y - h, 3, h * 3);
    }
  }

  /// 濒死警告: a red rim that hugs the screen edges. It is a whisper below 30%
  /// health and a breathing, pulsing warning below 15%, and it is gone the
  /// moment the bar climbs back over the line.
  buildDangerLayer() {
    const L = this.layout;
    const s = L.uiScale;
    const g = this.add.graphics().setDepth(6).setAlpha(0);

    // No gradients in a Graphics object, so the vignette is a stack of thin
    // outlines that fade as they move inwards from the edge.
    const bands = 14;
    const band = Math.max(3, Math.round(4.5 * s));

    for (let i = 0; i < bands; i++) {
      const t = 1 - i / bands;
      const inset = i * band * 0.85;

      g.lineStyle(band * 2.6, 0xff1f36, 0.09 * t * t);
      g.strokeRoundedRect(
        inset,
        inset,
        L.width - inset * 2,
        L.height - inset * 2,
        Math.round(16 * s)
      );

      g.lineStyle(band * 5.5, 0xff1f36, 0.018 * t);
      g.strokeRoundedRect(
        inset,
        inset,
        L.width - inset * 2,
        L.height - inset * 2,
        Math.round(16 * s)
      );
    }

    this.dangerGfx = g;
    this.dangerLevel = 0;
    this.nextBeat = 0;
    this.nextShiver = 0;
  }

  updateDanger(run) {
    const g = this.dangerGfx;
    if (!g) return;

    const s = run.state;
    const ratio = s.maxHp > 0 ? s.hp / s.maxHp : 1;
    const busy =
      !run.running ||
      run.shopOpen ||
      run.choiceOpen ||
      run.pausedByUser ||
      run.victoryOpen;
    const level = busy ? 0 : ratio < 0.15 ? 2 : ratio < 0.3 ? 1 : 0;

    if (level === 0) {
      if (this.dangerLevel !== 0) {
        this.dangerLevel = 0;
        g.setAlpha(0);
      }
      return;
    }

    const now = this.time.now;
    // 怜悯掉落: the game stamps this when a mercy heart drops, so the rim can
    // flare at exactly that moment.
    const mercy = run.mercyGlowAt || 0;
    const flare = now - mercy < 700 ? 1 - (now - mercy) / 700 : 0;

    this.dangerLevel = level;

    if (level === 1) {
      // Under a third health: a faint, steady glow, and the heart starts to be
      // heard. It creeps up in weight and rate as the bar keeps falling, so the
      // warning arrives before the countdown does.
      g.setAlpha(0.5 + 0.45 * flare);
      const severity = Math.max(0, Math.min(1, (0.3 - ratio) / 0.15));
      this.maybeBeat(now, 1250 - 200 * severity, 0.45 + 0.5 * severity);
      return;
    }

    // Under 15%: the glow deepens and breathes.
    const beat = 0.5 + 0.5 * Math.sin(now / 260);
    g.setAlpha(Math.min(1, 0.62 + 0.38 * beat + 0.45 * flare));

    // The closer to zero, the faster and heavier the pulse gets.
    this.maybeBeat(now, 620 + 260 * (ratio / 0.15), 1);

    // A very slight tremble, just enough to be felt behind the pulse.
    const game = this.scene.get('Game');
    if (game && game.running && now > this.nextShiver) {
      this.nextShiver = now + 1800;
      game.cameras.main.shake(90, 0.0016);
    }
  }

  /// One heartbeat, at a rate and weight that match how close the run is to
  /// ending. The timer lives on the HUD scene, which keeps ticking while the
  /// run is frozen for a shop.
  maybeBeat(now, gap, power) {
    if (now < (this.nextBeat || 0)) return;
    this.nextBeat = now + gap;
    Sfx.heartbeat(power);
  }

  buildPauseLayer() {
    const L = this.layout;
    const cx = L.width / 2;
    const cy = L.height / 2;
    const scale = L.uiScale;
    const panelW = Math.min(L.width - 48, 300 * scale);
    const panelH = Math.round(330 * scale);

    const items = [];
    const zones = [];

    const dim = this.add
      .rectangle(cx, cy, L.width, L.height, 0x1d130b, 0.74)
      .setDepth(10);
    items.push(dim);

    const panel = this.add.graphics().setDepth(11);
    panel.fillStyle(0x332414, 0.98);
    panel.fillRoundedRect(cx - panelW / 2, cy - panelH / 2, panelW, panelH, 18);
    panel.lineStyle(2, 0xc8402a, 0.4);
    panel.strokeRoundedRect(
      cx - panelW / 2,
      cy - panelH / 2,
      panelW,
      panelH,
      18
    );
    items.push(panel);

    const title = this.add
      .text(cx, cy - 136 * scale, '已暂停', {
        fontFamily: FONT,
        fontSize: `${Math.round(24 * scale)}px`,
        color: COLORS.ink,
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(12);
    items.push(title);

    const run = this.scene.get('Game');
    const cheatOn = !!(run && run.cheatMode);

    const btnW = panelW - 48;
    const btnH = Math.round(44 * scale);

    const resume = makeButton(this, {
      x: cx,
      y: cy - 96 * scale,
      width: btnW,
      height: btnH,
      icon: 'play',
      label: '继续',
      depth: 12,
      onPress: () => this.togglePause()
    });
    items.push(...resume.items);
    zones.push(resume.zone);

    const stats = makeButton(this, {
      x: cx,
      y: cy - 40 * scale,
      width: btnW,
      height: btnH,
      icon: 'gauge',
      label: '角色属性',
      accent: 0xe8b34b,
      depth: 12,
      onPress: () => this.openStats()
    });
    items.push(...stats.items);
    zones.push(stats.zone);

    const restart = makeButton(this, {
      x: cx,
      y: cy + 16 * scale,
      width: btnW,
      height: btnH,
      icon: 'rotate-ccw',
      label: '重新开始',
      accent: COLORS.gold,
      depth: 12,
      onPress: () => this.restartRun()
    });
    items.push(...restart.items);
    zones.push(restart.zone);

    const home = makeButton(this, {
      x: cx,
      y: cy + 72 * scale,
      width: btnW,
      height: btnH,
      icon: 'chevron-left',
      label: '返回标题',
      accent: 0xc8402a,
      depth: 12,
      onPress: () => this.goHome()
    });
    items.push(...home.items);
    zones.push(home.zone);

    // The dev switch: two tiny test buttons in the corner, off by default.
    const cheat = makeButton(this, {
      x: cx,
      y: cy + 128 * scale,
      width: btnW,
      height: btnH,
      icon: 'skull',
      label: `测试按钮：${cheatOn ? '开' : '关'}`,
      accent: cheatOn ? 0xffd166 : 0xcbb489,
      depth: 12,
      onPress: () => this.toggleCheat()
    });
    items.push(...cheat.items);
    zones.push(cheat.zone);

    this.pauseItems = items;
    this.pauseZones = zones;
    this.applyPauseVisibility(false);
  }

  toggleCheat() {
    const run = this.scene.get('Game');
    if (!run || !run.toggleCheat) return;

    haptic('tick');
    run.toggleCheat();
    this.rebuildPause();
  }

  /// Redraws only the pause sheet, so the switch can show its new state.
  rebuildPause() {
    for (const item of this.pauseItems) item.destroy();
    this.pauseItems = [];
    this.pauseZones = [];
    this.buildPauseLayer();
    this.applyPauseVisibility(true);
  }

  applyPauseVisibility(visible) {
    for (const item of this.pauseItems) item.setVisible(visible);
    for (const zone of this.pauseZones) {
      if (zone.input) zone.input.enabled = visible;
    }
  }

  setPausedFlag(paused) {
    if (this.pauseShown === paused) return;
    this.pauseShown = paused;
    this.applyPauseVisibility(paused);

    // Leaving the pause screen takes the character sheet with it.
    if (!paused && this.statsPanel) {
      this.statsPanel.close();
      this.statsPanel = null;
    }
  }

  /// The character sheet, read live from the paused run.
  openStats() {
    if (this.statsPanel) {
      this.statsPanel.close();
      this.statsPanel = null;
    }
    this.statsPanel = openStatsPanel(this);
  }

  togglePause() {
    const run = this.scene.get('Game');
    if (!run || !run.state || !run.running) return;
    haptic('tick');
    if (run.pausedByUser) run.userResume();
    else run.userPause();
  }

  restartRun() {
    const run = this.scene.get('Game');
    if (!run || !run.restartRun) return;
    haptic('tick');
    run.restartRun();
  }

  goHome() {
    const run = this.scene.get('Game');
    if (!run || !run.goToTitle) return;
    haptic('tick');
    run.goToTitle();
  }

  update() {
    const run = this.scene.get('Game');
    if (!run || !run.state) return;

    this.updateBossBar(run);
    this.updateCombo(run);
    this.updateDanger(run);
    this.setPausedFlag(!!run.pausedByUser);
  }

  updateBossBar(run) {
    const boss = run.boss;
    const show = !!(run.bossFight && boss && boss.active);

    if (this.bossShown !== show) {
      this.bossShown = show;
      for (const item of this.bossItems) item.setVisible(show);
    }

    if (!show) return;

    // The name of whichever boss is standing, and its own colour on the bar.
    // 狂暴: the name gets a mark beside it and the bar turns hot, so the turn
    // is read before the boss is even seen again.
    const enraged = !!boss.getData('enraged');
    const name = boss.getData('bossName') || '首领';
    const title = enraged ? `${name}·狂暴` : name;
    if (this.bossLabel.text !== title) this.bossLabel.setText(title);

    const color = boss.getData('bossColor');
    if (color) {
      const fill = enraged ? enrageColor(color) : color;
      this.bossLabel.setColor(`#${fill.toString(16).padStart(6, '0')}`);
      const pulse = enraged ? 0.7 + 0.3 * Math.sin(this.time.now / 130) : 1;
      this.bossFill.setFillStyle(fill, pulse);
    }

    const hp = boss.getData('hp') || 0;
    const max = boss.getData('maxHp') || 1;
    this.bossFill.setScale(
      Math.max(0.0001, Phaser.Math.Clamp(hp / max, 0, 1)),
      1
    );
  }
}
