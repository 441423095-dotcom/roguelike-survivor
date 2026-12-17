// What a run leaves behind between sessions: which character and danger were
// picked, the best results for each danger, the dangers cleared through wave
// twenty, which danger each character has cleared, the banked kill count and the
// characters those numbers have unlocked. Storage can be unavailable, so every
// access is guarded.

import { CHARACTERS, DEFAULT_CHARACTER } from './characters.js';
import {
  DIFFICULTIES,
  CLEAR_WAVE,
  DEFAULT_DIFFICULTY,
  difficultyFor,
  knownDifficulty,
  normaliseDifficulty
} from './difficulty.js';

const KEY = 'meat-battle-progress';

function blankBest() {
  return { wave: 0, kills: 0, time: 0 };
}

function blankBests() {
  const bests = {};
  for (const def of DIFFICULTIES) bests[def.key] = blankBest();
  return bests;
}

function blank() {
  return {
    character: DEFAULT_CHARACTER,
    difficulty: DEFAULT_DIFFICULTY,
    bests: blankBests(),
    clears: {},
    characterClears: {},
    totalKills: 0,
    unlocked: []
  };
}

function normaliseBest(value) {
  return {
    wave: Math.max(0, Number(value && value.wave) || 0),
    kills: Math.max(0, Number(value && value.kills) || 0),
    time: Math.max(0, Number(value && value.time) || 0)
  };
}

function normaliseClears(value) {
  const clears = {};
  if (!value || typeof value !== 'object') return clears;
  for (const def of DIFFICULTIES) {
    if (value[def.key]) clears[def.key] = true;
  }
  if (value.normal) clears.danger1 = true;
  if (value.hard) clears.danger2 = true;
  return clears;
}

/// Per-character clears: the hardest danger each character has cleared.
function normaliseCharacterClears(value) {
  const clears = {};
  if (!value || typeof value !== 'object') return clears;
  for (const key of Object.keys(value)) {
    const danger = knownDifficulty(value[key]);
    if (danger) clears[key] = danger;
  }
  return clears;
}

/// Adds the convenience figures for whichever danger is selected. A saved pick
/// that is still locked — an old 困难 save with no clears behind it — steps
/// down to the hardest danger that is actually open.
function withTotals(progress) {
  let key = normaliseDifficulty(progress.difficulty);
  if (!isDifficultyUnlocked(progress, key)) {
    for (let i = DIFFICULTIES.length - 1; i >= 0; i--) {
      if (isDifficultyUnlocked(progress, DIFFICULTIES[i].key)) {
        key = DIFFICULTIES[i].key;
        break;
      }
    }
  }
  progress.difficulty = key;

  const best = progress.bests[key] || blankBest();
  let highestWave = 0;
  for (const def of DIFFICULTIES) {
    const entry = progress.bests[def.key];
    if (entry && entry.wave > highestWave) highestWave = entry.wave;
  }

  return {
    ...progress,
    bestWave: best.wave,
    bestKills: best.kills,
    bestTime: best.time,
    highestWave,
    difficultyName: difficultyFor(key).name
  };
}

export function loadProgress() {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return withTotals(blank());

    const data = JSON.parse(raw);
    const stored = data.bests && typeof data.bests === 'object' ? data.bests : null;
    const bests = blankBests();

    if (stored) {
      for (const def of DIFFICULTIES) {
        if (stored[def.key]) bests[def.key] = normaliseBest(stored[def.key]);
      }
      // The old two-tier saves: 普通 was 危险1 and 困难 was 危险2. 噩梦, if an
      // older save still carries it, reads as 危险3.
      if (stored.normal) bests.danger1 = normaliseBest(stored.normal);
      if (stored.hard) bests.danger2 = normaliseBest(stored.hard);
      if (stored.nightmare) bests.danger3 = normaliseBest(stored.nightmare);
    } else {
      // Older saves kept a single set of bests, and an even older one called
      // the best wave "highestWave": both become the 危险1 record.
      const legacyWave =
        data.bestWave !== undefined ? data.bestWave : data.highestWave;
      bests.danger1 = {
        wave: Math.max(0, Number(legacyWave) || 0),
        kills: Math.max(0, Number(data.bestKills) || 0),
        time: Math.max(0, Number(data.bestTime) || 0)
      };
    }

    const clears = normaliseClears(data.clears);
    // A best wave past the clear line counts as cleared too, so an old save
    // that reached wave twenty-one is not locked out of the next danger.
    for (const def of DIFFICULTIES) {
      if (bests[def.key].wave > CLEAR_WAVE) clears[def.key] = true;
    }

    // 解锁迁移: a save from before the achievement conditions may list a hero
    // it never really earned. A locked hero stays locked unless the saved
    // numbers already satisfy its own condition.
    let bestRunKills = 0;
    for (const def of DIFFICULTIES) {
      if (bests[def.key].kills > bestRunKills) bestRunKills = bests[def.key].kills;
    }
    const unlocked = (Array.isArray(data.unlocked) ? data.unlocked : []).filter(
      (key) => {
        const def = CHARACTERS.find((entry) => entry.key === key);
        if (!def || !def.unlock) return true;
        const rule = def.unlock;
        return rule.type === 'wave'
          ? DIFFICULTIES.some((d) => bests[d.key].wave >= rule.value)
          : rule.type === 'runKills'
            ? bestRunKills >= rule.value
            : rule.type === 'clear'
              ? !!clears[rule.value]
              : true;
      }
    );

    return withTotals({
      character:
        typeof data.character === 'string' ? data.character : DEFAULT_CHARACTER,
      difficulty: normaliseDifficulty(data.difficulty),
      bests,
      clears,
      characterClears: normaliseCharacterClears(data.characterClears),
      totalKills: Number(data.totalKills) || 0,
      unlocked
    });
  } catch (error) {
    return withTotals(blank());
  }
}

