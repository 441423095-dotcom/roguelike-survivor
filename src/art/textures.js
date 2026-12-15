// Ninja Adventure art (Pixel-Boy, CC0): sprites are embedded as data URIs in
// ninja-assets.js and loaded in BootScene.preload. The old code-drawn sets
// (stardust.js, sprites.js / palette.js) are kept untouched for rollback.
//
// 特效: only the effect sheets this build actually plays are handed to the
// loader — each is picked by name out of fx-library.js with its own frame width
// and frame count, so the rest of the library never enters the game.

import { NINJA_SHEETS, NINJA_IMAGES } from './ninja-assets.js';
import { FX_LIBRARY } from './fx-library.js';
import { ACTOR_LIBRARY } from './actor-library.js';
import { ITEM_LIBRARY } from './item-library.js';
import { UI_LIBRARY } from './ui-library.js';
import { ITEM_POOL } from '../game/passives.js';
import { WEAPONS } from '../game/weapons.js';
import { WORLD_SPRITES } from '../game/village.js';

const UI_BY_NAME = {};
for (const entry of UI_LIBRARY) UI_BY_NAME[entry.name] = entry;
const FX_BY_NAME = {};
for (const entry of FX_LIBRARY) FX_BY_NAME[entry.name] = entry;
const ITEM_BY_NAME_PROP = {};
for (const entry of ITEM_LIBRARY) ITEM_BY_NAME_PROP[entry.name] = entry;

// 第三期: the code-drawn projectiles, item emoji icons and floor drops are
// retired — every one of them now comes from item-library or fx-library.
const RETIRED_IMAGES = [
  'gun', 'bullet', 'pellet', 'lance', 'dart', 'slug', 'beam', 'rocket',
  'ice', 'spike', 'disc', 'evo', 'orb', 'gem', 'coin', 'crate', 'lootbox',
  'loot-ring', 'turret', 'bullet-cyan', 'bullet-pink', 'bullet-gold',
  'bullet-green', 'bullet-violet', 'bullet-white'
];

const WALK_KEYS = [
  'hero', 'hero-iron', 'hero-spark', 'hero-gale', 'hero-ember',
  'grunt', 'rusher', 'brute', 'caster', 'sprinter', 'elite', 'mouse'
];
// The three drawn bosses are retired now that every boss comes from the actor
// library, so their sheets stay out of the bundle.
const RETIRED_SHEETS = ['boss', 'boss-charger', 'boss-orb'];
const DIRS = ['down', 'up', 'left', 'right'];

// 新敌人素材: the Ninja Adventure actor sheets the wave roster uses, picked by
// name out of actor-library.js. Every sheet is 16px frames in four columns
// (rows down/up/left/right), so a 64x64 monster sheet has four rows and a
// 64x112 character sheet has seven — the walk cycle is always rows 0..3.
// Only these sheets are loaded; the rest of the library never enters the game.
const ACTOR_SHEETS = {
  'act-bear': 'Actor-Monster-Bear-SpriteSheet',
  'act-fishred': 'Actor-Monster-FishRed-SpriteSheet',
  'act-skull': 'Actor-Monster-Skull-SpriteSheet',
  'act-kappa': 'Actor-Monster-KappaGreen-SpriteSheet',
  'act-spirit': 'Actor-Monster-Spirit-SpriteSheet',
  'act-octopus': 'Actor-Monster-Octopus-SpriteSheet',
  'act-cyclope': 'Actor-Monster-Cyclope-SpriteSheet',
  'act-dragon': 'Actor-Monster-Dragon-SpriteSheet',
  'act-trex': 'Actor-Monster-TRex-SpriteSheet',
  'act-axolot': 'Actor-Monster-Axolot-SpriteSheet',
  'act-boss-frog': 'Actor-Character-MaskFrog-SpriteSheet',
  'act-boss-slime': 'Actor-Monster-AxolotBlue-SpriteSheet',
  'act-boss-tengu': 'Actor-Character-Tengu-SpriteSheet',
  'act-boss-demon': 'Actor-Monster-Cyclope2-SpriteSheet',
  'act-boss-dragonblue': 'Actor-Monster-DragonYellow-SpriteSheet',
  'act-boss-samurai': 'Actor-Character-Samurai-SpriteSheet',
  'act-boss-spirit': 'Actor-Monster-Spirit2-SpriteSheet',
  'act-boss-gladiator': 'Actor-Character-RedGladiator-SpriteSheet'
};
const ACTOR_KEYS = Object.keys(ACTOR_SHEETS);
// Bosses get an idle loop as well: the first row of their sheet, slowed down,
// so a boss stands breathing instead of walking in place.
const ACTOR_BOSS_KEYS = [
  'act-boss-frog', 'act-boss-slime', 'act-boss-tengu', 'act-boss-demon',
  'act-boss-dragonblue', 'act-boss-samurai', 'act-boss-spirit',
  'act-boss-gladiator'
];

