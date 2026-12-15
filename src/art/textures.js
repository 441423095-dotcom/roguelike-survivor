// Ninja Adventure art (Pixel-Boy, CC0): sprites are embedded as data URIs in
// ninja-assets.js and loaded in BootScene.preload. The old code-drawn sets
// (stardust.js, sprites.js / palette.js) are kept untouched for rollback.
//
// 特效: only the effect sheets this build actually plays are handed to the
// loader — each is picked by name out of fx-library.js with its own frame width
// and frame count, so the rest of the library never enters the game.

import { NINJA_SHEETS, NINJA_IMAGES } from './ninja-assets.js';
import { FX_LIBRARY } from './fx-library.js';

const WALK_KEYS = [
  'hero', 'hero-iron', 'hero-spark', 'hero-gale', 'hero-ember',
  'grunt', 'rusher', 'brute', 'caster', 'sprinter', 'elite', 'mouse'
];
const BOSS_KEYS = ['boss', 'boss-charger', 'boss-orb'];
const DIRS = ['down', 'up', 'left', 'right'];

// 特效表: key -> sheet name in fx-library, frame width, frame count, playback
// rate. Frame width times frames is the sheet's own width and the frame height
// is the sheet's height (see docs/design-20-waves.md, section 3). Only the
// sheets listed here are loaded; the aura is the one that loops.
const FX_SHEETS = {
  'fx-flam': { name: 'Elemental-Flam-SpriteSheet', fw: 25, frames: 8, rate: 18 },
  'fx-explosion': { name: 'Elemental-Explosion-SpriteSheet', fw: 40, frames: 9, rate: 22 },
  'fx-smoke': { name: 'Smoke-Smoke-SpriteSheet', fw: 32, frames: 6, rate: 14 },
  'fx-smoke-circle': { name: 'Smoke-SmokeCircular-SpriteSheet', fw: 30, frames: 8, rate: 16 },
  'fx-thunder': { name: 'Elemental-Thunder-SpriteSheet', fw: 20, frames: 8, rate: 22 },
  'fx-ice': { name: 'Elemental-Ice-SpriteSheet', fw: 32, frames: 10, rate: 18 },
  'fx-flake': { name: 'Elemental-Ice-SpriteSheetFlake', fw: 32, frames: 9, rate: 14 },
  'fx-plant': { name: 'Elemental-Plant-SpriteSheet', fw: 30, frames: 8, rate: 16 },
  'fx-rock': { name: 'Elemental-RockSpike-SpriteSheet', fw: 54, frames: 10, rate: 18 },
  'fx-water': { name: 'Elemental-WaterPillar-SpriteSheet', fw: 30, frames: 9, rate: 18 },
  'fx-slash': { name: 'Attack-SlashCurved-SpriteSheet', fw: 32, frames: 4, rate: 24 },
  'fx-cut': { name: 'Attack-CutDouble-SpriteSheet', fw: 32, frames: 5, rate: 24 },
  'fx-claw': { name: 'Attack-Claw-SpriteSheet', fw: 32, frames: 4, rate: 22 },
  'fx-claw-double': { name: 'Attack-ClawDouble-SpriteSheet', fw: 32, frames: 4, rate: 22 },
  'fx-shield': { name: 'Magic-Shield-SpriteSheetBlue', fw: 24, frames: 6, rate: 16 },
  'fx-aura': { name: 'Magic-Aura-SpriteSheet', fw: 25, frames: 5, rate: 12, loop: true },
  'fx-circle': { name: 'Magic-Circle-SpriteSheetOrange', fw: 32, frames: 4, rate: 14 },
  'fx-spark': { name: 'Magic-Spark-SpriteSheet', fw: 27, frames: 10, rate: 22 },
  'fx-spirit': { name: 'Magic-Spirit-SpriteSheet', fw: 32, frames: 5, rate: 12 },
  'fx-particle-spark': { name: 'Particle-Spark', fw: 10, frames: 7, rate: 20 },
  'fx-particle-leaf': { name: 'Particle-Leaf', fw: 12, frames: 6, rate: 16 },
  'fx-particle-fire': { name: 'Particle-Fire', fw: 8, frames: 12, rate: 18 },
  'fx-particle-rock': { name: 'Particle-Rock', fw: 16, frames: 5, rate: 16 }
};

// 特效上限: at most this many one-shot effects are alive at once. A hit is
// played before a trail, and a volley past the ceiling skips its sheet — so a
// screen full of bullets stays readable and keeps its frames.
const FX_LIMIT = 24;

function fxEntry(name) {
  for (let i = 0; i < FX_LIBRARY.length; i++) {
    if (FX_LIBRARY[i].name === name) return FX_LIBRARY[i];
  }
  return null;
}

export function preloadTextures(scene) {
  for (const [key, sheet] of Object.entries(NINJA_SHEETS)) {
    // The old fx-* sheets in ninja-assets are retired: every effect now comes
    // from the FX library through FX_SHEETS below.
    if (key.startsWith('fx-')) continue;
    scene.load.spritesheet(key, sheet.data, {
      frameWidth: sheet.frameWidth,
      frameHeight: sheet.frameHeight
    });
  }
  for (const [key, data] of Object.entries(NINJA_IMAGES)) {
    scene.load.image(key, data);
  }
  // Only the effect sheets the game plays are handed to the loader.
  for (const [key, def] of Object.entries(FX_SHEETS)) {
    const entry = fxEntry(def.name);
    if (!entry) {
      console.warn(`FX sheet missing: ${def.name}`);
      continue;
    }
    scene.load.spritesheet(key, entry.data, {
      frameWidth: def.fw,
      frameHeight: entry.h
    });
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
  for (const [key, def] of Object.entries(FX_SHEETS)) {
    const animKey = `${key}-anim`;
    if (scene.anims.exists(animKey)) continue;
    scene.anims.create({
      key: animKey,
      frames: scene.anims.generateFrameNumbers(key, {
        start: 0,
        end: def.frames - 1
      }),
      frameRate: def.rate,
      repeat: def.loop ? -1 : 0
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

/// One-shot effect at a point; destroys itself when done. The live count is
/// capped so a wall of hits never floods the frame, and a sheet past the
/// ceiling simply does not play.
export function playFx(scene, x, y, key, scale = 1, rotation = 0) {
  if (!scene.textures.exists(key)) return null;

  const live = scene.liveFx || 0;
  if (live >= FX_LIMIT) return null;
  scene.liveFx = live + 1;

  const fx = scene.add
    .sprite(x, y, key)
    .setDepth(9)
    .setScale(scale)
    .setRotation(rotation);

  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    scene.liveFx = Math.max(0, (scene.liveFx || 1) - 1);
    if (fx.active) fx.destroy();
  };

  fx.play(`${key}-anim`);
  fx.once('animationcomplete', finish);
  // Safety net if the animation is interrupted.
  scene.time.delayedCall(1000, finish);
  return fx;
}
