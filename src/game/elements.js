// 元素状态: burning, chilled and poisoned. Every hit that carries an element
// leaves its mark on the enemy it lands on, and the marks live on the enemy
// itself (timestamps and counters in its data) rather than in a table the scene
// has to sweep.
//
// The figures all sit here, so the arena only ever asks what a burn tick is
// worth instead of repeating the number in five places.
//
// Two of them play off each other: fire landing on a frozen enemy flashes the
// ice into steam, which is what makes mixing elements worth chasing.

export const ELEMENTS = {
  burn: {
    key: 'burn',
    name: '燃烧',
    icon: 'flame',
    color: 0xff7a1f,
    hex: '#ff7a1f',
    // Three seconds of smouldering, in half-second bites.
    duration: 3000,
    tickEvery: 500,
    // Each bite is this share of the hit that started it.
    tickShare: 0.06
  },
  frost: {
    key: 'frost',
    name: '冰冻',
    icon: 'snowflake',
    color: 0x9ce6ff,
    hex: '#9ce6ff',
    duration: 2600,
    // Walks at 40% speed: the 60% slow the design calls for.
    slow: 0.4,
    // The third layer in a row pins the enemy where it stands.
    stacksToFreeze: 3,
    freezeFor: 900
  },
  poison: {
    key: 'poison',
    name: '中毒',
    icon: 'droplet',
    color: 0x7fe36b,
    hex: '#7fe36b',
    duration: 4000,
    maxStacks: 5,
    // Every layer lifts everything the enemy takes by this much.
    ampPerStack: 0.05
  }
};

/// The order the status glyphs sit in above an enemy's head.
export const STATUS_KEYS = ['burn', 'frost', 'poison'];
/// Explosive guns set things alight and energy guns freeze them. Bullets and
/// blades carry nothing of their own until a weapon or an item says otherwise.
export const STYLE_ELEMENT = {
  explosive: 'burn',
  energy: 'frost',
  bullet: null,
  blade: null
};

/// Summons have an element of their own, whatever the style table would say.
export const SUMMON_ELEMENTS = {
  turret: 'burn',
  pet: 'poison',
  orb: 'frost',
  drone: 'frost',
  flamer: 'burn',
  mine: 'burn',
  plane: 'burn',
  emp: 'frost',
  frog: 'poison',
  blackhole: 'frost'
};

/// What a summon's damage carries: an orbiting orb freezes, the frog's gas
/// poisons, a mine burns.
export function summonElement(kind) {
  return SUMMON_ELEMENTS[kind] || null;
}

/// What a weapon's shots carry. The weapon's own element wins outright, then an
/// item that rewrites its whole style (烈性炸药, 打嗝的冰块), then the style's
/// default.
export function elementFor(def, state) {
  if (!def) return null;
  if (def.element) return def.element;

  const override =
    state && state.elementOverride ? state.elementOverride[def.style] : null;
  if (override) return override;

  return STYLE_ELEMENT[def.style] || null;
}

/// The definition behind an element key, or null for "carries nothing".
export function elementDef(key) {
  return key ? ELEMENTS[key] || null : null;
}

/// 冰冻: the speed an enemy keeps while chilled. 冰遁卷轴 and 寒冰流 2 件 each
/// deepen the slow by a fifth; the layer count never drops below 15% speed, so
/// nothing is ever pinned for free.
export function frostSpeed(state, iceTier = 0) {
  const base = 1 - ELEMENTS.frost.slow;
  const bonus = (state && state.frostSlowBonus) || 1;
  const bond = iceTier >= 2 ? 1.2 : 1;
  return 1 - Math.min(0.85, base * bonus * bond);
}

/// 灼烧: how long a burn lasts — three seconds, plus a second per 火遁卷轴.
export function burnDuration(state) {
  return ELEMENTS.burn.duration + ((state && state.burnDuration) || 0);
}

/// 剧毒: the cap on poison layers. 剧毒流 4 件 adds three more.
export function poisonMaxStacks(poisonTier = 0) {
  return ELEMENTS.poison.maxStacks + (poisonTier >= 4 ? 3 : 0);
}

/// Every layer of poison lifts everything the enemy takes. 骷髅头 lifts poison
/// by 30% and a 2-piece 剧毒流 lifts it another 30%.
export function poisonAmp(state, layers, poisonTier = 0) {
  const base =
    1 + ELEMENTS.poison.ampPerStack * Math.max(0, layers || 0);
  const items = (state && state.poisonBonus) || 1;
  const bond = poisonTier >= 2 ? 1.3 : 1;
  return base * items * bond;
}
