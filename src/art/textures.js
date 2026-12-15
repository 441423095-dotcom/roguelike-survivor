// Ninja Adventure art (Pixel-Boy, CC0): sprites are embedded as data URIs in
// ninja-assets.js and loaded in BootScene.preload. The old code-drawn sets
// (stardust.js, sprites.js / palette.js) are kept untouched for rollback.

import { NINJA_SHEETS, NINJA_IMAGES } from './ninja-assets.js';

const WALK_KEYS = [
  'hero', 'hero-iron', 'hero-spark', 'hero-gale', 'hero-ember',
  'grunt', 'rusher', 'brute', 'caster', 'sprinter', 'elite', 'mouse'
];
const BOSS_KEYS = ['boss', 'boss-charger', 'boss-orb'];
const FX_KEYS = [
  'fx-fire', 'fx-explosion', 'fx-thunder', 'fx-ice',
  'fx-water', 'fx-plant', 'fx-slash', 'fx-circle'
];
const DIRS = ['down', 'up', 'left', 'right'];

export function preloadTextures(scene) {
  for (const [key, sheet] of Object.entries(NINJA_SHEETS)) {
    scene.load.spritesheet(key, sheet.data, {
      frameWidth: sheet.frameWidth,
      frameHeight: sheet.frameHeight
    });
  }
  for (const [key, data] of Object.entries(NINJA_IMAGES)) {
    scene.load.image(key, data);
  }
}

export function buildTextures(scene) {
  // Walk cycles: each sheet is 4 rows (down/up/left/right) x 4 frames.
  for (const key of WALK_KEYS) {
    DIRS.forEach((dir, row) => {
      const animKey = `${key}-${dir}`;
      if (scene.anims.exists(animKey)) return;
      scene.anims.create({
        key: animKey,
        frames: scene.anims.generateFrameNumbers(key, {
          start: row * 4,
          end: row * 4 + 3
        }),
        frameRate: 9,
        repeat: -1
      });
    });
  }
  for (const key of FX_KEYS) {
    const animKey = `${key}-anim`;
    if (scene.anims.exists(animKey)) continue;
    scene.anims.create({
      key: animKey,
      frames: scene.anims.generateFrameNumbers(key, { start: 0, end: -1 }),
      frameRate: 16,
      repeat: 0
    });
  }
  // Soft ellipse shadow so sprites lift off the dirt.
  if (!scene.textures.exists('shadow')) {
    const g = scene.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0x000000, 0.32);
    g.fillEllipse(24, 10, 44, 18);
    g.generateTexture('shadow', 48, 20);
    g.destroy();
  }
  for (const key of BOSS_KEYS) {
    const animKey = `${key}-idle`;
    if (scene.anims.exists(animKey)) continue;
    scene.anims.create({
      key: animKey,
      frames: scene.anims.generateFrameNumbers(key, { start: 0, end: -1 }),
      frameRate: 7,
      repeat: -1
    });
  }
}

/// Play the walk cycle matching a velocity; idle keeps the last direction.
export function playWalk(sprite, textureKey, vx, vy) {
  if (!sprite.anims) return;
  const speed = Math.hypot(vx, vy);
  if (speed < 8) {
    if (sprite.anims.isPlaying) sprite.anims.pause();
    return;
  }
  const dir =
    Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? 'left' : 'right') : vy < 0 ? 'up' : 'down';
  const animKey = `${textureKey}-${dir}`;
  if (sprite.anims.currentAnim?.key !== animKey || !sprite.anims.isPlaying) {
    sprite.play(animKey, true);
  }
}

/// One-shot elemental effect at a point; destroys itself when done.
export function playFx(scene, x, y, key, scale = 1, rotation = 0) {
  if (!scene.textures.exists(key)) return;
  const fx = scene.add
    .sprite(x, y, key)
    .setDepth(9)
    .setScale(scale)
    .setRotation(rotation);
  fx.play(`${key}-anim`);
  fx.once('animationcomplete', () => fx.destroy());
  // Safety net if the animation is interrupted.
  scene.time.delayedCall(900, () => {
    if (fx.active) fx.destroy();
  });
}
