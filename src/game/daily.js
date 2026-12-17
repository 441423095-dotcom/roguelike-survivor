// 每日挑战: one date, one seed and one rule.
//
// Every day has its own fixed seed — the shop's shelf, the level-up cards and
// the enemy kinds all come out of it — and one rule that tilts the whole run.
// Only the first result of the day counts; every day played is kept, so the
// streak can be counted, and the record itself resets when the date changes.

const KEY = 'ninja-village-daily';

// The rules the day can hand out, picked by the date itself. Each one names
// the concrete thing it does, never a vague mood.
import { normaliseDifficulty } from './difficulty.js';

export const DAILY_RULES = [
  {
    key: 'speed',
    name: '妖怪狂奔',
    desc: '全场怪物移速 +20%',
    icon: 'wind',
    color: 0xff7a1f,
    hex: '#ff7a1f'
  },
  {
    key: 'coins',
    name: '金银满地',
    desc: '金币掉落翻倍',
    icon: 'coins',
    color: 0xffd166,
    hex: '#ffd166'
  },
  {
    key: 'boomonly',
    name: '只掉爆炸武器',
    desc: '今天商店与宝箱只出爆炸类武器',
    icon: 'bomb',
    color: 0xff5a72,
    hex: '#ff5a72'
  },
  {
    key: 'tough',
    name: '铁壁妖怪',
    desc: '全场怪物血量 +15%',
    icon: 'shield',
    color: 0x39e6cd,
    hex: '#39e6cd'
  }
];

/// The local calendar day as "YYYY-MM-DD".
export function dayKey(date = new Date()) {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/// "2026 年 12 月 15 日", for the header of the daily sheet.
export function formatDay(key) {
  const parts = String(key || '').split('-');
  if (parts.length < 3) return '';
  return `${parts[0]} 年 ${Number(parts[1])} 月 ${Number(parts[2])} 日`;
}

function shiftDay(key, delta) {
  const parts = String(key || '').split('-').map(Number);
  const date = new Date(parts[0], (parts[1] || 1) - 1, (parts[2] || 1) + delta);
  return dayKey(date);
}

// FNV-1a over the text, so the same day always lands on the same seed.
function hash(text) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

// A small deterministic generator: one seed, one sequence.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/// The rule this day hands out. It comes from the date alone, so the sheet
/// and the run always agree on it.
export function dailyRuleFor(key = dayKey()) {
  const rng = mulberry32(hash(`rule:${key}`));
  const index = Math.floor(rng() * DAILY_RULES.length);
  return DAILY_RULES[Math.min(DAILY_RULES.length - 1, index)];
}

// ------------------------------------------------------------- active run

// The run in progress: its date, its rule and the generator everything rolls
// for the shelf, the cards and the horde from.
let active = null;

/// Starts a daily run: the seed is rebuilt from the date, so two attempts on
/// the same day walk the same shelf and the same horde.
export function beginDaily(key = dayKey()) {
  active = {
    date: key,
    rule: dailyRuleFor(key),
    rng: mulberry32(hash(`run:${key}`))
  };
  return active.rule;
}

export function endDaily() {
  active = null;
}

export function activeDaily() {
  return active;
}

/// The seeds' own dice: the day's sequence while a daily run is on, the usual
/// dice otherwise.
export function rand() {
  return active ? active.rng() : Math.random();
}

// ---------------------------------------------------------------- storage

function blank() {
  return { days: {} };
}

export function loadDaily() {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return blank();
    const data = JSON.parse(raw);
    if (!data || !data.days || typeof data.days !== 'object') return blank();
    return { days: data.days };
  } catch (error) {
    return blank();
  }
}

function saveDaily(state) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify({ days: state.days }));
  } catch (error) {
    // No storage: the challenge still plays, only the record is lost.
  }
}

/// Today's result, or null when the day has not been played yet.
export function todayRecord(key = dayKey()) {
  const record = loadDaily().days[key];
  if (!record) return null;
  return {
    wave: Math.max(1, Math.floor(Number(record.wave) || 1)),
    kills: Math.max(0, Math.floor(Number(record.kills) || 0)),
    time: Math.max(0, Number(record.time) || 0),
    difficulty: normaliseDifficulty(record.difficulty)
  };
}

/// Banks the day's result — the first one only. A second run on the same day
/// leaves the record alone, which is what "one try a day" means.
export function recordDaily({
  wave,
  kills,
  time,
  difficulty,
  date = dayKey()
}) {
  const state = loadDaily();
  if (state.days[date]) {
    return { recorded: false, record: todayRecord(date) };
  }

  state.days[date] = {
    wave: Math.max(1, Math.floor(Number(wave) || 1)),
    kills: Math.max(0, Math.floor(Number(kills) || 0)),
    time: Math.max(0, Number(time) || 0),
    difficulty: normaliseDifficulty(difficulty)
  };
  saveDaily(state);

  return { recorded: true, record: todayRecord(date) };
}

/// How many days in a row the challenge has been played, ending today when
/// today is played and yesterday otherwise.
export function dailyStreak(key = dayKey()) {
  const state = loadDaily();
  let cursor = state.days[key] ? key : shiftDay(key, -1);
  let count = 0;

  while (state.days[cursor]) {
    count += 1;
    cursor = shiftDay(cursor, -1);
    if (count > 3650) break;
  }

  return count;
}