function save(progress) {
  try {
    window.localStorage.setItem(
      KEY,
      JSON.stringify({
        character: progress.character,
        difficulty: progress.difficulty,
        bests: progress.bests,
        clears: progress.clears,
        characterClears: progress.characterClears,
        totalKills: progress.totalKills,
        unlocked: progress.unlocked
      })
    );
  } catch (error) {
    // No storage: the run still plays, records just will not survive a reload.
  }
}

export function isUnlocked(progress, character) {
  if (!character.unlock) return true;
  return progress.unlocked.indexOf(character.key) !== -1;
}

/// Remembers the character for the next run and returns the fresh progress.
export function selectCharacter(key) {
  const progress = loadProgress();
  progress.character = key;
  save(progress);
  return loadProgress();
}

/// 解锁危险: 危险1 is open to everyone; each later danger opens once the one
/// before it has been cleared through wave twenty.
export function isDifficultyUnlocked(progress, key) {
  const index = DIFFICULTIES.findIndex(
    (def) => def.key === normaliseDifficulty(key)
  );
  if (index <= 0) return true;
  const previous = DIFFICULTIES[index - 1].key;
  return !!(progress && progress.clears && progress.clears[previous]);
}

/// Remembers the danger for the next run; a locked one is never remembered.
export function selectDifficulty(key) {
  const progress = loadProgress();
  const target = normaliseDifficulty(key);
  if (isDifficultyUnlocked(progress, target)) {
    progress.difficulty = target;
  }
  save(progress);
  return loadProgress();
}

/// 通关到哪个危险: the hardest danger this character has cleared, or null.
export function clearedDifficulty(progress, characterKey) {
  const key =
    progress && progress.characterClears
      ? progress.characterClears[characterKey]
      : null;
  return key ? difficultyFor(key) : null;
}

// Adds every character whose condition is now met, and reports the new ones.
function applyUnlocks(progress) {
  const newly = [];
  let highestWave = 0;
  let bestRunKills = 0;
  for (const def of DIFFICULTIES) {
    const entry = progress.bests[def.key];
    if (entry && entry.wave > highestWave) highestWave = entry.wave;
    if (entry && entry.kills > bestRunKills) bestRunKills = entry.kills;
  }

  for (const character of CHARACTERS) {
    const unlock = character.unlock;
    if (!unlock) continue;
    if (progress.unlocked.includes(character.key)) continue;

    const done =
      unlock.type === 'wave'
        ? highestWave >= unlock.value
        : unlock.type === 'runKills'
          ? bestRunKills >= unlock.value
          : unlock.type === 'clear'
            ? !!progress.clears[unlock.value]
            : progress.totalKills >= unlock.value;

    if (done) {
      progress.unlocked.push(character.key);
      newly.push(character);
    }
  }

  return newly;
}

/// Which record book a run writes into. The danger the run says it is on wins
/// outright; only a call that omits it falls back to the saved choice.
function bestKeyFor(progress, difficulty) {
  const known = knownDifficulty(difficulty);
  if (known) return known;
  return normaliseDifficulty(progress.difficulty);
}

/// Called whenever a wave begins, so reaching a deep enough wave unlocks.
export function recordWave(wave, difficulty) {
  const progress = loadProgress();
  const key = bestKeyFor(progress, difficulty);
  const best = progress.bests[key];

  if (wave > best.wave) best.wave = wave;
  // A run already past the clear line has cleared this danger too.
  if (wave > CLEAR_WAVE) progress.clears[key] = true;

  const newly = applyUnlocks(progress);
  save(progress);
  return newly;
}

/// 通关: called when wave twenty is cleared on a danger — on the victory
/// summary, and again if the run goes on into the endless waves. It opens the
/// next danger, marks the character's own record and unlocks any hero whose
/// condition is a clear.
export function recordClear(difficulty, characterKey) {
  const progress = loadProgress();
  const key = bestKeyFor(progress, difficulty);
  progress.clears[key] = true;

  if (characterKey && progress.characterClears) {
    const rankOf = (value) =>
      DIFFICULTIES.findIndex((def) => def.key === value);
    const before = rankOf(progress.characterClears[characterKey]);
    const now = rankOf(key);
    if (now > before) progress.characterClears[characterKey] = key;
  }

  const newly = applyUnlocks(progress);
  save(progress);
  return newly;
}

/// Called once when a run ends. Banks the kills, updates whichever bests were
/// beaten for this danger and reports them so the summary can call them out.
export function recordRun({ wave, kills, time, difficulty }) {
  const progress = loadProgress();
  const key = bestKeyFor(progress, difficulty);
  const best = progress.bests[key];

  const runWave = Math.max(0, Math.floor(wave || 0));
  const runKills = Math.max(0, Math.floor(kills || 0));
  const runTime = Math.max(0, time || 0);

  progress.totalKills += runKills;

  const records = {
    wave: runWave > best.wave,
    kills: runKills > best.kills,
    time: runTime > best.time
  };

  if (records.wave) best.wave = runWave;
  if (records.kills) best.kills = runKills;
  if (records.time) best.time = runTime;

  const newly = applyUnlocks(progress);
  save(progress);

  return { records, newly, best: loadProgress() };
}

/// Wipes every saved number, including clears and unlocks — the archive starts
/// over.
export function clearProgress() {
  const cleared = blank();
  save(cleared);
  return loadProgress();
}

export function formatDuration(seconds) {
  const total = Math.max(0, Math.floor(seconds || 0));
  const minutes = Math.floor(total / 60);
  const rest = `${total % 60}`.padStart(2, '0');
  return `${minutes}:${rest}`;
}