const ACTOR_BY_NAME = {};
for (const entry of ACTOR_LIBRARY) ACTOR_BY_NAME[entry.name] = entry;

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
  'fx-particle-rock': { name: 'Particle-Rock', fw: 16, frames: 5, rate: 16 },

  // 投射物: the projectiles every gun and enemy shot is drawn with, taken from
  // the Projectile sheets of fx-library instead of the old code-drawn dots.
  'proj-shuriken': { name: 'Projectile-Shuriken', fw: 16, frames: 2, rate: 18 },
  'proj-shuriken-magic': { name: 'Projectile-ShurikenMagic', fw: 16, frames: 2, rate: 18 },
  'proj-bigshuriken': { name: 'Projectile-BigShuriken', fw: 23, frames: 2, rate: 14 },
  'proj-kunai': { name: 'Projectile-Kunai', fw: 14, frames: 1, rate: 1 },
  'proj-bigkunai': { name: 'Projectile-BigKunai', fw: 35, frames: 1, rate: 1 },
  'proj-arrow': { name: 'Projectile-Arrow', fw: 13, frames: 1, rate: 1 },
  'proj-energyball': { name: 'Projectile-EnergyBall', fw: 16, frames: 4, rate: 16 },
  'proj-bigenergyball': { name: 'Projectile-BigEnergyBall', fw: 24, frames: 4, rate: 14 },
  'proj-fireball': { name: 'Projectile-Fireball', fw: 16, frames: 4, rate: 16 },
  'proj-icespike': { name: 'Projectile-IceSpike', fw: 18, frames: 8, rate: 20 },
  'proj-plant': { name: 'Projectile-PlantSpike', fw: 24, frames: 4, rate: 14 },
  'proj-canonball': { name: 'Projectile-CanonBall', fw: 16, frames: 5, rate: 14 },
  'proj-rock': { name: 'Projectile-SpriteSheetRock', fw: 16, frames: 4, rate: 14 }
};

// 图标: every trinket, every gun and every floor drop wears the item-library
// picture that belongs to it, loaded under the same `item-<key>` texture the
// shop, the HUD and the character sheet already ask for.
const ITEM_ICON_SHEETS = {};
for (const def of ITEM_POOL) {
  if (def.icon) ITEM_ICON_SHEETS[`item-${def.key}`] = def.icon;
}
for (const def of Object.values(WEAPONS)) {
  if (def.icon) ITEM_ICON_SHEETS[`item-${def.key}`] = def.icon;
}
ITEM_ICON_SHEETS['pick-gem'] = 'Items-Resource-GemGreen';
ITEM_ICON_SHEETS['pick-coin'] = 'Items-Treasure-GoldCoin';
ITEM_ICON_SHEETS['pick-heart'] = 'Items-Potion-Heart';
ITEM_ICON_SHEETS['pick-chest'] = 'Items-Treasure-LittleTreasureChest';
ITEM_ICON_SHEETS['pick-key'] = 'Items-Treasure-GoldKey';

const ITEM_BY_NAME = {};
for (const entry of ITEM_LIBRARY) ITEM_BY_NAME[entry.name] = entry;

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
    // The drawn bosses are replaced by actor-library sheets: skip theirs too.
    if (RETIRED_SHEETS.includes(key)) continue;
    scene.load.spritesheet(key, sheet.data, {
      frameWidth: sheet.frameWidth,
      frameHeight: sheet.frameHeight
    });
  }
  for (const [key, data] of Object.entries(NINJA_IMAGES)) {
    // The old code-drawn icons, bullets and drops are retired: they now come
    // from item-library (icons, drops) and fx-library (projectiles).
    if (key.startsWith('item-')) continue;
    if (RETIRED_IMAGES.includes(key)) continue;
    scene.load.image(key, data);
  }
  // 地图: whole pictures from the art libraries (never tileset slices).
  for (const [key, def] of Object.entries(WORLD_SPRITES)) {
    const table = def.lib === 'ui' ? UI_BY_NAME : def.lib === 'fx' ? FX_BY_NAME : ITEM_BY_NAME_PROP;
    const entry = table[def.name];
    if (!entry) {
      console.warn(`World sprite missing: ${def.name}`);
      continue;
    }
    if (def.fw) {
      scene.load.spritesheet(key, entry.data, {
        frameWidth: def.fw,
        frameHeight: def.fh
      });
    } else {
      scene.load.image(key, entry.data);
    }
  }
  // 图标 and 掉落物: only the item-library pictures the game names are loaded.
  for (const [key, name] of Object.entries(ITEM_ICON_SHEETS)) {
    const entry = ITEM_BY_NAME[name];
    if (!entry) {
      console.warn(`Item icon missing: ${name}`);
      continue;
    }
    scene.load.image(key, entry.data);
  }
  // 新敌人素材: only the actor sheets the roster names are handed to the loader.
  for (const [key, name] of Object.entries(ACTOR_SHEETS)) {
    const entry = ACTOR_BY_NAME[name];
    if (!entry) {
      console.warn(`Actor sheet missing: ${name}`);
      continue;
    }
    // 帧尺寸: a 64x64 monster sheet is 4x4 frames of 16x16; a 64x112 character
    // sheet is 4x4 frames of 16x28, so its frames must be 28 tall or the
    // characters come out cut into slivers.
    const fh = entry.h >= 112 ? 28 : 16;
    scene.load.spritesheet(key, entry.data, { frameWidth: 16, frameHeight: fh });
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
  // Walk cycles: each sheet is 4 rows (down/up/left/right) x 4 frames. The
  // actor sheets share the same layout, only with 16px frames.
  for (const key of WALK_KEYS.concat(ACTOR_KEYS)) {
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
  // 首领待机: the actor-sheet bosses breathe on the first row of their sheet.
  for (const key of ACTOR_BOSS_KEYS) {
    const animKey = `${key}-idle`;
    if (scene.anims.exists(animKey)) continue;
    scene.anims.create({
      key: animKey,
      frames: scene.anims.generateFrameNumbers(key, { start: 0, end: 3 }),
      frameRate: 5,
      repeat: -1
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
