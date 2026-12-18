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
import { SHOP_KIT2 } from './shop-kit2.js';
import { SHOP_CAT } from './shop-cat.js';
import { HOME_KIT } from './home-kit.js';
import { HOME_HEROES2 } from './home-heroes2.js';
import { HERO_KIT } from './hero-kit.js';
import { renderPixelArt } from './pixel.js';

// 独立整图: the standalone shop cat and the heroes group, each its own
// transparent picture rather than a slice of a kit.
const SHOP_CAT_KIT = { 'shop-cat.png': SHOP_CAT };
const HOME_HEROES_KIT = { 'home-heroes.png': HOME_HEROES2 };

/// One kit picture, loaded only if the scene does not already carry it — a
/// scene's preload runs again on every restart.
function loadKitImage(scene, key, kit, name) {
  if (scene.textures.exists(key)) return;
  const entry = kit[name];
  if (!entry) {
    console.warn(`Kit picture missing: ${name}`);
    return;
  }
  scene.load.image(key, entry.data);
}

/// 标题整图: the home room and the heroes group, loaded by TitleScene.
export function preloadTitleArt(scene) {
  loadKitImage(scene, 'home-bg', HOME_KIT, 'home-bg.jpg');
  loadKitImage(scene, 'home-heroes', HOME_HEROES_KIT, 'home-heroes.png');
}

/// 选角整图: the select room and the five big portraits, loaded by
/// CharacterScene.
export function preloadCharacterArt(scene) {
  loadKitImage(scene, 'select-bg', HERO_KIT, 'select-bg.jpg');
  loadKitImage(scene, 'hero-portrait-spud', HERO_KIT, 'hero-qingye.png');
  loadKitImage(scene, 'hero-portrait-iron', HERO_KIT, 'hero-tiewushi.png');
  loadKitImage(scene, 'hero-portrait-spark', HERO_KIT, 'hero-yingren.png');
  loadKitImage(scene, 'hero-portrait-gale', HERO_KIT, 'hero-jifeng.png');
  loadKitImage(scene, 'hero-portrait-ember', HERO_KIT, 'hero-baoyan.png');
}

/// 局外夜景: the home room picture alone, for the archive, the meta shop, the
/// daily screen and the bestiary — loaded only if the title has not already.
export function preloadHomeBackdrop(scene) {
  loadKitImage(scene, 'home-bg', HOME_KIT, 'home-bg.jpg');
}

/// 商店整图: the shop room and the shopkeeper cat, loaded by ShopScene. Kit
/// v2's room and the standalone cat are the only ones loaded; without them
/// the scene falls back to a plain dark room.
export function preloadShopArt(scene) {
  loadKitImage(scene, 'shop-bg2', SHOP_KIT2, 'shop-bg2.jpg');
  loadKitImage(scene, 'shop-cat2', SHOP_CAT_KIT, 'shop-cat.png');
}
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
  'act-boss-gladiator': 'Actor-Character-RedGladiator-SpriteSheet',
  'act-boss-frost': 'Actor-Character-Knight-SpriteSheet'
};
const ACTOR_KEYS = Object.keys(ACTOR_SHEETS);
// Bosses get an idle loop as well: the first row of their sheet, slowed down,
// so a boss stands breathing instead of walking in place.
const ACTOR_BOSS_KEYS = [
  'act-boss-frog', 'act-boss-slime', 'act-boss-tengu', 'act-boss-demon',
  'act-boss-dragonblue', 'act-boss-samurai', 'act-boss-spirit',
  'act-boss-gladiator', 'act-boss-frost'
];

const ACTOR_BY_NAME = {};
for (const entry of ACTOR_LIBRARY) ACTOR_BY_NAME[entry.name] = entry;

