// 危险 1-5: five danger tiers. The multipliers here are the whole rule set:
// the run applies them to enemy health, damage and count, and to the coins and
// experience a drop pays out. Each tier opens when the tier before it has been
// cleared through wave twenty — see progress.js.

export const CLEAR_WAVE = 20;

export const DIFFICULTIES = [
  {
    key: 'danger1',
    name: '危险1',
    icon: 'shield',
    color: 0x39e6cd,
    hex: '#39e6cd',
    desc: '按原本的节奏推进，适合熟悉机制和练走位。',
    hp: 1,
    damage: 1,
    count: 1,
    coin: 1,
    xp: 1
  },
  {
    key: 'danger2',
    name: '危险2',
    icon: 'flame',
    color: 0x7fe36b,
    hex: '#7fe36b',
    desc: '怪物稍多也稍硬，金币与经验稍微多一点。',
    hp: 1.25,
    damage: 1.15,
    count: 1.15,
    coin: 1.15,
    xp: 1.1
  },
  {
    key: 'danger3',
    name: '危险3',
    icon: 'zap',
    color: 0xffe066,
    hex: '#ffe066',
    desc: '血更厚、出手更痛，数量明显变多。',
    hp: 1.55,
    damage: 1.3,
    count: 1.3,
    coin: 1.3,
    xp: 1.2
  },
  {
    key: 'danger4',
    name: '危险4',
    icon: 'crown',
    color: 0xff9a3f,
    hex: '#ff9a3f',
    desc: '成群的硬骨头，奖励也更丰厚。',
    hp: 1.9,
    damage: 1.5,
    count: 1.5,
    coin: 1.5,
    xp: 1.35
  },
  {
    key: 'danger5',
    name: '危险5',
    icon: 'skull',
    color: 0xff5a72,
    hex: '#ff5a72',
    desc: '最危险的村子，每一步都得算清楚。',
    hp: 2.35,
    damage: 1.75,
    count: 1.75,
    coin: 1.8,
    xp: 1.5
  }
];

export const DEFAULT_DIFFICULTY = 'danger1';

/// Turns a saved key into one of the five dangers. The old two-tier saves
/// read as 危险1 and 危险2, and anything unknown falls back to 危险1.
export function normaliseDifficulty(key) {
  if (key === 'normal') return 'danger1';
  if (key === 'hard') return 'danger2';
  for (const def of DIFFICULTIES) {
    if (def.key === key) return key;
  }
  return DEFAULT_DIFFICULTY;
}

/// The key of a difficulty only when it is one of the five (or an old name).
export function knownDifficulty(key) {
  if (key === 'normal') return 'danger1';
  if (key === 'hard') return 'danger2';
  for (const def of DIFFICULTIES) {
    if (def.key === key) return key;
  }
  return null;
}

export function difficultyFor(key) {
  const target = normaliseDifficulty(key);
  for (const def of DIFFICULTIES) {
    if (def.key === target) return def;
  }
  return DIFFICULTIES[0];
}
