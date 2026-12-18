// The run itself: a walled arena that fills the panel, waves of monsters walking
// in from the edges, an auto-aiming weapon, XP gems and upgrades. The bottom band
// is reserved for the touch controls so nothing is ever drawn over the arena.

import { computeLayout, hudGeometry } from '../ui/layout.js';
import { COLORS, FONT } from '../ui/style.js';
import { makeButton, addItemIcon } from '../ui/widgets.js';
import { rollCards, UPGRADE_BY_KEY } from '../game/upgrades.js';
import {
  rollShopItems,
  SHOP_REFRESH_COST,
  ITEM_SLOTS,
  WEAPON_OFFERS
} from '../game/shop.js';
import {
  ITEM_POOL,
  ITEM_BY_KEY,
  activeCooldown,
  frogInterval,
  teapotInterval,
  refreshDiscount,
  shopDiscount,
  propRegrowChance,
  propRegrowDelay,
  fruitDropChance
} from '../game/passives.js';
import {
  Sfx,
  setMusicTrack,
  setMusicWave,
  duckMusic,
  panFor
} from '../game/audio.js';
import {
  ELEMENTS,
  summonElement,
  frostSpeed,
  burnDuration,
  poisonMaxStacks,
  poisonAmp
} from '../game/elements.js';
import { beginDaily, endDaily, recordDaily, rand } from '../game/daily.js';
import { equippedCharacterSkinSheet } from '../game/meta.js';
import { xpForLevel, coinBudgetForWave } from '../game/loot.js';
import { rarityColor, rarityFor } from '../game/rarities.js';
import { nextRarity, mergeCost, rollChestRarity, weaponLevel, weaponName } from '../game/rarities.js';
import { recordAchievement } from '../game/achievements.js';
import {
  metaBonuses,
  metaCharacterUnlocked,
  activeSkinTint,
  wornAccessories,
  shardsForRun,
  addShards
} from '../game/meta.js';
import { markDiscovered } from '../game/bestiary.js';
import {
  WEAPONS,
  WEAPON_SLOTS,
  weaponStats,
  weaponDef,
  evolvedWeapon
} from '../game/weapons.js';
import { getCharacter } from '../game/characters.js';
import {
  loadProgress,
  recordWave,
  recordRun,
  recordClear,
  isUnlocked
} from '../game/progress.js';
import { difficultyFor } from '../game/difficulty.js';
import { TEXT_RESOLUTION, sharpenText } from '../ui/text.js';
import {
  ENEMY_TYPES,
  bossForWave,
  recallBossForWave,
  pickEnemyType,
  waveDuration,
  waveScaling,
  waveSpawnPlan,
  bossSpawnPlan,
  isBossWave,
  isEndlessWave,
  ENDLESS_FROM
} from '../game/enemies.js';
import { schoolTiers } from '../game/schools.js';
import {
  worldSize,
  buildVillage,
  paintVillage,
  buildDestructibles,
  BREAKABLE_TYPES
} from '../game/village.js';
import { haptic } from '../haptics.js';
import { playWalk, playFx } from '../art/textures.js';
import { DPR, applyCameraZoom, viewSize } from '../ui/view.js';

const BLINK_COOLDOWN = 4000;
const BLINK_INVULN = 900;
// 虚拟摇杆: the ring the thumb steers across, in CSS pixels.
const JOY_RADIUS = 52;
// 连杀赏金: a chain closes after three seconds without a kill.
const COMBO_WINDOW = 3000;
// 体型: every sprite on the field is drawn at this share of its 48px frame, so
// the hero stops filling the arena and a crowd still reads as a crowd.
const ART_SCALE = 0.72;

// 武器命中特效: the sheets a weapon's hits leave, picked from the FX library
// and loaded by textures.js. The element a shot carries still lays its own mark
// (burn → 火焰, frost → 冰晶+雪花, poison → 藤蔓), so the same element reads
// the same wherever it came from; the list here is the gun's own signature.
const WEAPON_HIT_FX = {
  blaster: ['fx-spark'],
  smg: ['fx-spark'],
  shotgun: ['fx-cut'],
  piercer: ['fx-cut'],
  sniper: ['fx-ice', 'fx-flake'],
  laser: ['fx-ice', 'fx-spark'],
  rocket: ['fx-explosion', 'fx-smoke-circle'],
  frost: ['fx-ice', 'fx-flake'],
  venom: ['fx-plant'],
  disc: ['fx-slash'],
  pan: ['fx-cut'],
  knife: ['fx-slash'],
  cactus: ['fx-plant'],
  staff: ['fx-thunder'],
  mushroom: ['fx-plant'],
  void: ['fx-thunder', 'fx-explosion'],
  plasma: ['fx-ice', 'fx-spark'],
  rail: ['fx-thunder', 'fx-cut'],
  storm: ['fx-explosion', 'fx-smoke-circle', 'fx-thunder'],
  plane: ['fx-explosion', 'fx-smoke-circle'],
  turret: ['fx-spark']
};

// 枪口特效: the sheet each gun spits from its muzzle, so no two guns open a
// shot the same way.
const WEAPON_MUZZLE_FX = {
  blaster: ['fx-spark', 0.8],
  smg: ['fx-spark', 0.6],
  shotgun: ['fx-cut', 0.9],
  piercer: ['fx-spark', 0.9],
  sniper: ['fx-spark', 1.1],
  laser: ['fx-spark', 1.0],
  rocket: ['fx-flam', 1.0],
  frost: ['fx-ice', 0.8],
  venom: ['fx-plant', 0.9],
  disc: ['fx-slash', 0.9],
  pan: ['fx-slash', 1.4],
  knife: ['fx-spark', 0.7],
  cactus: ['fx-rock', 1.0],
  staff: ['fx-thunder', 1.0],
  mushroom: ['fx-plant', 0.9],
  void: ['fx-thunder', 1.1],
  plasma: ['fx-spark', 1.1],
  rail: ['fx-thunder', 1.2],
  storm: ['fx-flam', 1.2],
  plane: ['fx-spark', 0.8],
  turret: ['fx-spark', 0.6]
};