// 角色装扮: the hero outfits, straight from the actor library. They ride the
// same 16px four-row walk layout, so the walk cycle and the battle body come
// free once the sheet is loaded under its skin key.
const SKIN_SHEETS = {
  'skin-spud-leaf': 'Actor-Character-NinjaLeaf-SpriteSheet',
  'skin-spud-green': 'Actor-Character-NinjaGreen-SpriteSheet',
  'skin-spud-animated': 'Actor-CharacterAnimated-NinjaGreen-SpriteSheet',
  'skin-iron-samurai': 'Actor-Character-Samurai-SpriteSheet',
  'skin-iron-samuraiblue': 'Actor-Character-SamuraiBlue-SpriteSheet',
  'skin-iron-knight': 'Actor-Character-KnightGold-SpriteSheet',
  'skin-spark-dark': 'Actor-Character-NinjaDark-SpriteSheet',
  'skin-spark-masked': 'Actor-Character-NinjaMasked-SpriteSheet',
  'skin-spark-sorcerer': 'Actor-Character-SorcererBlack-SpriteSheet',
  'skin-gale-yellow': 'Actor-Character-NinjaYellow-SpriteSheet',
  'skin-gale-thunder': 'Actor-Character-NinjaThunder-SpriteSheet',
  'skin-gale-animated': 'Actor-CharacterAnimated-NinjaYellow-SpriteSheet',
  'skin-ember-fire': 'Actor-Character-NinjaFire-SpriteSheet',
  'skin-ember-red': 'Actor-Character-NinjaRed2-SpriteSheet',
  'skin-ember-red3': 'Actor-Character-RedNinja3-SpriteSheet'
};
Object.assign(ACTOR_SHEETS, SKIN_SHEETS);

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
// 金币: the whole pile of coins, never the flat orange square (GoldCoin).
ITEM_ICON_SHEETS['pick-coin'] = 'Items-Treasure-Money';
ITEM_ICON_SHEETS['pick-heart'] = 'Items-Potion-Heart';
ITEM_ICON_SHEETS['pick-chest'] = 'Items-Treasure-LittleTreasureChest';
ITEM_ICON_SHEETS['pick-key'] = 'Items-Treasure-GoldKey';
// 水果: a breakable's healing drop — the whole orange picture.
ITEM_ICON_SHEETS['pick-fruit'] = 'Items-Food-SeedLarge';

// 升级卡素材: the level-up cards wear the item-library picture of their stat,
// not the line-drawn symbol — the picker shares the shop's material language.
const UPGRADE_ICONS = {
  heart: 'Items-Potion-Heart',
  shield: 'Items-Equipment-Armor-ArmorNinja',
  sparkles: 'Items-Symbol-Heal',
  footprints: 'Items-Equipment-Shoes-BootsWinged',
  zap: 'Items-Symbol-Upgrade',
  swords: 'Items-Equipment-Tool-Axe',
  target: 'Items-Symbol-Vision',
  crosshair: 'Items-Projectile-Arrow',
  magnet: 'Items-Treasure-SilverCoin',
  coins: 'Items-Treasure-GoldCoin',
  gauge: 'Items-Equipment-Shoes-GetaWood',
  flame: 'Items-Object-ScrollFire'
};
for (const [key, name] of Object.entries(UPGRADE_ICONS)) {
  ITEM_ICON_SHEETS[`up-${key}`] = name;
}

// 局外界面素材: the archive, the meta shop, the daily screen and the bestiary
// wear the item-library picture of each goal, not the line-drawn symbols.
const META_ICONS = {
  flag: 'Items-Other-Clover',
  target: 'Items-Symbol-Vision',
  skull: 'Items-Object-Skull',
  swords: 'Items-Equipment-Tool-Axe',
  users: 'Items-Food-Sushi',
  layers: 'Items-Object-Dice 4',
  crown: 'Items-Treasure-BigTreasureChest',
  sparkles: 'Items-Symbol-Heal',
  coins: 'Items-Treasure-GoldCoin',
  infinity: 'Items-Equipment-Ring-RingJewelGold',
  heart: 'Items-Potion-Heart',
  shield: 'Items-Equipment-Weapon-Shield',
  footprints: 'Items-Equipment-Shoes-BootsWinged',
  flame: 'Items-Object-ScrollFire',
  medal: 'Items-Treasure-GoldCup',
  'book-open': 'Items-Object-Book',
  calendar: 'Items-Other-Letter',
  magnet: 'Items-Treasure-SilverCoin',
  gem: 'Items-Resource-GemPurple',
  gauge: 'Items-Equipment-Shoes-GetaWood',
  crosshair: 'Items-Projectile-Arrow',
  zap: 'Items-Symbol-Upgrade',
  wind: 'Items-Equipment-Book-BookWind',
  bomb: 'Items-Projectile-Bomb',
  gear: 'Items-Equipment-Tool-Hammer'
};
for (const [key, name] of Object.entries(META_ICONS)) {
  ITEM_ICON_SHEETS[`art-${key}`] = name;
}

