// First scene: builds every texture the game draws and registers the icons it
// needs, then hands over to the title screen. Everything here is synchronous —
// the sprites are drawn in code, so there are no files to load.

import { buildTextures, preloadTextures } from '../art/textures.js';
import { registerIcons } from '../icons.js';
import { initAudio } from '../game/audio.js';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  preload() {
    preloadTextures(this);

    // 加载报告: the boot panel becomes a progress counter, and a file that
    // fails names itself — so a hang is readable instead of a silent spinner.
    const label = document.getElementById('boot-msg');
    let total = 0;
    try {
      total = this.load.totalToLoad || (this.load.list ? this.load.list.size : 0);
    } catch (error) {
      total = 0;
    }
    if (label && label.className !== 'boot-error') {
      label.textContent = `正在加载素材 ${total} 项…`;
    }
    this.load.on('progress', (p) => {
      if (label && total > 0) {
        label.textContent = `正在加载素材 ${Math.round(p * total)}/${total}…`;
      }
    });
    this.load.on('loaderror', (file) => {
      if (label) {
        label.textContent = `素材加载失败：${file.key}（点击重试）`;
        label.className = 'boot-error';
      }
    });

    // 后台加载: the loader only starts its next batch from the game loop, and
    // a background tab stops that loop — so a slow timer nudges it on, and the
    // page no longer sits at 32/158 until it is brought back on screen.
    const nudge = setInterval(() => {
      if (!this.load || !this.load.isLoading()) {
        clearInterval(nudge);
        return;
      }
      try {
        this.load.update();
      } catch (error) {
        clearInterval(nudge);
      }
    }, 120);
    this.events.once('shutdown', () => clearInterval(nudge));
  }

  create() {
    buildTextures(this);
    initAudio(this);

    registerIcons(this, [
      'play',
      'pause',
      'rotate-ccw',
      'chevrons-right',
      'chevron-left',
      'heart',
      'swords',
      'gauge',
      'sparkles',
      'footprints',
      'target',
      'magnet',
      'shield',
      'crosshair',
      'arrow-right',
      'zap',
      'lock',
      'medal',
      'check',
      'flag',
      'skull',
      'users',
      'layers',
      'crown',
      'coins',
      'infinity',
      'book-open',
      'flame',
      'snowflake',
      'droplet',
      'calendar',
      'wind',
      'bomb'
    ]);

    this.scene.start('Title');
  }
}