export class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  init(data) {
    // 每日挑战: the day this run belongs to, or null for an ordinary run.
    this.dailyDate = data && data.daily ? data.daily : null;
    // 初始武器: the starter picked before the run; its school pulls the shop.
    this.starterKey = data && data.starterKey ? data.starterKey : 'blaster';
  }

  create() {
    applyCameraZoom(this);

    // 顿帧: the hit-stop pauses the physics world, and a death that lands inside
    // that pause leaves it paused through the summary. A restart would then come
    // back to a world that never steps — nothing moves and nothing can be shot.
    if (this.physics && this.physics.world && this.physics.world.isPaused) {
      this.physics.world.resume();
    }

    // A daily run seeds its shelf, its cards and its horde from the day and
    // keeps the day's rule for the whole run; an ordinary run clears both.
    this.dailyRule = null;
    if (this.dailyDate) this.dailyRule = beginDaily(this.dailyDate);
    else endDaily();
    this.layout = computeLayout(
      viewSize(this).width,
      viewSize(this).height
    );

    // 扩大场地: the village is three screens wide and three screens tall.
    const view = viewSize(this);
    this.world = worldSize(view.width, view.height);
    this.worldSeed = 20261215;
    this.village = null;
    this.mapImage = null;
    this.blockers = null;
    // 可破坏物: the breakables' static bodies live for the whole run, refilled
    // with fresh props at every wave.
    this.breakables = null;
    this.breakableShadows = [];

    const saved = loadProgress();
    this.character = getCharacter(saved.character);
    // 解锁校验: a saved pick that is not actually unlocked — an old save, a wiped
    // archive, a hero bought with star dust and then lost — falls back to the
    // first character instead of handing out a hero the player never earned.
    if (
      !isUnlocked(saved, this.character) &&
      !metaCharacterUnlocked(this.character.key)
    ) {
      this.character = getCharacter('spud');
    }
    // 初始武器: the starter's school is the one the shop shelf leans towards.
    if (!WEAPONS[this.starterKey]) this.starterKey = 'blaster';
    this.starterSchool = WEAPONS[this.starterKey].school || null;

    // 装扮: the hero's body wears the outfit equipped in the character screen,
    // walk cycle included; the classic look when nothing is equipped.
    this.bodyTexture = equippedCharacterSkinSheet(this.character.key) || this.character.texture;

    this.difficulty = difficultyFor(saved.difficulty);

    // Permanent perks bought with star dust apply from the first second.
    this.meta = metaBonuses();

    this.dead = [];
    this.pickups = [];
    // 弹道: the fading afterimages every shot trails behind it, and their cap.
    this.liveTrails = 0;
    // 特效: one-shot effect sheets alive right now (textures.js caps them),
    // the floating damage numbers, the aura under the player, and the hit-stop
    // clock that holds the fight still for a blink on a heavy hit.
    this.liveFx = 0;
    this.liveNumbers = 0;
    // 击杀粒子: sparks alive on screen. The count is capped, so it has to start
    // from zero on every run — a restart that kept the last run's figure could
    // leave the cap full and silence every burst for the whole game.
    this.liveBursts = 0;
    this.auraFx = null;
    this.hitStopUntil = 0;
    this.physicsPaused = false;
    this.cooldowns = [];
    this.pending = [];
    // Level-ups are banked while the wave runs and handed out once it is over,
    // so a card never stops a fight halfway through.
    this.levelsQueued = 0;
    this.pendingWaveStart = false;
    this.shopItems = [];
    this.pendingBuff = null;
    this.activeBuff = null;
    this.shopOpen = false;
    this.choiceOpen = false;
    // Set while the level-up cards of a finished wave are handed out; the shop
    // opens once the last one is picked.
    this.shopAfterLevels = false;
    // A boss wave ends in a chest ceremony before the settlement begins.
    this.chestPhase = false;
    this.chestButton = null;
    // 石灯笼神龛: the lantern a boss leaves behind for its blessing.
    this.shrine = null;
    this.shrineChoice = null;
    // 通关结算: wave 20 opens the victory summary instead of the shop, and
    // the way on from there is the endless mode.
    this.victoryOpen = false;
    // How the current wave spawns: the full plan, the halved one of a boss
    // wave, or the last one used — so a tick always reads the same numbers.
    this.wavePlan = null;
    // 巨型史莱姆: how many small slimes from a split are still standing.
    this.slimeAdds = 0;
    // 章鱼墨汁: how long the player's feet stay stuck in ink.
    this.inkUntil = 0;
    // 冰霜巨人: a shard or an ice patch slows the hero's feet.
    this.frostSlowUntil = 0;
    // The dev switch: two tiny test buttons in the corner, off by default.
    this.cheatMode = false;
    this.cheatItems = [];
    // 连杀赏金: how many kills in a row, when the window closes, and when the
    // last milestone burst (twenty and fifty) went off.
    this.combo = 0;
    this.comboUntil = 0;
    this.comboBurstAt = 0;
    this.weaponChoice = null;
    this.pausedByUser = false;
    this.running = true;
    this.waveEnding = false;
    this.bossFight = false;
    this.boss = null;
    // Invulnerability is a countdown in seconds, not a comparison against the
    // scene clock: a stalled or jumped clock can then never park the player in
    // permanent immunity.
    this.invulnLeft = 0;
    this.lastHurtAt = 0;
    this.dashReadyAt = 0;
    // The wave-five boss coming back as a big elite, and the lasers of the eye.
    this.recallTimer = null;
    this.bossLasers = [];
    this.chargeTelegraph = null;
    this.blinkReadyAt = 0;
    this.hapticAt = 0;
    // 雷电流 4 件: when the next thunderbolt falls.
    this.thunderAt = 0;
    this.facing = 0;

    // 濒死怜悯掉率: one mercy heart starts this cooldown, and the HUD watches
    // `mercyGlowAt` to flare its red rim at the same moment.
    this.mercyUntil = 0;
    this.mercyGlowAt = 0;

    this.joyDir = new Phaser.Math.Vector2(0, 0);
    // Where the drag started: plain numbers, so the per-frame steering never
    // allocates anything.
    this.joyOriginX = 0;
    this.joyOriginY = 0;
    this.joyPointer = null;
    this.lastDir = new Phaser.Math.Vector2(1, 0);
    this.dashDir = new Phaser.Math.Vector2(1, 0);

    this.state = {
      hp: this.character.hp + this.meta.health,
      maxHp: this.character.hp + this.meta.health,
      speed: this.character.speed * this.meta.speed,
      damage: this.character.damage * this.meta.damage,
      fireInterval: this.character.fireInterval,
      projectiles: 1,
      weapons: [{ key: this.starterKey, level: 1, rarity: 'common' }],
      range: 300,
      bulletSpeed: 480,
      pickupRadius: 95,
      regen: 0,
      armor: 0,
      lifesteal: 0,
      critChance: 0,
      critMult: 2,
      dodge: 0,
      luck: 0,
      pierceBonus: 0,
      slowOnHit: 0,
      outRegen: 0,
      level: 1,
      xp: 0,
      xpNext: 22,
      wave: 1,
      waveLeft: 0,
      kills: 0,
      coins: 0,
      // 生锈的硬币 locks the purse and doubles every drop; both stay neutral
      // until the trinket is bought.
      coinCap: Number.POSITIVE_INFINITY,
      coinMult: 1,
      // 流派核心: how fast summons fire, whether shots bounce or grow, and the
      // low-health and coin-fed damage rules. Neutral until an item is bought.
      minionRate: 1,
      bounceShots: 0,
      giantShots: 0,
      berserk: 0,
      thorncoat: 0,
      greedyBonus: 0,
      // Item bonuses: per-style weapon damage, per-gun synergy, padding on
      // splash radius, a bonus against slowed enemies and the kill explosion.
      styleBonus: { bullet: 1, energy: 1, explosive: 1, blade: 1 },
      weaponSynergy: 0,
      splashBonus: 0,
      slowBonus: 0,
      // 元素改写: items that repaint a whole weapon style with another element,
      // keyed by style ('bullet', 'energy', 'explosive', 'blade').
      elementOverride: {},
      chainKill: 0,
      // 流派: the bond tier of each school, refilled every frame.
      schoolTiers: {},
      // 新物品: the switches the sixteen new trinkets write.
      burnDuration: 0,
      fireWeaponBonus: 1,
      frostSlowBonus: 1,
      thunderChain: 0,
      rockBonus: 1,
      plantRange: 1,
      mirrorChance: 0,
      cooldownMult: 1,
      chestBonus: 1,
      waveCoins: 0,
      waveHeal: 0,
      enemySlow: 1,
      coinBonus: 1,
      poisonBonus: 1,
      // 园艺手册: copies owned; raises the grass regrow rate and the share of
      // breakables that drop a healing fruit.
      gardenManual: 0,
      runTime: 0
    };
    // The starting stats before any card or item touches them. Selling an item
    // rebuilds the run's numbers from this snapshot.
    this.baseRun = {
      hp: this.state.hp,
      maxHp: this.state.maxHp,
      speed: this.state.speed,
      damage: this.state.damage,
      fireInterval: this.state.fireInterval,
      range: this.state.range,
      bulletSpeed: this.state.bulletSpeed,
      pickupRadius: this.state.pickupRadius
    };

    this.stacks = {};
    // Every level card taken, in order with its rolled value, so the run's
    // stats can be rebuilt exactly when an item is sold.
    this.cardHistory = [];

    // Everything bought in the shop, passive and active, keyed by item and
    // holding a stack count. The two charge figures are the frog's and the
    // teapot's own clocks; activeTimers holds each gadget's recharge.
    this.items = {};
    this.frogCharge = 0;
    this.teapotCharge = 0;
    this.activeTimers = {};
    this.mines = [];
    this.turrets = [];
    this.companions = [];
    this.poisonPools = [];
    // 冰面: the frozen patches a raging frost giant leaves behind its step.
    this.icePatches = [];
    this.cactuses = [];
    this.boomerangs = [];
    this.blackholes = [];

    // The starting numbers, so runaway stacking can be clamped against them.
    this.baseStats = {
      fireInterval: this.state.fireInterval,
      speed: this.state.speed,
      damage: this.state.damage,
      range: this.state.range
    };

    // The character's exclusive skill, plus the little gifts 随遇而安 hands out
    // along the way. `baseRun` above is the pre-skill snapshot, so selling an
    // item rebuilds the run from these and applies the skill on top again.
    this.skillBonuses = [];
    this.damageTakenMult =
      this.character.skill && this.character.skill.key === 'phase' ? 2 : 1;
    this.chargedShot = false;
    this.runDist = 0;
    this.idleTime = 0;
    this.tempo = 1;
    this.isMoving = false;
    this.applyCharacterStats(this.state);

    this.cameras.main.setBackgroundColor(0x6b4f30);

    // 屏幕固定: scrollFactor 0 pins every HUD piece to the screen. With a camera
    // zoom (the device pixel ratio) Phaser renders and hit-tests scroll-free
    // objects shifted by half the view times (DPR-1), so each piece is set at
    // that constant offset on top of its plain CSS coordinates.
    const hudPadX = (view.width * (DPR - 1)) / 2;
    const hudPadY = (view.height * (DPR - 1)) / 2;
    this.hudPadX = hudPadX;
    this.hudPadY = hudPadY;
    this.hudLayer = null;
    this.hudObjects = [];
    // 左栏与右上角去掉: the weapon and trinket chips and the minimap are no
    // longer drawn on the battle screen; only the off-screen drop arrows stay.
    this.slotIcons = [];
    this.itemIcons = [];
    this.slotPositions = [];
    this.itemPositions = {};
    this.arrowGfx = this.add.graphics().setDepth(24);
    this.adoptHud([this.arrowGfx]);

    this.buildWorld();
    this.buildPlayer();
    this.setupCamera();
    this.buildAccessories();
    this.buildGroups();
    this.buildControls();
    this.buildTopBar();
    this.adoptHud([...this.topBarItems, this.dashGfx, this.dashRing, this.dashIcon]);
    // 初始武器: the starter is on the weapon bar from the first frame.
    this.drawWeaponSlots();
    this.drawItemBar();

    this.startWave(1);
    this.scene.launch('Hud');
    this.cameras.main.fadeIn(320, 107, 79, 48);

    // One reminder of what makes this character different, then out of the way.
    if (this.character.skill) {
      this.time.delayedCall(520, () => {
        if (!this.running) return;
        this.notify(
          `${this.character.name} · ${this.character.skill.name}`,
          this.layout.width / 2,
          this.layout.height * 0.3
        );
      });
    }

    sharpenText(this);

    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', this.onShutdown, this);
  }

  onShutdown() {
    this.scale.off('resize', this.onResize, this);
    endDaily();
    this.input.off('pointerdown', this.onPointerDown, this);
    this.input.off('pointerup', this.onPointerUp, this);
    this.input.off('pointerupoutside', this.onPointerUp, this);
    this.clearCheatButtons();
    this.clearRecalledBoss();
    this.clearBossLasers();
    if (this.spawnTimer) {
      this.spawnTimer.remove();
      this.spawnTimer = null;
    }
  }

  // ---------------------------------------------------------------- arena

  buildWorld() {
    const W = this.world;

    this.rebuildMap();
    this.physics.world.setBounds(0, 0, W.width, W.height);

    // The HUD strip is a screen overlay, so its height is kept only as a
    // measure for the camera-fixed pieces (banner, arrows, minimap).
    const hud = hudGeometry(this.layout);
    this.safeTop = hud.safeTop;

    // The floor and the border are painted into the map now; these stand-ins
    // only absorb the resize pass's old calls.
    this.floor = { setSize() {} };
    this.border = new Proxy({}, { get: () => () => {} });
  }

  /// Pins a HUD object to the screen with scrollFactor 0 and moves it onto the
  /// zoom offset, keeping its own CSS coordinates. Called for every HUD piece as
  /// it is created; it is pinned only once.
  adoptHud(list) {
    const padX = this.hudPadX || 0;
    const padY = this.hudPadY || 0;
    // 回收: 每次重建顶栏或 HUD 图形都会生成新对象，旧的已经销毁，但还留在这个
    // 数组里。不清理的话，每转一次屏、每波重建都往里加，数组只增不减。
    if (this.hudObjects.length > 0) {
      this.hudObjects = this.hudObjects.filter((obj) => obj && obj.active);
    }
    for (const obj of list) {
      if (!obj) continue;
      if (obj.getData && obj.getData('hudPinned')) continue;
      if (obj.setScrollFactor) obj.setScrollFactor(0);
      if (obj.setData) obj.setData('hudPinned', 1);
      if (obj.setData) obj.setData('hudBaseX', obj.x);
      if (obj.setData) obj.setData('hudBaseY', obj.y);
      obj.x = (obj.x || 0) + padX;
      obj.y = (obj.y || 0) + padY;
      if (this.hudObjects.indexOf(obj) === -1) this.hudObjects.push(obj);
    }
  }

  /// 预渲染: the ground is painted once into a canvas texture (one quiet
  /// earth-green with faint speckle) and laid as one image; the props are whole
  /// pictures placed on top — nothing is redrawn per frame.
  rebuildMap() {
    const W = this.world;
    if (this.mapImage) {
      this.mapImage.destroy();
      this.mapImage = null;
    }
    if (this.props) {
      for (const prop of this.props) {
        if (prop && prop.active) prop.destroy();
      }
    }
    this.props = [];
    if (this.textures.exists('arena-ground')) this.textures.remove('arena-ground');

    this.village = buildVillage(W.width, W.height, this.worldSeed);

    const canvas = document.createElement('canvas');
    canvas.width = W.width;
    canvas.height = W.height;
    paintVillage(canvas, this.village);
    this.textures.addCanvas('arena-ground', canvas);
    this.mapImage = this.add
      .image(0, 0, 'arena-ground')
      .setOrigin(0, 0)
      .setDepth(-20);

    // 道具: whole pictures, each set down as it is, with a soft shadow.
    for (const item of this.village.props) {
      const texture = this.textures.exists(item.key) ? item.key : null;
      if (!texture) continue;
      const shadow = this.add
        .ellipse(item.x, item.y + 8, 48 * item.scale * 0.55, 16 * item.scale * 0.55, 0x000000, 0.22)
        .setDepth(1);
      const sprite = this.add
        .image(item.x, item.y, texture)
        .setDepth(3)
        .setScale(item.scale);
      if (item.dir < 0 && texture === 'map-house') sprite.setFlipX(true);
      this.tweens.add({
        targets: sprite,
        y: item.y - 3,
        duration: 1800 + Math.random() * 700,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut'
      });
      this.props.push(sprite, shadow);
    }
  }

  /// 镜头: the camera follows the hero across the whole village and never shows
  /// what lies outside it.
  setupCamera() {
    const cam = this.cameras.main;
    const W = this.world;
    cam.setBounds(0, 0, W.width, W.height);
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.centerOn(this.player.x, this.player.y);
  }

  /// 障碍物: houses, bamboo, the pond and the fences become static bodies, so
  /// the hero, the horde and the shots all stop at them.
  buildBlockers() {
    if (this.blockers) {
      this.blockers.clear(true, true);
    } else {
      this.blockers = this.physics.add.staticGroup();
      this.physics.add.collider(this.player, this.blockers);
      this.physics.add.collider(this.enemies, this.blockers);
      this.physics.add.overlap(
        this.bullets,
        this.blockers,
        this.onBulletBlock,
        undefined,
        this
      );
    }
    if (!this.village) return;

    for (const o of this.village.obstacles) {
      const zone = this.add.zone(o.x, o.y, o.w, o.h);
      this.physics.add.existing(zone, true);
      this.blockers.add(zone);
    }
  }

  onBulletBlock(bullet) {
    if (!bullet || !bullet.active || bullet === this.player) return;
    this.spawnBurst(bullet.x, bullet.y, bullet.getData('color') || 0xfff3d6, 3);
    this.kill(bullet);
  }

  // ------------------------------------------------------------ breakables

  /// 可破坏物: a tree or a clay pot is set out now and then for the wave, off
  /// the middle of the fight, never more than three on the map. They have no
  /// body the hero or the horde collides with — only the hero's shots hit
  /// them, and a broken one leaves coins or, often, a healing fruit.
  refillDestructibles(wave = 1) {
    if (!this.breakableShadows) this.breakableShadows = [];
    for (const shadow of this.breakableShadows) {
      if (shadow && shadow.active) shadow.destroy();
    }
    this.breakableShadows = [];

    if (!this.breakables) {
      this.breakables = this.physics.add.staticGroup();
      this.physics.add.overlap(
        this.bullets,
        this.breakables,
        this.onBulletBreakable,
        undefined,
        this
      );
    } else {
      this.breakables.clear(true, true);
    }
    if (!this.village) return;

    const W = this.world;
    const list = buildDestructibles(
      W.width,
      W.height,
      this.worldSeed,
      wave,
      this.village.obstacles,
      this.state.gardenManual || 0
    );

    for (const def of list) this.addBreakable(def);
  }

  /// One breakable on the ground: its picture, its static body and the soft
  /// shadow that lifts the picture off the dirt. The shadow is kept in its own
  /// list so a refill takes the old shadows away with the props.
  addBreakable(def) {
    if (!this.breakables || !this.textures.exists(def.key)) return null;

    const prop = this.breakables.create(def.x, def.y, def.key);
    prop.setDepth(3);
    prop.setScale(def.scale);
    prop.refreshBody();
    prop.setData('btype', def.type);
    const shadow = this.add
      .ellipse(
        def.x,
        def.y + def.radius * 0.55,
        def.radius * 2.4,
        def.radius * 0.85,
        0x000000,
        0.24
      )
      .setDepth(1);
    prop.setData('shadow', shadow);
    this.breakableShadows.push(shadow);
    return prop;
  }

  onBulletBreakable(bullet, prop) {
    if (!bullet || !bullet.active) return;
    if (!prop || !prop.active || !prop.getData) return;
    if (prop.getData('broken')) return;

    prop.setData('broken', true);
    this.breakDestructible(prop);
  }

  /// Breaking one: a puff of dust, a coin or two and, often, a healing fruit.
  /// A broken tree or pot may grow back where it stood while the wave runs —
  /// more often and sooner with each 园艺手册 — but the map never holds more
  /// than three. The shot flies on through the debris.
  breakDestructible(prop) {
    const x = prop.x;
    const y = prop.y;
    const type = prop.getData('btype') || 'pot';
    const shadow = prop.getData('shadow');
    if (shadow && shadow.destroy) shadow.destroy();
    prop.setData('shadow', null);

    const dust = type === 'tree' ? 0x8fae6a : 0xc9a086;
    this.spawnBurst(x, y, dust, 5);
    playFx(this, x, y, 'fx-smoke', 0.55);
    haptic('tick');
    Sfx.kill(panFor(x, this.layout.width));

    // 金币: one coin, sometimes a second beside it.
    this.dropCoin(x, y, 6, 1);
    if (Math.random() < 0.35) this.dropCoin(x, y, 9, 1);

    const manual = this.state.gardenManual || 0;
    // 水果: often a healing fruit; 园艺手册 lifts the odds.
    if (Math.random() < fruitDropChance(manual)) this.dropFruit(x, y);

    // 刷新: a broken tree or pot can come back where it stood after a few
    // seconds, more often and sooner with each 园艺手册 — never past the
    // three the map keeps.
    const wave = this.state.wave;
    if (Math.random() < propRegrowChance(manual)) {
      this.time.delayedCall(propRegrowDelay(manual), () => {
        if (!this.running || !this.state || this.state.wave !== wave) return;
        if (this.breakableCount() >= 3) return;
        this.regrowProp(type, x, y);
      });
    }

    if (this.breakables) this.breakables.remove(prop, true, true);
    else if (prop.destroy) prop.destroy();
  }

  /// How many breakables stand on the map right now.
  breakableCount() {
    if (!this.breakables) return 0;
    let count = 0;
    for (const prop of this.breakables.getChildren()) {
      if (prop && prop.active) count += 1;
    }
    return count;
  }

  /// 可破坏物长回: a fresh tree or pot, its shadow and its hit box, at the
  /// spot the old one was broken on.
  regrowProp(type, x, y) {
    const def = BREAKABLE_TYPES[type];
    if (!def || !this.breakables || !this.textures.exists(def.key)) return;
    if (this.isBlocked(x, y, def.radius)) return;

    this.addBreakable({
      type,
      key: def.key,
      x,
      y,
      scale: def.scale,
      radius: def.radius
    });
    playFx(this, x, y, 'fx-particle-leaf', 1.1);
  }

  /// 水果: the item-library orange on the floor, healing when picked up.
  dropFruit(x, y) {
    const value = Math.round(this.state.maxHp * 0.06) + 4;
    this.dropPickup('pick-fruit', 'fruit', value, x, y, 8);
  }

  /// 小宝箱: a breakable's rare drop, drawn small and blinking until it is
  /// stepped on, then paying out coins, a heal or a short buff.
  dropSmallChest(x, y) {
    const pickup = this.add
      .image(x, y, this.textures.exists('pick-chest') ? 'pick-chest' : 'pick-coin')
      .setDepth(3)
      .setScale(1.15);
    playFx(this, x, y, 'fx-spark', 1.1);

    pickup.setData('kind', 'smallchest');
    pickup.setData('value', 0);

    this.tweens.add({
      targets: pickup,
      scale: 1.4,
      duration: 650,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });
    this.pickups.push(pickup);
  }

  /// 小宝箱的奖励: coins, a heal or a short-lived buff, rolled as it opens.
  openSmallChest(pickup) {
    const x = pickup.x;
    const y = pickup.y;
    pickup.destroy();

    this.spawnBurst(x, y, 0xffd166, 10);
    playFx(this, x, y, 'fx-circle', 1.5);
    haptic('level_up');
    Sfx.lootDing();

    const roll = Math.random();
    if (roll < 0.4) {
      const coins = 12 + 4 * (this.state.wave || 1);
      const gained = this.addCoins(coins);
      this.notify(`+${gained} 金币`, x, y - 10);
      Sfx.coin(panFor(x, this.layout.width));
    } else if (roll < 0.72) {
      const heal = Math.round(this.state.maxHp * 0.2) + 8;
      this.healNow(heal);
      this.notify(`回复体力 +${heal}`, x, y - 10);
    } else {
      const buffs = [
        { key: 'damage', name: '伤害', mult: 1.3 },
        { key: 'firerate', name: '攻速', mult: 1.25 },
        { key: 'speed', name: '移速', mult: 1.2 }
      ];
      const buff = buffs[Math.floor(Math.random() * buffs.length)];
      this.grantTempBuff(buff, 8000);
      this.notify(
        `临时增益：${buff.name} +${Math.round((buff.mult - 1) * 100)}%`,
        x,
        y - 10
      );
    }
  }

  /// 临时增益: a small chest's buff that fades out on its own after a while.
  grantTempBuff(buff, ms) {
    const s = this.state;
    if (!s || !buff) return;

    if (buff.key === 'damage') s.damage *= buff.mult;
    else if (buff.key === 'firerate') s.fireInterval = Math.max(60, s.fireInterval / buff.mult);
    else if (buff.key === 'speed') s.speed *= buff.mult;

    this.time.delayedCall(ms, () => {
      const now = this.state;
      if (!now) return;
      if (buff.key === 'damage') now.damage /= buff.mult;
      else if (buff.key === 'firerate') now.fireInterval *= buff.mult;
      else if (buff.key === 'speed') now.speed /= buff.mult;
      this.clampPlayerStats();
    });
  }

  /// Whether a point with a given radius falls inside any obstacle.
  isBlocked(x, y, radius = 12) {
    const W = this.world;
    if (x < 20 + radius || y < 20 + radius) return true;
    if (x > W.width - 20 - radius || y > W.height - 20 - radius) return true;
    if (!this.village) return false;
    for (const o of this.village.obstacles) {
      if (
        Math.abs(x - o.x) < o.w / 2 + radius &&
        Math.abs(y - o.y) < o.h / 2 + radius
      ) {
        return true;
      }
    }
    return false;
  }

  /// 刷怪: a point just outside what the camera shows, inside the village and
  /// clear of every obstacle, so the horde walks in from off screen.
  spawnPoint(radius = 12) {
    const W = this.world;
    const view = this.viewRect();
    const cx = view.x + view.w / 2;
    const cy = view.y + view.h / 2;
    const hw = view.w / 2 + 34;
    const hh = view.h / 2 + 34;

    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      const tx = Math.abs(ca) > 0.001 ? hw / Math.abs(ca) : 1e6;
      const ty = Math.abs(sa) > 0.001 ? hh / Math.abs(sa) : 1e6;
      const d = Math.min(tx, ty) + Math.random() * 90;
      const x = Phaser.Math.Clamp(cx + ca * d, 24 + radius, W.width - 24 - radius);
      const y = Phaser.Math.Clamp(cy + sa * d, 24 + radius, W.height - 24 - radius);
      const onScreen =
        x > view.x - 16 &&
        x < view.x + view.w + 16 &&
        y > view.y - 16 &&
        y < view.y + view.h + 16;
      if (onScreen) continue;
      if (this.isBlocked(x, y, radius)) continue;
      return { x, y };
    }

    const x = Phaser.Math.Clamp(
      cx + (Math.random() < 0.5 ? -1 : 1) * (hw + 50),
      28,
      W.width - 28
    );
    const y = Phaser.Math.Clamp(
      cy + (Math.random() < 0.5 ? -1 : 1) * (hh + 50),
      28,
      W.height - 28
    );
    return { x, y };
  }

  /// What the camera is showing, in world units. The camera's own worldView
  /// already accounts for its zoom, so the HUD layer and the spawn ring use it.
  viewRect() {
    const W = this.world;
    const view = viewSize(this);
    const cam = this.cameras.main;
    const wv = cam.worldView;
    const x = Phaser.Math.Clamp(
      wv ? wv.x : cam.scrollX,
      0,
      Math.max(0, W.width - view.width)
    );
    const y = Phaser.Math.Clamp(
      wv ? wv.y : cam.scrollY,
      0,
      Math.max(0, W.height - view.height)
    );
    return { x, y, w: view.width, h: view.height };
  }

  /// The arena's quiet atmosphere: the village itself carries the mood now.
  buildAmbiance() {
    // The grass village and its houses carry the mood now; no neon overlay.
  }

  drawBorder() {
    const field = this.layout.field;
    const g = this.border;
    g.clear();

    g.lineStyle(5, 0x7a4a21, 0.8);
    g.strokeRect(6, 6, field.width - 12, field.height - 12);

    g.lineStyle(2, 0xa06a35, 0.7);
    g.strokeRect(9, 9, field.width - 18, field.height - 18);

    // Corner brackets give the arena a cage feel.
    const len = Math.min(24, field.width * 0.08);
    const w = field.width;
    const h = field.height;
    g.lineStyle(3, 0xc8402a, 0.65);
    g.beginPath();
    g.moveTo(11, 11 + len);
    g.lineTo(11, 11);
    g.lineTo(11 + len, 11);
    g.moveTo(w - 11 - len, 11);
    g.lineTo(w - 11, 11);
    g.lineTo(w - 11, 11 + len);
    g.moveTo(11, h - 11 - len);
    g.lineTo(11, h - 11);
    g.lineTo(11 + len, h - 11);
    g.moveTo(w - 11 - len, h - 11);
    g.lineTo(w - 11, h - 11);
    g.lineTo(w - 11, h - 11 - len);
    g.strokePath();
  }

  buildPlayer() {
    const cx = this.world.width / 2;
    const cy = this.world.height / 2;

    this.shadow = this.add
      .ellipse(cx, cy + 11, 22, 9, 0x000000, 0.35)
      .setDepth(1);

    this.player = this.physics.add.sprite(
      cx,
      cy,
      this.bodyTexture
    );
    this.player.setDepth(12);
    // 体型: the hero is drawn at the shared cast scale, so the outfit drawn
    // over the sprite is scaled by the same amount to stay on the body.
    this.player.setScale(ART_SCALE);
    // The hero texture is 48x48; a 30px square body sits centred inside it.
    this.player.body.setSize(30, 30, true);
    this.player.setCollideWorldBounds(true);

    // A bought tint is worn for the whole run.
    this.skinTint = activeSkinTint();
    if (this.skinTint) this.player.setTint(this.skinTint);
  }

  // ------------------------------------------------------------- entities

  /// The silly accessories bought with star dust, drawn as simple shapes on top
  /// of the hero: a hat, shades, a moustache, glowing eyes, tattoos and a halo
  /// under the feet. Read once at the start of the run.
  buildAccessories() {
    const worn = wornAccessories();
    if (worn.length === 0) return;
    const has = (key) => worn.indexOf(key) !== -1;

    const layer = this.add.container(this.player.x, this.player.y).setDepth(13);
    // The hat and the shades are drawn for the full 48px hero, so the whole
    // layer shrinks with the sprite and stays on the head.
    layer.setScale(ART_SCALE);
    const g = this.add.graphics();
    layer.add(g);

    if (has('tattoo')) {
      g.fillStyle(0xe8b34b, 0.85);
      g.fillRect(-7, 2, 2.5, 2.5);
      g.fillRect(5, -2, 2.5, 2.5);
      g.fillRect(-1, 7, 2.5, 2.5);
      g.fillStyle(0xe8b34b, 0.25);
      g.fillCircle(-6, 3, 5);
      g.fillCircle(6, -1, 4);
    }

    if (has('shades')) {
      g.fillStyle(0x04070c, 0.96);
      g.fillRoundedRect(-12, -10, 24, 7, 2);
      g.lineStyle(1, 0xc8402a, 0.6);
      g.lineBetween(-3, -6, 3, -6);
    }

    if (has('cybereyes')) {
      g.fillStyle(0xff2f4d, 0.25);
      g.fillCircle(-5, -7, 5);
      g.fillCircle(5, -7, 5);
      g.fillStyle(0xff2f4d, 1);
      g.fillCircle(-5, -7, 2.2);
      g.fillCircle(5, -7, 2.2);
    }

    if (has('mustache')) {
      g.fillStyle(0x4a2c18, 1);
      g.fillRoundedRect(-7, 3, 6, 3, 1);
      g.fillRoundedRect(1, 3, 6, 3, 1);
      g.fillTriangle(-6, 3, -10, 0, -6, 6);
      g.fillTriangle(6, 3, 10, 0, 6, 6);
    }

    if (has('tophat')) {
      g.fillStyle(0x0a0d12, 1);
      g.fillRect(-8, -28, 16, 12);
      g.fillRect(-13, -17, 26, 3);
      g.fillStyle(0xe8b34b, 0.9);
      g.fillRect(-8, -20, 16, 1.5);
    }

    this.accessoryLayer = layer;

    if (has('halo')) {
      const halo = this.add.graphics().setDepth(11);
      halo.lineStyle(4, 0xe8b34b, 0.3);
      halo.strokeEllipse(0, 0, 36, 15);
      halo.lineStyle(1.5, 0x9ffcff, 0.85);
      halo.strokeEllipse(0, 0, 32, 12);
      halo.setScale(ART_SCALE);
      halo.setPosition(this.player.x, this.player.y + 12);
      this.halo = halo;
      this.tweens.add({
        targets: halo,
        alpha: { from: 0.4, to: 1 },
        duration: 1200,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut'
      });
    }
  }

  buildGroups() {
    this.bullets = this.physics.add.group({ allowGravity: false });
    this.enemies = this.physics.add.group({ allowGravity: false });
    this.enemyShots = this.physics.add.group({ allowGravity: false });

    this.physics.add.collider(this.enemies, this.enemies);
    this.physics.add.overlap(
      this.bullets,
      this.enemies,
      this.onBulletHit,
      undefined,
      this
    );
    this.physics.add.overlap(
      this.enemies,
      this.player,
      this.onEnemyTouch,
      undefined,
      this
    );
    this.physics.add.overlap(
      this.enemyShots,
      this.player,
      this.onShotTouch,
      undefined,
      this
    );
    this.buildBlockers();
  }

  // ------------------------------------------------------------- controls

  buildControls() {
    // One control and one only: the flash button in the bottom-right corner.
    // It sits half-transparent so it never covers the fight, and comes solid
    // while a thumb is on it.
    this.dashGfx = this.add.graphics().setDepth(20);
    // The recharge ring lives on its own layer, so it stays readable while the
    // disc underneath is half-transparent.
    this.dashRing = this.add.graphics().setDepth(20);
    this.dashIcon = this.add
      .image(0, 0, 'icon-zap')
      .setDepth(20)
      .setTint(0xf5dfae);

    // 虚拟摇杆: its own overlay layer, above the fight and below the keys.
    this.joyGfx = this.add.graphics().setDepth(21).setScrollFactor(0);

    this.dashGfx.setScrollFactor(1);
    this.dashRing.setScrollFactor(1);
    this.dashIcon.setScrollFactor(1);
    this.buttonPressed = false;
    this.buttonPointer = null;

    this.slotPositions = [];

    this.drawFlashButton();
    this.drawJoystick();

    this.input.on('pointerdown', this.onPointerDown, this);
    this.input.on('pointerup', this.onPointerUp, this);
    this.input.on('pointerupoutside', this.onPointerUp, this);
  }

  /// 虚拟摇杆: a translucent disc appears where the thumb lands, the knob
  /// rides the finger while it steers, and both fade away on release. The
  /// heading itself is still the full 360° drag from updateMovement — this
  /// only paints what the thumb is doing.
  drawJoystick() {
    const g = this.joyGfx;
    if (!g) return;
    g.clear();

    const p = this.joyPointer;
    if (!p) return;

    const ox = this.joyOriginX;
    const oy = this.joyOriginY;
    const px = p.x / DPR;
    const py = p.y / DPR;
    const radius = JOY_RADIUS;

    // 底盘: two quiet fills and a hairline ring, never loud enough to hide
    // the fight underneath.
    g.fillStyle(0x0d1420, 0.3);
    g.fillCircle(ox, oy, radius);
    g.fillStyle(0x0d1420, 0.16);
    g.fillCircle(ox, oy, radius * 0.55);
    g.lineStyle(2, 0xf5dfae, 0.4);
    g.strokeCircle(ox, oy, radius);

    // 摇杆头: rides the finger, clamped to the ring's edge.
    const dx = px - ox;
    const dy = py - oy;
    const dist = Math.hypot(dx, dy) || 1;
    const reach = Math.min(dist, radius);
    const kx = ox + (dx / dist) * reach;
    const ky = oy + (dy / dist) * reach;

    g.fillStyle(0xf5dfae, 0.5);
    g.fillCircle(kx, ky, 21);
    g.fillStyle(0xffffff, 0.22);
    g.fillCircle(kx - 4, ky - 5, 8);
    g.lineStyle(2, 0xffffff, 0.75);
    g.strokeCircle(kx, ky, 21);
  }


  /// The flash button: one lightning bolt in the corner. Half-transparent at
  /// rest so it never covers the fight, solid and a touch smaller while a thumb
  /// holds it, with the recharge ring drawn around it.
  drawFlashButton() {
    const button = this.layout.dash;
    if (!button || !this.dashGfx) return;

    const ratio = this.blinkCoolRatio();
    const pressed = !!this.buttonPressed;
    const alpha = pressed ? 1 : 0.4;
    const r = button.radius * (pressed ? 0.92 : 1);
    const g = this.dashGfx;

    g.clear();
    g.setAlpha(alpha);
    // A neon ring: dark glass inside, a dim halo, a bright tube and a hot core.
    g.fillStyle(0x081018, 0.55);
    g.fillCircle(button.x, button.y, r);
    g.lineStyle(10, 0xe8b34b, 0.1);
    g.strokeCircle(button.x, button.y, r);
    g.lineStyle(4, 0xe8b34b, 0.34);
    g.strokeCircle(button.x, button.y, r);
    g.lineStyle(1.5, 0x9ffcff, 0.9);
    g.strokeCircle(button.x, button.y, r);

    const ring = this.dashRing;
    if (ring) {
      ring.clear();
      if (ratio > 0) {
        ring.setAlpha(pressed ? 1 : 0.8);
        ring.lineStyle(4, 0xf5dfae, 0.75);
        ring.beginPath();
        ring.arc(
          button.x,
          button.y,
          r - 4,
          -Math.PI / 2,
          -Math.PI / 2 + Math.PI * 2 * ratio,
          false
        );
        ring.strokePath();
      }
    }

    this.dashIcon.setPosition(
      button.x + (this.hudPadX || 0),
      button.y + (this.hudPadY || 0)
    );
    this.dashIcon.setDisplaySize(r * 1.05, r * 1.05);
    this.dashIcon.setAlpha(alpha * (ratio > 0 ? 0.45 : 1));
  }

  blinkCoolRatio() {
    return Math.max(0, (this.blinkReadyAt - this.time.now) / BLINK_COOLDOWN);
  }

  onPointerDown(pointer) {
    if (!this.running || this.pausedByUser || this.shopOpen || this.choiceOpen)
      return;

    const button = this.layout.dash;
    if (
      button &&
      // The pointer is in canvas pixels; the layout above is in CSS pixels.
      Phaser.Math.Distance.Between(
        pointer.x / DPR,
        pointer.y / DPR,
        button.x,
        button.y
      ) < button.radius * 1.2
    ) {
      // Press feedback first, then the skill: a tap that finds the button on
      // cooldown still answers the thumb.
      this.buttonPointer = pointer;
      this.buttonPressed = true;
      this.drawFlashButton();
      this.tryBlink();
      return;
    }

    if (this.joyPointer !== null) return;

    // Grab anywhere: the drag origin is where the thumb landed, and steering
    // is the direction from there to the live pointer.
    this.joyPointer = pointer;
    this.joyOriginX = pointer.x / DPR;
    this.joyOriginY = pointer.y / DPR;
  }

  onPointerUp(pointer) {
    if (pointer === this.buttonPointer) {
      this.buttonPointer = null;
      this.buttonPressed = false;
      this.drawFlashButton();
    }

    if (pointer === this.joyPointer) this.releaseJoystick();
  }

  releaseJoystick() {
    this.joyPointer = null;
    this.joyOriginX = 0;
    this.joyOriginY = 0;
    this.joyDir.set(0, 0);
    if (this.joyGfx) this.joyGfx.clear();
    if (this.player && this.player.body) this.player.body.velocity.set(0, 0);
  }

  tryBlink() {
    if (!this.running || this.time.now < this.blinkReadyAt) return;

    const view = this.viewRect();
    const dir =
      this.joyDir.lengthSq() > 0.01 ? this.joyDir.clone() : this.lastDir.clone();
    if (dir.lengthSq() < 0.0001) dir.set(1, 0);
    dir.normalize();

    const fromX = this.player.x;
    const fromY = this.player.y;
    const margin = 20;
    const W = this.world;
    const toX = Phaser.Math.Clamp(
      fromX + dir.x * 150,
      margin,
      W.width - margin
    );
    const toY = Phaser.Math.Clamp(
      fromY + dir.y * 150,
      margin,
      W.height - margin
    );

    this.blinkReadyAt = this.time.now + BLINK_COOLDOWN;
    // The whole flash is invulnerable: a teleport that can land you inside a
    // boss and eat a hit is not worth using.
    this.invulnLeft = Math.max(this.invulnLeft, BLINK_INVULN / 1000);

    const ghost = this.add
      .image(fromX, fromY, this.bodyTexture)
      .setDepth(12)
      .setAlpha(0.55)
      .setTint(0xf5dfae);
    this.tweens.add({
      targets: ghost,
      alpha: 0,
      scale: 0.7,
      duration: 260,
      onComplete: () => ghost.destroy()
    });

    // A streak plus a row of after-images, so the blink reads as a dash with a
    // trail rather than a teleport.
    const streak = this.add.graphics().setDepth(11);
    streak.lineStyle(7, 0xf5dfae, 0.45);
    streak.lineBetween(fromX, fromY, toX, toY);
    this.tweens.add({
      targets: streak,
      alpha: 0,
      duration: 240,
      onComplete: () => streak.destroy()
    });

    const trailSteps = 6;
    for (let i = 1; i <= trailSteps; i++) {
      const t = i / (trailSteps + 1);
      const after = this.add
        .image(
          fromX + (toX - fromX) * t,
          fromY + (toY - fromY) * t,
          this.bodyTexture
        )
        .setDepth(11)
        .setAlpha(0.5 * (1 - t))
        .setTint(0xf5dfae);

      this.tweens.add({
        targets: after,
        alpha: 0,
        scale: 0.65,
        duration: 240 + 160 * (1 - t),
        onComplete: () => after.destroy()
      });
    }

    this.player.setPosition(toX, toY);
    if (this.player.body) this.player.body.reset(toX, toY);

    const ring = this.add
      .circle(toX, toY, 16, 0xf5dfae, 0.5)
      .setDepth(12)
      .setScale(0.6);
    this.tweens.add({
      targets: ring,
      scale: 2.4,
      alpha: 0,
      duration: 260,
      onComplete: () => ring.destroy()
    });

    haptic('blink');
    Sfx.blink();
  }

  // --------------------------------------------------------------- top bar

  /// The health strip, the wave label and the wave clock. They live in this
  /// scene at depths below the entities, so the player, the horde and the
  /// bullets always draw over the panel instead of behind it.
  buildTopBar() {
    if (this.topBarItems) {
      for (const item of this.topBarItems) item.destroy();
    }
    this.topBarItems = [];

    const L = this.layout;
    const s = L.uiScale;
    const stripX = 10;
    const stripW = L.width - 20;
    const hud = hudGeometry(L);
    const top = hud.stripTop;
    const stripH = hud.stripH;

    // Leave room on the right for the pause button, which stays in the HUD.
    // The button is trimmed with the strip so the bar keeps its width.
    const pauseR = Math.max(11, Math.round(14 * s));
    const pauseX = 10 + (L.width - 20) - pauseR - 10;
    const waveRight = pauseX - pauseR - 14;

    const waveW = Math.round(72 * s);
    const barX = stripX + 32;
    const barW = Math.max(56, waveRight - waveW - barX - 8);
    const barH = Math.max(8, Math.round(10 * s));
    const hpY = top + stripH * 0.42;
    const xpY = top + stripH * 0.76;
    const xpH = Math.max(3, Math.round(4 * s));

    const panel = this.add.graphics().setDepth(-6);
    panel.fillStyle(0x2a1d12, 0.72);
    panel.fillRoundedRect(stripX, top, stripW, stripH, 12);
    panel.lineStyle(2, 0xc8402a, 0.5);
    panel.strokeRoundedRect(stripX, top, stripW, stripH, 12);
    this.topBarItems.push(panel);

    const heart = this.add
      .image(stripX + 17, hpY, 'icon-heart')
      .setDisplaySize(Math.round(15 * s), Math.round(15 * s))
      .setTint(0xff5a72)
      .setDepth(-5);
    this.topBarItems.push(heart);

    this.hpBack = this.add
      .rectangle(barX, hpY, barW, barH, 0x4f3820)
      .setOrigin(0, 0.5)
      .setDepth(-5);
    this.hpFill = this.add
      .rectangle(barX, hpY, barW, barH, 0xff5a72)
      .setOrigin(0, 0.5)
      .setDepth(-5);
    this.topBarItems.push(this.hpBack, this.hpFill);

    this.hpText = this.add
      .text(barX + barW - 8, hpY, '100/100', {
        fontFamily: FONT,
        fontSize: `${Math.round(11 * s)}px`,
        color: '#ffffff',
        fontStyle: 'bold'
      })
      .setOrigin(1, 0.5)
      .setDepth(-4);
    this.topBarItems.push(this.hpText);

    // The purse sits at the right of the second row, where it is always in
    // sight: what a wave pays is only useful if it is seen arriving. The icon
    // rides right up against the number so the pair reads as one figure.
    const coinSize = Math.max(10, Math.round(13 * s));
    const xpW = Math.max(24, barW - Math.round(56 * s) - 10);

    this.coinRight = barX + barW;
    this.coinGap = Math.round(5 * s);

    this.coinIcon = this.add
      .image(barX + barW, xpY, 'pick-coin')
      .setDisplaySize(coinSize, coinSize)
      .setDepth(-5);
    this.coinText = this.add
      .text(barX + barW, xpY, '0', {
        fontFamily: FONT,
        fontSize: `${Math.round(12 * s)}px`,
        color: COLORS.goldHex,
        fontStyle: 'bold'
      })
      .setOrigin(1, 0.5)
      .setDepth(-4);
    this.topBarItems.push(this.coinIcon, this.coinText);

    // The experience bar: one thin line tucked under the health bar.
    this.xpBack = this.add
      .rectangle(barX, xpY, xpW, xpH, 0x1d2a3a)
      .setOrigin(0, 0.5)
      .setDepth(-5);
    this.xpFill = this.add
      .rectangle(barX, xpY, xpW, xpH, 0xe8b34b)
      .setOrigin(0, 0.5)
      .setDepth(-5);
    this.topBarItems.push(this.xpBack, this.xpFill);

    this.waveText = this.add
      .text(waveRight, hpY, '第 1 波', {
        fontFamily: FONT,
        fontSize: `${Math.round(14 * s)}px`,
        color: '#ffffff',
        fontStyle: 'bold'
      })
      .setOrigin(1, 0.5)
      .setDepth(-4);
    this.topBarItems.push(this.waveText);

    // The wave clock, centred under the strip: small, bright, unmissable.
    const timerW = Math.round(104 * s);
    const timerH = hud.timerH;
    const timerX = L.width / 2 - timerW / 2;
    const timerY = hud.timerY;

    this.timerGfx = this.add.graphics().setDepth(-6);
    this.timerGfx.fillStyle(0x2a1d12, 0.6);
    this.timerGfx.fillRoundedRect(timerX, timerY, timerW, timerH, 12);
    this.timerGfx.lineStyle(2, 0xc8402a, 0.45);
    this.timerGfx.strokeRoundedRect(timerX, timerY, timerW, timerH, 12);
    this.topBarItems.push(this.timerGfx);

    this.timerText = this.add
      .text(L.width / 2, timerY + timerH * 0.34, '20s', {
        fontFamily: FONT,
        fontSize: `${Math.round(15 * s)}px`,
        color: '#ffffff',
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(-4);
    this.topBarItems.push(this.timerText);

    const timerBarW = timerW - 20;
    const timerBarH = Math.max(3, Math.round(3 * s));

    this.timerBack = this.add
      .rectangle(timerX + 10, timerY + timerH - 4, timerBarW, timerBarH, 0x1d2a3a)
      .setOrigin(0, 0.5)
      .setDepth(-5);
    this.timerFill = this.add
      .rectangle(timerX + 10, timerY + timerH - 4, timerBarW, timerBarH, 0xc8402a)
      .setOrigin(0, 0.5)
      .setDepth(-5);
    this.topBarItems.push(this.timerBack, this.timerFill);
    for (const item of this.topBarItems) item.setScrollFactor(1);

    sharpenText(this);
  }

  /// Keeps the strip in sync with the run: health, wave label and clock.
  updateTopBar() {
    if (!this.hpFill || !this.hpText || !this.waveText) return;

    const s = this.state;
    const boss = !!this.bossFight;
    const clearing = !!this.waveEnding;
    const left = Math.max(0, s.waveLeft);
    const total = waveDuration(s.wave);

    this.hpFill.setScale(
      Math.max(0.0001, Phaser.Math.Clamp(s.hp / s.maxHp, 0, 1)),
      1
    );
    this.hpText.setText(`${Math.max(0, Math.ceil(s.hp))}/${s.maxHp}`);
    this.xpFill.setScale(
      Math.max(0.0001, Phaser.Math.Clamp(s.xp / s.xpNext, 0, 1)),
      1
    );

    if (this.coinText) {
      const coins = Math.floor(s.coins);
      this.coinText.setText(
        Number.isFinite(s.coinCap)
          ? `${Math.min(coins, s.coinCap)}/${s.coinCap}`
          : String(coins)
      );

      // Keep the coin hugging the left of the number, whatever its width.
      if (this.coinIcon) {
        const half = this.coinIcon.displayWidth / 2;
        this.coinIcon.x =
          this.coinRight +
          (this.hudPadX || 0) -
          this.coinText.width -
          this.coinGap -
          half;
      }
    }
    this.waveText.setText(
      isEndlessWave(s.wave) ? `无尽波 ${s.wave}` : `第 ${s.wave} 波`
    );

    this.timerText.setText(
      boss ? '首领' : clearing ? '清场' : `${Math.ceil(left)}s`
    );

    const urgent = !boss && !clearing && left <= 5;
    this.timerText.setColor(
      urgent ? COLORS.dangerHex : boss ? '#ff9db0' : '#ffffff'
    );
    this.timerText.setScale(urgent ? 1 + 0.07 * Math.sin(this.time.now / 90) : 1);

    const ratio = total > 0 ? Math.min(1, left / total) : 0;
    this.timerBack.setVisible(!boss);
    this.timerFill.setVisible(!boss);
    this.timerFill.setScale(Math.max(0.0001, ratio), 1);
  }

  // ----------------------------------------------------------------- frame

  update(time, delta) {
    this.flushDead();
    if (!this.running) return;
    if (!this.player || !this.player.active) return;

    // 顿帧: a heavy hit holds the whole fight still for a blink. The world is
    // paused while the clock runs on, and it resumes on its own the frame the
    // stop is over — even if the timer below never got the chance to.
    if (this.hitStopUntil > 0) {
      if (this.time.now < this.hitStopUntil) {
        this.drawFlashButton();
        this.drawJoystick();
        this.updateTopBar();
        return;
      }
      this.hitStopUntil = 0;
      if (this.physicsPaused) {
        this.physicsPaused = false;
        this.physics.world.resume();
      }
    }

    if (this.joyPointer && !this.joyPointer.isDown) this.releaseJoystick();

    const dt = Math.min(delta, 48) / 1000;

    // 流派: the six bond tiers were worked out when a trinket or a gun last
    // changed, so they are only read here. A 4-piece 雷电流 calls a thunderbolt
    // down on the thickest knot of the horde every five seconds.
    if (
      this.running &&
      this.schoolTier('thunder') >= 4 &&
      this.time.now >= (this.thunderAt || 0)
    ) {
      this.thunderStrike();
    }

    // The i-frames of the last hit burn down here, a frame at a time.
    if (this.invulnLeft > 0) this.invulnLeft = Math.max(0, this.invulnLeft - dt);

    // 连杀赏金: the chain closes itself after three seconds without a kill.
    if (this.combo > 0 && this.time.now > this.comboUntil) this.resetCombo();

    // Death is a fact, not an event belonging to one code path: whatever route
    // the damage came by, a run that reaches zero health ends right here.
    if (this.state.hp <= 0) {
      this.gameOver();
      return;
    }

    this.state.runTime += dt;

    this.updateMovement(time, dt);

    // 列表缓存: Phaser 的 getChildren() 每次调用都新建一个数组，而一帧里敌人、
    // 子弹和敌方弹幕的循环加上武器索敌要问它三十多次。每帧取一次就够，这一帧
    // 里新生成的对象下一帧自然会被带上。
    this.enemiesCache = this.enemies.getChildren();
    this.bulletsCache = this.bullets.getChildren();
    this.shotsCache = this.enemyShots.getChildren();

    this.updateFiring(delta);
    this.updateEnemies(delta);
    this.updatePickups(dt);
    this.updateShrine();
    this.updateBullets(delta);
    this.updateShots(delta);
    this.updateBossLasers(dt);
    this.updateWave(dt);
    this.updateRegen(dt);
    this.updateItems(dt);
    this.updateMines(dt);
    this.updateTurrets(delta);
    this.updateCompanions(delta);
    this.updatePoisonPools(delta);
    this.updateIcePatches();
    this.updateCacti(delta);
    this.updateBoomerangs(delta);
    this.updateBlackholes(delta);

    this.drawFlashButton();
    this.drawJoystick();
    this.updateTopBar();
    // 掉落箭头 and 小地图 only need a handful of redraws a second: they draw the
    // same few dots, and a tenth of a second behind a moving hero is invisible.
    if (this.time.now >= (this.hudRedrawAt || 0)) {
      this.hudRedrawAt = this.time.now + 100;
      this.drawDropArrows();
      this.drawMinimap();
    }
    this.updateAura();

    this.shadow.setPosition(this.player.x, this.player.y + 11);
    if (this.accessoryLayer) {
      this.accessoryLayer.setPosition(this.player.x, this.player.y);
    }
    if (this.halo) this.halo.setPosition(this.player.x, this.player.y + 12);

  }

  /// Steering, the simple way: the direction from where the drag started to
  /// where the finger is now. The pointer is read straight off the live input
  /// every frame (no pointermove handler, no allocations, one sqrt, no lerp),
  /// the dead zone is small so movement starts almost at once, and pushing
  /// further from the origin gives a little extra speed — a gentle nudge towards
  /// the thumb rather than the old teleport.
  updateMovement(time, dt) {
    const p = this.joyPointer;

    if (p && p.isDown) {
      // The pointer arrives in canvas pixels; the thresholds below are the CSS
      // distances a thumb actually travels.
      const px = p.x / DPR;
      const py = p.y / DPR;
      const dx = px - this.joyOriginX;
      const dy = py - this.joyOriginY;
      const distSq = dx * dx + dy * dy;

      // 死区: only a thumb's nudge is ignored; the direction is a full 360°
      // heading from where the finger landed to where it is now, never snapped
      // to the four screen axes.
      const dead = 3;
      const dist = Math.sqrt(distSq);
      if (dist > dead) {
        const inv = 1 / dist;
        const tx = dx * inv;
        const ty = dy * inv;

        // 转向平滑: the heading eases round to the finger's direction at a
        // quick turn rate, so the hero turns through every angle without
        // jumping a quadrant.
        if (this.joyDir.lengthSq() < 0.01) {
          this.joyDir.set(tx, ty);
        } else {
          const current = Math.atan2(this.joyDir.y, this.joyDir.x);
          const target = Math.atan2(ty, tx);
          let diff = target - current;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          const heading = current + diff * Math.min(1, dt * 22);
          this.joyDir.set(Math.cos(heading), Math.sin(heading));
        }
        this.lastDir.copy(this.joyDir);

        // 模拟摇杆: a slow walk at the dead zone's edge grows to a full run
        // once the finger passes the stick's ring — drag further, move faster.
        const radius = JOY_RADIUS;
        const reach = Phaser.Math.Clamp((dist - dead) / (radius - dead), 0, 1);
        const pace = 0.3 + 1.0 * reach;
        // 章鱼墨汁: ink on the floor slows the hero's feet for a moment.
        const ink = this.time.now < (this.inkUntil || 0) ? 0.65 : 1;
        // 冰霜巨人: an ice shard or a patch of ice slows the feet as well.
        const frost = this.time.now < (this.frostSlowUntil || 0) ? 0.6 : 1;
        const speed = this.state.speed * Math.min(ink, frost) * pace;
        this.player.setVelocity(this.joyDir.x * speed, this.joyDir.y * speed);
      } else {
        this.joyDir.set(0, 0);
        this.player.setVelocity(0, 0);
      }
    } else {
      if (this.joyDir.x !== 0 || this.joyDir.y !== 0) this.joyDir.set(0, 0);
      this.player.setVelocity(0, 0);
    }

    // The invulnerability flicker only touches alpha while it is actually on.
    if (this.invulnLeft > 0) {
      this.player.setAlpha(Math.floor(time / 90) % 2 === 0 ? 0.4 : 1);
    } else if (this.player.alpha !== 1) {
      this.player.setAlpha(1);
    }

    // 风行者: distance walked arms the next hit; standing still saps the guns.
    this.isMoving = !!(
      this.player.body && this.player.body.velocity.lengthSq() > 4
    );

    const skill = this.character.skill;
    if (skill && skill.key === 'kinetic') {
      if (this.isMoving) {
        this.idleTime = 0;
        this.runDist += this.player.body.velocity.length() * dt;

        if (this.runDist >= 100) {
          this.runDist -= 100;
          if (!this.chargedShot) {
            this.chargedShot = true;
            this.spawnBurst(this.player.x, this.player.y, 0xffe27a, 4);
          }
        }
      } else {
        this.idleTime += dt;
      }

      this.tempo = 1 - 0.3 * Math.min(1, this.idleTime / 2.5);
    }

    if (this.player.body) {
      playWalk(
        this.player,
        this.bodyTexture,
        this.player.body.velocity.x,
        this.player.body.velocity.y
      );
    }
  }

  updateFiring(delta) {
    const weapons = this.state.weapons;

    for (let i = 0; i < weapons.length; i++) {
      const stats = weaponStats(weapons[i], this.state);
      if (!stats) continue;

      this.cooldowns[i] = (this.cooldowns[i] || 0) - delta;
      if (this.cooldowns[i] > 0) continue;

      const behaviour = stats.behaviour || 'gun';
      const needsTarget = behaviour !== 'puddle' && behaviour !== 'cactus';

      const target = needsTarget ? this.nearestEnemy(stats.range) : null;
      if (needsTarget && !target) {
        this.cooldowns[i] = 90;
        continue;
      }

      if (behaviour === 'swing') this.swingWeapon(stats, target);
      else if (behaviour === 'smite') this.smiteWeapon(stats);
      else if (behaviour === 'puddle') this.dropPoisonPool(stats);
      else if (behaviour === 'cactus') this.placeCactusWeapon(stats);
      else if (behaviour === 'boomerang') this.throwBoomerang(stats, target);
      else if (behaviour === 'plane') this.launchPlane(stats);
      else if (this.fireWeapon(stats, target) === false) {
        // 弹幕上限: the screen is full — try again shortly instead of waiting
        // out the gun's whole interval.
        this.cooldowns[i] = 120;
        continue;
      }

      // 狂躁症药丸: every attack costs a sliver of health.
      if (this.items.mania) this.drainHp(1);

      // 幸运硬币: the purse pays for all that luck, a little at a time.
      if (this.items.luckycoin && Math.random() < 0.05) this.spendAttackCoins();

      this.cooldowns[i] = stats.interval;
    }
  }

  nearestEnemy(range) {
    let best = null;
    let bestDist = range;

    // 缓存: the frame's own list, so a five-gun volley does not ask the group for
    // a fresh array once per gun.
    const list = this.enemiesCache || this.enemies.getChildren();
    for (const enemy of list) {
      if (!enemy.active) continue;
      const d = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        enemy.x,
        enemy.y
      );
      if (d < bestDist) {
        bestDist = d;
        best = enemy;
      }
    }
    return best;
  }

  fireWeapon(stats, target) {
    const base = Phaser.Math.Angle.Between(
      this.player.x,
      this.player.y,
      target.x,
      target.y
    );
    this.facing = base;

    // 投射物: the shot wears its gun's own fx-library projectile sheet.
    const projectile = stats.def.projectile || 'proj-shuriken';
    const count = stats.count;
    // 弹幕上限: five guns and a full pierce build can fill the screen, so a
    // volley past the ceiling is held back a tick — the screen stays readable.
    if (this.bullets.countActive(true) >= 90) return false;
    for (let i = 0; i < count; i++) {
      const angle = base + (i - (count - 1) / 2) * stats.spread;
      const bullet = this.bullets.create(
        this.player.x + Math.cos(angle) * 20,
        this.player.y + Math.sin(angle) * 20,
        projectile
      );
      if (!bullet) continue;

      bullet.setDepth(7);
      bullet.setRotation(angle);
      // The projectile sprite sheet runs its own loop while it flies.
      if (this.anims && this.anims.exists(`${projectile}-anim`)) {
        bullet.play(`${projectile}-anim`);
      }
      // 巨大化核心: twice the picture and twice the hitbox. Plain shots read
      // smaller and a touch translucent, so a wall of them stays readable.
      const grow = this.state.giantShots ? 2 : 0.82;
      bullet.setScale(grow);
      bullet.setAlpha(0.88);
      const bw = bullet.width;
      const bh = bullet.height;
      const r = Math.max(3, Math.round(Math.min(bw, bh) * 0.34));
      bullet.body.setCircle(r, bw / 2 - r, bh / 2 - r);
      bullet.setVelocity(
        Math.cos(angle) * stats.speed,
        Math.sin(angle) * stats.speed
      );
      // 风行者 pays for standing still: the shot is worth less the longer the
      // player has been rooted.
      bullet.setData('damage', stats.damage * (this.tempo || 1));
      bullet.setData('pierce', (stats.pierce || 0) + this.state.pierceBonus);
      bullet.setData('slow', stats.slow || 0);
      // 元素: what this gun's hits carry, decided by its style or its own def.
      bullet.setData('element', stats.element || null);
      bullet.setData('splash', stats.splash || 0);
      // 弹道: the shot's own colour and style, so its trail and its impact
      // read as the gun that fired it.
      bullet.setData('color', stats.def.color);
      bullet.setData('style', stats.def.style || 'bullet');
      // 武器命中特效: which gun fired it, so the hit picks its own sheet.
      bullet.setData('weapon', stats.def.key || null);
      // 流派 and 投射物: the school it belongs to, and the sheet it wears so
      // a split shard looks like its parent.
      bullet.setData('school', stats.def.school || null);
      bullet.setData('projectile', projectile);
      bullet.setData('hits', []);
      bullet.setData('age', 0);
      bullet.setData('trailAt', this.time.now + 40);
    }

    Sfx.shoot(stats.def.style, panFor(this.player.x, this.layout.width));
    this.muzzleFlash(stats, base);
  }

  /// 枪口: every gun shows its own fx-library sheet at the muzzle, turned to
  /// the line of the shot, so no two guns open fire the same way.
  muzzleFlash(stats, angle) {
    const x = this.player.x + Math.cos(angle) * 18;
    const y = this.player.y + Math.sin(angle) * 18;
    const entry = WEAPON_MUZZLE_FX[stats.def.key] || ['fx-spark', 0.8];

    playFx(this, x, y, entry[0], entry[1], angle);
  }

  /// 自爆纸鹤: one paper crane flies at the nearest enemy and pops on it.
  launchPlane(stats) {
    const target = this.nearestEnemy(stats.range);
    if (!target) return;

    const plane = this.add
      .image(this.player.x, this.player.y, 'item-plane')
      .setDepth(9)
      .setTint(0xffd166)
      .setScale(this.state.giantShots ? 1.7 : 0.95);

    plane.setRotation(
      Phaser.Math.Angle.Between(this.player.x, this.player.y, target.x, target.y)
    );

    const distance = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      target.x,
      target.y
    );

    this.tweens.add({
      targets: plane,
      x: target.x,
      y: target.y,
      angle: plane.angle + 360,
      duration: Math.max(200, distance / 0.5),
      ease: 'Sine.in',
      onComplete: () => {
        if (!plane.active) return;
        this.explodePlane(plane, stats);
      }
    });

    Sfx.shoot('explosive', panFor(this.player.x, this.layout.width));
  }

  explodePlane(plane, stats) {
    const x = plane.x;
    const y = plane.y;
    plane.destroy();

    const radius = Math.max(50, stats.splash || 60);

    this.explosionFx(x, y, radius);
    this.spawnBurst(x, y, 0xff9a3f, 10);

    const summonBonus = this.schoolTier('summon') >= 2 ? 1.25 : 1;
    for (const enemy of this.enemies.getChildren()) {
      if (!enemy.active) continue;
      if (Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y) > radius) continue;
      this.damageEnemy(enemy, stats.damage * summonBonus, summonElement('plane'));
    }

    Sfx.mine(panFor(x, this.layout.width));
    this.hapticOnce('impact', 120);
    this.cameras.main.shake(80, 0.0015);
  }

  /// 工程学: the multiplier every summon gadget's damage rides on — mines,
  /// turrets, the pet, the orb, the drone and the item actives.
  engBonus() {
    return 1 + (this.state.engineering || 0);
  }

  /// 元素亲和: the multiplier burn ticks and steam bursts carry.
  elementBonus() {
    return 1 + (this.state.elementUp || 0);
  }

  updateEnemies(delta) {
    const px = this.player.x;
    const py = this.player.y;

    for (const enemy of this.enemiesCache || this.enemies.getChildren()) {
      if (!enemy.active || !enemy.body) continue;

      const flashUntil = enemy.getData('flashUntil') || 0;
      if (flashUntil && this.time.now >= flashUntil) {
        enemy.setData('flashUntil', 0);
        enemy.clearTint();
      }

      // 元素状态: burns bite, layers fall off, and the glyphs over its head
      // follow along. A tick can be the hit that kills, so re-check afterwards.
      this.updateElementState(enemy);
      if (!enemy.active) continue;

      // A pan hit or a cactus throw lets the enemy fly for a moment before its
      // own chase resumes.
      const knockUntil = enemy.getData('knockUntil') || 0;
      if (this.time.now < knockUntil) {
        const kx = enemy.getData('knockX') || 0;
        const ky = enemy.getData('knockY') || 0;
        enemy.body.velocity.set(kx * 460, ky * 460);
        const auraK = enemy.getData('aura');
        if (auraK) auraK.setPosition(enemy.x, enemy.y);
        continue;
      }

      const angle = Math.atan2(py - enemy.y, px - enemy.x);
      const dist = Math.hypot(px - enemy.x, py - enemy.y);

      // 冻结: three frost marks in a row pin the enemy where it stands.
      if ((enemy.getData('frozenUntil') || 0) > this.time.now) {
        enemy.body.velocity.set(0, 0);
        const frozenAura = enemy.getData('aura');
        if (frozenAura) frozenAura.setPosition(enemy.x, enemy.y);
        continue;
      }

      const slowed = (enemy.getData('slowUntil') || 0) > this.time.now;
      let speed = (enemy.getData('speed') || 60) * (slowed ? 0.6 : 1);
      // 冰冻: chilled enemies walk slower — 冰遁卷轴 and 寒冰流 2 件 deepen it.
      if ((enemy.getData('frostUntil') || 0) > this.time.now) {
        speed *= frostSpeed(this.state, this.schoolTier('ice'));
      }
      // 排箫: every enemy on the field drags its feet.
      speed *= this.state.enemySlow || 1;
      // 剧毒流 4 件: a body at the last poison layer can barely walk.
      if (
        (enemy.getData('poisonUntil') || 0) > this.time.now &&
        (enemy.getData('poisonStacks') || 0) >=
          poisonMaxStacks(this.schoolTier('poison'))
      ) {
        speed *= 0.65;
      }
      // 河童: the closer the player comes the faster it runs.
      const nearSpeed = enemy.getData('nearSpeed') || 0;
      if (nearSpeed > 1 && dist < (enemy.getData('nearRange') || 140)) {
        speed *= nearSpeed;
      }

      const behaviour = enemy.getData('behaviour') || 'chase';

      // 幽灵: see-through, and every few seconds it fades clean out of reach
      // for a breath. Everything else turns see-through only on top of the
      // player, so she is never lost in the crowd.
      if (enemy.getData('ghost')) this.updateGhost(enemy);
      else enemy.setAlpha(dist < 54 ? 0.55 : 1);

      if (behaviour === 'boss') {
        this.updateBoss(enemy, delta);
      } else if (behaviour === 'ranged') {
        const near = enemy.getData('keepNear') || 150;
        const far = enemy.getData('keepFar') || 250;

        if (dist > far) {
          enemy.body.velocity.set(
            Math.cos(angle) * speed,
            Math.sin(angle) * speed
          );
        } else if (dist < near) {
          enemy.body.velocity.set(
            -Math.cos(angle) * speed,
            -Math.sin(angle) * speed
          );
        } else {
          // Hold the band but keep drifting inwards: the ring tightens instead
          // of the shooter wandering around the player.
          const strafe = enemy.getData('strafe') || 1;
          const side = angle + (Math.PI / 2) * strafe * 0.25;
          enemy.body.velocity.set(
            Math.cos(side) * speed * 0.35,
            Math.sin(side) * speed * 0.35
          );
        }

        const timer = (enemy.getData('shootTimer') || 0) - delta;
        if (dist < 520 && timer <= 0) {
          // 独眼怪 charges a beam; everything else fires orbs.
          if (enemy.getData('laser')) this.fireEyeLaser(enemy);
          else this.fireEnemyShot(enemy);
          enemy.setData('shootInterval', enemy.getData('shootInterval') || 1900);
          enemy.setData('shootTimer', enemy.getData('shootInterval'));
        } else {
          enemy.setData('shootTimer', timer);
        }
      } else {
        // Predictive chase: aim where the player is going, not where she was,
        // and weave slightly so the crowd flanks instead of filing in.
        const lead = enemy.getData('lead') || 0.12;
        const body = this.player.body;
        const vx = body ? body.velocity.x : 0;
        const vy = body ? body.velocity.y : 0;

        const targetX = px + vx * lead;
        const targetY = py + vy * lead;

        let chaseAngle = Math.atan2(targetY - enemy.y, targetX - enemy.x);
        const weave = enemy.getData('weave') || 0;

        if (weave > 0) {
          chaseAngle +=
            Math.sin(this.time.now / 520 + (enemy.getData('phase') || 0)) * weave;
        }

        enemy.body.velocity.set(
          Math.cos(chaseAngle) * speed,
          Math.sin(chaseAngle) * speed
        );
      }

      if (behaviour !== 'boss' && enemy.body) {
        playWalk(
          enemy,
          enemy.getData('textureKey'),
          enemy.body.velocity.x,
          enemy.body.velocity.y
        );
      }
      // 霸王龙: every few seconds it lifts a foot and the ground shakes.
      if (behaviour === 'chase' && enemy.getData('stomp')) {
        this.updateStomp(enemy, dist);
      }
      const aura = enemy.getData('aura');
      if (aura) aura.setPosition(enemy.x, enemy.y);
      const shadow = enemy.getData('shadow');
      if (shadow) {
        const lift =
          enemy.getData('shadowOffset') || 16 * enemy.scaleY;
        shadow.setPosition(enemy.x, enemy.y + lift);
      }
    }
  }

  /// 幽灵: half see-through all the time, and once every few seconds it goes
  /// entirely out of reach for a second. The window opens and closes on its own
  /// clock, so a player can time a shot into the gap.
  updateGhost(enemy) {
    const now = this.time.now;

    if (now >= (enemy.getData('ghostNextAt') || 0)) {
      if (enemy.getData('ghostFading')) {
        // The window closes: it fades back in, and the next one is set a
        // couple of seconds out.
        enemy.setData('ghostFading', 0);
        enemy.setData('invulnUntil', 0);
        enemy.setData('ghostNextAt', now + 2400);
      } else {
        enemy.setData('ghostFading', 1);
        enemy.setData('invulnUntil', now + 1000);
        enemy.setData('ghostNextAt', now + 1000);
      }
    }

    const away = (enemy.getData('invulnUntil') || 0) > now;
    enemy.setAlpha(away ? 0.95 : 0.5);
  }

  /// 霸王龙踩踏: on its own clock it stamps the floor, shakes the arena and
  /// hurts anything standing close enough.
  updateStomp(enemy, dist) {
    const now = this.time.now;
    if (now < (enemy.getData('stompAt') || 0)) return;

    enemy.setData('stompAt', now + 3200);

    const ring = this.add
      .circle(enemy.x, enemy.y + 6, 28, 0xd9a066, 0.24)
      .setDepth(2);
    ring.setStrokeStyle(2, 0xfff3d6, 0.5);
    this.tweens.add({
      targets: ring,
      scale: 4.2,
      alpha: 0,
      duration: 420,
      ease: 'Cubic.out',
      onComplete: () => ring.destroy()
    });
    playFx(this, enemy.x, enemy.y + 8, 'fx-rock', 1.5);
    this.cameras.main.shake(170, 0.0025);
    haptic('impact');

    if (dist < 108 && this.running) {
      this.hurt(enemy.getData('damage') || 12);
    }
  }

  /// Enemy fire: a visible orb on a slow enough arc that the player can step out
  /// of it, or dash straight through it. 小龙 breathes a whole fan at once, and
  /// 章鱼 loads its ink with a snare.
  fireEnemyShot(enemy) {
    const angle = Phaser.Math.Angle.Between(
      enemy.x,
      enemy.y,
      this.player.x,
      this.player.y
    );
    const damage = enemy.getData('shotDamage') || 7;
    const ink = enemy.getData('ink') ? 1 : 0;
    const fan = enemy.getData('fanCount') || 0;
    const spread = enemy.getData('fanSpread') || 0;

    if (fan > 1) {
      const step = spread / (fan - 1);
      for (let i = 0; i < fan; i++) {
        this.spawnOrb(
          enemy.x,
          enemy.y,
          angle + (i - (fan - 1) / 2) * step,
          195,
          damage
        );
      }
    } else {
      this.spawnOrb(enemy.x, enemy.y, angle, 205, damage, ink);
    }

    const color = ink ? 0x8f7bff : 0xff3d8b;
    const flash = this.add
      .circle(enemy.x, enemy.y, 9, color, 0.6)
      .setDepth(4);
    this.tweens.add({
      targets: flash,
      alpha: 0,
      scale: 1.9,
      duration: 200,
      onComplete: () => flash.destroy()
    });
  }

  spawnOrb(x, y, angle, speed, damage, ink = 0) {
    // 投射物: enemy fire is a fireball sheet, and 章鱼's ink a blue energy orb.
    const tex = ink ? 'proj-energyball' : 'proj-fireball';
    const shot = this.enemyShots.create(
      x + Math.cos(angle) * 16,
      y + Math.sin(angle) * 16,
      tex
    );
    if (!shot) return;

    shot.setDepth(6);
    if (this.anims && this.anims.exists(`${tex}-anim`)) {
      shot.play(`${tex}-anim`);
    }
    shot.setTint(ink ? 0x8f7bff : 0xffb060);
    const bw = shot.width;
    const bh = shot.height;
    const r = Math.max(4, Math.round(Math.min(bw, bh) * 0.34));
    shot.body.setCircle(r, bw / 2 - r, bh / 2 - r);
    shot.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    shot.setData('damage', damage);
    shot.setData('age', 0);
    shot.setData('ink', ink ? 1 : 0);
    // Orbs drawn from a pooled group must never inherit a previous orb's
    // homing, or a whole ring would start chasing the player.
    shot.setData('homing', false);
    shot.setData('speed', speed);
  }

  /// 独眼怪's beam: a thin warning line snaps to the player's spot, holds for
  /// a beat, then a straight column fires down that same lane. Stepping off the
  /// line is the whole answer.
  fireEyeLaser(enemy) {
    const angle = Phaser.Math.Angle.Between(
      enemy.x,
      enemy.y,
      this.player.x,
      this.player.y
    );
    const len = 620;
    const damage = enemy.getData('shotDamage') || 12;
    const g = this.add.graphics().setDepth(6);
    const ex = enemy.x + Math.cos(angle) * len;
    const ey = enemy.y + Math.sin(angle) * len;

    g.lineStyle(10, 0xffd166, 0.14);
    g.lineBetween(enemy.x, enemy.y, ex, ey);
    g.lineStyle(2, 0xffd166, 0.6);
    g.lineBetween(enemy.x, enemy.y, ex, ey);
    enemy.setData('chargeUntil', this.time.now + 800);
    haptic('charge');

    this.time.delayedCall(800, () => {
      if (!g.active) return;
      if (!enemy.active || !this.running || this.waveEnding) {
        g.destroy();
        return;
      }

      const bx = enemy.x;
      const by = enemy.y;
      const fx = bx + Math.cos(angle) * len;
      const fy = by + Math.sin(angle) * len;

      g.clear();
      g.lineStyle(52, 0xffd166, 0.14);
      g.lineBetween(bx, by, fx, fy);
      g.lineStyle(16, 0xffc44d, 0.45);
      g.lineBetween(bx, by, fx, fy);
      g.lineStyle(4, 0xfff6c8, 0.95);
      g.lineBetween(bx, by, fx, fy);
      playFx(this, fx, fy, 'fx-spark', 1.4);
      Sfx.zap();
      haptic('impact');

      const inLane = (px, py) => {
        const dx = px - bx;
        const dy = py - by;
        const along = dx * Math.cos(angle) + dy * Math.sin(angle);
        const across = Math.abs(-dx * Math.sin(angle) + dy * Math.cos(angle));
        return along > -8 && along < len && across < 20;
      };

      let hit = false;
      if (inLane(this.player.x, this.player.y)) {
        hit = true;
        this.hurt(damage);
      }
      this.time.delayedCall(150, () => {
        if (hit || !this.running || this.waveEnding) return;
        if (inLane(this.player.x, this.player.y)) this.hurt(damage * 0.5);
      });
      this.time.delayedCall(260, () => {
        if (g.active) g.destroy();
      });
    });
  }

  /// 狂暴: below two-fifths health a boss turns. The turn is checked on every
  /// frame (and on the hit that causes it), so the ceremony fires once. The
  /// giant slime tears open at half health, so it turns just before the split.
  bossHaste(boss) {
    return boss.getData('enraged') ? 1.4 : 1;
  }

  bossPace(boss, ms) {
    return Math.round(ms * (boss.getData('enraged') ? 0.72 : 1));
  }

  checkBossEnrage(boss, hpNow) {
    const glow = boss.getData('enrageGlow');
    if (glow) glow.setPosition(boss.x, boss.y);

    if (boss.getData('enraged')) return;

    const maxHp = boss.getData('maxHp') || 0;
    const hp = hpNow === undefined ? boss.getData('hp') || 0 : hpNow;
    if (maxHp <= 0 || hp <= 0) return;

    const splitAt = boss.getData('splitAt') || 0;
    const line = splitAt > 0 ? Math.min(0.95, splitAt / maxHp + 0.08) : 0.4;
    if (hp / maxHp > line) return;

    boss.setData('enraged', 1);
    // 移动速度: a raging boss is faster on its feet, and its glow rides with it.
    boss.setData('speed', (boss.getData('speed') || 48) * 1.3);

    const color = boss.getData('bossColor') || 0xff5a3c;
    this.startBossGlow(boss, color);

    // 出场: one hard jolt — the shake, the sound and a burst of its own
    // colour — so the turn is felt across the arena before the next move.
    this.cameras.main.shake(340, 0.013);
    this.hitStop(80);
    playFx(this, boss.x, boss.y - 10, 'fx-spirit', 3);
    playFx(this, boss.x, boss.y, 'fx-circle', 2.6);
    this.spawnBurst(boss.x, boss.y, color, 26);
    this.notify('狂暴', boss.x, boss.y - 34);
    haptic('impact');
    Sfx.boss();
  }

  /// 狂暴's glow: a halo and a ring in the boss's own colour, breathing in
  /// and out around the body. It is a separate object, so it follows the
  /// boss from the frame loop and leaves with it in kill().
  startBossGlow(boss, color) {
    const halo = this.add.circle(0, 0, 52, color, 0.3);
    halo.setAlpha(0.55);
    const ring = this.add.circle(0, 0, 44, color, 0);
    ring.setStrokeStyle(3, color, 0.9);
    ring.setAlpha(0.5);

    const glow = this.add.container(boss.x, boss.y, [halo, ring]).setDepth(2);

    this.tweens.add({
      targets: halo,
      alpha: 1,
      scale: 1.35,
      duration: 520,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });
    this.tweens.add({
      targets: ring,
      alpha: 0.12,
      scale: 1.7,
      duration: 700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.out'
    });

    boss.setData('enrageGlow', glow);
  }

  /// The bosses, each with its own rhythm. `charge` alternates a telegraphed
  /// charge with a ring; `barrage` throws denser rings more often; `summon`
  /// chases and calls minions in. The 20-wave roster adds `frog` (leap slam),
  /// `slime` (ring thrower that splits), `tengu` (dive plus fan) and `demon`
  /// (three phases), and endless bosses reuse `dragon` and the rest.
  updateBoss(boss, delta) {
    const now = this.time.now;
    const variant = boss.getData('variant') || 'charge';

    // 狂暴: caught every frame, so the glow rides on the body as it moves.
    this.checkBossEnrage(boss);

    // The charge lane is redrawn every frame while it is armed, and wiped the
    // moment it is not.
    if (this.chargeTelegraph) this.chargeTelegraph.clear();

    if (variant === 'barrage') {
      this.updateBarrageBoss(boss, delta);
      return;
    }
    if (variant === 'summon') {
      this.updateSummonerBoss(boss, delta);
      return;
    }
    if (variant === 'frog') {
      this.updateFrogBoss(boss, delta);
      return;
    }
    if (variant === 'slime') {
      this.updateSlimeBoss(boss, delta);
      return;
    }
    if (variant === 'tengu') {
      this.updateTenguBoss(boss, delta);
      return;
    }
    if (variant === 'demon') {
      this.updateDemonBoss(boss, delta);
      return;
    }
    if (variant === 'frost') {
      this.updateFrostBoss(boss, delta);
      return;
    }
    if (variant === 'dragon') {
      this.updateDragonBoss(boss, delta);
      return;
    }

    const windupUntil = boss.getData('windupUntil') || 0;
    const chargeUntil = boss.getData('chargeUntil') || 0;
    const stunUntil = boss.getData('stunUntil') || 0;

    if (now < windupUntil) {
      boss.body.velocity.set(0, 0);
      // 锁定: the lane points at wherever the player stood when the charge was
      // decided, so there is a beat of warning before the lunge.
      this.drawChargeTelegraph(boss);
      return;
    }

    if (now < chargeUntil) {
      const angle = boss.getData('chargeAngle') || 0;
      const dash = boss.getData('enraged') ? 600 : 520;
      boss.body.velocity.set(Math.cos(angle) * dash, Math.sin(angle) * dash);
      return;
    }

    if (now < stunUntil) {
      boss.body.velocity.set(0, 0);
      return;
    }

    // 狂暴: once the first dash ends, a charging boss is already winding up
    // the second one — one more lane to step out of before it rests.
    if (boss.getData('chargeFollow') && now >= stunUntil) {
      boss.setData('chargeFollow', 0);
      const follow = Math.atan2(this.player.y - boss.y, this.player.x - boss.x);
      boss.setData('nextAction', 'barrage');
      boss.setData('windupUntil', now + 360);
      boss.setData('chargeUntil', now + 360 + 500);
      boss.setData('stunUntil', now + 360 + 500 + 600);
      boss.setData('chargeAngle', follow);
      boss.setData('actionTimer', this.bossPace(boss, 1600));
      boss.setTint(0xff7a5a);
      const again = boss;
      this.time.delayedCall(360, () => {
        if (again.active) again.clearTint();
      });
      haptic('charge');
      return;
    }

    const angle = Math.atan2(this.player.y - boss.y, this.player.x - boss.x);
    const speed = (boss.getData('speed') || 52) * this.chillFactor(boss);
    boss.body.velocity.set(Math.cos(angle) * speed, Math.sin(angle) * speed);

    const timer = (boss.getData('actionTimer') || 0) - delta * this.bossHaste(boss);
    boss.setData('actionTimer', timer);
    if (timer > 0) return;

    if ((boss.getData('nextAction') || 'barrage') === 'charge') {
      boss.setData('nextAction', 'barrage');
      boss.setData('windupUntil', now + 520);
      boss.setData('chargeUntil', now + 520 + 560);
      boss.setData('stunUntil', now + 520 + 560 + 700);
      boss.setData('chargeAngle', angle);
      boss.setData('actionTimer', 1500);
      // 狂暴: the first dash is owed a second one straight after it.
      boss.setData('chargeFollow', boss.getData('enraged') ? 1 : 0);

      boss.setTint(0xff9db0);
      const sprite = boss;
      this.time.delayedCall(520, () => {
        if (sprite.active) sprite.clearTint();
      });
      haptic('charge');
    } else {
      boss.setData('nextAction', 'charge');
      boss.setData('windupUntil', now + 420);
      boss.setData('actionTimer', 1700);

      const sprite = boss;
      this.time.delayedCall(430, () => {
        if (sprite.active && this.running) this.bossBarrage(sprite);
      });
    }
  }

  /// 难度攻击: a boss's volleys hit harder in a higher danger, by the same
  /// share as its body does. At 危险1 the base number is left untouched.
  bossShotDamage(boss, fallback) {
    const base = boss.getData('shotDamage') || fallback;
    return Math.round(base * (this.difficulty.damage || 1));
  }

  bossBarrage(boss, count = 16, speed = 185, second = false) {
    const angle = Phaser.Math.Angle.Between(
      boss.x,
      boss.y,
      this.player.x,
      this.player.y
    );

    // A wider ring: the gaps between orbs are where a player lives, so a ring of
    // them turns a boss barrage into a real dodge.
    for (let i = 0; i < count; i++) {
      this.spawnOrb(
        boss.x,
        boss.y,
        angle + (i / count) * Math.PI * 2,
        speed,
        this.bossShotDamage(boss, 12)
      );
    }

    playFx(this, boss.x, boss.y, 'fx-circle', 2.0);
    haptic('impact');

    // 狂暴: a ring boss throws the ring twice — the second wave follows a
    // breath behind the first, so the same gap has to be taken twice in a row.
    const variant = boss.getData('variant') || 'charge';
    const doubles =
      variant === 'barrage' ||
      variant === 'slime' ||
      variant === 'demon' ||
      variant === 'dragon';
    if (!second && doubles && boss.getData('enraged')) {
      const sprite = boss;
      this.time.delayedCall(170, () => {
        if (sprite.active && this.running) {
          this.bossBarrage(sprite, count, Math.round(speed * 0.82), true);
        }
      });
    }
  }

  /// 弹幕之眼: it drifts at the player but never lunges, and answers with a
  /// three-beat rotation — sweeping beams, then a spiral of homing orbs, then a
  /// ring — so the only way through is to keep circling it.
  updateBarrageBoss(boss, delta) {
    const angle = Math.atan2(this.player.y - boss.y, this.player.x - boss.x);
    const speed = (boss.getData('speed') || 44) * this.chillFactor(boss);
    boss.body.velocity.set(Math.cos(angle) * speed, Math.sin(angle) * speed);

    const timer = (boss.getData('actionTimer') || 0) - delta * this.bossHaste(boss);
    boss.setData('actionTimer', timer);
    if (timer > 0) return;

    const step = ((boss.getData('step') || 0) + 1) % 3;
    boss.setData('step', step);

    boss.setTint(0xd9c3ff);
    const sprite = boss;
    this.time.delayedCall(200, () => {
      if (sprite.active) sprite.clearTint();
    });

    if (step === 0) {
      boss.setData('actionTimer', 2500);
      this.bossLaser(boss);
      return;
    }

    if (step === 1) {
      boss.setData('actionTimer', 1800);
      this.bossSpiral(boss);
      return;
    }

    boss.setData('actionTimer', 1600);
    this.time.delayedCall(240, () => {
      if (sprite.active && this.running) this.bossBarrage(sprite, 16, 180);
    });
  }

  /// 弹幕之眼's spiral: slow homing orbs fanned off-axis, curving in. They can be
  /// outrun, but only by moving, so standing still stops being a plan.
  bossSpiral(boss) {
    const count = 5;
    const speed = 138;
    const base = Phaser.Math.Angle.Between(
      boss.x,
      boss.y,
      this.player.x,
      this.player.y
    );
    const drift = (boss.getData('spiralDrift') || 0) + 0.5;
    boss.setData('spiralDrift', drift);

    for (let i = 0; i < count; i++) {
      const a = base + drift + (i - (count - 1) / 2) * 0.46;
      this.spawnHomingOrb(
        boss.x,
        boss.y,
        a,
        speed,
        this.bossShotDamage(boss, 7),
        2.1
      );
    }

    playFx(this, boss.x, boss.y, 'fx-circle', 1.8);
    playFx(this, boss.x, boss.y, 'fx-spark', 1.3);
    haptic('charge');
  }

  /// One orb that bends towards the player as it flies: fast enough to be a
  /// threat, slow enough to be outrun, so the player has to keep moving.
  spawnHomingOrb(x, y, angle, speed, damage, turn) {
    const shot = this.enemyShots.create(
      x + Math.cos(angle) * 18,
      y + Math.sin(angle) * 18,
      'proj-shuriken-magic'
    );
    if (!shot) return;

    shot.setDepth(6);
    if (this.anims && this.anims.exists('proj-shuriken-magic-anim')) {
      shot.play('proj-shuriken-magic-anim');
    }
    shot.setTint(0xc98bff);
    const bw = shot.width;
    const bh = shot.height;
    const r = Math.max(4, Math.round(Math.min(bw, bh) * 0.38));
    shot.body.setCircle(r, bw / 2 - r, bh / 2 - r);
    shot.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    shot.setData('damage', damage);
    shot.setData('age', 0);
    shot.setData('homing', true);
    shot.setData('turn', turn || 2);
    shot.setData('speed', speed);
  }

  /// Two beams pinned to the eye, sweeping round the arena while it drifts. The
  /// only safe place is behind them.
  bossLaser(boss) {
    const angle = Phaser.Math.Angle.Between(
      boss.x,
      boss.y,
      this.player.x,
      this.player.y
    );

    this.bossLasers = this.bossLasers || [];
    this.bossLasers.push({
      boss,
      gfx: this.add.graphics().setDepth(6),
      angle,
      spin: 1.15,
      until: this.time.now + 2000,
      nextHitAt: 0,
      damage: this.bossShotDamage(boss, 7)
    });

    haptic('charge');
    Sfx.zap();
  }

  updateBossLasers(dt) {
    if (!this.bossLasers || this.bossLasers.length === 0) return;

    const now = this.time.now;
    const width = 16;

    for (let i = this.bossLasers.length - 1; i >= 0; i--) {
      const laser = this.bossLasers[i];
      const boss = laser.boss;

      if (!boss || !boss.active || !this.running || now > laser.until) {
        laser.gfx.destroy();
        this.bossLasers.splice(i, 1);
        continue;
      }

      laser.angle += laser.spin * dt;

      const g = laser.gfx;
      g.clear();

      for (let beam = 0; beam < 2; beam++) {
        const a = laser.angle + beam * Math.PI;
        const ex = boss.x + Math.cos(a) * 900;
        const ey = boss.y + Math.sin(a) * 900;

        g.lineStyle(18, 0x8b3fd0, 0.14);
        g.lineBetween(boss.x, boss.y, ex, ey);
        g.lineStyle(6, 0xc98bff, 0.42);
        g.lineBetween(boss.x, boss.y, ex, ey);
        g.lineStyle(2, 0xf6e6ff, 0.85);
        g.lineBetween(boss.x, boss.y, ex, ey);

        // Only a player standing in the beam's lane is caught by it.
        const dx = this.player.x - boss.x;
        const dy = this.player.y - boss.y;
        const along = dx * Math.cos(a) + dy * Math.sin(a);
        const across = Math.abs(-dx * Math.sin(a) + dy * Math.cos(a));

        if (
          along > 0 &&
          across < width &&
          now >= laser.nextHitAt &&
          this.invulnLeft <= 0
        ) {
          laser.nextHitAt = now + 420;
          this.hurt(laser.damage);
        }
      }
    }
  }

  clearBossLasers() {
    for (const laser of this.bossLasers || []) {
      if (laser.gfx) laser.gfx.destroy();
    }
    this.bossLasers = [];
  }

  /// The lane the charge will take, drawn from the moment the charge is
  /// telegraphed until it fires.
  drawChargeTelegraph(boss) {
    if (!this.chargeTelegraph) {
      this.chargeTelegraph = this.add.graphics().setDepth(5);
    }

    const g = this.chargeTelegraph;
    const angle = boss.getData('chargeAngle') || 0;
    const len = 560;
    const ex = boss.x + Math.cos(angle) * len;
    const ey = boss.y + Math.sin(angle) * len;

    g.lineStyle(14, 0xff3d6e, 0.12);
    g.lineBetween(boss.x, boss.y, ex, ey);
    g.lineStyle(3, 0xff3d6e, 0.45);
    g.lineBetween(boss.x, boss.y, ex, ey);

    // A crosshair at the far end of the lane.
    g.lineStyle(2, 0xffd166, 0.5);
    g.strokeCircle(ex, ey, 16);
    g.lineBetween(ex - 22, ey, ex - 8, ey);
    g.lineBetween(ex + 8, ey, ex + 22, ey);
  }

  /// 召唤祭司: a slow chase, a thin ring, and every few seconds two of the wave's
  /// own monsters pulled out of thin air.
  updateSummonerBoss(boss, delta) {
    const now = this.time.now;
    const angle = Math.atan2(this.player.y - boss.y, this.player.x - boss.x);
    const speed = (boss.getData('speed') || 48) * this.chillFactor(boss);
    boss.body.velocity.set(Math.cos(angle) * speed, Math.sin(angle) * speed);

    if (now >= (boss.getData('summonAt') || 0)) {
      boss.setData('summonAt', now + this.bossPace(boss, 6200));
      this.bossSummon(boss);
    }

    const timer = (boss.getData('actionTimer') || 0) - delta * this.bossHaste(boss);
    boss.setData('actionTimer', timer);
    if (timer > 0) return;

    boss.setData('actionTimer', 2600);
    this.bossBarrage(boss, 8, 170);
  }

  /// Calls a couple of this wave's monsters around the summoner, never past the
  /// wave's own live ceiling.
  bossSummon(boss) {
    const plan = this.scalePlan(waveSpawnPlan(this.state.wave));
    // 狂暴: a raging summoner calls three in at once instead of two.
    const want = boss.getData('enraged') ? 3 : 2;
    const room = Math.max(
      0,
      Math.min(want, plan.cap - this.enemies.countActive(true))
    );
    if (room <= 0) return;

    const field = this.world;
    let spawned = 0;

    for (let i = 0; i < room; i++) {
      const typeKey = pickEnemyType(this.state.wave);
      const def = ENEMY_TYPES[typeKey];
      if (!def) continue;

      const a = Math.random() * Math.PI * 2;
      const x = Phaser.Math.Clamp(
        boss.x + Math.cos(a) * 60,
        30,
        field.width - 30
      );
      const y = Phaser.Math.Clamp(
        boss.y + Math.sin(a) * 60,
        30,
        field.height - 30
      );

      markDiscovered(typeKey);
      if (!this.makeEnemy(def, x, y)) continue;

      this.spawnBurst(x, y, 0xb07bff, 5);
      spawned += 1;
    }

    if (spawned === 0) return;

    haptic('charge');
    Sfx.zap();
    this.notify('召唤！', boss.x, boss.y - 24);
  }

  /// 巨蛙长老: it hops after the player, then squats into a marked spot and
  /// leaps onto it — rock spikes, a hard shake, and anything standing in the
  /// ring takes the hit.
  updateFrogBoss(boss, delta) {
    const now = this.time.now;
    const windupUntil = boss.getData('windupUntil') || 0;
    const leapUntil = boss.getData('leapUntil') || 0;
    const stunUntil = boss.getData('stunUntil') || 0;

    if (now < windupUntil) {
      boss.body.velocity.set(0, 0);
      this.drawSlamTelegraph(boss);
      return;
    }
    if (now < leapUntil) {
      // The leap is a tween on the body, so the steering stays out of it.
      boss.body.velocity.set(0, 0);
      return;
    }
    if (now < stunUntil) {
      boss.body.velocity.set(0, 0);
      return;
    }

    const angle = Math.atan2(this.player.y - boss.y, this.player.x - boss.x);
    const speed = (boss.getData('speed') || 58) * this.chillFactor(boss);
    boss.body.velocity.set(Math.cos(angle) * speed, Math.sin(angle) * speed);

    const timer = (boss.getData('actionTimer') || 0) - delta * this.bossHaste(boss);
    boss.setData('actionTimer', timer);
    if (timer > 0) return;

    const field = this.world;
    const tx = Phaser.Math.Clamp(
      this.player.x,
      34,
      Math.max(34, field.width - 34)
    );
    const ty = Phaser.Math.Clamp(
      this.player.y,
      34,
      Math.max(34, field.height - 34)
    );

    boss.setData('slamX', tx);
    boss.setData('slamY', ty);
    boss.setData('actionTimer', 1900);
    boss.setData('windupUntil', now + 560);
    boss.setData('leapUntil', now + 560 + 500);
    boss.setData('stunUntil', now + 560 + 500 + 520);
    boss.setTint(0xb8ffc0);
    const sprite = boss;
    this.time.delayedCall(520, () => {
      if (sprite.active) sprite.clearTint();
    });
    this.time.delayedCall(560, () => {
      if (!boss.active || !this.running || this.waveEnding) return;
      this.tweens.add({
        targets: boss,
        x: tx,
        y: ty,
        duration: 500,
        ease: 'Sine.in'
      });
    });
    this.time.delayedCall(1060, () => {
      if (!this.running || this.waveEnding) return;
      this.slamLanding(tx, ty, boss);
    });
    haptic('charge');
  }

  /// The ring on the floor where a leap is about to land.
  drawSlamTelegraph(boss) {
    if (!this.chargeTelegraph) {
      this.chargeTelegraph = this.add.graphics().setDepth(5);
    }

    const g = this.chargeTelegraph;
    const x = boss.getData('slamX') || boss.x;
    const y = boss.getData('slamY') || boss.y;
    const r = 112;

    g.lineStyle(14, 0x7dff8a, 0.12);
    g.strokeCircle(x, y, r);
    g.lineStyle(3, 0xffd166, 0.55);
    g.strokeCircle(x, y, r);
    g.lineStyle(2, 0xffffff, 0.45);
    g.strokeCircle(x, y, r * 0.35);
  }

  /// 砸地: the landing of a leap — rock spikes pushed up out of the dirt, a
  /// hard shake and a short hold, then the hit for anything in the ring.
  slamLanding(x, y, source) {
    const r = 112;
    const color = (source && source.getData('bossColor')) || 0x7dff8a;

    playFx(this, x, y + 6, 'fx-rock', 2.6);
    playFx(this, x, y, 'fx-circle', 2.6);
    this.spawnBurst(x, y, color, 16);

    this.cameras.main.shake(220, 0.009);
    this.hitStop(34);
    haptic('impact');

    if (
      this.running &&
      this.invulnLeft <= 0 &&
      Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y) <= r
    ) {
      this.hurt(((source && source.getData('damage')) || 10) * 1.6);
    }
  }

  /// 巨型史莱姆: slow and steady, answering with wide rings. It never
  /// stores anything up — the split at half health is its real second act.
  updateSlimeBoss(boss, delta) {
    const angle = Math.atan2(this.player.y - boss.y, this.player.x - boss.x);
    const speed = (boss.getData('speed') || 42) * this.chillFactor(boss);
    boss.body.velocity.set(Math.cos(angle) * speed, Math.sin(angle) * speed);

    const timer = (boss.getData('actionTimer') || 0) - delta * this.bossHaste(boss);
    boss.setData('actionTimer', timer);
    if (timer > 0) return;

    const step = ((boss.getData('step') || 0) + 1) % 2;
    boss.setData('step', step);
    boss.setData('actionTimer', 2400);

    boss.setTint(0x9fe8ff);
    const sprite = boss;
    this.time.delayedCall(220, () => {
      if (sprite.active) sprite.clearTint();
    });
    this.time.delayedCall(240, () => {
      if (!sprite.active || !this.running) return;
      this.bossBarrage(sprite, step === 0 ? 12 : 16, step === 0 ? 150 : 130);
    });
  }

  /// 分裂: at half health the giant slime tears open into a handful of small
  /// slimes. The wave stays a boss wave until the last of them is gone.
  splitBossSlime(boss) {
    const def = ENEMY_TYPES[boss.getData('splitType') || 'minislime'];
    const count = boss.getData('splitCount') || 4;
    const x = boss.x;
    const y = boss.y;
    const color = boss.getData('bossColor') || 0x6fd0ff;
    const field = this.world;
    let spawned = 0;

    if (def) {
      for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2 + 0.4;
        const sx = Phaser.Math.Clamp(
          x + Math.cos(a) * 46,
          24,
          Math.max(24, field.width - 24)
        );
        const sy = Phaser.Math.Clamp(
          y + Math.sin(a) * 46,
          24,
          Math.max(24, field.height - 24)
        );

        markDiscovered('minislime');
        const mini = this.makeEnemy(def, sx, sy);
        if (!mini) continue;

        mini.setData('bossAdd', 1);
        spawned += 1;
      }
    }

    this.slimeAdds = spawned;
    this.spawnBurst(x, y, color, 22);
    playFx(this, x, y, 'fx-water', 2.4);
    this.cameras.main.shake(200, 0.004);
    haptic('impact');
    this.notify('分裂！', x, y - 30);

    // The boss itself is gone without ending the wave: the small slimes carry
    // the fight from here.
    this.kill(boss);
    if (this.boss === boss) this.boss = null;
    if (spawned === 0) this.onBossDefeated();
  }

  /// 红天狗: it never walks in. It circles the player at arm's length, fans
  /// its feathers, then arms a line and dives straight down it before pulling
  /// back up to circle from the other side.
  updateTenguBoss(boss, delta) {
    const now = this.time.now;
    const windupUntil = boss.getData('windupUntil') || 0;
    const diveUntil = boss.getData('diveUntil') || 0;
    const speed = (boss.getData('speed') || 74) * this.chillFactor(boss);

    if (now < windupUntil) {
      boss.body.velocity.set(0, 0);
      this.drawChargeTelegraph(boss);
      return;
    }
    if (now < diveUntil) {
      const a = boss.getData('chargeAngle') || 0;
      const dive = boss.getData('enraged') ? 510 : 440;
      boss.body.velocity.set(Math.cos(a) * dive, Math.sin(a) * dive);
      return;
    }

    const angle = Math.atan2(this.player.y - boss.y, this.player.x - boss.x);
    const dist = Math.hypot(this.player.x - boss.x, this.player.y - boss.y);
    const orbit = boss.getData('orbit') || 1;
    const side = angle + (Math.PI / 2) * orbit;
    const push = dist > 220 ? 1 : dist < 150 ? -1 : 0;

    boss.body.velocity.set(
      Math.cos(side) * speed * 0.85 + Math.cos(angle) * speed * push,
      Math.sin(side) * speed * 0.85 + Math.sin(angle) * speed * push
    );

    const timer = (boss.getData('actionTimer') || 0) - delta * this.bossHaste(boss);
    boss.setData('actionTimer', timer);
    if (timer > 0) return;

    if ((boss.getData('nextAction') || 'fan') === 'fan') {
      boss.setData('nextAction', 'dive');
      boss.setData('actionTimer', 2100);
      this.bossFan(boss, 7, 1.15, 180);
      return;
    }

    boss.setData('nextAction', 'fan');
    boss.setData('actionTimer', 1700);
    boss.setData('windupUntil', now + 520);
    boss.setData('diveUntil', now + 520 + 480);
    boss.setData('chargeAngle', angle);
    boss.setData('orbit', orbit >= 0 ? -1 : 1);
    boss.setTint(0xffb0a0);
    const sprite = boss;
    this.time.delayedCall(520, () => {
      if (sprite.active) sprite.clearTint();
    });
    haptic('charge');
  }

  /// 扇风弹幕: a fan of orbs spread round the line to the player, wide enough
  /// that stepping sideways clears it and standing still does not.
  bossFan(boss, count = 7, spread = 1.2, speed = 180) {
    // 狂暴: a fanning boss spreads two more feathers.
    if (boss.getData('enraged')) count += 2;

    const angle = Math.atan2(this.player.y - boss.y, this.player.x - boss.x);
    const color = boss.getData('bossColor') || 0xff9a3f;
    const damage = this.bossShotDamage(boss, 8);
    const step = count > 1 ? spread / (count - 1) : 0;

    for (let i = 0; i < count; i++) {
      this.spawnOrb(
        boss.x,
        boss.y,
        angle + (i - (count - 1) / 2) * step,
        speed,
        damage
      );
    }

    const flash = this.add.circle(boss.x, boss.y, 22, color, 0.45).setDepth(4);
    this.tweens.add({
      targets: flash,
      alpha: 0,
      scale: 2.2,
      duration: 300,
      onComplete: () => flash.destroy()
    });
    haptic('charge');
  }

  /// 独眼魔王: three phases. Above two thirds it throws rings and spirals,
  /// between a third and two thirds it calls the horde in between rings, and
  /// under a third it gives up its patience and comes at double pace.
  updateDemonBoss(boss, delta) {
    const now = this.time.now;
    const maxHp = boss.getData('maxHp') || 1;
    const hp = boss.getData('hp') || 0;
    const frac = hp / maxHp;
    const want = frac > 0.66 ? 1 : frac > 0.33 ? 2 : 3;
    let num = boss.getData('phaseNum') || 0;

    if (num === 0) {
      num = 1;
      boss.setData('phaseNum', 1);
    }

    if (want !== num) {
      boss.setData('phaseNum', want);
      boss.setData('actionTimer', 800);
      num = want;

      if (want === 2) {
        boss.setData('summonAt', now + 1400);
        this.notify('独眼魔王 · 召唤', boss.x, boss.y - 34);
        playFx(this, boss.x, boss.y, 'fx-spirit', 2);
      } else {
        this.notify('独眼魔王 · 狂暴', boss.x, boss.y - 34);
        this.spawnBurst(boss.x, boss.y, 0xff5a3f, 18);
        this.cameras.main.shake(220, 0.006);
      }
      haptic('charge');
      Sfx.zap();
    }

    const rage = num === 3 ? 1.6 : 1;
    const angle = Math.atan2(this.player.y - boss.y, this.player.x - boss.x);
    const speed = (boss.getData('speed') || 48) * this.chillFactor(boss) * rage;
    boss.body.velocity.set(Math.cos(angle) * speed, Math.sin(angle) * speed);

    if (num === 2 && now >= (boss.getData('summonAt') || 0)) {
      boss.setData('summonAt', now + this.bossPace(boss, 5400));
      this.bossSummon(boss);
    }

    const timer = (boss.getData('actionTimer') || 0) - delta * this.bossHaste(boss);
    boss.setData('actionTimer', timer);
    if (timer > 0) return;

    const step = ((boss.getData('step') || 0) + 1) % 2;
    boss.setData('step', step);

    if (num === 1) {
      boss.setData('actionTimer', 1900);
      if (step === 0) this.bossBarrage(boss, 16, 175);
      else this.bossSpiral(boss);
    } else if (num === 2) {
      boss.setData('actionTimer', 2200);
      this.bossBarrage(boss, 12, 165);
    } else {
      boss.setData('actionTimer', 1250);
      if (step === 0) this.bossBarrage(boss, 14, 200);
      else this.bossSpiral(boss);
    }
  }

  /// 蓝龙 (and the fire-fan end of the dragon family): slow chase, and a
  /// fan of orbs one beat and a full ring the next.
  updateDragonBoss(boss, delta) {
    const angle = Math.atan2(this.player.y - boss.y, this.player.x - boss.x);
    const speed = (boss.getData('speed') || 54) * this.chillFactor(boss);
    boss.body.velocity.set(Math.cos(angle) * speed, Math.sin(angle) * speed);

    const timer = (boss.getData('actionTimer') || 0) - delta * this.bossHaste(boss);
    boss.setData('actionTimer', timer);
    if (timer > 0) return;

    const step = ((boss.getData('step') || 0) + 1) % 2;
    boss.setData('step', step);
    boss.setTint(0xffc4a0);
    const sprite = boss;
    this.time.delayedCall(200, () => {
      if (sprite.active) sprite.clearTint();
    });

    if (step === 0) {
      boss.setData('actionTimer', 2000);
      this.bossFan(boss, 7, 1.3, 170);
    } else {
      boss.setData('actionTimer', 2200);
      this.time.delayedCall(200, () => {
        if (sprite.active && this.running) this.bossBarrage(sprite, 14, 150);
      });
    }
  }

  /// 冰霜巨人: slow and heavy, it walks the hero down with a fan of ice
  /// shards that chill the feet on a hit. Once its health drops under two
  /// fifths it rages: the floor freezes behind each step, and the shards come
  /// as two fans at once, one either side of the line.
  updateFrostBoss(boss, delta) {
    const now = this.time.now;
    const angle = Math.atan2(this.player.y - boss.y, this.player.x - boss.x);
    const speed = (boss.getData('speed') || 40) * this.chillFactor(boss);
    boss.body.velocity.set(Math.cos(angle) * speed, Math.sin(angle) * speed);

    // 冰面: a raging giant leaves a frozen patch on every step it takes.
    if (boss.getData('enraged') && now >= (boss.getData('iceAt') || 0)) {
      boss.setData('iceAt', now + 420);
      this.dropIcePatch(boss.x, boss.y + 10);
    }

    const timer = (boss.getData('actionTimer') || 0) - delta * this.bossHaste(boss);
    boss.setData('actionTimer', timer);
    if (timer > 0) return;

    boss.setData('actionTimer', 2200);
    boss.setTint(0x9fe8ff);
    const sprite = boss;
    this.time.delayedCall(220, () => {
      if (sprite.active) sprite.clearTint();
    });
    this.time.delayedCall(260, () => {
      if (!sprite.active || !this.running) return;
      if (sprite.getData('enraged')) {
        // 狂暴: two fans at once, one either side of the line to the hero.
        this.bossIceFan(sprite, 5, 0.95, 175, -0.55);
        this.bossIceFan(sprite, 5, 0.95, 175, 0.55);
      } else {
        this.bossIceFan(sprite, 7, 1.25, 170, 0);
      }
    });
  }

  /// 冰晶碎片: a fan of ice shards thrown round the line to the player, each
  /// one slowing the hero's feet where it lands.
  bossIceFan(boss, count = 7, spread = 1.25, speed = 170, offset = 0) {
    const angle =
      Math.atan2(this.player.y - boss.y, this.player.x - boss.x) + offset;
    const color = boss.getData('bossColor') || 0x9fe8ff;
    const damage = this.bossShotDamage(boss, 6);
    const step = count > 1 ? spread / (count - 1) : 0;

    for (let i = 0; i < count; i++) {
      this.spawnIceShard(
        boss.x,
        boss.y,
        angle + (i - (count - 1) / 2) * step,
        speed,
        damage
      );
    }

    const flash = this.add.circle(boss.x, boss.y, 22, color, 0.45).setDepth(4);
    this.tweens.add({
      targets: flash,
      alpha: 0,
      scale: 2.2,
      duration: 300,
      onComplete: () => flash.destroy()
    });
    playFx(this, boss.x, boss.y, 'fx-ice', 1.5);
    haptic('charge');
  }

  spawnIceShard(x, y, angle, speed, damage) {
    const shot = this.enemyShots.create(
      x + Math.cos(angle) * 16,
      y + Math.sin(angle) * 16,
      'proj-icespike'
    );
    if (!shot) return;

    shot.setDepth(6);
    if (this.anims && this.anims.exists('proj-icespike-anim')) {
      shot.play('proj-icespike-anim');
    }
    shot.setTint(0xb8f0ff);
    const bw = shot.width;
    const bh = shot.height;
    const r = Math.max(4, Math.round(Math.min(bw, bh) * 0.32));
    shot.body.setCircle(r, bw / 2 - r, bh / 2 - r);
    shot.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    shot.setData('damage', damage);
    shot.setData('age', 0);
    shot.setData('homing', false);
    shot.setData('speed', speed);
    shot.setData('frost', 1);
  }

  /// 冰面: a frozen patch the raging frost giant leaves in its wake. It slows
  /// the hero while it stands and melts a few seconds later.
  dropIcePatch(x, y) {
    const W = this.world;
    const px = Phaser.Math.Clamp(
      x + Phaser.Math.Between(-10, 10),
      30,
      Math.max(30, W.width - 30)
    );
    const py = Phaser.Math.Clamp(
      y + Phaser.Math.Between(-4, 10),
      30,
      Math.max(30, W.height - 30)
    );
    const radius = 34;
    const ice = this.add
      .ellipse(px, py, radius * 2, radius * 1.25, 0x9fe8ff, 0.32)
      .setDepth(1);
    const shine = this.add
      .ellipse(px - 5, py - 3, radius * 1.15, radius * 0.5, 0xe6fbff, 0.35)
      .setDepth(1);

    this.icePatches.push({
      sprite: ice,
      shine,
      x: px,
      y: py,
      radius,
      until: this.time.now + 5000
    });

    // Keep the floor readable: the oldest patch melts first.
    while (this.icePatches.length > 8) {
      const old = this.icePatches.shift();
      if (old.sprite && old.sprite.active) old.sprite.destroy();
      if (old.shine && old.shine.active) old.shine.destroy();
    }
  }

  updateIcePatches() {
    if (!this.icePatches || this.icePatches.length === 0) return;

    const now = this.time.now;

    for (let i = this.icePatches.length - 1; i >= 0; i--) {
      const patch = this.icePatches[i];
      if (!patch.sprite || !patch.sprite.active) {
        this.icePatches.splice(i, 1);
        continue;
      }

      if (now >= patch.until) {
        const sprite = patch.sprite;
        const shine = patch.shine;
        this.icePatches.splice(i, 1);
        this.tweens.add({
          targets: [sprite, shine].filter(Boolean),
          alpha: 0,
          duration: 320,
          onComplete: () => {
            if (sprite && sprite.active) sprite.destroy();
            if (shine && shine.active) shine.destroy();
          }
        });
        continue;
      }

      // 冰面: standing on the ice slows the hero's feet.
      const dx = this.player.x - patch.x;
      const dy = this.player.y - patch.y;
      const rx = patch.radius;
      const ry = patch.radius * 0.62;
      if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) <= 1) {
        this.frostSlowUntil = Math.max(this.frostSlowUntil || 0, now + 220);
      }
    }
  }

  clearIcePatches() {
    for (const patch of this.icePatches || []) {
      if (patch.sprite && patch.sprite.active) patch.sprite.destroy();
      if (patch.shine && patch.shine.active) patch.shine.destroy();
    }
    this.icePatches = [];
  }

  onShotTouch(a, b) {
    const shot = a === this.player ? b : a;
    if (!this.running || !shot || shot === this.player || !shot.active) return;

    // Dashing carries the player clean through enemy fire, and the hurt
    // recovery window does the same: neither one takes the hit.
    if (this.invulnLeft > 0) return;

    // 铜镜: a tenth of every mirror on the shelf can throw a shot straight
    // back, with the shield sheet flaring at the hero.
    const mirrorChance = this.state.mirrorChance || 0;
    if (mirrorChance > 0 && Math.random() < mirrorChance) {
      playFx(this, this.player.x, this.player.y, 'fx-shield', 1.4);
      this.spawnBurst(shot.x, shot.y, 0xc9d6e2, 5);
      this.kill(shot);
      this.notify('反弹', this.player.x, this.player.y - 8);
      Sfx.clang(panFor(this.player.x, this.layout.width));
      return;
    }

    // 极限闪避: on the move, the phantom slips a tenth of all incoming fire.
    if (
      this.isMoving &&
      this.character.skill &&
      this.character.skill.key === 'phase' &&
      Math.random() < 0.1
    ) {
      this.spawnBurst(shot.x, shot.y, 0x8ef0ff, 3);
      this.kill(shot);
      this.notify('闪避', this.player.x, this.player.y);
      Sfx.click();
      return;
    }

    const damage = shot.getData('damage') || 7;
    // 章鱼墨汁: the ink splashes over the floor and sticks to the hero's feet.
    if (shot.getData('ink')) {
      this.inkUntil = this.time.now + 2200;
      this.spawnBurst(shot.x, shot.y, 0x8f7bff, 8);
      this.notify('墨汁糊脚', this.player.x, this.player.y - 6);
    } else if (shot.getData('frost')) {
      // 冰霜巨人: an ice shard bites in and freezes the hero's feet.
      this.frostSlowUntil = this.time.now + 1800;
      this.spawnBurst(shot.x, shot.y, 0x9fe8ff, 8);
      this.notify('冰霜减速', this.player.x, this.player.y - 6);
    } else {
      this.spawnBurst(shot.x, shot.y, 0xff3d8b, 4);
    }
    this.kill(shot);
    this.hurt(damage);
  }

  updateShots(delta) {
    const field = this.world;

    for (const shot of this.shotsCache || this.enemyShots.getChildren()) {
      if (!shot.active) continue;
      const age = (shot.getData('age') || 0) + delta;
      shot.setData('age', age);

      // 追踪弹: the orb bends towards the player, but only at a fixed turn rate,
      // so running sideways beats it and standing still does not.
      if (shot.getData('homing') && shot.body && shot.body.velocity) {
        const desired = Math.atan2(
          this.player.y - shot.y,
          this.player.x - shot.x
        );
        const current = Math.atan2(shot.body.velocity.y, shot.body.velocity.x);
        let diff = desired - current;

        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;

        const turn = shot.getData('turn') || 2;
        const speed = shot.getData('speed') || 140;
        const reach = turn * (delta / 1000);
        const step = Phaser.Math.Clamp(diff, -reach, reach);
        const heading = current + step;

        shot.setVelocity(
          Math.cos(heading) * speed,
          Math.sin(heading) * speed
        );
      }

      if (
        age > 5000 ||
        shot.x < -40 ||
        shot.y < -40 ||
        shot.x > field.width + 40 ||
        shot.y > field.height + 40
      ) {
        this.kill(shot);
      }
    }
  }

  updatePickups(dt) {
    if (this.pickups.length === 0) return;

    const px = this.player.x;
    const py = this.player.y;
    const radius = this.state.pickupRadius;

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pickup = this.pickups[i];
      if (!pickup.active) {
        this.pickups.splice(i, 1);
        continue;
      }

      const dx = px - pickup.x;
      const dy = py - pickup.y;
      const dist = Math.hypot(dx, dy) || 1;

      if (dist < radius && pickup.getData('kind') !== 'chest') {
        const pull = Phaser.Math.Clamp(1 - dist / radius, 0.2, 1);
        const speed = 170 + 430 * pull;
        pickup.x += (dx / dist) * speed * dt;
        pickup.y += (dy / dist) * speed * dt;

        // A chest carries its own glow, which has to travel with it.
        const glow = pickup.getData('glow');
        if (glow) glow.setPosition(pickup.x, pickup.y);
      }

      if (dist < 20) {
        this.collectPickup(pickup);
        this.hapticOnce('pickup', 70);
        this.pickups.splice(i, 1);
      }
    }
  }

  /// Banks one pickup as if the player had walked over it.
  collectPickup(pickup) {
    const kind = pickup.getData('kind');
    const value = pickup.getData('value') || 1;

    const glow = pickup.getData('glow');
    if (glow) glow.destroy();

    const frame = pickup.getData('frame');
    if (frame) frame.destroy();

    if (kind === 'chest') {
      this.openChest(pickup);
      pickup.destroy();
      return;
    }

    if (kind === 'smallchest') {
      this.openSmallChest(pickup);
      return;
    }

    if (kind === 'coin') {
      this.addCoins(value);
      Sfx.coin(panFor(pickup.x, this.layout.width));
    } else if (kind === 'heart' || kind === 'fruit') {
      this.healNow(value);
      if (kind === 'fruit') Sfx.heal();
    } else {
      this.addXp(value);
      Sfx.gem(panFor(pickup.x, this.layout.width));
    }

    pickup.destroy();
  }

  updateBullets(delta) {
    const field = this.world;
    const bounce = !!this.state.bounceShots;
    // A bouncing shot deserves the time to come back around.
    const life = bounce ? 2600 : 1700;

    for (const bullet of this.bulletsCache || this.bullets.getChildren()) {
      if (!bullet.active) continue;
      const age = (bullet.getData('age') || 0) + delta;
      bullet.setData('age', age);
      const tex = bullet.texture && bullet.texture.key;
      if (tex === 'bullet' || tex === 'disc' || tex === 'evo' || tex === 'pellet' || tex === 'spike') {
        bullet.rotation += delta * 0.02;
      }

      // 弹道: the shot leaves a short streak behind it, so a volley reads as a
      // stream of light rather than a line of dots. 特效上限: when the hit
      // effects already fill the screen the trail is the first thing dropped.
      if (
        this.time.now >= (bullet.getData('trailAt') || 0) &&
        (this.liveFx || 0) < 16 &&
        (this.liveTrails || 0) < 60
      ) {
        bullet.setData('trailAt', this.time.now + 40);
        this.bulletTrail(bullet);
      }

      // 弹射引擎: the arena's walls are mirrors rather than a bin.
      if (bounce) this.bounceBullet(bullet, field);

      if (
        age > life ||
        bullet.x < -30 ||
        bullet.y < -30 ||
        bullet.x > field.width + 30 ||
        bullet.y > field.height + 30
      ) {
        this.kill(bullet);
      }
    }
  }

  /// 弹道: one fading afterimage behind a shot. A bullet leaves a small dot of
  /// its own colour, an energy shot a wider glow, a rocket a puff of smoke and a
  /// thrown blade a dim copy of itself. The count is capped so a full volley of
  /// ten guns still costs almost nothing.
  bulletTrail(bullet) {
    const live = this.liveTrails || 0;
    if (live > 90) return;

    const style = bullet.getData('style') || 'bullet';
    const color = bullet.getData('color') || 0xfff3d6;
    const grow = bullet.scaleX || 1;
    this.liveTrails = live + 1;

    const release = (object) => {
      this.liveTrails = Math.max(0, (this.liveTrails || 1) - 1);
      object.destroy();
    };

    if (style === 'explosive') {
      const puff = this.add
        .circle(bullet.x, bullet.y, 5 * grow, 0xc7b49a, 0.42)
        .setDepth(6);
      this.tweens.add({
        targets: puff,
        scale: 2.2,
        alpha: 0,
        duration: 300,
        onComplete: () => release(puff)
      });
      return;
    }

    if (style === 'blade') {
      const ghost = this.add
        .image(bullet.x, bullet.y, bullet.texture.key)
        .setDepth(6)
        .setRotation(bullet.rotation || 0)
        .setScale(grow * 0.86)
        .setAlpha(0.42)
        .setTint(color);
      this.tweens.add({
        targets: ghost,
        alpha: 0,
        scale: grow * 0.5,
        duration: 170,
        onComplete: () => release(ghost)
      });
      return;
    }

    // 子弹 and 能量: a dot that shrinks away behind the shot; the energy one
    // starts wider so the trail reads as a beam.
    const dot = this.add
      .circle(
        bullet.x,
        bullet.y,
        (style === 'energy' ? 5 : 3) * grow,
        color,
        style === 'energy' ? 0.5 : 0.45
      )
      .setDepth(6);
    this.tweens.add({
      targets: dot,
      scale: 0.35,
      alpha: 0,
      duration: style === 'energy' ? 220 : 150,
      onComplete: () => release(dot)
    });
  }

  /// Turns a bullet around at the arena edge and makes the next leg hurt more.
  bounceBullet(bullet, field) {
    const body = bullet.body;
    if (!body) return;

    const left = 4;
    const right = field.width - 4;
    const top = (this.safeTop || 0) + 4;
    const bottom = field.height - 4;
    let bounced = false;

    if (bullet.x < left && body.velocity.x < 0) {
      bullet.x = left;
      body.velocity.x *= -1;
      bounced = true;
    } else if (bullet.x > right && body.velocity.x > 0) {
      bullet.x = right;
      body.velocity.x *= -1;
      bounced = true;
    }

    if (bullet.y < top && body.velocity.y < 0) {
      bullet.y = top;
      body.velocity.y *= -1;
      bounced = true;
    } else if (bullet.y > bottom && body.velocity.y > 0) {
      bullet.y = bottom;
      body.velocity.y *= -1;
      bounced = true;
    }

    if (!bounced) return;

    const bounces = (bullet.getData('bounces') || 0) + 1;
    bullet.setData('bounces', bounces);

    // Each reflection is worth a little more, up to a sane ceiling.
    if (bounces <= 6) {
      bullet.setData('damage', (bullet.getData('damage') || 1) * 1.15);
    }

    bullet.setRotation(Math.atan2(body.velocity.y, body.velocity.x));

    if (bounces === 1) {
      this.spawnBurst(bullet.x, bullet.y, 0x8fd8ff, 2);
      Sfx.click();
    }
  }

  updateWave(dt) {
    if (this.waveEnding || this.bossFight) return;
    this.state.waveLeft -= dt;
    if (this.state.waveLeft <= 0) {
      this.state.waveLeft = 0;
      this.endWave();
    }
  }

  updateRegen(dt) {
    const s = this.state;
    if (s.hp >= s.maxHp) return;

    if (s.regen > 0) {
      s.hp = Math.min(s.maxHp, s.hp + s.regen * dt);
    }

    // "Out of combat" healing only starts after a few quiet seconds.
    if (s.outRegen > 0 && this.time.now - this.lastHurtAt > 3000) {
      s.hp = Math.min(s.maxHp, s.hp + s.outRegen * dt);
    }
  }

  // ----------------------------------------------------------------- items

  /// Everything the shop sold, ticked once a frame. Passive items run their own
  /// little clocks; active items recharge and fire themselves when ready.
  updateItems(dt) {
    const owned = this.items;
    if (!owned) return;

    if (owned.frog) {
      const moving = this.joyDir.lengthSq() > 0.01;
      if (moving) this.frogCharge += dt;

      if (this.frogCharge >= frogInterval(owned.frog)) {
        this.frogCharge = 0;
        this.fart();
      }
    }

    if (owned.teapot) {
      this.teapotCharge += dt;
      const interval = teapotInterval(owned.teapot);

      if (this.teapotCharge >= interval) {
        this.teapotCharge -= interval;
        this.summonMouse();
      }
    }

    for (const key of Object.keys(owned)) {
      const def = ITEM_BY_KEY[key];
      if (!def || !def.active) continue;

      this.activeTimers[key] = (this.activeTimers[key] || 0) - dt;
      if (this.activeTimers[key] > 0) continue;

      this.activeTimers[key] =
        activeCooldown(key, owned[key]) * (this.state.cooldownMult || 1);
      this.triggerActive(key, owned[key]);
    }
  }

  triggerActive(key, stacks) {
    if (key === 'flamer') this.burstFlame(stacks);
    else if (key === 'mine') this.dropMine();
    else if (key === 'totem') this.healNow(12 + 4 * (stacks - 1));
    else if (key === 'emp') this.burstEmp(stacks);
    else if (key === 'chicken') this.squawk();
    else if (key === 'blackhole') this.spawnBlackhole();
    else if (key === 'lifepot') {
      // 生命药水: one long swallow, a third of the bar back at once.
      this.healNow(Math.round(this.state.maxHp * 0.3));
    }
  }

  /// 尖叫鸡: one scream, every enemy takes a little damage and flinches.
  squawk() {
    const damage = this.state.damage * 0.35 * this.engBonus();
    playFx(this, this.player.x, this.player.y, 'fx-circle', 2.4);
    playFx(this, this.player.x, this.player.y - 8, 'fx-spark', 1.4);

    for (const enemy of this.enemies.getChildren()) {
      if (!enemy.active) continue;
      enemy.setData('slowUntil', this.time.now + 3000);
      this.damageEnemy(enemy, damage);
    }

    // 尖叫: the scream itself is the ring of air around the hero — no whole
    // screen shake or flash, which fired every few seconds and wore thin.
    haptic('squeak');
    Sfx.zap();
  }

  /// 封印壶: a seal opens at a random spot, drags the horde in, then pops. The
  /// seal itself is the item-library picture of the gourd, spinning in place.
  spawnBlackhole() {
    const x = Phaser.Math.Clamp(
      this.player.x + Phaser.Math.Between(-120, 120),
      70,
      Math.max(80, this.world.width - 70)
    );
    const y = Phaser.Math.Clamp(
      this.player.y + Phaser.Math.Between(-120, 120),
      70,
      Math.max(80, this.world.height - 70)
    );

    const sprite = this.add
      .image(x, y, 'item-blackhole')
      .setDepth(5)
      .setScale(0.4)
      .setTint(0xb07bff);
    playFx(this, x, y, 'fx-circle', 1.6);

    this.blackholes.push({
      sprite,
      until: this.time.now + 1200,
      damage: this.state.damage * 1.2 * this.engBonus()
    });

    this.tweens.add({
      targets: sprite,
      scale: 2.2,
      angle: 360,
      duration: 1200,
      ease: 'Sine.in'
    });

    Sfx.zap();
  }

  updateBlackholes(delta) {
    if (this.blackholes.length === 0) return;

    const now = this.time.now;

    for (let i = this.blackholes.length - 1; i >= 0; i--) {
      const hole = this.blackholes[i];
      const sprite = hole.sprite;

      if (!sprite.active || now > hole.until) {
        if (sprite.active) {
          const radius = 120;
          this.spawnBurst(sprite.x, sprite.y, 0xb07bff, 12);

          for (const enemy of this.enemies.getChildren()) {
            if (!enemy.active) continue;
            if (
              Phaser.Math.Distance.Between(sprite.x, sprite.y, enemy.x, enemy.y) >
              radius
            ) {
              continue;
            }
            this.damageEnemy(enemy, hole.damage, summonElement('blackhole'));
          }

          this.tweens.add({
            targets: sprite,
            scale: 1.6,
            alpha: 0,
            duration: 200,
            onComplete: () => sprite.destroy()
          });
        }

        this.blackholes.splice(i, 1);
        Sfx.mine();
        continue;
      }

      for (const enemy of this.enemies.getChildren()) {
        if (!enemy.active || !enemy.body) continue;
        const dist = Phaser.Math.Distance.Between(
          sprite.x,
          sprite.y,
          enemy.x,
          enemy.y
        );
        if (dist > 240) continue;

        const angle = Math.atan2(sprite.y - enemy.y, sprite.x - enemy.x);
        enemy.body.velocity.set(Math.cos(angle) * 260, Math.sin(angle) * 260);
      }
    }
  }

  /// A melee swing: a wide arc that hits everything in front, throws it and
  /// leaves it staggering for a moment.
  swingWeapon(stats, target) {
    const base = Math.atan2(
      target.y - this.player.y,
      target.x - this.player.x
    );
    const r = stats.range;

    for (const enemy of this.enemies.getChildren()) {
      if (!enemy.active) continue;

      const dist = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        enemy.x,
        enemy.y
      );
      if (dist > r + 16) continue;

      const angle = Math.atan2(
        enemy.y - this.player.y,
        enemy.x - this.player.x
      );
      if (Math.abs(Phaser.Math.Angle.Wrap(angle - base)) > 1.3) continue;

      this.damageEnemy(enemy, stats.damage, stats.element || null);
      enemy.setData('knockUntil', this.time.now + 420);
      enemy.setData('knockX', Math.cos(angle));
      enemy.setData('knockY', Math.sin(angle));
      // The shove is followed by a stagger, so the pan really does hold a lane.
      enemy.setData('slowUntil', this.time.now + 650);
    }

    playFx(
      this,
      this.player.x + Math.cos(base) * r * 0.55,
      this.player.y + Math.sin(base) * r * 0.55,
      'fx-slash',
      2.2,
      base
    );
    Sfx.clang(panFor(this.player.x, this.layout.width));
    this.hapticOnce('impact', 120);
  }

  /// 闪电法杖: bolts fall on a few random enemies in range.
  smiteWeapon(stats) {
    const pool = [];

    for (const enemy of this.enemies.getChildren()) {
      if (!enemy.active) continue;
      const dist = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        enemy.x,
        enemy.y
      );
      if (dist > stats.range) continue;
      pool.push(enemy);
    }

    // 雷电流 2 件 and 雷遁卷轴 each add one more bolt to the storm.
    const extra = (this.state.thunderChain || 0) + (this.schoolTier('thunder') >= 2 ? 1 : 0);
    const count = Math.min(stats.count + extra, pool.length);

    for (let i = 0; i < count; i++) {
      const enemy = pool.splice(Phaser.Math.Between(0, pool.length - 1), 1)[0];

      // 落雷: the thunder sheet falls on the enemy from the top of the arena.
      playFx(this, enemy.x, enemy.y - 8, 'fx-thunder', 1.6);
      this.spawnBurst(enemy.x, enemy.y, 0xffee88, 3);
      this.damageEnemy(enemy, stats.damage, stats.element || null);
    }

    if (count > 0) Sfx.zap();
  }

  /// 毒液蘑菇: a wide puddle of poison at the player's feet, big enough to close
  /// a lane rather than be walked around.
  dropPoisonPool(stats) {
    // 毒液蘑菇: the puddle gushes up out of the floor as a plant sheet, then
    // settles into the pool that stays behind. 水壶 widens its reach.
    playFx(this, this.player.x, this.player.y, 'fx-plant', 1.8);
    const radius = Math.round(66 * (this.state.plantRange || 1));
    const pool = this.add
      .circle(this.player.x, this.player.y, radius, 0x9be564, 0.28)
      .setDepth(1);

    this.poisonPools.push({
      sprite: pool,
      radius,
      damage: stats.damage,
      // 毒液蘑菇: the pool is poison itself, so standing in it stacks the element.
      element: stats.element || 'poison',
      until: this.time.now + 6000,
      tickAt: 0
    });

    if (this.poisonPools.length > 5) {
      const old = this.poisonPools.shift();
      old.sprite.destroy();
    }
  }

  updatePoisonPools(delta) {
    if (this.poisonPools.length === 0) return;

    const now = this.time.now;

    for (let i = this.poisonPools.length - 1; i >= 0; i--) {
      const pool = this.poisonPools[i];

      if (!pool.sprite.active || now > pool.until) {
        if (pool.sprite.active) {
          const sprite = pool.sprite;
          this.tweens.add({
            targets: sprite,
            alpha: 0,
            duration: 260,
            onComplete: () => sprite.destroy()
          });
        }
        this.poisonPools.splice(i, 1);
        continue;
      }

      if (now < pool.tickAt) continue;
      pool.tickAt = now + 500;

      for (const enemy of this.enemies.getChildren()) {
        if (!enemy.active) continue;
        if (
          Phaser.Math.Distance.Between(
            pool.sprite.x,
            pool.sprite.y,
            enemy.x,
            enemy.y
          ) > (pool.radius || 74) * 1.12
        ) {
          continue;
        }

        enemy.setData('slowUntil', now + 1200);
        this.damageEnemy(enemy, pool.damage, pool.element || null);
      }
    }
  }

  /// 仙人掌: planted where the player stands, pricks anyone who touches it.
  placeCactusWeapon(stats) {
    if (this.cactuses.length >= 3) {
      const old = this.cactuses.shift();
      old.sprite.destroy();
    }

    const sprite = this.add
      .image(this.player.x, this.player.y, 'item-cactus')
      .setOrigin(0.5, 0.8)
      .setScale(1.6)
      .setDepth(4)
      .setTint(0x9be564);

    // 地刺: the ground cracks open as the cactus is planted.
    playFx(this, this.player.x, this.player.y + 6, 'fx-rock', 1.3);

    this.cactuses.push({
      sprite,
      damage: stats.damage,
      element: stats.element || null,
      reach: 46 * (this.state.plantRange || 1),
      tickAt: 0,
      until: this.time.now + 12000
    });

    this.tweens.add({
      targets: sprite,
      scale: { from: 0.4, to: 1 },
      duration: 220,
      ease: 'Back.out'
    });
  }

  updateCacti(delta) {
    if (this.cactuses.length === 0) return;

    const now = this.time.now;

    for (let i = this.cactuses.length - 1; i >= 0; i--) {
      const cactus = this.cactuses[i];

      if (!cactus.sprite.active || now > cactus.until) {
        if (cactus.sprite.active) {
          const sprite = cactus.sprite;
          this.tweens.add({
            targets: sprite,
            alpha: 0,
            duration: 220,
            onComplete: () => sprite.destroy()
          });
        }
        this.cactuses.splice(i, 1);
        continue;
      }

      if (now < cactus.tickAt) continue;
      cactus.tickAt = now + 500;

      for (const enemy of this.enemies.getChildren()) {
        if (!enemy.active) continue;
        const dist = Phaser.Math.Distance.Between(
          cactus.sprite.x,
          cactus.sprite.y,
          enemy.x,
          enemy.y
        );
        if (dist > (cactus.reach || 46)) continue;

        const angle = Math.atan2(
          enemy.y - cactus.sprite.y,
          enemy.x - cactus.sprite.x
        );
        enemy.setData('knockUntil', now + 200);
        enemy.setData('knockX', Math.cos(angle));
        enemy.setData('knockY', Math.sin(angle));
        this.damageEnemy(enemy, cactus.damage, cactus.element || null);
      }
    }
  }

  /// 回旋镖: flies out, turns around, hits everything again on the way back.
  throwBoomerang(stats, target) {
    const angle = Math.atan2(
      target.y - this.player.y,
      target.x - this.player.x
    );

    const sprite = this.add
      .image(this.player.x, this.player.y, stats.def.projectile || 'proj-bigshuriken')
      .setDepth(9)
      .setRotation(angle)
      .setTint(stats.def.color);
    if (this.anims && this.anims.exists(`${stats.def.projectile || 'proj-bigshuriken'}-anim`)) {
      sprite.play(`${stats.def.projectile || 'proj-bigshuriken'}-anim`);
    }

    // 巨大化核心 grows the boomerang too, and its hitbox with it.
    const grow = this.state.giantShots ? 1.9 : 1;
    if (grow > 1) sprite.setScale(grow);

    this.boomerangs.push({
      sprite,
      angle,
      speed: stats.speed,
      travelled: 0,
      outLimit: Math.min(stats.range, 240),
      phase: 'out',
      damage: stats.damage,
      element: stats.element || null,
      reach: 26 * grow,
      hit: new Set()
    });

    Sfx.shoot('blade', panFor(this.player.x, this.layout.width));
    this.muzzleFlash(stats, angle);
  }

  updateBoomerangs(delta) {
    if (this.boomerangs.length === 0) return;

    const dt = delta / 1000;

    for (let i = this.boomerangs.length - 1; i >= 0; i--) {
      const b = this.boomerangs[i];
      const sprite = b.sprite;

      if (!sprite.active) {
        this.boomerangs.splice(i, 1);
        continue;
      }

      if (b.phase === 'out') {
        sprite.x += Math.cos(b.angle) * b.speed * dt;
        sprite.y += Math.sin(b.angle) * b.speed * dt;
        b.travelled += b.speed * dt;

        if (b.travelled >= b.outLimit) {
          b.phase = 'back';
          b.hit.clear();
        }
      } else {
        const dx = this.player.x - sprite.x;
        const dy = this.player.y - sprite.y;
        const dist = Math.hypot(dx, dy) || 1;

        sprite.x += (dx / dist) * b.speed * dt;
        sprite.y += (dy / dist) * b.speed * dt;

        if (dist < 26) {
          sprite.destroy();
          this.boomerangs.splice(i, 1);
          continue;
        }
      }

      sprite.rotation += dt * 12;

      for (const enemy of this.enemies.getChildren()) {
        if (!enemy.active || b.hit.has(enemy)) continue;
        if (
          Phaser.Math.Distance.Between(sprite.x, sprite.y, enemy.x, enemy.y) >
          (b.reach || 26)
        ) {
          continue;
        }

        b.hit.add(enemy);
        this.damageEnemy(enemy, b.damage, b.element || null);
      }
    }
  }

  /// 狂躁症药丸 pays its price here: a sliver of health, no i-frames.
  drainHp(amount) {
    const s = this.state;
    s.hp = Math.max(0, s.hp - amount);
    if (s.hp <= 0) this.gameOver();
  }

  /// 幸运硬币's price: every attack has a small chance of costing two coins.
  spendAttackCoins() {
    const s = this.state;
    if (s.coins < 2) return;

    s.coins -= 2;
  }

  /// 固定炮塔: one deployment per stack, planted around the player as the wave
  /// begins and packed away the moment it ends.
  spawnWaveTurrets() {
    const stacks = this.items ? this.items.turret || 0 : 0;
    if (stacks <= 0) return;

    // 召唤流 4 件 adds a lantern to the ring; 固定炮塔's own stacks still cap.
    const field = this.world;
    const count = Math.min(2, stacks) + (this.schoolTier('summon') >= 4 ? 1 : 0);
    const base = Math.random() * Math.PI * 2;

    for (let i = 0; i < count; i++) {
      const angle = base + (i / count) * Math.PI * 2;
      const x = Phaser.Math.Clamp(
        this.player.x + Math.cos(angle) * 46,
        28,
        field.width - 28
      );
      const y = Phaser.Math.Clamp(
        this.player.y + Math.sin(angle) * 46,
        28,
        field.height - 28
      );

      const turret = this.add
        .image(x, y, 'item-turret')
        .setDepth(4)
        .setScale(0.3)
        .setTint(0xffd166);
      turret.setData('cool', 400);
      turret.setData('stacks', stacks);

      this.tweens.add({
        targets: turret,
        scale: 1.2,
        duration: 220,
        ease: 'Back.out'
      });

      this.turrets.push(turret);
      this.spawnBurst(x, y, 0xe8b34b, 4);
    }

    Sfx.buy();
  }

  clearTurrets() {
    for (const turret of this.turrets) {
      if (!turret.active) continue;
      this.tweens.killTweensOf(turret);
      this.spawnBurst(turret.x, turret.y, 0xe8b34b, 4);
      turret.destroy();
    }
    this.turrets = [];
  }

  updateTurrets(delta) {
    if (this.turrets.length === 0) return;

    for (let i = this.turrets.length - 1; i >= 0; i--) {
      const turret = this.turrets[i];
      if (!turret.active) {
        this.turrets.splice(i, 1);
        continue;
      }

      const target = this.nearestEnemyFrom(turret.x, turret.y, 300);
      if (!target) continue;

      turret.setRotation(
        Phaser.Math.Angle.Between(turret.x, turret.y, target.x, target.y) +
          Math.PI / 2
      );

      const cool = (turret.getData('cool') || 0) - delta;
      if (cool > 0) {
        turret.setData('cool', cool);
        continue;
      }

      const stacks = turret.getData('stacks') || 1;
      // 宠物项圈 speeds every summon, turrets included.
      const rate = this.state.minionRate || 1;
      turret.setData(
        'cool',
        Math.max(200, (620 - 120 * (stacks - 1)) * rate)
      );
      this.fireTurret(turret, target, stacks);
    }
  }

  fireTurret(turret, target, stacks) {
    if (!this.running) return;

    const angle = Phaser.Math.Angle.Between(
      turret.x,
      turret.y,
      target.x,
      target.y
    );

    const bullet = this.bullets.create(
      turret.x + Math.cos(angle) * 14,
      turret.y + Math.sin(angle) * 14,
      'proj-energyball'
    );
    if (!bullet) return;

    bullet.setDepth(7);
    bullet.setRotation(angle);
    if (this.anims && this.anims.exists('proj-energyball-anim')) {
      bullet.play('proj-energyball-anim');
    }
    const bw = bullet.width;
    const bh = bullet.height;
    const r = Math.max(3, Math.round(Math.min(bw, bh) * 0.34));
    bullet.body.setCircle(r, bw / 2 - r, bh / 2 - r);
    bullet.setVelocity(Math.cos(angle) * 580, Math.sin(angle) * 580);
    // 召唤流 2 件 lifts every summon — the lantern's shot included, and
    // 工程学 lifts the whole battery with it.
    const summonBonus = (this.schoolTier('summon') >= 2 ? 1.25 : 1) * this.engBonus();
    bullet.setData('damage', this.state.damage * 0.5 * stacks * summonBonus);
    bullet.setData('pierce', 0);
    bullet.setData('slow', 0);
    bullet.setData('element', summonElement('turret'));
    bullet.setData('weapon', 'turret');
    bullet.setData('style', 'energy');
    bullet.setData('color', 0x63ffe0);
    bullet.setData('splash', 0);
    bullet.setData('hits', []);
    bullet.setData('age', 0);
  }

  // ------------------------------------------------------------ companions

  /// Keeps one visible entity per summon item — the pet rat, the orbiting orb,
  /// the guard drone. Rebuilt whenever a summon item is bought.
  syncCompanions() {
    for (const companion of this.companions) {
      if (companion.sprite) {
        this.tweens.killTweensOf(companion.sprite);
        companion.sprite.destroy();
      }
      if (companion.glow) companion.glow.destroy();
      if (companion.body) companion.body.destroy();
    }
    this.companions = [];

    // 召唤流 4 件 gives every summon one more body.
    const extra = this.schoolTier('summon') >= 4 ? 1 : 0;

    const pets = Math.min(2, this.items.pet || 0) + (this.items.pet ? extra : 0);
    for (let i = 0; i < pets; i++) {
      const sprite = this.add
        .image(this.player.x, this.player.y + 20, 'item-pet')
        .setDepth(11)
        .setTint(0xffd166)
        .setScale(0.72);

      this.companions.push({
        kind: 'pet',
        sprite,
        phase: Math.random() * Math.PI * 2,
        state: 'follow',
        readyAt: 0
      });
    }

    const orbs = Math.min(2, this.items.orb || 0) + (this.items.orb ? extra : 0);
    for (let i = 0; i < orbs; i++) {
      const sprite = this.add
        .image(this.player.x, this.player.y, 'item-orb')
        .setDepth(11)
        .setScale(0.9)
        .setTint(0x8fd8ff);

      this.companions.push({
        kind: 'orb',
        sprite,
        glow: null,
        angle: (i / Math.max(1, orbs)) * Math.PI * 2,
        readyAt: 0
      });
    }

    const drones = Math.min(2, this.items.drone || 0) + (this.items.drone ? extra : 0);
    for (let i = 0; i < drones; i++) {
      const sprite = this.add
        .image(this.player.x, this.player.y - 32, 'item-drone')
        .setDepth(11)
        .setScale(0.85)
        .setTint(0x63ffe0);

      this.companions.push({
        kind: 'drone',
        sprite,
        body: null,
        angle: i * Math.PI,
        readyAt: 0
      });
    }
  }

  updateCompanions(delta) {
    if (this.companions.length === 0) return;

    const px = this.player.x;
    const py = this.player.y;

    for (const companion of this.companions) {
      if (companion.kind === 'pet') this.updatePet(companion, delta, px, py);
      else if (companion.kind === 'orb') this.updateOrb(companion, delta, px, py);
      else if (companion.kind === 'drone') {
        this.updateDrone(companion, delta, px, py);
      }
    }
  }

  /// 宠物鼠: trots around the player, then leaps at anything close and bites it
  /// before trotting back.
  updatePet(pet, delta, px, py) {
    if (pet.state === 'leap') return;

    const target = this.nearestEnemyFrom(px, py, 165);

    if (target && this.time.now >= pet.readyAt) {
      pet.state = 'leap';
      pet.readyAt = this.time.now + 1000 * (this.state.minionRate || 1);

      const tx = target.x;
      const ty = target.y;

      this.tweens.add({
        targets: pet.sprite,
        x: tx,
        y: ty,
        scale: 1.15,
        duration: 180,
        ease: 'Quad.out',
        onComplete: () => {
          if (target.active && this.running) {
            const summonBonus = (this.schoolTier('summon') >= 2 ? 1.25 : 1) * this.engBonus();
            this.damageEnemy(
              target,
              this.state.damage * 0.9 * summonBonus,
              summonElement('pet')
            );
            // 爪击: the pet's bite leaves its claws on the body.
            playFx(this, tx, ty, 'fx-claw-double', 1.3, Math.random() * 6.28);
            this.spawnBurst(tx, ty, 0xffd166, 4);
          }

          this.tweens.add({
            targets: pet.sprite,
            scale: 0.72,
            duration: 160,
            onComplete: () => {
              pet.state = 'follow';
            }
          });
        }
      });
      return;
    }

    pet.phase += delta / 650;
    const tx = px + Math.cos(pet.phase) * 28;
    const ty = py + Math.sin(pet.phase) * 17 + 10;
    const k = Math.min(1, delta / 90);

    pet.sprite.x += (tx - pet.sprite.x) * k;
    pet.sprite.y += (ty - pet.sprite.y) * k;
  }

  /// 环绕光球: circles the player and burns whatever it touches.
  updateOrb(orb, delta, px, py) {
    orb.angle += delta * 0.0024;

    const x = px + Math.cos(orb.angle) * 52;
    const y = py + Math.sin(orb.angle) * 42;

    orb.sprite.setPosition(x, y);
    if (orb.glow) orb.glow.setPosition(x, y);

    if (this.time.now < orb.readyAt) return;

    for (const enemy of this.enemies.getChildren()) {
      if (!enemy.active) continue;
      if (Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y) > 22) continue;

      orb.readyAt = this.time.now + 260 * (this.state.minionRate || 1);
      const summonBonus = (this.schoolTier('summon') >= 2 ? 1.25 : 1) * this.engBonus();
      this.damageEnemy(
        enemy,
        this.state.damage * 0.5 * summonBonus,
        summonElement('orb')
      );
      this.spawnBurst(x, y, 0x8fd8ff, 3);
      break;
    }
  }

  /// 守卫无人机: hovers over the player and cuts down the nearest enemy with a
  /// visible beam.
  updateDrone(drone, delta, px, py) {
    drone.angle += delta * 0.0012;

    const x = px + Math.cos(drone.angle) * 36;
    const y = py - 30 + Math.sin(drone.angle * 1.6) * 10;

    if (drone.body) drone.body.setPosition(x, y);
    if (drone.sprite) drone.sprite.setPosition(x, y);

    if (this.time.now < drone.readyAt) return;

    const target = this.nearestEnemyFrom(x, y, 340);
    if (!target) return;

    drone.readyAt = this.time.now + 700 * (this.state.minionRate || 1);

    // 守卫纸鹤: the shot is a spark sheet at the target where the old drawn
    // beam used to be.
    playFx(this, target.x, target.y, 'fx-spark', 1.2);
    this.spawnBurst(target.x, target.y, 0xf2c14e, 4);
    const summonBonus = (this.schoolTier('summon') >= 2 ? 1.25 : 1) * this.engBonus();
    this.damageEnemy(
      target,
      this.state.damage * 0.45 * summonBonus,
      summonElement('drone')
    );
    Sfx.hit(panFor(target.x, this.layout.width));
  }

  /// Two identical guns at the same rarity pulse in the weapon bar, so the
  /// player notices there is a merge waiting in the shop.
  drawMergeHints() {
    const g = this.mergeGfx;
    if (!g) return;

    g.clear();

    const pairs = this.mergeablePairs();
    if (pairs.length === 0) return;

    const pulse = 0.5 + 0.5 * Math.sin(this.time.now / 180);

    for (const pair of pairs) {
      for (const index of [pair.a, pair.b]) {
        const pos = this.slotPositions[index];
        if (!pos) continue;

        g.lineStyle(3, 0xffd166, 0.3 + 0.55 * pulse);
        g.strokeCircle(pos.x, pos.y, pos.r + 3 + 2 * pulse);
      }
    }
  }

  /// The nearest live enemy to an arbitrary point, used by turrets and companions.
  nearestEnemyFrom(x, y, range) {
    let best = null;
    let bestDist = range;

    const list = this.enemiesCache || this.enemies.getChildren();
    for (const enemy of list) {
      if (!enemy.active) continue;
      const d = Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y);
      if (d < bestDist) {
        bestDist = d;
        best = enemy;
      }
    }
    return best;
  }

  /// 喷火器: a ring of fire around the player.
  burstFlame(stacks) {
    const x = this.player.x;
    const y = this.player.y;
    const radius = 110 + 20 * stacks;
    const damage = this.state.damage * (0.5 + 0.2 * stacks) * this.engBonus();

    playFx(this, this.player.x, this.player.y, 'fx-flam', 2.2);
    playFx(this, this.player.x, this.player.y, 'fx-circle', 2.4);
    this.spawnBurst(x, y, 0xff9a3f, 8);

    for (const enemy of this.enemies.getChildren()) {
      if (!enemy.active) continue;
      if (Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y) > radius) continue;
      this.damageEnemy(enemy, damage, summonElement('flamer'));
    }

    Sfx.flame();
  }

  /// 引爆符: a little bomb from the item library left on the floor.
  dropMine() {
    const mine = this.add
      .image(this.player.x, this.player.y, 'item-mine')
      .setDepth(4)
      .setScale(1.1)
      .setTint(0xff8a7a);
    mine.setData('age', 0);
    this.mines.push(mine);

    this.tweens.add({
      targets: mine,
      alpha: 0.35,
      duration: 380,
      yoyo: true,
      repeat: -1
    });

    Sfx.click();
  }

  updateMines(dt) {
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const mine = this.mines[i];
      if (!mine.active) {
        this.mines.splice(i, 1);
        continue;
      }

      const age = (mine.getData('age') || 0) + dt;
      mine.setData('age', age);

      let trigger = age > 8;
      if (!trigger) {
        for (const enemy of this.enemies.getChildren()) {
          if (!enemy.active) continue;
          const d = Phaser.Math.Distance.Between(
            mine.x,
            mine.y,
            enemy.x,
            enemy.y
          );
          if (d < 34) {
            trigger = true;
            break;
          }
        }
      }

      if (!trigger) continue;
      this.mines.splice(i, 1);
      this.explodeMine(mine);
    }
  }

  explodeMine(mine) {
    const x = mine.x;
    const y = mine.y;
    this.tweens.killTweensOf(mine);
    mine.destroy();

    const radius = 76;
    const damage = this.state.damage * 1.3 * this.engBonus();

    // 引爆符: the blast sheet opens with the flame sheet and leaves smoke
    // behind it, scaled to its own reach.
    this.explosionFx(x, y, radius);
    this.spawnBurst(x, y, 0xff7a1f, 10);

    for (const enemy of this.enemies.getChildren()) {
      if (!enemy.active) continue;
      if (Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y) > radius) continue;
      this.damageEnemy(enemy, damage);
    }

    Sfx.mine();
  }

  /// 电磁脉冲: a shockwave that damages and slows the whole crowd.
  burstEmp(stacks) {
    const x = this.player.x;
    const y = this.player.y;
    const radius = 210 + 30 * stacks;
    const damage = this.state.damage * (0.45 + 0.15 * stacks) * this.engBonus();

    // 雷遁符: a bolt of thunder and a ring thrown wide, so the shockwave
    // reads as the whole crowd being caught at once.
    playFx(this, x, y, 'fx-thunder', 2.0);
    playFx(this, x, y, 'fx-circle', 2.6);
    this.spawnBurst(x, y, 0x8fd8ff, 8);

    for (const enemy of this.enemies.getChildren()) {
      if (!enemy.active) continue;
      if (Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y) > radius) continue;

      enemy.setData('slowUntil', this.time.now + 3000);
      this.damageEnemy(enemy, damage, summonElement('emp'));
    }

    Sfx.zap();
  }

  healNow(amount) {
    const before = this.state.hp;
    this.state.hp = Math.min(this.state.maxHp, this.state.hp + amount);
    if (this.state.hp > before) {
      const x = this.player.x;
      const y = this.player.y - 14;
      // 回血: a spark of light and a green number over the hero.
      playFx(this, x, y + 12, 'fx-spark', 1.2);
      this.healNumber(x, y, Math.round(this.state.hp - before));
    }
    Sfx.heal();
  }

  /// 回血数字: a green number rising over the hero, the mirror of the damage
  /// numbers, so every heal reads at a glance.
  healNumber(x, y, amount) {
    if (!this.running || amount <= 0) return;
    const scale = this.layout.uiScale;
    const label = this.add
      .text(x, y, `+${amount}`, {
        fontFamily: FONT,
        fontSize: `${Math.max(10, Math.round(14 * scale))}px`,
        color: '#39ff9e',
        fontStyle: 'bold',
        stroke: '#04140c',
        strokeThickness: 3
      })
      .setOrigin(0.5)
      .setDepth(30);

    this.tweens.add({
      targets: label,
      y: y - 30,
      alpha: 0,
      duration: 620,
      ease: 'Cubic.out',
      onComplete: () => label.destroy()
    });
  }

  /// 发条青蛙: a puff of green gas at the player's feet. Whatever is standing in
  /// it takes a hit and crawls out of it slowed.
  fart() {
    const x = this.player.x;
    const y = this.player.y;
    const stacks = this.items.frog || 1;

    const radius = 88 + 8 * stacks;
    const damage = this.state.damage * (0.55 + 0.25 * stacks) * this.engBonus();

    // 式神蛙: the gas puffs out of the floor as plant sheets round the hero.
    const puffs = 5;
    for (let i = 0; i < puffs; i++) {
      const angle = (i / puffs) * Math.PI * 2 + Math.random();
      playFx(
        this,
        x + Math.cos(angle) * radius * 0.4,
        y + Math.sin(angle) * radius * 0.4,
        'fx-plant',
        1.2,
        angle
      );
    }
    playFx(this, x, y, 'fx-circle', 1.8);

    for (const enemy of this.enemies.getChildren()) {
      if (!enemy.active) continue;
      const dist = Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y);
      if (dist > radius) continue;

      enemy.setData('slowUntil', this.time.now + 1400);
      this.damageEnemy(enemy, damage, summonElement('frog'));
    }

    haptic('fart');
  }

  /// 尖叫的茶壶: a mouse pops up somewhere on the floor. It is quick, it pays coins
  /// when it dies, and it bites whoever it reaches.
  summonMouse() {
    const def = ENEMY_TYPES.mouse;
    if (!def) return;

    markDiscovered('mouse');

    // Two pests at a time is plenty: a crowd of them would be unreadable.
    let live = 0;
    for (const enemy of this.enemies.getChildren()) {
      if (enemy.active && enemy.getData('teapot')) live += 1;
    }
    if (live >= 2) return;

    // 鸣笛壶: the mouse pops up near the player, inside the village.
    const W = this.world;
    let x = this.player.x;
    let y = this.player.y;

    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = 160 + Math.random() * 140;
      x = Phaser.Math.Clamp(this.player.x + Math.cos(a) * d, 34, W.width - 34);
      y = Phaser.Math.Clamp(this.player.y + Math.sin(a) * d, 34, W.height - 34);

      if (this.isBlocked(x, y, 12)) continue;
      const far = Phaser.Math.Distance.Between(x, y, this.player.x, this.player.y);
      if (far > 140) break;
    }

    const mouse = this.makeEnemy(def, x, y);
    if (!mouse) return;

    // A pest is a pest at any wave: no tier scaling, always one clean shot.
    mouse.setData('hp', def.hp);
    mouse.setData('maxHp', def.hp);
    mouse.setData('teapot', true);

    this.notify('吱！', x, y);
    haptic('squeak');

    // Left alone it scurries off, so the floor never fills up with them.
    const pest = mouse;
    this.time.delayedCall(13000, () => {
      if (!pest.active) return;
      this.spawnBurst(pest.x, pest.y, 0xf0a05a, 4);
      this.kill(pest);
    });
  }

  /// Every coin goes through here, so a capped purse can never overflow.
  addCoins(amount) {
    const s = this.state;
    const cap = Number.isFinite(s.coinCap) ? s.coinCap : Infinity;
    const before = s.coins;

    s.coins = Math.min(cap, before + amount);
    return s.coins - before;
  }

  flushDead() {
    while (this.dead.length > 0) {
      const object = this.dead.pop();
      if (object && object.scene) object.destroy();
    }
  }

  // --------------------------------------------------------------- combat

  onBulletHit(bullet, enemy) {
    if (!bullet.active || !enemy.active) return;

    // A piercing round must not hit the same enemy on every overlapping frame.
    const hits = bullet.getData('hits');
    if (hits) {
      if (hits.indexOf(enemy) !== -1) return;
      hits.push(enemy);
    }

    let damage = bullet.getData('damage') || 1;

    // 动能转化: a hundred pixels of running arms the next hit, whatever the dice
    // say.
    const charged = !!this.chargedShot;
    if (charged) this.chargedShot = false;

    const crit =
      charged ||
      (this.state.critChance > 0 && Math.random() < this.state.critChance);
    if (crit) {
      damage *= this.state.critMult;
      // 暴击掉落 counts against the wave's coin budget like any other drop, or
      // a crit build quietly prints money past the ceiling every wave.
      if (this.coinsDropped < this.coinBudget) {
        this.dropCoin(enemy.x, enemy.y, 14);
        this.coinsDropped += 1;
      }
    }

    // The frost gun and the toxin darts slow whatever they touch.
    const slow = bullet.getData('slow') || 0;
    if (slow > 0) {
      enemy.setData('slowUntil', this.time.now + 1200);
    }

    const element = bullet.getData('element') || null;
    const shotStyle = bullet.getData('style') || 'bullet';
    const shotColor = bullet.getData('color') || 0xfff3d6;
    const weaponKey = bullet.getData('weapon') || null;

    // 暗器流 4 件: a blade hit can split into two small blades that fly on
    // from the same spot, each half as hard.
    if (
      bullet.getData('school') === 'blade' &&
      this.schoolTier('blade') >= 4 &&
      !bullet.getData('split') &&
      Math.random() < 0.25
    ) {
      this.splitBullet(bullet);
    }

    this.damageEnemy(enemy, damage, element, crit ? 'crit' : null);

    // 命中: the gun's own sheet and the element's mark land where the shot
    // stopped, and a crit adds a spark — so a hit reads at a glance even in a
    // crowded fight.
    this.weaponHitFx(weaponKey, shotStyle, enemy.x, enemy.y, crit);

    if (crit) {
      // 打击感: a critical hit holds the fight for a blink.
      this.hitStop(28);
      const ring = this.add
        .circle(enemy.x, enemy.y, 10, 0xffd166, 0.3)
        .setDepth(8);
      ring.setStrokeStyle(2, 0xffe27a, 0.85);
      this.tweens.add({
        targets: ring,
        scale: 2.4,
        alpha: 0,
        duration: 230,
        onComplete: () => ring.destroy()
      });
      this.spawnBurst(enemy.x, enemy.y, 0xffd166, 5);
    } else if (shotStyle !== 'explosive') {
      this.spawnBurst(enemy.x, enemy.y, shotColor, 3);
    }

    // A rocket bursts on impact and catches everything standing nearby.
    const splash = bullet.getData('splash') || 0;
    if (splash > 0) {
      this.explosionFx(enemy.x, enemy.y, splash);
      this.spawnBurst(enemy.x, enemy.y, 0xff9a3f, 8);

      for (const other of this.enemies.getChildren()) {
        if (other === enemy || !other.active) continue;
        const d = Phaser.Math.Distance.Between(enemy.x, enemy.y, other.x, other.y);
        if (d <= splash) {
          this.damageEnemy(other, damage * 0.6, element);
        }
      }
      Sfx.mine(panFor(enemy.x, this.layout.width));
    } else {
      Sfx.hit(panFor(enemy.x, this.layout.width));
    }

    const pierce = bullet.getData('pierce') || 0;
    if (pierce > 0) {
      bullet.setData('pierce', pierce - 1);
    } else {
      this.kill(bullet);
    }
  }

  // Both of the handlers below are wired to an overlap of a Group against the
  // single player sprite. Phaser hands those callbacks the lone object FIRST and
  // the group member second, whatever order overlap() was given — so each
  // handler works out which argument is the player instead of trusting order.

  /// 暗器流 4 件: one blade in two — two smaller projectiles leave the hit at
  /// once, spread a little either side, each carrying half the damage.
  splitBullet(bullet) {
    if (!bullet.active || !bullet.body) return;
    const body = bullet.body;
    const heading = Math.atan2(body.velocity.y, body.velocity.x);
    const speed = Math.hypot(body.velocity.x, body.velocity.y);
    if (speed < 40) return;

    const tex = bullet.getData('projectile') || 'proj-shuriken';
    const damage = (bullet.getData('damage') || 1) * 0.5;
    const element = bullet.getData('element') || null;
    const style = bullet.getData('style') || 'blade';

    for (let i = 0; i < 2; i++) {
      const angle = heading + (i === 0 ? -0.35 : 0.35);
      const child = this.bullets.create(bullet.x, bullet.y, tex);
      if (!child) continue;

      child.setDepth(7);
      child.setRotation(angle);
      child.setScale(0.7);
      if (this.anims && this.anims.exists(`${tex}-anim`)) {
        child.play(`${tex}-anim`);
      }
      const bw = child.width;
      const bh = child.height;
      const r = Math.max(2, Math.round(Math.min(bw, bh) * 0.3));
      child.body.setCircle(r, bw / 2 - r, bh / 2 - r);
      child.setVelocity(Math.cos(angle) * speed * 0.85, Math.sin(angle) * speed * 0.85);
      child.setData('damage', damage);
      child.setData('pierce', 1);
      child.setData('slow', bullet.getData('slow') || 0);
      child.setData('element', element);
      child.setData('splash', 0);
      child.setData('color', bullet.getData('color'));
      child.setData('style', style);
      child.setData('weapon', bullet.getData('weapon') || null);
      child.setData('school', 'blade');
      child.setData('projectile', tex);
      child.setData('split', 1);
      child.setData('hits', []);
      child.setData('age', 0);
      child.setData('trailAt', this.time.now + 60);
    }
  }
  onEnemyTouch(a, b) {
    const enemy = a === this.player ? b : a;
    if (!this.running || !enemy || enemy === this.player || !enemy.active)
      return;

    if (this.invulnLeft > 0) return;

    // A hit that goes wrong must never take the whole run down with it: an
    // exception thrown inside a physics callback stops the game loop dead.
    try {
      // 爪击: the enemy's claws rake the hero as the hit lands.
      playFx(
        this,
        this.player.x,
        this.player.y,
        'fx-claw',
        1.5,
        Math.random() * 6.28
      );
      this.hurt(enemy.getData('damage') || 8);
    } catch (error) {
      console.warn('Contact damage failed:', error);
    }
  }

  // --------------------------------------------------------------- effects

  /// 顿帧: the whole fight holds its breath for a blink on a heavy hit. The
  /// physics world is paused and the frame loop steps over the fight until the
  /// clock catches up, so a crit or a kill lands with weight instead of
  /// sliding past.
  hitStop(ms) {
    if (!this.running || ms <= 0) return;
    const until = this.time.now + ms;
    if (until <= this.hitStopUntil) return;

    this.hitStopUntil = until;
    if (!this.physicsPaused && this.physics && this.physics.world) {
      this.physicsPaused = true;
      this.physics.world.pause();
    }
  }

  /// 伤害数字: one floating number over the body that was hit — white for a
  /// plain hit, gold for a crit, green while poison is feeding the damage and
  /// orange for a burn tick. Capped, so a crowd hit never fills the screen.
  damageNumber(x, y, amount, cause, enemy) {
    if (!this.running) return;

    const live = this.liveNumbers || 0;
    if (live > 26) return;
    // A burning crowd ticks every half second; past a handful the ticks stop
    // printing numbers rather than pile them over every head.
    if (cause === 'burn' && live > 10) return;

    let color = '#ffffff';
    if (cause === 'crit') color = '#ffe066';
    else if (cause === 'burn') color = '#ff9a3f';
    else if (cause === 'poison') color = '#8ff07a';
    else if (
      enemy &&
      (enemy.getData('poisonUntil') || 0) > this.time.now &&
      (enemy.getData('poisonStacks') || 0) > 0
    ) {
      color = '#8ff07a';
    }

    const value = Math.max(1, Math.round(amount));
    const size = cause === 'crit' ? 17 : 13;
    const scale = this.layout.uiScale;

    this.liveNumbers = live + 1;
    const label = this.add
      .text(x + Phaser.Math.Between(-7, 7), y, String(value), {
        fontFamily: FONT,
        fontSize: `${Math.max(9, Math.round(size * scale))}px`,
        color,
        fontStyle: 'bold',
        stroke: '#140b05',
        strokeThickness: 3
      })
      .setOrigin(0.5)
      .setDepth(30)
      .setResolution(TEXT_RESOLUTION);

    this.tweens.add({
      targets: label,
      y: label.y - 22 * scale,
      alpha: 0,
      duration: 460,
      ease: 'Cubic.out',
      onComplete: () => {
        this.liveNumbers = Math.max(0, (this.liveNumbers || 1) - 1);
        label.destroy();
      }
    });
  }

  /// 元素命中: the mark an element leaves the moment it lands — a lick of
  /// flame for burn, a crystal with a drifting flake for frost, vines for
  /// poison.
  elementFxAt(x, y, element) {
    if (element === 'burn') {
      playFx(this, x, y - 4, 'fx-flam', 1.15);
    } else if (element === 'frost') {
      playFx(this, x, y, 'fx-ice', 1.1);
      playFx(this, x + Phaser.Math.Between(-12, 12), y - 8, 'fx-flake', 1);
    } else if (element === 'poison') {
      playFx(this, x, y, 'fx-plant', 1.15);
    }
  }

  /// 武器命中: the sheets a weapon's own hits leave, on top of the mark its
  /// element lays. Every gun has its own list in WEAPON_HIT_FX; a crit adds a
  /// spark, and a blade swings its arc rather than leaving a cut mark.
  weaponHitFx(weaponKey, style, x, y, crit) {
    let list = WEAPON_HIT_FX[weaponKey] || null;
    if (!list) {
      if (style === 'explosive') list = ['fx-explosion', 'fx-smoke-circle'];
      else if (style === 'blade') list = ['fx-cut'];
      else list = ['fx-spark'];
    }

    const fx = list.slice(0);
    if (crit && fx.indexOf('fx-spark') === -1) fx.push('fx-spark');

    for (let i = 0; i < fx.length; i++) {
      const key = fx[i];
      const scale = key === 'fx-explosion' ? 1.25 : key === 'fx-smoke-circle' ? 1.6 : 1.05;
      const ox = i === 0 ? 0 : Phaser.Math.Between(-10, 10);
      const oy = key === 'fx-smoke-circle' ? 4 : i === 0 ? 0 : Phaser.Math.Between(-8, 6);
      const spin =
        key === 'fx-cut' || key === 'fx-slash' || key === 'fx-spark'
          ? Math.random() * 6.28
          : 0;

      playFx(this, x + ox, y + oy, key, scale, spin);
    }
  }

  /// 爆炸: the blast sheet and its smoke behind it, scaled to the blast's own
  /// radius, with a small shake and a blink of hit-stop so the hit is felt as
  /// well as seen.
  explosionFx(x, y, radius) {
    const scale = Math.max(1.1, Math.min(2.4, radius / 45));
    playFx(this, x, y, 'fx-explosion', scale);
    playFx(this, x, y + 4, 'fx-smoke-circle', scale * 1.2);
    this.cameras.main.shake(70, 0.001);
    this.hitStop(22);
  }

  /// 击杀粒子: the small burst a dead enemy leaves — leaves for the green
  /// ones, sparks for the tricky ones, fire for the fast red ones, rock for the
  /// heavy ones.
  deathFxAt(enemy) {
    const tex = enemy.getData('textureKey') || '';
    let key = 'fx-particle-leaf';
    if (tex === 'brute' || tex === 'elite') key = 'fx-particle-rock';
    else if (tex === 'rusher' || tex === 'sprinter') key = 'fx-particle-fire';
    else if (tex === 'caster') key = 'fx-particle-spark';

    const big = (enemy.getData('gems') || 1) > 1;
    playFx(this, enemy.x, enemy.y, key, big ? 2.4 : 1.6, Math.random() * 6.28);
  }

  /// 光环: 寒冰玉, 刺甲 and 排箫 open a ring at the hero's feet and keep it
  /// there for as long as one of them is carried.
  updateAura() {
    const on = !!(
      this.items &&
      (this.items.frost || this.items.thorncoat || this.items.panflute)
    );

    if (on && !this.auraFx && this.textures.exists('fx-aura')) {
      this.auraFx = this.add
        .sprite(this.player.x, this.player.y + 12, 'fx-aura')
        .setDepth(2)
        .setAlpha(0.75);
      this.auraFx.play('fx-aura-anim');
    } else if (!on && this.auraFx) {
      this.auraFx.destroy();
      this.auraFx = null;
    }

    if (this.auraFx) {
      this.auraFx.setPosition(this.player.x, this.player.y + 12);
    }
  }

  schoolTier(key) {
    const tiers = this.state.schoolTiers;
    return (tiers && tiers[key]) || 0;
  }

  /// 流派羁绊: the six bond tiers, worked out from the trinkets owned and the guns
  /// carried. It only changes when one of those does, so it is recomputed at
  /// those moments instead of on every frame — the sums ran over every item and
  /// every gun sixty times a second for a result that cannot change in between.
  refreshSchoolTiers() {
    this.state.schoolTiers = schoolTiers(
      this.items,
      this.state.weapons,
      weaponDef
    );
    return this.state.schoolTiers;
  }

  /// 雷电流 4 件: a bolt falls on the thickest knot of the horde every five
  /// seconds, with the thunder sheet over it and the ground shaking under it.
  thunderStrike() {
    const s = this.state;
    this.thunderAt = this.time.now + 5000;
    if (!this.running || this.waveEnding) return;

    const enemies = this.enemies.getChildren().filter((e) => e.active);
    if (enemies.length === 0) return;

    let best = null;
    let bestCount = 0;
    for (const enemy of enemies) {
      let near = 0;
      for (const other of enemies) {
        if (
          Phaser.Math.Distance.Between(enemy.x, enemy.y, other.x, other.y) <= 96
        ) {
          near += 1;
        }
      }
      if (near > bestCount) {
        bestCount = near;
        best = enemy;
      }
    }
    if (!best) return;

    const x = best.x;
    const y = best.y;
    const radius = 96;
    const damage = s.damage * 1.5;

    playFx(this, x, y - 20, 'fx-thunder', 2.4);
    playFx(this, x, y, 'fx-circle', 1.8);
    this.spawnBurst(x, y, 0xffee88, 8);
    // 落雷: the bolt and its burst carry the hit; the periodic full-screen
    // shake is gone, so every five seconds does not rattle the panel.
    Sfx.zap();

    for (const enemy of enemies) {
      if (Phaser.Math.Distance.Between(x, y, enemy.x, enemy.y) > radius) continue;
      this.damageEnemy(enemy, damage);
    }
  }

  // -------------------------------------------------------------- elements

  /// One hit laying its element on an enemy. Burn smoulders on a clock, frost
  /// piles up until the third layer pins its target, poison stacks up and makes
  /// everything that follows hurt more.
  applyElement(enemy, key, amount) {
    if (!key || !enemy || !enemy.active) return;

    const now = this.time.now;

    if (key === 'burn') {
      const def = ELEMENTS.burn;
      enemy.setData(
        'burnUntil',
        Math.max(
          enemy.getData('burnUntil') || 0,
          now + burnDuration(this.state)
        )
      );
      enemy.setData(
        'burnTick',
        Math.max(1, amount * def.tickShare)
      );
      if (!enemy.getData('burnTickAt')) {
        enemy.setData('burnTickAt', now + def.tickEvery);
      }
    } else if (key === 'frost') {
      const def = ELEMENTS.frost;
      const stacks = (enemy.getData('frostStacks') || 0) + 1;
      enemy.setData('frostUntil', now + def.duration);

      // 首领 never gets pinned: it is too big to hold still, but it still walks
      // chilled like everything else.
      const pinned =
        enemy.getData('behaviour') !== 'boss' && stacks >= def.stacksToFreeze;
      if (pinned) {
        enemy.setData('frostStacks', 0);
        enemy.setData('frozenUntil', now + def.freezeFor);
        this.spawnBurst(enemy.x, enemy.y, def.color, 5);
        Sfx.freeze(panFor(enemy.x, this.layout.width));
      } else if (stacks >= def.stacksToFreeze) {
        // A boss keeps landing layers without ever being held: the counter
        // restarts so the next hit can pin it the moment it is small enough.
        enemy.setData('frostStacks', 0);
      } else {
        enemy.setData('frostStacks', stacks);
      }
    } else if (key === 'poison') {
      const def = ELEMENTS.poison;
      enemy.setData(
        'poisonStacks',
        Math.min(
          poisonMaxStacks(this.schoolTier('poison')),
          (enemy.getData('poisonStacks') || 0) + 1
        )
      );
      enemy.setData('poisonUntil', now + def.duration);
    } else {
      return;
    }

    this.refreshStatusIcons(enemy);
  }

  /// 冰冻 slows a boss too, though it is never pinned outright.
  chillFactor(enemy) {
    return (enemy.getData('frostUntil') || 0) > this.time.now
      ? ELEMENTS.frost.slow
      : 1;
  }

  /// Runs once per enemy per frame: burn bites on its own clock, expiring layers
  /// drop off, and the glyphs over its head are kept in step.
  updateElementState(enemy) {
    const now = this.time.now;

    const burnUntil = enemy.getData('burnUntil') || 0;
    if (burnUntil > 0) {
      if (now >= burnUntil) {
        enemy.setData('burnUntil', 0);
        enemy.setData('burnTickAt', 0);
      } else if (now >= (enemy.getData('burnTickAt') || 0)) {
        enemy.setData(
          'burnTickAt',
          now + ELEMENTS.burn.tickEvery
        );

        // Fire on ice flashes to steam: one burst, then the ice is spent.
        const chilled =
          (enemy.getData('frostUntil') || 0) > now ||
          (enemy.getData('frozenUntil') || 0) > now;
        if (chilled && now >= (enemy.getData('steamAt') || 0)) {
          enemy.setData('steamAt', now + 1400);
          this.steamBurst(enemy, enemy.getData('burnTick') || 1);
          if (!enemy.active) return;
        }

        const fireTier = this.schoolTier('fire') >= 2 ? 1.3 : 1;
        this.damageEnemy(
          enemy,
          (enemy.getData('burnTick') || 1) * fireTier * this.elementBonus(),
          null,
          'burn'
        );
        if (!enemy.active) return;
      }
    }

    if ((enemy.getData('frostUntil') || 0) > 0 && now >= enemy.getData('frostUntil')) {
      enemy.setData('frostUntil', 0);
      enemy.setData('frostStacks', 0);
      enemy.setData('frozenUntil', 0);
    }
    if ((enemy.getData('frozenUntil') || 0) > 0 && now >= enemy.getData('frozenUntil')) {
      enemy.setData('frozenUntil', 0);
    }

    if ((enemy.getData('poisonUntil') || 0) > 0 && now >= enemy.getData('poisonUntil')) {
      enemy.setData('poisonUntil', 0);
      enemy.setData('poisonStacks', 0);
    }

    this.refreshStatusIcons(enemy);
  }

  /// 蒸汽爆发: fire meeting ice, once, in a small ring around the target.
  steamBurst(enemy, burnTick) {
    const x = enemy.x;
    const y = enemy.y;
    const radius = 62;
    const damage = Math.max(3, burnTick * 1.8 * this.elementBonus());

    enemy.setData('frostUntil', 0);
    enemy.setData('frozenUntil', 0);
    enemy.setData('frostStacks', 0);

    const puff = this.add.circle(x, y, radius * 0.45, 0xdfefff, 0.34).setDepth(6);
    puff.setStrokeStyle(2, 0xffffff, 0.5);
    this.tweens.add({
      targets: puff,
      scale: 1.7,
      alpha: 0,
      duration: 320,
      onComplete: () => puff.destroy()
    });

    this.spawnBurst(x, y, 0xdfefff, 6);

    for (const other of this.enemies.getChildren()) {
      if (!other.active) continue;
      if (Phaser.Math.Distance.Between(x, y, other.x, other.y) > radius) continue;
      this.damageEnemy(other, damage);
    }

    Sfx.steam(panFor(x, this.layout.width));
  }

  /// The element glyphs over an enemy's head: a flame, a snowflake and a drop,
  /// one small picture each. The set is only rebuilt when it actually changes —
  /// a crowd of seventy would otherwise churn through this every frame.
  refreshStatusIcons(enemy) {
    const now = this.time.now;
    let icons = enemy.getData('statusIcons');

    // 快路: nine enemies out of ten carry nothing at all. Reading three clocks
    // and leaving is far cheaper than building the live list, its signature
    // string and its glyph row sixty times a second for every body on the field.
    const burning = (enemy.getData('burnUntil') || 0) > now;
    const chilled =
      (enemy.getData('frostUntil') || 0) > now ||
      (enemy.getData('frozenUntil') || 0) > now;
    const poisoned = (enemy.getData('poisonUntil') || 0) > now;

    if (!burning && !chilled && !poisoned && !icons) return;

    const live = [];
    if (burning) live.push('burn');
    if (chilled) live.push('frost');
    if (poisoned) live.push('poison');

    const signature = live.join(',');

    if (!icons || enemy.getData('statusSignature') !== signature) {
      if (!icons) {
        icons = {};
        enemy.setData('statusIcons', icons);
      }

      // Drop whatever is no longer there.
      for (const key of Object.keys(icons)) {
        if (live.indexOf(key) === -1) {
          if (icons[key] && icons[key].active) icons[key].destroy();
          delete icons[key];
        }
      }

      for (const key of live) {
        if (icons[key] && icons[key].active) continue;
        icons[key] = this.add
          .image(enemy.x, enemy.y, `icon-${ELEMENTS[key].icon}`)
          .setDepth(5)
          .setScale(0.12)
          .setTint(ELEMENTS[key].color);
      }

      enemy.setData('statusSignature', signature);
    }

    if (live.length === 0) return;

    // 体型: the glyphs ride a smaller head, so they sit closer and smaller.
    const top = enemy.y - enemy.displayHeight * 0.5 - 7;
    for (let i = 0; i < live.length; i++) {
      const icon = icons[live[i]];
      if (icon && icon.active) {
        icon.setPosition(enemy.x + (i - (live.length - 1) / 2) * 10, top);
      }
    }
  }

  /// Fire leaves something behind: a few embers where the corpse fell, so the
  /// ground remembers what was burning.
  burnMark(x, y) {
    for (let i = 0; i < 3; i++) {
      const ember = this.add
        .circle(
          x + Phaser.Math.Between(-8, 8),
          y + Phaser.Math.Between(-6, 6),
          2 + Math.random() * 2,
          0xff9a3f,
          0.85
        )
        .setDepth(2);

      this.tweens.add({
        targets: ember,
        y: ember.y - 10 - Math.random() * 8,
        alpha: 0,
        scale: 0.4,
        duration: 620 + Math.random() * 260,
        onComplete: () => ember.destroy()
      });
    }
  }

  damageEnemy(enemy, amount, element = null, cause = null) {
    const s = this.state;
    if (enemy.getData('dying')) return;

    // 幽灵: while it has faded clean out of reach, nothing lands on it at all.
    if ((enemy.getData('invulnUntil') || 0) > this.time.now) return;

    if (s.lifesteal > 0) {
      s.hp = Math.min(s.maxHp, s.hp + amount * s.lifesteal);
    }
    if (s.slowOnHit > 0) {
      enemy.setData('slowUntil', this.time.now + 1500);
    }

    // 冷冻剂 pays off against anything already crawling: the frost gun, the
    // toxin darts, the EMP and the frog's gas all set this up, and 冰冻 counts
    // as a slow too.
    const slowed =
      (enemy.getData('slowUntil') || 0) > this.time.now ||
      (enemy.getData('frostUntil') || 0) > this.time.now ||
      (enemy.getData('frozenUntil') || 0) > this.time.now;

    // 狂战士之血: the lower the health, the harder everything hits.
    const rage =
      s.berserk && s.maxHp > 0
        ? 1 + 0.15 * Math.min(9, Math.floor((1 - s.hp / s.maxHp) * 10))
        : 1;

    // 中毒: every layer makes everything that lands on this one hurt a little
    // more, whatever the source — and 骷髅头 / 剧毒流 2 件 deepen it further.
    const venom =
      (enemy.getData('poisonUntil') || 0) > this.time.now
        ? poisonAmp(
            s,
            enemy.getData('poisonStacks') || 0,
            this.schoolTier('poison')
          )
        : 1;

    const dealt =
      (slowed ? amount * (1 + (s.slowBonus || 0)) : amount) * rage * venom;

    // 伤害数字: the number floats over the body that was hit, and the element
    // the hit carried leaves its mark at the same spot.
    this.damageNumber(enemy.x, enemy.y - 6, dealt, cause, enemy);
    if (element) this.elementFxAt(enemy.x, enemy.y, element);

    const hp = (enemy.getData('hp') || 1) - dealt;

    // 狂暴: the turn is caught on the hit that brings it, before whatever
    // else that same hit sets off (the giant slime tears open at half health).
    if (enemy.getData('behaviour') === 'boss') this.checkBossEnrage(enemy, hp);

    // 巨型史莱姆: the first time its health crosses halfway it tears open into
    // a handful of small slimes instead of dying.
    const splitAt = enemy.getData('splitAt') || 0;
    if (splitAt > 0 && !enemy.getData('splitDone') && hp <= splitAt) {
      enemy.setData('hp', splitAt);
      enemy.setData('splitDone', 1);
      this.splitBossSlime(enemy);
      return;
    }

    if (hp <= 0) {
      this.killEnemy(enemy);
      return;
    }
    enemy.setData('hp', hp);

    // Whatever element the hit carried stays on the body, once the damage is in
    // — so a poison layer boosts what comes after it, never its own hit.
    if (element) this.applyElement(enemy, element, dealt);

    // 寒冰流 4 件: a chilled body that is hit again can crack apart — the
    // foam sheet and a flake burst, with the frost biting everyone nearby.
    if (
      this.schoolTier('ice') >= 4 &&
      ((enemy.getData('frostUntil') || 0) > this.time.now ||
        (enemy.getData('frozenUntil') || 0) > this.time.now) &&
      Math.random() < 0.2
    ) {
      this.shatterBurst(enemy);
    }

    enemy.setTint(0xffffff);

    if (enemy.getData('aura')) {
      // Elites and bosses keep their tint windows: it can be a telegraph.
      const target = enemy;
      this.time.delayedCall(70, () => {
        if (target.active) target.clearTint();
      });
    } else {
      // A hit flash that expires on its own, cleared in the enemy loop instead of
      // leaving a timer behind for every single bullet that lands.
      enemy.setData('flashUntil', this.time.now + 70);
    }
  }

  /// 寒冰流 4 件: a chilled enemy struck again shatters, and the ice thrown
  /// off bites every other enemy standing close by.
  shatterBurst(enemy) {
    const x = enemy.x;
    const y = enemy.y;
    const radius = 74;
    const damage = this.state.damage * 0.8;

    playFx(this, x, y, 'fx-ice', 1.6);
    playFx(this, x + Phaser.Math.Between(-10, 10), y - 6, 'fx-flake', 1.3);
    this.spawnBurst(x, y, 0x9ce6ff, 8);

    for (const other of this.enemies.getChildren()) {
      if (!other.active || other === enemy) continue;
      if (Phaser.Math.Distance.Between(x, y, other.x, other.y) > radius) continue;
      this.damageEnemy(other, damage, 'frost');
    }
  }

  // ---------------------------------------------------------- daily rules

  /// 每日挑战: whether the day's rule is the one named.
  dailyIs(key) {
    return !!this.dailyRule && this.dailyRule.key === key;
  }

  /// What the day's rule does to coin drops: 金银满地 pays every drop twice.
  dailyCoinMult() {
    return this.dailyIs('coins') ? 2 : 1;
  }

  // ---------------------------------------------------------------- combo

  /// 连杀赏金: a kill inside the three-second window extends the chain; the
  /// twentieth and the fiftieth in a row burst a ring of coins around the body.
  registerComboKill(x, y) {
    const now = this.time.now;
    this.combo = now <= this.comboUntil ? (this.combo || 0) + 1 : 1;
    this.comboUntil = now + COMBO_WINDOW;

    if (this.combo === 20 || this.combo === 50) {
      this.comboBurstAt = now;
      this.coinRain(x, y);
    }
  }

  /// What the chain is worth on a coin drop: +10% for every five kills, capped
  /// at +100%.
  comboCoinBonus() {
    return 1 + Math.min(1, 0.1 * Math.floor((this.combo || 0) / 5));
  }

  resetCombo() {
    this.combo = 0;
    this.comboUntil = 0;
  }

  /// 连杀赏金 milestone: coins burst out in a ring around the corpse.
  coinRain(x, y) {
    const count = 18;
    const value =
      (this.state.coinMult || 1) *
      (this.state.coinBonus || 1) *
      this.difficulty.coin *
      this.comboCoinBonus() *
      this.dailyCoinMult();
    const field = this.world;
    const top = 30;

    const ring = this.add.circle(x, y, 26, 0xffd166, 0.3).setDepth(2);
    this.tweens.add({
      targets: ring,
      scale: 6,
      alpha: 0,
      duration: 420,
      onComplete: () => ring.destroy()
    });

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      const r = 78 + Math.random() * 34;
      const cx = Phaser.Math.Clamp(x + Math.cos(angle) * r, 24, field.width - 24);
      const cy = Phaser.Math.Clamp(
        y + Math.sin(angle) * r,
        top,
        field.height - 24
      );
      this.dropCoin(cx, cy, 6, value);
    }

    Sfx.coinRain();
    haptic('wave_clear');
  }

  killEnemy(enemy) {
    if (!enemy.active || enemy.getData('dying')) return;
    enemy.setData('dying', 1);

    // 烈火流 4 件: a body still burning when it falls goes off like a bomb,
    // lighting everyone standing close to it.
    if (
      (enemy.getData('burnUntil') || 0) > this.time.now &&
      this.schoolTier('fire') >= 4
    ) {
      this.burnExplosion(enemy);
    }

    // 骷髅: the first time it falls it gets back up two seconds later at half
    // health. No kill, no drops and no chain until the second fall.
    const reviveLeft = enemy.getData('reviveLeft') || 0;
    if (reviveLeft > 0) {
      enemy.setData('reviveLeft', reviveLeft - 1);

      const bounceX = enemy.x;
      const bounceY = enemy.y;
      const kind = enemy.getData('kind');
      const wave = this.state.wave;
      const reviveColor = enemy.getData('color') || COLORS.purple;

      playFx(this, enemy.x, enemy.y - 4, 'fx-spirit', 1.2);
      this.spawnBurst(enemy.x, enemy.y, reviveColor, 8);
      this.kill(enemy);

      this.time.delayedCall(2000, () => {
        if (!this.running || this.waveEnding) return;
        if (this.state.wave !== wave) return;

        const def = ENEMY_TYPES[kind];
        if (!def) return;

        const back = this.makeEnemy(def, bounceX, bounceY);
        if (!back) return;
        back.setData('reviveLeft', 0);
        back.setData('hp', Math.max(1, Math.round(back.getData('maxHp') * 0.5)));

        this.spawnBurst(bounceX, bounceY, reviveColor, 10);
        playFx(this, bounceX, bounceY - 4, 'fx-spirit', 1.4);
        haptic('charge');
      });
      return;
    }

    const xp = enemy.getData('xp') || 1;
    const gems = enemy.getData('gems') || 1;
    const color = enemy.getData('color') || COLORS.purple;
    const isBoss = enemy.getData('behaviour') === 'boss';

    this.spawnBurst(enemy.x, enemy.y, color, isBoss ? 24 : gems > 1 ? 13 : 7);

    // 击杀特效: a boss rises as a spirit with smoke around it, an elite gets
    // its own rock burst, and the rank and file scatter their little particles.
    if (isBoss) {
      playFx(this, enemy.x, enemy.y - 6, 'fx-spirit', 2.4);
      playFx(this, enemy.x, enemy.y, 'fx-smoke', 2.2);
    } else {
      this.deathFxAt(enemy);
    }

    // 打击感: a heavy kill holds the fight for a blink.
    this.hitStop(isBoss ? 110 : gems > 1 ? 55 : 0);

    // 连杀赏金: one more link in the chain, and a purse that grows with it.
    this.registerComboKill(enemy.x, enemy.y);

    // The elite leaves a fistful of shards where it fell.
    for (let i = 0; i < gems; i++) {
      this.dropGem(enemy.x, enemy.y, xp, 6 + i * 5);
    }

    // Coins are not guaranteed: the small fry mostly do not pay out, which is
    // what makes saving up for something in the shop a real decision. The wave's
    // coin budget is a hard ceiling on top of that.
    const coins = enemy.getData('coins') || 1;
    const coinChance =
      enemy.getData('coinChance') === undefined
        ? 1
        : enemy.getData('coinChance');
    if (Math.random() < coinChance) {
      // 生锈的硬币 doubles what every corpse pays out, 连杀赏金 lifts it with
      // the chain, and a hard run pays a little more on top of that.
      const value =
        (this.state.coinMult || 1) *
        (this.state.coinBonus || 1) *
        this.difficulty.coin *
        this.comboCoinBonus() *
        this.dailyCoinMult();
      for (let i = 0; i < coins; i++) {
        if (this.coinsDropped >= this.coinBudget) break;
        this.dropCoin(enemy.x, enemy.y, 8 + i * 4, value);
        this.coinsDropped += 1;
      }
    }

    this.state.kills += 1;
    if (gems > 1) haptic('impact');

    // Off the board before the chain runs, so a chain reaction can never come
    // back round and kill this corpse a second time.
    this.kill(enemy);
    this.hapticOnce('enemy_death', 90);
    Sfx.kill(panFor(enemy.x, this.layout.width));

    // 连锁反应: the corpse goes off and takes a bite out of the crowd.
    if (this.state.chainKill > 0) {
      const stacks = this.items.chain || 1;
      const radius = 46 + 10 * stacks;
      const damage = this.state.damage * 0.35 * stacks;

      this.spawnBurst(enemy.x, enemy.y, 0xff9a3f, 5);
      for (const other of this.enemies.getChildren()) {
        if (other === enemy || !other.active) continue;
        const d = Phaser.Math.Distance.Between(enemy.x, enemy.y, other.x, other.y);
        if (d <= radius) this.damageEnemy(other, damage);
      }
    }

    // 独眼精英: it always leaves a box behind where it fell.
    const chestDrop = enemy.getData('chestDrop') || 0;
    if (chestDrop > 0 && Math.random() < chestDrop) {
      this.spawnChest(enemy.x, enemy.y);
    }

    if (isBoss) this.onBossDefeated();
    else if (enemy.getData('bossAdd')) {
      // 巨型史莱姆's split: the wave is a boss wave until the last small
      // slime has fallen, and then it ends like any other boss kill.
      this.slimeAdds = Math.max(0, (this.slimeAdds || 1) - 1);
      if (this.slimeAdds === 0 && this.bossFight) this.onBossDefeated();
    }
  }

  /// 烈火流 4 件: a burning corpse bursts, and the blast sets everyone close
  /// to it alight. The dying mark stops the chain from doubling back.
  burnExplosion(enemy) {
    const x = enemy.x;
    const y = enemy.y;
    const radius = 80;
    const damage = this.state.damage * 0.9;

    this.explosionFx(x, y, radius);
    this.spawnBurst(x, y, 0xff9a3f, 10);

    for (const other of this.enemies.getChildren()) {
      if (!other.active || other === enemy || other.getData('dying')) continue;
      if (Phaser.Math.Distance.Between(x, y, other.x, other.y) > radius) continue;
      this.damageEnemy(other, damage, 'burn');
    }
  }

  /// A boss falling is what ends its wave: a bigger heal and a shower of shards
  /// land first, then the usual wave-clear card opens.
  onBossDefeated() {
    if (!this.bossFight) return;
    this.bossFight = false;
    this.boss = null;

    haptic('wave_clear');

    this.announceAchievements(recordAchievement({ bossKills: 1 }));

    this.state.hp = Math.min(this.state.maxHp, this.state.hp + 20);
    for (let i = 0; i < 10; i++) {
      this.dropGem(
        this.player.x + Phaser.Math.Between(-70, 70),
        this.player.y + Phaser.Math.Between(-70, 70),
        3,
        10
      );
    }

    this.endWave();
  }

  /// One tap per burst: a wave of deaths should read as a rumble, not a
  /// machine gun of separate ticks.
  hapticOnce(name, gap) {
    const now = this.time.now;
    if (now - this.hapticAt < gap) return;
    this.hapticAt = now;
    haptic(name);
  }

  kill(object) {
    if (!object || !object.active) return;
    // Never let a stray callback take the player out of the scene: with no
    // player every later frame throws and the whole game locks up.
    if (object === this.player) return;

    // 燃烧 leaves embers where the corpse fell, so the ground remembers it.
    if (
      object.getData &&
      (object.getData('burnUntil') || 0) > this.time.now
    ) {
      this.burnMark(object.x, object.y);
    }

    // The elite's ground glow is a separate object and has to go with it.
    const aura = object.getData ? object.getData('aura') : null;
    if (aura) {
      this.tweens.killTweensOf(aura);
      aura.destroy();
    }
    // 狂暴's halo leaves with the boss that wore it, split or slain.
    const rage = object.getData ? object.getData('enrageGlow') : null;
    if (rage) {
      for (const part of rage.list.slice()) {
        this.tweens.killTweensOf(part);
        part.destroy();
      }
      rage.destroy();
      object.setData('enrageGlow', null);
    }
    const shadow = object.getData ? object.getData('shadow') : null;
    if (shadow) shadow.destroy();

    // So do the element glyphs over its head.
    const icons = object.getData ? object.getData('statusIcons') : null;
    if (icons) {
      for (const key of Object.keys(icons)) {
        if (icons[key] && icons[key].active) icons[key].destroy();
      }
      object.setData('statusIcons', null);
    }

    object.setActive(false);
    object.setVisible(false);
    if (object.body) {
      object.body.enable = false;
    }
    this.dead.push(object);
  }

  /// 击杀粒子: a small fx-library particle sheet pops where the body fell,
  /// picked by the colour of the kill. The count is capped so a late wave's
  /// deaths never flood the frame.
  spawnBurst(x, y, color, count) {
    const live = this.liveBursts || 0;
    if (live > 40) return;

    const red = (color >> 16) & 255;
    const green = (color >> 8) & 255;
    const blue = color & 255;
    let key = 'fx-particle-spark';
    if (red > 180 && green < 170) key = 'fx-particle-fire';
    else if (green > red && green > blue) key = 'fx-particle-leaf';

    if (this.textures && !this.textures.exists(key)) return;

    // One sheet is enough to read as a burst; a huge count simply plays a
    // bigger one rather than a pixel storm.
    const want = Math.min(2, 40 - live, Math.max(1, Math.ceil(count / 8)));

    for (let i = 0; i < want; i++) {
      const fx = this.add
        .sprite(
          x + Phaser.Math.Between(-6, 6),
          y + Phaser.Math.Between(-6, 6),
          key
        )
        .setDepth(8)
        .setScale(0.7 + Math.random() * 0.6)
        .setAlpha(0.9)
        .setRotation(Math.random() * 6.28);

      if (this.anims.exists(`${key}-anim`)) fx.play(`${key}-anim`);
      this.liveBursts = (this.liveBursts || 0) + 1;

      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        this.liveBursts = Math.max(0, (this.liveBursts || 1) - 1);
        if (fx.active) fx.destroy();
      };
      fx.once('animationcomplete', finish);
      this.time.delayedCall(900, finish);
    }
  }

  dropGem(x, y, value, spread = 5) {
    this.dropPickup('pick-gem', 'gem', value, x, y, spread);
  }

  dropCoin(x, y, spread = 8, value = 1) {
    this.dropPickup('pick-coin', 'coin', value, x, y, spread);
  }

  /// A heart on the floor: the item-library heart picture, breathing as it
  /// waits, where the code-drawn green cross used to stand.
  dropHeart() {
    const x = Phaser.Math.Clamp(
      this.player.x + Phaser.Math.Between(-220, 220),
      40,
      Math.max(50, this.world.width - 40)
    );
    const y = Phaser.Math.Clamp(
      this.player.y + Phaser.Math.Between(-220, 220),
      40,
      Math.max(50, this.world.height - 40)
    );

    const heart = this.add
      .image(x, y, 'pick-heart')
      .setDepth(2)
      .setScale(2.4);
    playFx(this, x, y, 'fx-spark', 1.2);

    heart.setData('kind', 'heart');
    heart.setData('value', Math.round(this.state.maxHp * 0.12) + 6);

    this.tweens.add({
      targets: heart,
      scale: 2.9,
      duration: 650,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });

    this.pickups.push(heart);
    return true;
  }

  dropPickup(texture, kind, value, x, y, spread) {
    const pickup = this.add
      .image(
        x + Phaser.Math.Between(-spread, spread),
        y + Phaser.Math.Between(-spread, spread),
        texture
      )
      .setDepth(2)
      .setScale(0.12);

    pickup.setData('kind', kind);
    pickup.setData('value', value);
    // Shards are deliberately small: the field stays readable even when a big
    // drop is flying at the player. The gem picture is 16px and the coin pile
    // 24px, so each one is scaled down to the same small footprint on the
    // floor; a fruit is a little larger so a heal is easy to spot among them.
    const targetScale =
      kind === 'coin' ? 0.62 : kind === 'fruit' ? 1.4 : 0.85;
    this.tweens.add({
      targets: pickup,
      scale: targetScale,
      duration: 200,
      ease: 'Back.out'
    });
    this.pickups.push(pickup);

    // A floor littered with untouched drops is both unreadable and expensive, so
    // once the crowd grows the oldest ones are banked automatically.
    while (this.pickups.length > 60) {
      const oldest = this.pickups.shift();
      if (!oldest || !oldest.active) continue;
      this.collectPickup(oldest);
    }
  }

  addXp(amount) {
    const s = this.state;
    s.xp += amount;
    while (s.xp >= s.xpNext) {
      s.xp -= s.xpNext;
      s.level += 1;
      // The cost is rebuilt from the wave, not compounded, so levelling stays at
      // roughly one per wave no matter how long the run goes.
      s.xpNext = xpForLevel(s.wave);

      // The card is banked, never shown mid-fight: the run is frozen once the
      // wave is over, and the choices are taken on the way into the shop.
      this.levelsQueued = (this.levelsQueued || 0) + 1;
      haptic('level_up');
      Sfx.levelUp();
      // 升级: a ring of light opens under the hero with a burst of sparks.
      if (this.player) {
        playFx(this, this.player.x, this.player.y + 8, 'fx-circle', 2.4);
        playFx(this, this.player.x, this.player.y - 6, 'fx-spark', 1.4);
        this.notify('升级', this.player.x, this.player.y - 10);
      }
    }
  }

  hurt(amount) {
    if (!this.running) return;

    const s = this.state;

    // 残影步: a share of hits simply misses. The stat is capped in
    // clampPlayerStats, so a stack of cards can never add up to immunity.
    if (s.dodge > 0 && Math.random() < s.dodge) {
      this.invulnLeft = 0.32;
      this.notify('闪避', this.player.x, this.player.y);
      Sfx.click();
      return;
    }

    // 幻影 pays for its crits with twice the sting. Damage always bites: even a
    // nearly full armour bar leaves a fifth of the hit, so nobody can sit at one
    // health forever.
    const armour = Math.min(0.6, Math.max(0, s.armor || 0));
    const taken =
      Math.max(0.01, amount) * (1 - armour) * (this.damageTakenMult || 1);

    s.hp = Math.max(0, s.hp - taken);
    // A hit breaks the chain: the bounty is only for a clean run of kills.
    this.resetCombo();
    // A broken number is a death sentence the wrong way round: never let a bad
    // stat leave the bar sitting on a value that is neither alive nor dead.
    if (!Number.isFinite(s.hp)) s.hp = 0;
    const dead = s.hp <= 0;

    this.lastHurtAt = this.time.now;
    this.invulnLeft = 0.6;

    // Everything below is presentation. It is kept away from the death check so
    // a cosmetic failure can never swallow it.
    try {
      this.cameras.main.shake(140, 0.007);
      this.player.setTint(0xff8899);
      const player = this.player;
      this.time.delayedCall(140, () => {
        if (!player.active) return;

        player.clearTint();
        if (this.skinTint) player.setTint(this.skinTint);
      });

      this.spawnBurst(this.player.x, this.player.y, COLORS.danger, 6);
      haptic('hurt');
      Sfx.hurt(panFor(this.player.x, this.layout.width));

      // 反伤重甲: whatever lands on the tank is thrown back at everything near it.
      if (this.character.skill && this.character.skill.key === 'thorns') {
        this.thornsBurst();
      }

      // 荆棘刺甲: the same, but across the whole screen and in full.
      if (s.thorncoat) this.thornCoatBurst(taken);
    } catch (error) {
      console.warn('Hurt effect failed:', error);
    }

    if (dead) this.gameOver();
  }

  // ----------------------------------------------------------------- waves

  startWave(wave) {
    const s = this.state;

    // A shop buff lasts exactly one wave: drop the old one, then take the new.
    this.clearWaveBuff();
    if (this.pendingBuff) {
      this.applyWaveBuff(this.pendingBuff);
      this.activeBuff = this.pendingBuff;
      this.pendingBuff = null;
    }

    s.wave = wave;
    // 流派羁绊: the starter gun and whatever was carried last wave are read once
    // as the wave opens, so the bonds are right from the first frame.
    this.refreshSchoolTiers();
    // 随遇而安: every third wave leaves something permanent behind.
    this.applyAdaptBonus(wave);
    // Whatever was banked toward the next level is re-measured against this
    // wave's price, so a cheap level cannot be saved up across waves.
    s.xpNext = Math.max(s.xpNext, xpForLevel(wave));

    // The loops switch with the stakes: a boss wave gets its own tense track,
    // and the battle drums climb as the wave goes deeper.
    setMusicTrack(isBossWave(wave) ? 'boss' : 'battle');
    setMusicWave(wave);

    this.announceAchievements(
      recordAchievement(
        {
          wave,
          pair: this.state.weapons.length >= 2,
          endless: isEndlessWave(wave),
          maxCoins: Math.floor(this.state.coins)
        },
        this.character.key
      )
    );

    // Reaching a deep enough wave is what unlocks the hidden characters.
    const unlocked = recordWave(wave, this.difficulty.key);
    for (const character of unlocked) {
      haptic('level_up');
      this.notify(
        `解锁角色 ${character.name}`,
        this.layout.width / 2,
        this.layout.field.height * 0.5
      );
    }

    // Coins for the whole wave are budgeted up front, so a hundred kills in a
    // late wave cannot flood the purse, and the first waves still pay enough for
    // a shop purchase.
    this.coinBudget = coinBudgetForWave(wave);
    this.coinsDropped = 0;

    // 可破坏物: a tree or a pot is set out now and then for the wave — three
    // at most — scattered somewhere new and never on the middle of the fight.
    this.refillDestructibles(wave);

    // 掉落清场: the coins, gems, fruit and hearts left on the floor do not
    // survive the wave break — the next wave opens with a clean field. Chests
    // stay: they are rewards, not litter.
    for (const pickup of this.pickups.splice(0)) {
      if (!pickup) continue;
      const kind = pickup.getData ? pickup.getData('kind') : null;
      if (kind === 'chest' || kind === 'smallchest') {
        this.pickups.push(pickup);
        continue;
      }
      if (pickup.destroy) pickup.destroy();
    }

    this.waveEnding = false;
    // A fresh wave starts with no chain running: the bounty is per wave.
    this.resetCombo();
    this.clearShrine();
    this.clearIcePatches();

    if (this.spawnTimer) {
      this.spawnTimer.remove();
      this.spawnTimer = null;
    }

    // 首领返场: the first boss sometimes crawls back out of the floor as a big
    // elite during the quiet stretch between the first and the second boss. On
    // the second boss wave it joins in alongside the real thing, less often.
    this.clearRecalledBoss();
    const recalled = recallBossForWave(wave);
    const recallChance = isBossWave(wave) ? 0.35 : 0.6;
    if (recalled && Math.random() < recallChance) {
      const span = isBossWave(wave)
        ? 12000
        : Math.max(4000, (waveDuration(wave) - 10) * 1000);
      const at = Phaser.Math.Between(3000, span);
      this.recallTimer = this.time.delayedCall(at, () => {
        this.recallTimer = null;
        if (!this.running || this.waveEnding || this.state.wave !== wave) return;
        this.spawnRecalledBoss(recalled);
      });
    }

    // 固定炮塔 sets up shop for the whole wave, boss waves included.
    this.spawnWaveTurrets();

    if (isBossWave(wave)) {
      // A boss wave has no clock: it ends when the boss falls. Half of the
      // usual horde still trickles in beside it, on a slower tick, so the boss
      // stays the fight and the minions stay pressure.
      this.bossFight = true;
      s.waveLeft = 0;
      this.wavePlan = this.scalePlan(bossSpawnPlan(wave));
      this.spawnTimer = this.time.addEvent({
        delay: this.wavePlan.delay,
        loop: true,
        callback: this.spawnTick,
        callbackScope: this
      });
      const bossDef = bossForWave(wave);
      this.banner(
        isEndlessWave(wave) ? `无尽波 ${wave} · 首领` : `第 ${wave} 波 · 首领`,
        bossDef ? `击败「${bossDef.name}」结束这一波` : '击败首领结束这一波'
      );
      this.time.delayedCall(700, () => this.spawnBoss());
      return;
    }

    this.bossFight = false;
    s.waveLeft = waveDuration(wave);

    this.wavePlan = this.scalePlan(waveSpawnPlan(wave));
    this.spawnTimer = this.time.addEvent({
      delay: this.wavePlan.delay,
      loop: true,
      callback: this.spawnTick,
      callbackScope: this
    });

    this.banner(
      isEndlessWave(wave) ? `无尽波 ${wave}` : `第 ${wave} 波`,
      `坚持 ${Math.round(s.waveLeft)} 秒`
    );
  }

  /// Drops one extra enemy of a given kind at a random edge of the field.
  spawnExtra(typeKey) {
    const def = ENEMY_TYPES[typeKey];
    if (!def) return;

    markDiscovered(typeKey);

    const field = this.layout.field;
    const edge = Phaser.Math.Between(0, 3);
    let x = 0;
    let y = 0;
    {
      const p = this.spawnPoint(def.radius || 12);
      x = p.x;
      y = p.y;
    }

    this.makeEnemy(def, x, y);
  }

  /// 宝箱: the reward a boss wave leaves behind. A small pixel box that
  /// hovers just off the floor inside a blinking frame, and waits to be walked
  /// onto. No light column: all the glow belongs to the box itself.
  spawnChest(x, y) {
    const W = this.world;
    let cx = x;
    let cy = y;
    if (cx === undefined || cy === undefined) {
      const a = Math.random() * Math.PI * 2;
      const d = 90 + Math.random() * 150;
      cx = Phaser.Math.Clamp(this.player.x + Math.cos(a) * d, 60, W.width - 60);
      cy = Phaser.Math.Clamp(this.player.y + Math.sin(a) * d, 60, W.height - 60);
    }

    const chest = this.add
      .image(cx, cy, 'pick-chest')
      .setDepth(4)
      .setScale(1.7);
    playFx(this, cx, cy, 'fx-spark', 1.6);

    // It hovers a few pixels above the floor, so it reads as a prize waiting
    // to be stepped on rather than as scenery.
    this.tweens.add({
      targets: chest,
      y: cy - 7,
      duration: 1150,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });
    // The box glows while its owner waits.
    this.tweens.add({
      targets: chest,
      alpha: { from: 0.75, to: 1 },
      duration: 420,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });

    chest.setData('kind', 'chest');
    this.pickups.push(chest);

    this.chestToast('宝箱出现，踩上去开！', '#ffe38a');
    haptic('level_up');
    Sfx.lootAppear();
  }

  /// What a random trinket the run can still take looks like.
  pickChestItem() {
    const pool = ITEM_POOL.filter(
      (def) =>
        (this.items[def.key] || 0) < (def.max || 1) &&
        (!def.active || !this.character.noActive)
    );

    if (pool.length === 0) return null;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  /// Opens a box: one or two rewards at a quality the shop rarely offers.
  openChest(chest) {
    const wave = this.state.wave;
    const count = Math.random() < 0.4 ? 2 : 1;
    const x = chest.x;
    const y = chest.y;

    let best = null;

    this.spawnBurst(x, y, 0xffd166, 14);
    this.lootRings(x, y);
    haptic('level_up');
    Sfx.lootDing();

    for (let i = 0; i < count; i++) {
      const rarity = rollChestRarity();
      if (!best || rarity.rank > best.rank) best = rarity;

      const wantWeapon =
        this.state.weapons.length < WEAPON_SLOTS && Math.random() < 0.45;

      if (wantWeapon) {
        // 只掉爆炸类武器: the day's rule narrows the box to explosive guns.
        const keys = Object.keys(WEAPONS).filter(
          (k) => !this.dailyIs('boomonly') || WEAPONS[k].style === 'explosive'
        );
        const key = keys.length > 0 ? keys[Math.floor(rand() * keys.length)] : null;
        const def = WEAPONS[key];
        if (def) {
          this.state.weapons.push({
            key,
            level: weaponLevel(wave),
            rarity: rarity.key
          });
          this.refreshSchoolTiers();
          this.drawWeaponSlots();
          this.chestToast(
            `获得${rarity.name}武器：${weaponName(def, rarity.key)}！`,
            rarity.hex
          );
          continue;
        }
      }

      const def = this.pickChestItem();
      if (def && this.addItem(def.key)) {
        this.chestToast(`获得${rarity.name}道具：${def.name}！`, rarity.hex);
        continue;
      }

      // 金钥匙: every chest pays half again as much.
      const coins = Math.round((20 + wave * 2) * (this.state.chestBonus || 1));
      this.addCoins(coins);
      this.chestToast(`获得 ${coins} 金币！`, '#ffe66d');
    }

    // A purple or red drop gets a second, rarity-coloured pop on top.
    if (best && best.rank >= 3) {
      this.time.delayedCall(120, () => {
        this.lootRings(x, y, best.color);
        Sfx.lootBurst(panFor(x, this.layout.width));
        this.cameras.main.flash(110, 150, 235, 255);
      });
    }

    // A boss box closes the ceremony: the way on appears once it is opened.
    if (this.chestPhase) this.showChestContinue();
  }

  /// A pixel ring blown out from the box, twice, so an open reads as a pop.
  lootRings(x, y, tint) {
    for (let i = 0; i < 2; i++) {
      const ring = this.add
        .image(x, y, 'loot-ring')
        .setDepth(9)
        .setScale(0.45)
        .setAlpha(0.95)
        .setTint(tint === undefined ? 0xffd166 : tint);

      this.tweens.add({
        targets: ring,
        scale: 2.8 + i * 0.7,
        alpha: 0,
        delay: i * 80,
        duration: 380 + i * 90,
        ease: 'Cubic.out',
        onComplete: () => ring.destroy()
      });
    }
  }

  /// A reward line that names the quality it came in at.
  chestToast(text, color) {
    const W = this.layout.width;
    const H = this.layout.height;

    const label = this.add
      .text(W / 2, H * 0.4, text, {
        fontFamily: FONT,
        fontSize: `${Math.round(15 * this.layout.uiScale)}px`,
        color: color || '#ffe66d',
        fontStyle: 'bold',
        backgroundColor: '#0b1220',
        padding: {
          x: Math.round(12 * this.layout.uiScale),
          y: Math.round(8 * this.layout.uiScale)
        }
      })
      .setOrigin(0.5)
      .setDepth(30);
    this.adoptHud([label]);

    this.tweens.add({
      targets: label,
      y: label.y - 34,
      alpha: 0,
      delay: 1600,
      duration: 500,
      onComplete: () => label.destroy()
    });
  }

  // ------------------------------------------------------------------ cheats

  /// Turns the two tiny test buttons on or off. They sit in the top-right corner,
  /// half transparent, and only exist while a run is being tested.
  setCheatMode(on) {
    this.cheatMode = !!on;
    this.clearCheatButtons();
    if (!this.cheatMode) return;

    const s = this.layout.uiScale;
    const hud = hudGeometry(this.layout);
    const x = this.layout.width - 24 * s;
    const y = hud.timerY + hud.timerH + 34 * s;
    const w = 40 * s;
    const h = 32 * s;

    const skip = makeButton(this, {
      x,
      y,
      width: w,
      height: h,
      icon: 'chevrons-right',
      accent: 0xcbb489,
      fill: 0x05080b,
      quiet: true,
      depth: 24,
      onPress: () => this.cheatSkipWave()
    });

    const kill = makeButton(this, {
      x,
      y: y + h + 10 * s,
      width: w,
      height: h,
      icon: 'skull',
      accent: 0xcbb489,
      fill: 0x05080b,
      quiet: true,
      depth: 24,
      onPress: () => this.cheatKillAll()
    });

    this.cheatItems = skip.items.concat(kill.items);
    this.adoptHud(this.cheatItems);
    for (const item of this.cheatItems) item.setAlpha(0.55);
  }

  clearCheatButtons() {
    for (const item of this.cheatItems || []) {
      if (item && item.destroy) item.destroy();
    }
    this.cheatItems = [];
  }

  toggleCheat() {
    this.setCheatMode(!this.cheatMode);
    return this.cheatMode;
  }

  /// Ends the current wave at once, boss waves included: they hand over to the
  /// chest ceremony exactly as a real kill would.
  cheatSkipWave() {
    if (!this.running || this.waveEnding) return;

    haptic('tick');
    this.endWave();
  }

  /// Wipes the screen: the boss outright, everything else through its own death
  /// path so the drops and achievements still work.
  cheatKillAll() {
    if (!this.running || this.waveEnding) return;

    haptic('tick');

    if (this.bossFight && this.boss && this.boss.active) {
      this.damageEnemy(this.boss, (this.boss.getData('maxHp') || 1) + 9999);
      return;
    }

    for (const enemy of this.enemies.getChildren().slice()) {
      if (enemy.active) this.killEnemy(enemy);
    }
  }

  endWave() {
    if (this.waveEnding) return;
    this.waveEnding = true;

    // 通关: the twentieth wave ending is the clear, banked before the chest
    // ceremony so it is saved even if the app closes on the summary.
    if (this.state.wave === ENDLESS_FROM) {
      try {
        // 解锁提示: clearing a danger can open a hero whose condition is a
        // clear, so the new face gets its own gold banner.
        this.announceAchievements(
          recordClear(this.difficulty.key, this.character.key)
        );
      } catch (error) {
        console.warn('Saving the clear failed:', error);
      }
    }

    this.clearRecalledBoss();
    this.clearBossLasers();
    if (this.chargeTelegraph) this.chargeTelegraph.clear();

    if (this.spawnTimer) {
      this.spawnTimer.remove();
      this.spawnTimer = null;
    }

    // Everything left on the field evaporates so the player is never hit while
    // reading the reward screen — orbs included.
    for (const enemy of this.enemies.getChildren().slice()) {
      if (!enemy.active) continue;
      this.spawnBurst(
        enemy.x,
        enemy.y,
        enemy.getData('color') || COLORS.purple,
        5
      );
      this.kill(enemy);
    }
    for (const shot of this.enemyShots.getChildren().slice()) {
      if (shot.active) this.kill(shot);
    }

    // Turrets are wave equipment: they fold up when the wave is cleared.
    this.clearTurrets();

    // 牛奶壶 heals every wave's end; 银杯 pays a purse at the same moment.
    const waveHeal = this.state.waveHeal || 0;
    if (waveHeal > 0) {
      this.state.hp = Math.min(this.state.maxHp, this.state.hp + waveHeal);
    }
    this.state.hp = Math.min(this.state.maxHp, this.state.hp + 10);
    const waveCoins = this.state.waveCoins || 0;
    if (waveCoins > 0) {
      const bonus = this.addCoins(waveCoins);
      if (bonus > 0) this.notify(`+${bonus} 金币`, this.player.x, this.player.y - 10);
    }
    // 收获: the harvest stat pays its flat purse at every wave's end.
    const harvest = Math.round(this.state.harvest || 0);
    if (harvest > 0) this.addCoins(harvest);
    haptic('wave_clear');
    Sfx.waveClear();

    // The wave pays out its remaining coin budget at the player's feet, so the
    // income for a wave is steady no matter how many enemies showed up.
    const value =
      (this.state.coinMult || 1) *
      (this.state.coinBonus || 1) *
      this.difficulty.coin *
      this.comboCoinBonus() *
      this.dailyCoinMult();
    const remaining = Math.max(0, this.coinBudget - this.coinsDropped);

    if (remaining > 0) {
      const chunks = Math.min(8, remaining);
      const perChunk = Math.ceil(remaining / chunks);

      for (let i = 0; i < chunks; i++) {
        this.dropCoin(this.player.x, this.player.y, 18, perChunk * value);
      }
      this.coinsDropped += remaining;
    }

    const rewardGems = 2 + Math.floor(this.state.wave / 5);
    for (let i = 0; i < rewardGems; i++) {
      this.dropGem(this.player.x, this.player.y, 1, 16);
    }

    this.announceAchievements(
      recordAchievement({ maxCoins: Math.floor(this.state.coins) })
    );

    // A boss wave ends in a quiet ceremony instead of the usual rush: the arena
    // empties, the music softens, and a chest waits in the middle.
    if (isBossWave(this.state.wave)) {
      this.beginBossLoot();
      return;
    }

    this.finishWave();
  }

  /// The wave proper is over: level-up cards first, then the shop.
  finishWave() {
    // Experience earned this wave is spent now, on the way into the shop, so the
    // shop's prices are weighed against the numbers the player actually has.
    // Deferred one tick, so a boss dying inside a physics step never freezes the
    // world halfway through it.
    if (this.levelsQueued > 0) {
      this.shopAfterLevels = true;
      this.time.delayedCall(0, () => {
        if (!this.shopAfterLevels || !this.running) return;
        if (this.flushLevelUps()) return;
        this.shopAfterLevels = false;
        this.leaveWave();
      });
      return;
    }

    this.leaveWave();
  }

  /// Where a finished wave goes next: the victory summary after the twentieth
  /// wave, and the shop after every other one.
  leaveWave() {
    if (this.state.wave === ENDLESS_FROM && !this.victoryOpen) {
      this.openVictory();
      return;
    }

    this.openShop();
  }

  /// 首领战结束: clear the screen, hush the music and put a chest in the middle
  /// of the arena. The player has to walk onto it.
  beginBossLoot() {
    this.chestPhase = true;
    this.bossFight = false;
    duckMusic(0.25);

    for (const shot of this.enemyShots.getChildren().slice()) {
      if (shot.active) this.kill(shot);
    }

    // 石灯笼神龛: the lantern at the top of the arena is the boss's whole
    // reward now — no chest, only its two blessings.
    this.spawnShrine();
    this.showChestContinue();

    this.banner('首领已击败', '顶上的石灯笼还亮着，踩上去祈福');
    haptic('wave_clear');
  }

  /// After the chest has been opened: the way on to the settlement.
  showChestContinue() {
    if (this.chestButton) return;

    const s = this.layout.uiScale;
    const W = this.layout.width;
    const H = this.layout.height;

    this.chestButton = makeButton(this, {
      x: W / 2,
      y: H * 0.66,
      width: Math.min(W - 80, 260 * s),
      height: Math.round(52 * s),
      label: this.state.wave === ENDLESS_FROM ? '查看战果' : '进入补给站',
      fontSize: Math.round(16 * s),
      accent: 0xffd166,
      depth: 20,
      onPress: () => this.finishChestPhase()
    });
    this.adoptHud(this.chestButton.items);
    // 石灯笼: a blessing still being chosen stays in front of the way on.
    if (this.shrineChoice) {
      for (const item of this.chestButton.items) item.setVisible(false);
    }
  }

  finishChestPhase() {
    if (!this.chestPhase) return;

    this.chestPhase = false;
    // 石灯笼神龛: the blessing ends with the ceremony when the field closes.
    this.clearShrine();
    duckMusic(1);

    if (this.chestButton) {
      for (const item of this.chestButton.items) item.destroy();
      this.chestButton = null;
    }

    haptic('tick');
    this.finishWave();
  }

  // ------------------------------------------------------- 石灯笼神龛

  /// 石灯笼神龛: after every boss falls a small stone lantern lights up near
  /// the top of the arena. Stepping on it lets the hero pick one of two
  /// blessings — a quarter of max health back, or a purse of coins that grows
  /// with the wave. It stays lit until the hero picks or the wave moves on.
  spawnShrine() {
    this.clearShrine();

    const W = this.world;
    const x = Math.round(W.width / 2);
    const y = 88;
    const s = this.layout.uiScale;
    const parts = [];

    const shadow = this.add.ellipse(0, 34, 46, 16, 0x000000, 0.3);
    const halo = this.add.circle(0, -4, 30, 0xffb648, 0.22);
    halo.setAlpha(0.5);
    const core = this.add.circle(0, -4, 14, 0xffd27a, 0.3);
    core.setAlpha(0.4);
    parts.push(shadow, halo, core);

    if (this.textures.exists('shrine-lantern')) {
      parts.push(this.add.image(0, 0, 'shrine-lantern').setScale(0.85));
    }

    const label = this.add
      .text(0, -54, '石灯笼 · 踩上祈福', {
        fontFamily: FONT,
        fontSize: `${Math.max(9, Math.round(10 * s))}px`,
        color: '#ffd27a',
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setAlpha(0.92);
    parts.push(label);

    const container = this.add.container(x, y, parts).setDepth(3);

    this.tweens.add({
      targets: halo,
      alpha: 0.9,
      scale: 1.3,
      duration: 620,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });
    this.tweens.add({
      targets: core,
      alpha: 0.85,
      scale: 1.25,
      duration: 380,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });
    this.tweens.add({
      targets: label,
      y: -58,
      duration: 720,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut'
    });

    this.spawnBurst(x, y - 8, 0xffb648, 10);
    playFx(this, x, y - 6, 'fx-spark', 1.6);

    this.shrine = {
      container,
      x,
      y
    };
  }

  updateShrine() {
    const shrine = this.shrine;
    if (!shrine) return;

    if (!shrine.container || !shrine.container.active) {
      this.clearShrine();
      return;
    }

    // 不限时: the lantern and its blessing wait for the player's own pick —
    // no countdown can burn the offer out any more.

    if (this.shrineChoice) return;
    if (
      !this.running ||
      this.choiceOpen ||
      this.shopOpen ||
      this.pausedByUser
    ) {
      return;
    }

    const dist = Phaser.Math.Distance.Between(
      this.player.x,
      this.player.y,
      shrine.x,
      shrine.y
    );
    if (dist <= 28) this.openShrineChoice();
  }

  /// 二选一: the two blessings a lit lantern offers — a quarter of the hero's
  /// health back, or a purse of coins that grows with the wave.
  openShrineChoice() {
    const shrine = this.shrine;
    if (!shrine || this.shrineChoice) return;

    const s = this.layout.uiScale;
    const W = this.layout.width;
    const H = this.layout.height;
    const wave = this.state.wave || 1;
    const heal = Math.max(1, Math.round(this.state.maxHp * 0.25));
    const coins = 18 + 5 * wave;

    const items = [];
    const shade = this.add
      .rectangle(W / 2, H / 2, W, H, 0x000000, 0.38)
      .setDepth(23);

    const panelW = Math.min(W - 44, Math.round(300 * s));
    const panelH = Math.round(182 * s);
    const cx = W / 2;
    const cy = H * 0.44;

    const frame = this.add.graphics().setDepth(25);
    frame.fillStyle(COLORS.panel, 0.97);
    frame.fillRoundedRect(cx - panelW / 2, cy - panelH / 2, panelW, panelH, 12);
    frame.lineStyle(2, COLORS.accent, 0.95);
    frame.strokeRoundedRect(
      cx - panelW / 2 + 1,
      cy - panelH / 2 + 1,
      panelW - 2,
      panelH - 2,
      12
    );
    frame.lineStyle(1, 0xe8b34b, 0.55);
    frame.strokeRoundedRect(
      cx - panelW / 2 + 5,
      cy - panelH / 2 + 5,
      panelW - 10,
      panelH - 10,
      9
    );

    const title = this.add
      .text(cx, cy - panelH / 2 + 24 * s, '石灯笼的祝福', {
        fontFamily: FONT,
        fontSize: `${Math.round(15 * s)}px`,
        color: '#ffd27a',
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(26);
    title.setShadow(0, 1, '#140b05', 2, false, true);

    const hint = this.add
      .text(cx, cy - panelH / 2 + 45 * s, '选一样带走', {
        fontFamily: FONT,
        fontSize: `${Math.round(11 * s)}px`,
        color: COLORS.dim
      })
      .setOrigin(0.5)
      .setDepth(26);

    const btnW = panelW - 34 * s;
    const btnH = Math.round(42 * s);
    const healBtn = makeButton(this, {
      x: cx,
      y: cy - panelH / 2 + 82 * s,
      width: btnW,
      height: btnH,
      label: `回复体力 +${heal}`,
      accent: 0x39b37a,
      fontSize: Math.round(14 * s),
      depth: 26,
      onPress: () => this.takeShrine('heal')
    });
    const coinBtn = makeButton(this, {
      x: cx,
      y: cy - panelH / 2 + 134 * s,
      width: btnW,
      height: btnH,
      label: `一袋金币 +${coins}`,
      accent: 0xe8b34b,
      fontSize: Math.round(14 * s),
      depth: 26,
      onPress: () => this.takeShrine('coins')
    });

    items.push(shade, frame, title, hint);
    for (const item of healBtn.items) items.push(item);
    for (const item of coinBtn.items) items.push(item);

    this.adoptHud(items);
    this.shrineChoice = { items, heal, coins };

    // The way on at the chest waits behind the lantern's offer.
    if (this.chestButton) {
      for (const item of this.chestButton.items) item.setVisible(false);
    }

    haptic('tick');
  }

  takeShrine(kind) {
    const shrine = this.shrine;
    const choice = this.shrineChoice;
    if (!shrine || !choice) return;

    const x = shrine.x;
    const y = shrine.y;

    this.closeShrineChoice();

    if (kind === 'heal') {
      this.healNow(choice.heal);
      this.notify(`回复体力 +${choice.heal}`, x, y - 26);
    } else {
      const gained = this.addCoins(choice.coins);
      this.notify(`+${gained} 金币`, x, y - 26);
      Sfx.coin(panFor(x, this.layout.width));
    }

    // 祝福: the pick is what puts the lantern out.
    playFx(this, x, y - 6, 'fx-spirit', 2);
    this.spawnBurst(x, y - 6, kind === 'heal' ? 0x5ee69a : 0xffd166, 14);
    haptic('pickup');
    this.dissolveShrine();
  }

  closeShrineChoice() {
    const choice = this.shrineChoice;
    if (!choice) return;
    this.shrineChoice = null;

    for (const item of choice.items) {
      if (item && item.destroy) item.destroy();
    }

    if (this.chestButton && this.chestPhase) {
      for (const item of this.chestButton.items) item.setVisible(true);
    }
  }

  /// 神龛消散: the lantern dims, shrinks and is gone.
  dissolveShrine() {
    const shrine = this.shrine;
    if (!shrine) return;
    this.shrine = null;

    const container = shrine.container;
    if (!container || !container.active) return;

    playFx(this, shrine.x, shrine.y - 6, 'fx-spirit', 1.8);
    this.spawnBurst(shrine.x, shrine.y, 0xffb648, 12);

    const parts = container.list.slice();
    for (const part of parts) this.tweens.killTweensOf(part);
    this.tweens.killTweensOf(container);

    this.tweens.add({
      targets: container,
      alpha: 0,
      scale: 0.72,
      duration: 380,
      ease: 'Cubic.in',
      onComplete: () => {
        for (const part of parts) {
          if (part && part.destroy) part.destroy();
        }
        container.destroy();
      }
    });
  }

  clearShrine() {
    this.closeShrineChoice();

    const shrine = this.shrine;
    if (!shrine) return;
    this.shrine = null;

    const container = shrine.container;
    if (!container) return;

    for (const part of container.list.slice()) {
      this.tweens.killTweensOf(part);
      if (part && part.destroy) part.destroy();
    }
    this.tweens.killTweensOf(container);
    if (container.active) container.destroy();
  }

  /// 难度数量: the danger multiplies how many enemies may stand on the field
  /// and how many arrive per tick, so a higher danger is a thicker horde.
  scalePlan(plan) {
    const count = this.difficulty.count || 1;
    return {
      delay: plan.delay,
      count: Math.max(1, Math.round(plan.count * (1 + (count - 1) * 0.5))),
      cap: Math.max(4, Math.round(plan.cap * count))
    };
  }

  startNextWave() {
    this.startWave(this.state.wave + 1);
  }

  spawnTick() {
    if (!this.running || this.waveEnding) return;

    this.maybeDropHeart();

    // 宝鼠: all run long, a low chance of one coin rat dashing across the
    // field. Never more than two at once, so the purse stays a treat.
    let mice = 0;
    for (const enemy of this.enemies.getChildren()) {
      if (enemy.active && enemy.getData('kind') === 'mouse') mice += 1;
    }
    if (mice < 2 && rand() < 0.04) this.spawnExtra('mouse');

    const plan = this.wavePlan || this.scalePlan(waveSpawnPlan(this.state.wave));
    if (this.enemies.countActive(true) >= plan.cap) return;

    for (let i = 0; i < plan.count; i++) this.spawnEnemy();
  }

  /// A heart on the floor, more likely the deeper and harder the run gets. Below
  /// a third health the rate climbs hard, but a single mercy drop starts a ten
  /// second cooldown, so a nearly dead player cannot farm hearts by staying low.
  maybeDropHeart() {
    const s = this.state;
    const base =
      Math.min(0.22, 0.02 + s.wave * 0.008) * (this.difficulty.hp || 1);

    const now = this.time.now;
    const inDanger = s.maxHp > 0 && s.hp / s.maxHp < 0.3;
    const mercy = inDanger && now >= (this.mercyUntil || 0);

    const chance = mercy ? Math.min(0.6, base * 2.5) : base;
    if (Math.random() >= chance) return;

    this.dropHeart();

    if (!mercy) return;

    this.mercyUntil = now + 10000;
    this.mercyGlowAt = now;
  }

  spawnEnemy() {
    const typeKey = pickEnemyType(this.state.wave);
    const def = ENEMY_TYPES[typeKey];
    if (!def) return;

    markDiscovered(typeKey);

    const field = this.layout.field;
    const edge = Phaser.Math.Between(0, 3);
    let x = 0;
    let y = 0;
    {
      const p = this.spawnPoint(def.radius || 12);
      x = p.x;
      y = p.y;
    }

    this.makeEnemy(def, x, y);
  }

  /// The boss drops into the top of the arena on its own, after the warning
  /// banner has had a moment to read. Which boss it is depends on the wave.
  spawnBoss() {
    if (!this.running || !this.bossFight) return;

    const def = bossForWave(this.state.wave);
    if (!def) return;

    // 图鉴: the boss is filed under its own key, so the archive shows which
    // one has actually been met instead of one generic 首领 page.
    markDiscovered(def.key || 'boss');

    const view = this.viewRect();
    const boss = this.makeEnemy(
      def,
      Phaser.Math.Clamp(view.x + view.w / 2, 60, this.world.width - 60),
      Phaser.Math.Clamp(view.y + 70, 60, this.world.height - 60)
    );
    if (!boss) return;

    this.boss = boss;
    this.clearBossLasers();
    boss.setCollideWorldBounds(true);
    boss.setData('actionTimer', 1400);
    boss.setData('summonAt', this.time.now + 4200);
    boss.setData('step', 0);
    boss.setData('variant', def.variant);
    boss.setData('bossName', def.name);
    boss.setData('bossColor', def.color);
    this.spawnBurst(boss.x, boss.y, def.color, 16);
    // 首领出场: a spirit rises with smoke around it and the whole arena gives
    // a shiver, so the arrival is felt before the first shot is fired.
    playFx(this, boss.x, boss.y - 12, 'fx-spirit', 3.2);
    playFx(this, boss.x, boss.y, 'fx-smoke', 3);
    this.cameras.main.shake(240, 0.005);
    haptic('impact');
    Sfx.boss();
  }

  /// 首领返场: the wave-five brute clawing its way back out as a big elite. It
  /// uses the ordinary chase AI, so it never touches the boss bar, the boss
  /// phase or the boss ceremony — it is just a very large, very rich monster.
  spawnRecalledBoss(def) {
    const p = this.spawnPoint(30);
    const x = p.x;
    const y = p.y;

    const boss = this.makeEnemy(def, x, y);
    if (!boss) return;

    this.spawnBurst(x, y, def.color, 18);
    this.notify('首领返场', x, y - 30);
    this.banner('首领返场', `${def.name} 又爬起来了`);
    haptic('charge');
    Sfx.boss();
  }

  clearRecalledBoss() {
    if (this.recallTimer) {
      this.recallTimer.remove();
      this.recallTimer = null;
    }
  }

  makeEnemy(def, x, y) {
    const wave = this.state.wave;

    const enemy = this.enemies.create(x, y, def.texture);
    if (!enemy) return null;

    // Sparks alive on screen; the burst effect uses this to keep its budget.
    this.liveBursts = this.liveBursts || 0;

    enemy.setDepth(3);
    enemy.setData('textureKey', def.texture);
    // 体型: the ground shadow is sized by the cast scale it was drawn for, so
    // an actor-sheet enemy (16px frames drawn large) keeps a small shadow.
    const shadowBase = def.shadow !== undefined ? def.shadow : def.scale || 1;
    const shadow = this.add
      .image(x, y + 16, 'shadow')
      .setDepth(2)
      .setScale(shadowBase * 0.9 * ART_SCALE);
    enemy.setData('shadow', shadow);
    enemy.setData('shadowOffset', Math.round(14 * ART_SCALE * shadowBase));
    if (def.behaviour === 'boss') enemy.play(`${def.texture}-idle`, true);
    // Nothing walks up under the HUD strip; the world bounds take care of it.
    enemy.setCollideWorldBounds(true);
    if (def.scale && def.scale !== 1) enemy.setScale(def.scale);
    // The physics circle always sits in the middle of the sprite frame.
    enemy.body.setCircle(
      def.radius,
      enemy.width / 2 - def.radius,
      enemy.height / 2 - def.radius
    );

    // Every three waves the whole bestiary steps up a tier. The curve lives in
    // enemies.js so the late run cannot quietly drift out of control.
    const scale = waveScaling(wave);

    // The boss is a checkpoint rather than one more body: it outgrows the horde
    // it leads, so every fifth wave is a real wall. Its health is tuned so the
    // fight lands at about thirty to forty seconds of the run's own damage,
    // however deep the run has gone.
    const bossBoost =
      def.behaviour === 'boss' ? 1.2 * (1 + 0.04 * wave) : 1;
    // 铁壁妖怪: a daily rule can thicken every hide on the field.
    const tough = this.dailyIs('tough') ? 1.15 : 1;
    const hp = Math.max(
      1,
      Math.round(def.hp * scale.hp * bossBoost * this.difficulty.hp * tough)
    );
    enemy.setData('hp', hp);
    enemy.setData('maxHp', hp);

    // 新敌人特性: which kind this is (for 骷髅's revive), the giant slime's
    // split point, and the little switches each behaviour reads.
    enemy.setData('kind', def.kind || null);
    enemy.setData('splitAt', def.split ? Math.round(hp * def.split) : 0);
    enemy.setData('splitType', def.splitType || null);
    enemy.setData('splitCount', def.splitCount || 0);
    enemy.setData('reviveLeft', def.revive || 0);
    enemy.setData('ghost', def.ghost ? 1 : 0);
    enemy.setData('nearSpeed', def.nearSpeed || 0);
    enemy.setData('nearRange', def.nearRange || 0);
    enemy.setData('laser', def.laser ? 1 : 0);
    enemy.setData('ink', def.ink ? 1 : 0);
    enemy.setData('fanCount', def.fanCount || 0);
    enemy.setData('fanSpread', def.fanSpread || 0);
    enemy.setData('stomp', def.stomp ? 1 : 0);
    enemy.setData('stompAt', this.time.now + 2400);
    enemy.setData('chestDrop', def.chestDrop || 0);

    // Individuals differ: a herd moving at exactly one speed reads as scenery,
    // a herd with fast and slow members reads as a hunt.
    const jitter =
      def.behaviour === 'boss' ? 1 : Phaser.Math.FloatBetween(0.85, 1.25);
    // 妖怪狂奔: a daily rule can speed every monster on the field up.
    const haste = this.dailyIs('speed') ? 1.2 : 1;
    enemy.setData('speed', def.speed * scale.speed * jitter * haste);
    // A boss hits harder than the tier it stands in, but only slightly: one
    // charge should cost a chunk of health, never the whole run.
    const hitBoost = 1;
    enemy.setData(
      'damage',
      Math.round(def.damage * scale.damage * hitBoost * this.difficulty.damage)
    );

    // Steering: how far ahead of the player this one aims, plus a slow weave so
    // it never runs in a dead straight line.
    enemy.setData('lead', Phaser.Math.FloatBetween(0.06, 0.26));
    // 蛇: its own weave is a wide S-curve, fixed so the slither keeps its
    // shape; everyone else gets a small wobble.
    enemy.setData(
      'weave',
      def.weave !== undefined ? def.weave : Phaser.Math.FloatBetween(0, 0.22)
    );
    enemy.setData('phase', Math.random() * Math.PI * 2);
    enemy.setData('xp', Math.max(1, Math.round((def.xp || 1) * this.difficulty.xp)));
    enemy.setData('gems', def.gems || 1);
    enemy.setData('coins', def.coins || 1);
    enemy.setData('coinChance', def.coinChance === undefined ? 1 : def.coinChance);
    enemy.setData('weaponChance', def.weaponChance || 0);
    enemy.setData('color', def.color);
    enemy.setData('behaviour', def.behaviour || 'chase');

    if (def.behaviour === 'ranged') {
      enemy.setData('keepNear', def.keepNear || 150);
      enemy.setData('keepFar', def.keepFar || 250);
      enemy.setData('shootInterval', def.shootInterval || 1900);
      enemy.setData(
        'shotDamage',
        Math.round((def.shotDamage || 7) * scale.damage * this.difficulty.damage)
      );
      enemy.setData(
        'shootTimer',
        (def.shootInterval || 1900) * Phaser.Math.FloatBetween(0.5, 1.2)
      );
      enemy.setData('strafe', Math.random() < 0.5 ? 1 : -1);
    }

    // Only the elite gets a glow beneath it: one look tells you it matters.
    if (def.aura) {
      const aura = this.add
        .ellipse(
          x,
          y,
          def.aura * ART_SCALE,
          def.aura * 0.62 * ART_SCALE,
          def.auraColor || 0xff3d8b,
          0.18
        )
        .setDepth(2);
      enemy.setData('aura', aura);
      this.tweens.add({
        targets: aura,
        alpha: 0.32,
        scale: 1.16,
        duration: 850,
        yoyo: true,
        repeat: -1
      });
    }

    // Spawn-in: scale only, so the physics circle never changes size. The def's
    // own scale is the resting size, which is how a recalled boss stays visibly
    // smaller than the real thing. 体型: everything is drawn at the shared cast
    // scale, bosses included, so the hero no longer dwarfs the horde.
    // 史莱姆: the axolotl sheet is drawn wide and flat, so the slime kinds
    // stand a little taller (stretch) to sit plump instead of squashed.
    const restScale = (def.scale || 1) * ART_SCALE;
    const stretch = def.stretch || 1;
    const restScaleY = restScale * stretch;
    enemy.setScale(0.2 * restScale, 0.2 * restScaleY);
    enemy.setAlpha(0.4);
    this.tweens.add({
      targets: enemy,
      scaleX: restScale,
      scaleY: restScaleY,
      alpha: 1,
      duration: 220,
      ease: 'Back.out'
    });

    return enemy;
  }

  // -------------------------------------------------------------- upgrades

  requestChoice(kind) {
    if (!this.running) return false;

    if (this.choiceOpen || this.bossFight) {
      this.pending.push(kind);
      return false;
    }

    const cards = rollCards(this.stacks, 4, this.state.wave, this.state.luck || 0);
    if (cards.length === 0) return false;

    this.choiceOpen = true;
    // 满手好牌: the cards on screen are the level-up cards. Counting the
    // shop's eight shelf entries here used to hand this out on the first visit.
    this.announceAchievements(recordAchievement({ maxCards: cards.length }));
    if (kind === 'level') {
      haptic('level_up');
      Sfx.levelUp();
    }

    const title =
      kind === 'wave'
        ? `第 ${this.state.wave} 波 完成`
        : `等级提升 · Lv ${this.state.level}`;

    this.scene.launch('Choice', { kind, title, cards });
    this.scene.pause();
    return true;
  }

  /// The price of rerolling the upgrade cards on screen, paid from the purse.
  choiceRerollCost() {
    return 12;
  }

  /// 升级三选一刷新: pays the reroll and hands back a fresh set of cards, or
  /// null when the purse cannot cover it — the choice screen keeps its cards.
  rerollChoice() {
    if (!this.choiceOpen || !this.running) return null;

    const cost = this.choiceRerollCost();
    if ((this.state.coins || 0) < cost) return null;

    this.state.coins -= cost;
    return rollCards(this.stacks, 4, this.state.wave, this.state.luck || 0);
  }

  /// Presents one banked level-up card, if any is waiting. Returns true when a
  /// card was opened, in which case the caller must leave the run frozen. The
  /// level is only taken out of the bank once a card is really on screen, so a
  /// blocked attempt can never swallow it.
  flushLevelUps() {
    if (!this.running) return false;
    if (this.levelsQueued <= 0) return false;
    if (this.choiceOpen || this.bossFight) return false;

    if (!this.requestChoice('level')) return false;

    this.levelsQueued -= 1;
    return true;
  }

  finishChoice() {
    this.choiceOpen = false;

    // The last level-up card of the wave has been picked: the shop opens now.
    if (this.shopAfterLevels) {
      if (this.flushLevelUps()) return;
      this.shopAfterLevels = false;
      // The card screen paused this scene, and a paused scene's clock never
      // fires the shop's delayed launch: let the game tick again first.
      this.scene.resume();
      this.openShop();
      return;
    }

    // Whatever happens here, the run must not be left paused with no UI.
    try {
      // Cards for everything banked during the wave come first, one after
      // another, then any older request.
      if (this.flushLevelUps()) return;

      if (this.pending.length > 0) {
        const kind = this.pending.shift();
        if (this.requestChoice(kind)) return;
      }
    } catch (error) {
      console.warn('Next choice failed:', error);
    }

    if (!this.running) return;

    // The last banked card was picked after the shop, so the next wave starts
    // now that the player has spent their upgrades.
    if (this.pendingWaveStart) {
      this.pendingWaveStart = false;
      this.startNextWave();
    }

    this.scene.resume();
  }

  applyUpgrade(key, value) {
    if (key.startsWith('weapon:')) {
      const weaponKey = key.slice('weapon:'.length);
      const slot = this.state.weapons.find((w) => w.key === weaponKey);
      if (!slot) return;

      slot.level = Math.min(5, (slot.level || 1) + 1);
      this.drawWeaponSlots();
      return;
    }

    const item = UPGRADE_BY_KEY[key];
    if (!item) return;

    this.stacks[key] = (this.stacks[key] || 0) + 1;
    this.cardHistory.push({ key, value });
    item.apply(this.state, value);

    this.clampPlayerStats();
    if (this.state.hp > this.state.maxHp) this.state.hp = this.state.maxHp;
  }

  // ------------------------------------------------------------------ skills

  /// The numbers a character's skill changes for the whole run. Applied when the
  /// run starts and again whenever an item is sold and the stats are rebuilt.
  applyCharacterStats(s) {
    const skill = this.character && this.character.skill;
    if (!skill) return;

    if (skill.key === 'phase') {
      // 幻影: crits land far more often, and every hit stings twice as much.
      s.critChance = Math.min(0.9, (s.critChance || 0) + 0.3);
    } else if (skill.key === 'barrage') {
      // 爆破狂: a wider reach and a splinter of splash on everything, slower.
      s.range *= 1.3;
      s.fireInterval *= 1.2;
      s.splashBonus = (s.splashBonus || 0) + 40;
    }
  }

  /// One permanent little gift from 随遇而安.
  applySkillBonus(s, key) {
    if (key === 'maxhp') {
      s.maxHp += 5;
      s.hp = Math.min(s.maxHp, s.hp + 5);
    } else if (key === 'damage') {
      s.damage *= 1.05;
    } else if (key === 'firerate') {
      s.fireInterval *= 0.95;
    } else if (key === 'speed') {
      s.speed *= 1.04;
    } else if (key === 'armor') {
      s.armor = Math.min(0.6, (s.armor || 0) + 0.02);
    } else if (key === 'crit') {
      s.critChance = Math.min(0.9, (s.critChance || 0) + 0.03);
    }
  }

  /// 随遇而安: every third wave hands out one permanent stat, chosen at random.
  applyAdaptBonus(wave) {
    const skill = this.character && this.character.skill;
    if (!skill || skill.key !== 'adapt' || wave % 3 !== 0) return;

    const options = [
      { key: 'maxhp', label: '生命上限 +5' },
      { key: 'damage', label: '攻击力 +5%' },
      { key: 'firerate', label: '攻速 +5%' },
      { key: 'speed', label: '移速 +4%' },
      { key: 'armor', label: '护甲 +2%' },
      { key: 'crit', label: '暴击 +3%' }
    ];

    const pick = options[Math.floor(Math.random() * options.length)];
    this.skillBonuses.push(pick.key);
    this.applySkillBonus(this.state, pick.key);

    haptic('level_up');
    this.notify(
      `随遇而安：${pick.label}`,
      this.layout.width / 2,
      this.layout.height * 0.24
    );
  }

  /// 反伤重甲: whatever lands on the tank is thrown back at everything close.
  thornsBurst() {
    const radius = 78;
    const damage = Math.max(2, this.state.maxHp * 0.06);
    const player = this.player;

    // 护盾: the plate opens in a blue shield as the hit is thrown back.
    playFx(this, player.x, player.y, 'fx-shield', 2.2);

    const ring = this.add
      .circle(player.x, player.y, radius, 0xffd166, 0.18)
      .setDepth(5);
    this.tweens.add({
      targets: ring,
      alpha: 0,
      scale: 1.35,
      duration: 260,
      onComplete: () => ring.destroy()
    });

    for (const enemy of this.enemies.getChildren()) {
      if (!enemy.active) continue;
      const d = Phaser.Math.Distance.Between(player.x, player.y, enemy.x, enemy.y);
      if (d <= radius) this.damageEnemy(enemy, damage);
    }
  }

  /// 荆棘刺甲: the hit is paid back to every enemy on screen, in full.
  thornCoatBurst(damage) {
    // 护盾: the thorns open as a blue shield across the whole screen.
    playFx(this, this.player.x, this.player.y, 'fx-shield', 3.2);

    const ring = this.add
      .circle(this.player.x, this.player.y, 34, 0xff5a72, 0.2)
      .setDepth(5);

    this.tweens.add({
      targets: ring,
      alpha: 0,
      scale: 9,
      duration: 380,
      onComplete: () => ring.destroy()
    });

    for (const enemy of this.enemies.getChildren()) {
      if (!enemy.active) continue;
      this.damageEnemy(enemy, damage);
    }

    haptic('impact');
    Sfx.zap();
  }

  /// Caps runaway stacking, so a long run cannot turn into a free ride: damage
  /// tops out at five times its starting figure, fire rate at four, and the
  /// defensive stats are held down too. The level-up pool stops offering the
  /// stat cards that reach these ceilings.
  clampPlayerStats() {
    const s = this.state;
    const base = this.baseStats;
    if (!base) return;

    s.fireInterval = Math.max(base.fireInterval / 4, s.fireInterval);
    s.damage = Math.min(base.damage * 5, s.damage);
    s.speed = Math.min(base.speed * 2.2, s.speed);
    // 射程上限: only clamped against a real base — a missing base used to turn
    // the whole run's range into NaN, and a NaN range finds no target, so every
    // gun went silent right after its first shop visit.
    if (Number.isFinite(base.range) && base.range > 0) {
      s.range = Math.min(base.range * 2.5, s.range);
    }
    if (!Number.isFinite(s.range) || s.range <= 0) s.range = base.range || 300;
    s.critChance = Math.min(0.75, s.critChance);
    s.armor = Math.min(0.6, s.armor);
    // 回血上限: self-healing tops out, so a tanky build cannot simply out-heal
    // the horde — walking out of trouble stays the real answer.
    s.regen = Math.min(8, s.regen);
    s.outRegen = Math.min(10, s.outRegen);
    s.dodge = Math.min(0.5, s.dodge || 0);
    s.lifesteal = Math.min(0.2, s.lifesteal);
    s.projectiles = Math.min(5, s.projectiles);
  }

  // ------------------------------------------------------------------ shop

  /// Opens the between-wave shop. The run stays frozen until the player either
  /// spends or presses continue, so coins are never spent under pressure.
  openShop() {
    this.shopOpen = true;
    this.shopRefreshes = 0;
    // 商店: the slowest, lightest loop plays while the shop stands open.
    setMusicTrack('shop');
    duckMusic(1);
    this.buildShopStock();

    const launch = () => {
      if (!this.shopOpen) return;
      this.scene.launch('Shop', {
        wave: this.state.wave,
        items: this.shopItems
      });
      this.scene.pause();
    };

    // One tick later, so a boss dying inside a physics step never pauses the
    // world halfway through it. A paused scene never ticks, though, so in that
    // case the shop opens at once instead of waiting for a clock that is stopped.
    if (this.scene.isPaused()) launch();
    else this.time.delayedCall(0, launch);
  }

  /// The shelf is two rows: ITEM_SLOTS trinkets on top and the weapon offers
  /// under them. Whatever the player locked is carried over — through a refresh
  /// and into the next wave's shop — and the rest is rolled fresh.
  buildShopStock() {
    const previous = this.shopItems || [];
    const kept = previous.filter((item) => item.locked && !item.sold);
    const keptItems = kept.filter((item) => item.kind === 'item');
    const keptWeapons = kept.filter((item) => item.kind === 'weapon');

    const fresh = rollShopItems(
      this.state.wave,
      this.items,
      this.state.weapons,
      this.state.luck || 0,
      !this.character.noActive,
      this.starterSchool,
      keptWeapons.map((item) => item.key)
    );
    const items = fresh.filter((item) => item.kind !== 'weapon');
    const weapons = fresh.filter((item) => item.kind === 'weapon');
    const roomForItems = Math.max(0, ITEM_SLOTS - keptItems.length);
    const roomForWeapons = Math.max(0, WEAPON_OFFERS - keptWeapons.length);

    this.shopItems = keptItems
      .concat(items.slice(0, roomForItems), keptWeapons)
      .concat(weapons.slice(0, roomForWeapons));

    return this.shopItems;
  }

  /// Pins a card to the shelf, so a re-roll and the next visit keep it.
  toggleShopLock(index) {
    const item = this.shopItems[index];
    if (!item || item.sold) return false;

    item.locked = !item.locked;
    return item.locked;
  }

  /// Buying from the shelf. The effect is applied first and the coins are only
  /// taken once it has landed, so a card that cannot work never costs money.
  buyShopItem(index) {
    const item = this.shopItems[index];
    if (!item || item.sold) return false;
    if (this.state.coins < item.price) return false;

    if (item.kind === 'item') {
      // A blue-or-better card carries two stacks; apply everything it promised.
      const stacks = Math.max(1, item.stacks || 1);
      let applied = 0;
      for (let i = 0; i < stacks; i++) {
        if (!this.addItem(item.key)) break;
        applied += 1;
      }
      if (applied === 0) return false;
    } else if (item.kind === 'weapon') {
      const mergeIndex = this.weaponMergeIndex(item.key, item.rarity);
      // 传说重样: a legendary duplicate has no tier left to fuse into, so the
      // merge declines — the card then has to become a second gun in its own
      // slot, or be refused outright. Charging for a merge that never happened
      // used to cost the player the coins and hand back nothing.
      if (mergeIndex >= 0 && this.mergeWeaponRarity(mergeIndex)) {
        // fused in place
      } else if (!this.buyWeapon(item)) {
        return false;
      }
    } else if (item.kind === 'upgrade') {
      const def = UPGRADE_BY_KEY[item.key];
      if (!def) return false;
      this.stacks[item.key] = (this.stacks[item.key] || 0) + 1;
      def.apply(this.state);
    } else if (item.kind === 'heal') {
      this.state.hp = Math.min(this.state.maxHp, this.state.hp + item.heal);
    } else if (item.kind === 'buff') {
      // Banked now, switched on when the next wave starts and gone when it ends.
      this.pendingBuff = { key: item.key, mult: item.mult };
    } else {
      return false;
    }

    this.state.coins -= item.price;
    item.sold = true;

    // A discount bought mid-visit applies to the rest of the shelf right away
    // rather than waiting for the next wave.
    if (
      item.kind === 'item' &&
      (item.key === 'coupon' || item.key === 'membercard')
    ) {
      this.repriceShop();
    }

    this.clampPlayerStats();

    if (this.state.hp > this.state.maxHp) this.state.hp = this.state.maxHp;
    return true;
  }

  /// Buying an item: the effect lands at once, the left-hand column picks up
  /// another chip, and an active gadget starts half charged.
  addItem(key) {
    const def = ITEM_BY_KEY[key];
    if (!def) return false;
    // 铁憨憨 can only carry passives: an active gadget simply will not take.
    if (def.active && this.character.noActive) return false;

    const have = this.items[key] || 0;
    if (have >= (def.max || 1)) return false;

    this.items[key] = have + 1;
    if (def.apply) def.apply(this.state);

    if (key === 'rustycoin') {
      // 存钱罐: every coin the monsters drop is worth two, and the purse is
      // never capped again.
      this.state.coinMult = 2;
    } else if (key === 'frog') {
      this.frogCharge = 0;
    } else if (key === 'teapot') {
      this.teapotCharge = 0;
    } else if (def.active) {
      this.activeTimers[key] = activeCooldown(key, this.items[key]) * 0.5;
    }

    this.clampPlayerStats();
    if (this.state.hp > this.state.maxHp) this.state.hp = this.state.maxHp;
    this.refreshSchoolTiers();
    this.drawItemBar();
    this.syncCompanions();
    return true;
  }

  /// What the next re-roll costs: it climbs with every refresh in the same
  /// visit, so re-rolling forever is not free, and 会员卡 takes a slice off.
  refreshCost() {
    const climbs = SHOP_REFRESH_COST * Math.pow(1.6, this.shopRefreshes || 0);
    const cost = Math.round(climbs * refreshDiscount(this.items));
    return Math.max(SHOP_REFRESH_COST, cost);
  }

  /// Paid re-roll of the shop's stock. A bad roll should never be a dead end.
  refreshShopItems() {
    if (!this.shopOpen) return false;

    const cost = this.refreshCost();
    if (this.state.coins < cost) return false;

    this.state.coins -= cost;
    this.shopRefreshes = (this.shopRefreshes || 0) + 1;
    this.buildShopStock();
    return true;
  }

  /// Re-prices the cards still on the shelf, so a 打折券 bought mid-visit shows
  /// up in the prices immediately instead of only on the next wave.
  repriceShop() {
    const discount = shopDiscount(this.items);

    for (const item of this.shopItems) {
      if (item.sold || !item.basePrice) continue;
      item.price = Math.max(10, Math.round((item.basePrice * discount) / 5) * 5);
    }
  }

  /// Leaving the shop hands out the upgrades earned during the wave — after the
  /// fight, never inside it — and the next wave starts once the last card is
  /// picked. With nothing banked the run simply rolls on.
  leaveShop() {
    this.shopOpen = false;
    // The shop's slow loop gives way to the fight as soon as the shop closes;
    // the next wave's start puts the boss loop in when it is a boss wave.
    setMusicTrack('battle');
    duckMusic(1);

    if (!this.running) return;

    if (this.levelsQueued > 0) {
      this.pendingWaveStart = true;
      if (this.flushLevelUps()) return;
      this.pendingWaveStart = false;
    }

    this.startNextWave();
    this.scene.resume();
  }

  applyWaveBuff(buff) {
    const s = this.state;
    if (buff.key === 'damage') s.damage *= buff.mult;
    else if (buff.key === 'firerate') s.fireInterval *= buff.mult;
    else if (buff.key === 'speed') s.speed *= buff.mult;
  }

  clearWaveBuff() {
    if (!this.activeBuff) return;

    const s = this.state;
    const buff = this.activeBuff;
    if (buff.key === 'damage') s.damage /= buff.mult;
    else if (buff.key === 'firerate') s.fireInterval /= buff.mult;
    else if (buff.key === 'speed') s.speed /= buff.mult;

    this.activeBuff = null;
  }

  // --------------------------------------------------------------- weapons

  /// The left-hand inventory: weapon chips in a two-wide grid under the status
  /// bar, one chip per gun, so a full arsenal still fits on a phone.
  drawWeaponSlots() {
    const g = this.slotGfx;
    if (!g || !this.slotIcons) return;

    g.clear();
    for (const icon of this.slotIcons) icon.destroy();
    this.slotIcons = [];
    this.slotPositions = [];

    const layout = this.layout;
    const s = layout.uiScale;

    const chip = Math.max(20, Math.round(23 * s));
    const gap = Math.max(4, Math.round(5 * s));
    const pad = 6;
    const cols = 2;

    const weapons = this.state.weapons;
    const rows = Math.max(1, Math.ceil(weapons.length / cols));

    const width = cols * chip + (cols - 1) * gap + pad * 2;
    const height = rows * chip + (rows - 1) * gap + pad * 2;
    const x = 8;
    const y = layout.topInset + Math.round(72 * s) + 6;

    g.fillStyle(0x2a1d12, 0.42);
    g.fillRoundedRect(x, y, width, height, 10);
    g.lineStyle(1, 0xc8402a, 0.2);
    g.strokeRoundedRect(x, y, width, height, 10);

    this.slotsBox = { x, y, width, height, chip, gap, pad, cols };
    const r = chip / 2;

    // Which chips have a partner waiting for a merge, so they can show the
    // little up arrow.
    const mergeable = new Set();
    for (const pair of this.mergeablePairs()) {
      mergeable.add(pair.a);
      mergeable.add(pair.b);
    }

    weapons.forEach((slot, index) => {
      const def = weaponDef(slot);
      if (!def) return;

      const col = index % 2;
      const row = Math.floor(index / 2);
      const cx = x + 6 + r + col * (chip + gap);
      const cy = y + 6 + r + row * (chip + gap);

      this.slotPositions.push({ x: cx, y: cy, r });

      // A weapon keeps the colour of the rarity it was bought at.
      const ringColor = slot.rarity ? rarityColor(slot.rarity) : def.color;

      g.fillStyle(0x332414, 0.9);
      g.fillCircle(cx, cy, r);
      g.lineStyle(2, ringColor, 0.85);
      g.strokeCircle(cx, cy, r);

      const chipIcon = addItemIcon(this, cx, cy, slot.key, r * 1.45, 21);
      this.adoptHud([chipIcon]);
      this.slotIcons.push(chipIcon);

      if (mergeable.has(index)) {
        this.slotIcons.push(
          this.add
            .text(cx + r * 0.8, cy - r * 0.85, '↑', {
              fontFamily: 'system-ui, -apple-system, sans-serif',
              fontSize: `${Math.round(r * 0.95)}px`,
              color: '#ffd166',
              fontStyle: 'bold'
            })
            .setOrigin(0.5)
            .setDepth(23)
        );
      }

      const level = Math.min(slot.level || 1, 4);
      for (let p = 0; p < level; p++) {
        const px = cx - (level - 1) * 3 + p * 6;
        g.fillStyle(ringColor, 0.9);
        g.fillCircle(px, cy + r + 2, 1.5);
      }
    });

    // The item column hangs underneath, so it moves with the panel.
    this.adoptHud(this.slotIcons);
    this.drawItemBar();
  }

  /// The item column: every trinket and gadget owned, stacked under the weapon
  /// chips in the same left-hand column.
  drawItemBar() {
    const g = this.itemGfx;
    if (!g) return;

    g.clear();
    for (const node of this.itemIcons) node.destroy();
    this.itemIcons = [];
    this.itemPositions = {};

    const owned = ITEM_POOL.filter((def) => (this.items[def.key] || 0) > 0);
    if (owned.length === 0 || !this.slotsBox) return;

    const box = this.slotsBox;
    const s = this.layout.uiScale;

    const chip = Math.max(18, Math.round(21 * s));
    const gap = Math.max(4, Math.round(5 * s));
    const pad = 6;
    const cols = 2;

    const rows = Math.ceil(owned.length / cols);
    const width = cols * chip + (cols - 1) * gap + pad * 2;
    const height = rows * chip + (rows - 1) * gap + pad * 2;
    const x = box.x;
    const y = box.y + box.height + 6;

    g.fillStyle(0x2a1d12, 0.42);
    g.fillRoundedRect(x, y, width, height, 10);
    g.lineStyle(1, 0xc8402a, 0.2);
    g.strokeRoundedRect(x, y, width, height, 10);

    const r = chip / 2;

    owned.forEach((def, index) => {
      const col = index % 2;
      const row = Math.floor(index / 2);
      const cx = x + pad + r + col * (chip + gap);
      const cy = y + pad + r + row * (chip + gap);
      const stacks = this.items[def.key] || 1;

      this.itemPositions[def.key] = { x: cx, y: cy, r };

      g.fillStyle(0x332414, 0.9);
      g.fillCircle(cx, cy, r);
      g.lineStyle(2, def.color, def.active ? 0.9 : 0.6);
      g.strokeCircle(cx, cy, r);

      const trinketIcon = addItemIcon(this, cx, cy, def.key, r * 1.45, 21);
      this.adoptHud([trinketIcon]);
      this.itemIcons.push(trinketIcon);

      const pips = Math.min(stacks, 4);
      for (let p = 0; p < pips; p++) {
        const px = cx - (pips - 1) * 3 + p * 6;
        g.fillStyle(def.color, 0.9);
        g.fillCircle(px, cy + r + 2, 1.5);
      }
    });
  }

  /// Recharge arcs for the active items, redrawn each frame on their own layer.
  drawItemCharges() {    const g = this.chargeGfx;
    if (!g) return;

    g.clear();
    if (!this.itemPositions) return;

    for (const key of Object.keys(this.itemPositions)) {
      const def = ITEM_BY_KEY[key];
      if (!def || !def.active) continue;

      const pos = this.itemPositions[key];
      const stacks = this.items[key] || 1;
      const full = activeCooldown(key, stacks);
      const left = Math.max(0, this.activeTimers[key] || 0);
      const ratio = 1 - Math.min(1, left / full);

      if (ratio >= 1) {
        g.lineStyle(2, def.color, 0.9);
        g.strokeCircle(pos.x, pos.y, pos.r + 3);
        continue;
      }

      g.lineStyle(2, def.color, 0.55);
      g.beginPath();
      g.arc(
        pos.x,
        pos.y,
        pos.r + 3,
        -Math.PI / 2,
        -Math.PI / 2 + Math.PI * 2 * ratio,
        false
      );
      g.strokePath();
    }
  }

  /// A quick ring around the slot that just changed, standing in for a floating
  /// "you got X" label.
  flashSlot(index) {
    const pos = this.slotPositions && this.slotPositions[index];
    if (!pos) return;

    const ring = this.add
      .circle(pos.x, pos.y, pos.r, 0xffffff, 0.3)
      .setDepth(21)
      .setScale(0.85);
    this.tweens.add({
      targets: ring,
      scale: 1.7,
      alpha: 0,
      duration: 320,
      onComplete: () => ring.destroy()
    });
  }

  /// Picking a crate up: a duplicate levels the weapon you already own, a free
  /// slot simply takes the new gun, and a full rack opens the swap-or-merge
  /// screen instead of silently throwing something away.
  acquireWeapon(key) {
    const def = WEAPONS[key];
    if (!def) return;

    const owned = this.state.weapons.find((w) => w.key === key);
    if (owned) {
      owned.level = Math.min(5, (owned.level || 1) + 1);
      this.refreshSchoolTiers();
      this.drawWeaponSlots();
      this.flashSlot(this.state.weapons.indexOf(owned));
      Sfx.buy();
      return;
    }

    if (this.state.weapons.length < WEAPON_SLOTS) {
      this.state.weapons.push({ key, level: 1 });
      this.refreshSchoolTiers();
      this.drawWeaponSlots();
      this.flashSlot(this.state.weapons.length - 1);
      Sfx.buy();
      return;
    }

    this.openWeaponChoice(key);
  }

  /// All three slots are taken: ask which gun to give up, or whether to weld two
  /// of them together and keep the newcomer as well.
  openWeaponChoice(key) {
    const def = WEAPONS[key];
    if (!def || this.weaponChoice) return;

    this.weaponChoice = key;

    const carried = this.state.weapons.map((slot) => {
      const carriedDef = weaponDef(slot);
      return {
        key: slot.key,
        name: carriedDef ? carriedDef.name : slot.key,
        emoji: carriedDef ? carriedDef.emoji : '🔫',
        color: carriedDef ? carriedDef.color : 0xe8b34b,
        level: slot.level || 1
      };
    });

    this.time.delayedCall(0, () => {
      if (!this.weaponChoice) return;
      this.scene.launch('Weapon', {
        weapon: { key, name: def.name, emoji: def.emoji, color: def.color },
        carried
      });
      this.scene.pause();
    });
  }

  applyWeaponPick(index) {
    const key = this.weaponChoice;
    const slots = this.state.weapons;
    if (!key || !slots[index]) return false;

    slots[index] = { key, level: 1 };
    this.cooldowns[index] = 0;

    this.weaponChoice = null;
    this.refreshSchoolTiers();
    this.drawWeaponSlots();
    this.flashSlot(index);
    Sfx.buy();
    return true;
  }

  mergeWeapons(a, b) {
    const key = this.weaponChoice;
    const slots = this.state.weapons;
    const first = slots[a];
    const second = slots[b];
    if (!first || !second || a === b) return false;

    const evolved = evolvedWeapon(first, second);
    if (!evolved) return false;

    const kept = slots.filter((_, index) => index !== a && index !== b);
    const level = Math.max(first.level || 1, second.level || 1);
    const next = [{ key: evolved.key, def: evolved, level }];

    for (const slot of kept) next.push(slot);
    if (key && next.length < WEAPON_SLOTS) next.push({ key, level: 1 });

    this.state.weapons = next;
    this.cooldowns = [];
    this.weaponChoice = null;

    this.refreshSchoolTiers();
    this.drawWeaponSlots();
    // 进化: the same ring and spark marks the evolved gun landing in its slot.
    this.evolveFx();
    Sfx.levelUp();
    haptic('level_up');

    this.announceAchievements(recordAchievement({ evolved: 1 }));
    return true;
  }

  /// 合成进化光圈: the ring of light and its sparks over the hero.
  evolveFx() {
    if (!this.player) return;
    playFx(this, this.player.x, this.player.y + 8, 'fx-circle', 2.8);
    playFx(this, this.player.x, this.player.y - 6, 'fx-spark', 1.6);
  }

  skipWeaponPick() {
    this.weaponChoice = null;
  }

  finishWeaponChoice() {
    this.weaponChoice = null;
    if (!this.running) return;
    this.scene.resume();
  }

  /// The shop asks these three things before it charges for a weapon.
  weaponMergeIndex(key, rarity) {
    return this.state.weapons.findIndex(
      (slot) => slot.key === key && (slot.rarity || 'common') === rarity
    );
  }

  needsWeaponSlot(key, rarity) {
    if (this.weaponMergeIndex(key, rarity) >= 0) return false;
    return this.state.weapons.length >= WEAPON_SLOTS;
  }

  /// A bought duplicate fuses into the gun already carried: same slot, next
  /// rarity, one more level.
  mergeWeaponRarity(index) {
    const slot = this.state.weapons[index];
    if (!slot) return false;

    const next = nextRarity(slot.rarity || 'common');
    if (!next) return false;

    slot.rarity = next.key;
    slot.level = Math.min(5, (slot.level || 1) + 1);
    this.cooldowns = [];
    this.refreshSchoolTiers();
    this.drawWeaponSlots();
    this.flashSlot(index);
    return true;
  }

  /// Swaps one carried gun for the weapon just paid for, freeing old for new.
  replaceWeaponSlot(slotIndex, shopIndex) {
    const item = this.shopItems[shopIndex];
    if (!item || item.sold) return false;

    const slot = this.state.weapons[slotIndex];
    if (!slot) return false;
    if (this.state.coins < item.price) return false;

    this.state.coins -= item.price;
    item.sold = true;

    this.state.weapons[slotIndex] = {
      key: item.key,
      level: item.level || 1,
      rarity: item.rarity || 'common'
    };

    this.cooldowns = [];
    this.refreshSchoolTiers();
    this.drawWeaponSlots();
    this.flashSlot(slotIndex);
    return true;
  }

  weaponSellPrice(slot) {
    const def = weaponDef(slot);
    if (!def) return 0;

    const rarity = rarityFor(slot.rarity);
    return 8 + rarity.rank * 8 + Math.max(0, (slot.level || 1) - 1) * 4;
  }

  /// Sells a carried gun for part of what it is worth, freeing its slot.
  sellWeapon(index) {
    const slot = this.state.weapons[index];
    if (!slot) return 0;
    if (this.state.weapons.length <= 1) return 0;

    const refund = this.weaponSellPrice(slot);
    this.state.coins += refund;
    this.state.weapons.splice(index, 1);
    this.cooldowns = [];
    this.refreshSchoolTiers();
    this.drawWeaponSlots();
    return refund;
  }

  itemSellPrice(key) {
    const def = ITEM_BY_KEY[key];
    if (!def) return 0;
    return 10;
  }

  /// Sells one stack of an item. The run's stats are replayed from the base
  /// snapshot afterwards, so the sold bonus really disappears.
  sellItem(key) {
    const def = ITEM_BY_KEY[key];
    const stacks = this.items[key] || 0;
    if (!def || stacks <= 0) return 0;

    const refund = this.itemSellPrice(key);
    this.state.coins += refund;

    if (stacks <= 1) delete this.items[key];
    else this.items[key] = stacks - 1;

    this.rebuildRunStats();
    this.refreshSchoolTiers();
    this.drawItemBar();
    this.syncCompanions();
    return refund;
  }

  /// Rebuilds every stat from the starting snapshot, then replays the level-up
  /// cards and the items still owned. Used when an item is sold.
  rebuildRunStats() {
    const s = this.state;
    const base = this.baseRun;
    if (!base) return;

    s.maxHp = base.maxHp;
    s.speed = base.speed;
    s.damage = base.damage;
    s.fireInterval = base.fireInterval;
    s.range = base.range;
    s.bulletSpeed = base.bulletSpeed;
    s.pickupRadius = base.pickupRadius;

    s.regen = 0;
    s.armor = 0;
    s.lifesteal = 0;
    s.critChance = 0;
    s.critMult = 2;
    s.dodge = 0;
    s.luck = 0;
    s.projectiles = 1;
    s.pierceBonus = 0;
    s.slowOnHit = 0;
    s.outRegen = 0;
    s.styleBonus = { bullet: 1, energy: 1, explosive: 1, blade: 1 };
    s.elementOverride = {};
    s.weaponSynergy = 0;
    s.splashBonus = 0;
    s.slowBonus = 0;
    s.chainKill = 0;
    s.coinCap = Number.POSITIVE_INFINITY;
    s.coinMult = 1;
    s.minionRate = 1;
    s.bounceShots = 0;
    s.giantShots = 0;
    s.berserk = 0;
    s.thorncoat = 0;
    s.greedyBonus = 0;
    s.gardenManual = 0;
    // 新物品: every switch the sixteen newer trinkets write is cleared here too.
    // Missing one of these used to leave its bonus in place and then apply it a
    // second time from the items still owned, so selling anything compounded it
    // (排箫 and 沙漏 turned the arena permanently slow and fast).
    s.burnDuration = 0;
    s.fireWeaponBonus = 1;
    s.frostSlowBonus = 1;
    s.thunderChain = 0;
    s.rockBonus = 1;
    s.plantRange = 1;
    s.mirrorChance = 0;
    s.cooldownMult = 1;
    s.chestBonus = 1;
    s.waveCoins = 0;
    s.waveHeal = 0;
    s.enemySlow = 1;
    s.coinBonus = 1;
    s.poisonBonus = 1;

    for (const card of this.cardHistory) {
      const def = UPGRADE_BY_KEY[card.key];
      if (!def) continue;
      def.apply(s, card.value);
    }

    for (const key of Object.keys(this.items)) {
      const def = ITEM_BY_KEY[key];
      if (!def || !def.apply) continue;
      for (let i = 0; i < this.items[key]; i++) def.apply(s);
    }

    if (this.items.rustycoin) s.coinMult = 2;

    // The skill's own modifiers and every 随遇而安 gift go back on top, so a sale
    // can never quietly strip them.
    this.applyCharacterStats(s);
    for (const key of this.skillBonuses) this.applySkillBonus(s, key);

    this.clampPlayerStats();
    s.hp = Math.min(s.hp, s.maxHp);
  }

  /// Equips the weapon bought from the wave shop. Duplicates are kept as their
  /// own slot so a pair can be merged into a higher tier.
  buyWeapon(item) {
    const def = WEAPONS[item.key];
    if (!def) return false;
    if (this.state.weapons.length >= WEAPON_SLOTS) return false;

    this.state.weapons.push({
      key: item.key,
      level: item.level || 1,
      rarity: item.rarity || 'common'
    });

    this.cooldowns = [];
    this.refreshSchoolTiers();
    this.drawWeaponSlots();
    return true;
  }

  /// Every pair of identical guns at the same rarity, ready to be welded into
  /// the next tier. Pairs are consumed two at a time.
  mergeablePairs() {
    const slots = this.state.weapons;
    const groups = new Map();

    slots.forEach((slot, index) => {
      const rarity = slot.rarity || 'common';
      if (!nextRarity(rarity)) return;

      const groupKey = `${slot.key}:${rarity}`;
      if (!groups.has(groupKey)) {
        groups.set(groupKey, { key: slot.key, rarity, indices: [] });
      }
      groups.get(groupKey).indices.push(index);
    });

    const pairs = [];
    groups.forEach((group) => {
      for (let i = 0; i + 1 < group.indices.length; i += 2) {
        pairs.push({
          a: group.indices[i],
          b: group.indices[i + 1],
          key: group.key,
          rarity: group.rarity,
          next: nextRarity(group.rarity)
        });
      }
    });

    return pairs;
  }

  /// Fuses two identical guns into one of the next rarity, for a little gold.
  mergeWeaponPair(a, b) {
    const slots = this.state.weapons;
    const first = slots[a];
    const second = slots[b];
    if (!first || !second || a === b) return false;

    const rarity = first.rarity || 'common';
    if (second.key !== first.key) return false;
    if ((second.rarity || 'common') !== rarity) return false;

    const next = nextRarity(rarity);
    if (!next) return false;

    const cost = mergeCost(rarity);
    if (this.state.coins < cost) return false;

    this.state.coins -= cost;
    first.rarity = next.key;
    first.level = Math.max(first.level || 1, second.level || 1);
    slots.splice(b, 1);

    this.cooldowns = [];
    this.drawWeaponSlots();
    this.flashSlot(a);
    // 合成: the same ring and spark as a level-up marks the gun's new tier.
    this.evolveFx();
    Sfx.levelUp();
    haptic('level_up');
    return true;
  }

  /// 掉落箭头: a small arrow on the screen edge points at every chest, heart
  /// and coin lying off screen, so nothing dropped far away is ever lost.
  drawDropArrows() {
    const g = this.arrowGfx;
    if (!g) return;
    g.clear();

    const view = this.viewRect();
    const ui = viewSize(this);
    const hud = hudGeometry(this.layout).safeTop;
    const minX = 22;
    const maxX = ui.width - 22;
    const minY = hud + 26;
    const maxY = ui.height - 34;
    const items = [];

    for (const pickup of this.pickups || []) {
      if (!pickup.active) continue;
      const kind = pickup.getData('kind');
      if (
        kind !== 'chest' &&
        kind !== 'smallchest' &&
        kind !== 'heart' &&
        kind !== 'fruit' &&
        kind !== 'coin'
      ) {
        continue;
      }
      const sx = pickup.x - view.x;
      const sy = pickup.y - view.y;
      if (sx >= 0 && sx <= ui.width && sy >= hud && sy <= ui.height) continue;
      const core =
        kind === 'chest' || kind === 'smallchest'
          ? 0
          : kind === 'heart' || kind === 'fruit'
            ? 1
            : 2;
      items.push({ kind, sx, sy, pri: core });
    }
    if (items.length === 0) return;

    items.sort((a, b) => a.pri - b.pri);
    const colors = {
      chest: 0xffd166,
      smallchest: 0xffd166,
      heart: 0x39ff9e,
      fruit: 0x9fe06e,
      coin: 0xffc94d
    };
    const shown = items.slice(0, 8);

    for (const it of shown) {
      const cx = ui.width / 2;
      const cy = (hud + ui.height) / 2;
      const dx = it.sx - cx;
      const dy = it.sy - cy;
      const a = Math.atan2(dy, dx);
      let t = Infinity;
      if (Math.abs(dx) > 0.001) {
        t = Math.min(t, Math.abs(((dx > 0 ? maxX : minX) - cx) / dx));
      }
      if (Math.abs(dy) > 0.001) {
        t = Math.min(t, Math.abs(((dy > 0 ? maxY : minY) - cy) / dy));
      }
      if (!Number.isFinite(t)) continue;
      const x = cx + dx * t;
      const y = cy + dy * t;
      const size = it.pri === 0 ? 11 : 8;
      const ca = Math.cos(a);
      const sa = Math.sin(a);

      g.fillStyle(0x140b05, 0.55);
      g.fillCircle(x, y, size + 3);
      g.fillStyle(colors[it.kind], 0.95);
      g.beginPath();
      g.moveTo(x + ca * size, y + sa * size);
      g.lineTo(
        x - ca * size * 0.6 - sa * size * 0.75,
        y - sa * size * 0.6 + ca * size * 0.75
      );
      g.lineTo(
        x - ca * size * 0.6 + sa * size * 0.75,
        y - sa * size * 0.6 - ca * size * 0.75
      );
      g.closePath();
      g.fillPath();
    }
  }

  /// 小地图: a small map in the top-right corner shows where the hero, the
  /// boss (when there is one) and every chest are standing in the village.
  drawMinimap() {
    const g = this.minimapGfx;
    if (!g || !this.world) return;
    g.clear();

    const W = this.world;
    const ui = viewSize(this);
    const hud = hudGeometry(this.layout).safeTop;
    const boxW = 58;
    const boxH = 78;
    const sc = Math.min(boxW / W.width, boxH / W.height);
    const mw = W.width * sc;
    const mh = W.height * sc;
    const mx = ui.width - mw - 12;
    const my = hud + 10;

    g.fillStyle(0x140b05, 0.72);
    g.fillRoundedRect(mx - 4, my - 4, mw + 8, mh + 8, 6);
    g.lineStyle(1.5, 0xc8402a, 0.85);
    g.strokeRoundedRect(mx - 4, my - 4, mw + 8, mh + 8, 6);

    const px = mx + Phaser.Math.Clamp(this.player.x, 0, W.width) * sc;
    const py = my + Phaser.Math.Clamp(this.player.y, 0, W.height) * sc;
    g.fillStyle(0x39ff9e, 1);
    g.fillCircle(px, py, 2.6);

    if (this.boss && this.boss.active) {
      const bx = mx + Phaser.Math.Clamp(this.boss.x, 0, W.width) * sc;
      const by = my + Phaser.Math.Clamp(this.boss.y, 0, W.height) * sc;
      const pulse = 0.7 + 0.3 * Math.sin(this.time.now / 160);
      g.fillStyle(0xff3d6e, pulse);
      g.fillCircle(bx, by, 3.6);
    }

    for (const pickup of this.pickups || []) {
      if (!pickup.active || pickup.getData('kind') !== 'chest') continue;
      const cx = mx + Phaser.Math.Clamp(pickup.x, 0, W.width) * sc;
      const cy = my + Phaser.Math.Clamp(pickup.y, 0, W.height) * sc;
      g.fillStyle(0xffd166, 1);
      g.fillRect(cx - 2, cy - 2, 4, 4);
    }
  }

  notify(text, x, y) {
    const label = this.add
      .text(x, y - 24, text, {
        fontFamily: FONT,
        fontSize: `${Math.round(14 * this.layout.uiScale)}px`,
        color: '#fff3d6',
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(31);

    this.tweens.add({
      targets: label,
      y: y - 64,
      alpha: 0,
      duration: 1000,
      ease: 'Cubic.out',
      onComplete: () => label.destroy()
    });
  }

  // ----------------------------------------------------------- achievements

  /// A short gold banner whenever the archive gains something, so it is noticed
  /// without stopping the fight.
  announceAchievements(items) {
    if (!items || items.length === 0) return;

    haptic('level_up');
    Sfx.levelUp();

    items.forEach((def, index) => {
      this.time.delayedCall(index * 320, () => {
        this.showAchievementToast(def, index);
      });
    });
  }

  showAchievementToast(def, index) {
    if (!this.layout) return;

    const field = this.layout.field;
    const s = this.layout.uiScale;
    const width = Math.min(field.width - 48, 340 * s);
    const height = Math.round(42 * s);
    const cx = field.centerX;
    // The banner hangs under the top bars — the clock, the boss bar and the
    // chain line — instead of over the clock, so nothing lands on anything.
    const y =
      (this.safeTop || field.height * 0.2) +
      Math.round(56 * s) +
      height / 2 +
      index * (height + 8);

    const bg = this.add.graphics().setDepth(40).setAlpha(0);
    bg.fillStyle(0x2a2413, 0.97);
    bg.fillRoundedRect(cx - width / 2, y - height / 2, width, height, 12);
    bg.lineStyle(2, 0xffd166, 0.85);
    bg.strokeRoundedRect(cx - width / 2, y - height / 2, width, height, 12);
    bg.y = -16;

    const label = this.add
      .text(cx, y, `${def.skill ? '角色解锁' : '成就达成'}：${def.name}`, {
        fontFamily: FONT,
        fontSize: `${Math.round(14 * s)}px`,
        color: COLORS.goldHex,
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(41)
      .setAlpha(0);
    label.setResolution(TEXT_RESOLUTION);
    label.y = y - 16;
    this.adoptHud([bg, label]);

    this.tweens.add({
      targets: [bg, label],
      alpha: 1,
      y: '+=16',
      duration: 240,
      ease: 'Cubic.out'
    });

    this.time.delayedCall(2400, () => {
      if (!bg.active || !label.active) return;
      this.tweens.add({
        targets: [bg, label],
        alpha: 0,
        y: '-=16',
        duration: 320,
        onComplete: () => {
          bg.destroy();
          label.destroy();
        }
      });
    });
  }

  // ------------------------------------------------------------------- end

  gameOver() {
    if (!this.running) return;
    this.running = false;

    let result = null;
    try {
      result = recordRun({
        wave: this.state.wave,
        kills: this.state.kills,
        time: this.state.runTime,
        difficulty: this.difficulty.key
      });
    } catch (error) {
      console.warn('Saving the run failed:', error);
    }

    // 每日挑战: only the day's first result counts. A second attempt on the
    // same day leaves the record alone.
    if (this.dailyDate) {
      try {
        recordDaily({
          date: this.dailyDate,
          wave: this.state.wave,
          kills: this.state.kills,
          time: this.state.runTime,
          difficulty: this.difficulty.key
        });
      } catch (error) {
        console.warn('Saving the daily result failed:', error);
      }
    }

    this.announceAchievements(
      recordAchievement({
        totalKills: result && result.best ? result.best.totalKills : 0,
        maxCoins: Math.floor(this.state.coins)
      })
    );
    // 解锁提示: a run that ends can be the run that opens a hero — 500 kills,
    // or a danger cleared — so the banner rings for the new face too.
    if (result && result.newly && result.newly.length) {
      this.announceAchievements(result.newly);
    }

    // Star dust is the meta currency: earned at the end of a run, spent outside
    // it. In-run coins never leave the run.
    const shardReward = shardsForRun(this.state.wave);
    const shardTotal = addShards(shardReward);

    if (this.spawnTimer) {
      this.spawnTimer.remove();
      this.spawnTimer = null;
    }

    this.releaseJoystick();
    this.player.setVelocity(0, 0);

    // Freeze the field so nothing keeps sliding around behind the summary.
    for (const enemy of this.enemies.getChildren()) {
      if (enemy.body) enemy.body.velocity.set(0, 0);
    }
    for (const shot of this.enemyShots.getChildren()) {
      if (shot.body) shot.body.velocity.set(0, 0);
    }

    this.player.setTint(0xff8899);
    this.cameras.main.shake(320, 0.012);
    haptic('game_over');
    Sfx.gameOver();
    this.spawnBurst(this.player.x, this.player.y, COLORS.danger, 14);

    this.tweens.add({
      targets: this.player,
      alpha: 0.2,
      duration: 520,
      ease: 'Back.in'
    });

    // Straight to the summary — no timer and no scene pause in between, so the
    // run can never end up sitting frozen with nothing on screen.
    this.scene.launch('GameOver', {
      wave: this.state.wave,
      kills: this.state.kills,
      time: this.state.runTime,
      records: result
        ? result.records
        : { wave: false, kills: false, time: false },
      best: result ? result.best : null,
      shards: shardReward,
      shardTotal
    });
  }

  /// 通关结算: the normal run is won on wave twenty. The summary opens on its
  /// own and offers the endless mode or the way home.
  openVictory() {
    this.victoryOpen = true;
    duckMusic(0.3);
    // 通关: clearing wave twenty banks the clear, opens the next danger and
    // marks how far this character has come.
    try {
      this.announceAchievements(
        recordClear(this.difficulty.key, this.character.key)
      );
    } catch (error) {
      console.warn('Saving the clear failed:', error);
    }

    const launch = () => {
      if (!this.victoryOpen) return;
      this.scene.launch('Victory', {
        wave: this.state.wave,
        kills: this.state.kills,
        time: this.state.runTime,
        shards: shardsForRun(this.state.wave)
      });
      this.scene.pause();
    };

    if (this.scene.isPaused()) launch();
    else this.time.delayedCall(0, launch);
  }

  /// 进入无尽模式: the victory summary closes and wave twenty-one starts at
  /// once. Waves keep their numbering and the horde keeps scaling from there.
  enterEndless() {
    this.scene.stop('Victory');
    this.victoryOpen = false;
    duckMusic(1);
    try {
      this.announceAchievements(
        recordClear(this.difficulty.key, this.character.key)
      );
    } catch (error) {
      console.warn('Saving the clear failed:', error);
    }
    if (!this.running) return;

    if (this.scene.isPaused()) this.scene.resume();
    this.startNextWave();
  }

  /// 结束本局: the run is banked right where the victory summary stands, with
  /// the same records, achievements and star dust a death would leave behind.
  finishVictory() {
    this.scene.stop('Victory');
    this.victoryOpen = false;
    if (!this.running) return;
    this.running = false;
    duckMusic(1);

    let result = null;
    try {
      result = recordRun({
        wave: this.state.wave,
        kills: this.state.kills,
        time: this.state.runTime,
        difficulty: this.difficulty.key
      });
    } catch (error) {
      console.warn('Saving the run failed:', error);
    }

    if (this.dailyDate) {
      try {
        recordDaily({
          date: this.dailyDate,
          wave: this.state.wave,
          kills: this.state.kills,
          time: this.state.runTime,
          difficulty: this.difficulty.key
        });
      } catch (error) {
        console.warn('Saving the daily result failed:', error);
      }
    }

    this.announceAchievements(
      recordAchievement({
        totalKills: result && result.best ? result.best.totalKills : 0,
        maxCoins: Math.floor(this.state.coins)
      })
    );
    if (result && result.newly && result.newly.length) {
      this.announceAchievements(result.newly);
    }

    try {
      addShards(shardsForRun(this.state.wave));
    } catch (error) {
      console.warn('Saving star dust failed:', error);
    }

    this.goToTitle();
  }

  userPause() {
    if (
      !this.running ||
      this.choiceOpen ||
      this.shopOpen ||
      this.weaponChoice ||
      this.victoryOpen
    )
      return;
    this.pausedByUser = true;
    this.releaseJoystick();
    this.player.setVelocity(0, 0);
    this.scene.pause();
  }

  userResume() {
    this.pausedByUser = false;
    this.scene.resume();
  }

  /// Restarts the run from scratch: the scene shuts itself down and every
  /// overlay goes with it, then create() runs again and re-launches the HUD.
  restartRun() {
    this.scene.stop('Choice');
    this.scene.stop('Weapon');
    this.scene.stop('Hud');
    this.scene.stop('GameOver');
    this.scene.stop('Victory');
    if (this.scene.isPaused()) this.scene.resume();
    this.scene.restart({ daily: this.dailyDate, starterKey: this.starterKey });
  }

  goToTitle() {
    this.scene.stop('Choice');
    this.scene.stop('Weapon');
    this.scene.stop('Hud');
    this.scene.stop('GameOver');
    this.scene.stop('Victory');
    if (this.scene.isPaused()) this.scene.resume();
    this.scene.start('Title');
  }

  // ---------------------------------------------------------------- resize

  onResize() {
    if (!this.world || !this.player || !this.running) return;

    const view = viewSize(this);
    this.layout = computeLayout(view.width, view.height);
    this.safeTop = hudGeometry(this.layout).safeTop;
    this.world = worldSize(view.width, view.height);
    const field = this.world;

    // 扩大场地: the map, its props and its blockers are rebuilt for the new
    // panel shape, and the camera follows over the new bounds.
    this.rebuildMap();
    this.physics.world.setBounds(0, 0, field.width, field.height);
    this.buildBlockers();
    this.refillDestructibles(this.state ? this.state.wave || 1 : 1);
    this.setupCamera();

    const padX = (view.width * (DPR - 1)) / 2;
    const padY = (view.height * (DPR - 1)) / 2;
    this.hudPadX = padX;
    this.hudPadY = padY;
    // The pinned layers stay direct children, so only their offset moves; the
    // rest of the HUD is rebuilt below with the new layout.
    for (const gfx of [
      this.slotGfx,
      this.itemGfx,
      this.mergeGfx,
      this.arrowGfx,
      this.minimapGfx,
      this.dashGfx,
      this.dashRing
    ]) {
      if (!gfx) continue;
      gfx.setPosition(padX, padY);
    }

    this.player.x = Phaser.Math.Clamp(this.player.x, 18, field.width - 18);
    this.player.y = Phaser.Math.Clamp(this.player.y, 18, field.height - 18);
    if (this.player.body) this.player.body.reset(this.player.x, this.player.y);

    this.buildTopBar();
    this.adoptHud([...this.topBarItems, this.dashGfx, this.dashRing, this.dashIcon]);
    this.drawWeaponSlots();
    this.drawItemBar();

    // The test buttons live on the edge of the panel, so a resize rebuilds them.
    if (this.cheatMode) this.setCheatMode(true);
  }

  // ----------------------------------------------------------------- banner

  banner(title, subtitle) {
    const field = this.layout.field;
    const size = Math.round(26 * this.layout.uiScale);

    const text = this.add
      .text(field.centerX, field.height * 0.28, title, {
        fontFamily: FONT,
        fontSize: `${size}px`,
        color: '#fff3d6',
        fontStyle: 'bold'
      })
      .setOrigin(0.5)
      .setDepth(30)
      .setAlpha(0);

    const sub = this.add
      .text(field.centerX, field.height * 0.28 + size + 6, subtitle, {
        fontFamily: FONT,
        fontSize: `${Math.round(size * 0.5)}px`,
        color: COLORS.dim
      })
      .setOrigin(0.5)
      .setDepth(30)
      .setAlpha(0);

    this.adoptHud([text, sub]);
    this.tweens.add({ targets: [text, sub], alpha: 1, duration: 260 });
    this.time.delayedCall(1500, () => {
      this.tweens.add({
        targets: [text, sub],
        alpha: 0,
        duration: 420,
        onComplete: () => {
          text.destroy();
          sub.destroy();
        }
      });
    });
  }
}