// 货架与可破坏物: whole library pictures, never a sliced tileset — the scroll
// card's wood frame, the wooden rollers, plus the tree and the clay pot that
// stand on the clean village ground and break on the hero's shots.
const SHOP_IMAGES = {
  'shop-wood': ['ui', 'Ui-Theme-Theme Wood-button_normal'],
  'shop-frame': ['ui', 'Ui-Receptacle-Receptacle Rectangle-BackgroundWood'],
  'prop-tree': ['item', 'Items-Resource-Plant'],
  'prop-pot': ['item', 'Items-Object-Pot']
};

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
  // 商店与可破坏物: whole pictures and the two small actor sheets.
  for (const [key, def] of Object.entries(SHOP_IMAGES)) {
    const table = def[0] === 'ui' ? UI_BY_NAME : ITEM_BY_NAME_PROP;
    const entry = table[def[1]];
    if (!entry) {
      console.warn(`Shop picture missing: ${def[1]}`);
      continue;
    }
    scene.load.image(key, entry.data);
  }
  // 整图配件: the shop, home and character-select pictures load in the
  // scenes that draw them, not here — the first boot stays small and the
  // title opens before megabytes of ui art are decoded.
}

// 石灯笼神龛: a small stone lantern drawn pixel by pixel — a wide stone roof,
// a fire box with a warm window, a post and a stepped base. It lights up near
// the top of the arena after a boss falls; the glow is added by the game scene.
const SHRINE_PIXELS = [
  '0000001111000000',
  '0000012222100000',
  '0000013223100000',
  '0000113333110000',
  '0001123333211000',
  '0001223333221000',
  '0011223333221100',
  '0112233443322110',
  '1122334444332211',
  '0111111111111110',
  '0000112222110000',
  '0000126556210000',
  '0000127557210000',
  '0000126556210000',
  '0000112222110000',
  '0011223333221100',
  '0001122222211000',
  '0000012222100000',
  '0000013223100000',
  '0000013223100000',
  '0000012222100000',
  '0011223333221100',
  '0112223333222110',
  '0011112222111100'
];

const SHRINE_PALETTE = [
  null,
  0x1c1a17,
  0x514c41,
  0x726c5c,
  0x938c78,
  0xffb648,
  0xffe28a,
  0xff8a3a
];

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
  // 卷轴卡框: the whole frame picture baked into the wide scroll card.
  bakeFrame(scene, 'shop-frame', 'bench-scroll', 360, 132, 16, 16, 14, 12, 8, 8, 8, 6);
  // 石灯笼: the shrine lantern after a boss fall.
  renderPixelArt(scene, 'shrine-lantern', SHRINE_PIXELS, SHRINE_PALETTE, 3);
}

/// 九宫格: bakes the frame picture `srcKey` into `dstKey` at w×h. Its four
/// corners keep their own pixels (cut at ssl/ssr/sst/ssb and drawn into
/// sl/sr/st/sb), the edges stretch along one axis and the middle stretches
/// both ways — so the frame keeps its wooden border at any card shape.
function bakeFrame(scene, srcKey, dstKey, w, h, sl, sr, st, sb, ssl, ssr, sst, ssb) {
  if (scene.textures.exists(dstKey) || !scene.textures.exists(srcKey)) return;

  const img = scene.textures.get(srcKey).getSourceImage();
  if (!img || !img.width) return;

  const sw = img.width;
  const sh = img.height;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.imageSmoothingEnabled = false;
  const sx = [0, ssl, sw - ssr, sw];
  const sy = [0, sst, sh - ssb, sh];
  const dx = [0, sl, w - sr, w];
  const dy = [0, st, h - sb, h];

  for (let j = 0; j < 3; j++) {
    for (let i = 0; i < 3; i++) {
      const cw = sx[i + 1] - sx[i];
      const ch = sy[j + 1] - sy[j];
      const dw = dx[i + 1] - dx[i];
      const dh = dy[j + 1] - dy[j];
      if (cw <= 0 || ch <= 0 || dw <= 0 || dh <= 0) continue;
      ctx.drawImage(img, sx[i], sy[j], cw, ch, dx[i], dy[j], dw, dh);
    }
  }

  scene.textures.addCanvas(dstKey, canvas);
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
    // 特效贴地: a one-shot effect plays just above the enemies and under the
    // hero, so a busy blast never paints over the fight itself.
    .setDepth(5)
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
