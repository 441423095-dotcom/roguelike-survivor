(() => {
'use strict';
const W = 1024, H = 768, TAU = Math.PI * 2;
const A = window.__ASSETS__;
const $ = id => document.getElementById(id);
const cvs = $('game'), ctx = cvs.getContext('2d');
const DPR = Math.min(2, window.devicePixelRatio || 1);
cvs.width = W * DPR; cvs.height = H * DPR;
ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.imageSmoothingEnabled = true;
const stage = $('stage');
function fit() {
  const s = Math.min(window.innerWidth / W, window.innerHeight / H);
  stage.style.transform = 'translate(-50%,-50%) scale(' + s + ')';
}
window.addEventListener('resize', fit);
window.addEventListener('orientationchange', () => setTimeout(fit, 120));
fit();

const FONT = '"PingFang SC","Microsoft YaHei","Noto Sans SC","Heiti SC",system-ui,sans-serif';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const rnd = (a, b) => a + Math.random() * (b - a);
const pickOne = arr => arr[Math.floor(Math.random() * arr.length)];

/* ============================ 音效（纯代码合成） ============================ */
let AC = null;
let sfxOn = true;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
  if (AC && AC.state === 'suspended') { AC.resume(); }
  return AC;
}
const SFX_GAIN = 0.85; // 音效为主，音量大于音乐
function tone(f1, f2, dur, type, vol, delay) {
  if (!sfxOn) return;
  const a = audio(); if (!a) return;
  const t0 = a.currentTime + (delay || 0);
  const o = a.createOscillator(), g = a.createGain();
  o.type = type || 'square';
  o.frequency.setValueAtTime(Math.max(20, f1), t0);
  if (f2 && f2 !== f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, (vol || 0.08) * SFX_GAIN), t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(a.destination);
  o.start(t0); o.stop(t0 + dur + 0.03);
}
function noiseBurst(dur, vol, freq, delay) {
  if (!sfxOn) return;
  const a = audio(); if (!a) return;
  const t0 = a.currentTime + (delay || 0);
  const n = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, n, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq || 1200;
  const g = a.createGain(); g.gain.value = (vol || 0.08) * SFX_GAIN;
  src.connect(f); f.connect(g); g.connect(a.destination); src.start(t0);
}
const SFX = {
  step() { noiseBurst(0.045, 0.022, 380); },
  hit() { noiseBurst(0.07, 0.15, 900); tone(230, 90, 0.08, 'square', 0.075); tone(120, 55, 0.06, 'sine', 0.07); },
  shoot() { noiseBurst(0.05, 0.022, 2400); tone(1180, 620, 0.06, 'triangle', 0.03); },
  kill() { noiseBurst(0.16, 0.18, 560); tone(190, 60, 0.16, 'sawtooth', 0.085); tone(90, 45, 0.12, 'sine', 0.07); },
  pickup() { tone(660, 990, 0.08, 'sine', 0.095); tone(990, 1480, 0.07, 'triangle', 0.075, 0.05); noiseBurst(0.03, 0.03, 4200, 0.01); },
  craft() { tone(760, 1080, 0.1, 'square', 0.038); },
  ding() { tone(1320, 1320, 0.09, 'triangle', 0.07); tone(1760, 1760, 0.16, 'triangle', 0.06, 0.06); },
  merge() { [880, 1320, 1760, 2340].forEach((f, i) => tone(f, f, 0.09, 'triangle', 0.06, i * 0.055)); },
  coin() { if (playSample('coin', 0.30, 0.22)) return; tone(1560, 2093, 0.05, 'triangle', 0.045); tone(2093, 2637, 0.06, 'triangle', 0.035, 0.04); },
  cash() { if (playSample('sold', 0.36, 0.4)) return; tone(1568, 1568, 0.08, 'triangle', 0.045); tone(2093, 2093, 0.12, 'triangle', 0.035, 0.05); noiseBurst(0.07, 0.018, 2600, 0.02); },
  carry() { tone(400, 600, 0.09, 'triangle', 0.042); noiseBurst(0.06, 0.035, 650); },
  shelf() { tone(520, 760, 0.055, 'triangle', 0.035); noiseBurst(0.045, 0.022, 900); },
  sign() { noiseBurst(0.18, 0.08, 500); tone(190, 120, 0.15, 'square', 0.05, 0.05); },
  leave() { tone(320, 140, 0.2, 'sawtooth', 0.04); },
  deny() { tone(190, 150, 0.1, 'square', 0.042); },
  hurt() { tone(210, 70, 0.2, 'sawtooth', 0.07); },
  wave() { tone(150, 210, 0.4, 'sawtooth', 0.04); tone(110, 150, 0.45, 'triangle', 0.048, 0.11); },
  upg() { tone(660, 990, 0.09, 'triangle', 0.1); tone(1320, 1320, 0.2, 'triangle', 0.09, 0.08); noiseBurst(0.05, 0.03, 3800, 0.01); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.2, 'triangle', 0.055, i * 0.11)); },
  change() { noiseBurst(0.18, 0.08, 900); tone(420, 980, 0.13, 'triangle', 0.06); tone(980, 1560, 0.14, 'square', 0.042, 0.09); },
  drum() {
    [0, 0.2, 0.4].forEach((d, i) => { tone(115 - i * 8, 50, 0.24, 'sine', 0.16, d); noiseBurst(0.14, 0.08, 220, d); });
  },
  warn() { tone(720, 920, 0.09, 'square', 0.042); tone(920, 720, 0.09, 'square', 0.042, 0.1); },
  boom() { noiseBurst(0.32, 0.24, 280); tone(120, 45, 0.32, 'sine', 0.17); tone(60, 34, 0.24, 'square', 0.05); },
  bossDie() {
    noiseBurst(0.55, 0.2, 320); tone(150, 40, 0.6, 'sawtooth', 0.09);
    [0, 0.07, 0.14, 0.21, 0.28, 0.35].forEach((d, i) => tone(1400 + i * 170, 2250 + i * 150, 0.085, 'triangle', 0.04, 0.18 + d));
  },
  talent() { [784, 1046, 1318, 1568].forEach((f, i) => tone(f, f, 0.13, 'sine', 0.058, i * 0.065)); noiseBurst(0.07, 0.03, 2600); },
  openBell() { if (playSample('bell', 0.6)) return; [880, 1175, 1568, 1976].forEach((f, i) => tone(f, f, 0.22, 'triangle', 0.07, i * 0.085)); noiseBurst(0.1, 0.025, 3400, 0.01); },
  closeBell() { [1175, 880, 660, 494].forEach((f, i) => tone(f, f, 0.18, 'triangle', 0.06, i * 0.09)); noiseBurst(0.14, 0.035, 600, 0.08); },
  craftDone() { tone(520, 760, 0.08, 'square', 0.04); tone(1040, 1560, 0.12, 'triangle', 0.06, 0.05); noiseBurst(0.06, 0.05, 1800, 0.02); },
  hammer() { noiseBurst(0.04, 0.1, 5400); tone(1950, 1480, 0.08, 'triangle', 0.085); tone(2900, 2400, 0.13, 'sine', 0.055, 0.008); tone(175, 85, 0.07, 'square', 0.075); },
  rare() { [1046, 1318, 1568, 2093, 2637, 3136].forEach((f, i) => tone(f, f, 0.12, 'triangle', 0.055, i * 0.055)); noiseBurst(0.36, 0.03, 4400, 0.02); },
  cheer() {
    [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, f, 0.16, 'triangle', 0.075, i * 0.085));
    [784, 1046, 1318].forEach((f, i) => tone(f * 1.5, f * 1.5, 0.13, 'square', 0.032, 0.36 + i * 0.09));
    noiseBurst(0.5, 0.05, 2800, 0.05);
  },
  slash() { noiseBurst(0.05, 0.05, 3600); tone(880, 1500, 0.05, 'triangle', 0.035); },
  thunder() { noiseBurst(0.2, 0.17, 4800); tone(140, 55, 0.24, 'sawtooth', 0.085); tone(1800, 600, 0.13, 'square', 0.05); },
  ice() { tone(1700, 1150, 0.09, 'sine', 0.045); noiseBurst(0.07, 0.03, 5600); },
  explode() { noiseBurst(0.26, 0.2, 420); tone(135, 42, 0.28, 'sine', 0.16); tone(70, 38, 0.2, 'square', 0.055); },
  chest() { [660, 880, 1175, 1568, 1976].forEach((f, i) => tone(f, f, 0.11, 'triangle', 0.085, i * 0.055)); noiseBurst(0.09, 0.04, 3200, 0.02); tone(330, 330, 0.2, 'sine', 0.05, 0.02); },
  aug() { [523, 784, 1046, 1318].forEach((f, i) => tone(f, f, 0.12, 'triangle', 0.09, i * 0.065)); noiseBurst(0.05, 0.03, 3200, 0.01); },
  heal() { tone(784, 1046, 0.12, 'sine', 0.06); tone(1046, 1318, 0.12, 'sine', 0.05, 0.07); },
  shatter() { noiseBurst(0.12, 0.09, 5600); tone(1350, 900, 0.07, 'triangle', 0.05); tone(1750, 1200, 0.08, 'triangle', 0.04, 0.05); noiseBurst(0.1, 0.04, 900, 0.03); },
  gate() { noiseBurst(0.34, 0.13, 520); tone(110, 190, 0.34, 'square', 0.05); tone(190, 300, 0.28, 'triangle', 0.04, 0.16); }
};

/* ============================ BGM（代码合成循环旋律） ============================ */
const midiHz = n => 440 * Math.pow(2, (n - 69) / 12);
const BGM_TRACKS = {
  camp: {
    bpm: 104, leadType: 'triangle', leadVol: 0.045, bassType: 'sine', bassVol: 0.075, perc: 'soft',
    lead: [72,0,76,0,79,0,76,0, 74,0,71,0,72,0,0,0, 72,0,76,0,79,0,81,0, 79,0,76,0,74,0,0,0],
    bass: [48,0,0,0,55,0,0,0, 48,0,0,0,55,0,0,0, 53,0,0,0,60,0,0,0, 55,0,0,0,52,0,0,0]
  },
  open: {
    bpm: 132, leadType: 'square', leadVol: 0.03, bassType: 'triangle', bassVol: 0.07, perc: 'busy',
    lead: [74,76,79,81, 83,81,79,0, 74,76,79,81, 86,83,81,0, 83,81,79,76, 74,76,79,0, 81,79,76,74, 76,0,0,0],
    bass: [50,0,57,0, 50,0,57,0, 50,0,57,0, 52,0,59,0, 50,0,57,0, 55,0,59,0, 52,0,59,0, 57,0,57,0]
  },
  cave: {
    bpm: 76, leadType: 'sawtooth', leadVol: 0.022, bassType: 'triangle', bassVol: 0.09, perc: 'none',
    lead: [57,0,60,0, 64,0,60,0, 55,0,58,0, 62,0,58,0, 57,0,60,0, 64,0,67,0, 65,0,62,0, 60,0,57,0],
    bass: [33,0,0,0, 33,0,0,0, 31,0,0,0, 31,0,0,0, 33,0,0,0, 33,0,0,0, 29,0,0,0, 31,0,0,0]
  },
  boss: {
    bpm: 152, leadType: 'square', leadVol: 0.03, bassType: 'sawtooth', bassVol: 0.05, perc: 'boss',
    lead: [62,62,65,62, 69,68,65,62, 62,62,65,62, 70,69,67,65, 62,62,65,62, 69,68,65,62, 60,62,65,68, 69,67,65,62],
    bass: [38,38,0,38, 38,38,0,38, 36,36,0,36, 36,36,0,36, 38,38,0,38, 38,38,0,38, 34,34,0,34, 36,36,0,36]
  }
};
let bgmMode = '', bgmTrack = null, bgmGain = null, bgmTimer = null, bgmStep = 0, bgmNext = 0;
const BGM_VOL = 0.12; // 仓库真音乐背景音量：约原来的三分之一，不抢音效
function bgmEnsureGain() {
  const a = audio(); if (!a) return null;
  if (!bgmGain) { bgmGain = a.createGain(); bgmGain.gain.value = BGM_VOL; bgmGain.connect(a.destination); }
  return bgmGain;
}
function bgmNote(freq, t0, dur, type, vol) {
  const a = AC, g = bgmGain; if (!a || !g || !freq) return;
  const o = a.createOscillator(), gn = a.createGain();
  o.type = type || 'triangle';
  o.frequency.setValueAtTime(freq, t0);
  gn.gain.setValueAtTime(0.0001, t0);
  gn.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + 0.015);
  gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(gn); gn.connect(g); o.start(t0); o.stop(t0 + dur + 0.03);
}
function bgmNoise(t0, dur, vol, freq) {
  const a = AC, g = bgmGain; if (!a || !g) return;
  const n = Math.max(1, Math.floor(a.sampleRate * dur));
  const buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = a.createBufferSource(); src.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq || 1800;
  const gn = a.createGain(); gn.gain.value = vol;
  src.connect(f); f.connect(gn); gn.connect(g); src.start(t0);
}
function bgmPlayStep(tr, step, t0) {
  const i = step % tr.lead.length, stepDur = 60 / tr.bpm / 2;
  const n = tr.lead[i];
  if (n) bgmNote(midiHz(n), t0, stepDur * 1.5, tr.leadType, tr.leadVol);
  const bn = tr.bass[i % tr.bass.length];
  if (bn) bgmNote(midiHz(bn), t0, stepDur * 1.7, tr.bassType, tr.bassVol);
  if (tr.perc === 'soft') {
    if (i % 4 === 2) bgmNoise(t0, 0.04, 0.012, 3200);
  } else if (tr.perc === 'busy') {
    if (i % 2 === 1) bgmNoise(t0, 0.035, 0.016, 3800);
    if (i % 8 === 0) bgmNote(110, t0, 0.12, 'sine', 0.05);
  } else if (tr.perc === 'boss') {
    if (i % 4 === 0) bgmNote(92, t0, 0.14, 'sine', 0.085);
    if (i % 8 === 4) bgmNoise(t0, 0.09, 0.032, 900);
    if (i % 2 === 1) bgmNoise(t0, 0.03, 0.013, 4200);
  }
}
function bgmTick() {
  if (!sfxOn || !bgmTrack || !AC || AC.state === 'suspended') return;
  if (!bgmGain) bgmEnsureGain();
  const stepDur = 60 / bgmTrack.bpm / 2;
  if (bgmNext < AC.currentTime - 0.2) bgmNext = AC.currentTime + 0.04;
  let guard = 0;
  while (bgmNext < AC.currentTime + 0.18 && guard++ < 8) {
    bgmPlayStep(bgmTrack, bgmStep++, bgmNext);
    bgmNext += stepDur;
  }
}
/* ---------- 仓库真实音频（夜市 BGM + 市集音效）：存在时优先播放真实音频，缺失时回退到上面的代码合成 ---------- */
const REAL_BGM = (A && A.bgm) || null;        // { prep, open, cave }
const REAL_SFX = (A && A.marketSfx) || null;  // { coin, bell, sold }
const bgmEls = {}; let bgmEl = null;
let bgmFade = null, bgmFadeLast = 0, bossDrumT = 0;
function bgmElFor(kind) {
  if (!REAL_BGM || !REAL_BGM[kind]) return null;
  if (!bgmEls[kind]) {
    try { const el = new Audio(REAL_BGM[kind]); el.loop = true; el.preload = 'auto'; el.volume = 0; bgmEls[kind] = el; }
    catch (e) { return null; }
  }
  return bgmEls[kind];
}
function bgmRealMode(mode) {
  if (!REAL_BGM) return '';
  if (mode === 'open') return 'open';
  if (mode === 'cave' || mode === 'boss') return ''; // 山洞先不放音乐，只留音效
  return 'prep';
}
const sfxLastT = {};
function playSample(key, vol, maxDur) {
  if (!sfxOn || !REAL_SFX || !REAL_SFX[key]) return false;
  const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  if (sfxLastT[key] && now - sfxLastT[key] < 110) return true; // 防同一样本叠音
  sfxLastT[key] = now;
  try {
    const el = new Audio(REAL_SFX[key]);
    el.volume = Math.max(0, Math.min(1, (vol === undefined ? 0.55 : vol) * SFX_GAIN * 1.5));
    const p = el.play(); if (p && p.catch) p.catch(() => { });
    if (maxDur) { // 截短到指定秒数（卖货/收钱短促叮当）
      setTimeout(() => { try { el.pause(); } catch (e) { } }, maxDur * 1000);
    }
    return true;
  } catch (e) { return false; }
}
function bgmTargetVol(mode) { return Math.min(1, BGM_VOL * (mode === 'boss' ? 0.42 : 1)); }
function bgmFadeTo(el, to, dur, then) {
  if (!el) { if (then) then(); return; }
  bgmFade = { el, from: el.volume, to, t: 0, dur: Math.max(0.05, dur), then };
  bgmFadeLast = (typeof performance !== 'undefined' ? performance.now() : Date.now());
}
function bgmFadeStep() {
  if (!bgmFade) return;
  const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const dt = Math.min(0.12, (now - bgmFadeLast) / 1000); bgmFadeLast = now;
  const f = bgmFade; f.t += dt;
  const k = clamp(f.t / f.dur, 0, 1);
  try { f.el.volume = Math.max(0, Math.min(1, f.from + (f.to - f.from) * k)); } catch (e) { }
  if (k >= 1) { const fn = f.then; bgmFade = null; if (fn) fn(); }
}
function bgmSet(mode) {
  if (mode === bgmMode) return;
  bgmMode = mode;
  if (mode === 'cave' || mode === 'boss') { // 进洞停 BGM，只留战斗音效
    if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
    if (bgmGain) { try { bgmGain.gain.value = 0; } catch (e) { } }
    if (bgmEl) { const old = bgmEl; bgmEl = null; bgmFadeTo(old, 0, 0.35, () => { try { old.pause(); old.currentTime = 0; } catch (e) { } }); }
    return;
  }
  bgmTrack = BGM_TRACKS[mode] || BGM_TRACKS.camp;
  bgmStep = 0; bgmNext = (AC ? AC.currentTime : 0) + 0.08;
  const rk = bgmRealMode(mode);
  if (rk) {
    if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
    if (bgmGain) { try { bgmGain.gain.value = 0; } catch (e) { } }
    const el = bgmElFor(rk);
    const target = bgmTargetVol(mode);
    if (el) {
      if (el === bgmEl) { // 同一首（山洞 ↔ Boss）：只调音量
        if (sfxOn) {
          if (el.paused) { try { el.volume = 0; } catch (e) { } const p = el.play(); if (p && p.catch) p.catch(() => { }); bgmFadeTo(el, target, 1); }
          else bgmFadeTo(el, target, 0.6);
        }
        return;
      }
      const old = bgmEl;
      const startNew = () => {
        if (old) { try { old.pause(); old.currentTime = 0; } catch (e) { } }
        bgmEl = el;
        try { el.playbackRate = 1; el.volume = 0; } catch (e) { }
        if (sfxOn) { const p = el.play(); if (p && p.catch) p.catch(() => { }); bgmFadeTo(el, target, 1); }
      };
      if (old && sfxOn && !old.paused) bgmFadeTo(old, 0, 0.45, startNew); // 先淡出旧曲，再淡入新曲，不叠播
      else startNew();
      return;
    }
  }
  if (bgmEl) { try { bgmEl.pause(); bgmEl.currentTime = 0; } catch (e) { } bgmEl = null; }
  if (sfxOn && AC) { bgmEnsureGain(); if (!bgmTimer) bgmTimer = setInterval(bgmTick, 60); bgmTick(); }
}
function bgmPause() {
  if (bgmTimer) { clearInterval(bgmTimer); bgmTimer = null; }
  if (bgmGain) { try { bgmGain.gain.value = 0; } catch (e) { } }
  bgmFade = null;
  if (bgmEl) { try { bgmEl.pause(); } catch (e) { } }
}
function bgmResume() {
  if (!sfxOn) return;
  if (bgmMode === 'cave' || bgmMode === 'boss') return; // 山洞不放音乐
  const rk = bgmRealMode(bgmMode);
  if (rk) {
    const el = bgmElFor(rk);
    if (el) {
      bgmEl = el;
      try { el.playbackRate = 1; } catch (e) { }
      const target = bgmTargetVol(bgmMode);
      if (el.paused) { try { el.volume = 0; } catch (e) { } const p = el.play(); if (p && p.catch) p.catch(() => { }); bgmFadeTo(el, target, 1); }
      else bgmFadeTo(el, target, 0.4);
      return;
    }
  }
  const a = audio(); if (!a) return;
  bgmEnsureGain(); if (bgmGain) bgmGain.gain.value = BGM_VOL;
  if (!bgmTimer) bgmTimer = setInterval(bgmTick, 60);
  bgmNext = a.currentTime + 0.06;
  bgmTick();
}
function updateBgm() {
  bgmFadeStep();
  if (!sfxOn) { if (bgmTimer || bgmEl) bgmPause(); return; }
  let mode = 'camp';
  if (scene === 'cave') {
    const c = cave;
    mode = (c.boss && !c.boss.dead && (c.state === 'boss' || c.bossIntroT > 0)) ? 'boss' : 'cave';
  } else if (shopOpen) mode = 'open';
  if (!AC && !REAL_BGM) return;
  bgmSet(mode);
  if (mode === 'boss' && REAL_BGM) { // Boss：BGM 压低，叠加鼓点
    bossDrumT -= 1 / 60;
    if (bossDrumT <= 0) { bossDrumT = 0.46; SFX.drum(); }
  } else bossDrumT = 0;
}
window.addEventListener('pointerdown', () => {
  audio(); if (!sfxOn) return;
  if (REAL_BGM) { if (!bgmEl || bgmEl.paused) bgmResume(); }
  else if (AC && !bgmTimer) bgmResume();
}, { passive: true });

/* ============================ 素材加载 ============================ */
const IMG = {}, IMGR = {}, PROP = {}, WALK_IMG = {}, NPC_IMG = {}, CONT = {}, CRATE = {}, SHEET_W = {}, BOSS = {}, BOSS_W = {}, MON = {}, MON_W = {};
const NINJA = {}, NINJA_W = {}, NINJA_BB = {}, NINJA_FR = {}, NINJA_IMG = {};
// 素材预加载一次并缓存：同一 dataURL 只解码/建 Image 一次，运行期不再解码 base64
const LOAD_CACHE = new Map();
let campBgCv = null;
function loadImg(src) {
  if (!src) return Promise.resolve(null);
  if (LOAD_CACHE.has(src)) return LOAD_CACHE.get(src);
  const p = new Promise(res => {
    const im = new Image();
    im.onload = () => res(im); im.onerror = () => res(null); im.src = src;
  });
  LOAD_CACHE.set(src, p);
  return p;
}
// 营地静态地图离屏预渲染一次，主循环每帧只贴一张 1024×768 画布
function buildCampBg() {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = true;
  const im = (IMG.shopMaps && IMG.shopMaps[shopLvCur || 1]) || IMG.camp;
  if (im) x.drawImage(im, 0, 0, W, H);
  else { x.fillStyle = '#79a53d'; x.fillRect(0, 0, W, H); }
  campBgCv = c;
}

/* 统一降饱和 + 略降对比 + 微微暖色，预处理一次缓存，避免每帧滤镜 */
function toneImg(im, bright) {
  if (!im) return null;
  const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height;
  if (!w || !h) return im;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  try { x.filter = 'saturate(0.55) contrast(0.94) brightness(' + (bright || 1.03) + ')'; } catch (e) { }
  x.imageSmoothingEnabled = false;
  x.drawImage(im, 0, 0);
  try { x.filter = 'none'; } catch (e) { }
  x.globalCompositeOperation = 'source-atop';
  x.fillStyle = 'rgba(255,165,85,0.075)';
  x.fillRect(0, 0, w, h);
  x.globalCompositeOperation = 'source-over';
  return c;
}

/* ============================ 数据 ============================ */
const KEY = 'ninja_shop_save_v1';
const MATS = [
  { k: 'iron', name: '铁片', icon: 'iron' },
  { k: 'bone', name: '兽骨', icon: 'bone' },
  { k: 'blueCrystal', name: '蓝水晶', icon: 'blueCrystal' },
  { k: 'fineIron', name: '精铁', icon: 'fineIron' },
  { k: 'fireStone', name: '火焰石', icon: 'fireStone' },
  { k: 'iceStone', name: '寒冰石', icon: 'iceStone' },
  { k: 'thunderStone', name: '雷电石', icon: 'thunderStone' },
  { k: 'shadowStone', name: '暗影石', icon: 'shadowStone' },
  { k: 'dragonBone', name: '龙骨', icon: 'dragonBone' },
  { k: 'starStone', name: '星辰石', icon: 'starStone' }
];
const MATNAME = {}, MATICON = {};
MATS.forEach(m => { MATNAME[m.k] = m.name; MATICON[m.k] = m.icon; });
const RECIPES = [
  { id: 'shuriken', st: 'forge', name: '手里剑', icon: 'shuriken', cost: { iron: 2 }, price: 13, time: 1.2, unlock: null },
  { id: 'kunai', st: 'forge', name: '苦无', icon: 'kunai', cost: { bone: 2, iron: 1 }, price: 17, time: 1.4, unlock: 'kunai' },
  { id: 'bracer', st: 'forge', name: '护腕', icon: 'bracer', cost: { blueCrystal: 2, bone: 1 }, price: 22, time: 1.5, unlock: 'bracer' },
  { id: 'katana', st: 'forge', name: '忍刀', icon: 'katana', cost: { fineIron: 2, blueCrystal: 1 }, price: 28, time: 1.7, unlock: 'katana' },
  { id: 'vest', st: 'forge', name: '忍者背心', icon: 'vest', cost: { fireStone: 2, fineIron: 2 }, price: 36, time: 1.8, unlock: 'vest' },
  { id: 'iceKatana', st: 'forge', name: '冰忍刀', icon: 'iceKatana', cost: { iceStone: 2, blueCrystal: 2 }, price: 45, time: 2.0, unlock: 'iceKatana' },
  { id: 'thunderShuriken', st: 'forge', name: '雷手里剑', icon: 'thunderShuriken', cost: { thunderStone: 2, fineIron: 2 }, price: 56, time: 2.1, unlock: 'thunderShuriken' },
  { id: 'shadowKunai', st: 'forge', name: '影苦无', icon: 'shadowKunai', cost: { shadowStone: 2, thunderStone: 1 }, price: 70, time: 2.2, unlock: 'shadowKunai' },
  { id: 'dragonArmor', st: 'forge', name: '龙鳞甲', icon: 'dragonArmor', cost: { dragonBone: 2, fireStone: 2 }, price: 84, time: 2.4, unlock: 'dragonArmor' },
  { id: 'starKatana', st: 'forge', name: '星辰忍刀', icon: 'starKatana', cost: { starStone: 2, dragonBone: 2 }, price: 104, time: 2.6, unlock: 'starKatana' }
];
const RMAP = {}; RECIPES.forEach(r => RMAP[r.id] = r);
const SHELF_TYPES = RECIPES.map(r => r.id);

const hasClear = n => !!(S.firstClear && S.firstClear[n - 1]);
const UNLOCK_DEFS = [
  { id: 'merge2', name: '二阶合成', need: '累计卖出 12', test: () => S.sold >= 12 },
  { id: 'floor2', name: '山洞2层「深洞」', need: '通关 1 层 + 累计卖出 10', test: () => hasClear(1) && S.sold >= 10 },
  { id: 'kunai', name: '新武器「苦无」', need: '通关 1 层 + 累计卖出 15', test: () => hasClear(1) && S.sold >= 15 },
  { id: 'floor3', name: '山洞3层「蓝晶洞」', need: '通关 2 层 + 累计卖出 40', test: () => hasClear(2) && S.sold >= 40 },
  { id: 'bracer', name: '新装备「护腕」', need: '通关 2 层 + 累计卖出 45', test: () => hasClear(2) && S.sold >= 45 },
  { id: 'merge3', name: '三阶合成', need: '累计卖出 60', test: () => S.sold >= 60 },
  { id: 'floor4', name: '山洞4层「铁匠洞」', need: '通关 3 层 + 累计卖出 80', test: () => hasClear(3) && S.sold >= 80 },
  { id: 'katana', name: '新武器「忍刀」', need: '通关 3 层 + 累计卖出 85', test: () => hasClear(3) && S.sold >= 85 },
  { id: 'floor5', name: '山洞5层「火岩洞」', need: '通关 4 层 + 累计卖出 120', test: () => hasClear(4) && S.sold >= 120 },
  { id: 'vest', name: '新装备「忍者背心」', need: '通关 4 层 + 累计卖出 130', test: () => hasClear(4) && S.sold >= 130 },
  { id: 'floor6', name: '山洞6层「寒冰洞」', need: '通关 5 层 + 累计卖出 170（后期）', test: () => hasClear(5) && S.sold >= 170 },
  { id: 'iceKatana', name: '新武器「冰忍刀」', need: '通关 5 层 + 累计卖出 180', test: () => hasClear(5) && S.sold >= 180 },
  { id: 'floor7', name: '山洞7层「雷穴」', need: '通关 6 层 + 累计卖出 240（后期）', test: () => hasClear(6) && S.sold >= 240 },
  { id: 'thunderShuriken', name: '新武器「雷手里剑」', need: '通关 6 层 + 累计卖出 250', test: () => hasClear(6) && S.sold >= 250 },
  { id: 'floor8', name: '山洞8层「暗影洞」', need: '通关 7 层 + 累计卖出 320（后期）', test: () => hasClear(7) && S.sold >= 320 },
  { id: 'shadowKunai', name: '新武器「影苦无」', need: '通关 7 层 + 累计卖出 330', test: () => hasClear(7) && S.sold >= 330 },
  { id: 'floor9', name: '山洞9层「龙骨洞」', need: '通关 8 层 + 累计卖出 420（后期）', test: () => hasClear(8) && S.sold >= 420 },
  { id: 'dragonArmor', name: '新装备「龙鳞甲」', need: '通关 8 层 + 累计卖出 430', test: () => hasClear(8) && S.sold >= 430 },
  { id: 'floor10', name: '山洞10层「星辰洞」', need: '通关 9 层 + 累计卖出 540（后期）', test: () => hasClear(9) && S.sold >= 540 },
  { id: 'starKatana', name: '新武器「星辰忍刀」', need: '通关 9 层 + 累计卖出 560', test: () => hasClear(9) && S.sold >= 560 }
];
const isUnlocked = id => { if (S.allUnlocked) return true; const u = UNLOCK_DEFS.find(x => x.id === id); return !u || u.test(); };
const TALENTS = [
  // 战斗支（向上）
  { id: 'fight1', name: '山洞老手', mark: '战', branch: 'fight', x: 0, y: -150, max: 1, desc: '每趟进洞自带 1 次随机强化' },
  { id: 'atk', name: '锋利', mark: '刃', branch: 'fight', x: -210, y: -255, max: 3, desc: '洞内伤害 +8%/级' },
  { id: 'rate', name: '疾风', mark: '疾', branch: 'fight', x: -70, y: -255, max: 3, desc: '洞内攻速 +6%/级' },
  { id: 'crit', name: '会心', mark: '心', branch: 'fight', x: 70, y: -255, max: 3, desc: '暴击率 +4%/级' },
  { id: 'hp', name: '强健', mark: '体', branch: 'fight', x: 210, y: -255, max: 3, desc: '洞内生命上限 +15/级' },
  { id: 'move', name: '轻身', mark: '轻', branch: 'fight', x: -210, y: -360, max: 3, desc: '洞内移速 +5%/级' },
  { id: 'leech', name: '吸血', mark: '吸', branch: 'fight', x: -70, y: -360, max: 2, desc: '击杀回复 1 生命/级' },
  { id: 'area', name: '扩散', mark: '爆', branch: 'fight', x: 70, y: -360, max: 2, desc: '爆炸范围 +12%/级' },
  { id: 'multi', name: '连击', mark: '连', branch: 'fight', x: 210, y: -360, max: 2, desc: '进洞随机强化 +1 次/级' },
  { id: 'fight2', name: '宝箱嗅觉', mark: '箱', branch: 'fight', x: -210, y: -465, max: 1, desc: 'Boss 额外多掉 1 个宝箱' },
  { id: 'fight3', name: '满载而归', mark: '材', branch: 'fight', x: -70, y: -465, max: 1, desc: '出洞带回的材料 +20%' },
  { id: 'bossDmg', name: '破甲', mark: '破', branch: 'fight', x: 70, y: -465, max: 2, desc: '对 Boss 伤害 +10%/级' },
  { id: 'luck', name: '寻宝', mark: '寻', branch: 'fight', x: 210, y: -465, max: 2, desc: '宝箱开出的材料 +15%/级' },
  // 经营支（向右）
  { id: 'traffic', name: '客流 +', mark: '客', branch: 'shop', x: 150, y: -70, max: 2, desc: '街上行人更多，进店意愿 +10%/级' },
  { id: 'craftSpd', name: '锻造速度', mark: '锻', branch: 'shop', x: 150, y: 40, max: 2, desc: '单件锻造时间 -10%/级' },
  { id: 'craftQual', name: '锻造品质', mark: '品', branch: 'shop', x: 280, y: -110, max: 3, desc: '极品概率 +5%/级' },
  { id: 'patience', name: '顾客耐心', mark: '耐', branch: 'shop', x: 280, y: 0, max: 2, desc: '顾客耐心 +20%/级' },
  { id: 'shelfCap', name: '货架扩容', mark: '架', branch: 'shop', x: 280, y: 100, max: 1, desc: '货架格 +3' },
  { id: 'rarePrice', name: '极品溢价', mark: '价', branch: 'shop', x: 405, y: -60, max: 1, desc: '极品卖价翻倍基础上再 +25%（×2.5）' },
  { id: 'longTable', name: '货架加层', mark: '层', branch: 'shop', x: 405, y: 50, max: 2, desc: '货架格 +4/级（省掉长桌，货都摆货架）' },
  { id: 'commReward', name: '委托奖励', mark: '委', branch: 'shop', x: 405, y: 160, max: 2, desc: '委托金币 +10%/级' },
  { id: 'shopDiscount', name: '店铺折扣', mark: '折', branch: 'shop', x: 535, y: -140, max: 2, desc: '能力升级花费 -5%/级' },
  { id: 'sellUp', name: '巧舌', mark: '舌', branch: 'shop', x: 535, y: -30, max: 2, desc: '卖货金币 +4%/级' },
  { id: 'fastCustomer', name: '快手', mark: '快', branch: 'shop', x: 535, y: 80, max: 2, desc: '顾客排队 / 结账快 20%/级' },
  { id: 'forgeMaster', name: '锻造大师', mark: '匠', branch: 'shop', x: 535, y: 180, max: 1, desc: '锻造时间 -15%，极品率 +5%' },
  { id: 'signBoard', name: '招牌', mark: '招', branch: 'shop', x: 665, y: -85, max: 2, desc: '进店意愿 +4%/级' },
  { id: 'dailyBonus', name: '开张大吉', mark: '吉', branch: 'shop', x: 665, y: 30, max: 1, desc: '每天前 3 笔成交 +15% 金' },
  // 后勤支（向左）
  { id: 'caveRun', name: '每日进洞', mark: '洞', branch: 'back', x: -150, y: -70, max: 2, desc: '每天可多进 1 次山洞/级' },
  { id: 'helperApp', name: '小帮工 · 学徒', mark: '学', branch: 'back', x: -150, y: 40, max: 1, desc: '自动把成品抱上货架' },
  { id: 'helperSpeed', name: '帮工勤快', mark: '勤', branch: 'back', x: -280, y: -70, max: 2, desc: '帮工干活速度 +20%/级' },
  { id: 'helperClerk', name: '小帮工 · 伙计', mark: '伙', branch: 'back', x: -280, y: 40, max: 1, desc: '自动收银，待收金币自动入账' },
  { id: 'warehouse', name: '仓库扩容', mark: '仓', branch: 'back', x: -280, y: 150, max: 2, desc: '出洞带回材料 +5%/级' },
  { id: 'village', name: '村子建设', mark: '村', branch: 'back', x: -405, y: -70, max: 2, desc: '每天清晨村民送 1 份材料/级' },
  { id: 'helperMaster', name: '小帮工 · 掌柜', mark: '掌', branch: 'back', x: -405, y: 40, max: 1, desc: '自动锻造低阶装备（消耗材料）' },
  { id: 'season', name: '季节活动', mark: '节', branch: 'back', x: -405, y: 150, max: 2, desc: '集市日（每 3 天）客流 +8%、卖价 +5%/级' },
  { id: 'gather', name: '采集术', mark: '采', branch: 'back', x: -535, y: -70, max: 2, desc: '洞内材料掉落 +8%/级' },
  { id: 'pickup', name: '拾取术', mark: '拾', branch: 'back', x: -665, y: -70, max: 2, desc: '洞内自动拾取范围 +25%/级，材料/金币更快入手' },
  { id: 'saveMat', name: '省料', mark: '省', branch: 'back', x: -535, y: 40, max: 2, desc: '锻造 12%/级 概率不耗材料' },
  { id: 'tea', name: '茶摊', mark: '茶', branch: 'back', x: -535, y: 150, max: 2, desc: '顾客耐心 +10%/级' },
  { id: 'coinString', name: '钱串', mark: '钱', branch: 'back', x: -665, y: 40, max: 2, desc: '收银到账 +5%/级' }
];
const TALENT_ROOT = { name: '杂货铺', mark: '铺', x: 0, y: 0 };
const TALENT_EDGES = [
  // 战斗
  ['', 'fight1'], ['fight1', 'atk'], ['fight1', 'rate'], ['fight1', 'crit'], ['fight1', 'hp'],
  ['atk', 'move'], ['rate', 'leech'], ['crit', 'area'], ['hp', 'multi'],
  ['move', 'fight2'], ['leech', 'fight3'], ['area', 'bossDmg'], ['multi', 'luck'],
  // 经营
  ['', 'traffic'], ['', 'craftSpd'],
  ['traffic', 'craftQual'], ['traffic', 'patience'], ['craftSpd', 'shelfCap'],
  ['craftQual', 'rarePrice'], ['patience', 'rarePrice'],
  ['shelfCap', 'longTable'], ['shelfCap', 'commReward'], ['craftQual', 'shopDiscount'],
  ['rarePrice', 'sellUp'], ['longTable', 'fastCustomer'], ['commReward', 'forgeMaster'],
  ['sellUp', 'signBoard'], ['fastCustomer', 'dailyBonus'],
  // 后勤
  ['', 'caveRun'], ['', 'helperApp'],
  ['caveRun', 'helperSpeed'], ['caveRun', 'village'],
  ['helperApp', 'helperClerk'], ['helperApp', 'warehouse'],
  ['helperClerk', 'helperMaster'], ['helperClerk', 'tea'],
  ['helperSpeed', 'gather'], ['village', 'season'], ['gather', 'pickup'],
  ['helperMaster', 'saveMat'], ['saveMat', 'coinString']
];
const TALENT_DEPTH = {};
(function () {
  const adj = {};
  for (const e of TALENT_EDGES) { (adj[e[0]] = adj[e[0]] || []).push(e[1]); (adj[e[1]] = adj[e[1]] || []).push(e[0]); }
  const q = ['']; TALENT_DEPTH[''] = 0;
  while (q.length) {
    const cur = q.shift();
    for (const nx of (adj[cur] || [])) if (TALENT_DEPTH[nx] === undefined) { TALENT_DEPTH[nx] = TALENT_DEPTH[cur] + 1; q.push(nx); }
  }
})();
const talentCost = t => { const d = TALENT_DEPTH[t.id] || 1; return d <= 2 ? 1 : d - 1; }; // 越深越贵：1-2 层 1 点，3 层 2 点，4 层 3 点，5 层 4 点
const isMarketDay = () => S.day % 3 === 0; // 集市日（季节活动）
const talentLv = id => S.talents.filter(x => x === id).length;
const hasTalent = id => talentLv(id) > 0;
const TALENT_MAX = TALENTS.reduce((m, t) => m + t.max, 0);

const UPG = [
  { id: 'dmg', name: '武器伤害', base: 75, inc: 1.62, max: 8 },
  { id: 'spd', name: '移动速度', base: 65, inc: 1.58, max: 8 },
  { id: 'craft', name: '锻造速度', base: 90, inc: 1.62, max: 6 },
  { id: 'pat', name: '顾客耐心', base: 75, inc: 1.58, max: 8 }
];
const RARE_LV = 4, RARE_CHANCE = 0.16; // 极品：第4档，卖价翻倍
function zeroProd() { const o = {}; RECIPES.forEach(r => o[r.id] = [0, 0, 0, 0]); return o; }
function defaultState() {
  return {
    gold: 0, day: 1,
    mats: { iron: 2, bone: 1, blueCrystal: 0, fineIron: 0, fireStone: 0, iceStone: 0, thunderStone: 0, shadowStone: 0, dragonBone: 0, starStone: 0 },
    prod: zeroProd(), pile: zeroProd(),
    up: { dmg: 0, spd: 0, craft: 0, shelf: 0, pat: 0 },
    sold: 0, tp: 0, talents: [], firstClear: [false, false, false, false, false, false, false, false, false, false],
    kills: 0, killsClaimed: 0, pendingGold: 0, noticed: {},
    introSeen: false, allUnlocked: false, sfx: true,
    caveRuns: 0, caveRunsDay: 1, shopLv: 1, comm: null, night: false
  };
}
function loadState() {
  const d = defaultState();
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return d;
    const s = JSON.parse(raw);
    if (!s || typeof s !== 'object') return d;
    d.gold = Math.max(0, s.gold | 0); d.day = Math.max(1, s.day | 0);
    for (const k in d.mats) d.mats[k] = Math.max(0, (s.mats && s.mats[k]) | 0);
    for (const r of RECIPES) {
      for (const field of ['prod', 'pile']) {
        const a = s[field] && s[field][r.id];
        if (Array.isArray(a)) for (let i = 0; i < 4; i++) d[field][r.id][i] = Math.max(0, a[i] | 0);
      }
    }
    for (const k in d.up) d.up[k] = Math.max(0, (s.up && s.up[k]) | 0);
    d.sold = Math.max(0, s.sold | 0);
    d.tp = Math.max(0, s.tp | 0);
    if (Array.isArray(s.talents)) {
      // 旧存档：两张通行证已改为通关自动解锁，已点过的折算成天赋点返还
      const legacy = s.talents.filter(id => id === 'hp20' || id === 'aoedmg').length;
      if (legacy) d.tp += legacy;
      const tally = {};
      for (const id of s.talents) {
        const t = TALENTS.find(x => x.id === id);
        if (t) tally[id] = Math.min(t.max, (tally[id] || 0) + 1);
      }
      for (const id in tally) for (let i = 0; i < tally[id]; i++) d.talents.push(id);
    }
    if (Array.isArray(s.firstClear)) for (let i = 0; i < 10; i++) d.firstClear[i] = !!s.firstClear[i];
    d.kills = Math.max(0, s.kills | 0);
    d.killsClaimed = Math.max(0, s.killsClaimed | 0);
    d.pendingGold = Math.max(0, s.pendingGold | 0);
    if (s.noticed && typeof s.noticed === 'object') d.noticed = s.noticed;
    d.introSeen = s.introSeen === undefined ? true : !!s.introSeen;
    d.allUnlocked = !!s.allUnlocked;
    d.sfx = s.sfx === undefined ? true : !!s.sfx;
    d.caveRuns = Math.max(0, s.caveRuns | 0);
    d.caveRunsDay = Math.max(1, s.caveRunsDay | 0);
    d.shopLv = Math.min(4, Math.max(1, (s.shopLv | 0) || 1));
    d.night = !!s.night;
    if (s.comm && typeof s.comm === 'object' && s.comm.day === d.day && Array.isArray(s.comm.list)) d.comm = s.comm;
    return d;
  } catch (e) { return d; }
}
let S = loadState();
sfxOn = S.sfx !== false;
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { } }
const cnt = (t, l) => (S.prod[t] && S.prod[t][l - 1]) || 0;
function totalProd() { let n = 0; for (const t in S.prod) for (const c of S.prod[t]) n += c; return n; }
const shelfCap = () => [0, 12, 18, 24, 36][Math.min(4, Math.max(1, S.shopLv || 1))] + 3 * talentLv('shelfCap') + 4 * talentLv('longTable');
function shelfEntries() {
  const list = [];
  for (const r of RECIPES) for (let l = 1; l <= 4; l++) if (cnt(r.id, l) > 0) list.push({ type: r.id, lvl: l, n: cnt(r.id, l) });
  return list;
}
function shelfPerfectCount() { let n = 0; for (const r of RECIPES) n += cnt(r.id, 4); return n; }
function shelfUsed() { return shelfEntries().length; }
const pileCnt = (t, l) => (S.pile[t] && S.pile[t][l - 1]) || 0;
function stationPileTotal(st) { let n = 0; for (const r of RECIPES) if (r.st === st) for (const c of S.pile[r.id]) n += c; return n; }
function checkUnlocks(silent) {
  const changed = [];
  for (const u of UNLOCK_DEFS) {
    if (u.test() && !S.noticed[u.id]) { S.noticed[u.id] = true; changed.push(u); }
  }
  if (changed.length) {
    if (!silent) {
      toast('解锁：' + changed.map(u => u.name).join('、') + '！');
      SFX.upg();
    }
    save();
  }
  return changed;
}
function unlockedRecipes() { return RECIPES.filter(r => !r.unlock || isUnlocked(r.unlock)); }
function whTotal() { let n = 0; for (const m of MATS) n += S.mats[m.k] || 0; return n; }
function caveLimit() { const d = S.day, lv = S.shopLv || 1; let n = 1; if (d >= 10 || lv >= 2) n++; if (d >= 20 || lv >= 3) n++; if (d >= 30 || lv >= 4) n++; return n + talentLv('caveRun'); }
function caveRunsUsed() {
  if (S.caveRunsDay !== S.day) { S.caveRuns = 0; S.caveRunsDay = S.day; }
  return S.caveRuns;
}
function caveLeft() { return Math.max(0, caveLimit() - caveRunsUsed()); }
function matUnlocked(k) {
  const i = MATS.findIndex(m => m.k === k);
  if (i <= 0) return true;
  return isUnlocked('floor' + (i + 1));
}

/* ============================ 全局运行态 ============================ */
let time = 0, last = 0, ready = false, scene = 'camp';
let shopOpen = false, openT = 0, spawnT = 0, earnToday = 0, soldToday = 0;
let customers = [], custSeq = 0;
let changing = null, afterSummary = null;
let recipeOpen = false, recipeStation = 'forge';
const recipeEls = {};
let modalKind = null;
let uiTimer = 0, toastT = 0, shelfToastT = 0, carryT = 0;
const light = { cur: 0, target: 0 };
const ST = { forge: { busy: null } };
const bounceT = {};
let floaters = [], parts = [], coinsFx = [], flyIcons = [], shelfFx = [];
let forgeSparks = [], forgeFlash = 0, rareFx = null;
const MAX_PARTS = 140, MAX_FLOATERS = 24, MAX_COINS_FX = 36, MAX_FLY_ICONS = 36, MAX_SHELF_FX = 10, MAX_SHOTS = 28, MAX_FIREBALLS = 16, MAX_COIN_RAIN = 30;
function capPush(arr, item, max) { if (arr.length >= max) arr.splice(0, arr.length - max + 1); arr.push(item); }
const keys = { left: false, right: false, up: false, down: false };
const joy = { active: false, id: -1, bx: 150, by: 640, x: 150, y: 640, dx: 0, dy: 0 };

// 全部人物帧统一 160x200 画布、脚底对齐 y=199；主角内容高190px，NPC内容高174px；只按画布高度等比绘制
const CHAR_W = 160, CHAR_H = 200, CHAR_ASPECT = CHAR_W / CHAR_H;
const HERO_H = Math.round(H * 0.125), HERO_STEP = HERO_H * 0.42; // 主角 12.5%（96px），画面里最大
const WALK_SEQ = [0, 1, 0, 2];
const NPC_H = Math.round(H * 0.125); // 96：NPC 与主角（96px）同高，等比放大
const MAX_CUSTOMERS_ONSCREEN = 5; // 同屏NPC顾客上限5
const NPC_WALK_SEQ = [0, 1, 0, 2]; // NPC：站立→左脚→站立→右脚；停下回0
const NPC_BACK_KEYS = { blue: 'blueBack', pink: 'pinkBack', green: 'greenBack', samurai: 'samuraiBack', ronin: 'roninBack', farmer: 'farmerBack', monk: 'monkBack' };
const NPC_SIDE_K = { blue: 0.93, pink: 0.73, green: 0.67, samurai: 0.69, ronin: 0.69, farmer: 0.63, monk: 0.80 }; // 侧面帧横向压到与背面同宽
const NPC_STRIDE_K = 0.30; // 步幅适中：每移动约 0.30×身高切一帧
const hero = { x: 470, y: 566, facing: 'down', outfit: 'shop', moving: false, wasMoving: false, walkIdx: 0, walkDist: 0, walkFrame: 0, faceCand: '', faceHold: 0, carry: [], jumpT: 0 };

/* ============================ DOM 小工具 ============================ */
function iconCvs(key, cssPx) {
  const c = document.createElement('canvas'); const d = 2;
  c.width = cssPx * d; c.height = cssPx * d;
  c.style.width = cssPx + 'px'; c.style.height = cssPx + 'px';
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  const im = IMGR[key] || IMG[key];
  if (im) {
    const ar = im.width / im.height; let w, h;
    if (ar >= 1) { w = c.width; h = w / ar; } else { h = c.height; w = h * ar; }
    x.drawImage(im, (c.width - w) / 2, (c.height - h) / 2, w, h);
  }
  return c;
}
function bigBtn(label, fn, cls) {
  const b = document.createElement('button'); b.type = 'button';
  b.className = 'btn ' + (cls || ''); b.textContent = label;
  b.addEventListener('click', fn);
  return b;
}
function toast(msg) { const el = $('toast'); el.textContent = msg; el.classList.add('show'); toastT = 2.0; }

/* ============================ 画布绘制工具 ============================ */
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function txt(s, x, y, size, color, align, stroke) {
  ctx.font = '800 ' + size + 'px ' + FONT;
  ctx.textAlign = align || 'center';
  ctx.textBaseline = 'middle';
  if (stroke) {
    ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(3, size * 0.24); ctx.strokeStyle = stroke;
    ctx.strokeText(s, x, y);
  }
  ctx.fillStyle = color || '#fff';
  ctx.fillText(s, x, y);
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
}
function icon(key, x, y, size, alpha, rot) {
  const im = IMG[key]; if (!im) return;
  const ar = im.width / im.height; let dw, dh;
  if (ar >= 1) { dw = size; dh = size / ar; } else { dh = size; dw = size * ar; }
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (alpha !== undefined) ctx.globalAlpha = alpha;
  ctx.translate(x, y); if (rot) ctx.rotate(rot);
  ctx.drawImage(im, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}
function tag(x, y, text, fg, bg, fs) {
  const f = fs || 15, h = Math.round(24 * f / 15);
  ctx.font = '700 ' + f + 'px ' + FONT;
  const w = ctx.measureText(text).width + Math.round(16 * f / 15);
  rr(x - w / 2, y - h / 2, w, h, h / 2); ctx.fillStyle = bg || 'rgba(28,17,9,.84)'; ctx.fill();
  ctx.fillStyle = fg || '#ffe9b0'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 1);
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
}
function drawSheet(key, row, frame, x, y, sc, rot, alpha) {
  const im = IMG['sheet_' + key]; if (!im) return;
  const fw = 48, fh = 48;
  ctx.save();
  ctx.translate(x, y); if (rot) ctx.rotate(rot);
  if (alpha !== undefined && alpha !== 1) ctx.globalAlpha = alpha;
  ctx.drawImage(im, (frame % 4) * fw, row * fh, fw, fh, -fw * sc / 2, -fh * sc + fw * sc * 0.1, fw * sc, fh * sc);
  ctx.restore();
}
function drawSheetFlash(key, row, frame, x, y, sc, rot, alpha) {
  const im = SHEET_W[key]; if (!im) return;
  const fw = 48, fh = 48;
  ctx.save();
  ctx.translate(x, y); if (rot) ctx.rotate(rot);
  ctx.globalAlpha = alpha === undefined ? 1 : alpha;
  ctx.drawImage(im, (frame % 4) * fw, row * fh, fw, fh, -fw * sc / 2, -fh * sc + fw * sc * 0.1, fw * sc, fh * sc);
  ctx.restore();
}
function floatText(x, y, text, color, size, dur, vy) {
  capPush(floaters, { x, y, text, color: color || '#fff', size: size || 22, t: 0, dur: dur || 0.9, vy: vy === undefined ? -46 : vy }, MAX_FLOATERS);
}
function burst(x, y, color, n) {
  n = Math.min(n, Math.max(0, MAX_PARTS - parts.length));
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), s = rnd(40, 190);
    parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, g: 260, t: 0, max: rnd(0.35, 0.7), size: rnd(3, 6), color: typeof color === 'string' ? color : (Array.isArray(color) ? color[i % color.length] : '#fff') });
  }
}
function pxBurst(x, y, colors, n, o) {
  o = o || {};
  const arr = Array.isArray(colors) ? colors : [colors];
  n = Math.min(n, Math.max(0, MAX_PARTS - parts.length));
  for (let i = 0; i < n; i++) {
    const a = rnd(0, TAU), s = rnd(o.smin || 40, o.smax || 220);
    parts.push({
      x: x + rnd(-(o.spread || 0), o.spread || 0), y: y + rnd(-(o.spread || 0), o.spread || 0),
      vx: Math.cos(a) * s, vy: Math.sin(a) * s - (o.up || 0),
      g: o.g === undefined ? 260 : o.g, t: 0, max: rnd(o.lifeMin || 0.35, o.lifeMax || 0.8),
      size: rnd(o.sizeMin || 3, o.sizeMax || 7), color: arr[i % arr.length]
    });
  }
}
function dustBurst(x, y, n) {
  pxBurst(x, y, ['#d9c7a4', '#b9a37e', '#efe2c4', '#8f7a58'], n, { smin: 30, smax: 180, g: 60, sizeMin: 5, sizeMax: 11, lifeMin: 0.5, lifeMax: 1.1, up: 70, spread: 60 });
}
function updateFx(dt) {
  for (const f of floaters) { f.t += dt; f.y += f.vy * dt; }
  floaters = floaters.filter(f => f.t < f.dur);
  if (floaters.length > MAX_FLOATERS) floaters.splice(0, floaters.length - MAX_FLOATERS);
  for (const p of parts) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.vx *= Math.pow(0.06, dt); }
  parts = parts.filter(p => p.t < p.max);
  if (parts.length > MAX_PARTS) parts.splice(0, parts.length - MAX_PARTS);
  for (const c of coinsFx) c.t += dt;
  coinsFx = coinsFx.filter(c => c.t < c.dur);
  for (const f of flyIcons) f.t += dt;
  flyIcons = flyIcons.filter(f => f.t < f.dur);
  for (const k in bounceT) if (bounceT[k] > 0) bounceT[k] = Math.max(0, bounceT[k] - dt);
  for (const s of shelfFx) s.t += dt;
  shelfFx = shelfFx.filter(s => s.t < 0.75);
  for (const p of forgeSparks) {
    p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.vx *= Math.pow(0.03, dt);
    if (p.y > 170 && p.vy > 0) { p.y = 170; p.vy *= -0.34; p.vx *= 0.55; p.max = Math.min(p.max, p.t + 0.15); }
  }
  forgeSparks = forgeSparks.filter(p => p.t < p.max);
  if (forgeFlash > 0) forgeFlash = Math.max(0, forgeFlash - dt);
  if (rareFx) { rareFx.t += dt; if (rareFx.t > 1.15) rareFx = null; }
}
function drawFx() {
  for (const c of coinsFx) {
    const t = clamp(c.t / c.dur, 0, 1), e = t * t * (3 - 2 * t);
    const x = c.x + (c.tx - c.x) * e;
    const y = c.y + (c.ty - c.y) * e - Math.sin(t * Math.PI) * 72;
    icon('coin', x, y, 24, 1, t * 12);
  }
  for (const p of parts) {
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.max);
    ctx.fillStyle = p.color; ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
  for (const f of floaters) {
    const a = clamp((f.dur - f.t) / 0.3, 0, 1);
    ctx.globalAlpha = a;
    txt(f.text, f.x, f.y, f.size, f.color, 'center', 'rgba(32,18,8,.92)');
    ctx.globalAlpha = 1;
  }
}
function drawFlyIcons() {
  for (const f of flyIcons) {
    if (f.t < 0) continue;
    const t = clamp(f.t / f.dur, 0, 1), e = t * t * (3 - 2 * t);
    icon(f.key, f.x + (f.tx - f.x) * e, f.y + (f.ty - f.y) * e - Math.sin(t * Math.PI) * 40, 24 - t * 8);
  }
}

function updateLight(dt) {
  const ll = $('lightLayer'), lg = $('lightGlow');
  if (!ll || !lg) return;
  const rate = 0.42; // 约 2.4 秒完成白天→黄昏→夜晚
  if (light.cur < light.target) light.cur = Math.min(light.target, light.cur + rate * dt);
  else if (light.cur > light.target) light.cur = Math.max(light.target, light.cur - rate * dt);
  if (scene === 'cave') { ll.style.display = 'none'; lg.style.display = 'none'; return; }
  ll.style.display = 'block'; lg.style.display = 'block';
  let r, g, b, a;
  if (light.cur <= 1) {
    const k = light.cur;
    r = 255; g = Math.round(255 - 115 * k); b = Math.round(255 - 215 * k); a = 0.12 * k;
  } else {
    const k = clamp(light.cur - 1, 0, 1);
    r = Math.round(255 - 247 * k); g = Math.round(140 - 126 * k); b = Math.round(40 + 12 * k); a = 0.12 + 0.42 * k;
  }
  ll.style.backgroundColor = 'rgba(' + r + ',' + g + ',' + b + ',' + a.toFixed(3) + ')';
  lg.style.opacity = (clamp((light.cur - 0.35) / 0.9, 0, 1) * 0.9).toFixed(2);
}

/* ============================ 营地布局（按店铺等级 1-4 切换地图） ============================ */
// 每级地图里店铺建筑的位置/大小不同：货架、收银台、门口、排队点、委托板都跟着等级走
const SHOP_LV_DEFS = {
  1: {
    name: '小杂货铺', needGold: 0, needSold: 0, bld: [380, 660, 332, 434], shelfX: [428, 452, 476, 500, 524], shelfBaseY: 444, shelfK: 0.80,
    counter: { x: 572, y: 494, r: 60 }, desk: [516, 476, 628, 516], deskBlockY: 484,
    inner: [392, 652, 438, 534], cut: [392, 332, 260, 106],
    doorX: 575, openPos: { x: 572, y: 466 }, board: { x: 300, y: 548 },
    browseX: [428, 452, 476, 500, 524], browseY: [476, 490],
    slotsX: [420, 462, 504, 546, 588], slotsY: [550, 556],
    checkout: { x: 572, y: 544 }, sign: { x: 520, y: 344 }, stallTap: { x: 520, y: 480, r: 150 }
  },
  2: {
    name: '木屋武器铺', needGold: 300, needSold: 30, bld: [390, 700, 328, 436], shelfX: [430, 458, 486, 514, 542], shelfBaseY: 446, shelfK: 0.86,
    counter: { x: 607, y: 492, r: 62 }, desk: [548, 468, 666, 516], deskBlockY: 478,
    inner: [404, 688, 440, 534], cut: [404, 328, 284, 114],
    doorX: 572, openPos: { x: 607, y: 462 }, board: { x: 306, y: 548 },
    browseX: [430, 458, 486, 514, 542], browseY: [476, 490],
    slotsX: [430, 472, 514, 556, 598], slotsY: [550, 556],
    checkout: { x: 607, y: 544 }, sign: { x: 545, y: 342 }, stallTap: { x: 545, y: 480, r: 165 }
  },
  3: {
    name: '临街大铺', needGold: 900, needSold: 90, bld: [340, 740, 328, 434], shelfX: [400, 442, 484, 526, 568], shelfBaseY: 446, shelfK: 1,
    counter: { x: 650, y: 490, r: 64 }, desk: [588, 462, 715, 516], deskBlockY: 472,
    inner: [356, 730, 440, 534], cut: [356, 328, 376, 114],
    doorX: 560, openPos: { x: 650, y: 458 }, board: { x: 276, y: 548 },
    browseX: [400, 442, 484, 526, 568], browseY: [476, 490],
    slotsX: [430, 472, 514, 556, 598], slotsY: [550, 556],
    checkout: { x: 650, y: 544 }, sign: { x: 540, y: 342 }, stallTap: { x: 540, y: 480, r: 180 }
  },
  4: {
    name: '忍村总铺', needGold: 2500, needSold: 200, bld: [312, 760, 328, 434], shelfX: [382, 430, 478, 526, 574], shelfBaseY: 448, shelfK: 1,
    counter: { x: 678, y: 488, r: 66 }, desk: [622, 460, 735, 514], deskBlockY: 472,
    inner: [330, 748, 440, 534], cut: [330, 328, 414, 116],
    doorX: 575, openPos: { x: 678, y: 456 }, board: { x: 248, y: 548 },
    browseX: [382, 430, 478, 526, 574], browseY: [476, 490],
    slotsX: [440, 482, 524, 566, 608], slotsY: [550, 556],
    checkout: { x: 678, y: 544 }, sign: { x: 536, y: 342 }, stallTap: { x: 536, y: 480, r: 195 }
  }
};
let shopLvCur = 0, CUR_LV = SHOP_LV_DEFS[1];
let SHELF_X = [], SHELF_BASE_Y = 444, SHELF_ICON_K = 1;
const COUNTER = { x: 0, y: 0 };          // 店内收银台（算盘桌）中心
const COUNTER_HOT = { x: 0, y: 0, r: 60 };
const COIN_PILE = { x: 0, y: 0 };
const TALENT_TREE = { x: 318, y: 250 };
const HOT = {
  cave: { x: 150, y: 148, r: 70 },
  forge: { x: 540, y: 192, r: 74 },
  talent: { x: 318, y: 262, r: 64 },
  stall: { x: 0, y: 0, r: 80 },
  house: { x: 922, y: 502, r: 74 },
  counter: COUNTER_HOT,
  comm: { x: 0, y: 0, r: 64 }
};
const TAP = {
  cave: { x: 150, y: 112, r: 66 },
  forge: { x: 540, y: 110, r: 70 },
  talent: { x: 318, y: 240, r: 60 },
  counter: { x: 0, y: 0, r: 60 },
  house: { x: 936, y: 436, r: 80 },
  stall: { x: 0, y: 0, r: 150 },
  comm: { x: 0, y: 0, r: 64 },
  bin: { x: 572, y: 226, r: 48 }
};
const UPLOAD_POS = { x: 512, y: 308, r: 74 };   // 店铺后墙外后路：抱货走近自动上架
const FIN_POS = { forge: { x: 572, y: 232, r: 58 } };
const CONT_POS = { goodsForge: { x: 572, y: 232 } };
const SLOTS = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }];
const QUEUE_CENTER = 510;
const BROWSE_X = [0, 0, 0, 0, 0];
const CHECKOUT_SPOT = { x: 0, y: 0 };
// 世界固定阻挡：山体 / 锻造区 / 枯树 / 右侧小屋；栅栏、石灯不再挡路
const WORLD_BLOCKERS = [
  { x: 0, y: 0, w: 1024, h: 40 },
  { x: 0, y: 0, w: 34, h: 768 },
  { x: 990, y: 0, w: 34, h: 768 },
  { x: 0, y: 730, w: 1024, h: 38 },
  { x: 0, y: 40, w: 100, h: 226 },        // 左上山体
  { x: 214, y: 40, w: 230, h: 116 },      // 洞口右侧山体
  { x: 478, y: 52, w: 120, h: 116 },      // 锻造炉
  { x: 616, y: 86, w: 90, h: 36 },        // 工作台
  { x: 722, y: 80, w: 66, h: 66 },        // 上方武器架
  { x: 718, y: 172, w: 70, h: 58 },       // 下方武器架
  { x: 790, y: 186, w: 44, h: 44 },       // 木桶
  { x: 628, y: 148, w: 56, h: 36 },       // 铁砧
  { x: 300, y: 206, w: 44, h: 46 },       // 枯树树干
  { x: 862, y: 290, w: 162, h: 196 }      // 右侧小屋
];
const BLOCKERS = [];
function applyShopLevel(lv) {
  lv = Math.min(4, Math.max(1, lv | 0));
  const L = SHOP_LV_DEFS[lv];
  CUR_LV = L; shopLvCur = lv;
  SHELF_X = L.shelfX.slice(); SHELF_BASE_Y = L.shelfBaseY; SHELF_ICON_K = L.shelfK;
  COUNTER.x = L.counter.x; COUNTER.y = L.counter.y;
  COUNTER_HOT.x = L.counter.x; COUNTER_HOT.y = L.counter.y + 4; COUNTER_HOT.r = L.counter.r;
  COIN_PILE.x = L.counter.x; COIN_PILE.y = L.counter.y - 2;
  HOT.stall.x = L.openPos.x; HOT.stall.y = L.openPos.y; HOT.stall.r = 80;
  HOT.counter.x = COUNTER_HOT.x; HOT.counter.y = COUNTER_HOT.y; HOT.counter.r = COUNTER_HOT.r;
  HOT.comm.x = L.board.x; HOT.comm.y = L.board.y - 6; HOT.comm.r = 64;
  TAP.counter.x = L.counter.x; TAP.counter.y = L.counter.y; TAP.counter.r = L.counter.r;
  TAP.stall.x = L.stallTap.x; TAP.stall.y = L.stallTap.y; TAP.stall.r = L.stallTap.r;
  TAP.comm.x = L.board.x; TAP.comm.y = L.board.y - 26; TAP.comm.r = 64;
  for (let i = 0; i < 5; i++) { SLOTS[i].x = L.slotsX[i]; SLOTS[i].y = L.slotsY[i % 2]; }
  for (let i = 0; i < 5; i++) BROWSE_X[i] = L.browseX[i];
  CHECKOUT_SPOT.x = L.checkout.x; CHECKOUT_SPOT.y = L.checkout.y;
  BLOCKERS.length = 0;
  for (const b of WORLD_BLOCKERS) BLOCKERS.push(b);
  const bx0 = L.bld[0], bx1 = L.bld[1], roofTop = L.bld[2], roofBot = L.bld[3];
  BLOCKERS.push({ x: bx0, y: roofTop, w: bx1 - bx0, h: roofBot - roofTop });   // 屋顶 / 后墙货架
  BLOCKERS.push({ x: L.desk[0], y: L.deskBlockY, w: L.desk[2] - L.desk[0], h: 24 }); // 柜台桌体
  BLOCKERS.push({ x: bx0, y: roofBot, w: 14, h: 66 });      // 左侧墙柱
  BLOCKERS.push({ x: bx1 - 14, y: roofBot, w: 14, h: 66 }); // 右侧墙柱
  buildCampBg();
}
function hitBlock(x, y) {
  const r = 10;
  for (const b of BLOCKERS) {
    if (x > b.x - r && x < b.x + b.w + r && y > b.y - 6 && y < b.y + b.h + r) return true;
  }
  return false;
}
const BUBBLE_CAULDRON = { x: 540, y: 100 };

/* ============================ 走路系统 ============================ */
function desiredDir(ax, ay) {
  const len = Math.hypot(ax, ay);
  if (len <= 0.08) return null;
  // 斜走用侧面帧
  if (Math.abs(ax) > 0.3 && Math.abs(ay) > 0.3) return ax < 0 ? 'left' : 'right';
  return Math.abs(ax) > Math.abs(ay) ? (ax < 0 ? 'left' : 'right') : (ay < 0 ? 'up' : 'down');
}
function updateFacing(st, ax, ay, dt) {
  const d = desiredDir(ax, ay);
  if (!d) { st.faceCand = ''; st.faceHold = 0; return; }
  if (d === st.facing) { st.faceCand = ''; st.faceHold = 0; return; }
  if (!st.wasMoving) { st.facing = d; st.faceCand = ''; st.faceHold = 0; return; }
  if (st.faceCand === d) st.faceHold += dt; else { st.faceCand = d; st.faceHold = 0; }
  if (st.faceHold >= 0.07) { st.facing = d; st.faceCand = ''; st.faceHold = 0; }
}
function updateWalkFrames(st, moved) {
  if (moved > 0.01) {
    st.walkDist += moved;
    let guard = 0;
    while (st.walkDist >= HERO_STEP && guard++ < 8) {
      st.walkDist -= HERO_STEP;
      st.walkIdx = (st.walkIdx + 1) % 4;
      const nf = WALK_SEQ[st.walkIdx];
      if (nf !== 0 && st.walkFrame === 0) SFX.step();
      st.walkFrame = nf;
    }
  } else { st.walkIdx = 0; st.walkDist = 0; st.walkFrame = 0; }
}
function heroKey(outfit, facing, frame) {
  const view = facing === 'down' ? 'Front' : facing === 'up' ? 'Back' : 'Side';
  return outfit + view + frame;
}
function drawHeroEntity(x, y, facing, outfit, frame, moving, t, opts) {
  opts = opts || {};
  const alpha = opts.alpha === undefined ? 1 : opts.alpha;
  // 脚下影子固定在地面
  ctx.save();
  ctx.globalAlpha = 0.21 * alpha;
  ctx.fillStyle = '#1c1208';
  ctx.beginPath(); ctx.ellipse(x, y - 1, HERO_H * 0.17, HERO_H * 0.036, 0, 0, TAU); ctx.fill();
  ctx.restore();
  const view = facing === 'down' ? 'Front' : facing === 'up' ? 'Back' : 'Side';
  let key;
  if (opts.carry) key = 'carry' + view;
  else key = outfit + view + frame;
  const im = WALK_IMG[key]; if (!im) return;
  const dh = HERO_H, dw = dh * CHAR_ASPECT; // 统一 160x200 帧：宽=高×0.8，绝不变形
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  if (alpha !== 1) ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  if (opts.spin) ctx.scale(Math.cos(opts.spin), 1);
  if (facing === 'left') ctx.scale(-1, 1);
  ctx.drawImage(im, -dw / 2, -dh, dw, dh);
  ctx.restore();
  if (opts.items && opts.items.length) {
    const list = opts.items.slice(0, 12);
    for (let i = 0; i < list.length; i++) {
      const r = RMAP[list[i].type]; if (!r) continue;
      const px = x + (i % 2 ? 8 : -8) * (i < 2 ? 0.7 : 1);
      const py = y - HERO_H * 0.44 - i * 7.5;
      icon(r.icon, px, py, 18 - i * 0.3, 1, (i % 2 ? 1 : -1) * 0.18);
    }
  }
  if (opts.carryCount > 0) tag(x, y - HERO_H - 14 - Math.min(6, opts.carryCount) * 2, opts.carryCount + ' 件', '#ffe066');
}

/* ============================ 制作 / 货架 / 搬运 ============================ */
function canAffordRecipe(r) {
  for (const m in r.cost) if ((S.mats[m] || 0) < r.cost[m]) return false;
  return true;
}
function recipeUnlocked(r) { return !r.unlock || isUnlocked(r.unlock); }
function hotOn(st) {
  if (ST[st].busy) return false;
  for (const r of RECIPES) if (r.st === st && recipeUnlocked(r) && canAffordRecipe(r)) return true;
  return false;
}
function tryCraft(id) {
  const r = RMAP[id], st = ST[r.st];
  if (!recipeUnlocked(r)) { toast('这个配方还没解锁'); SFX.deny(); return; }
  if (st.busy) { toast('还在制作中，稍等一下'); return; }
  if (!canAffordRecipe(r)) {
    const miss = [];
    for (const m in r.cost) if ((S.mats[m] || 0) < r.cost[m]) miss.push(MATNAME[m] + '×' + r.cost[m]);
    toast('材料不够：' + miss.join('、')); SFX.deny(); return;
  }
  if (Math.random() >= 0.12 * talentLv('saveMat')) for (const m in r.cost) S.mats[m] -= r.cost[m]; // 省料天赋概率不耗材料
  st.busy = { id, t: 0, dur: r.time * 1.22 * Math.pow(0.82, S.up.craft) * Math.pow(0.9, talentLv('craftSpd')) * (hasTalent('forgeMaster') ? 0.85 : 1), hitT: 0.24 };
  SFX.craft(); save(); refreshRecipe(); refreshHud();
  floatText(540, 88, '锻造中…', '#ffe9a8', 20, 0.7);
}
function addPile(type, lvl) {
  S.pile[type][lvl - 1]++;
  save();
}
function pushShelf(type, lvl) {
  S.prod[type][lvl - 1]++;
  if (lvl === RARE_LV) {
    SFX.shelf(); bounceT[type] = 0.5;
    const cx = SHELF_X[SHELF_TYPES.indexOf(type) % 5];
    floatText(cx, 356, '极品' + RMAP[type].name + '上架！', '#ffe066', 21, 1.1);
    capPush(shelfFx, { type, t: 0, rare: true }, MAX_SHELF_FX);
    return 0;
  }
  let cur = lvl, chain = 0;
  while (cur < 3 && cnt(type, cur) >= 3) {
    if (cur === 1 && !isUnlocked('merge2')) break;
    if (cur === 2 && !isUnlocked('merge3')) break;
    S.prod[type][cur - 1] -= 3; S.prod[type][cur]++; cur++; chain++;
  }
  if (chain > 0) {
    SFX.merge();
    const cx = SHELF_X[SHELF_TYPES.indexOf(type)];
    floatText(cx, 356, '合成 ' + cur + ' 级' + RMAP[type].name + '！', '#ffe066', 22, 1.2);
    burst(cx, 404, '#ffe066', 12);
    bounceT[type] = 0.8;
    capPush(shelfFx, { type, t: 0 }, MAX_SHELF_FX);
  } else { SFX.shelf(); bounceT[type] = 0.35; }
  return chain;
}
function pileEntries(st) {
  const list = [];
  for (const r of RECIPES) {
    if (r.st !== st) continue;
    for (let l = 4; l >= 1; l--) {
      const n = S.pile[r.id][l - 1];
      for (let i = 0; i < n; i++) list.push({ type: r.id, lvl: l });
    }
  }
  return list;
}
function stationPileKeys(st) {
  const keys = [];
  for (const r of RECIPES) {
    if (r.st !== st) continue;
    for (let l = 4; l >= 1; l--) {
      if (S.pile[r.id][l - 1] > 0) keys.push(RMAP[r.id].icon);
    }
  }
  return keys;
}
function tryPickup() {
  const st = 'forge';
  if (hero.carry.length) return;
  if (stationPileTotal(st) <= 0) return;
  const free = Math.max(0, shelfCap() - shelfUsed());
  if (free <= 0) {
    if (shelfToastT <= 0) { toast('货架格满了：点成品箱整理上架，或升级店铺扩容'); shelfToastT = 2.2; SFX.deny(); }
    return;
  }
  const entries = pileEntries(st);
  const takeN = Math.min(10, free * 3, entries.length);
  if (takeN <= 0) return;
  for (let i = 0; i < takeN; i++) {
    const it = entries[i];
    S.pile[it.type][it.lvl - 1]--;
    hero.carry.push(it);
  }
  const fp = FIN_POS.forge;
  SFX.carry();
  floatText(hero.x, hero.y - HERO_H - 8, '抱起 ' + takeN + ' 件', '#ffe066', 22, 1.0);
  burst(fp.x, fp.y - 30, '#ffe066', 8);
  save(); refreshHud();
}
function unloadCarry(dt) {
  carryT -= dt;
  if (carryT > 0) return;
  const it0 = hero.carry[0];
  if (it0 && cnt(it0.type, it0.lvl) <= 0 && shelfUsed() >= shelfCap()) {
    if (shelfToastT <= 0) { toast('货架格满了：点成品箱整理上架，或升级店铺扩容'); shelfToastT = 2.0; SFX.deny(); }
    return;
  }
  const it = hero.carry.shift();
  if (!it) return;
  pushShelf(it.type, it.lvl);
  carryT = 0.16;
  save(); refreshHud();
  if (!hero.carry.length) {
    floatText(hero.x, hero.y - HERO_H - 8, '全部上架！', '#c8ffb4', 21, 0.9);
  }
}

/* ============================ 街上来往的顾客 ============================ */
const NPC_DEFS = {
  blue: { h: NPC_H }, pink: { h: NPC_H }, green: { h: NPC_H },
  samurai: { h: NPC_H }, ronin: { h: NPC_H }, farmer: { h: NPC_H }, monk: { h: NPC_H }
};
const NPC_KEYS = Object.keys(NPC_DEFS);
// 每个 NPC 逐个绑定三帧走路素材（0=站，1=左脚，2=右脚）+ 背面；轮换 [0,1,0,2]，停下回 0
const NPC_FRAME_KEYS = {
  blue: ['blue0', 'blue1', 'blue2'],
  pink: ['pink0', 'pink1', 'pink2'],
  green: ['green0', 'green1', 'green2'],
  samurai: ['samurai0', 'samurai1', 'samurai2'],
  ronin: ['ronin0', 'ronin1', 'ronin2'],
  farmer: ['farmer0', 'farmer1', 'farmer2'],
  monk: ['monk0', 'monk1', 'monk2']
};
let emo = null;
let speech = null, speechCd = 2.5;
const STREET_LINES = ['今天天气不错', '听说山洞有宝贝', '杂货铺还开着吗', '想买把趁手的', '赶集去咯', '村里真热闹', '晚上去打点材料', '这家店看着不错'];
function sayLine(c, text, isBuy) {
  if (!c || c.dead || !text) return;
  if (speech && speech.t > 0) return; // 同一时间最多一个气泡
  if (!isBuy && speechCd > 0) return;
  speech = { c, text, t: 2, dur: 2 };
  speechCd = isBuy ? 2.2 : rnd(4, 7);
}
function showEmo(c, texts) {
  if (!c || c.dead || c.emoUsed) return;
  if (emo && emo.t > 0) return;
  c.emoUsed = true;
  emo = { c, text: pickOne(texts), t: 1.0, dur: 1.0, seed: rnd(0, 6) };
}
const streetCount = () => customers.filter(c => c.state === 'street').length;
const queueCount = () => customers.filter(c => c.state === 'toqueue' || c.state === 'queue').length;
const indoorCount = () => customers.filter(c => c.state === 'enter' || c.state === 'browse' || c.state === 'tocash' || c.state === 'cashwait').length;
function stepPath(c, dt, spd) {
  const tg = c.path[c.pathIdx];
  if (!tg) return true;
  const dx = tg.x - c.x, dy = tg.y - c.y, d = Math.hypot(dx, dy);
  if (d > 3) {
    const step = Math.min(d, spd * dt);
    c.x += dx / d * step; c.y += dy / d * step;
    c.walkDist += step; c.moving = true;
    if (Math.abs(dx) > 1.5) c.dir = dx < 0 ? -1 : 1;
    return false;
  }
  c.x = tg.x; c.y = tg.y; c.pathIdx++;
  return c.pathIdx >= c.path.length;
}
function startBrowse(c) {
  chooseOrder(c);
  c.state = 'enter';
  const dx = CUR_LV.doorX - 26;
  c.path = [{ x: dx, y: rnd(552, 568) }, { x: dx, y: 500 }, { x: pickOne(BROWSE_X), y: rnd(CUR_LV.browseY[0], CUR_LV.browseY[1]) }];
  c.pathIdx = 0; c.moving = false; c.browseTgt = null; c.pauseT = 0;
  c.browseLeft = 3 + Math.floor(rnd(0, 3));
}
function goCheckout(c) {
  c.state = 'tocash';
  const ax = CUR_LV.desk[0] - 26;
  c.path = [{ x: ax, y: 500 }, { x: ax, y: CHECKOUT_SPOT.y }, { x: CHECKOUT_SPOT.x, y: CHECKOUT_SPOT.y }];
  c.pathIdx = 0; c.moving = false; c.browseTgt = null;
}
function exitShop(c) {
  c.state = 'leave'; c.slot = -1;
  const ex = c.dir > 0 ? W + 60 : -60;
  const dx = CUR_LV.doorX - 26;
  c.path = [{ x: dx, y: 500 }, { x: dx, y: rnd(552, 570) }, { x: ex, y: rnd(566, 600) }];
  c.pathIdx = 0;
}
function reindexSlots() {
  let i = 0;
  for (const c of customers) {
    if (c.state === 'toqueue' || c.state === 'queue') c.slot = i++;
  }
}
function stopChance() {
  const fill = clamp(shelfUsed() / Math.max(1, shelfCap()), 0, 1);
  const unl = clamp((unlockedRecipes().length / RECIPES.length - 0.2) / 0.8, 0, 1);
  const rareB = shelfPerfectCount() > 0 ? 0.12 : 0; // 极品上架发光，吸引更多顾客进店
  const trafficB = 0.10 * talentLv('traffic'); // 客流天赋：进店意愿提升
  const signB = 0.04 * talentLv('signBoard'); // 招牌天赋
  const seasonB = isMarketDay() ? 0.08 * talentLv('season') : 0; // 季节活动：集市日更热闹
  const base = shelfUsed() > 0 ? 0.45 : 0.30; // 货架有货时更容易停下
  return clamp(base + 0.20 * fill + 0.12 * unl + rareB + trafficB + signB + seasonB, 0.30, 0.90);
}
function spawnWalker() {
  // 同屏 NPC 顾客上限 5（街上来往+排队+店内+离店全部计入）
  if (customers.length >= MAX_CUSTOMERS_ONSCREEN) return;
  const used = new Set(customers.map(o => o.person));
  let pool = NPC_KEYS.filter(k => !used.has(k));
  if (!pool.length) pool = NPC_KEYS;
  const person = pickOne(pool);
  const dir = Math.random() < 0.5 ? 1 : -1;
  const c = {
    id: ++custSeq, person, h: NPC_DEFS[person].h || NPC_H, dir,
    x: dir > 0 ? -36 : W + 36, y: rnd(562, 604), state: 'street', slot: -1,
    seed: rnd(0, 6), speed: rnd(64, 84), walkDist: rnd(0, 18), walkFrame: 0, moving: true,
    alpha: 1, emoUsed: false, emoT: rnd(1.0, 3.0), stopRolled: false, dead: false,
    type: 'shuriken', lvl: 1, qty: 1, big: false, patience: 0, maxPat: 1, pay: 0,
    path: [], pathIdx: 0, browseTgt: null, pauseT: 0, browseLeft: 0
  };
  customers.push(c);
}
function chooseOrder(c) {
  const poolR = unlockedRecipes();
  const onShelf = poolR.filter(r => cnt(r.id, 1) + cnt(r.id, 2) + cnt(r.id, 3) + cnt(r.id, 4) > 0);
  const rec = (onShelf.length && Math.random() < 0.72) ? pickOne(onShelf) : pickOne(poolR);
  let lvl = 0;
  if (onShelf.indexOf(rec) >= 0) {
    const lvls = [];
    for (let l = 1; l <= 3; l++) if (cnt(rec.id, l) > 0) lvls.push(l);
    if (lvls.length) lvl = pickOne(lvls);
  }
  if (!lvl) { const r = Math.random(); lvl = r < 0.78 ? 1 : (r < 0.96 ? 2 : 3); }
  if (!isUnlocked('merge2')) lvl = 1;
  else if (!isUnlocked('merge3') && lvl > 2) lvl = 2;
  const big = Math.random() < 0.12;
  c.type = rec.id; c.lvl = lvl; c.big = big; c.qty = big ? 2 : 1;
  c.maxPat = (34 + 6 * S.up.pat) * (1 + 0.2 * talentLv('patience')) * (1 + 0.10 * talentLv('tea')) * (big ? 0.85 : 1);
  c.patience = c.maxPat;
  c.pay = Math.round(rec.price * Math.pow(2, lvl - 1) * (1 + 0.08 * (S.day - 1)) * c.qty * (big ? 1.2 : 1));
  sayLine(c, pickOne(['想要' + RMAP[rec.id].name, '有' + RMAP[rec.id].name + '吗', '想买' + RMAP[rec.id].name]), true);
}
function sendToStreet(c) {
  const sy = rnd(564, 600);
  c.state = 'leave';
  c.slot = -1;
  c.path = [{ x: c.x, y: sy }, { x: c.dir > 0 ? W + 60 : -60, y: sy }];
  c.pathIdx = 0;
}
function coinBurst(x, y, n) {
  for (let i = 0; i < n; i++) {
    capPush(coinsFx, { x: x + rnd(-10, 10), y: y + rnd(-8, 8), tx: COIN_PILE.x + rnd(-22, 22), ty: COIN_PILE.y - 28 - rnd(0, 16), t: -i * 0.05, dur: 0.5 + i * 0.03 }, MAX_COINS_FX);
  }
}
function stockPick(type, wantLvl, qty) {
  const order = [];
  for (let l = wantLvl; l <= 4; l++) order.push(l);
  for (let l = wantLvl - 1; l >= 1; l--) order.push(l);
  const take = []; let need = qty;
  for (const l of order) {
    if (need <= 0) break;
    const n = Math.min(need, cnt(type, l));
    if (n > 0) { take.push({ lvl: l, n }); need -= n; }
  }
  return take.length ? take : null;
}
function heroNearHouse() {
  return Math.hypot(hero.x - HOT.house.x, hero.y - HOT.house.y) <= HOT.house.r + 30;
}
function heroAtCounter() {
  const L = CUR_LV;
  return hero.x >= L.inner[0] && hero.x <= L.desk[2] + 30 && hero.y >= L.inner[2] && hero.y <= L.inner[3];
}
function heroCanServe(c) {
  if (c.state === 'cashwait') return hero.x >= CUR_LV.desk[0] - 60 && hero.x <= CUR_LV.inner[1] && hero.y >= CUR_LV.inner[2] && hero.y <= CUR_LV.inner[3];
  return heroAtCounter();
}
function serveCustomer(c) {
  if (!c || (c.state !== 'queue' && c.state !== 'toqueue' && c.state !== 'cashwait')) return;
  // 交易不再检查主角位置：点顾客/头顶需求图标立即成交
  const take = stockPick(c.type, c.lvl, c.qty);
  if (take) {
    let pay = 0, units = 0, same = true;
    const partsTxt = [];
    for (const t of take) {
      S.prod[c.type][t.lvl - 1] -= t.n;
      const baseMul = t.lvl === RARE_LV ? 2 * (1 + 0.25 * talentLv('rarePrice')) : Math.pow(2, t.lvl - 1);
      const marketMul = (1 + 0.04 * talentLv('sellUp')) * (isMarketDay() ? (1 + 0.05 * talentLv('season')) : 1) * ((hasTalent('dailyBonus') && soldToday < 3) ? 1.15 : 1);
      const unit = Math.round(RMAP[c.type].price * baseMul * (1 + 0.08 * (S.day - 1)) * (c.big ? 1.2 : 1) * marketMul);
      pay += unit * t.n; units += t.n;
      if (t.lvl !== c.lvl) same = false;
      partsTxt.push((t.lvl === RARE_LV ? '极品' : t.lvl + '级') + '×' + t.n);
    }
    S.pendingGold += pay; earnToday += pay; soldToday += units; S.sold += units;
    SFX.coin();
    coinBurst(c.x, c.y - 40, Math.min(8, 2 + c.lvl + (c.big ? 2 : 0) + (take.some(t => t.lvl === RARE_LV) ? 2 : 0)));
    // 金币从顾客头顶飞向收银台
    const fcN = Math.min(8, 2 + Math.floor(pay / 32) + (c.big ? 2 : 0));
    for (let i = 0; i < fcN; i++) {
      capPush(flyIcons, { key: 'coin', x: c.x + rnd(-10, 10), y: c.y - (c.h || NPC_H) - 8, tx: COIN_PILE.x + rnd(-16, 16), ty: COIN_PILE.y - 22 - rnd(0, 12), t: -i * 0.05, dur: 0.5 }, MAX_FLY_ICONS);
    }
    floatText(c.x, c.y - (c.h || NPC_H) - 6, '+' + pay + ' 金', '#ffe066', 24, 1.0);
    if (!same) floatText(c.x, c.y - (c.h || NPC_H) - 30, '售出 ' + partsTxt.join(' + '), '#c8ffb4', 17, 1.0);
    const wasBrowser = c.state === 'cashwait';
    showEmo(c, ['heart', 'note']);
    if (wasBrowser) exitShop(c); else sendToStreet(c);
    reindexSlots();
    checkUnlocks();
    save(); refreshHud();
  } else {
    showEmo(c, ['q']);
    SFX.deny();
    c.patience = Math.max(0.8, c.patience - 2.5);
  }
}
function collectCash() {
  if (S.pendingGold <= 0) { if (scene === 'camp') toast('收银台还没有收到金币'); return; }
  const amt = Math.round(S.pendingGold * (1 + 0.05 * talentLv('coinString'))); S.pendingGold = 0; S.gold += amt;
  SFX.cash();
  floatText(COIN_PILE.x, COIN_PILE.y - 58, '+' + amt + ' 金', '#ffe066', 26, 1.2);
  const n = Math.min(16, 5 + Math.floor(amt / 18));
  for (let i = 0; i < n; i++) capPush(flyIcons, { key: 'coin', x: COIN_PILE.x + rnd(-22, 22), y: COIN_PILE.y - 14 - rnd(0, 22), tx: 150 + rnd(-12, 12), ty: 36 + rnd(-6, 6), t: -i * 0.04, dur: 0.62 + i * 0.015 }, MAX_FLY_ICONS);
  const gt = $('goldTxt');
  if (gt) { gt.classList.remove('bump'); void gt.offsetWidth; gt.classList.add('bump'); }
  save(); refreshHud();
}

/* ============================ 门口委托板（每天 3 个，当天有效） ============================ */
function hash01(a, b) {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return x - Math.floor(x);
}
const COMM_CLIENTS = [
  { name: '村民阿吉', npc: 'blue0', line: '老板，今天货备齐没？' },
  { name: '粉衣姑娘', npc: 'pink0', line: '听说你家手艺最实在。' },
  { name: '绿衣少年', npc: 'green0', line: '我娘让我来买把趁手的！' },
  { name: '武士大人', npc: 'samurai0', line: '刀要快，钱不是问题。' },
  { name: '流浪浪人', npc: 'ronin0', line: '路过贵宝地，讨件兵器。' },
  { name: '老农阿伯', npc: 'farmer0', line: '趁手就行，可别糊弄我。' },
  { name: '云游僧', npc: 'monk0', line: '施主，贫僧只要一件。' }
];
const COMM_KINDS = {
  normal: { tag: '普通', cls: '', bubble: '按单交货，现结。' },
  urgent: { tag: '限时急单', cls: 'urgent', bubble: '急用！五刻钟内送到！（5 分钟）' },
  mystery: { tag: '神秘委托', cls: 'mystery', bubble: '别问买主是谁，交付后自然有重谢。' },
  rare: { tag: '极品委托', cls: 'rare', bubble: '只要极品，别的我看不上！' },
  chain: { tag: '连环委托', cls: 'chain', bubble: '先用着，好使我再来一单。' },
  festival: { tag: '节日大单', cls: 'festival', bubble: '祭典要用的，多多益善！' }
};
let commTimer = null;
function commClient(day, i, kind) {
  const base = COMM_CLIENTS[Math.abs(day * 13 + i * 7 + (kind || '').length) % COMM_CLIENTS.length];
  return { name: base.name, npc: base.npc, line: base.line };
}
function genComm(day) {
  const list = [];
  const matPool = day < 5 ? ['iron', 'bone'] : day < 12 ? ['bone', 'blueCrystal'] : day < 20 ? ['blueCrystal', 'fireStone'] : ['fireStone', 'fineIron'];
  const pool = RECIPES.filter(r => recipeUnlocked(r)); // 只出当前能做的装备
  const pick = [];
  for (let i = 0; i < 3 && pool.length; i++) {
    const idx = Math.floor(hash01(day * 17 + i * 13, 3) * pool.length) % pool.length;
    pick.push(pool.splice(idx, 1)[0]);
  }
  pick.forEach((r, i) => {
    // 委托花样：普通 / 限时急单 / 神秘委托 / 极品委托 / 连环委托 / 节日大单
    let kinds = ['normal', 'normal'];
    if (day >= 2) kinds.push('urgent', 'mystery', 'chain');
    if (day >= 3) kinds.push('festival');
    if (day >= 4) kinds.push('rare');
    const kind = kinds[Math.floor(hash01(day * 71 + i * 29, 17) * kinds.length) % kinds.length];
    const hq = hash01(day * 31 + i, 7), hm = hash01(day * 41 + i, 11), hn = hash01(day * 53 + i, 13);
    const mat = matPool[Math.floor(hm * matPool.length) % matPool.length];
    const rewardMul = 1 + 0.10 * talentLv('commReward');
    let qty = 1 + Math.floor(hq * (r.price <= 22 ? 2 : 1.6));
    let matN = 2 + Math.floor(hn * 3), gold = 0, extra = {};
    if (kind === 'urgent') { qty = 1 + Math.floor(hq * 2); gold = Math.round(r.price * qty * 1.75 * rewardMul); extra.expireAt = Date.now() + 300000; }
    else if (kind === 'mystery') { gold = 0; extra.hidden = true; }
    else if (kind === 'rare') { qty = 1 + Math.floor(hq * 2); gold = Math.round(r.price * 2.6 * qty * 1.35 * rewardMul); matN = 3 + Math.floor(hn * 3); extra.rare = true; }
    else if (kind === 'chain') { qty = 1 + Math.floor(hq * 1.6); gold = Math.round(r.price * qty * 0.85 * rewardMul); extra.chainStep = 1; extra.chainTotal = 2; extra.baseQty = qty; }
    else if (kind === 'festival') { qty = 3 + Math.floor(hq * 3); gold = Math.round(r.price * qty * 1.25 * rewardMul); matN = 4 + Math.floor(hn * 2); }
    else { gold = Math.round(r.price * qty * 1.25 * rewardMul); }
    const client = commClient(day, i, kind);
    list.push(Object.assign({ id: day * 100 + i, type: r.id, qty, gold, mat, matN, done: false, kind, client }, extra));
  });
  return { day, list };
}
function normalizeCommItem(o, idx) {
  if (!o.kind) o.kind = 'normal';
  if (!o.client) o.client = commClient(S.day, idx, o.kind);
  return o;
}
function ensureComm() {
  const pool = RECIPES.filter(r => recipeUnlocked(r));
  const bad = !S.comm || S.comm.day !== S.day || !Array.isArray(S.comm.list) || !S.comm.list.length ||
    S.comm.list.some(o => !pool.some(r => r.id === o.type)) ||
    new Set(S.comm.list.map(o => o.type)).size !== S.comm.list.length;
  let changed = false;
  if (bad) { S.comm = genComm(S.day); changed = true; }
  S.comm.list.forEach((o, i) => {
    if (!o.kind || !o.client) changed = true;
    normalizeCommItem(o, i);
  });
  if (changed) save();
  return S.comm;
}
function commExpired(o) { return !!(o.expireAt && Date.now() > o.expireAt); }
function commNeedHave(o) {
  if (o.rare) return S.prod[o.type] ? S.prod[o.type][3] : 0; // 极品委托只要 4 档极品
  return cnt(o.type, 1) + cnt(o.type, 2) + cnt(o.type, 3) + (o.rare === false ? 0 : cnt(o.type, 4));
}
function commHaveTxt(o) { return o.rare ? '货架极品 ' + commNeedHave(o) : '货架 ' + commNeedHave(o); }
function commRewardTxt(o) {
  if (o.kind === 'mystery' && !o.revealed) return '奖励：??? 金（交付后揭晓）+ 随机材料';
  let t = '奖励：' + o.gold + ' 金';
  if (o.kind === 'urgent') t += '（急单 1.75 倍）';
  else if (o.kind === 'rare') t += '（极品委托）';
  else if (o.kind === 'festival') t += '（节日大单）';
  else if (o.kind === 'chain') t += '（连环 ' + o.chainStep + '/' + o.chainTotal + '）';
  else if (o.kind === 'mystery') t += '（已揭晓）';
  return t + ' + ' + MATNAME[o.mat] + ' ×' + o.matN;
}
function drawCommAvatar(cv, npcKey) {
  const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, cv.width, cv.height);
  g.fillStyle = '#f6e7c4'; g.fillRect(0, 0, cv.width, cv.height);
  const im = NPC_IMG[npcKey] || NPC_IMG[Object.keys(NPC_IMG)[0]];
  if (im) {
    const s = Math.min((cv.width - 6) / im.width, (cv.height - 6) / im.height);
    const dw = im.width * s, dh = im.height * s;
    g.drawImage(im, (cv.width - dw) / 2, (cv.height - dh) / 2, dw, dh);
  }
}
function openComm() {
  if (scene !== 'camp' || (modalKind && modalKind !== 'comm')) return;
  closeRecipe();
  const cm = ensureComm();
  openModal('comm', '门口委托板 · 第 ' + S.day + ' 天');
  const body = $('modalBody');
  const sub = document.createElement('div'); sub.className = 'msub';
  sub.textContent = '今日 ' + cm.list.length + ' 个委托，仅当天有效（打烊后刷新）· 交货给金币 + 材料 · 限时急单 5 分钟';
  body.appendChild(sub);
  const list = document.createElement('div'); list.className = 'uList';
  const live = [];
  cm.list.forEach((o, idx) => {
    const r = RMAP[o.type], kinfo = COMM_KINDS[o.kind] || COMM_KINDS.normal;
    const exp = commExpired(o), have = commNeedHave(o);
    const row = document.createElement('div'); row.className = 'urow commRow' + (exp ? ' expired' : '');
    const av = document.createElement('canvas'); av.width = 52; av.height = 52; av.className = 'commAv';
    drawCommAvatar(av, o.client.npc); row.appendChild(av);
    const info = document.createElement('div'); info.className = 'uinfo';
    const bub = document.createElement('div'); bub.className = 'commBubble';
    bub.textContent = (o.client.name || '客人') + '：' + (kinfo.bubble || o.client.line) + (o.done ? '（已完成）' : '');
    const nm = document.createElement('div'); nm.className = 'uname';
    const tag = document.createElement('span'); tag.className = 'commTag ' + kinfo.cls; tag.textContent = kinfo.tag;
    nm.appendChild(tag);
    nm.appendChild(document.createTextNode(' ' + r.name + ' ×' + o.qty + '（' + commHaveTxt(o) + '）'));
    const ds = document.createElement('div'); ds.className = 'udesc';
    ds.textContent = commRewardTxt(o);
    info.appendChild(bub); info.appendChild(nm); info.appendChild(ds);
    if (o.kind === 'urgent' && !o.done) {
      const cd = document.createElement('div'); cd.className = 'commCd'; info.appendChild(cd);
      const tick = () => {
        if (modalKind !== 'comm') return;
        const left = Math.max(0, o.expireAt - Date.now());
        cd.textContent = left > 0 ? '限时剩余 ' + Math.floor(left / 60000) + ':' + String(Math.floor(left % 60000 / 1000)).padStart(2, '0') : '已超时';
        if (left <= 0) { row.classList.add('expired'); btn.disabled = true; btn.textContent = '已超时'; }
      };
      live.push(tick);
    }
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'ubuy';
    if (o.done) { btn.textContent = '已完成'; btn.disabled = true; }
    else if (exp) { btn.textContent = '已超时'; btn.disabled = true; }
    else {
      btn.textContent = have >= o.qty ? (o.chainStep && o.chainStep < o.chainTotal ? '交第' + o.chainStep + '环' : '交货') : '货不够';
      btn.disabled = have < o.qty;
      btn.addEventListener('click', () => deliverComm(idx));
    }
    row.appendChild(info); row.appendChild(btn);
    list.appendChild(row);
  });
  body.appendChild(list);
  if (commTimer) { clearInterval(commTimer); commTimer = null; }
  if (live.length) {
    commTimer = setInterval(() => {
      if (modalKind !== 'comm') { clearInterval(commTimer); commTimer = null; return; }
      for (const fn of live) fn();
    }, 500);
  }
  $('modalFoot').innerHTML = '';
  $('modalFoot').appendChild(bigBtn('关闭', closeModal));
}
function deliverComm(idx) {
  const cm = ensureComm();
  const o = cm.list[idx]; if (!o || o.done) return;
  if (commExpired(o)) { toast('这张急单已经超时了'); SFX.deny(); openComm(); return; }
  const r = RMAP[o.type];
  const have = commNeedHave(o);
  if (have < o.qty) { toast(o.rare ? ('货架上的极品' + r.name + '不够') : ('货架上的' + r.name + '不够')); SFX.deny(); return; }
  let need = o.qty;
  if (o.rare) {
    S.prod[o.type][3] -= need;
  } else {
    for (let l = 1; l <= 4 && need > 0; l++) {
      const take = Math.min(need, S.prod[o.type][l - 1]);
      if (take > 0) { S.prod[o.type][l - 1] -= take; need -= take; }
    }
  }
  const rewardMul = 1 + 0.10 * talentLv('commReward');
  let gold = o.gold, matN = o.matN, mat = o.mat;
  if (o.kind === 'mystery' && !o.revealed) {
    gold = Math.round(r.price * o.qty * (2.0 + hash01(o.id + 3, 9) * 1.6) * rewardMul);
    matN = 2 + Math.floor(hash01(o.id + 7, 5) * 4);
    o.gold = gold; o.matN = matN; o.revealed = true;
  }
  S.gold += gold; earnToday += gold; soldToday += o.qty; S.sold += o.qty;
  S.mats[mat] = (S.mats[mat] || 0) + matN;
  SFX.cash(); SFX.coin();
  for (let i = 0; i < 16; i++) capPush(flyIcons, { key: 'coin', x: CUR_LV.board.x + rnd(-18, 18), y: CUR_LV.board.y - 70 + rnd(-10, 10), tx: 150 + rnd(-14, 14), ty: 36 + rnd(-8, 8), t: -i * 0.045, dur: 0.65 + i * 0.02 }, MAX_FLY_ICONS);
  const gt2 = $('goldTxt'); if (gt2) { gt2.classList.remove('bump'); void gt2.offsetWidth; gt2.classList.add('bump'); }
  if (o.kind === 'chain' && o.chainStep < o.chainTotal) {
    o.chainStep++;
    o.qty = o.baseQty + 1;
    o.gold = Math.round(r.price * o.qty * 1.35 * rewardMul);
    toast('连环委托第 1 环完成：+' + gold + ' 金，' + o.client.name + ' 追加了第 2 环！');
  } else {
    o.done = true;
    toast((o.kind === 'mystery' ? '神秘委托揭晓：+' : '委托完成：+') + gold + ' 金 + ' + MATNAME[mat] + '×' + matN);
  }
  checkUnlocks();
  save(); refreshHud();
  openComm();
}
function drawCommissionBoard() {
  const L = CUR_LV, x = L.board.x, y = L.board.y;
  const cm = ensureComm();
  const pending = cm.list.filter(o => !o.done).length;
  ctx.save();
  ctx.fillStyle = 'rgba(16,10,6,.18)';
  ctx.beginPath(); ctx.ellipse(x, y - 1, 26, 6, 0, 0, TAU); ctx.fill();
  ctx.fillStyle = '#5a3a22'; ctx.fillRect(x - 3, y - 40, 6, 40); ctx.fillRect(x - 24, y - 4, 48, 6);
  rr(x - 27, y - 66, 54, 42, 6); ctx.fillStyle = '#8a5a34'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#3b2412'; ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const o = cm.list[i];
    const px = x - 21 + i * 15, py = y - 60 + (i % 2) * 2;
    const kcol = !o || o.done ? '#b9ab90' : o.kind === 'urgent' ? '#ffd98a' : o.kind === 'rare' ? '#ffe066' : o.kind === 'festival' ? '#ffb890' : o.kind === 'mystery' ? '#d8c8e8' : o.kind === 'chain' ? '#c8e0b8' : '#f3e3c0';
    ctx.fillStyle = kcol; ctx.fillRect(px, py, 12, 16);
    ctx.strokeStyle = 'rgba(90,60,30,.75)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(px + 2, py + 4); ctx.lineTo(px + 10, py + 4); ctx.moveTo(px + 2, py + 8); ctx.lineTo(px + 9, py + 8); ctx.moveTo(px + 2, py + 12); ctx.lineTo(px + 8, py + 12); ctx.stroke();
  }
  if (pending > 0) {
    const bob = Math.sin(time * 3) * 2;
    ctx.beginPath(); ctx.arc(x + 24, y - 68 + bob, 11, 0, TAU); ctx.fillStyle = '#ffd24d'; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#3b2412'; ctx.stroke();
    txt(String(pending), x + 24, y - 67 + bob, 14, '#3b2412', 'center', null);
  }
  ctx.restore();
  tag(x, y - 84, '委托', '#ffe9b0', 'rgba(28,17,9,.8)');
}

/* ============================ 天赋树（网状） ============================ */
let talentView = null;
function talentCount() { return S.talents.length; }
function talentTreeState() { const n = talentCount(); return n >= 11 ? 'talentLush' : n >= 4 ? 'talentSprout' : 'talentWithered'; }
function talentNeighbors(id) {
  const out = [];
  for (const e of TALENT_EDGES) { if (e[0] === id) out.push(e[1]); else if (e[1] === id) out.push(e[0]); }
  return out;
}
function talentNodeOpen(id) { return talentNeighbors(id).some(n => n === '' || talentLv(n) > 0); }
function canBuyNextTalent() {
  if (S.tp <= 0) return false;
  return TALENTS.some(t => talentLv(t.id) < t.max && talentNodeOpen(t.id) && S.tp >= talentCost(t));
}
function openTalent() {
  if (scene !== 'camp' || modalKind) return;
  closeRecipe();
  openModal('talent', '天赋树 · 经营之道');
  const box = document.querySelector('.modal-box'); if (box) box.classList.add('wide');
  renderTalentModal();
}
function talentSubText() {
  const stageTxt = { talentWithered: '干枯（0-3 级）', talentSprout: '发芽（4-10 级）', talentLush: '茂盛（11+ 级）' }[talentTreeState()];
  return '天赋点 ' + S.tp + ' · 已点亮 ' + talentCount() + ' / ' + TALENT_MAX + ' 级 · 树状态：' + stageTxt + ' · 拖动看全图，滚轮/双指缩放（越深越贵）';
}
function renderTalentModal() {
  const body = $('modalBody'); body.innerHTML = '';
  const sub = document.createElement('div'); sub.className = 'msub';
  sub.textContent = talentSubText();
  body.appendChild(sub);
  const wrap = document.createElement('div'); wrap.className = 'talentWrap';
  const view = document.createElement('div'); view.className = 'talentView';
  const cv = document.createElement('canvas'); cv.id = 'talentCv'; cv.width = 880; cv.height = 424;
  view.appendChild(cv);
  const zoom = document.createElement('div'); zoom.className = 'talentZoom';
  const mkZ = (t, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.addEventListener('click', fn); zoom.appendChild(b); };
  view.appendChild(zoom);
  wrap.appendChild(view);
  const info = document.createElement('div'); info.className = 'talentInfo'; info.id = 'talentInfo';
  wrap.appendChild(info);
  body.appendChild(wrap);
  const pop = document.createElement('div'); pop.className = 'talentPop'; pop.id = 'talentPop'; pop.style.display = 'none';
  view.appendChild(pop);
  talentView = { cv, ctx: cv.getContext('2d'), k: 0.6, px: 0, py: 36, sel: null, w: 880, h: 424, pulse: null, pop };
  mkZ('+', () => { hideTalentPop(); talentView.k = Math.min(1.7, talentView.k * 1.18); });
  mkZ('−', () => { hideTalentPop(); talentView.k = Math.max(0.45, talentView.k / 1.18); });
  mkZ('⟳', () => { hideTalentPop(); talentView.k = 0.6; talentView.px = 0; talentView.py = 36; });
  bindTalentView(cv);
  updateTalentInfo();
  $('modalFoot').innerHTML = '';
  $('modalFoot').appendChild(bigBtn('关闭', closeModal));
}
function talentClampPan() {
  const tv = talentView; if (!tv) return;
  const lim = 720;
  tv.px = Math.max(-lim, Math.min(lim, tv.px));
  tv.py = Math.max(-lim, Math.min(lim, tv.py));
}
function bindTalentView(cv) {
  const tv = talentView;
  const pts = new Map();
  let moved = false, sx = 0, sy = 0, px0 = 0, py0 = 0, pinch0 = 0, k0 = 1, cx0 = 0, cy0 = 0;
  const local = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * (tv.w / r.width), y: (e.clientY - r.top) * (tv.h / r.height) }; };
  const hit = (p) => {
    const list = [{ id: '', x: TALENT_ROOT.x, y: TALENT_ROOT.y }].concat(TALENTS);
    for (const n of list) {
      const nx = tv.w / 2 + (n.x + tv.px) * tv.k, ny = tv.h / 2 + (n.y + tv.py + 70) * tv.k;
      if (Math.hypot(p.x - nx, p.y - ny) <= 30 * tv.k + 4) return n.id;
    }
    return null;
  };
  cv.addEventListener('pointerdown', (e) => {
    try { cv.setPointerCapture(e.pointerId); } catch (err) { }
    pts.set(e.pointerId, local(e));
    if (pts.size === 1) { moved = false; sx = e.clientX; sy = e.clientY; px0 = tv.px; py0 = tv.py; cv.classList.add('drag'); }
    else if (pts.size === 2) {
      const a = [...pts.values()]; pinch0 = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); k0 = tv.k;
      const c0 = { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 };
      cx0 = (c0.x - tv.w / 2) / tv.k - tv.px; cy0 = (c0.y - tv.h / 2) / tv.k - tv.py - 70;
    }
  });
  cv.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, local(e));
    if (pts.size === 1) {
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.hypot(dx, dy) > 5) moved = true;
      if (moved) {
        if (tv.pop && tv.pop.style.display !== 'none') { tv.pop.style.display = 'none'; tv.sel = null; updateTalentInfo(); }
        const r = cv.getBoundingClientRect(); const sc = tv.w / r.width;
        tv.px = px0 + dx * sc / tv.k; tv.py = py0 + dy * sc / tv.k;
        talentClampPan();
      }
    } else if (pts.size === 2) {
      moved = true;
      const a = [...pts.values()]; const dist = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y);
      if (pinch0 > 10) {
        const nk = Math.max(0.45, Math.min(1.7, k0 * dist / pinch0));
        const c0 = { x: (a[0].x + a[1].x) / 2, y: (a[0].y + a[1].y) / 2 };
        tv.k = nk; tv.px = (c0.x - tv.w / 2) / tv.k - cx0; tv.py = (c0.y - tv.h / 2) / tv.k - cy0 - 70;
        talentClampPan();
      }
    }
  });
  const up = (e) => {
    if (!pts.has(e.pointerId)) return;
    const p = pts.get(e.pointerId); pts.delete(e.pointerId);
    cv.classList.remove('drag');
    if (pts.size === 0 && !moved) {
      const id = hit(p);
      if (id !== null) { tv.sel = id; showTalentPop(); }
      else { tv.sel = null; hideTalentPop(); }
    }
  };
  cv.addEventListener('pointerup', up);
  cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = local(e);
    const wx = (p.x - tv.w / 2) / tv.k - tv.px, wy = (p.y - tv.h / 2) / tv.k - tv.py - 70;
    tv.k = Math.max(0.45, Math.min(1.7, tv.k * (e.deltaY < 0 ? 1.12 : 0.89)));
    tv.px = (p.x - tv.w / 2) / tv.k - wx; tv.py = (p.y - tv.h / 2) / tv.k - wy - 70;
    talentClampPan();
  }, { passive: false });
}
function hideTalentPop() {
  const tv = talentView; if (!tv || !tv.pop) return;
  tv.pop.style.display = 'none'; tv.pop.innerHTML = ''; tv.sel = null;
  updateTalentInfo();
}
function talentOpenReason(t, lv, open, cost) {
  if (lv >= t.max) return { txt: '已满级', dis: true };
  if (!open) return { txt: '先点亮相邻的上一级节点', dis: true };
  if (S.tp < cost) return { txt: '天赋点不足（需 ' + cost + ' 点）', dis: true };
  return { txt: '确认加点（-' + cost + ' 点）', dis: false };
}
function showTalentPop() {
  const tv = talentView; if (!tv || !tv.pop) return;
  const pop = tv.pop, id = tv.sel;
  if (id === null || id === undefined) { pop.style.display = 'none'; return; }
  pop.innerHTML = '';
  const nm = document.createElement('div'); nm.className = 'tpNm';
  const lvEl = document.createElement('div'); lvEl.className = 'tpLv';
  const ds = document.createElement('div'); ds.className = 'tpDs';
  const xBtn = document.createElement('button'); xBtn.type = 'button'; xBtn.className = 'tpX'; xBtn.textContent = '×';
  xBtn.addEventListener('click', (e) => { e.stopPropagation(); hideTalentPop(); });
  pop.appendChild(xBtn); pop.appendChild(nm); pop.appendChild(lvEl); pop.appendChild(ds);
  let nx = 0, ny = 0;
  if (id === '') {
    nm.textContent = '杂货铺（起点）';
    lvEl.textContent = '经营之道的根';
    ds.textContent = '从这里分出战斗 / 经营 / 后勤三条分支。天赋点由打 Boss、首次通关、累计击杀获得。';
  } else {
    const t = TALENTS.find(x => x.id === id); if (!t) { pop.style.display = 'none'; return; }
    const lv = talentLv(id), open = talentNodeOpen(id), cost = talentCost(t);
    nm.textContent = t.name;
    lvEl.textContent = '等级 ' + lv + ' / ' + t.max + ' · 加点花费 ' + cost + ' 点 · 现有 ' + S.tp + ' 点';
    ds.textContent = t.desc;
    const info = talentOpenReason(t, lv, open, cost);
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'tpBtn';
    btn.textContent = info.txt; btn.disabled = info.dis;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!buyTalent(t)) return;
      showTalentPop();
    });
    pop.appendChild(btn);
    const p = { x: tv.w / 2 + (t.x + tv.px) * tv.k, y: tv.h / 2 + (t.y + tv.py + 70) * tv.k };
    nx = p.x - 118; ny = p.y + 34;
  }
  const pw = 236, ph = pop.offsetHeight || 168;
  nx = Math.max(8, Math.min(tv.w - pw - 8, nx));
  ny = Math.max(6, Math.min(tv.h - ph - 6, ny));
  pop.style.left = nx + 'px'; pop.style.top = ny + 'px';
  pop.style.display = 'block';
  updateTalentInfo();
}
function buyTalent(t) {
  if (!t) return false;
  const cur = talentLv(t.id);
  if (cur >= t.max) return false;
  if (!talentNodeOpen(t.id)) { toast('先点亮相邻的上一级节点'); SFX.deny(); return false; }
  const need = talentCost(t);
  if (S.tp < need) { toast('天赋点不够（需 ' + need + ' 点），去打 Boss 或累计击杀'); SFX.deny(); return false; }
  S.tp -= need; S.talents.push(t.id);
  if (talentView) talentView.pulse = { id: t.id, t: 0, cost: need };
  SFX.talent(); save(); refreshHud();
  toast('点亮天赋：' + t.name + (t.max > 1 ? ' Lv.' + talentLv(t.id) : ''));
  const sub = document.querySelector('#modalBody .msub'); if (sub) sub.textContent = talentSubText();
  if (talentView && t.id === 'caveRun') { /* 进洞次数立即生效：上限读天赋实时值 */ }
  return true;
}
function updateTalentInfo() {
  const tv = talentView, el = $('talentInfo'); if (!tv || !el) return;
  el.innerHTML = '';
  const tx = document.createElement('div'); tx.className = 'tiTxt';
  const nm = document.createElement('div'); nm.className = 'tiNm';
  const ds = document.createElement('div'); ds.className = 'tiDs';
  tx.appendChild(nm); tx.appendChild(ds); el.appendChild(tx);
  nm.textContent = '点节点弹出说明，自己决定加哪条分支';
  ds.textContent = '按弹窗里的「确认加点」才会点亮并立即生效；点亮相邻节点才解锁下一层（越深越贵 1-4 点）';
}
function drawTalentTree(t) {
  const tv = talentView; if (!tv) return;
  const c = tv.ctx, w = tv.w, h = tv.h, k = tv.k;
  c.clearRect(0, 0, w, h);
  c.fillStyle = '#efe2c6'; c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(150,110,60,.10)'; c.lineWidth = 1;
  for (let x = 0; x < w; x += 40) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); }
  for (let y = 0; y < h; y += 40) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  const pos = (wx, wy) => ({ x: w / 2 + (wx + tv.px) * k, y: h / 2 + (wy + tv.py + 70) * k });
  const nodePos = { '': pos(TALENT_ROOT.x, TALENT_ROOT.y) };
  for (const n of TALENTS) nodePos[n.id] = pos(n.x, n.y);
  // 连线：两端都点亮为金色实线，否则灰色虚线
  for (const e of TALENT_EDGES) {
    const a = nodePos[e[0]], b = nodePos[e[1]];
    const lit = (e[0] === '' || talentLv(e[0]) > 0) && talentLv(e[1]) > 0;
    c.save();
    c.lineWidth = (lit ? 4 : 3) * k;
    c.strokeStyle = lit ? '#c9922e' : 'rgba(150,130,100,.55)';
    if (!lit) c.setLineDash([6 * k, 6 * k]);
    c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
    c.restore();
  }
  // 分支标题
  c.textAlign = 'center'; c.textBaseline = 'middle';
  c.font = '900 15px "PingFang SC","Microsoft YaHei",sans-serif';
  const lab = (txt2, x, y, col) => { const p = pos(x, y); c.fillStyle = col; c.fillText(txt2, p.x, p.y); };
  if (tv.pulse) { tv.pulse.t += 1 / 60; if (tv.pulse.t > 0.9) tv.pulse = null; }
  lab('战 斗', 0, -520, 'rgba(160,70,45,.8)');
  lab('经 营', 610, -205, 'rgba(140,90,30,.8)');
  lab('后 勤', -610, -205, 'rgba(70,100,60,.8)');
  const drawNode = (id, name, mark, x, y, lv, max, root) => {
    const p = pos(x, y);
    const lit = root || lv > 0, full = root || lv >= max;
    const open = root || talentNodeOpen(id);
    const can = !full && open && S.tp > 0;
    const R = (root ? 32 : 27) * k;
    const sel = tv.sel === id;
    if (sel) { c.beginPath(); c.arc(p.x, p.y, R + 6 * k, 0, TAU); c.strokeStyle = '#b5432e'; c.lineWidth = 3 * k; c.stroke(); }
    else if (can) {
      const pr = 0.5 + 0.5 * Math.sin(t * 4.2);
      c.beginPath(); c.arc(p.x, p.y, R + (4 + 3 * pr) * k, 0, TAU);
      c.strokeStyle = 'rgba(201,146,46,' + (0.45 + 0.35 * pr) + ')'; c.lineWidth = 2.5 * k; c.stroke();
    }
    c.beginPath(); c.arc(p.x, p.y, R, 0, TAU);
    let fill = '#d8cfbe', stroke = '#a99a82';
    if (root) { fill = '#b5432e'; stroke = '#4a1c0e'; }
    else if (full) { fill = '#f0c250'; stroke = '#7a3a08'; }
    else if (lit) { fill = '#ffe9a8'; stroke = '#a86a1e'; }
    else if (can) { fill = '#fff6dc'; stroke = '#c97a1e'; }
    c.fillStyle = fill; c.fill(); c.lineWidth = 3 * k; c.strokeStyle = stroke; c.stroke();
    c.fillStyle = root ? '#fff3d6' : (lit ? '#4a2408' : '#7d705c');
    c.font = '900 ' + Math.round((root ? 26 : 23) * k) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
    c.fillText(mark, p.x, p.y + 1);
    if (!root && !full) { // 右上角花费角标
      const cst = TALENTS.find(x => x.id === id) ? talentCost(TALENTS.find(x => x.id === id)) : 1;
      const bx = p.x + R * 0.74, by = p.y - R * 0.74;
      c.beginPath(); c.arc(bx, by, 8.5 * k, 0, TAU);
      c.fillStyle = cst >= 3 ? '#b5432e' : (cst === 2 ? '#c97a1e' : '#8a6a48'); c.fill();
      c.font = '900 ' + Math.round(11 * k) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      c.fillStyle = '#fff6dc'; c.fillText(String(cst), bx, by + 1);
    }
    c.font = '800 ' + Math.round(13 * k) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
    c.fillStyle = lit ? '#4a2408' : '#7d705c';
    c.fillText(name, p.x, p.y + R + 14 * k);
    if (!root && max > 1) {
      c.font = '800 ' + Math.round(11 * k) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      c.fillStyle = full ? '#8a4d0c' : '#8a6a48';
      c.fillText(lv + '/' + max, p.x, p.y + R + 28 * k);
    } else if (!root && lv > 0) {
      c.font = '800 ' + Math.round(11 * k) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      c.fillStyle = '#8a4d0c'; c.fillText('已点亮', p.x, p.y + R + 28 * k);
    }
  };
  drawNode('', TALENT_ROOT.name, TALENT_ROOT.mark, TALENT_ROOT.x, TALENT_ROOT.y, 1, 1, true);
  for (const n of TALENTS) drawNode(n.id, n.name, n.mark, n.x, n.y, talentLv(n.id), n.max, false);  if (tv.pulse) {
    const n = TALENTS.find(x => x.id === tv.pulse.id);
    if (n) {
      const p = nodePos[n.id], kk = tv.pulse.t / 0.9;
      c.save();
      c.globalAlpha = Math.max(0, 1 - kk);
      c.strokeStyle = '#ffe066'; c.lineWidth = 7 * (1 - kk * 0.55);
      c.beginPath(); c.arc(p.x, p.y, (26 + 46 * kk) * k, 0, TAU); c.stroke();
      c.strokeStyle = '#fff6c0'; c.lineWidth = 3;
      c.beginPath(); c.arc(p.x, p.y, (20 + 30 * kk) * k, 0, TAU); c.stroke();
      c.font = '900 ' + Math.round(22 * Math.max(0.7, k)) + 'px "PingFang SC","Microsoft YaHei",sans-serif';
      c.fillStyle = '#e04a2a'; c.textAlign = 'center';
      c.fillText('-' + tv.pulse.cost + ' 点', p.x, p.y - (44 + 34 * kk) * k);
      c.restore();
    }
  }

}

/* ============================ 小帮工（经营天赋） ============================ */
let helperT = 0, helperT2 = 0, helperT3 = 0;
const helperAnim = { app: 0, clerk: 0, master: 0 };
const HELPER_DEFS = {
  app: { tid: 'helperApp', label: '学徒', person: 'farmer', face: 1 },
  clerk: { tid: 'helperClerk', label: '伙计', person: 'pink', face: -1 },
  master: { tid: 'helperMaster', label: '掌柜', person: 'monk', face: 1 }
};
function helperPos(k) {
  if (k === 'app') return { x: 622, y: 240 };
  if (k === 'clerk') return { x: CUR_LV.checkout.x + 82, y: CUR_LV.checkout.y + 26 };
  return { x: 700, y: 214 };
}
function autoShelfOne() {
  const ents = pileEntries('forge');
  for (const it of ents) {
    if (cnt(it.type, it.lvl) <= 0 && shelfUsed() >= shelfCap()) continue;
    S.pile[it.type][it.lvl - 1]--;
    pushShelf(it.type, it.lvl);
    const sx = SHELF_X[SHELF_TYPES.indexOf(it.type) % 5];
    capPush(flyIcons, { key: RMAP[it.type].icon, x: 604, y: 214, tx: sx, ty: 412, t: 0, dur: 0.55 }, MAX_FLY_ICONS);
    save(); refreshHud();
    return true;
  }
  return false;
}
function autoForgeLow() {
  const st = ST.forge;
  if (st.busy) return false;
  const cands = RECIPES.filter(r => r.st === 'forge' && recipeUnlocked(r) && canAffordRecipe(r)).sort((a, b) => a.price - b.price);
  const r = cands[0];
  if (!r) return false;
  if (Math.random() >= 0.12 * talentLv('saveMat')) for (const m in r.cost) S.mats[m] -= r.cost[m];
  st.busy = { id: r.id, t: 0, dur: r.time * 1.22 * Math.pow(0.82, S.up.craft) * Math.pow(0.9, talentLv('craftSpd')) * (hasTalent('forgeMaster') ? 0.85 : 1), hitT: 0.24 };
  SFX.craft(); save(); refreshRecipe(); refreshHud();
  floatText(653, 96, '掌柜锻造：' + r.name, '#ffe9a8', 18, 0.9);
  return true;
}
function updateHelpers(dt) {
  for (const k in helperAnim) if (helperAnim[k] > 0) helperAnim[k] = Math.max(0, helperAnim[k] - dt);
  if (talentLv('helperApp')) {
    helperT -= dt;
    if (helperT <= 0) { helperT = 2.4 / (1 + 0.2 * talentLv('helperSpeed')); if (autoShelfOne()) helperAnim.app = 0.5; }
  }
  if (talentLv('helperClerk')) {
    helperT2 -= dt;
    if (helperT2 <= 0) { helperT2 = 1.8 / (1 + 0.2 * talentLv('helperSpeed')); if (S.pendingGold > 0) { collectCash(); helperAnim.clerk = 0.5; } }
  }
  if (talentLv('helperMaster') && !S.night) {
    helperT3 -= dt;
    if (helperT3 <= 0) { helperT3 = 4.5 / (1 + 0.2 * talentLv('helperSpeed')); if (autoForgeLow()) helperAnim.master = 0.5; }
  }
}
function drawHelper(k, t) {
  if (!talentLv(HELPER_DEFS[k].tid)) return;
  const d = HELPER_DEFS[k], p = helperPos(k);
  const im = NPC_IMG[NPC_FRAME_KEYS[d.person][0]];
  if (!im) return;
  const a = helperAnim[k], hop = a > 0 ? Math.abs(Math.sin(a * Math.PI * 4)) * 5 : 0;
  ctx.save(); ctx.fillStyle = 'rgba(16,10,6,.22)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y - 1, 10, 2.4, 0, 0, TAU); ctx.fill(); ctx.restore();
  const dh = 70, dw = dh * CHAR_ASPECT, sk = NPC_SIDE_K[d.person] || 1;
  ctx.save(); ctx.imageSmoothingEnabled = true; ctx.translate(p.x, p.y - hop);
  if (d.face < 0) ctx.scale(-sk, 1); else ctx.scale(sk, 1);
  ctx.drawImage(im, -dw / 2, -dh, dw, dh); ctx.restore();
  tag(p.x, p.y - dh - 10, d.label, '#fff2c8', 'rgba(34,20,10,.82)', 11);
}

/* ============================ 营地更新 ============================ */
let curActKey = '';
function computeAct() {
  if (scene !== 'camp' || modalKind || changing || recipeOpen) return null;
  const list = [];
  const d = h => Math.hypot(hero.x - h.x, (hero.y - 10) - h.y);
  let dd;
  dd = d(HOT.cave); if (dd < HOT.cave.r) list.push({ key: 'cave', label: S.night ? '进山洞' : '山洞·夜晚开放', fn: enterCave, d: dd });
  dd = d(HOT.forge); if (dd < HOT.forge.r) list.push({ key: 'forge', label: '锻造', fn: () => openRecipe('forge'), d: dd });
  dd = d(HOT.talent); if (dd < HOT.talent.r) list.push({ key: 'talent', label: '天赋', fn: openTalent, d: dd });
  dd = d(HOT.stall); if (dd < HOT.stall.r && !shopOpen && !S.night) list.push({ key: 'open', label: '开业', fn: openShop, d: dd });
  dd = d(HOT.house); if (dd < HOT.house.r) list.push({ key: 'house', label: shopOpen ? '打烊' : (S.night ? '睡觉/升级' : '休息'), fn: endDay, d: dd });
  dd = d(HOT.counter); if (dd < HOT.counter.r && S.pendingGold > 0) list.push({ key: 'cash', label: '收钱', fn: collectCash, d: dd });
  dd = d(HOT.comm); if (dd < HOT.comm.r) list.push({ key: 'comm', label: '委托', fn: openComm, d: dd });
  if (!list.length) return null;
  list.sort((a, b) => a.d - b.d);
  return list[0];
}
function hideAct() {
  curActKey = '__hidden';
  const el = $('actBtn'); if (el) el.classList.remove('show');
}
function updateAct() {
  const a = computeAct();
  const key = a ? a.key : '';
  if (key === curActKey) return;
  curActKey = key;
  const el = $('actBtn'); if (!el) return;
  if (a) { el.textContent = a.label; el.classList.add('show'); }
  else el.classList.remove('show');
}
let streetSpawnT = 1.2;
function updateCamp(dt) {
  updateShopFx(dt);
  if (hintHideT > 0) { hintHideT -= dt; if (hintHideT <= 0) { const hb = $('hintBar'); if (hb) hb.classList.remove('show'); } }
  if (hero.jumpT > 0) hero.jumpT = Math.max(0, hero.jumpT - dt);
  if (shelfToastT > 0) shelfToastT -= dt;
  if (changing) {
    changing.t += dt;
    if (changing.t >= changing.dur) {
      const f = changing.floor || 1; changing = null; startCave(f); return;
    }
  } else {
    let ax = joy.dx, ay = joy.dy;
    if (Math.hypot(ax, ay) < 0.12) { ax = 0; ay = 0; }
    if (keys.left) ax -= 1; if (keys.right) ax += 1; if (keys.up) ay -= 1; if (keys.down) ay += 1;
    const al = Math.hypot(ax, ay);
    if (al > 1) { ax /= al; ay /= al; }
    const input = Math.hypot(ax, ay);
    if (input > 0.05 && !modalKind) {
      const spd = 215 * clamp(input, 0, 1);
      const nx = hero.x + ax * spd * dt, ny = hero.y + ay * spd * dt;
      let moved = 0;
      if (!hitBlock(nx, hero.y)) { moved += Math.abs(nx - hero.x); hero.x = nx; }
      if (!hitBlock(hero.x, ny)) { moved += Math.abs(ny - hero.y); hero.y = ny; }
      updateFacing(hero, ax, ay, dt);
      updateWalkFrames(hero, moved);
      hero.moving = moved > 0.01;
    } else {
      hero.moving = false;
      updateFacing(hero, 0, 0, dt);
      updateWalkFrames(hero, 0);
    }
    hero.wasMoving = hero.moving;
  }
  // 锻造炉
  {
    const st = ST.forge;
    if (st.busy) {
      st.busy.t += dt;
      st.busy.hitT -= dt;
      if (st.busy.hitT <= 0 && st.busy.t < st.busy.dur - 0.05) {
        st.busy.hitT = 0.42 * Math.pow(0.9, S.up.craft);
        forgeStrike();
      }
      if (st.busy.t >= st.busy.dur) {
        const id = st.busy.id; st.busy = null;
        const rare = Math.random() < RARE_CHANCE + 0.05 * talentLv('craftQual') + (hasTalent('forgeMaster') ? 0.05 : 0);
        SFX.craftDone();
        if (rare) {
          addPile(id, RARE_LV);
          SFX.cheer(); SFX.rare();
          hero.jumpT = 1.15;
          rareFx = { t: 0 };
          burst(653, 148, ['#fff6c0', '#ffe066', '#ffb347'], 24);
          for (let i = 0; i < 14; i++) capPush(flyIcons, { key: 'coin', x: 653 + rnd(-34, 34), y: 148 + rnd(-12, 8), tx: COIN_PILE.x + rnd(-26, 26), ty: COIN_PILE.y - 26 - rnd(0, 18), t: -i * 0.04, dur: 0.62 + i * 0.02 }, MAX_FLY_ICONS);
          floatText(653, 100, '极品！' + RMAP[id].name, '#ffe066', 27, 1.6);
          floatText(653, 126, '卖价翻倍 ×2', '#fff2b0', 20, 1.5);
        } else {
          addPile(id, 1);
          floatText(653, 92, '做好啦：' + RMAP[id].name, '#c8ffb4', 22, 1.0);
          burst(653, 150, ['#ffb347', '#ff7a3a', '#ffe066'], 12);
        }
        save(); refreshHud();
      }
    }
  }
  if (!modalKind && !changing) {
    updateHelpers(dt);
    // 走近院子成品箱自动抱起
    if (!hero.carry.length) {
      const fp = FIN_POS.forge;
      if (Math.hypot(hero.x - fp.x, hero.y - fp.y) < fp.r && stationPileTotal('forge') > 0) tryPickup();
    }
    // 抱成品走到店铺后墙外侧后路，自动上架
    if (hero.carry.length) {
      if (Math.hypot(hero.x - UPLOAD_POS.x, hero.y - UPLOAD_POS.y) < UPLOAD_POS.r) unloadCarry(dt);
      else carryT = 0;
    }
  }
  if (emo) { emo.t -= dt; if (emo.t <= 0) emo = null; }
  if (speech) { speech.t -= dt; if (speech.t <= 0) speech = null; }
  if (speechCd > 0) speechCd -= dt;
  if (!modalKind && !changing) {
    // 街上一直有人来往（不开业也有人流）
    streetSpawnT -= dt;
    if (streetSpawnT <= 0) {
      if (streetCount() < MAX_CUSTOMERS_ONSCREEN && customers.length < MAX_CUSTOMERS_ONSCREEN) spawnWalker();
      streetSpawnT = rnd(4, 7) * Math.pow(0.85, talentLv('traffic'));
    }
    if (shopOpen) openT += dt;
    for (const c of customers) {
      if (c.state === 'street') {
        c.x += c.dir * c.speed * dt;
        c.walkDist += c.speed * dt; c.moving = true;
        c.emoT -= dt;
        if (c.emoT <= 0) {
          c.emoT = rnd(2.2, 4.5);
          if (!c.emoUsed && c.x > 120 && c.x < 900 && Math.random() < 0.4) showEmo(c, ['note', 'wait', 'q', 'puff']);
          if (c.x > 100 && c.x < 920 && Math.random() < 0.35) sayLine(c, pickOne(STREET_LINES));
        }
        if (shopOpen && !c.stopRolled && c.x > CUR_LV.bld[0] + 20 && c.x < CUR_LV.bld[1] - 20) {
          c.stopRolled = true;
          if (Math.random() < stopChance()) {
            const canQ = queueCount() < 5, canB = indoorCount() < 3;
            if (canB && (!canQ || Math.random() < 0.42)) {
              startBrowse(c);
            } else if (canQ) {
              chooseOrder(c);
              c.state = 'toqueue';
              reindexSlots();
              c.moving = false;
            }
          }
        }
        // 营业中没停下的路人走过店铺就离场，别占着街上名额导致没人进店
        if (shopOpen && c.stopRolled && (c.x > CUR_LV.bld[1] + 60 || c.x < CUR_LV.bld[0] - 60)) { c.dead = true; continue; }
        if (c.x < -60 || c.x > W + 60) c.dead = true;
      } else if (c.state === 'toqueue') {
        if (c.slot < 0) { sendToStreet(c); continue; }
        const sl = SLOTS[Math.min(c.slot, SLOTS.length - 1)];
        const dx = sl.x - c.x, dy = sl.y - c.y, d = Math.hypot(dx, dy);
        if (d > 3) {
          const step = Math.min(d, 96 * dt);
          c.x += dx / d * step; c.y += dy / d * step;
          c.walkDist += step; c.moving = true;
          if (Math.abs(dx) > 1.5) c.dir = dx < 0 ? -1 : 1;
        } else {
          c.x = sl.x; c.y = sl.y; c.state = 'queue'; c.moving = false;
        }
      } else if (c.state === 'queue') {
        if (c.slot < 0) { sendToStreet(c); continue; }
        const sl = SLOTS[Math.min(c.slot, SLOTS.length - 1)];
        if (Math.hypot(c.x - sl.x, c.y - sl.y) > 6) {
          c.state = 'toqueue'; c.moving = false;
        } else {
          c.x = sl.x; c.y = sl.y; c.moving = false;
          c.queueT = (c.queueT || 0) + dt;
          if (c.queueT >= 1.6 * Math.pow(0.8, talentLv('fastCustomer')) && stockPick(c.type, c.lvl, c.qty)) { serveCustomer(c); continue; }
          c.patience -= dt;
          if (c.patience <= 0) {
            showEmo(c, ['puff']); SFX.leave();
            sendToStreet(c); reindexSlots(); continue;
          }
          const frac = c.patience / c.maxPat, age = c.maxPat - c.patience;
          if (!c.emoUsed && age > 3.5 && frac < 0.55) {
            c.waitEmo = (c.waitEmo || 0) + dt;
            if (c.waitEmo > 0.8) { c.waitEmo = 0; showEmo(c, ['anger', 'wait']); }
          }
        }
      } else if (c.state === 'enter') {
        if (stepPath(c, dt, 92)) {
          c.state = 'browse'; c.moving = false;
          c.pauseT = 0.9; c.browseTgt = null;
        }
      } else if (c.state === 'browse') {
        if (c.pauseT > 0) {
          c.pauseT -= dt; c.moving = false;
          if (c.pauseT <= 0) {
            if (c.browseLeft <= 0) goCheckout(c);
          }
        } else {
          if (!c.browseTgt) c.browseTgt = { x: pickOne(BROWSE_X), y: rnd(462, 478) };
          const dx = c.browseTgt.x - c.x, dy = c.browseTgt.y - c.y, d = Math.hypot(dx, dy);
          if (d > 3) {
            const step = Math.min(d, 46 * dt);
            c.x += dx / d * step; c.y += dy / d * step;
            c.walkDist += step; c.moving = true;
            if (Math.abs(dx) > 1.5) c.dir = dx < 0 ? -1 : 1;
          } else {
            c.moving = false; c.browseTgt = null; c.browseLeft--;
            if (c.browseLeft <= 0) goCheckout(c);
            else {
              c.pauseT = rnd(0.8, 1.5);
              if (!emo || emo.t <= 0) emo = { c, text: pickOne(['note', 'q']), t: 1.0, dur: 1.0, seed: rnd(0, 6) };
            }
          }
        }
      } else if (c.state === 'tocash') {
        if (stepPath(c, dt, 92)) { c.state = 'cashwait'; c.moving = false; }
      } else if (c.state === 'cashwait') {
        c.moving = false;
        c.cashT = (c.cashT || 0) + dt;
        if (c.cashT >= 1.4 * Math.pow(0.8, talentLv('fastCustomer')) && stockPick(c.type, c.lvl, c.qty)) { serveCustomer(c); continue; }
        c.patience -= dt;
        if (c.patience <= 0) {
          showEmo(c, ['puff']); SFX.leave();
          exitShop(c); continue;
        }
        const frac = c.patience / c.maxPat, age = c.maxPat - c.patience;
        if (!c.emoUsed && age > 3.5 && frac < 0.55) {
          c.waitEmo = (c.waitEmo || 0) + dt;
          if (c.waitEmo > 0.8) { c.waitEmo = 0; showEmo(c, ['anger', 'wait']); }
        }
      } else if (c.state === 'leave') {
        if (stepPath(c, dt, 104)) { c.dead = true; c.moving = false; }
      }
    }
    for (const c of customers) {
      // 按移动距离轮换三帧：站(0)→左脚大步(1)→右脚大步(2)，所有 NPC 统一
      const stride = Math.max(14, NPC_H * NPC_STRIDE_K);
      const f = c.moving ? NPC_WALK_SEQ[Math.floor(c.walkDist / stride) % NPC_WALK_SEQ.length] : 0;
      c.walkFrame = f;
      if (f !== 0 && f !== c._stepF) {
        pxBurst(c.x + rnd(-5, 5), c.y - 2, ['#d9c7a4', '#bfa87f'], 2, { smin: 8, smax: 28, g: 20, sizeMin: 2, sizeMax: 4, lifeMin: 0.18, lifeMax: 0.32, up: 10 });
      }
      c._stepF = f;
    }
    customers = customers.filter(c => !c.dead);
  }
  updateFx(dt);
  updateAct();
}

/* ============================ 营地绘制 ============================ */
function drawHotGlow(cx, cy, rx, ry, on) {
  if (!on) return;
  const p = 0.5 + 0.5 * Math.sin(time * 4.2);
  // 只留脚下一小圈，不要大片椭圆光晕
  ctx.save();
  ctx.strokeStyle = 'rgba(255,224,120,' + (0.32 + 0.22 * p) + ')';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(cx, cy + 2, 10, 3.5, 0, 0, TAU); ctx.stroke();
  ctx.restore();
  // 靠近时头顶冒出小提示图标
  const d = Math.hypot(hero.x - cx, hero.y - cy);
  if (d < 130 && !modalKind) {
    const a = clamp((130 - d) / 50, 0, 1);
    const yy = cy - 32 + Math.sin(time * 5) * 2.5;
    ctx.save(); ctx.globalAlpha = a;
    ctx.beginPath(); ctx.arc(cx, yy, 11, 0, TAU); ctx.fillStyle = '#fff7e0'; ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#5a3a1e'; ctx.stroke();
    ctx.fillStyle = '#b5432e'; ctx.font = '900 16px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('!', cx, yy + 1);
    ctx.restore();
  }
}
function drawBubbles() {
  for (let i = 0; i < 4; i++) {
    const ph = ((time * 0.5 + i * 0.25) % 1);
    const bx = BUBBLE_CAULDRON.x + Math.sin(ph * 6 + i) * 10;
    const by = BUBBLE_CAULDRON.y - ph * 34;
    ctx.globalAlpha = (1 - ph) * 0.75;
    ctx.fillStyle = i % 2 ? '#ffb347' : '#ffe066'; ctx.beginPath(); ctx.arc(bx, by, 2.5 + ph * 3, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
  }
}
function contTierGoods(total) { return total <= 0 ? 0 : total <= 4 ? 1 : total <= 9 ? 2 : 3; }
function drawContainer(key, x, y, total, showTag) {
  const im = CONT[key]; if (!im) return;
  const h = Math.round(H * 0.095), w = h * im.width / im.height;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.18)';
  ctx.beginPath(); ctx.ellipse(x, y - 3, w * 0.4, 7, 0, 0, TAU); ctx.fill();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(im, x - w / 2, y - h, w, h);
  ctx.restore();
  if (showTag) tag(x, y - h - 10, '×' + total);
}
function drawFinishedPiles() {
  const items = pileEntries('forge');
  const total = items.length;
  const x = CONT_POS.goodsForge.x, y = CONT_POS.goodsForge.y;
  ctx.save(); ctx.fillStyle = 'rgba(20,12,6,.16)';
  ctx.beginPath(); ctx.ellipse(x, y - 1, 38, 8, 0, 0, TAU); ctx.fill(); ctx.restore();
  const show = Math.min(items.length, 30);
  for (let i = 0; i < show; i++) {
    const it = items[i]; const r = RMAP[it.type];
    const layer = Math.floor(i / 5), col = i % 5;
    const jx = Math.sin((i + 1) * 12.9898) * 8, jy = Math.cos((i + 2) * 4.233) * 3;
    const px = x - 30 + col * 14 + (layer % 2) * 6 + jx;
    const py = y - 5 - layer * 9 + jy;
    icon(r.icon, px, py, (it.lvl === RARE_LV ? 21 : 18) - layer * 0.7, 1, Math.sin(i * 7.1) * 0.28);
  }
  if (total > 0) {
    const topY = y - 18 - Math.min(6, Math.ceil(show / 5)) * 9;
    tag(x, topY, '成品 ×' + total, '#ffe9b0', 'rgba(28,17,9,.82)', 14);
  }
  if (Math.hypot(hero.x - x, hero.y - y) < 92) tag(x, y + 16, '抱起来 / 点上架', '#ffe9b0', 'rgba(28,17,9,.78)', 14);
}
function drawStockCols(ents, x0, x1, baseY, colOf) {
  if (!ents.length) return;
  const cols = ents.length;
  const size = cols >= 10 ? 10 : cols >= 8 ? 11 : cols >= 6 ? 13 : cols >= 4 ? 15 : 17;
  const step = Math.max(5, size * 0.44);
  const xs = [];
  for (let i = 0; i < cols; i++) xs.push(cols === 1 ? (x0 + x1) / 2 : x0 + i * (x1 - x0) / (cols - 1));
  ents.forEach((e, i) => {
    const cx = xs[i];
    const layers = Math.min(8, Math.max(1, e.n));
    const b = bounceT[e.type] || 0;
    const bump = b > 0 ? Math.abs(Math.sin(b * Math.PI * 2)) * 5 : 0;
    ctx.save(); ctx.globalAlpha = 0.35; ctx.fillStyle = '#120b05';
    ctx.beginPath(); ctx.ellipse(cx, baseY + 1, size * 0.5, size * 0.16, 0, 0, TAU); ctx.fill(); ctx.restore();
    for (let l = 0; l < layers; l++) {
      const yy = baseY - size * 0.5 - l * step - bump;
      const jx = Math.sin((l + 1) * 3.1 + i) * 1.2;
      icon(RMAP[e.type].icon, cx + jx, yy, size, 1, Math.sin(l * 2.3 + i) * 0.08);
    }
    const topY = baseY - size * 0.5 - (layers - 1) * step - bump;
    if (e.lvl === RARE_LV) { // 极品只加小光点，不要大字
      const gl = 0.55 + 0.45 * Math.sin(time * 5 + i * 1.7);
      const gx = cx + size * 0.35, gy = topY - size * 0.35;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const rg = ctx.createRadialGradient(gx, gy, 0.5, gx, gy, size * 0.7);
      rg.addColorStop(0, 'rgba(255,240,150,' + (0.85 * gl) + ')');
      rg.addColorStop(1, 'rgba(255,190,60,0)');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(gx, gy, size * 0.7, 0, TAU); ctx.fill();
      ctx.restore();
      ctx.beginPath(); ctx.arc(gx, gy, 2.2, 0, TAU); ctx.fillStyle = '#fff6c0'; ctx.fill();
    }
    txt('×' + e.n, cx, baseY + 9, 10, '#ffe9b0', 'center', 'rgba(28,17,9,.82)');
    colOf[e.type + ':' + e.lvl] = { x: cx, y: baseY - 26 };
  });
}
function drawShelfStock() {
  const ents = shelfEntries().slice(0, 10); // 只用店铺货架，不再画两侧长桌
  const colOf = {};
  const x0 = SHELF_X[0] - 10, x1 = SHELF_X[SHELF_X.length - 1] + 10;
  if (ents.length) drawStockCols(ents, x0, x1, SHELF_BASE_Y - 8, colOf);
  for (const s of shelfFx) {
    const r = 12 + s.t * 70;
    ctx.save(); ctx.globalAlpha = Math.max(0, 1 - s.t / 0.75);
    ctx.strokeStyle = s.rare ? '#ffd24d' : '#ffe066'; ctx.lineWidth = s.rare ? 5 : 4;
    const c0 = colOf[s.type + ':' + s.lvl] || { x: x0, y: SHELF_BASE_Y - 30 };
    ctx.beginPath(); ctx.arc(c0.x, c0.y, r, 0, TAU); ctx.stroke();
    if (s.rare) { ctx.globalAlpha *= 0.6; ctx.strokeStyle = '#fff6c0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(c0.x, c0.y, r * 0.62, 0, TAU); ctx.stroke(); }
    ctx.restore();
  }
}
function drawSign() {
  // 屋顶招牌不再写「营业中 / 休息中」，状态看右下角木牌按钮
}
function drawCoinPile(x, y, n, size) {
  const rows = [6, 5, 4, 3, 2, 1];
  let idx = 0;
  for (let r = 0; r < rows.length && idx < n; r++) {
    const cnt = Math.min(rows[r], n - idx);
    for (let i = 0; i < cnt; i++) {
      const off = (i - (cnt - 1) / 2) * size * 0.66;
      const jx = Math.sin((idx + 1) * 12.9898) * size * 0.16;
      const jy = Math.cos((idx + 2) * 4.233) * size * 0.10;
      icon('coin', x + off + jx, y - size * 0.42 - r * size * 0.34 + jy, size * (0.94 + 0.1 * Math.sin(idx * 3.7)), 1, Math.sin(idx * 5.1) * 0.32);
      idx++;
    }
  }
}
function drawCoinCash() {
  const g = S.pendingGold;
  if (g <= 0) return;
  const tier = g < 60 ? 0 : g < 160 ? 1 : g < 400 ? 2 : 3;
  const nMap = [7, 14, 25, 40], sMap = [12, 14, 16, 18];
  const n = nMap[tier], sz = sMap[tier];
  const pileH = sz * (1.1 + Math.min(5, Math.ceil(n / 5)) * 0.34);
  if (tier >= 2) {
    const p = 0.5 + 0.5 * Math.sin(time * 4);
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const rg = ctx.createRadialGradient(COIN_PILE.x, COIN_PILE.y - pileH * 0.5, 2, COIN_PILE.x, COIN_PILE.y - pileH * 0.5, 40 + tier * 10);
    rg.addColorStop(0, 'rgba(255,222,96,' + (0.20 + 0.12 * p) + ')'); rg.addColorStop(1, 'rgba(255,200,60,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(COIN_PILE.x, COIN_PILE.y - pileH * 0.5, 40 + tier * 10, 0, TAU); ctx.fill(); ctx.restore();
  }
  drawCoinPile(COIN_PILE.x, COIN_PILE.y + 2, n, sz);
  const nm = ['小堆', '中堆', '大堆', '金山'][tier];
  tag(COIN_PILE.x, COIN_PILE.y - pileH - 12, '待收 +' + g + ' · ' + nm, '#ffe066', 'rgba(40,22,6,.9)', 14);
}
function drawCraftBars() {
  const st = ST.forge; if (!st.busy) return;
  const r = RMAP[st.busy.id]; const pct = clamp(st.busy.t / st.busy.dur, 0, 1);
  const cx = 653, cy = 122, bw = 64, bh = 9;
  // 铁砧正上方的小绿条：短一点、位置靠上
  rr(cx - bw / 2 - 2, cy - bh / 2 - 2, bw + 4, bh + 4, 6); ctx.fillStyle = 'rgba(24,14,8,.82)'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = '#3b2412'; ctx.stroke();
  const fw = Math.max(4, bw * pct);
  rr(cx - bw / 2, cy - bh / 2, fw, bh, 4); ctx.fillStyle = '#7ee06a'; ctx.fill();
  rr(cx - bw / 2 + 1, cy - bh / 2 + 1, Math.max(2, fw - 2), 3, 2); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fill();
  const hx = cx - bw / 2 + fw;
  ctx.fillStyle = '#eaffe0'; ctx.beginPath(); ctx.arc(hx - 1, cy, 2.8, 0, TAU); ctx.fill();
  icon(r.icon, cx - bw / 2 - 15, cy, 15);
}
function custBubbleTop(c, t) {
  return c.y - (c.h || NPC_H) - 38 + Math.sin(t * 3 + c.seed) * 1.5;
}
function drawBubble(c, t) {
  if (c.state !== 'queue' && c.state !== 'toqueue' && c.state !== 'cashwait') return;
  const bw = 54, bh = 42;
  const bx = c.x, by = custBubbleTop(c, t);
  ctx.save();
  ctx.beginPath(); ctx.moveTo(bx - 8, by + bh - 2); ctx.lineTo(bx, by + bh + 10); ctx.lineTo(bx + 8, by + bh - 2); ctx.closePath();
  ctx.fillStyle = '#fffaf0'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = c.big ? '#e0a020' : '#3b2412'; ctx.lineJoin = 'round'; ctx.stroke();
  rr(bx - bw / 2, by, bw, bh, 12); ctx.fillStyle = '#fffaf0'; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(bx - 6, by + bh - 1); ctx.lineTo(bx + 6, by + bh - 1); ctx.strokeStyle = '#fffaf0'; ctx.lineWidth = 3; ctx.stroke();
  icon(RMAP[c.type].icon, bx, by + bh / 2 + 1, 32);
  if (c.qty > 1) {
    ctx.beginPath(); ctx.arc(bx + bw / 2 - 4, by + 6, 9, 0, TAU); ctx.fillStyle = '#ffd24d'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#3b2412'; ctx.stroke();
    txt('×' + c.qty, bx + bw / 2 - 4, by + 7, 12, '#3b2412', 'center', null);
  }
  const pct = clamp(c.patience / c.maxPat, 0, 1);
  rr(bx - 24, by - 12, 48, 9, 4.5); ctx.fillStyle = 'rgba(30,18,10,.85)'; ctx.fill();
  ctx.beginPath(); ctx.rect(bx - 22, by - 10, 44 * pct, 5);
  ctx.fillStyle = pct > 0.5 ? '#7ee06a' : pct > 0.25 ? '#ffd24d' : '#ff6a5a'; ctx.fill();
  ctx.restore();
}
function drawEmoIcon(kind) {
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  if (kind === 'q') {
    ctx.fillStyle = '#3a1d0a';
    ctx.font = '900 26px ' + FONT;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('？', 0, 1);
    return;
  }
  if (kind === 'heart') {
    ctx.fillStyle = '#e8455a'; ctx.strokeStyle = '#7a1626'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.bezierCurveTo(-14, 0, -11, -12, -1, -5);
    ctx.bezierCurveTo(9, -12, 14, 0, 0, 10);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath(); ctx.ellipse(-5, -4, 2.4, 1.6, -0.5, 0, TAU); ctx.fill();
    return;
  }
  if (kind === 'note') {
    ctx.fillStyle = '#3a1d0a';
    ctx.beginPath(); ctx.ellipse(-5, 8, 5, 3.8, -0.35, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#3a1d0a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-1, 7); ctx.lineTo(-1, -10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-1, -10); ctx.quadraticCurveTo(9, -8, 8, 1); ctx.quadraticCurveTo(6, -4, -1, -4); ctx.closePath();
    ctx.fill();
    return;
  }
  if (kind === 'anger') {
    ctx.strokeStyle = '#e23b2e'; ctx.lineWidth = 3.4;
    for (let k = 0; k < 4; k++) {
      ctx.save(); ctx.rotate(k * Math.PI / 2);
      ctx.beginPath(); ctx.moveTo(1.5, -11); ctx.quadraticCurveTo(1.5, -1.5, 11, -1.5); ctx.stroke();
      ctx.restore();
    }
    return;
  }
  if (kind === 'wait') {
    ctx.strokeStyle = '#4a2c12'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(-9, -10); ctx.lineTo(9, -10); ctx.moveTo(-9, 10); ctx.lineTo(9, 10); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-7, -9); ctx.lineTo(7, -9); ctx.lineTo(0, 0); ctx.closePath();
    ctx.fillStyle = '#ffc94a'; ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-7, 9); ctx.lineTo(7, 9); ctx.lineTo(0, 0); ctx.closePath();
    ctx.fillStyle = '#ffe6a8'; ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffc94a';
    ctx.beginPath(); ctx.arc(0, 2, 2, 0, TAU); ctx.fill();
    return;
  }
  if (kind === 'puff') {
    ctx.fillStyle = '#e6edf2'; ctx.strokeStyle = '#5b6a72'; ctx.lineWidth = 2.2;
    const puff = (x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#e6edf2'; };
    puff(-5, 3, 5.5); puff(2, -1, 6.5); puff(7, 4, 5);
    ctx.fillStyle = '#e6edf2';
    ctx.beginPath(); ctx.arc(1, 4, 6, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#8d9aa3'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-15, 1); ctx.lineTo(-11, 1); ctx.moveTo(-16, 6); ctx.lineTo(-11, 6); ctx.stroke();
    return;
  }
}
function drawSpeech() {
  if (!speech || speech.t <= 0) return;
  const c = speech.c;
  if (!c || c.dead) { speech = null; return; }
  const age = speech.dur - speech.t;
  const a = Math.min(1, age / 0.12, speech.t / 0.3);
  const h = c.h || NPC_H;
  const x = clamp(c.x, 80, W - 80), y = c.y - h - 24 + Math.sin(time * 3 + (c.seed || 0)) * 1.5;
  ctx.save(); ctx.globalAlpha = a;
  ctx.font = '700 14px "PingFang SC","Microsoft YaHei",sans-serif';
  const tw = ctx.measureText(speech.text).width;
  const bw = tw + 16, bh = 24;
  rr(x - bw / 2, y - bh, bw, bh, 7); ctx.fillStyle = '#fff7e4'; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = '#5a3a1e'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - 5, y - 1); ctx.lineTo(x, y + 7); ctx.lineTo(x + 5, y - 1); ctx.closePath(); ctx.fillStyle = '#fff7e4'; ctx.fill();
  ctx.fillStyle = '#4a2a12'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(speech.text, x, y - bh / 2 + 1);
  ctx.restore();
}
function drawEmoji(t) {
  if (!emo || emo.t <= 0) return;
  const c = emo.c;
  if (!c || c.dead) { emo = null; return; }
  const age = emo.dur - emo.t;
  const a = Math.min(1, age / 0.1, emo.t / 0.25);
  const pop = age < 0.16 ? 0.5 + 0.62 * (age / 0.16) : 1.08 - 0.08 * Math.min(1, (age - 0.16) / 0.14);
  const x = c.x, y = custBubbleTop(c, t) - 30 + Math.sin(t * 6 + emo.seed) * 2;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.translate(x, y); ctx.scale(pop, pop);
  ctx.beginPath(); ctx.arc(0, 0, 19, 0, TAU); ctx.fillStyle = '#fffaf0'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#3b2412'; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-5, 17); ctx.lineTo(0, 25); ctx.lineTo(6, 17); ctx.closePath();
  ctx.fillStyle = '#fffaf0'; ctx.fill();
  ctx.beginPath(); ctx.moveTo(-5, 18); ctx.lineTo(4, 18); ctx.strokeStyle = '#fffaf0'; ctx.lineWidth = 4; ctx.stroke();
  ctx.save(); ctx.translate(0, 0);
  drawEmoIcon(emo.text);
  ctx.restore();
  ctx.restore();
}
function drawCustomer(c, t) {
  const h = NPC_H; // NPC 与主角同高 96px，按原比例绘制不拉伸
  const alpha = c.alpha === undefined ? 1 : c.alpha;
  // 脚底只用淡深色小椭圆，贴合脚底（不要白影/大影）
  ctx.save();
  ctx.fillStyle = 'rgba(16,10,6,.20)';
  ctx.beginPath(); ctx.ellipse(c.x, c.y - 1, h * 0.17, h * 0.036, 0, 0, TAU); ctx.fill();
  ctx.restore();
  // 排队/逛货架/等结账站定时用背面图；走路时侧面三帧按步幅轮换
  const useBack = !c.moving && (c.state === 'queue' || c.state === 'toqueue' || c.state === 'browse' || c.state === 'cashwait');
  let frame = 0, mirror = c.dir < 0, im = null;
  const fkeys = NPC_FRAME_KEYS[c.person];
  if (useBack) {
    im = NPC_IMG[NPC_BACK_KEYS[c.person]];
    mirror = false;
  } else {
    if (c.moving) {
      const stride = Math.max(14, h * NPC_STRIDE_K);
      frame = (c.walkFrame !== undefined) ? c.walkFrame : NPC_WALK_SEQ[Math.floor(c.walkDist / stride) % NPC_WALK_SEQ.length];
    }
    im = fkeys ? NPC_IMG[fkeys[frame]] : null;
  }
  if (im) {
    // 等比例绘制：宽度只由原图宽高比推出，绝不拉伸压扁；底边中心=脚底锚点
    const dh = h, dw = dh * CHAR_ASPECT; // 统一 160x200 帧：宽=高×0.8，脚底中心锚点
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    if (alpha !== 1) ctx.globalAlpha = alpha;
    ctx.translate(c.x, c.y);
    const sk = useBack ? 1 : (NPC_SIDE_K[c.person] || 1);
    if (mirror) ctx.scale(-sk, 1); else if (sk !== 1) ctx.scale(sk, 1);
    ctx.drawImage(im, -dw / 2, -dh, dw, dh);
    ctx.restore();
  }
  if (c.state === 'queue' || c.state === 'toqueue' || c.state === 'cashwait') drawBubble(c, t);
  if (emo && emo.c === c) drawEmoji(t);
}
function drawCampHero(t) {
  if (changing) {
    const k = clamp(changing.t / changing.dur, 0, 1);
    const outfit = k > 0.42 ? 'combat' : 'shop';
    ctx.save();
    ctx.globalAlpha = 0.25 + 0.3 * Math.abs(Math.sin(t * 26));
    ctx.fillStyle = '#fff2b0';
    ctx.beginPath(); ctx.ellipse(hero.x, hero.y - 42, 40 + 8 * Math.sin(t * 20), 54, 0, 0, TAU); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = 0.8;
    ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(hero.x, hero.y - 42, 36 + 22 * Math.sin(k * Math.PI), 0, TAU); ctx.stroke();
    ctx.restore();
    drawHeroEntity(hero.x, hero.y, 'down', outfit, 0, false, t, { spin: changing.t * 22 });
    return;
  }
  const carry = hero.carry.length > 0 && hero.outfit === 'shop';
  if (hero.jumpT > 0) {
    // 做出极品：主角高兴地连跳两下，身边飘音符和金星
    const k = clamp(1 - hero.jumpT / 1.15, 0, 1);
    const hop = Math.abs(Math.sin(k * Math.PI * 2)) * 30;
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const a = k * 7 + i * 1.05;
      const sx = hero.x + Math.cos(a) * (30 + i * 3), sy = hero.y - 86 - hop - Math.abs(Math.sin(a)) * 18 - i * 3;
      ctx.globalAlpha = Math.max(0, 1 - k);
      txt(i % 2 ? '♪' : '✦', sx, sy, i % 2 ? 20 : 17, i % 2 ? '#fff2b0' : '#ffe066', 'center', 'rgba(60,30,8,.88)');
    }
    ctx.restore();
    drawHeroEntity(hero.x, hero.y - hop, hero.facing, hero.outfit, 0, false, t, { carry, carryCount: hero.carry.length, items: hero.carry });
    return;
  }
  drawHeroEntity(hero.x, hero.y, hero.facing, hero.outfit, hero.walkFrame, hero.moving, t, { carry, carryCount: hero.carry.length, items: hero.carry });
}
function heroInShop() {
  const r = CUR_LV.inner;
  return hero.x >= r[0] && hero.x <= r[1] && hero.y >= r[2] && hero.y <= r[3];
}
function drawShopCutaway() {
  // 走进店铺不再显示任何虚拟方框 / 遮罩
}
function forgeStrike() {
  SFX.hammer();
  forgeFlash = 0.13;
  const n = 9 + Math.floor(Math.random() * 4);
  for (let i = 0; i < n; i++) {
    const ang = -Math.PI / 2 + rnd(-1.45, 1.45);
    const sp = rnd(95, 250);
    forgeSparks.push({
      x: 655 + rnd(-9, 9), y: 150 + rnd(-3, 2),
      vx: Math.cos(ang) * sp + rnd(-30, 30), vy: Math.sin(ang) * sp - 20,
      g: 660, t: 0, max: rnd(0.28, 0.55), size: rnd(1.3, 2.5), hot: Math.random()
    });
  }
  for (let i = 0; i < 3; i++) forgeSparks.push({ x: 655 + rnd(-12, 12), y: 150, vx: rnd(-36, 36), vy: rnd(-100, -40), g: 110, t: 0, max: rnd(0.45, 0.85), size: rnd(1.0, 1.8), hot: 0.1 });
  if (forgeSparks.length > 90) forgeSparks.splice(0, forgeSparks.length - 90);
}
function drawForgeFx() {
  ctx.save();
  ctx.lineCap = 'round';
  for (const p of forgeSparks) {
    const k = clamp(p.t / p.max, 0, 1), life = 1 - k;
    const sp = Math.hypot(p.vx, p.vy);
    const tl = Math.min(0.07, 0.02 + sp * 0.00019); // 拖尾长度跟速度走
    const tx = p.x - p.vx * tl, ty = p.y - p.vy * tl;
    const tailA = Math.pow(life, 1.0) * 0.88;
    const grad = ctx.createLinearGradient(p.x, p.y, tx, ty);
    grad.addColorStop(0, 'rgba(255,' + Math.round(190 + 50 * p.hot) + ',' + Math.round(80 + 90 * p.hot) + ',' + tailA + ')');
    grad.addColorStop(0.45, 'rgba(255,' + Math.round(130 + 40 * p.hot) + ',32,' + (tailA * 0.6) + ')');
    grad.addColorStop(1, 'rgba(190,52,8,0)');
    ctx.strokeStyle = grad; ctx.lineWidth = Math.max(0.8, p.size * (0.5 + 0.6 * life));
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(tx, ty); ctx.stroke();
    ctx.globalAlpha = Math.min(1, life * 1.7);
    ctx.fillStyle = k < 0.18 ? '#fff6c8' : (k < 0.5 ? '#ffd24d' : '#ff8a2a');
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * life), 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
  if (forgeFlash > 0) {
    const a = forgeFlash / 0.13;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    const rg = ctx.createRadialGradient(653, 149, 0, 653, 149, 40);
    rg.addColorStop(0, 'rgba(255,240,190,' + (0.62 * a) + ')');
    rg.addColorStop(0.45, 'rgba(255,160,50,' + (0.34 * a) + ')');
    rg.addColorStop(1, 'rgba(255,120,30,0)');
    ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(653, 149, 40, 0, TAU); ctx.fill();
    ctx.restore();
  }
  if (rareFx) {
    const k = rareFx.t / 1.15;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = Math.max(0, 1 - k) * 0.95;
    ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 5 * (1 - k * 0.6);
    ctx.beginPath(); ctx.arc(653, 148, 14 + 74 * k, 0, TAU); ctx.stroke();
    ctx.globalAlpha *= 0.7; ctx.strokeStyle = '#fff6c0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(653, 148, 8 + 46 * k, 0, TAU); ctx.stroke();
    for (let i = 0; i < 8; i++) {
      const a = k * 5 + i * TAU / 8;
      const rr2 = 20 + 60 * k;
      ctx.globalAlpha = Math.max(0, 1 - k);
      ctx.fillStyle = i % 2 ? '#fff6c0' : '#ffd24d';
      ctx.beginPath(); ctx.arc(653 + Math.cos(a) * rr2, 148 + Math.sin(a) * rr2 * 0.62, 3.2 * (1 - k * 0.5), 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
}
function drawCamp() {
  if (campBgCv) ctx.drawImage(campBgCv, 0, 0);
  else {
    const g = IMG.camp;
    if (g) ctx.drawImage(g, 0, 0, W, H);
    else { ctx.fillStyle = '#79a53d'; ctx.fillRect(0, 0, W, H); }
  }
  drawShopFxBack();
  drawShopCutaway();
  drawCommissionBoard();
  drawShelfStock();
  drawFinishedPiles();
  drawCoinCash();
  drawSign();
  drawBubbles();
  drawHotGlow(540, 168, 54, 14, hotOn('forge'));
  drawHotGlow(TALENT_TREE.x, TALENT_TREE.y, 36, 10, canBuyNextTalent());
  drawHotGlow(COIN_PILE.x, COIN_PILE.y - 4, 38, 10, S.pendingGold > 0);
  drawCraftBars();
  const acts = [];
  for (const c of customers) acts.push({ y: c.y, fn: () => drawCustomer(c, time) });
  for (const k in HELPER_DEFS) if (talentLv(HELPER_DEFS[k].tid)) { const hp = helperPos(k); acts.push({ y: hp.y, fn: () => drawHelper(k, time) }); }
  acts.push({ y: hero.y, fn: () => drawCampHero(time) });
  acts.sort((a, b) => a.y - b.y);
  for (const a of acts) a.fn();
  drawSpeech();
  drawFx();
  drawForgeFx();
  drawFlyIcons();
  drawShopFxFront();
  drawJoystick(false);
}

/* ============================ 山洞战斗（肉鸽简化版） ============================ */
const FLOORS = [
  { id: 1, name: '浅洞', desc: '掉落：铁片（小兵 / 老鼠 / 史莱姆）', hpMul: 1.0, dmgMul: 1.0, spdMul: 1.0,
    pool: ['grunt', 'mouse', 'slime'], drops: [['iron', 1.0]], normalCap: 22,
    boss: { name: '食人花王', skill: 'dash', key: 'boss-charger', tk: 'f1', tint: '#ff8a6a', h: 145, hp: 680, dmg: 12, r: 28, colors: ['#ff8a6a', '#9ad06a', '#5a8a3a', '#ffe9a0'] }, bossLoot: { iron: 6 } },
  { id: 2, name: '深洞', desc: '掉落：兽骨（老鼠 / 史莱姆 / 红蛛）', hpMul: 1.36, dmgMul: 1.22, spdMul: 1.02,
    pool: ['mouse', 'slime', 'rusher'], drops: [['bone', 1.0]], normalCap: 22,
    boss: { name: '独眼蛛后', skill: 'summon', key: 'boss-orb', tk: 'f2', tint: '#8fd0ff', h: 145, hp: 1020, dmg: 14, r: 29, colors: ['#8fd0ff', '#cfe6ff', '#3a6a9a', '#ffffff'] }, bossLoot: { bone: 6 } },
  { id: 3, name: '蓝晶洞', desc: '掉落：蓝水晶（小兵 / 红蛛 / 咒罐）', hpMul: 1.72, dmgMul: 1.44, spdMul: 1.04,
    pool: ['grunt', 'rusher', 'caster'], drops: [['blueCrystal', 1.0]], normalCap: 22,
    boss: { name: '毒沼蛤王', skill: 'poison', key: 'boss', tk: 'f3', tint: '#9ae06a', h: 145, hp: 1360, dmg: 16, r: 30, colors: ['#9ae06a', '#3fa84a', '#d6ff9a', '#2a5a32'] }, bossLoot: { blueCrystal: 6 } },
  { id: 4, name: '铁匠洞', desc: '掉落：精铁（红蛛 / 青蟹 / 石魔）', hpMul: 2.08, dmgMul: 1.66, spdMul: 1.06,
    pool: ['rusher', 'sprinter', 'brute'], drops: [['fineIron', 1.0]], normalCap: 22,
    boss: { name: '千机弩兽', skill: 'barrage', key: 'boss-orb', tk: 'f4', tint: '#ffd24d', h: 145, hp: 1700, dmg: 19, r: 31, colors: ['#ffd24d', '#ff9a3a', '#8a5a1a', '#fff2b0'] }, bossLoot: { fineIron: 6 } },
  { id: 5, name: '火岩洞', desc: '掉落：火焰石（咒罐 / 青蟹 / 赤眼）', hpMul: 2.44, dmgMul: 1.88, spdMul: 1.08,
    pool: ['caster', 'sprinter', 'elite'], drops: [['fireStone', 1.0]], normalCap: 22,
    boss: { name: '冰霜雪女', skill: 'freeze', key: 'boss', tk: 'f5', tint: '#c8f0ff', h: 145, hp: 2040, dmg: 21, r: 32, colors: ['#c8f0ff', '#8ad8ff', '#4a8ac8', '#ffffff'] }, bossLoot: { fireStone: 6 } },
  { id: 6, name: '寒冰洞', desc: '掉落：寒冰石（小兵 / 咒罐 / 赤眼）', hpMul: 2.80, dmgMul: 2.10, spdMul: 1.10,
    pool: ['grunt', 'caster', 'elite'], drops: [['iceStone', 1.0]], normalCap: 22,
    boss: { name: '雷角兽', skill: 'chain', key: 'boss-charger', tk: 'f6', tint: '#ffe066', h: 145, hp: 2380, dmg: 23, r: 33, colors: ['#ffe066', '#fff6c8', '#8a6a1a', '#ffb347'] }, bossLoot: { iceStone: 6 } },
  { id: 7, name: '雷穴', desc: '掉落：雷电石（青蟹 / 红蛛 / 赤眼）', hpMul: 3.16, dmgMul: 2.32, spdMul: 1.12,
    pool: ['sprinter', 'rusher', 'elite'], drops: [['thunderStone', 1.0]], normalCap: 22,
    boss: { name: '影分身忍者', skill: 'clone', key: 'boss', tk: 'f7', tint: '#a07aff', h: 145, hp: 2720, dmg: 25, r: 34, colors: ['#a07aff', '#5a3a9a', '#d6b8ff', '#2a1a4a'] }, bossLoot: { thunderStone: 6 } },
  { id: 8, name: '暗影洞', desc: '掉落：暗影石（老鼠 / 咒罐 / 石魔）', hpMul: 3.52, dmgMul: 2.54, spdMul: 1.14,
    pool: ['mouse', 'caster', 'brute'], drops: [['shadowStone', 1.0]], normalCap: 22,
    boss: { name: '炎墙鬼', skill: 'wall', key: 'boss-charger', tk: 'f8', tint: '#ff7a3a', h: 145, hp: 3060, dmg: 27, r: 35, colors: ['#ff7a3a', '#ffd24d', '#b0301a', '#fff0a0'] }, bossLoot: { shadowStone: 6 } },
  { id: 9, name: '龙骨洞', desc: '掉落：龙骨（石魔 / 赤眼 / 青蟹）', hpMul: 3.88, dmgMul: 2.76, spdMul: 1.16,
    pool: ['brute', 'elite', 'sprinter'], drops: [['dragonBone', 1.0]], normalCap: 22,
    boss: { name: '血蝠王', skill: 'leech', key: 'boss-orb', tk: 'f9', tint: '#ff5a7a', h: 145, hp: 3400, dmg: 30, r: 36, colors: ['#ff5a7a', '#8a1a3a', '#ffb0c0', '#ffe0e8'] }, bossLoot: { dragonBone: 6 } },
  { id: 10, name: '星辰洞', desc: '掉落：星辰石（赤眼 / 石魔 / 咒罐）', hpMul: 4.24, dmgMul: 2.98, spdMul: 1.18,
    pool: ['elite', 'brute', 'caster'], drops: [['starStone', 1.0]], normalCap: 22,
    boss: { name: '星辰魔君', skill: 'ult', key: 'boss', tk: 'f10', tint: '#d0a0ff', h: 145, hp: 3740, dmg: 32, r: 38, colors: ['#d0a0ff', '#6ac8ff', '#fff2b0', '#3a2a7a'] }, bossLoot: { starStone: 6 } }
];
// 小怪：sheet=Ninja Adventure 行走图（4 方向×4 帧），mon=单图（可爱史莱姆），mh=显示高度（主角 96px 的 58%-81%）
const EK = {
  grunt:    { hp: 30,  spd: 74,  dmg: 7,  r: 12, mh: 42, sheet: 'grunt',    cols: ['#7fb4d8', '#cfe6f5', '#3f6a8a', '#ffffff', '#ff5a4a'] },
  mouse:    { hp: 16,  spd: 128, dmg: 5,  r: 10, mh: 38, sheet: 'mouse',    cols: ['#b98a5a', '#e8c89a', '#6a4a2a', '#fff0d0', '#ff5a4a'] },
  slime:    { hp: 26,  spd: 58,  dmg: 6,  r: 12, mh: 40, sheet: 'slime',    cols: ['#7fe07a', '#c8ffb0', '#2f7a3a', '#f0ffe0', '#ff5a4a'] },
  rusher:   { hp: 30,  spd: 112, dmg: 8,  r: 11, mh: 42, sheet: 'rusher',   cols: ['#e05a4a', '#8a2a2a', '#5a8a4a', '#ffd0b0', '#ffe066'] },
  sprinter: { hp: 32,  spd: 142, dmg: 8,  r: 11, mh: 40, sheet: 'sprinter', cols: ['#6fd0c8', '#c8f5f0', '#3a7a8a', '#ffffff', '#ff6a5a'] },
  caster:   { hp: 42,  spd: 62,  dmg: 10, r: 12, mh: 44, sheet: 'caster',   cols: ['#e05a6a', '#ffb0a0', '#8a2a3a', '#ffe066', '#ff4a4a'] },
  brute:    { hp: 110, spd: 50,  dmg: 13, r: 15, mh: 46, sheet: 'brute',    cols: ['#d04a3a', '#ff9a6a', '#7a2a1a', '#ffd24d', '#fff0c0'] },
  elite:    { hp: 78,  spd: 88,  dmg: 12, r: 14, mh: 46, sheet: 'elite',    cols: ['#e04a5a', '#ffb0b0', '#8a1a2a', '#ffe066', '#ffffff'] }
};
// 每波结束三选一的流派强化（本趟洞内生效，出洞清空，无局外成长）
const AUGS = [
  { id: 'atk',   icon: '⚔', name: '攻击强化',   desc: '手里剑伤害 +25%', max: 8 },
  { id: 'rate',  icon: '⚡', name: '疾风攻速',   desc: '攻击间隔 -12%', max: 6 },
  { id: 'multi', icon: '✹', name: '多重弹射', desc: '手里剑 +1 枚；命中后 30%/层 弹射到附近敌人', max: 3 },
  { id: 'boom',  icon: '✸', name: '爆炸符',     desc: '命中引发爆炸，范围伤害', max: 3 },
  { id: 'heal',  icon: '♥', name: '疗伤术',     desc: '立刻回复 30 生命，生命上限 +15', max: 5 },
  { id: 'move',  icon: '➤', name: '轻身步法',   desc: '移动速度 +10%', max: 5 },
  { id: 'crit',  icon: '✦', name: '会心一击',   desc: '暴击率 +12%，暴击伤害 +25%', max: 6 },
  { id: 'frost', icon: '❄', name: '冰霜符',     desc: '命中冰冻减速敌人 1.2 秒', max: 3 },
  { id: 'thunder', icon: '雷', name: '雷电符',   desc: '命中 25% 触发连锁闪电，波及 2 个敌人', max: 3 },
  { id: 'lifesteal', icon: '血', name: '吸血术', desc: '造成伤害的 8% 回复生命', max: 3 },
  { id: 'clone', icon: '影', name: '影分身',     desc: '每次攻击额外投 1 枚 60% 伤害的影分身手里剑', max: 2 },
  { id: 'harvest', icon: '材', name: '满载',     desc: '本趟材料产出 +50%', max: 2 },
  { id: 'chestUp', icon: '箱', name: '寻宝',     desc: '怪物掉宝箱概率 +6%/级', max: 3 },
  { id: 'heartUp', icon: '心', name: '回春',     desc: '爱心掉落 +6%/级，爱心回血 +6', max: 3 },
  { id: 'qi',    icon: '刀', name: '刀气',     desc: '忍刀挥砍时放出一道穿透刀气（50% 伤害，飞得远）', max: 3 },
  { id: 'reach', icon: '斩', name: '横扫',     desc: '忍刀挥砍范围 +22%/级', max: 3 },
  { id: 'pierce', icon: '穿', name: '穿透',    desc: '苦无穿透 +1 个敌人，暴击率 +4%/级', max: 3 }
];
const run = { dmg: 1, rate: 1, mult: 1, boom: 0, crit: 0.05, critDmg: 2, spd: 1, frost: 0, hpAdd: 0, taken: {}, thunder: 0, lifesteal: 0, clone: 0, harvest: 0, chestUp: 0, heartUp: 0, bounce: 0, qi: 0, reach: 0, pierce: 0, weapon: null };
function runReset() { run.dmg = 1; run.rate = 1; run.mult = 1; run.boom = 0; run.crit = 0.05; run.critDmg = 2; run.spd = 1; run.frost = 0; run.hpAdd = 0; run.taken = {}; run.thunder = 0; run.lifesteal = 0; run.clone = 0; run.harvest = 0; run.chestUp = 0; run.heartUp = 0; run.bounce = 0; run.qi = 0; run.reach = 0; run.pierce = 0; run.weapon = null; }
function augDesc(a) { const n = run.taken[a.id] || 0; return a.desc + (n ? '（已选 ' + n + ' 层）' : ''); }
function applyAug(a) {
  run.taken[a.id] = (run.taken[a.id] || 0) + 1;
  if (a.id === 'atk') run.dmg += 0.25;
  else if (a.id === 'rate') run.rate *= 0.88;
  else if (a.id === 'multi') { run.mult += 1; run.bounce += 0.30; }
  else if (a.id === 'qi') run.qi += 1;
  else if (a.id === 'reach') run.reach += 1;
  else if (a.id === 'pierce') { run.pierce += 1; run.crit += 0.04; }
  else if (a.id === 'boom') run.boom += 1;
  else if (a.id === 'heal') { run.hpAdd += 15; cave.player.maxhp += 15; cave.player.hp = Math.min(cave.player.maxhp, cave.player.hp + 30); }
  else if (a.id === 'move') run.spd += 0.10;
  else if (a.id === 'crit') { run.crit += 0.12; run.critDmg += 0.25; }
  else if (a.id === 'frost') run.frost += 1;
  else if (a.id === 'thunder') run.thunder += 1;
  else if (a.id === 'lifesteal') run.lifesteal += 1;
  else if (a.id === 'clone') run.clone += 1;
  else if (a.id === 'harvest') run.harvest += 1;
  else if (a.id === 'chestUp') run.chestUp += 1;
  else if (a.id === 'heartUp') { run.heartUp += 1; cave.player.maxhp += 6; cave.player.hp = Math.min(cave.player.maxhp, cave.player.hp + 12); }
  refreshAugHud(); refreshCaveHud();
}
function refreshAugHud() {
  const el = $('augBar'); if (!el) return;
  const parts = [];
  for (const a of AUGS) { const n = run.taken[a.id] || 0; if (n) parts.push(a.icon + '×' + n); }
  const w = WEAPONS[run.weapon];
  const head = w ? '武器：' + w.name : '未选武器';
  el.textContent = parts.length ? head + ' · 本趟强化：' + parts.join('  ') : head;
  el.style.display = 'block';
}
/* ---------- 进洞武器 3 选 1：手里剑（远程）/ 忍刀（近战）/ 苦无（穿透） ---------- */
const WEAPONS = {
  shuriken: { id: 'shuriken', name: '手里剑', icon: 'shuriken', kind: '远程 · 均衡', desc: '自动投掷手里剑，射程远。强化多出：多重弹射、影分身、爆炸、雷电、冰冻', dmg: '单发 14', cd: '0.50 秒/发' },
  blade:    { id: 'blade',    name: '忍刀',   icon: 'katana',   kind: '近战 · 高伤', desc: '扇形挥砍，一次扫中面前一片敌人。强化多出：刀气、横扫、吸血、会心', dmg: '单砍 24', cd: '0.62 秒/刀' },
  kunai:    { id: 'kunai',    name: '苦无',   icon: 'kunai',    kind: '穿透 · 暴击', desc: '直线飞刀，可穿透 2 个敌人。强化多出：穿透、暴击、雷电、冰冻', dmg: '单发 12（暴击高）', cd: '0.44 秒/发' }
};
const AUG_TAGS = {
  shuriken: ['multi', 'clone', 'boom', 'thunder', 'frost', 'rate', 'atk'],
  blade: ['qi', 'reach', 'lifesteal', 'atk', 'rate', 'crit', 'heal', 'move'],
  kunai: ['pierce', 'crit', 'atk', 'rate', 'frost', 'thunder', 'move']
};
const AUG_PROD = ['harvest', 'chestUp', 'heartUp'];
function augPoolForWeapon(w) {
  const avail = AUGS.filter(a => (run.taken[a.id] || 0) < a.max);
  const tags = AUG_TAGS[w] || AUG_TAGS.shuriken;
  const wpool = avail.filter(a => tags.includes(a.id));
  const ppool = avail.filter(a => AUG_PROD.includes(a.id) || a.id === 'heal' || a.id === 'move');
  return { avail, wpool, ppool };
}
function pickAugForWeapon() {
  const p = augPoolForWeapon(run.weapon || 'shuriken');
  const src = p.wpool.length ? p.wpool : p.avail;
  return src.length ? src[Math.floor(Math.random() * src.length)] : null;
}
function openWeaponModal() {
  if (scene !== 'cave') return;
  openModal('weapon', '山洞 · 选一把武器');
  const body = $('modalBody');
  const sub = document.createElement('div'); sub.className = 'msub';
  sub.textContent = '本趟山洞只用这一把武器；清房后的三选一强化会优先给这把武器匹配的流派';
  body.appendChild(sub);
  const row = document.createElement('div'); row.className = 'augRow';
  ['shuriken', 'blade', 'kunai'].forEach(id => {
    const w = WEAPONS[id];
    const card = document.createElement('button'); card.type = 'button'; card.className = 'augCard weaponCard';
    card.dataset.weapon = id;
    const ic = document.createElement('div'); ic.className = 'augIcon weaponIcon';
    ic.appendChild(iconCvs(w.icon, 54));
    const nm = document.createElement('div'); nm.className = 'augName'; nm.textContent = w.name;
    const lv = document.createElement('div'); lv.className = 'augLv'; lv.textContent = w.kind;
    const ds = document.createElement('div'); ds.className = 'augDesc'; ds.textContent = w.desc;
    const st = document.createElement('div'); st.className = 'wStat'; st.textContent = w.dmg + ' · ' + w.cd;
    card.appendChild(ic); card.appendChild(nm); card.appendChild(lv); card.appendChild(ds); card.appendChild(st);
    card.addEventListener('click', () => chooseWeapon(id));
    row.appendChild(card);
  });
  body.appendChild(row);
  $('modalFoot').innerHTML = '';
}
function chooseWeapon(id) {
  const w = WEAPONS[id]; if (!w) return;
  run.weapon = id;
  if (id === 'kunai') run.crit += 0.08;
  else if (id === 'blade') run.critDmg += 0.15;
  closeModal();
  SFX.aug();
  const startAugN = (hasTalent('fight1') ? 1 : 0) + talentLv('multi');
  for (let i = 0; i < startAugN; i++) {
    const a = pickAugForWeapon();
    if (!a) break;
    applyAug(a);
    floatText(512, 300 - i * 26, '山洞老手：' + a.name, '#ffe066', 22, 1.6);
  }
  refreshAugHud(); refreshCaveHud();
  floatText(512, 262, '本趟武器：' + w.name, '#ffe066', 26, 1.8);
  toast('本趟武器：' + w.name + '（' + w.kind + '）');
}
const cave = {
  active: false, floor: 1, t: 0, wave: 0, state: '', spawnQ: [], spawnT: 0, breakT: 0, doneT: 0,
  player: { x: 512, y: 500, hp: 100, maxhp: 100, r: 9, facing: 'down', moving: false, wasMoving: false, walkIdx: 0, walkDist: 0, walkFrame: 0, faceCand: '', faceHold: 0, inv: 0, hurtT: 0, frozen: 0 },
  enemies: [], shots: [], fireballs: [], drops: [], telegraphs: [], rings: [], fxs: [],
  loot: {}, returned: null, kills: 0, atkCd: 0, shake: 0, hurtFlash: 0, banner: '', bannerT: 0, bannerKind: '', boss: null,
  cracks: [], coinRain: [], bossIntroT: 0, bossIntroDur: 1.5, chests: 0, augPicked: false,
  poisons: [], walls: [], chains: [], clones: [], leech: null,
  rooms: [], roomIdx: 0, room: null, obstacles: [], pendingAug: 0, pendingAugT: 0, doorCd: 0, roomFade: 0, autoEvent: null, autoT: 0,
  fogs: [], bladeFx: [], breakQ: [], matDrops: 0
};
const caveBgs = {};
function buildCaveBg(floor) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); x.imageSmoothingEnabled = false;
  const fl = IMG.floor;
  if (fl) { for (let yy = 0; yy < H; yy += 128) for (let xx = 0; xx < W; xx += 128) x.drawImage(fl, xx, yy, 128, 128); }
  else { x.fillStyle = '#2a2340'; x.fillRect(0, 0, W, H); }
  const tints = ['rgba(17,13,36,0.80)', 'rgba(8,16,46,0.82)', 'rgba(10,26,52,0.80)', 'rgba(36,24,16,0.80)', 'rgba(46,14,12,0.80)', 'rgba(14,34,52,0.82)', 'rgba(38,30,10,0.80)', 'rgba(22,10,34,0.82)', 'rgba(34,22,10,0.80)', 'rgba(20,12,44,0.82)'];
  x.fillStyle = tints[floor - 1] || tints[0]; x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(120,105,170,.14)'; x.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const px = rnd(0, W), py = rnd(0, H);
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + rnd(-70, 70), py + rnd(-34, 34)); x.stroke();
  }
  const decos = [[84, 130], [938, 662], [126, 672], [886, 118], [512, 70], [520, 712]];
  decos.forEach((d, i) => {
    const im = i === 2 ? IMG.crate : IMG.rock;
    if (im) x.drawImage(im, d[0] - 26, d[1] - 26, 52, 52);
  });
  const g = x.createRadialGradient(W / 2, H / 2, 170, W / 2, H / 2, 640);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(0.68, floor === 3 ? 'rgba(30,4,4,0.35)' : 'rgba(8,6,18,0.35)');
  g.addColorStop(1, 'rgba(4,3,10,0.92)');
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  if (floor === 3) {
    const fg = x.createRadialGradient(W / 2, H + 140, 80, W / 2, H + 140, 680);
    fg.addColorStop(0, 'rgba(255,120,40,0.28)'); fg.addColorStop(1, 'rgba(255,80,20,0)');
    x.fillStyle = fg; x.fillRect(0, 0, W, H);
  } else if (floor === 2) {
    const fg = x.createRadialGradient(W / 2, H / 2, 120, W / 2, H / 2, 620);
    fg.addColorStop(0, 'rgba(60,120,200,0.08)'); fg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = fg; x.fillRect(0, 0, W, H);
  }
  caveBgs[floor] = c;
}
function floorTalentLock(floor) { return ''; }
function floorBizUnlocked(floor) {
  return floor === 1 ? true : isUnlocked('floor' + floor);
}
function enterCave() {
  if (scene !== 'camp' || modalKind || changing) return;
  if (hero.carry.length) { toast('先把货上架，再去山洞'); SFX.deny(); return; }
  if (ST.forge.busy) { toast('还在锻造中，等做完再进山洞'); return; }
  if (shopOpen) { toast('营业中，先打烊再去山洞'); SFX.deny(); return; }
  if (caveLeft() <= 0) { toast('今天的进洞次数用完了，明天再来吧'); SFX.deny(); return; }
  closeRecipe();
  openFloorModal();
}

function openFloorModal() {
  openModal('floor', '进山洞 · 选择层数');
  const body = $('modalBody'); body.innerHTML = '';
  const sub = document.createElement('div'); sub.className = 'msub';
  sub.textContent = '今日进洞 ' + caveRunsUsed() + ' / ' + caveLimit();
  body.appendChild(sub);
  const list = document.createElement('div'); list.className = 'floorList';
  FLOORS.forEach(f => {
    const biz = floorBizUnlocked(f.id);
    const tl = floorTalentLock(f.id);
    const ok = biz && !tl;
    const row = document.createElement('div'); row.className = 'floorRow' + (ok ? '' : ' locked');
    const info = document.createElement('div'); info.className = 'floorInfo';
    const nm = document.createElement('div'); nm.className = 'floorName';
    nm.textContent = f.id + ' 层 · ' + f.name;
    const ds = document.createElement('div'); ds.className = 'floorDesc';
    ds.textContent = '掉落：' + (MATNAME[f.drops[0][0]] || '材料');
    info.appendChild(nm); info.appendChild(ds);
    if (!ok) {
      const lk = document.createElement('div'); lk.className = 'floorLock';
      const u = UNLOCK_DEFS.find(x => x.id === 'floor' + f.id);
      lk.textContent = '解锁：' + (biz ? '需点亮天赋「' + tl + '」' : (u ? u.need : '继续经营'));
      info.appendChild(lk);
    }
    row.appendChild(info);
    if (ok) {
      const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'floorBtn';
      btn.textContent = '进入';
      btn.addEventListener('click', () => beginDive(f.id));
      row.appendChild(btn);
    }
    list.appendChild(row);
  });
  body.appendChild(list);
  $('modalFoot').innerHTML = '';
  $('modalFoot').appendChild(bigBtn('再准备一下', closeModal));
}
function beginDive(floor) {
  closeModal();
  if (ST.forge.busy) { toast('还在锻造中，等做完再进山洞'); return; }
  if (caveLeft() <= 0) { toast('今天的进洞次数用完了，明天再来吧'); SFX.deny(); return; }
  S.caveRuns = caveRunsUsed() + 1; S.caveRunsDay = S.day;
  save(); refreshHud();
  hero.x = 150; hero.y = 180; hero.facing = 'down'; hero.moving = false; hero.wasMoving = false;
  hero.walkFrame = 0; hero.walkIdx = 0; hero.walkDist = 0;
  changing = { t: 0, dur: 0.85, floor };
  hideAct();
  SFX.change();
}

/* ============================ 山洞房间地图（不规则岩洞；房间数随层增加 4/5/6/7/8+） ============================ */
const ROOM_R = { x0: 64, x1: W - 64, y0: 114, y1: H - 58 }; // 房间最大范围；实际每间房用它生成自己的不规则岩洞形状
const ROOM_BOUNDS = ROOM_R;
// 每层泥土/岩石主题（都是土石风：地面泥土碎石色块、不规则岩壁、火把暖光，不用整齐砖块）
const CAVE_THEMES = {
  1:  { soil: '#6a4a2a', soilD: '#3e2814', soilL: '#8a643a', rock: '#3c2c1e', rockD: '#1e150e', rockL: '#5c4630', rim: '#b88c56', glow: '255,172,92', crystal: '#8fd8ff', fogRgb: '230,200,150', dark: 'rgba(14,8,4,.50)', texTint: 'rgba(60,36,14,.55)', rockTint: 'rgba(16,10,6,.62)' },
  2:  { soil: '#4a3e36', soilD: '#28201c', soilL: '#6a564a', rock: '#2a2420', rockD: '#14100e', rockL: '#463a34', rim: '#8c7a6a', glow: '255,156,86', crystal: '#7ab8ff', fogRgb: '150,160,200', dark: 'rgba(6,6,12,.56)', texTint: 'rgba(34,28,22,.55)', rockTint: 'rgba(10,8,8,.64)' },
  3:  { soil: '#8a6a3c', soilD: '#5c401c', soilL: '#ab8850', rock: '#4a3820', rockD: '#261a0c', rockL: '#6e5634', rim: '#d8b070', glow: '255,206,120', crystal: '#7ae0ff', fogRgb: '235,210,150', dark: 'rgba(20,12,4,.46)', texTint: 'rgba(90,60,24,.50)', rockTint: 'rgba(24,14,6,.58)' },
  4:  { soil: '#9a6a30', soilD: '#6a4216', soilL: '#c08a44', rock: '#4e3418', rockD: '#281808', rockL: '#755428', rim: '#f0b058', glow: '255,186,90', crystal: '#ffd24d', fogRgb: '245,196,120', dark: 'rgba(26,14,2,.46)', texTint: 'rgba(110,64,16,.50)', rockTint: 'rgba(28,14,4,.58)' },
  5:  { soil: '#3c2520', soilD: '#1c1110', soilL: '#5c3830', rock: '#241614', rockD: '#100908', rockL: '#402826', rim: '#e0562a', glow: '255,110,50', crystal: '#ff7a3a', fogRgb: '255,120,60', dark: 'rgba(10,2,0,.56)', texTint: 'rgba(40,14,8,.55)', rockTint: 'rgba(10,4,2,.66)' },
  6:  { soil: '#3e4e5a', soilD: '#222e38', soilL: '#586e7e', rock: '#263440', rockD: '#101a22', rockL: '#40566a', rim: '#9ad8f0', glow: '170,220,255', crystal: '#bfefff', fogRgb: '170,220,255', dark: 'rgba(2,8,14,.52)', texTint: 'rgba(26,44,58,.55)', rockTint: 'rgba(6,12,18,.62)' },
  7:  { soil: '#4a3a1e', soilD: '#2a2010', soilL: '#6a5630', rock: '#2e2410', rockD: '#140f08', rockL: '#4e3e1e', rim: '#f0c040', glow: '255,214,96', crystal: '#ffd24d', fogRgb: '255,220,120', dark: 'rgba(12,8,2,.54)', texTint: 'rgba(60,44,10,.55)', rockTint: 'rgba(12,8,2,.64)' },
  8:  { soil: '#382c4a', soilD: '#1f182e', soilL: '#4e3e66', rock: '#241c34', rockD: '#0f0b1a', rockL: '#3c2e54', rim: '#a07ae8', glow: '190,140,255', crystal: '#c890ff', fogRgb: '170,130,255', dark: 'rgba(6,2,14,.56)', texTint: 'rgba(34,22,52,.55)', rockTint: 'rgba(8,4,14,.64)' },
  9:  { soil: '#7a5a30', soilD: '#4c3618', soilL: '#9c7840', rock: '#443018', rockD: '#22160a', rockL: '#664c26', rim: '#d8a850', glow: '255,196,110', crystal: '#ffd24d', fogRgb: '225,190,120', dark: 'rgba(18,10,2,.48)', texTint: 'rgba(80,54,18,.52)', rockTint: 'rgba(20,12,4,.60)' },
  10: { soil: '#3a3460', soilD: '#201c40', soilL: '#524a84', rock: '#221e3e', rockD: '#0e0c20', rockL: '#3a3464', rim: '#a89af0', glow: '200,184,255', crystal: '#b0c8ff', fogRgb: '170,165,255', dark: 'rgba(4,4,18,.56)', texTint: 'rgba(24,20,56,.55)', rockTint: 'rgba(6,4,16,.64)' }
};
const caveStageCur = { key: '', cv: null };
let shapeSeq = 0;
function makeSeededRand(seed) {
  let a = (seed >>> 0) || 1;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function themeTileCanvas(tt, tint) {
  const sheet = IMG.tilesets && IMG.tilesets[tt.src]; if (!sheet) return null;
  const cv = document.createElement('canvas'); cv.width = 48; cv.height = 48;
  const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
  g.drawImage(sheet, tt.sx, tt.sy, tt.sw, tt.sh, 0, 0, 48, 48);
  if (tint) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = tint; g.fillRect(0, 0, 48, 48); g.globalCompositeOperation = 'source-over'; }
  return cv;
}
/* ---------- 每间房的不规则形状：大小不一 + 圆缺四角 + 边上凹口（避开门的中央区域） ---------- */
function roomShape(room) {
  if (room && room.shape) return room.shape;
  const B = ROOM_BOUNDS;
  const R = makeSeededRand(((room ? room.id + 1 : 1) * 7919 + (cave.floor || 1) * 131 + 17));
  const type = room ? room.type : 'battle';
  // 有大有小：Boss 房宽敞大厅，入口偏小，其余随机收缩/外扩
  let pL, pR, pT, pB;
  if (type === 'boss') { pL = R() * 8; pR = R() * 8; pT = R() * 6; pB = R() * 6; }
  else if (type === 'start') { pL = 24 + R() * 26; pR = 24 + R() * 26; pT = 10 + R() * 16; pB = 10 + R() * 16; }
  else { pL = 6 + R() * 36; pR = 6 + R() * 36; pT = 4 + R() * 22; pB = 4 + R() * 22; }
  const b = { x0: B.x0 + Math.round(pL), x1: B.x1 - Math.round(pR), y0: B.y0 + Math.round(pT), y1: B.y1 - Math.round(pB) };
  const cr = () => Math.round((type === 'boss' ? 22 : 18) + R() * (type === 'boss' ? 22 : 44));
  const c = [cr(), cr(), cr(), cr()];
  // 缺角：1-2 个边上的弧形凹口
  const notches = [];
  const nn = R() < 0.4 ? 2 : 1;
  const sides = ['N', 'S', 'W', 'E'];
  for (let i = 0; i < nn; i++) {
    const side = sides[Math.floor(R() * 4)];
    let pos = 0.1 + R() * 0.8;
    if (Math.abs(pos - 0.5) < 0.19) pos = pos < 0.5 ? 0.16 + R() * 0.1 : 0.74 + R() * 0.1;
    if (type === 'boss') pos = pos < 0.5 ? 0.2 + R() * 0.08 : 0.72 + R() * 0.08;
    const w = 76 + R() * 96, d = 18 + R() * 28;
    const horiz = side === 'N' || side === 'S';
    const nx = horiz ? b.x0 + (b.x1 - b.x0) * pos : (side === 'W' ? b.x0 : b.x1);
    const ny = horiz ? (side === 'N' ? b.y0 : b.y1) : b.y0 + (b.y1 - b.y0) * pos;
    notches.push({ side, pos, w, d, cx: nx, cy: ny, rx: horiz ? w / 2 : d, ry: horiz ? d : w / 2, horiz });
  }
  const sh = { sid: ++shapeSeq, b, c, notches, torches: [], crystals: [], bones: [] };
  // 上墙两盏火把（避开 N 门与缺口）
  const nx0 = b.x0, nx1 = b.x1;
  const freeX = (x) => Math.abs(x - 512) > 100 && !notches.some(nt => nt.horiz && Math.abs(nt.cx - x) < nt.rx + 26);
  let tx1 = Math.round(nx0 + (nx1 - nx0) * (0.12 + R() * 0.12));
  let tx2 = Math.round(nx0 + (nx1 - nx0) * (0.76 + R() * 0.12));
  if (!freeX(tx1)) tx1 = nx0 + 88; if (!freeX(tx2)) tx2 = nx1 - 88;
  sh.torches.push({ x: tx1, y: b.y0 + 6 }, { x: tx2, y: b.y0 + 6 });
  // 水晶簇 2 处（靠边角/墙根，避开门）
  const cand = [
    { x: b.x0 + 58, y: b.y0 + 108, side: 'W' }, { x: b.x1 - 58, y: b.y0 + 108, side: 'E' },
    { x: b.x0 + 58, y: b.y1 - 104, side: 'W' }, { x: b.x1 - 58, y: b.y1 - 104, side: 'E' },
    { x: b.x0 + (b.x1 - b.x0) * 0.22, y: b.y1 - 64, side: 'S' }, { x: b.x0 + (b.x1 - b.x0) * 0.78, y: b.y1 - 64, side: 'S' }
  ];
  for (let i = 0; i < 2 && cand.length; i++) {
    const p2 = cand.splice(Math.floor(R() * cand.length), 1)[0];
    if (p2) sh.crystals.push({ x: p2.x, y: p2.y, n: 3 + Math.floor(R() * 3), seed: R() * 9 });
  }
  // 骨头 1-2 堆（边缘地带，避开中心）
  const nb = 1 + (R() < 0.6 ? 1 : 0);
  for (let i = 0; i < nb; i++) {
    let bx = b.x0 + 84 + R() * (b.x1 - b.x0 - 168);
    let by = b.y0 + 96 + R() * (b.y1 - b.y0 - 180);
    if (Math.abs(bx - 512) < 150 && Math.abs(by - 408) < 120) by = by < 408 ? by - 120 : by + 120;
    by = clamp(by, b.y0 + 90, b.y1 - 90);
    sh.bones.push({ x: bx, y: by, seed: R() * 9, skull: R() < 0.65, rot: (R() - 0.5) * 1.1 });
  }
  if (room) room.shape = sh;
  return sh;
}
function roomBounds(room) { return roomShape(room).b; }
function doorPos(room, dir) {
  const b = roomBounds(room);
  if (dir === 'N') return { x: 512, y: b.y0 };
  if (dir === 'S') return { x: 512, y: b.y1 };
  if (dir === 'W') return { x: b.x0, y: 414 };
  return { x: b.x1, y: 414 };
}
function doorInside(room, dir) {
  const D = doorPos(room, dir);
  if (dir === 'N') return { x: D.x, y: D.y + 60 };
  if (dir === 'S') return { x: D.x, y: D.y - 60 };
  if (dir === 'W') return { x: D.x + 64, y: D.y };
  return { x: D.x - 64, y: D.y };
}
// 点是否在房间可行走范围内（bounds + 四角圆缺 + 边缺口）
function roomIn(room, x, y, r) {
  r = r || 0;
  const sh = roomShape(room), b = sh.b, cc = sh.c;
  if (x < b.x0 + r || x > b.x1 - r || y < b.y0 + r || y > b.y1 - r) return false;
  if (x < b.x0 + cc[0] && y < b.y0 + cc[0]) { const q = Math.max(6, cc[0] - r), dx = (b.x0 + cc[0] - x) / q, dy = (b.y0 + cc[0] - y) / q; if (dx * dx + dy * dy > 1) return false; }
  if (x > b.x1 - cc[1] && y < b.y0 + cc[1]) { const q = Math.max(6, cc[1] - r), dx = (x - (b.x1 - cc[1])) / q, dy = (b.y0 + cc[1] - y) / q; if (dx * dx + dy * dy > 1) return false; }
  if (x > b.x1 - cc[2] && y > b.y1 - cc[2]) { const q = Math.max(6, cc[2] - r), dx = (x - (b.x1 - cc[2])) / q, dy = (y - (b.y1 - cc[2])) / q; if (dx * dx + dy * dy > 1) return false; }
  if (x < b.x0 + cc[3] && y > b.y1 - cc[3]) { const q = Math.max(6, cc[3] - r), dx = (b.x0 + cc[3] - x) / q, dy = (y - (b.y1 - cc[3])) / q; if (dx * dx + dy * dy > 1) return false; }
  for (const nt of sh.notches) {
    if (nt.horiz) { if (Math.abs(y - nt.cy) > nt.ry + r) continue; }
    else { if (Math.abs(x - nt.cx) > nt.rx + r) continue; }
    const dx = (x - nt.cx) / (nt.rx + r), dy = (y - nt.cy) / (nt.ry + r);
    if (dx * dx + dy * dy < 1) return false;
  }
  return true;
}
// 不规则轮廓点（带岩石棱角抖动 + 缺口内凹），与解析碰撞基本吻合
function shapeOutline(sh) {
  if (sh.pts) return sh.pts;
  const b = sh.b, c = sh.c, R = makeSeededRand(sh.sid * 733 + 5);
  const pts = [];
  const pushEdge = (x0, y0, x1, y1, side, nx, ny) => {
    const len = Math.hypot(x1 - x0, y1 - y0), segs = Math.max(4, Math.round(len / 46));
    const nt = sh.notches.find(q => q.side === side);
    const full = side === 'N' || side === 'S' ? (b.x1 - b.x0) : (b.y1 - b.y0);
    const base = side === 'N' || side === 'W' ? (side === 'N' ? b.x0 : b.y0) : -1;
    for (let i = 0; i < segs; i++) {
      const t = i / segs;
      const env = Math.sin(t * Math.PI);
      let off = (i === 0 ? 0 : (R() - 0.5) * 10 * env);
      if (nt) {
        const tc = side === 'N' || side === 'S' ? (nt.cx - b.x0) / (b.x1 - b.x0) : (nt.cy - b.y0) / (b.y1 - b.y0);
        const tw = nt.w / 2 / full;
        if (t >= tc - tw && t <= tc + tw) { const k = (t - (tc - tw)) / (2 * tw); off -= nt.d * Math.pow(Math.sin(k * Math.PI), 0.7) * 0.95; }
      }
      pts.push({ x: x0 + (x1 - x0) * t + nx * off, y: y0 + (y1 - y0) * t + ny * off });
    }
  };
  const pushArc = (cx, cy, r, a0, a1) => { const n = 4; for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * (i / n); pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r }); } };
  pushEdge(b.x0 + c[0], b.y0, b.x1 - c[1], b.y0, 'N', 0, -1);
  pushArc(b.x1 - c[1], b.y0 + c[1], c[1], -Math.PI / 2, 0);
  pushEdge(b.x1, b.y0 + c[1], b.x1, b.y1 - c[2], 'E', 1, 0);
  pushArc(b.x1 - c[2], b.y1 - c[2], c[2], 0, Math.PI / 2);
  pushEdge(b.x1 - c[2], b.y1, b.x0 + c[3], b.y1, 'S', 0, 1);
  pushArc(b.x0 + c[3], b.y1 - c[3], c[3], Math.PI / 2, Math.PI);
  pushEdge(b.x0, b.y1 - c[3], b.x0, b.y0 + c[0], 'W', -1, 0);
  pushArc(b.x0 + c[0], b.y0 + c[0], c[0], Math.PI, Math.PI * 1.5);
  sh.pts = pts;
  return pts;
}
function shapePath(sh) {
  const pts = shapeOutline(sh);
  const p = new Path2D();
  p.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) p.lineTo(pts[i].x, pts[i].y);
  p.closePath();
  return p;
}
/* ---------- 洞穴房间静态底图（岩壁 + 不规则轮廓 + 泥土碎石地面 + 钟乳石/水晶/骨头） ---------- */
function buildRoomStage(room) {
  const floor = cave.floor, t = CAVE_THEMES[floor] || CAVE_THEMES[1];
  const sh = roomShape(room), b = sh.b;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const x = cv.getContext('2d'); x.imageSmoothingEnabled = false;
  const R = makeSeededRand(sh.sid * 977 + floor * 53 + 7);
  // 1) 外部岩壁：暗底 + 岩块斑纹 + 暗岩贴图 + 暗角
  x.fillStyle = t.rockD; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 300; i++) {
    const px = R() * W, py = R() * H, s2 = 10 + R() * 46;
    x.fillStyle = R() < 0.52 ? 'rgba(0,0,0,.18)' : 'rgba(255,255,255,.028)';
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + s2, py + R() * 8 - 4); x.lineTo(px + s2 * 0.6, py + s2 * 0.7); x.lineTo(px - R() * 8, py + s2 * 0.5); x.closePath(); x.fill();
  }
  const rockTile = themeTileCanvas({ src: 'volcano', sx: 32, sy: 48, sw: 16, sh: 16 }, t.rockTint);
  if (rockTile) { x.save(); x.globalAlpha = 0.46; x.fillStyle = x.createPattern(rockTile, 'repeat'); x.fillRect(0, 0, W, H); x.restore(); }
  let vg = x.createRadialGradient(W / 2, H / 2, 220, W / 2, H / 2, 680);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.74)');
  x.fillStyle = vg; x.fillRect(0, 0, W, H);

  const pts = shapeOutline(sh), path = shapePath(sh);
  // 2) 岩壁厚环（轮廓外粗描边 + 沿边岩块）
  x.save();
  x.lineJoin = 'round'; x.lineCap = 'round';
  x.strokeStyle = 'rgba(0,0,0,.56)'; x.lineWidth = 92; x.stroke(path);
  x.strokeStyle = t.rockD; x.lineWidth = 70; x.stroke(path);
  x.strokeStyle = t.rock; x.lineWidth = 46; x.stroke(path);
  x.strokeStyle = t.rockL; x.globalAlpha = 0.55; x.lineWidth = 16; x.stroke(path); x.globalAlpha = 1;
  for (const p of pts) {
    if (R() < 0.42) continue;
    const s2 = 8 + R() * 17;
    const dx = p.x - 512, dy = p.y - 410, dl = Math.hypot(dx, dy) || 1;
    const ox = dx / dl * (6 + R() * 18), oy = dy / dl * (6 + R() * 18);
    x.fillStyle = 'rgba(0,0,0,.30)'; x.beginPath(); x.arc(p.x + ox + 3, p.y + oy + 4, s2, 0, TAU); x.fill();
    x.fillStyle = R() < 0.5 ? t.rock : t.rockL; x.beginPath(); x.arc(p.x + ox, p.y + oy, s2, 0, TAU); x.fill();
    x.fillStyle = 'rgba(255,236,200,.10)'; x.beginPath(); x.arc(p.x + ox - s2 * 0.25, p.y + oy - s2 * 0.28, s2 * 0.45, 0, TAU); x.fill();
  }
  x.strokeStyle = t.rim; x.globalAlpha = 0.5; x.lineWidth = 4; x.stroke(path); x.globalAlpha = 1;
  x.restore();

  // 3) 地面（泥土 + 碎石色块，不用砖缝）
  x.save(); x.clip(path);
  const gg = x.createRadialGradient(512, 420, 60, 512, 420, 580);
  gg.addColorStop(0, t.soilL); gg.addColorStop(0.45, t.soil); gg.addColorStop(1, t.soilD);
  x.fillStyle = gg; x.fillRect(0, 0, W, H);
  const floorCv = themeTileCanvas({ src: 'floor', sx: 96, sy: 0, sw: 24, sh: 24 }, t.texTint);
  if (floorCv) { x.save(); x.globalAlpha = 0.20; x.fillStyle = x.createPattern(floorCv, 'repeat'); x.fillRect(0, 0, W, H); x.restore(); }
  // 土色色块（明暗斑驳）
  for (let i = 0; i < 110; i++) {
    const px = b.x0 + R() * (b.x1 - b.x0), py = b.y0 + R() * (b.y1 - b.y0);
    const rw = 26 + R() * 110, rh = 12 + R() * 46;
    x.fillStyle = R() < 0.55 ? 'rgba(0,0,0,' + (0.05 + R() * 0.08).toFixed(3) + ')' : 'rgba(255,236,190,' + (0.025 + R() * 0.055).toFixed(3) + ')';
    x.beginPath(); x.ellipse(px, py, rw, rh, R() * 3, 0, TAU); x.fill();
  }
  // 苔痕/湿渍（主题色淡染）
  for (let i = 0; i < 16; i++) {
    const px = b.x0 + R() * (b.x1 - b.x0), py = b.y0 + R() * (b.y1 - b.y0);
    x.fillStyle = R() < 0.5 ? hexA(t.crystal, 0.045) : hexA(t.rim, 0.05);
    x.beginPath(); x.ellipse(px, py, 30 + R() * 70, 16 + R() * 34, R() * 3, 0, TAU); x.fill();
  }
  // 碎石点
  for (let i = 0; i < 200; i++) {
    const px = b.x0 + 6 + R() * (b.x1 - b.x0 - 12), py = b.y0 + 6 + R() * (b.y1 - b.y0 - 12);
    const sz = 2 + Math.floor(R() * 5);
    x.fillStyle = R() < 0.55 ? 'rgba(28,20,12,.36)' : 'rgba(226,206,164,.22)';
    x.fillRect(px, py, sz, sz);
    if (R() < 0.3) { x.fillStyle = 'rgba(0,0,0,.26)'; x.fillRect(px + 1, py + sz, sz, 1); }
  }
  // 地面裂纹
  for (let i = 0; i < 8; i++) {
    let px = b.x0 + 70 + R() * (b.x1 - b.x0 - 140), py = b.y0 + 60 + R() * (b.y1 - b.y0 - 120);
    let a = R() * TAU;
    x.strokeStyle = 'rgba(10,6,4,.34)'; x.lineWidth = 2; x.beginPath(); x.moveTo(px, py);
    for (let k = 0; k < 6; k++) { a += (R() - 0.5) * 0.9; px += Math.cos(a) * (13 + R() * 16); py += Math.sin(a) * (9 + R() * 10); x.lineTo(px, py); }
    x.stroke();
  }
  // 墙内阴影 + 中心微亮
  x.save(); x.lineJoin = 'round'; x.lineCap = 'round';
  x.strokeStyle = 'rgba(0,0,0,.44)'; x.lineWidth = 60; x.stroke(path);
  x.strokeStyle = 'rgba(0,0,0,.32)'; x.lineWidth = 28; x.stroke(path);
  x.restore();
  const lg = x.createRadialGradient(512, 430, 40, 512, 430, 520);
  lg.addColorStop(0, 'rgba(255,240,200,.06)'); lg.addColorStop(0.55, 'rgba(255,240,200,0)'); lg.addColorStop(1, 'rgba(0,0,0,.42)');
  x.fillStyle = lg; x.fillRect(b.x0 - 80, b.y0 - 80, b.x1 - b.x0 + 160, b.y1 - b.y0 + 160);
  x.restore();

  // 4) 洞顶钟乳石（上沿垂下，避开门区），左右边沿少量石刺
  for (const p of pts) {
    const nearTop = p.y <= b.y0 + 12;
    const nearSide = (p.x <= b.x0 + 12 || p.x >= b.x1 - 12) && p.y > b.y0 + 30 && p.y < b.y1 - 46;
    if (nearTop) {
      if (Math.abs(p.x - 512) < 92 || R() < 0.2) continue;
      const tall = 16 + R() * 46, wid = 12 + R() * 18;
      x.fillStyle = t.rockD; x.beginPath(); x.moveTo(p.x - wid / 2, p.y - 12); x.lineTo(p.x + wid / 2, p.y - 12); x.lineTo(p.x + (R() - 0.5) * 6, p.y + tall); x.closePath(); x.fill();
      x.fillStyle = t.rock; x.beginPath(); x.moveTo(p.x - wid / 2 + 2, p.y - 10); x.lineTo(p.x - wid / 6, p.y - 10); x.lineTo(p.x - 1, p.y + tall * 0.68); x.closePath(); x.fill();
      x.fillStyle = 'rgba(255,238,200,.18)'; x.fillRect(p.x - wid * 0.2, p.y - 8, 2, tall * 0.4);
    } else if (nearSide && R() < 0.45) {
      const tall = 12 + R() * 26, wid = 10 + R() * 12;
      const dirx = p.x < 512 ? 1 : -1;
      const yy = p.y - 8;
      x.fillStyle = t.rockD; x.beginPath(); x.moveTo(p.x - dirx * 12, yy - wid / 2); x.lineTo(p.x - dirx * 12, yy + wid / 2); x.lineTo(p.x + dirx * tall, yy + (R() - 0.5) * 6); x.closePath(); x.fill();
      x.fillStyle = t.rockL; x.beginPath(); x.moveTo(p.x - dirx * 10, yy - wid / 4); x.lineTo(p.x - dirx * 10, yy); x.lineTo(p.x + dirx * tall * 0.7, yy - 1); x.closePath(); x.fill();
    }
  }
  // 5) 水晶簇
  for (const cr of sh.crystals) {
    const col = t.crystal;
    x.save();
    const g0 = x.createRadialGradient(cr.x, cr.y, 2, cr.x, cr.y, 60);
    g0.addColorStop(0, hexA(col, 0.30)); g0.addColorStop(1, hexA(col, 0));
    x.fillStyle = g0; x.fillRect(cr.x - 62, cr.y - 62, 124, 124);
    x.fillStyle = 'rgba(0,0,0,.30)'; x.beginPath(); x.ellipse(cr.x, cr.y + 8, 26, 7, 0, 0, TAU); x.fill();
    for (let i = 0; i < cr.n; i++) {
      const a = -Math.PI / 2 + (i - (cr.n - 1) / 2) * 0.42 + (R() - 0.5) * 0.2;
      const len = 22 + R() * 28, wd = 9 + R() * 6;
      const bx = cr.x + (i - (cr.n - 1) / 2) * 8, by = cr.y + 6;
      x.save(); x.translate(bx, by); x.rotate(a + Math.PI / 2);
      x.fillStyle = hexA(col, 0.92); x.beginPath(); x.moveTo(-wd / 2, 0); x.lineTo(-wd / 2, -len * 0.72); x.lineTo(0, -len); x.lineTo(wd / 2, -len * 0.72); x.lineTo(wd / 2, 0); x.closePath(); x.fill();
      x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(-wd / 2 + 2, -len * 0.68, 2, len * 0.5);
      x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(wd / 2 - 2, -len * 0.64, 2, len * 0.5);
      x.restore();
    }
    x.restore();
  }
  // 6) 骨头 / 头骨
  for (const bo of sh.bones) {
    x.save(); x.translate(bo.x, bo.y); x.rotate(bo.rot);
    x.fillStyle = 'rgba(0,0,0,.26)'; x.beginPath(); x.ellipse(0, 8, 28, 8, 0, 0, TAU); x.fill();
    const drawBone = (dx, dy, a, len) => {
      x.save(); x.translate(dx, dy); x.rotate(a);
      x.fillStyle = '#e6dabc'; x.fillRect(-len / 2, -3, len, 6);
      x.fillRect(-len / 2 - 4, -6, 6, 6); x.fillRect(-len / 2 - 4, 0, 6, 6); x.fillRect(len / 2 - 2, -6, 6, 6); x.fillRect(len / 2 - 2, 0, 6, 6);
      x.fillStyle = 'rgba(64,44,26,.55)'; x.fillRect(-len / 2, 2, len, 2);
      x.restore();
    };
    drawBone(-8, 2, 0.5, 30); drawBone(6, -2, -0.4, 24);
    if (bo.skull) {
      x.fillStyle = '#ece2c6'; x.beginPath(); x.arc(14, 7, 10, 0, TAU); x.fill(); x.fillRect(8, 11, 12, 7);
      x.fillStyle = '#2a1a10'; x.fillRect(9, 5, 4, 5); x.fillRect(16, 5, 4, 5); x.fillRect(13, 11, 2, 4); x.fillRect(10, 14, 1.6, 4); x.fillRect(15, 14, 1.6, 4);
    }
    x.restore();
  }
  // 7) 全局暗角（四周暗、中心微亮）
  const dk = x.createRadialGradient(512, 430, 200, 512, 430, 680);
  dk.addColorStop(0, 'rgba(0,0,0,0)'); dk.addColorStop(0.58, t.dark); dk.addColorStop(1, 'rgba(0,0,0,.80)');
  x.fillStyle = dk; x.fillRect(0, 0, W, H);
  return cv;
}
function stageKeyFor(room) { return (cave.floor || 1) + '_' + roomShape(room).sid; }
function ensureRoomStage(room) {
  const key = stageKeyFor(room);
  if (caveStageCur.key !== key || !caveStageCur.cv) { caveStageCur.key = key; caveStageCur.cv = buildRoomStage(room); }
  return caveStageCur.cv;
}
function caveRoomCount(floor) { return Math.max(4, Math.min(14, floor + 3)); } // 1层4、2层5、3层6、4层7、5层8，6层起继续加房（上限14）
function genCaveRooms(floor) {
  const rooms = [];
  const add = (type, gx, gy) => { const id = rooms.length; rooms.push({ id, type, gx, gy, doors: [], cleared: type === 'start' || type === 'shop' || type === 'chest' || type === 'altar', visited: false, used: false, enters: 0, obstacles: null, tier: 0, openT: 0 }); return id; };
  const link = (a, b, da, db) => { rooms[a].doors.push({ dir: da, to: b }); rooms[b].doors.push({ dir: db, to: a }); };
  const N = caveRoomCount(floor);
  const hasElite = N >= 5;
  const nb = hasElite ? N - 4 : 1; // 战斗房数量：其余为入口/精英/支路/Boss
  const sid = add('start', 0, 1);
  const bids = [];
  for (let i = 0; i < nb; i++) bids.push(add('battle', 1 + i, 1));
  const bsid = add('boss', nb + 1, 1);
  const spid = add(pickOne(['shop', 'chest', 'altar']), 1, 0);
  let elid = -1;
  if (hasElite) elid = add('elite', nb, 2);
  // 主路：入口 → 战斗房… → Boss
  let prev = sid;
  for (const b of bids) { link(prev, b, 'E', 'W'); prev = b; }
  link(prev, bsid, 'E', 'W');
  // 分支：第一间战斗房向北通商人/宝箱/祭坛（可先绕支路再回主路）
  link(bids[0], spid, 'N', 'S');
  // 精英房在最后一间战斗房南侧；清完精英可东门抄捷径直达 Boss 南门
  if (hasElite) { link(bids[nb - 1], elid, 'S', 'N'); link(elid, bsid, 'E', 'S'); }
  rooms.forEach(r => { r.tier = r.type === 'boss' ? 3 : r.type === 'elite' ? 2 : r.type === 'battle' ? 1 : 0; });
  return rooms;
}
// 易碎品/宝箱/铁栅门：全部直接切 tilesets 的 16×16 整格（element / nature）
const CAVE_ITEMS = {
  jar: { src: 'element', sx: 32, sy: 16, sw: 16, sh: 16, w: 36, h: 38, hp: 8, shards: ['#e07a3a', '#f6b070', '#9a4a18', '#ffe2c0'], name: '陶罐' },
  crate: { src: 'element', sx: 0, sy: 0, sw: 16, sh: 16, w: 40, h: 40, hp: 12, shards: ['#b8783c', '#7a4a22', '#e0a860', '#ffd8a0'], name: '木箱' },
  rock: { src: 'nature', sx: 240, sy: 224, sw: 32, sh: 32, w: 46, h: 44, hp: 20, shards: ['#9aa0a8', '#5a626c', '#cfd6dc', '#ffe066'], name: '石头' }
};
const GATE_SPR = { sx: 16, sy: 176, sw: 16, sh: 16 }; // element 行11列1：拱形铁栅栏门
const CHEST_SPR = { sx: 48, sy: 16, sw: 16, sh: 16 }; // element 行1列3：完整宝箱
function hexA(hex, a) { const n = parseInt(hex.slice(1), 16); return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a.toFixed(3) + ')'; }
function drawTileSprite(key, spr, dx, dy, dw, dh) {
  const sheet = IMG.tilesets && IMG.tilesets[key]; if (!sheet) return false;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sheet, spr.sx, spr.sy, spr.sw, spr.sh, dx, dy, dw, dh);
  return true;
}
function genRoomObstacles(room) {
  if (room.obstacles) return room.obstacles;
  const arr = [];
  const b = roomBounds(room);
  const combat = room.type === 'battle' || room.type === 'elite' || room.type === 'boss';
  const pilesN = room.type === 'boss' ? 2 : combat ? 2 + Math.floor(Math.random() * 2) : room.type === 'start' ? 0 : 1;
  const safe = (x, y, m) => {
    if (!roomIn(room, x, y, m)) return false;
    if (Math.abs(x - 512) < 96) return false;               // 南北门通道
    if (Math.abs(y - 414) < 58) return false;               // 东西门通道
    if (Math.hypot(x - 512, y - 408) < 168) return false;   // 房间中心（宝箱/祭坛/商人）
    if (Math.hypot(x - 512, y - (b.y1 - 130)) < 120) return false; // 出生落点
    return true;
  };
  let pileId = 0;
  for (let pi = 0; pi < pilesN; pi++) {
    const r0 = Math.random();
    const kind = pi === 0 ? 'jar' : (r0 < 0.45 ? 'jar' : r0 < 0.82 ? 'crate' : 'rock');
    const it = CAVE_ITEMS[kind];
    let center = null;
    for (let tries = 0; tries < 90 && !center; tries++) {
      const x = rnd(b.x0 + 100, b.x1 - 100), y = rnd(b.y0 + 96, b.y1 - 76);
      if (!safe(x, y, 62)) continue;
      let ok = true;
      for (const o of arr) if (Math.hypot(o.x - x, o.y - y) < 122) ok = false;
      if (ok) center = { x, y };
    }
    if (!center) continue;
    // 一堆：同类罐子/木箱 2-4 个挤在一起（前后错位、大小略不同）；石头 1-2 块
    let count;
    if (kind === 'rock') count = 1 + (Math.random() < 0.55 ? 1 : 0);
    else if (room.type === 'boss') count = 2 + Math.floor(Math.random() * 2);
    else count = 2 + Math.floor(Math.random() * 2) + (Math.random() < 0.4 ? 1 : 0);
    const offs = [
      { x: 0, y: 0, sc: 1 },
      { x: -it.w * 0.84, y: it.h * 0.10, sc: 0.94 },
      { x: it.w * 0.84, y: -it.h * 0.06, sc: 0.96 },
      { x: it.w * 0.32, y: it.h * 0.52, sc: 0.90 },
      { x: -it.w * 0.42, y: it.h * 0.46, sc: 0.92 }
    ];
    let added = 0;
    for (let ci = 0; ci < count && ci < offs.length; ci++) {
      const of = offs[ci];
      const ox2 = center.x + of.x + (ci ? rnd(-4, 4) : 0), oy2 = center.y + of.y + (ci ? rnd(-3, 3) : 0);
      if (!roomIn(room, ox2, oy2, 24)) continue;
      if (Math.abs(ox2 - 512) < 58 || Math.abs(oy2 - 414) < 40) continue;
      arr.push({ x: ox2, y: oy2, w: Math.round(it.w * of.sc), h: Math.round(it.h * of.sc), hp: it.hp, maxhp: it.hp, kind, dead: false, flash: 0, seed: rnd(0, 6), shake: 0, pile: pileId, back: ci >= 3 });
      added++;
    }
    if (added) pileId++;
  }
  room.obstacles = arr;
  return arr;
}
function roomBlocked(x, y, r) {
  for (const o of cave.obstacles) {
    if (o.dead) continue;
    const dx = (x - o.x) / (o.w * 0.44 + r), dy = (y - (o.y - o.h * 0.38)) / (o.h * 0.42 + r);
    if (dx * dx + dy * dy < 1) return true;
  }
  return false;
}
function spawnDropAt(type, kind, x, y) {
  cave.drops.push({ kind: kind || 'mat', type, x: x + rnd(-8, 8), y: y + rnd(-8, 8), z: 12, age: 0, vx: rnd(-70, 70), vy: rnd(-70, 70), vz: rnd(120, 200), landed: false, mag: false, dead: false, seed: rnd(0, 6) });
}
// 一趟山洞的材料总量上限：1 层 19 → 5 层 23（+Boss 大包 6 ≈ 25-29，够锻造 6-10 件）；「满载」+50%/层
function caveMatCap() { return Math.round((18 + (cave.floor || 1)) * (1 + 0.5 * (run.harvest || 0))); }
function dropMat(type, x, y, force) {
  if (!type) return false;
  if (!force && (cave.matDrops || 0) >= caveMatCap()) return false;
  if (!force) cave.matDrops = (cave.matDrops || 0) + 1;
  spawnDropAt(type, 'mat', x === undefined ? 512 : x, y === undefined ? 400 : y);
  return true;
}
function gainMat(type, n, x, y, quiet) {
  if (!type || n <= 0) return 0;
  const can = Math.max(0, Math.min(n, caveMatCap() - (cave.matDrops || 0)));
  if (!can) return 0;
  cave.matDrops = (cave.matDrops || 0) + can;
  cave.loot[type] = (cave.loot[type] || 0) + can;
  if (!quiet && x !== undefined) floatText(x, y === undefined ? 360 : y, '+' + MATNAME[type] + ' ×' + can, '#c8ffb4', 24, 1.4);
  refreshCaveHud();
  return can;
}
function nextFloorMat(floor, step) {
  const idx = floor - 1 + (step || 1);
  return idx < FLOORS.length ? FLOORS[idx].drops[0][0] : null;
}
function rollRareDrop(x, y) {
  const n1 = nextFloorMat(cave.floor, 1), n2 = nextFloorMat(cave.floor, 2);
  if (n1 && Math.random() < 0.02) dropMat(n1, x, y);
  if (n2 && Math.random() < 0.005) dropMat(n2, x, y);
}
function breakObstacle(o, chained) {
  if (o.dead) return;
  o.dead = true;
  const it = CAVE_ITEMS[o.kind] || CAVE_ITEMS.crate;
  // 碎片粒子（罐片/木屑/碎石）+ 灰尘 + 轻震
  pxBurst(o.x, o.y - o.h * 0.42, it.shards, chained ? 15 : 22, { smin: 70, smax: 310, g: 420, sizeMin: 4, sizeMax: 11, lifeMin: 0.3, lifeMax: 0.75 });
  dustBurst(o.x, o.y - 4, 6);
  cave.shake = Math.max(cave.shake, chained ? 3 : 5);
  if (o.kind === 'jar') SFX.shatter(); else SFX.explode();
  const coin = o.kind === 'rock' ? 2 : 1;
  S.gold += coin; floatText(o.x, o.y - o.h - 8, '+' + coin + ' 金', '#ffe066', 18, 0.7);
  // 材料概率掉（总量受 caveMatCap 控制：一趟 20-30）
  const matP = o.kind === 'jar' ? 0.48 : o.kind === 'crate' ? 0.36 : 0.30;
  if (Math.random() < matP) dropMat(rollDrop(), o.x, o.y - 10);
  const heartP = o.kind === 'jar' ? 0.10 : o.kind === 'crate' ? 0.07 : 0.05;
  if (Math.random() < heartP) spawnDropAt(null, 'heart', o.x, o.y - 10);
  rollRareDrop(o.x, o.y - 10);
  // 成堆 / 相邻易碎品连锁碎裂（排队逐个爆开）
  if (!chained) {
    let linked = 0;
    for (const q of cave.obstacles) {
      if (q.dead || q === o) continue;
      const near = q.pile === o.pile || Math.hypot(q.x - o.x, q.y - (o.y - 4)) < 84;
      if (!near) continue;
      const d = Math.hypot(q.x - o.x, q.y - o.y);
      (cave.breakQ = cave.breakQ || []).push({ o: q, t: 0.055 + Math.min(0.14, d * 0.0014) });
      linked++;
    }
    if (linked) floatText(o.x, o.y - o.h - 26, '连锁碎裂 ×' + (linked + 1), '#ffd86a', 22, 0.9);
    save(); refreshHud();
  }
}
function damageObstacle(o, dmg) {
  if (o.dead) return;
  o.hp -= dmg; o.flash = 0.14; o.shake = 0.16;
  const it = CAVE_ITEMS[o.kind] || CAVE_ITEMS.crate;
  pxBurst(o.x + rnd(-6, 6), o.y - o.h * 0.42, it.shards.slice(0, 2), 4, { smin: 40, smax: 160, g: 200, sizeMin: 3, sizeMax: 5, lifeMin: 0.15, lifeMax: 0.35 });
  if (o.hp <= 0) breakObstacle(o);
  else SFX.hit();
}
function roomLabel(type) { return ({ start: '入口', battle: '战斗房', elite: '精英房', boss: 'Boss 房', shop: '商人房', chest: '宝箱房', altar: '祭坛房' })[type] || '房间'; }
function roomClear() {
  const c = cave, room = c.room; if (!room || room.cleared) return;
  room.cleared = true; room.openT = 0.001;
  const f = FLOORS[c.floor - 1];
  if (room.type === 'battle' || room.type === 'elite') {
    c.state = 'cleared';
    const dropType = f.drops[0][0];
    const bonusN = room.type === 'elite' ? 2 : 1;
    for (let i = 0; i < bonusN; i++) dropMat(dropType, 512 + rnd(-40, 40), 390 + rnd(-30, 30));
    if (room.type === 'elite') {
      const rare = nextFloorMat(c.floor, 1);
      if (rare) dropMat(rare, 512 + rnd(-20, 20), 380);
      spawnDropAt(null, 'chest', 512 + rnd(-24, 24), 420);
    }
    floatText(512, 320, room.type === 'elite' ? '精英房清空！' : '房间清空！', '#ffe066', 30, 1.4);
    SFX.chest();
    c.pendingAugT = 0.55; c.pendingAug = 1;
    refreshCaveHud();
  } else if (room.type === 'boss') {
    c.state = 'done';
  } else {
    c.state = 'room';
  }
  // 铁栅门开启：音效 + 门口灰尘
  SFX.gate();
  for (const d of room.doors) { const D = doorPos(room, d.dir); dustBurst(D.x + (d.dir === 'W' ? 12 : d.dir === 'E' ? -12 : 0), D.y + (d.dir === 'N' ? 12 : d.dir === 'S' ? -12 : 0), 6); }
}
function enterCaveRoom(idx, fromDoor) {
  const c = cave, room = c.rooms[idx]; if (!room) return;
  c.roomIdx = idx; c.room = room; room.visited = true; room.enters++;
  c.enemies = []; c.shots = []; c.fireballs = []; c.telegraphs = []; c.rings = []; c.fxs = []; c.poisons = []; c.walls = []; c.chains = []; c.clones = []; c.leech = null; c.drops = []; c.boss = null; c.cracks = []; c.coinRain = [];
  c.bannerT = 0; c.bossIntroT = 0; c.pendingAug = 0; c.pendingAugT = 0; c.autoEvent = null;
  c.bladeFx = []; c.breakQ = []; c.obstacles = genRoomObstacles(room);
  c.doorCd = 0.55; c.roomFade = 0.38;
  if (room.cleared && !(room.openT > 0)) room.openT = 1;
  const p = c.player;
  const rb = roomBounds(room);
  const ds = fromDoor !== undefined && fromDoor !== null ? room.doors.find(d => d.to === fromDoor) : null;
  if (ds) { const pos = doorInside(room, ds.dir); p.x = pos.x; p.y = pos.y; }
  else { p.x = 512; p.y = rb.y1 - 130; }
  p.inv = Math.max(p.inv, 0.35); p.moving = false; p.wasMoving = false;
  c._lx = p.x; c._ly = p.y;
  ensureRoomStage(room); initRoomFog(room);
  if ((room.type === 'battle' || room.type === 'elite') && !room.cleared) {
    c.spawnQ = buildRoomWave(room);
    c.state = 'spawn'; c.spawnT = 0.2;
    c.banner = roomLabel(room.type); c.bannerT = 1.15; c.bannerKind = 'wave';
    SFX.wave();
  } else if (room.type === 'boss' && !room.cleared) {
    spawnBoss();
  } else {
    c.state = room.type === 'boss' ? 'done' : 'room';
    if (room.type === 'shop') { c.autoEvent = 'shop'; c.autoT = 0.55; }
  }
  refreshCaveHud();
}
function buildRoomWave(room) {
  const f = FLOORS[cave.floor - 1];
  const arr = [];
  const rb0 = roomBounds(room);
  const pos = () => {
    for (let i = 0; i < 30; i++) {
      const x = rnd(rb0.x0 + 60, rb0.x1 - 60), y = rnd(rb0.y0 + 90, rb0.y1 - 70);
      if (Math.hypot(x - cave.player.x, y - cave.player.y) < 150) continue;
      if (!roomIn(room, x, y, 16)) continue;
      if (roomBlocked(x, y, 16)) continue;
      return { x, y };
    }
    return { x: 512, y: rb0.y0 + 170 };
  };
  const pickK = () => f.pool[Math.floor(Math.random() * f.pool.length)];
  if (room.type === 'elite') {
    const pe = pos();
    arr.push({ k: f.pool[f.pool.length - 1], x: pe.x, y: pe.y, elite: true });
    for (let i = 0; i < 4 + Math.floor(Math.random() * 3); i++) { const p = pos(); arr.push({ k: pickK(), x: p.x, y: p.y, elite: false }); }
  } else {
    let n = 10 + Math.min(6, cave.floor) + Math.floor(Math.random() * 3);
    if (cave.floor === 1) n = 8 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      let k = pickK();
      if (cave.floor === 1) k = pickOne(['grunt', 'mouse', 'slime']);
      const p = pos(); arr.push({ k, x: p.x, y: p.y, elite: false });
    }
  }
  return arr;
}
function openCaveShop(room) {
  if (scene !== 'cave' || modalKind) return;
  const tmat = FLOORS[cave.floor - 1].drops[0][0];
  const offers = room.shopOffers || (room.shopOffers = [
    { id: 'mat', name: '本层材料包', desc: MATNAME[tmat] + ' ×' + (5 + cave.floor), price: 22 + cave.floor * 6, icon: MATICON[tmat], done: false },
    { id: 'heal', name: '爱心药', desc: '回复 ' + (35 + cave.floor * 3) + ' 生命', price: 16 + cave.floor * 4, icon: 'heart', done: false },
    { id: 'rare', name: '随机极品', desc: '随机已解锁装备的 4 档极品 ×1', price: 70 + cave.floor * 18, icon: 'shard', done: false }
  ]);
  openModal('caveshop', '山洞商人 · 第 ' + cave.floor + ' 层');
  const body = $('modalBody'); body.innerHTML = '';
  const sub = document.createElement('div'); sub.className = 'msub';
  sub.textContent = '金币 ' + S.gold + ' · 商人只收现钱，买完就跟上队伍';
  body.appendChild(sub);
  const list = document.createElement('div'); list.className = 'uList';
  offers.forEach((of, i) => {
    const row = document.createElement('div'); row.className = 'urow';
    const info = document.createElement('div'); info.className = 'uinfo';
    const nm = document.createElement('div'); nm.className = 'uname'; nm.textContent = of.name + ' · ' + of.price + ' 金';
    const ds = document.createElement('div'); ds.className = 'udesc'; ds.textContent = of.desc;
    info.appendChild(nm); info.appendChild(ds);
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'ubuy';
    if (of.done) { btn.textContent = '已购买'; btn.disabled = true; }
    else {
      btn.textContent = S.gold >= of.price ? '购买' : '金币不够';
      btn.disabled = S.gold < of.price;
      btn.addEventListener('click', () => {
        if (S.gold < of.price || of.done) return;
        S.gold -= of.price; of.done = true;
        const p = cave.player;
        if (of.id === 'mat') { cave.loot[tmat] = (cave.loot[tmat] || 0) + 5 + cave.floor; floatText(p.x, p.y - 50, '+' + MATNAME[tmat] + '×' + (5 + cave.floor), '#c8ffb4', 22, 1); }
        else if (of.id === 'heal') { const h = 35 + cave.floor * 3; p.hp = Math.min(p.maxhp, p.hp + h); floatText(p.x, p.y - 50, '+' + h + ' 生命', '#8cff9a', 22, 1); }
        else {
          const pool = RECIPES.filter(r => recipeUnlocked(r));
          const r = pickOne(pool) || RECIPES[0];
          S.prod[r.id][3] = (S.prod[r.id][3] || 0) + 1;
          floatText(p.x, p.y - 50, '极品 ' + r.name + ' ×1', '#ffe066', 22, 1);
          toast('买到极品：' + r.name + '（已放进店铺货架库存）');
        }
        SFX.cash(); save(); refreshHud(); refreshCaveHud();
        openCaveShop(room);
      });
    }
    row.appendChild(info); row.appendChild(btn); list.appendChild(row);
  });
  body.appendChild(list);
  $('modalFoot').innerHTML = '';
  $('modalFoot').appendChild(bigBtn('离开', () => { closeModal(); }));
}
function openAltarModal(room) {
  if (scene !== 'cave' || modalKind) return;
  openModal('altar', '献血祭坛 · 第 ' + cave.floor + ' 层');
  const body = $('modalBody'); body.innerHTML = '';
  const sub = document.createElement('div'); sub.className = 'msub';
  sub.textContent = '石台上刻着：以血换力，本趟有效。献出 18% 生命上限，换 1 个随机本趟强化。';
  body.appendChild(sub);
  const p = cave.player;
  const cost = Math.max(8, Math.round(p.maxhp * 0.18));
  const foot = $('modalFoot'); foot.innerHTML = '';
  if (p.maxhp - cost < 30) {
    const warn = document.createElement('div'); warn.className = 'msub'; warn.textContent = '生命上限太低，祭坛不再回应。'; body.appendChild(warn);
    foot.appendChild(bigBtn('离开', closeModal));
    return;
  }
  foot.appendChild(bigBtn('献血 -' + cost + ' 上限', () => {
    p.maxhp -= cost; p.hp = Math.min(p.hp, p.maxhp);
    const pool = AUGS.filter(a => (run.taken[a.id] || 0) < a.max);
    if (pool.length) {
      const a = pickOne(pool); applyAug(a);
      floatText(p.x, p.y - 66, '祭坛赐福：' + a.name + '！', '#ff9a7a', 24, 1.4);
      SFX.talent();
    } else { p.hp = Math.min(p.maxhp, p.hp + 30); floatText(p.x, p.y - 66, '祭坛回复 30 生命', '#8cff9a', 22, 1.2); }
    room.used = true; SFX.chest(); closeModal(); refreshCaveHud();
  }));
  foot.appendChild(bigBtn('离开', () => { room.used = true; closeModal(); }));
}
function giveChestRoom(room) {
  const p = cave.player;
  const f = FLOORS[cave.floor - 1];
  SFX.chest();
  burst(512, 390, ['#ffe066', '#fff2b0', '#ffd24d'], 22);
  if (Math.random() < 0.55) {
    const t = f.drops[0][0];
    const n = 3 + Math.floor(Math.random() * 3) + Math.floor(cave.floor / 2);
    if (!gainMat(t, n, 512, 338)) floatText(512, 338, '宝箱房：材料袋已满', '#ffe0a0', 22, 1.2);
    const rare = nextFloorMat(cave.floor, 1);
    if (rare && Math.random() < 0.30) { if (dropMat(rare, 512, 366)) floatText(512, 366, '意外收获：' + MATNAME[rare] + ' ×1', '#ffe066', 20, 1.5); }
  } else {
    const pool = RECIPES.filter(r => recipeUnlocked(r));
    const r = pickOne(pool) || RECIPES[0];
    const lvl = Math.random() < 0.22 ? RARE_LV : 1 + Math.floor(Math.random() * 3);
    S.prod[r.id][lvl - 1] = (S.prod[r.id][lvl - 1] || 0) + 1;
    floatText(512, 338, '宝箱房：' + r.name + '（' + (lvl === RARE_LV ? '极品' : lvl + '级') + '）×1', '#ffe066', 25, 1.6);
    toast('宝箱房开出成品：' + r.name + '，已放进店铺货架库存');
  }
  save(); refreshHud(); refreshCaveHud();
}
/* ---------- 门牌标志：Boss 骷髅牌 + 红光；支路小图标 ---------- */
const SKULL_M = ['..#######..', '.#########.', '###########', '###.....###', '###.....###', '###########', '.####.####.', '..#######..', '..##.#.##..', '..##.#.##..', '...#####...', '....###....'];
function drawSkull(cx, cy, sc) {
  const ox = cx - 11 * sc / 2, oy = cy - 12 * sc / 2;
  for (let r = 0; r < SKULL_M.length; r++) for (let c2 = 0; c2 < 11; c2++) {
    if (SKULL_M[r][c2] !== '#') continue;
    ctx.fillStyle = (r === 3 || r === 4) ? '#2a0a0a' : '#fff0dc';
    if (r === 3 || r === 4) continue;
    ctx.fillRect(ox + c2 * sc, oy + r * sc, sc + 0.5, sc + 0.5);
  }
  ctx.fillStyle = '#2a0a0a'; ctx.fillRect(ox + 3 * sc, oy + 3 * sc, 5 * sc, 2 * sc);
}
function doorSignPos(room, dir) {
  const b = roomBounds(room);
  if (dir === 'N') return { x: 512, y: b.y0 + 96 };
  if (dir === 'S') return { x: 512, y: b.y1 - 96 };
  if (dir === 'W') return { x: b.x0 + 108, y: 414 - 58 };
  return { x: b.x1 - 108, y: 414 - 58 };
}
function drawBossDoorSign(room, dir) {
  const D = doorPos(room, dir), p = doorSignPos(room, dir);
  const pu = 0.5 + 0.5 * Math.sin(time * 5);
  const w = 116, h = 48, x = p.x - w / 2, y = p.y - h / 2;
  ctx.save();
  const g = ctx.createRadialGradient(p.x, p.y, 6, p.x, p.y, 96);
  g.addColorStop(0, 'rgba(255,70,50,' + (0.30 + 0.24 * pu).toFixed(3) + ')'); g.addColorStop(1, 'rgba(255,40,20,0)');
  ctx.fillStyle = g; ctx.fillRect(p.x - 100, p.y - 100, 200, 200);
  rr(x, y, w, h, 9); ctx.fillStyle = 'rgba(36,8,8,.95)'; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = pu > 0.5 ? '#ff7a62' : '#d83a2a'; ctx.stroke();
  rr(x + 4, y + 4, w - 8, h - 8, 5); ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(255,180,150,.42)'; ctx.stroke();
  drawSkull(x + 27, p.y, 1.65);
  txt('BOSS', x + 50, p.y - 1, 23, '#ffe0d0', 'left', 'rgba(24,4,4,.95)');
  // 指向门的小红箭头
  const ang = Math.atan2(D.y - p.y, D.x - p.x);
  ctx.save(); ctx.translate(p.x + Math.cos(ang) * 66, p.y + Math.sin(ang) * 48); ctx.rotate(ang);
  ctx.fillStyle = '#ff6a54'; ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-7, -10); ctx.lineTo(-7, 10); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(40,6,6,.9)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.restore();
  ctx.restore();
}
function drawSpecialDoorSign(room, dir, spec) {
  const D = doorPos(room, dir), p = doorSignPos(room, dir);
  const pu = 0.5 + 0.5 * Math.sin(time * 4 + 1);
  const w = 42, h = 36, x = p.x - w / 2, y = p.y - h / 2;
  ctx.save();
  const g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, 58);
  g.addColorStop(0, hexA(spec.col, 0.20 + 0.14 * pu)); g.addColorStop(1, hexA(spec.col, 0));
  ctx.fillStyle = g; ctx.fillRect(p.x - 60, p.y - 60, 120, 120);
  rr(x, y, w, h, 7); ctx.fillStyle = 'rgba(24,14,8,.94)'; ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = spec.col; ctx.stroke();
  txt(spec.ch, p.x, p.y - 1, 22, spec.txt, 'center', 'rgba(14,8,4,.95)');
  const ang = Math.atan2(D.y - p.y, D.x - p.x);
  ctx.save(); ctx.translate(p.x + Math.cos(ang) * 40, p.y + Math.sin(ang) * 34); ctx.rotate(ang);
  ctx.fillStyle = spec.col; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-6, -8); ctx.lineTo(-6, 8); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
}
/* ---------- 棕色铁栅栏门（仓库 door-data.js → CAVE_DOOR 32×16）+ 火把 ---------- */
const doorCvCache = {};
function doorSprite(tint) {
  const key = tint || 'def';
  if (doorCvCache[key]) return doorCvCache[key];
  const sheet = IMG.tilesets && IMG.tilesets.door; if (!sheet) return null;
  const cv = document.createElement('canvas'); cv.width = 78; cv.height = 39;
  const g = cv.getContext('2d'); g.imageSmoothingEnabled = false;
  g.drawImage(sheet, 0, 0, 32, 16, 0, 0, 78, 39);
  if (tint) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = tint; g.fillRect(0, 0, 78, 39); }
  doorCvCache[key] = cv;
  return cv;
}
function drawCaveTorches(room, t) {
  const sh = roomShape(room);
  for (let i = 0; i < sh.torches.length; i++) {
    const f = sh.torches[i];
    const fl = 0.80 + 0.13 * Math.sin(time * 9.3 + i * 2.1) + 0.07 * Math.sin(time * 17.7 + i * 1.7);
    const R = 184 * fl;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(f.x, f.y + 26, 4, f.x, f.y + 26, R);
    g.addColorStop(0, 'rgba(' + t.glow + ',' + (0.30 * fl).toFixed(3) + ')');
    g.addColorStop(0.42, 'rgba(' + t.glow + ',' + (0.11 * fl).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(' + t.glow + ',0)');
    ctx.fillStyle = g; ctx.fillRect(f.x - R, f.y - R + 26, R * 2, R * 2);
    ctx.restore();
    ctx.save();
    ctx.fillStyle = '#241509'; ctx.fillRect(f.x - 5, f.y + 2, 10, 18);
    ctx.fillStyle = '#5a3a1c'; ctx.fillRect(f.x - 8, f.y + 18, 16, 5);
    ctx.fillStyle = '#8a5a28'; ctx.fillRect(f.x - 4, f.y + 2, 3, 16);
    const fh = 15 + Math.sin(time * 13 + i) * 3.5, fw = 10 + Math.sin(time * 17 + i * 2) * 1.5;
    ctx.fillStyle = '#d8481e'; ctx.beginPath(); ctx.moveTo(f.x - fw / 2, f.y - 2); ctx.lineTo(f.x + fw / 2, f.y - 2); ctx.lineTo(f.x + Math.sin(time * 21 + i) * 2, f.y - 4 - fh); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff9a2a'; ctx.beginPath(); ctx.moveTo(f.x - fw * 0.32, f.y - 2); ctx.lineTo(f.x + fw * 0.32, f.y - 2); ctx.lineTo(f.x + Math.sin(time * 19 + i) * 1.5, f.y - 3 - fh * 0.72); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe9a0'; ctx.fillRect(f.x - 2, f.y - 2 - fh * 0.42, 4, fh * 0.36);
    for (let k = 0; k < 2; k++) {
      const ph = (time * 1.6 + k * 0.5 + i * 0.3) % 1;
      ctx.fillStyle = k ? '#ffd24d' : '#ff8a2a';
      ctx.globalAlpha = (1 - ph) * 0.8;
      ctx.fillRect(f.x + Math.sin(ph * 7 + k * 2 + i) * 6 - 2, f.y - 6 - ph * 34, 4, 4);
    }
    ctx.restore();
  }
}
function drawCaveDoor(room, dir, openK, isBoss, t) {
  const D = doorPos(room, dir);
  const horiz = dir === 'N' || dir === 'S';
  const cv = doorSprite(isBoss ? 'rgba(255,84,52,.55)' : null);
  const gw = 78, gh = 44;
  const rx = horiz ? D.x - gw / 2 : D.x - gh / 2;
  const ry = horiz ? D.y - gh / 2 : D.y - gw / 2;
  const rw = horiz ? gw : gh, rh = horiz ? gh : gw;
  ctx.save();
  // 门洞外沿（凿在岩壁里）
  rr(rx - 6, ry - 6, rw + 12, rh + 12, 10); ctx.fillStyle = 'rgba(10,7,5,.70)'; ctx.fill();
  ctx.lineWidth = 2.5; ctx.strokeStyle = isBoss ? 'rgba(200,70,54,.85)' : 'rgba(130,104,74,.72)'; ctx.stroke();
  rr(rx, ry, rw, rh, 6);
  const grad = horiz ? ctx.createLinearGradient(0, ry, 0, ry + rh) : ctx.createLinearGradient(rx, 0, rx + rw, 0);
  grad.addColorStop(0, '#050403'); grad.addColorStop(1, '#1a120c');
  ctx.fillStyle = grad; ctx.fill();
  // 铁栅栏门：清怪后沿岩壁方向滑出（收进岩石里）
  ctx.save();
  rr(rx, ry, rw, rh, 6); ctx.clip();
  const ease = 1 - Math.pow(1 - clamp(openK, 0, 1), 3);
  const slide = ease * 46;
  ctx.imageSmoothingEnabled = false;
  if (!cv) {
    ctx.fillStyle = '#6a4526';
    for (let i = 0; i < 4; i++) { if (horiz) ctx.fillRect(D.x - 30 + i * 17, D.y - 20 - slide, 8, 40); else ctx.fillRect(D.x - 20 - slide, D.y - 30 + i * 17, 40, 8); }
  } else if (dir === 'N') {
    ctx.drawImage(cv, D.x - 39, D.y - 24 - slide, 78, 39);
  } else if (dir === 'S') {
    ctx.drawImage(cv, D.x - 39, D.y - 17 + slide, 78, 39);
  } else if (dir === 'W') {
    ctx.save(); ctx.translate(D.x + 2 - slide, D.y); ctx.rotate(-Math.PI / 2);
    ctx.drawImage(cv, -39, -19.5, 78, 39); ctx.restore();
  } else {
    ctx.save(); ctx.translate(D.x - 2 + slide, D.y); ctx.rotate(Math.PI / 2);
    ctx.drawImage(cv, -39, -19.5, 78, 39); ctx.restore();
  }
  ctx.restore();
  // 已开门：门洞透光 + 金色箭头
  if (openK > 0.72) {
    const a = clamp((openK - 0.72) / 0.28, 0, 1);
    const pu = 0.6 + 0.4 * Math.sin(time * 5);
    ctx.save(); ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(' + t.glow + ',' + (0.18 + 0.14 * pu).toFixed(3) + ')';
    rr(rx + 2, ry + 2, rw - 4, rh - 4, 5); ctx.fill();
    ctx.translate(D.x, D.y);
    const rot = dir === 'N' ? 0 : dir === 'S' ? Math.PI : dir === 'W' ? -Math.PI / 2 : Math.PI / 2;
    ctx.rotate(rot);
    const bob = Math.sin(time * 5) * 2.5;
    ctx.fillStyle = '#ffe066';
    ctx.beginPath(); ctx.moveTo(0, -22 + bob); ctx.lineTo(-11, -6 + bob); ctx.lineTo(-3.5, -6 + bob); ctx.lineTo(-3.5, 10 + bob); ctx.lineTo(3.5, 10 + bob); ctx.lineTo(3.5, -6 + bob); ctx.lineTo(11, -6 + bob); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(60,30,6,.9)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
function drawCaveRoomStage(c) {
  const t = CAVE_THEMES[c.floor] || CAVE_THEMES[1];
  const room = c.room;
  if (!room) { ctx.fillStyle = t.rockD; ctx.fillRect(0, 0, W, H); return; }
  const sh = roomShape(room);
  const stage = ensureRoomStage(room);
  ctx.drawImage(stage, 0, 0);
  drawRoomFog(0.85, false);
  drawCaveTorches(room, t);
  const locked = !room.cleared;
  const openK = room.cleared ? clamp(room.openT === undefined ? 1 : room.openT, 0, 1) : 0;
  const rooms = c.rooms || [];
  for (const d of room.doors) {
    const toT = rooms[d.to] ? rooms[d.to].type : 'battle';
    const isBoss = toT === 'boss';
    const spec = toT === 'shop' ? { ch: '商', col: '#ffd24d', txt: '#fff0b8' } : toT === 'chest' ? { ch: '宝', col: '#ffa640', txt: '#ffe0a0' } : toT === 'altar' ? { ch: '祭', col: '#c880ff', txt: '#f2d4ff' } : null;
    // Boss 房门：门口红光（进门前一眼看清）
    if (isBoss) {
      const D0 = doorPos(room, d.dir);
      const pu = 0.55 + 0.45 * Math.sin(time * 5);
      ctx.save();
      const gl = ctx.createRadialGradient(D0.x, D0.y, 4, D0.x, D0.y, 118);
      gl.addColorStop(0, 'rgba(255,70,50,' + (0.42 + 0.24 * pu).toFixed(3) + ')');
      gl.addColorStop(0.55, 'rgba(220,40,30,' + (0.08 + 0.12 * pu).toFixed(3) + ')');
      gl.addColorStop(1, 'rgba(180,20,20,0)');
      ctx.fillStyle = gl; ctx.fillRect(D0.x - 120, D0.y - 120, 240, 240);
      ctx.restore();
    }
    drawCaveDoor(room, d.dir, openK, isBoss, t);
    if (isBoss) drawBossDoorSign(room, d.dir);
    else if (spec) drawSpecialDoorSign(room, d.dir, spec);
  }
  if (locked) {
    const b = sh.b;
    ctx.save();
    const tt = (room.type === 'elite' ? '精英房' : room.type === 'boss' ? 'Boss 房' : '战斗房') + ' · 清怪开门';
    const tw = 176, tx = b.x0 + 24, ty = b.y0 + 24;
    rr(tx, ty, tw, 30, 8); ctx.fillStyle = 'rgba(26,14,8,.86)'; ctx.fill(); ctx.strokeStyle = '#c8924a'; ctx.lineWidth = 2; ctx.stroke();
    txt(tt, tx + tw / 2, ty + 15, 16, '#ffe0a8', 'center', null);
    ctx.restore();
  }
}
function drawCaveObstacles() {
  const list = cave.obstacles.filter(o => !o.dead).sort((a, b) => a.y - b.y);
  for (const o of list) {
    const it = CAVE_ITEMS[o.kind] || CAVE_ITEMS.crate;
    if (o.shake > 0) o.shake = Math.max(0, o.shake - 1 / 60);
    ctx.save();
    const sx = o.shake > 0 ? Math.sin(time * 70 + o.seed) * 3 : 0;
    ctx.fillStyle = 'rgba(8,4,2,.34)';
    ctx.beginPath(); ctx.ellipse(o.x, o.y - 2, o.w * 0.44, 7, 0, 0, TAU); ctx.fill();
    const dx = o.x - o.w / 2 + sx, dy = o.y - o.h;
    const ok = drawTileSprite(it.src, it, dx, dy, o.w, o.h);
    if (!ok) { ctx.fillStyle = '#8a8a96'; ctx.fillRect(dx, dy, o.w, o.h); }
    if (o.flash > 0) {
      o.flash = Math.max(0, o.flash - 1 / 60);
      ctx.globalAlpha = clamp(o.flash / 0.14, 0, 1) * 0.75;
      ctx.globalCompositeOperation = 'lighter';
      drawTileSprite(it.src, it, dx, dy, o.w, o.h);
    }
    ctx.restore();
    if (o.hp < o.maxhp) { const w = o.w * 0.72; ctx.fillStyle = 'rgba(18,10,10,.82)'; ctx.fillRect(o.x - w / 2 - 1, o.y - o.h - 12, w + 2, 7); ctx.fillStyle = o.kind === 'rock' ? '#c8d0d8' : '#ffb04d'; ctx.fillRect(o.x - w / 2, o.y - o.h - 11, w * clamp(o.hp / o.maxhp, 0, 1), 5); }
  }
}
function drawCaveRoomProps(c) {
  const room = c.room; if (!room) return;
  const px = 512, py = 410;
  ctx.save();
  if (room.type === 'shop') {
    ctx.fillStyle = 'rgba(10,6,4,.30)'; ctx.beginPath(); ctx.ellipse(px, py + 4, 76, 13, 0, 0, TAU); ctx.fill();
    rr(px - 92, py - 50, 184, 54, 8); ctx.fillStyle = '#8a5a30'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#3b2412'; ctx.stroke();
    ctx.fillStyle = 'rgba(255,228,170,.22)'; ctx.fillRect(px - 86, py - 46, 172, 5);
    const im = NPC_IMG[NPC_FRAME_KEYS.blue[0]];
    if (im) { ctx.imageSmoothingEnabled = false; const h = 100, w = h * im.width / im.height; ctx.drawImage(im, px - w / 2, py - 52 - h + 44, w, h); }
    txt('山洞商人', px, py - 122, 20, '#ffe9a8', 'center', 'rgba(20,12,6,.85)');
  } else if (room.type === 'chest') {
    ctx.fillStyle = 'rgba(10,6,4,.30)'; ctx.beginPath(); ctx.ellipse(px, py + 6, 46, 10, 0, 0, TAU); ctx.fill();
    if (!room.used) { const pu = 0.28 + 0.14 * Math.sin(time * 5); ctx.globalAlpha = pu; ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.arc(px, py - 26, 54, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
    // 完整宝箱：element 行1列3 整格 16×16，×3 放大，不切半
    const bob = room.used ? 0 : Math.sin(time * 3) * 2;
    const ok = drawTileSprite('element', CHEST_SPR, px - 27, py - 54 + bob, 54, 54);
    if (!ok) { rr(px - 44, py - 48, 88, 44, 8); ctx.fillStyle = room.used ? '#8a7a5a' : '#c8924a'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#3b2412'; ctx.stroke(); }
    if (!room.used) txt('走近开启', px, py - 72, 18, '#ffe9a8', 'center', 'rgba(20,12,6,.85)');
  } else if (room.type === 'altar') {
    ctx.fillStyle = 'rgba(10,6,4,.30)'; ctx.beginPath(); ctx.ellipse(px, py + 6, 64, 12, 0, 0, TAU); ctx.fill();
    // 祭坛底座（用神殿石砖纹理）
    const ws = IMG.tilesets && IMG.tilesets.temple;
    rr(px - 54, py - 12, 108, 26, 6); ctx.fillStyle = '#5a4a3e'; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = '#2a1a12'; ctx.stroke();
    if (ws) { ctx.save(); ctx.beginPath(); rr(px - 40, py - 58, 80, 50, 6); ctx.clip(); for (let yy = py - 58; yy < py - 8; yy += 48) ctx.drawImage(ws, 32, 160, 16, 16, px - 40, yy, 48, 48); ctx.restore(); rr(px - 40, py - 58, 80, 50, 6); ctx.lineWidth = 4; ctx.strokeStyle = '#2a1a12'; ctx.stroke(); }
    const gl = 0.55 + 0.35 * Math.sin(time * 4);
    ctx.globalAlpha = gl; ctx.fillStyle = '#ff5a4a'; ctx.beginPath(); ctx.arc(px, py - 62, 17, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1; ctx.strokeStyle = '#ffd0c0'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(px, py - 62, 17, 0, TAU); ctx.stroke();
    txt(room.used ? '祭坛已沉寂' : '献血祭坛（走近）', px, py - 88, 19, '#ffd8c8', 'center', 'rgba(24,10,8,.85)');
  }
  ctx.restore();
}
function initRoomFog(room) {
  const sh = roomShape(room), b = sh.b, R = makeSeededRand(sh.sid * 311 + 7);
  cave.fogs = [];
  for (let i = 0; i < 14; i++) cave.fogs.push({ x: b.x0 + R() * (b.x1 - b.x0), y: b.y0 + 30 + R() * (b.y1 - b.y0 - 40), r: 46 + R() * 92, a: 0.03 + R() * 0.045, vx: (R() - 0.5) * 16, vy: (R() < 0.5 ? -1 : 1) * (2 + R() * 7), seed: R() * 9, ph: R() * 6 });
}
function updateRoomFog(dt) {
  if (!cave.room) return;
  const b = roomBounds(cave.room);
  for (const f of cave.fogs) {
    f.x += f.vx * dt; f.y += f.vy * dt;
    if (f.x < b.x0 - 90) f.x = b.x1 + 50; else if (f.x > b.x1 + 90) f.x = b.x0 - 50;
    if (f.y < b.y0 - 50) f.y = b.y1 + 10; else if (f.y > b.y1 + 60) f.y = b.y0 - 30;
  }
}
function drawRoomFog(mul, front) {
  const t = CAVE_THEMES[cave.floor] || CAVE_THEMES[1];
  ctx.save();
  for (const f of cave.fogs) {
    const a = f.a * mul * (front ? 0.55 : 1) * (0.72 + 0.28 * Math.sin(time * 0.65 + f.ph));
    if (a <= 0.004) continue;
    const r = f.r * (1 + 0.14 * Math.sin(time * 0.45 + f.seed));
    const g = ctx.createRadialGradient(f.x, f.y, 2, f.x, f.y, r);
    g.addColorStop(0, 'rgba(' + t.fogRgb + ',' + a.toFixed(3) + ')');
    g.addColorStop(1, 'rgba(' + t.fogRgb + ',0)');
    ctx.fillStyle = g; ctx.fillRect(f.x - r, f.y - r, r * 2, r * 2);
  }
  ctx.restore();
}
function drawCaveMinimap(c) {
  const rooms = c.rooms; if (!rooms || !rooms.length) return;
  let maxGx = 0, maxGy = 0, minGy = 3;
  for (const r of rooms) { if (r.gx > maxGx) maxGx = r.gx; if (r.gy > maxGy) maxGy = r.gy; if (r.gy < minGy) minGy = r.gy; }
  const cols = maxGx + 1, rows = maxGy - minGy + 1;
  const cw = 14, ch = 13, gapX = 20, gapY = 26;
  const MW = Math.max(150, 16 + cols * gapX), MH = Math.max(92, 20 + rows * gapY);
  const X = W - MW - 14, Y = 12;
  const px = gx => X + 10 + gx * gapX, py = gy => Y + 10 + (gy - minGy) * gapY;
  ctx.save();
  ctx.fillStyle = 'rgba(26,16,8,.88)'; rr(X, Y, MW, MH, 10); ctx.fill();
  ctx.lineWidth = 3; ctx.strokeStyle = '#c8924a'; ctx.stroke();
  // 连线（只画已探索/相邻）
  for (const r of rooms) {
    if (!r.visited) continue;
    for (const d of r.doors) {
      const o = rooms[d.to]; if (!o || r.id > d.to) continue;
      const ax = px(r.gx) + cw / 2, ay = py(r.gy) + ch / 2, bx = px(o.gx) + cw / 2, by = py(o.gy) + ch / 2;
      ctx.strokeStyle = o.visited ? 'rgba(255,214,120,.8)' : 'rgba(150,130,100,.45)';
      ctx.lineWidth = 2; ctx.setLineDash(o.visited ? [] : [3, 3]);
      ctx.beginPath();
      if (r.gx !== o.gx && r.gy !== o.gy) { // 精英→Boss 捷径：折线
        ctx.moveTo(ax, ay); ctx.lineTo(bx, ay); ctx.lineTo(bx, by);
      } else { ctx.moveTo(ax, ay); ctx.lineTo(bx, by); }
      ctx.stroke();
    }
  }
  ctx.setLineDash([]);
  for (const r of rooms) {
    const near = r.visited || rooms.some(q => q.visited && q.doors.some(d => d.to === r.id));
    if (!near) continue;
    const x = px(r.gx), y = py(r.gy), cur = r.id === c.roomIdx;
    const col = r.type === 'boss' ? '#e05a4a' : r.type === 'elite' ? '#e0a03a' : r.type === 'shop' ? '#d8c070' : r.type === 'chest' ? '#e8c860' : r.type === 'altar' ? '#c07ae0' : '#8ab0d8';
    ctx.globalAlpha = r.visited ? 1 : 0.38;
    ctx.fillStyle = r.visited ? (r.cleared ? col : '#4a3630') : '#2a2018';
    rr(x, y, cw, ch, 4); ctx.fill();
    ctx.lineWidth = cur ? 3 : 2; ctx.strokeStyle = cur ? '#ffe066' : 'rgba(16,8,4,.85)'; ctx.stroke();
    if (r.visited) {
      const mark = r.type === 'start' ? '入' : r.type === 'boss' ? '王' : r.type === 'elite' ? '精' : r.type === 'shop' ? '商' : r.type === 'chest' ? '宝' : r.type === 'altar' ? '祭' : '战';
      ctx.fillStyle = r.cleared ? '#2a160a' : '#ffe9b8'; ctx.font = '900 11px "PingFang SC","Microsoft YaHei",sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(mark, x + cw / 2, y + ch / 2 + 0.5);
    }
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = '#f3e3c0'; ctx.font = '800 10px "PingFang SC","Microsoft YaHei",sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText('已探索 ' + rooms.filter(r => r.visited).length + '/' + rooms.length, X + 9, Y + MH - 5);
  ctx.restore();
}
function startCave(floor) {
  if (scene === 'cave') return;
  if (modalKind) return;
  if (ST.forge.busy) { toast('还在锻造中，等做完再进山洞'); return; }
  closeRecipe();
  cave.floor = floor;
  scene = 'cave';
  document.body.classList.add('cave');
  cave.active = true; cave.t = 0; cave.wave = 0; cave.state = 'room'; cave.spawnQ = []; cave.spawnT = 0; cave.breakT = 0;
  cave.enemies = []; cave.shots = []; cave.fireballs = []; cave.drops = []; cave.telegraphs = []; cave.rings = []; cave.fxs = [];
  cave.loot = {}; cave.returned = null; cave.normalDrops = 0; cave.matDrops = 0; cave.chests = 0; cave.augPicked = false;
  cave.kills = 0; cave.atkCd = 0; cave.shake = 0; cave.hurtFlash = 0; cave.banner = ''; cave.bannerT = 0; cave.bannerKind = ''; cave.boss = null;
  cave.cracks = []; cave.coinRain = []; cave.bossIntroT = 0;
  cave.poisons = []; cave.walls = []; cave.chains = []; cave.clones = []; cave.leech = null;
  cave.rooms = genCaveRooms(floor); cave.room = null; cave.roomIdx = 0; cave.obstacles = []; cave.pendingAug = 0; cave.pendingAugT = 0;
  cave.fogs = []; cave.bladeFx = []; cave.breakQ = [];
  runReset();
  run.weapon = null;
  run.dmg *= 1 + 0.08 * talentLv('atk');
  run.rate *= 1 + 0.06 * talentLv('rate');
  run.crit += 0.04 * talentLv('crit');
  run.spd += 0.05 * talentLv('move');
  refreshAugHud();
  const maxhp = 100 + 15 * talentLv('hp');
  Object.assign(cave.player, { x: 512, y: 520, hp: maxhp, maxhp, r: 9, facing: 'down', moving: false, wasMoving: false, walkIdx: 0, walkDist: 0, walkFrame: 0, faceCand: '', faceHold: 0, inv: 0, hurtT: 0, frozen: 0 });
  joy.active = false; joy.dx = 0; joy.dy = 0;
  cave._lx = cave.player.x; cave._ly = cave.player.y;
  enterCaveRoom(0, null);
  openWeaponModal(); // 进洞先 3 选 1 选武器，选完才开始
  refreshCaveHud();
}
function buildWave(floor, wave) { // 兼容旧调试：保留简单波次生成
  const f = FLOORS[floor - 1];
  const arr = [];
  for (let i = 0; i < 8; i++) arr.push({ k: f.pool[Math.floor(Math.random() * f.pool.length)], elite: false });
  return arr;
}
function startWave(i) { // 兼容旧调试入口：直接进当前房间战斗
  if (cave.room) { cave.room.cleared = false; cave.spawnQ = buildRoomWave(cave.room); cave.state = 'spawn'; cave.spawnT = 0.2; refreshCaveHud(); }
}
function spawnBoss() {
  const f = FLOORS[cave.floor - 1], bd = f.boss;
  cave.wave = 5; cave.spawnQ = []; cave.state = 'boss';
  if (cave.room) cave.room.cleared = false;
  const hp = Math.round(bd.hp * (1 + 0.05 * Math.max(0, (cave.rooms || []).filter(r => r.cleared).length - 1)));
  cave.boss = {
    name: bd.name, type: bd.type, key: bd.key, tk: bd.tk, skill: bd.skill, h: bd.h, colors: bd.colors, r: bd.r, dmg: bd.dmg,
    x: 512, y: 408, hp, maxhp: hp, anim: 0, flash: 0, cd: 2.2,
    dash: null, hitCd: 0, dead: false, chargeT: 0, chargeDur: 0.8, seed: rnd(0, 6), skillN: 0,
    summonCd: 5.5, rangedCd: 3.2
  };
  cave.banner = bd.name; cave.bannerT = 1.5; cave.bannerKind = 'boss';
  cave.bossIntroT = 1.5; cave.bossIntroDur = 1.5;
  cave.shake = 26;
  cave.cracks = [];
  for (let i = 0; i < 10; i++) {
    cave.cracks.push({ x: 512, y: 408, a: i / 10 * TAU + rnd(-0.2, 0.2), len: rnd(60, 130), seed: rnd(0, 6), age: 0, dur: 4.5 });
  }
  dustBurst(512, 408, 26);
  SFX.drum();
  refreshCaveHud();
}

function spawnEnemy(kind, fx, fy, elite) {
  const d = EK[kind]; const f = FLOORS[cave.floor - 1];
  let x, y;
  if (fx !== undefined) { x = fx; y = fy; }
  else { const rb0 = cave.room ? roomBounds(cave.room) : ROOM_R; x = rnd(rb0.x0 + 60, rb0.x1 - 60); y = rnd(rb0.y0 + 90, rb0.y1 - 70); }
  const dayMul = 1 + 0.04 * Math.min(25, S.day - 1);
  const cleared = (cave.rooms || []).filter(r => r.cleared).length;
  const roomMul = 1 + 0.09 * cleared;
  let hp = Math.round(d.hp * f.hpMul * dayMul * roomMul);
  let dmg = Math.round(d.dmg * f.dmgMul * (1 + 0.025 * Math.min(25, S.day - 1)) * (1 + 0.06 * cleared));
  let r = d.r, mh = d.mh;
  if (elite) { hp = Math.round(hp * 3.4); dmg = Math.round(dmg * 1.35); r = Math.round(d.r * 1.22); mh = Math.round(d.mh * 1.2); }
  cave.enemies.push({
    kind, x, y, r, sc: 1, sheet: d.sheet || null, mon: d.mon || null, mh, cols: d.cols, hp, maxhp: hp, elite: !!elite,
    dmg, spd: d.spd * f.spdMul * rnd(0.94, 1.06) * (elite ? 1.06 : 1),
    cd: rnd(0, 0.5), anim: rnd(0, 4), walkT: rnd(0, 2), seed: rnd(0, 6), kbx: 0, kby: 0, row: 0, flash: 0, frozen: 0, dead: false, shootCd: elite ? rnd(1.4, 2.4) : 0, summoned: false
  });
}
function nearestEnemy(x, y) {
  let best = null, bd = 1e9;
  for (const e of cave.enemies) { if (e.dead) continue; const d = Math.hypot(e.x - x, e.y - y); if (d < bd) { bd = d; best = e; } }
  return best;
}
function rollDrop() {
  const drops = FLOORS[cave.floor - 1].drops;
  let r = Math.random(), acc = 0;
  for (const it of drops) { acc += it[1]; if (r <= acc) return it[0]; }
  return drops[0][0];
}

function killEnemy(e) {
  if (e.dead) return;
  e.dead = true; cave.kills++; S.kills++;
  if (talentLv('leech')) { const pl = cave.player; pl.hp = Math.min(pl.maxhp, pl.hp + talentLv('leech')); }
  SFX.kill();
  // 死亡像素粒子：怪物配色方块碎块 + 白色闪粒 + 小尘团
  const mh = e.mh || 60, cols = (e.cols || ['#ff6a5a', '#ffb0a0', '#ffe066', '#fff2d0']);
  pxBurst(e.x, e.y - mh * 0.45, cols, e.elite ? 36 : 24, { smin: 60, smax: 300, g: 360, sizeMin: 3, sizeMax: 9, lifeMin: 0.32, lifeMax: 0.8, up: 70, spread: mh * 0.24 });
  pxBurst(e.x, e.y - mh * 0.45, ['#ffffff', '#fff2d0'], 8, { smin: 60, smax: 220, g: 240, sizeMin: 2, sizeMax: 5, lifeMin: 0.2, lifeMax: 0.45, up: 50, spread: mh * 0.16 });
  dustBurst(e.x, e.y - 2, 7);
  const addDrop = (type, kind) => {
    cave.drops.push({ kind: kind || 'mat', type, x: e.x + rnd(-10, 10), y: e.y - 12 + rnd(-8, 8), z: 12, age: 0, vx: rnd(-70, 70), vy: rnd(-70, 70), vz: rnd(120, 200), landed: false, mag: false, dead: false, seed: rnd(0, 6) });
  };
  // 材料：约 42% 掉 1 个、其中约四分之一掉 2 个；总量受 caveMatCap（一趟 20-30）控制
  if ((cave.matDrops || 0) < caveMatCap()) {
    const roll = Math.random() / (1 + 0.08 * talentLv('gather'));
    let n = roll < 0.10 ? 2 : (roll < 0.42 ? 1 : 0);
    if (run.harvest && Math.random() < 0.5 * run.harvest) n += 1; // 局内「满载」
    for (let i = 0; i < n; i++) dropMat(rollDrop(), e.x + rnd(-10, 10), e.y - 12 + rnd(-8, 8));
  }
  // 小概率掉后面层的稀有材料：下一层 2%，下下层 0.5%；精英必掉 1 个下一层材料
  const r1 = nextFloorMat(cave.floor, 1), r2 = nextFloorMat(cave.floor, 2);
  if (r1 && Math.random() < 0.02) dropMat(r1, e.x, e.y);
  if (r2 && Math.random() < 0.005) dropMat(r2, e.x, e.y);
  if (e.elite && r1) dropMat(r1, e.x, e.y);
  if (Math.random() < (e.elite ? 0.55 : 0.03) + 0.06 * (run.heartUp || 0)) addDrop(null, 'heart');
  if (Math.random() < (e.elite ? 0.55 : 0.03) + 0.06 * (run.chestUp || 0)) addDrop(null, 'chest');
  const gained = Math.floor(S.kills / 200);
  if (gained > S.killsClaimed) {
    const add = gained - S.killsClaimed; S.killsClaimed = gained; S.tp += add;
    toast('累计击杀 ' + (gained * 200) + '！天赋点 +' + add);
    SFX.talent(); save();
  }
}
function collect(type, x, y) {
  cave.loot[type] = (cave.loot[type] || 0) + 1;
  SFX.pickup();
  floatText(x, y - 18, '+' + MATNAME[type], '#c8ffb4', 20, 0.75);
  capPush(flyIcons, { key: MATICON[type], x, y, tx: 884, ty: 46, t: 0, dur: 0.45 }, MAX_FLY_ICONS);
  refreshCaveHud();
}
function hurtPlayer(dmg) {
  const p = cave.player;
  if (p.inv > 0 || cave.state === 'done' || scene !== 'cave') return false;
  p.hp = Math.max(0, p.hp - dmg); p.inv = 0.6; p.hurtT = 0.35;
  cave.shake = Math.max(cave.shake, 14); cave.hurtFlash = 0.6;
  SFX.hurt();
  floatText(p.x, p.y - 50, '-' + dmg, '#ff8a7a', 22, 0.8);
  refreshCaveHud();
  if (p.hp <= 0) { endCave('dead'); return true; }
  return false;
}
function addTelegraph(x, y, r, dur, onEnd) {
  cave.telegraphs.push({ x, y, r, t: 0, dur, onEnd });
}
function bossDashAt(b, tx, ty, warnDur, dashDur, dmg) {
  const rb0 = cave.room ? roomBounds(cave.room) : ROOM_R;
  tx = clamp(tx, rb0.x0 + 66, rb0.x1 - 66); ty = clamp(ty, rb0.y0 + 66, rb0.y1 - 66);
  b.chargeT = warnDur; b.chargeDur = warnDur; // 预警期间压扁蓄力
  SFX.warn();
  addTelegraph(tx, ty, 48, warnDur, () => {
    if (scene !== 'cave' || b.dead) return;
    SFX.boom(); cave.shake = Math.max(cave.shake, 10);
    b.dash = { sx: b.x, sy: b.y, tx, ty, t: 0, dur: dashDur, dmg, hit: false };
  });
}
function bossSummon(b, kind, n) {
  const cap = 10; // 场上 Boss 召唤的小怪上限 10 只
  const alive = cave.enemies.filter(e => !e.dead && e.summoned).length;
  const can = Math.min(n === undefined ? 2 : n, Math.max(0, cap - alive));
  if (can <= 0) return 0;
  SFX.warn();
  floatText(b.x, b.y - 96, '召唤帮手！', '#ffd0a0', 22, 1.1);
  burst(b.x, b.y - 40, ['#ff9a5a', '#ffe066'], 14);
  const rb0 = cave.room ? roomBounds(cave.room) : ROOM_R;
  for (let i = 0; i < can; i++) {
    spawnEnemy(kind, clamp(b.x + rnd(-96, 96), rb0.x0 + 60, rb0.x1 - 60), clamp(b.y + rnd(-30, 70), rb0.y0 + 70, rb0.y1 - 70));
    const e = cave.enemies[cave.enemies.length - 1];
    if (e) e.summoned = true;
  }
  return can;
}
/* ---------- Boss 远程技能：火球雨 / 毒液弹 / 环形弹幕（全部带红圈预警 + 特效） ---------- */
function bossVolleyFire(b) {
  const p = cave.player, rb0 = cave.room ? roomBounds(cave.room) : ROOM_R;
  SFX.warn(); floatText(b.x, b.y - 86, '火球弹幕！', '#ffb07a', 22, 1.0);
  const pts = [{ x: p.x, y: p.y }];
  for (let i = 0; i < 3; i++) pts.push({ x: clamp(p.x + rnd(-150, 150), rb0.x0 + 60, rb0.x1 - 60), y: clamp(p.y + rnd(-110, 110), rb0.y0 + 70, rb0.y1 - 60) });
  for (const pt of pts) {
    addTelegraph(pt.x, pt.y, 52, 0.85, () => {
      if (scene !== 'cave' || b.dead) return;
      SFX.boom(); cave.shake = Math.max(cave.shake, 8);
      pxBurst(pt.x, pt.y, ['#ff7a2a', '#ffd24d', '#ffb03a', '#fff0a0'], 16, { smin: 60, smax: 270, g: 120, sizeMin: 4, sizeMax: 9, lifeMin: 0.25, lifeMax: 0.55, spread: 16 });
      const pp = cave.player;
      if (Math.hypot(pp.x - pt.x, pp.y - pt.y) < 58) hurtPlayer(Math.round(b.dmg * 0.85));
      for (let i = 0; i < 4; i++) {
        const a = i / 4 * TAU + rnd(0, 0.6);
        capPush(cave.fireballs, { x: pt.x + Math.cos(a) * 14, y: pt.y + Math.sin(a) * 14, vx: Math.cos(a) * 205, vy: Math.sin(a) * 205, r: 8, dmg: Math.max(4, Math.round(b.dmg * 0.55)), t: 0, seed: rnd(0, 6), kind: 'fire' }, MAX_FIREBALLS);
      }
    });
  }
  b.chargeT = 0.72; b.chargeDur = 0.72;
}
function bossVolleyPoison(b) {
  const p = cave.player, rb0 = cave.room ? roomBounds(cave.room) : ROOM_R;
  SFX.warn(); floatText(b.x, b.y - 86, '毒液弹！', '#a6ff7a', 22, 1.0);
  const pts = [{ x: p.x, y: p.y }, { x: p.x + rnd(-100, 100), y: p.y + rnd(-80, 80) }, { x: p.x + rnd(-100, 100), y: p.y + rnd(-80, 80) }];
  for (const pt of pts) {
    pt.x = clamp(pt.x, rb0.x0 + 52, rb0.x1 - 52); pt.y = clamp(pt.y, rb0.y0 + 58, rb0.y1 - 52);
    addTelegraph(pt.x, pt.y, 50, 0.9, () => {
      if (scene !== 'cave' || b.dead) return;
      SFX.boom();
      pxBurst(pt.x, pt.y, ['#a6ff7a', '#3fa84a', '#d6ff9a', '#4a9a3a'], 14, { smin: 50, smax: 230, g: 160, sizeMin: 4, sizeMax: 8, lifeMin: 0.25, lifeMax: 0.55, spread: 14 });
      cave.poisons.push({ x: pt.x, y: pt.y, r: 56, t: 0, dur: 3.6, tick: 0.2, dmg: Math.max(4, Math.round(b.dmg * 0.42)), seed: rnd(0, 6) });
      const pp = cave.player;
      if (Math.hypot(pp.x - pt.x, pp.y - pt.y) < 54) hurtPlayer(Math.round(b.dmg * 0.6));
    });
  }
  b.chargeT = 0.72; b.chargeDur = 0.72;
}
function bossRingVolley(b) {
  SFX.warn(); floatText(b.x, b.y - 86, '环形弹幕！', '#d0b0ff', 22, 1.0);
  b.chargeT = 0.82; b.chargeDur = 0.82;
  cave.rings.push({ x: b.x, y: b.y - 30, r: 18, max: 114, t: 0, dur: 0.82, color: '#ff7a5a' });
  addTelegraph(b.x, b.y - 30, 92, 0.82, () => {
    if (scene !== 'cave' || b.dead) return;
    SFX.boom(); cave.shake = Math.max(cave.shake, 8);
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + rnd(-0.08, 0.08);
      capPush(cave.fireballs, { x: b.x + Math.cos(a) * 26, y: b.y - 30 + Math.sin(a) * 26, vx: Math.cos(a) * 195, vy: Math.sin(a) * 195, r: 9, dmg: Math.max(4, Math.round(b.dmg * 0.55)), t: 0, seed: rnd(0, 6), kind: 'orb' }, MAX_FIREBALLS);
    }
  });
}
function bossRanged(b) {
  const r = Math.random();
  if (r < 0.36) bossVolleyFire(b);
  else if (r < 0.68) bossVolleyPoison(b);
  else bossRingVolley(b);
}
function bossFan(b) {
  const p = cave.player;
  const ang = Math.atan2(p.y - (b.y - 30), p.x - b.x);
  for (let i = -2; i <= 2; i++) {
    const a = ang + i * 0.22;
    capPush(cave.fireballs, { x: b.x + Math.cos(a) * 18, y: b.y - 30 + Math.sin(a) * 18, vx: Math.cos(a) * 230, vy: Math.sin(a) * 230, r: 8, dmg: Math.max(4, Math.round(b.dmg * 0.7)), t: 0, seed: rnd(0, 6) }, MAX_FIREBALLS);
  }
  SFX.warn();
}
function startBossSkill(b) {
  const p = cave.player, f = FLOORS[cave.floor - 1];
  b.skillN = (b.skillN || 0) + 1;
  const rage = b.hp < b.maxhp * 0.45 ? 0.70 : 0.86;
  b.cd = (3.2 + Math.random() * 0.5) * rage;
  b.chargeT = 0.55; b.chargeDur = 0.55;
  const pool = f.pool;
  const pickK = () => pool[Math.floor(Math.random() * pool.length)];
  const skill = b.skill || 'dash';
  if (skill === 'dash') {
    b.cd *= 0.9;
    bossDashAt(b, p.x, p.y, 0.9, 0.32, Math.round(b.dmg * 1.15));
  } else if (skill === 'summon') {
    b.cd = 4.2 * rage;
    bossVolleyPoison(b);
  } else if (skill === 'poison') {
    b.cd = 3.8 * rage;
    SFX.warn(); floatText(b.x, b.y - 78, '毒沼！', '#a6ff7a', 22, 1.0);
    for (let i = 0; i < 5; i++) {
      const ang = rnd(0, TAU), rad = i === 0 ? 0 : rnd(55, 190);
      const tx = clamp(p.x + Math.cos(ang) * rad, 70, W - 70), ty = clamp(p.y + Math.sin(ang) * rad, 130, H - 60);
      cave.poisons.push({ x: tx, y: ty, r: 60, t: 0, dur: 4.0, tick: 0.2, dmg: Math.max(4, Math.round(b.dmg * 0.42)), seed: rnd(0, 6) });
    }
  } else if (skill === 'barrage') {
    b.cd = 3.4 * rage;
    SFX.warn();
    const ang0 = Math.atan2(p.y - (b.y - 30), p.x - b.x);
    const n = 12;
    for (let i = 0; i < n; i++) {
      const a = ang0 + (i - (n - 1) / 2) * (TAU / n * 0.85);
      capPush(cave.fireballs, { x: b.x + Math.cos(a) * 18, y: b.y - 30 + Math.sin(a) * 18, vx: Math.cos(a) * 225, vy: Math.sin(a) * 225, r: 8, dmg: Math.max(5, Math.round(b.dmg * 0.75)), t: 0, seed: rnd(0, 6) }, MAX_FIREBALLS);
    }
    addTelegraph(p.x, p.y, 46, 0.75, () => {
      if (scene !== 'cave' || b.dead) return;
      const a = Math.atan2(cave.player.y - (b.y - 30), cave.player.x - b.x);
      for (let i = -1; i <= 1; i++) capPush(cave.fireballs, { x: b.x + Math.cos(a + i * 0.12) * 18, y: b.y - 30 + Math.sin(a + i * 0.12) * 18, vx: Math.cos(a + i * 0.12) * 250, vy: Math.sin(a + i * 0.12) * 250, r: 8, dmg: Math.max(5, Math.round(b.dmg * 0.75)), t: 0, seed: rnd(0, 6) }, MAX_FIREBALLS);
    });
  } else if (skill === 'freeze') {
    b.cd = 4.2 * rage;
    SFX.warn(); floatText(b.x, b.y - 78, '冰封！', '#bfe8ff', 22, 1.0);
    const ang0 = Math.atan2(p.y - (b.y - 30), p.x - b.x);
    for (let i = -2; i <= 2; i++) {
      const a = ang0 + i * 0.16;
      capPush(cave.fireballs, { x: b.x + Math.cos(a) * 18, y: b.y - 30 + Math.sin(a) * 18, vx: Math.cos(a) * 205, vy: Math.sin(a) * 205, r: 10, dmg: Math.max(4, Math.round(b.dmg * 0.55)), ice: true, t: 0, seed: rnd(0, 6) }, MAX_FIREBALLS);
    }
    cave.rings.push({ x: b.x, y: b.y - 20, r: 20, max: 120, t: 0, dur: 0.5, color: '#a8e0ff' });
  } else if (skill === 'chain') {
    b.cd = 3.2 * rage;
    SFX.warn(); floatText(b.x, b.y - 78, '雷链！', '#ffe066', 22, 1.0);
    const tx = p.x, ty = p.y;
    addTelegraph(tx, ty, 70, 0.85, () => {
      if (scene !== 'cave' || b.dead) return;
      const pp = cave.player;
      cave.chains.push({ x1: b.x, y1: b.y - 34, x2: pp.x, y2: pp.y - 12, t: 0, dur: 0.38 });
      SFX.thunder(); cave.shake = Math.max(cave.shake, 9);
      pxBurst(pp.x, pp.y - 10, ['#fff6c8', '#ffe066', '#ffffff'], 14, { smin: 60, smax: 240, g: 120, sizeMin: 3, sizeMax: 6, lifeMin: 0.2, lifeMax: 0.45 });
      if (Math.hypot(pp.x - tx, pp.y - ty) < 76) hurtPlayer(Math.round(b.dmg * 1.0));
    });
  } else if (skill === 'clone') {
    b.cd = 5.0 * rage;
    SFX.warn(); floatText(b.x, b.y - 78, '影分身！', '#c8a8ff', 22, 1.0);
    for (let i = 0; i < 2; i++) {
      const chp = Math.round(b.maxhp * 0.05);
      cave.clones.push({
        x: clamp(b.x + (i ? 190 : -190), 60, W - 60), y: clamp(b.y + 30, 140, H - 70),
        t: 0, dur: 6.5, hp: chp, maxhp: chp, dmg: Math.max(4, Math.round(b.dmg * 0.5)),
        r: 24, h: b.h, key: b.key, tk: b.tk, seed: rnd(0, 6), flash: 0, hitCd: 0.4, chargeT: 0, type: ''
      });
    }
  } else if (skill === 'wall') {
    b.cd = 4.4 * rage;
    SFX.warn(); floatText(b.x, b.y - 78, '炎墙！', '#ffb07a', 22, 1.0);
    const dmgW = Math.max(5, Math.round(b.dmg * 0.55));
    const y1 = clamp(p.y - 125, 110, H - 150), y2 = clamp(p.y + 125, 160, H - 70);
    cave.walls.push({ x: 0, y: y1, w: W, h: 44, t: 0, dur: 3.0, dmg: dmgW, seed: rnd(0, 6) });
    cave.walls.push({ x: 0, y: y2, w: W, h: 44, t: 0, dur: 3.0, dmg: dmgW, seed: rnd(0, 6) });
  } else if (skill === 'leech') {
    b.cd = 5.2 * rage;
    SFX.warn(); floatText(b.x, b.y - 78, '吸血！', '#ff9ab0', 22, 1.0);
    cave.leech = { x: b.x, y: b.y - 30, t: 0, dur: 2.8, tick: 0.3, dmg: Math.max(4, Math.round(b.dmg * 0.38)) };
  } else {
    // ult：全屏红圈 + 召唤
    b.cd = 5.4 * rage;
    SFX.warn(); floatText(b.x, b.y - 78, '星陨天罚！', '#d8b0ff', 24, 1.2);
    const dmgU = Math.max(6, Math.round(b.dmg * 0.85));
    for (let i = 0; i < 12; i++) {
      const tx = rnd(60, W - 60), ty = rnd(120, H - 60);
      addTelegraph(tx, ty, 58, 1.3, () => {
        if (scene !== 'cave') return;
        pxBurst(tx, ty, ['#d0a0ff', '#6ac8ff', '#fff2b0', '#ffffff'], 16, { smin: 40, smax: 220, g: 120, sizeMin: 4, sizeMax: 8, lifeMin: 0.25, lifeMax: 0.6 });
        if (Math.hypot(cave.player.x - tx, cave.player.y - ty) < 62) hurtPlayer(dmgU);
      });
    }
    const px = p.x, py = p.y;
    addTelegraph(px, py, 74, 1.1, () => { if (scene === 'cave' && Math.hypot(cave.player.x - px, cave.player.y - py) < 78) hurtPlayer(dmgU); });
  }
}
function updateBoss(dt) {
  const b = cave.boss, p = cave.player;
  if (!b || b.dead) return;
  b.anim += dt * 3.0;
  if (b.flash > 0) b.flash -= dt;
  if (b.hitCd > 0) b.hitCd -= dt;
  if (b.chargeT > 0) b.chargeT = Math.max(0, b.chargeT - dt);
  if (cave.bossIntroT > 0) return;
  if (b.summonCd === undefined) b.summonCd = 5.5;
  if (b.rangedCd === undefined) b.rangedCd = 3.2;
  // 召唤：每 12 秒一次，每次 2 只，场上召唤怪上限 10 只
  b.summonCd -= dt;
  if (b.summonCd <= 0) {
    b.summonCd = 12;
    const poolS = FLOORS[cave.floor - 1].pool;
    bossSummon(b, poolS[Math.floor(Math.random() * poolS.length)], 2);
  }
  if (b.dash) {
    const d = b.dash; d.t += dt;
    const k = clamp(d.t / d.dur, 0, 1);
    b.x = d.sx + (d.tx - d.sx) * k; b.y = d.sy + (d.ty - d.sy) * k;
    if (!d.hit && Math.hypot(p.x - b.x, p.y - b.y) < b.r + p.r + 8) { d.hit = true; hurtPlayer(d.dmg); }
    if (k >= 1) b.dash = null;
    return;
  }
  // 远程技能：火球 / 毒液 / 弹幕（红圈预警），约 4.6-5.8 秒一次，与近身技能交错
  b.rangedCd -= dt;
  if (b.rangedCd <= 0) { b.rangedCd = 4.6 + Math.random() * 1.2; bossRanged(b); }
  b.cd -= dt * 1.15;
  if (b.cd <= 0) startBossSkill(b);
  if (b.hitCd <= 0 && Math.hypot(p.x - b.x, p.y - b.y) < b.r + p.r) {
    b.hitCd = 1.0; hurtPlayer(Math.max(3, Math.round(b.dmg * 0.5)));
  }
}

function killBoss(b) {
  if (b.dead) return;
  b.dead = true;
  for (const e of cave.enemies) { if (!e.dead) { e.dead = true; burst(e.x, e.y - 10, ['#ffe066', '#ff9a5a'], 8); } }
  cave.enemies = [];
  cave.telegraphs = []; cave.fireballs = []; cave.rings = [];
  cave.poisons = []; cave.walls = []; cave.chains = []; cave.clones = []; cave.leech = null;
  SFX.bossDie(); cave.shake = 26;
  const bh = b.h || 115;
  addCaveFx('fx-explosion', b.x, b.y - bh * 0.42, 0.55, bh * 1.8);
  pxBurst(b.x, b.y - bh * 0.4, b.colors || ['#ffe066', '#ff9a3a', '#fff2b0'], 70, { smin: 60, smax: 380, g: 300, sizeMin: 4, sizeMax: 11, lifeMin: 0.5, lifeMax: 1.2, spread: 32 });
  pxBurst(b.x, b.y - bh * 0.38, ['#ffffff', '#fff2b0', '#ffd24d'], 26, { smin: 50, smax: 280, g: 200, sizeMin: 3, sizeMax: 8, lifeMin: 0.4, lifeMax: 0.9, spread: 28 });
  cave.coinRain = [];
  for (let i = 0; i < MAX_COIN_RAIN; i++) cave.coinRain.push({ x: rnd(50, W - 50), y: rnd(-240, -10), vy: rnd(180, 340), vx: rnd(-28, 28), rot: rnd(0, 6), spin: rnd(-7, 7), life: 0, max: 3.4 });
  floatText(b.x, b.y - bh * 0.62, b.name + ' 被击败！', '#ffe066', 30, 1.8);
  const loot = FLOORS[cave.floor - 1].bossLoot;
  let total = 0;
  for (const k in loot) {
    const n = loot[k];
    cave.loot[k] = (cave.loot[k] || 0) + n; total += n;
    capPush(flyIcons, { key: MATICON[k], x: b.x + rnd(-30, 30), y: b.y - bh * 0.4, tx: 884, ty: 46, t: 0, dur: 0.6 }, MAX_FLY_ICONS);
  }
  floatText(b.x, b.y - bh * 0.5, '掉落大包 ×' + total, '#c8ffb4', 23, 1.7);
  checkUnlocks();
  // Boss 必掉 2 个宝箱
  const bossChestN = 2 + (hasTalent('fight2') ? 1 : 0); // 天赋「宝箱嗅觉」Boss 多掉 1 个宝箱
  for (let i = 0; i < bossChestN; i++) cave.drops.push({ kind: 'chest', type: null, x: b.x + rnd(-46, 46), y: b.y + rnd(-10, 20), z: 16, age: 0, vx: rnd(-60, 60), vy: rnd(-60, 60), vz: rnd(150, 230), landed: false, mag: false, dead: false, seed: rnd(0, 6) });
  if (cave.room) cave.room.cleared = true;
  S.tp += 1;
  floatText(b.x, b.y - bh * 0.78, '天赋点 +1', '#ffe066', 26, 1.7);
  if (!S.firstClear[cave.floor - 1]) {
    S.firstClear[cave.floor - 1] = true; S.tp += 1;
    toast('首通奖励：天赋点 +1');
  }
  S.kills += 1;
  save();
  checkUnlocks();
  refreshCaveHud();
  cave.state = 'done'; cave.doneT = 2.4;
}
function endCave(reason) {
  if (scene !== 'cave') return;
  cave.active = false; scene = 'camp';
  document.body.classList.remove('cave');
  joy.active = false; joy.dx = 0; joy.dy = 0;
  const kept = {};
  for (const m of MATS) {
    const n = cave.loot[m.k] || 0;
    const add = Math.floor(n * (reason === 'clear' ? 1 : 0.5) * (1 + (hasTalent('fight3') ? 0.2 : 0)) * (1 + 0.05 * talentLv('warehouse'))); // 满载而归 +20% · 仓库扩容 +5%/级
    kept[m.k] = add;
    if (add > 0) S.mats[m.k] = (S.mats[m.k] || 0) + add;
  }
  cave.returned = kept;
  save();
  checkUnlocks();
  if (reason === 'clear') SFX.win();
  changing = null;
  hero.outfit = 'combat';
  hero.x = 150; hero.y = 184; hero.facing = 'down'; hero.moving = false; hero.wasMoving = false;
  hero.walkFrame = 0; hero.walkIdx = 0; hero.walkDist = 0;
  hideAct();
  const wasNight = S.night;
  afterSummary = () => {
    hero.outfit = 'shop';
    hero.facing = 'down';
    hero.walkFrame = 0;
    SFX.sign();
    refreshHud();
    if (wasNight) sleepNextDay('从山洞回来倒头就睡…第 ' + (S.day + 1) + ' 天开始了');
    else toast('从山洞回来了，继续备货吧');
  };
  showSummary(reason);
}

function openAugModal() {
  const w = run.weapon || 'shuriken';
  const pools = augPoolForWeapon(w);
  const avail = pools.avail;
  if (!avail.length) return;
  const picked = [];
  const take = (src, n) => {
    let tries = 0;
    while (picked.length < 3 && n > 0 && tries < 40) {
      tries++;
      const pool = src.filter(a => !picked.includes(a));
      if (!pool.length) break;
      picked.push(pool[Math.floor(Math.random() * pool.length)]);
      n--;
    }
  };
  take(pools.wpool, 2);
  take(pools.ppool, 3 - picked.length);
  take(avail, 3 - picked.length);
  for (let i = picked.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); const t2 = picked[i]; picked[i] = picked[j]; picked[j] = t2; }
  const pick = picked.slice(0, 3);
  openModal('aug', (cave.room && cave.room.type === 'elite' ? '精英房清空' : '房间清空') + ' · 三选一');
  const body = $('modalBody');
  const sub = document.createElement('div'); sub.className = 'msub';
  const wname = WEAPONS[w] ? WEAPONS[w].name : '手里剑';
  sub.textContent = '当前武器：' + wname + ' · 优先出匹配流派，也会混入材料 / 宝箱 / 爱心产出强化（本趟有效）';
  body.appendChild(sub);
  const row = document.createElement('div'); row.className = 'augRow';
  pick.forEach(a => {
    const n = run.taken[a.id] || 0;
    const card = document.createElement('button'); card.type = 'button'; card.className = 'augCard';
    const ic = document.createElement('div'); ic.className = 'augIcon'; ic.textContent = a.icon;
    const nm = document.createElement('div'); nm.className = 'augName'; nm.textContent = a.name;
    const lv = document.createElement('div'); lv.className = 'augLv'; lv.textContent = n ? 'Lv.' + n + ' → Lv.' + (n + 1) : '新流派';
    const ds = document.createElement('div'); ds.className = 'augDesc'; ds.textContent = a.desc;
    card.appendChild(ic); card.appendChild(nm); card.appendChild(lv); card.appendChild(ds);
    card.addEventListener('click', () => {
      applyAug(a);
      closeModal();
      SFX.aug();
      floatText(cave.player.x, cave.player.y - 76, a.name + '！', '#ffe066', 24, 1.1);
    });
    row.appendChild(card);
  });
  body.appendChild(row);
  $('modalFoot').innerHTML = '';
  SFX.ding();
}
function addCaveFx(key, x, y, dur, size, rot) {
  const c = cave;
  if (c.fxs.length >= 24) return;
  let n = 0; for (const f of c.fxs) if (f.key === key) n++;
  if (n >= (key === 'fx-slash' ? 5 : 3)) return;
  c.fxs.push({ key, x, y, t: 0, dur, size, rot: rot || 0 });
}
function openChest(x, y) {
  cave.chests = (cave.chests || 0) + 1;
  const p = cave.player;
  const pool = AUGS.filter(a => (run.taken[a.id] || 0) < a.max);
  if (pool.length && Math.random() < 0.5) {
    const a = pool[Math.floor(Math.random() * pool.length)];
    applyAug(a);
    floatText(x, y - 26, '宝箱：' + a.name + '！', '#ffe066', 23, 1.4);
    burst(x, y - 14, ['#ffe066', '#fff2b0', '#ffd24d'], 14);
  } else {
    const t = rollDrop();
    const n = Math.round((2 + Math.floor(Math.random() * 3)) * (1 + 0.1 * talentLv('luck')));
    if (!gainMat(t, n, x, y - 26)) floatText(x, y - 26, '宝箱：' + MATNAME[t] + '（背包满了）', '#ffe0a0', 20, 1.1);
    burst(x, y - 14, ['#c8ffb4', '#8cff9a', '#fff2b0'], 12);
    rollRareDrop(x, y - 14);
    refreshCaveHud();
  }
  SFX.chest();
}
function drawShotSprite(s) {
  if (s.w === 'kunai') {
    icon('kunai', s.x, s.y, 24, 1, (s.ang || 0) + 0.78);
  } else if (s.w === 'qi') {
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(s.ang || 0);
    ctx.globalAlpha = clamp(1 - s.t / (s.life || 0.85), 0, 1) * 0.95 + 0.05;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(140,220,255,.32)'; ctx.lineWidth = 20;
    ctx.beginPath(); ctx.arc(-12, 0, 24, -0.95, 0.95); ctx.stroke();
    ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(-12, 0, 24, -0.95, 0.95); ctx.stroke();
    ctx.strokeStyle = '#8fd8ff'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(-12, 0, 31, -0.8, 0.8); ctx.stroke();
    ctx.restore();
  } else {
    icon('shuriken', s.x, s.y, 18, 1, s.rot);
  }
}
function drawBladeFx() {
  for (const bf of (cave.bladeFx || [])) {
    const k = clamp(bf.t / bf.dur, 0, 1);
    ctx.save(); ctx.translate(bf.x, bf.y); ctx.rotate(bf.ang);
    ctx.globalAlpha = (1 - k) * 0.95; ctx.lineCap = 'round';
    const sweep = bf.half * (0.55 + 0.45 * k);
    ctx.strokeStyle = 'rgba(255,240,180,.26)'; ctx.lineWidth = 34;
    ctx.beginPath(); ctx.arc(0, 0, bf.reach * 0.72, -sweep, sweep); ctx.stroke();
    ctx.strokeStyle = '#fff6d8'; ctx.lineWidth = 12;
    ctx.beginPath(); ctx.arc(0, 0, bf.reach * 0.8, -sweep * 0.85, sweep * 0.85); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,210,77,.9)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, bf.reach * 0.9, -sweep, sweep); ctx.stroke();
    ctx.restore();
  }
}
function bladeConeHit(p, base, reach, half, x, y, r) {
  const dx = x - p.x, dy = y - (p.y - 8), d = Math.hypot(dx, dy);
  if (d > reach + r) return false;
  if (d < 34) return true;
  let da = Math.atan2(dy, dx) - base; da = Math.atan2(Math.sin(da), Math.cos(da));
  return Math.abs(da) <= half;
}
function shurikenAttack(base) {
  const c = cave, p = c.player;
  c.atkCd = 0.5 / run.rate;
  const n = run.mult;
  for (let i = 0; i < n; i++) {
    const ang = base + (i - (n - 1) / 2) * 0.17;
    let dmg = 14 * run.dmg;
    const crit = Math.random() < run.crit;
    if (crit) dmg *= run.critDmg;
    capPush(c.shots, { x: p.x + Math.cos(ang) * 14, y: p.y - 16 + Math.sin(ang) * 14, vx: Math.cos(ang) * 660, vy: Math.sin(ang) * 660, dmg: Math.round(dmg), crit, r: 8, t: 0, rot: 0, dead: false, w: 'shuriken', ang }, MAX_SHOTS);
  }
  for (let i = 0; i < (run.clone || 0); i++) {
    const ang2 = base + (i % 2 ? -0.62 : 0.62) + Math.PI * 0.1;
    capPush(c.shots, { x: p.x + Math.cos(ang2) * 16, y: p.y - 16 + Math.sin(ang2) * 16, vx: Math.cos(ang2) * 660, vy: Math.sin(ang2) * 660, dmg: Math.round(14 * run.dmg * 0.6), crit: false, r: 7, t: 0, rot: 0, dead: false, clone: true, w: 'shuriken', ang: ang2 }, MAX_SHOTS);
  }
  addCaveFx('fx-slash', p.x + Math.cos(base) * 36, p.y - 22 + Math.sin(base) * 36, 0.16, 56, base);
  SFX.slash();
}
function kunaiAttack(base) {
  const c = cave, p = c.player;
  c.atkCd = 0.44 / run.rate;
  let dmg = 12 * run.dmg;
  const crit = Math.random() < (run.crit + 0.08);
  if (crit) dmg *= run.critDmg;
  const pierce = 2 + (run.pierce || 0);
  capPush(c.shots, { x: p.x + Math.cos(base) * 14, y: p.y - 16 + Math.sin(base) * 14, vx: Math.cos(base) * 760, vy: Math.sin(base) * 760, dmg: Math.round(dmg), crit, r: 7, t: 0, rot: 0, dead: false, w: 'kunai', pierce, hit: [], ang: base }, MAX_SHOTS);
  for (let i = 0; i < (run.clone || 0); i++) {
    const ang2 = base + (i % 2 ? -0.38 : 0.38);
    capPush(c.shots, { x: p.x + Math.cos(ang2) * 16, y: p.y - 16 + Math.sin(ang2) * 16, vx: Math.cos(ang2) * 720, vy: Math.sin(ang2) * 720, dmg: Math.round(12 * run.dmg * 0.6), crit: false, r: 6, t: 0, rot: 0, dead: false, w: 'kunai', pierce: 0, hit: [], clone: true, ang: ang2 }, MAX_SHOTS);
  }
  SFX.slash();
}
function bladeAttack(base) {
  const c = cave, p = c.player;
  c.atkCd = 0.62 / run.rate;
  const reach = 110 * (1 + 0.22 * (run.reach || 0));
  const half = 1.0;
  c.bladeFx.push({ x: p.x, y: p.y - 14, ang: base, t: 0, dur: 0.2, reach, half });
  if (c.bladeFx.length > 5) c.bladeFx.shift();
  SFX.slash();
  c.shake = Math.max(c.shake, 3);
  // 敌人：扇形内的全部命中
  for (const e of c.enemies) {
    if (e.dead) continue;
    if (!bladeConeHit(p, base, reach, half, e.x, e.y - e.mh * 0.45, e.r + 10)) continue;
    let dmg = 24 * run.dmg;
    const crit = Math.random() < (run.crit + 0.04);
    if (crit) dmg *= run.critDmg;
    dmg = Math.round(dmg);
    e.hp -= dmg; e.flash = 0.16; e.kbx += Math.cos(base) * 260; e.kby += Math.sin(base) * 260;
    pxBurst(e.x, e.y - e.mh * 0.45, ['#fff6c8', '#ffd24d', '#ff9a3a', '#ffffff'], 8, { smin: 60, smax: 240, g: 180, sizeMin: 3, sizeMax: 7, lifeMin: 0.16, lifeMax: 0.4 });
    if (crit) { addCaveFx('fx-thunder', e.x, e.y - e.mh * 0.6, 0.3, 78); SFX.thunder(); }
    if (run.frost > 0) { e.frozen = 1.2 + 0.25 * run.frost; addCaveFx('fx-ice', e.x, e.y - e.mh * 0.42, 0.36, 54); }
    if (run.lifesteal > 0) { p.hp = Math.min(p.maxhp, p.hp + Math.max(1, Math.round(dmg * 0.08 * run.lifesteal))); }
    if (run.thunder > 0 && Math.random() < 0.25 * run.thunder) {
      let tg = null, td0 = 270;
      for (const o of c.enemies) { if (o === e || o.dead) continue; const dd = Math.hypot(o.x - e.x, o.y - e.y); if (dd < td0) { td0 = dd; tg = o; } }
      if (tg) { const td = Math.max(4, Math.round(dmg * 0.35 * run.thunder)); addCaveFx('fx-thunder', tg.x, tg.y - tg.mh * 0.5, 0.32, 84); tg.hp -= td; tg.flash = 0.14; floatText(tg.x, tg.y - tg.mh * 0.72 - 8, String(td), '#bfe8ff', 18, 0.5); SFX.thunder(); if (tg.hp <= 0) killEnemy(tg); }
    }
    SFX.hit();
    floatText(e.x + rnd(-8, 8), e.y - e.mh * 0.72 - 8, (crit ? '暴击 ' : '') + dmg, crit ? '#ffd24d' : '#fff2a0', crit ? 23 : 20, 0.6);
    if (e.hp <= 0) killEnemy(e);
  }
  // Boss
  if (c.boss && !c.boss.dead) {
    const b = c.boss, bh = b.h || 270;
    if (bladeConeHit(p, base, reach, half, b.x, b.y - bh * 0.42, b.r + 46)) {
      let dmg = 24 * run.dmg;
      const crit = Math.random() < (run.crit + 0.04);
      if (crit) dmg *= run.critDmg;
      dmg = Math.round(dmg * (1 + 0.10 * talentLv('bossDmg')));
      b.hp -= dmg; b.flash = 0.16;
      pxBurst(b.x + rnd(-16, 16), b.y - bh * 0.42, ['#ffffff', '#fff2b0'].concat(b.colors || []), 8, { smin: 40, smax: 200, g: 220, sizeMin: 3, sizeMax: 6, lifeMin: 0.22, lifeMax: 0.5 });
      if (crit) { addCaveFx('fx-thunder', b.x + rnd(-20, 20), b.y - bh * 0.55, 0.3, 96); SFX.thunder(); }
      if (run.lifesteal > 0) { p.hp = Math.min(p.maxhp, p.hp + Math.max(1, Math.round(dmg * 0.08 * run.lifesteal))); }
      if (run.boom > 0) { addCaveFx('fx-explosion', b.x, b.y - bh * 0.42, 0.4, (62 + 10 * run.boom) * 1.7 * (1 + 0.12 * talentLv('area'))); SFX.explode(); }
      SFX.hit();
      floatText(b.x + rnd(-30, 30), b.y - bh * 0.52 + rnd(-16, 16), (crit ? '暴击 ' : '') + dmg, crit ? '#ffd24d' : '#fff2a0', crit ? 25 : 21, 0.65);
      if (b.hp <= 0) killBoss(b);
    }
  }
  // 障碍：顺手劈碎罐子木箱
  for (const o of c.obstacles) {
    if (o.dead) continue;
    if (bladeConeHit(p, base, reach, half, o.x, o.y - o.h * 0.42, Math.max(o.w, o.h) * 0.46)) damageObstacle(o, Math.round(24 * run.dmg));
  }
  // 刀气（忍刀专属强化）：挥出一道穿透刀气
  const qi = run.qi || 0;
  if (qi > 0) {
    const dmg = Math.round(24 * run.dmg * (0.45 + 0.16 * qi));
    capPush(c.shots, { x: p.x + Math.cos(base) * 28, y: p.y - 16 + Math.sin(base) * 28, vx: Math.cos(base) * 560, vy: Math.sin(base) * 560, dmg, crit: false, r: 16, t: 0, rot: 0, dead: false, w: 'qi', pierce: 99, hit: [], ang: base, life: 0.85 }, MAX_SHOTS);
  }
}
function updateCave(dt) {

  const c = cave, p = c.player;
  if (modalKind) return; // 三选一弹窗时暂停战斗
  c.t += dt;
  let ax = joy.dx, ay = joy.dy;
  if (Math.hypot(ax, ay) < 0.06) { ax = 0; ay = 0; }
  if (keys.left) ax -= 1; if (keys.right) ax += 1; if (keys.up) ay -= 1; if (keys.down) ay += 1;
  const mag0 = Math.hypot(ax, ay);
  if (mag0 > 1) { ax /= mag0; ay /= mag0; }
  // 360 摇杆直接映射速度：无惯性、无加速，抬手即停
  const spd = (p.frozen > 0 ? 0 : 200) * run.spd * clamp(mag0, 0, 1);
  const px0 = c._lx === undefined ? p.x : c._lx, py0 = c._ly === undefined ? p.y : c._ly;
  if (Math.hypot(ax, ay) > 0.05) {
    const rbM = c.room ? roomBounds(c.room) : ROOM_R;
    const nx = clamp(p.x + ax * spd * dt, rbM.x0 + 14, rbM.x1 - 14);
    const ny = clamp(p.y + ay * spd * dt, rbM.y0 + 14, rbM.y1 - 14);
    if ((!c.room || roomIn(c.room, nx, p.y, 9)) && !roomBlocked(nx, p.y, 9)) p.x = nx;
    if ((!c.room || roomIn(c.room, p.x, ny, 9)) && !roomBlocked(p.x, ny, 9)) p.y = ny;
    updateFacing(p, ax, ay, dt);
  } else {
    updateFacing(p, 0, 0, dt);
  }
  const movedNow = Math.hypot(p.x - px0, p.y - py0);
  updateWalkFrames(p, movedNow);
  p.moving = movedNow > 0.01;
  p.wasMoving = p.moving;
  c._lx = p.x; c._ly = p.y;

  if (p.inv > 0) p.inv -= dt;
  if (p.frozen > 0) p.frozen -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;
  if (c.shake > 0) c.shake = Math.max(0, c.shake - dt * 34);
  if (c.hurtFlash > 0) c.hurtFlash = Math.max(0, c.hurtFlash - dt);
  if (c.bannerT > 0) c.bannerT -= dt;
  if (c.bossIntroT > 0) c.bossIntroT = Math.max(0, c.bossIntroT - dt);
  if (c.doorCd > 0) c.doorCd = Math.max(0, c.doorCd - dt);
  if (c.room && c.room.cleared && (c.room.openT || 0) < 1) c.room.openT = Math.min(1, (c.room.openT || 0) + dt / 0.5);
  if (c.roomFade > 0) c.roomFade = Math.max(0, c.roomFade - dt);
  updateRoomFog(dt);
  // 连锁碎裂：排队逐个爆开
  if (c.breakQ && c.breakQ.length) {
    for (let i = c.breakQ.length - 1; i >= 0; i--) {
      const bq = c.breakQ[i]; bq.t -= dt;
      if (bq.t <= 0) { c.breakQ.splice(i, 1); if (!bq.o.dead) breakObstacle(bq.o, true); }
    }
  }
  if (c.bladeFx && c.bladeFx.length) { for (const bf of c.bladeFx) bf.t += dt; c.bladeFx = c.bladeFx.filter(bf => bf.t < bf.dur); }
  for (const cr of c.cracks) cr.age += dt;
  c.cracks = c.cracks.filter(cr => cr.age < cr.dur);
  for (const cn of c.coinRain) { cn.life += dt; cn.y += cn.vy * dt; cn.x += cn.vx * dt; cn.rot += cn.spin * dt; }
  c.coinRain = c.coinRain.filter(cn => cn.life < cn.max && cn.y < H + 40);

  if (c.state === 'spawn') {
    c.spawnT -= dt;
    if (c.spawnT <= 0 && c.spawnQ.length) {
      const q = c.spawnQ.shift();
      spawnEnemy(q.k, q.x, q.y, q.elite);
      c.spawnT = 0.22;
    }
    if (!c.spawnQ.length) c.state = 'fight';
  } else if (c.state === 'fight') {
    if (!c.enemies.length && !c.spawnQ.length) roomClear();
  } else if (c.state === 'cleared') {
    if (c.pendingAugT > 0) {
      c.pendingAugT -= dt;
      if (c.pendingAugT <= 0 && !modalKind) { c.pendingAug = 0; openAugModal(); return; }
    }
  } else if (c.state === 'done') {
    c.doneT -= dt;
    if (c.doneT <= 0) { endCave('clear'); return; }
  } else if (c.state === 'boss') {
    updateBoss(dt);
    if (scene !== 'cave') return;
  }
  // 房间探索：自动事件 / 宝箱房 / 祭坛（走近触发）
  if (!modalKind && c.state === 'room' && c.room) {
    if (c.autoEvent) {
      c.autoT -= dt;
      if (c.autoT <= 0) { const ev = c.autoEvent; c.autoEvent = null; if (ev === 'shop') { openCaveShop(c.room); return; } }
    }
    const rm = c.room;
    if (rm.type === 'chest' && !rm.used && Math.hypot(p.x - 512, p.y - 400) < 94) { rm.used = true; giveChestRoom(rm); }
    else if (rm.type === 'altar' && !rm.used && Math.hypot(p.x - 512, p.y - 400) < 98) { rm.used = true; openAltarModal(rm); return; }
  }
  // 门：房间清空后走到门框内侧就进入相邻房间
  if (c.doorCd <= 0 && c.room && c.room.cleared && !modalKind) {
    const rbD = roomBounds(c.room);
    for (const d of c.room.doors) {
      let hit = false;
      if (d.dir === 'N') hit = p.y <= rbD.y0 + 30 && Math.abs(p.x - 512) < 48;
      else if (d.dir === 'S') hit = p.y >= rbD.y1 - 30 && Math.abs(p.x - 512) < 48;
      else if (d.dir === 'W') hit = p.x <= rbD.x0 + 30 && Math.abs(p.y - 414) < 52;
      else hit = p.x >= rbD.x1 - 30 && Math.abs(p.y - 414) < 52;
      if (hit) { SFX.step(); enterCaveRoom(d.to, c.room.id); return; }
    }
  }

  for (const e of c.enemies) {
    if (e.flash > 0) e.flash -= dt;
    if (e.frozen > 0) e.frozen -= dt;
    const dx = p.x - e.x, dy = p.y - e.y; const d = Math.hypot(dx, dy) || 1;
    const slow = e.frozen > 0 ? 0.45 : 1;
    const rbE = c.room ? roomBounds(c.room) : ROOM_R;
    let ex2 = clamp(e.x + dx / d * e.spd * slow * dt + e.kbx * dt, rbE.x0 + 24, rbE.x1 - 24);
    let ey2 = clamp(e.y + dy / d * e.spd * slow * dt + e.kby * dt, rbE.y0 + 46, rbE.y1 - 22);
    if (c.room && !roomIn(c.room, ex2, e.y, 4)) ex2 = e.x;
    if (c.room && !roomIn(c.room, e.x, ey2, 4)) ey2 = e.y;
    e.x = ex2; e.y = ey2;
    if (e.elite && !e.dead) {
      e.shootCd = (e.shootCd === undefined ? rnd(1.4, 2.4) : e.shootCd) - dt;
      if (e.shootCd <= 0 && d < 480) {
        e.shootCd = 2.6;
        const a0 = Math.atan2(p.y - 10 - (e.y - e.mh * 0.4), p.x - e.x);
        for (let i = -1; i <= 1; i++) capPush(c.fireballs, { x: e.x + Math.cos(a0 + i * 0.18) * 16, y: e.y - e.mh * 0.4 + Math.sin(a0 + i * 0.18) * 16, vx: Math.cos(a0 + i * 0.18) * 210, vy: Math.sin(a0 + i * 0.18) * 210, r: 7, dmg: Math.max(4, Math.round(e.dmg * 0.55)), t: 0, seed: rnd(0, 6) }, MAX_FIREBALLS);
        SFX.warn();
      }
    }
    e.kbx *= Math.pow(0.05, dt); e.kby *= Math.pow(0.05, dt);
    e.anim += dt * 6;
    if (e.frozen <= 0) e.walkT += dt;
    if (Math.abs(dx) > Math.abs(dy)) e.row = dx < 0 ? 2 : 3; else e.row = dy < 0 ? 1 : 0;
    if (e.cd > 0) e.cd -= dt;
    if (d < e.r + p.r && e.cd <= 0) {
      e.cd = 0.85;
      if (p.inv <= 0) { if (hurtPlayer(e.dmg)) return; }
    }
  }
  for (let i = 0; i < c.enemies.length; i++) {
    for (let j = i + 1; j < c.enemies.length; j++) {
      const a = c.enemies[i], b = c.enemies[j];
      const dx = b.x - a.x, dy = b.y - a.y; const d = Math.hypot(dx, dy) || 1;
      const min = a.r + b.r - 3;
      if (d < min) { const f = (min - d) / d * 0.5 * 60 * dt; a.x -= dx * f; a.y -= dy * f; b.x += dx * f; b.y += dy * f; }
    }
  }

  // 自动攻击最近的怪（按本趟武器：手里剑 / 忍刀 / 苦无）
  c.atkCd -= dt;
  const targetE = nearestEnemy(p.x, p.y);
  const bossAlive = c.boss && !c.boss.dead;
  let targetO = null;
  if (!targetE && !bossAlive) { // 没怪时自动打最近的罐子/木箱/石头，清完房也能打碎
    let bestO = 300;
    for (const o of c.obstacles) { if (o.dead) continue; const dd = Math.hypot(o.x - p.x, o.y - (p.y - 10)); if (dd < bestO) { bestO = dd; targetO = o; } }
  }
  if (c.atkCd <= 0 && (targetE || bossAlive || targetO)) {
    let tgtX, tgtY;
    if (bossAlive && (!targetE || Math.hypot(c.boss.x - p.x, c.boss.y - p.y) < 520)) { tgtX = c.boss.x; tgtY = c.boss.y - (c.boss.h || 270) * 0.4; }
    else if (targetE) { tgtX = targetE.x; tgtY = targetE.y - 14; }
    else { tgtX = targetO.x; tgtY = targetO.y - targetO.h * 0.42; }
    const base = Math.atan2(tgtY - (p.y - 16), tgtX - p.x);
    const wp = run.weapon || 'shuriken';
    if (wp === 'blade') bladeAttack(base);
    else if (wp === 'kunai') kunaiAttack(base);
    else shurikenAttack(base);
  }
  for (const s of c.shots) {
    s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.rot += dt * 22;
    let hitOb = false;
    for (const o of c.obstacles) {
      if (o.dead) continue;
      if (Math.hypot(s.x - o.x, s.y - (o.y - o.h * 0.42)) < Math.max(o.w, o.h) * 0.46 + s.r) {
        if (s.w === 'qi') { damageObstacle(o, Math.round(s.dmg * 0.6)); continue; }
        damageObstacle(o, s.dmg); s.dead = true; hitOb = true; break;
      }
    }
    if (hitOb) continue;
    if (c.boss && !c.boss.dead) {
      const b = c.boss; const bh = b.h || 270;
      if (Math.hypot(b.x - s.x, (b.y - bh * 0.42) - s.y) < b.r + 46 + s.r) {
        s.dead = true;
        b.hp -= Math.round(s.dmg * (1 + 0.10 * talentLv('bossDmg'))); b.flash = 0.16;
        pxBurst(s.x, s.y, ['#ffffff', '#fff2b0'].concat(b.colors || []), 6, { smin: 40, smax: 180, g: 220, sizeMin: 3, sizeMax: 6, lifeMin: 0.22, lifeMax: 0.5 });
        if (s.crit) { addCaveFx('fx-thunder', b.x + rnd(-20, 20), b.y - bh * 0.55, 0.3, 96); SFX.thunder(); }
        if (run.boom > 0) { addCaveFx('fx-explosion', b.x, b.y - bh * 0.42, 0.4, (62 + 10 * run.boom) * 1.7 * (1 + 0.12 * talentLv('area'))); SFX.explode(); }
        if (run.lifesteal > 0) { p.hp = Math.min(p.maxhp, p.hp + Math.max(1, Math.round(s.dmg * 0.08 * run.lifesteal))); }
        if (run.thunder > 0 && Math.random() < 0.25 * run.thunder) {
          const tg = nearestEnemy(b.x, b.y);
          if (tg) { const td = Math.max(4, Math.round(s.dmg * 0.35 * run.thunder)); addCaveFx('fx-thunder', tg.x, tg.y - tg.mh * 0.5, 0.32, 84); tg.hp -= td; tg.flash = 0.14; floatText(tg.x, tg.y - tg.mh * 0.72 - 8, String(td), '#bfe8ff', 18, 0.5); SFX.thunder(); if (tg.hp <= 0) killEnemy(tg); }
        }
        SFX.hit();
        floatText(b.x + rnd(-30, 30), b.y - bh * 0.52 + rnd(-16, 16), (s.crit ? '暴击 ' : '') + s.dmg, s.crit ? '#ffd24d' : '#fff2a0', s.crit ? 25 : 21, 0.65);
        if (b.hp <= 0) killBoss(b);
        continue;
      }
    }
    for (const cl of c.clones) {
      if (cl.hp <= 0) continue;
      if (Math.hypot(cl.x - s.x, (cl.y - cl.h * 0.42) - s.y) < cl.r + s.r) {
        s.dead = true; cl.hp -= s.dmg; cl.flash = 0.16;
        pxBurst(s.x, s.y, ['#d6b8ff', '#ffffff', '#a07aff'], 6, { smin: 40, smax: 180, g: 180, sizeMin: 3, sizeMax: 6, lifeMin: 0.18, lifeMax: 0.4 });
        floatText(cl.x + rnd(-8, 8), cl.y - cl.h * 0.7 - 6, String(s.dmg), '#e0d0ff', 18, 0.5);
        if (cl.hp <= 0) { pxBurst(cl.x, cl.y - cl.h * 0.42, ['#a07aff', '#5a3a9a', '#d6b8ff'], 22, { smin: 60, smax: 260, g: 200, sizeMin: 3, sizeMax: 8, lifeMin: 0.3, lifeMax: 0.7 }); SFX.kill(); }
        break;
      }
    }
    if (s.dead) continue;
    for (const e of c.enemies) {
      if (e.dead) continue;
      if (s.hit && s.hit.includes(e)) continue;
      const d = Math.hypot(e.x - s.x, (e.y - e.mh * 0.45) - s.y);
      if (d < e.r + s.r) {
        if (s.pierce > 0) { s.pierce--; (s.hit || (s.hit = [])).push(e); } else s.dead = true;
        e.hp -= s.dmg; e.flash = 0.16; e.kbx += s.vx * 0.30; e.kby += s.vy * 0.30;
        // 打击火花
        pxBurst(s.x, s.y, ['#fff6c8', '#ffd24d', '#ff9a3a', '#ffffff'], 6, { smin: 60, smax: 220, g: 180, sizeMin: 3, sizeMax: 6, lifeMin: 0.16, lifeMax: 0.36 });
        if (s.crit) {
          addCaveFx('fx-thunder', e.x, e.y - e.mh * 0.6, 0.3, 78);
          SFX.thunder();
        }
        if (run.frost > 0) {
          e.frozen = 1.2 + 0.25 * run.frost;
          addCaveFx('fx-ice', e.x, e.y - e.mh * 0.42, 0.36, 54);
          if (Math.random() < 0.5) SFX.ice();
        }
        if (run.boom > 0) {
          const br = (62 + 10 * run.boom) * (1 + 0.12 * talentLv('area'));
          addCaveFx('fx-explosion', e.x, e.y - e.mh * 0.42, 0.4, br * 1.7);
          pxBurst(e.x, e.y - e.mh * 0.42, ['#ffd24d', '#ff8a2a', '#ff4a2a', '#fff0a0'], 12, { smin: 80, smax: 300, g: 160, sizeMin: 4, sizeMax: 9, lifeMin: 0.25, lifeMax: 0.5, spread: br * 0.3 });
          SFX.explode();
          for (const o of c.enemies) {
            if (o === e || o.dead) continue;
            if (Math.hypot(o.x - e.x, o.y - e.y) < br) {
              const sd = Math.round(s.dmg * (0.45 + 0.1 * run.boom));
              o.hp -= sd; o.flash = 0.12; o.kbx += (o.x - e.x) * 2.0; o.kby += (o.y - e.y) * 2.0;
              floatText(o.x, o.y - o.mh * 0.62, String(sd), '#ffb04d', 17, 0.5);
              if (o.hp <= 0) killEnemy(o);
            }
          }
        }
        if (run.lifesteal > 0) { p.hp = Math.min(p.maxhp, p.hp + Math.max(1, Math.round(s.dmg * 0.08 * run.lifesteal))); }
        if (run.thunder > 0 && Math.random() < 0.25 * run.thunder) {
          let tg = null, td0 = 270;
          for (const o of c.enemies) { if (o === e || o.dead) continue; const dd = Math.hypot(o.x - e.x, o.y - e.y); if (dd < td0) { td0 = dd; tg = o; } }
          if (tg) { const td = Math.max(4, Math.round(s.dmg * 0.35 * run.thunder)); addCaveFx('fx-thunder', tg.x, tg.y - tg.mh * 0.5, 0.32, 84); tg.hp -= td; tg.flash = 0.14; floatText(tg.x, tg.y - tg.mh * 0.72 - 8, String(td), '#bfe8ff', 18, 0.5); SFX.thunder(); if (tg.hp <= 0) killEnemy(tg); }
        }
        SFX.hit();
        floatText(e.x + rnd(-8, 8), e.y - e.mh * 0.72 - 8, (s.crit ? '暴击 ' : '') + s.dmg, s.crit ? '#ffd24d' : '#fff2a0', s.crit ? 23 : 20, 0.6);
        if (e.hp <= 0) killEnemy(e);
        if (s.w === 'shuriken' && !s.bounced && (run.bounce || 0) > 0 && Math.random() < run.bounce) {
          let tg = null, td0 = 330;
          for (const o of c.enemies) { if (o === e || o.dead) continue; const dd = Math.hypot(o.x - s.x, o.y - s.y); if (dd < td0) { td0 = dd; tg = o; } }
          if (tg) {
            const a2 = Math.atan2((tg.y - tg.mh * 0.45) - s.y, tg.x - s.x);
            s.vx = Math.cos(a2) * 660; s.vy = Math.sin(a2) * 660; s.ang = a2;
            s.bounced = true; s.dead = false; s.pierce = 0; s.t = 0; s.hit = [e];
            s.dmg = Math.round(s.dmg * 0.75);
          }
        }
        break;
      }
    }
    if (s.t > (s.life || 1.4)) s.dead = true;
  }
  c.shots = c.shots.filter(s => !s.dead);
  c.enemies = c.enemies.filter(e => !e.dead);

  for (const t of c.telegraphs) {
    t.t += dt;
    if (t.t >= t.dur) { t.done = true; if (t.onEnd) t.onEnd(); if (scene !== 'cave') return; }
  }
  c.telegraphs = c.telegraphs.filter(t => !t.done);
  for (const f of c.fireballs) {
    f.t += dt; f.x += f.vx * dt; f.y += f.vy * dt;
    if (Math.random() < 0.6) capPush(parts, { x: f.x + rnd(-9, 9), y: f.y + rnd(-9, 9), vx: rnd(-35, 35), vy: rnd(-20, 50), g: -50, t: 0, max: rnd(0.18, 0.42), size: rnd(3, 7), color: f.ice ? pickOne(['#bfe8ff', '#8ad8ff', '#ffffff', '#4a9ad8']) : f.kind === 'poison' ? pickOne(['#a6ff7a', '#3fa84a', '#d6ff9a', '#6ae07a']) : f.kind === 'orb' ? pickOne(['#c89aff', '#9a5ae0', '#ffe066', '#ffffff']) : pickOne(['#ff7a2a', '#ffd24d', '#ffb03a', '#b0301a']) }, MAX_PARTS);
    if (Math.hypot(f.x - p.x, f.y - (p.y - 12)) < f.r + p.r) {
      if (f.ice && p.inv <= 0) { p.frozen = 1.8; floatText(p.x, p.y - 40, '冻结！', '#bfe8ff', 20, 0.9); SFX.ice(); }
      if (hurtPlayer(f.dmg)) return; f.done = true;
    }
    if (f.t > 3.6 || f.x < -40 || f.x > W + 40 || f.y < -40 || f.y > H + 40) f.done = true;
  }
  c.fireballs = c.fireballs.filter(f => !f.done);
  for (const r of c.rings) r.t += dt;
  c.rings = c.rings.filter(r => r.t < r.dur);
  // 毒圈 / 火墙 / 闪电链 / 分身 / 吸血
  for (const q of c.poisons) {
    q.t += dt; q.tick -= dt;
    if (q.tick <= 0 && Math.hypot(p.x - q.x, p.y - q.y) < q.r) { q.tick = 0.75; if (hurtPlayer(q.dmg)) return; }
  }
  c.poisons = c.poisons.filter(q => q.t < q.dur);
  for (const w of c.walls) {
    w.t += dt;
    if (p.x > w.x && p.x < w.x + w.w && p.y > w.y && p.y < w.y + w.h) { if (hurtPlayer(w.dmg)) return; }
  }
  c.walls = c.walls.filter(w => w.t < w.dur);
  for (const ch of c.chains) ch.t += dt;
  c.chains = c.chains.filter(ch => ch.t < ch.dur);
  for (const cl of c.clones) {
    cl.t += dt; if (cl.flash > 0) cl.flash -= dt; if (cl.hitCd > 0) cl.hitCd -= dt;
    if (cl.hp <= 0) continue;
    const cdx = p.x - cl.x, cdy = p.y - cl.y, cdd = Math.hypot(cdx, cdy) || 1;
    cl.x += cdx / cdd * 74 * dt; cl.y += cdy / cdd * 74 * dt;
    if (cdd < cl.r + p.r && cl.hitCd <= 0) { cl.hitCd = 0.9; if (hurtPlayer(cl.dmg)) return; }
  }
  c.clones = c.clones.filter(cl => cl.t < cl.dur && cl.hp > 0);
  if (c.leech) {
    const L = c.leech, b = c.boss;
    L.t += dt; L.tick -= dt;
    if (!b || b.dead || Math.hypot(p.x - L.x, p.y - L.y) > 310) c.leech = null;
    else {
      L.x += (b.x - L.x) * Math.min(1, dt * 4); L.y += (b.y - 30 - L.y) * Math.min(1, dt * 4);
      if (L.tick <= 0) {
        L.tick = 0.55;
        if (hurtPlayer(L.dmg)) return;
        b.hp = Math.min(b.maxhp, b.hp + L.dmg);
        floatText(b.x, b.y - 72, '+' + L.dmg, '#ff9ab0', 18, 0.6);
        refreshCaveHud();
      }
      if (L.t >= L.dur) c.leech = null;
    }
  }

  // 掉落：材料 / 爱心 / 宝箱 —— 落地后自动飞向主角
  for (const d of c.drops) {
    if (!d.landed) {
      d.age = (d.age || 0) + dt;
      d.z += d.vz * dt; d.vz -= 920 * dt; d.x += d.vx * dt; d.y += d.vy * dt;
      d.vx *= Math.pow(0.03, dt); d.vy *= Math.pow(0.03, dt);
      if (d.z <= 0 || d.age > 0.15) { d.z = 0; d.vz = 0; d.landed = true; d.mag = true; }
    } else {
      const dx = p.x - d.x, dy = (p.y - 10) - d.y; const dd = Math.hypot(dx, dy) || 1;
      const step = Math.min(dd, (640 + 160 * talentLv('pickup')) * dt);
      d.x += dx / dd * step; d.y += dy / dd * step;
      if (dd < 24 + 14 * talentLv('pickup')) {
        d.dead = true;
        if (d.kind === 'heart') {
          const healN = 12 + 6 * (run.heartUp || 0);
          p.hp = Math.min(p.maxhp, p.hp + healN);
          floatText(p.x, p.y - 64, '+' + healN, '#8cff9a', 22, 0.7);
          SFX.heal(); refreshCaveHud();
        } else if (d.kind === 'chest') {
          openChest(d.x, d.y);
        } else collect(d.type, d.x, d.y - 4);
      }
    }
  }
  c.drops = c.drops.filter(d => !d.dead);

  for (const f of c.fxs) f.t += dt;
  c.fxs = c.fxs.filter(f => f.t < f.dur);
  if (c.fxs.length > 24) c.fxs.splice(0, c.fxs.length - 24);
  updateFx(dt);
}
function drawJoystick(showIdle) {
  if (!joy.active) {
    if (!showIdle) return;
    ctx.save(); ctx.globalAlpha = 0.55;
    ctx.beginPath(); ctx.arc(150, 640, 52, 0, TAU); ctx.fillStyle = 'rgba(20,14,30,.55)'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,220,150,.65)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(150, 640, 21, 0, TAU); ctx.fillStyle = 'rgba(255,220,150,.8)'; ctx.fill();
    ctx.restore();
    txt('按住拖动', 150, 722, 20, 'rgba(255,235,190,.9)', 'center', 'rgba(0,0,0,.75)');
  } else {
    ctx.beginPath(); ctx.arc(joy.bx, joy.by, 56, 0, TAU); ctx.fillStyle = 'rgba(20,14,30,.22)'; ctx.fill();
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,220,150,.55)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(joy.x, joy.y, 24, 0, TAU); ctx.fillStyle = 'rgba(255,214,120,.82)'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#3b2412'; ctx.stroke();
  }
}
function drawTelegraphs() {
  for (const t of cave.telegraphs) {
    const k = clamp(t.t / t.dur, 0, 1);
    const p = 0.5 + 0.5 * Math.sin(time * 18);
    ctx.save();
    ctx.globalAlpha = 0.24 + 0.16 * p;
    ctx.fillStyle = '#ff3a2a';
    ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#ff5544'; ctx.lineWidth = 5;
    ctx.setLineDash([12, 8]);
    ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#fff0c0'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(t.x, t.y, Math.max(4, t.r * k), 0, TAU); ctx.stroke();
    // 像素方块预警点
    ctx.fillStyle = '#ff6a5a';
    const nb = 18;
    for (let i = 0; i < nb; i++) {
      const a = i / nb * TAU + t.t * 1.5;
      const rr0 = t.r * (0.35 + 0.6 * ((i * 37) % 10) / 10);
      const sz = 6 + (i % 3) * 2;
      ctx.fillRect(t.x + Math.cos(a) * rr0 - sz / 2, t.y + Math.sin(a) * rr0 - sz / 2, sz, sz);
    }
    ctx.restore();
  }
}

function ninjaPrep() {
  for (const k in NINJA) {
    const cv = NINJA[k]; const fr = NINJA_FR[k]; if (!cv || !fr) continue;
    const fw = fr.fw, fh = fr.fh;
    const cols = Math.floor(cv.width / fw), rows = Math.floor(cv.height / fh);
    let dat = null;
    try { dat = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; } catch (e) { dat = null; }
    const bb = [];
    for (let r = 0; r < rows; r++) {
      let x0 = fw, y0 = fh, x1 = -1, y1 = -1;
      if (dat) {
        for (let c = 0; c < cols; c++) for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) {
          const i = ((r * fh + y) * cv.width + (c * fw + x)) * 4;
          if (dat[i + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        }
      }
      if (x1 < 0) { x0 = 0; y0 = 0; x1 = fw - 1; y1 = fh - 1; }
      bb.push({ x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 });
    }
    NINJA_BB[k] = { bb, cols, rows, fw, fh };
    const c2 = document.createElement('canvas'); c2.width = cv.width; c2.height = cv.height;
    const x2 = c2.getContext('2d'); x2.drawImage(cv, 0, 0);
    x2.globalCompositeOperation = 'source-in'; x2.fillStyle = '#ffffff'; x2.fillRect(0, 0, c2.width, c2.height);
    NINJA_W[k] = c2;
  }
}
function tintNinjaVariant(srcKey, dstKey, col) {
  const src = NINJA[srcKey]; if (!src || !NINJA_FR[srcKey]) return;
  const c = bossTintCanvas(src, col);
  NINJA[dstKey] = c; NINJA_FR[dstKey] = NINJA_FR[srcKey]; NINJA_BB[dstKey] = NINJA_BB[srcKey];
  const w = document.createElement('canvas'); w.width = c.width; w.height = c.height;
  const wx = w.getContext('2d'); wx.drawImage(c, 0, 0);
  wx.globalCompositeOperation = 'source-in'; wx.fillStyle = '#ffffff'; wx.fillRect(0, 0, w.width, w.height);
  NINJA_W[dstKey] = w;
}
function drawNinjaHero(p) {
  const info = NINJA_BB['hero-spark']; const im = NINJA['hero-spark'];
  const row = p.facing === 'down' ? 0 : p.facing === 'up' ? 1 : p.facing === 'left' ? 2 : 3;
  const fr = p.moving ? (Math.floor(time * 9) % 4) : 0;
  const a = p.inv > 0 ? 0.55 : 1;
  const hh = Math.round(H * 0.07);
  ctx.save(); ctx.globalAlpha = 0.17 * a; ctx.fillStyle = '#1c1208';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 1, hh * 0.16, hh * 0.05, 0, 0, TAU); ctx.fill(); ctx.restore();
  if (!info || !im) return;
  const bb = info.bb[row];
  const h = hh, sc = h / bb.h, dw = bb.w * sc;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (a !== 1) ctx.globalAlpha = a;
  ctx.drawImage(im, fr * info.fw + bb.x0, row * info.fh + bb.y0, bb.w, bb.h, p.x - dw / 2, p.y + 2 - h, dw, h);
  ctx.restore();
}
function drawNinjaFx(key, x, y, t, dur, size, opts) {
  const info = NINJA_BB[key]; const im = NINJA[key];
  if (!im || !info) return;
  opts = opts || {};
  const bb = info.bb[0];
  const fr = Math.min(info.cols - 1, Math.floor(t / dur * info.cols));
  const sc = size / Math.max(bb.w, bb.h);
  const dw = bb.w * sc, dh = bb.h * sc;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
  ctx.translate(x, y);
  if (opts.rot) ctx.rotate(opts.rot);
  ctx.drawImage(im, fr * info.fw + bb.x0, bb.y0, bb.w, bb.h, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();
}
const BOSS_T = {}, BOSS_TW = {};
function bossTintCanvas(im, col) {
  const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
  const x = c.getContext('2d');
  x.drawImage(im, 0, 0);
  x.globalCompositeOperation = 'multiply'; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height);
  x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.22; x.fillStyle = col; x.fillRect(0, 0, c.width, c.height);
  x.globalAlpha = 1; x.globalCompositeOperation = 'destination-in'; x.drawImage(im, 0, 0);
  return c;
}
function buildBossTints() {
  for (const f of FLOORS) {
    const b = f.boss; const src = NINJA[b.key]; if (!src) continue;
    const c = bossTintCanvas(src, b.tint);
    BOSS_T[b.tk] = c;
    const w = document.createElement('canvas'); w.width = c.width; w.height = c.height;
    const wx = w.getContext('2d'); wx.drawImage(c, 0, 0);
    wx.globalCompositeOperation = 'source-in'; wx.fillStyle = '#ffffff'; wx.fillRect(0, 0, w.width, w.height);
    BOSS_TW[b.tk] = w;
  }
}
function drawBossSprite(b, alpha, white) {
  const key = b.key; const info = NINJA_BB[key];
  const im = white ? (BOSS_TW[b.tk] || NINJA_W[key]) : (BOSS_T[b.tk] || NINJA[key]);
  if (!im || !info) return;
  const h = b.h || 115;
  const br = Math.sin(time * 2.1 + (b.seed || 0));
  let sy = 1 + 0.03 * br, sx = 1 - 0.018 * br;
  if (b.chargeT > 0) {
    const ck = clamp(b.chargeT / (b.chargeDur || 0.8), 0, 1);
    const q = Math.sin(ck * Math.PI);
    sy *= 1 - 0.20 * q; sx *= 1 + 0.13 * q;
  }
  if (b.flash > 0) {
    const hk = clamp(b.flash / 0.16, 0, 1);
    sy *= 1 - 0.07 * hk; sx *= 1 + 0.05 * hk;
  }
  const hover = b.type === 'bat' ? Math.sin(time * 2.4 + (b.seed || 0)) * 5 : 0;
  const fr = Math.floor((time * (b.chargeT > 0 ? 12 : 6) + (b.seed || 0)) % info.cols);
  const bb = info.bb[0];
  const sc = Math.min(h / bb.h, 300 / bb.w), dw = bb.w * sc, dh = bb.h * sc;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (alpha !== undefined && alpha !== 1) ctx.globalAlpha = alpha;
  ctx.translate(b.x, b.y + 14 - hover);
  ctx.scale(sx, sy);
  ctx.drawImage(im, fr * info.fw + bb.x0, bb.y0, bb.w, bb.h, -dw / 2, -dh, dw, dh);
  ctx.restore();
}

function drawMonster(e, alpha, white) {
  const s0 = e.seed || 0;
  const h = e.mh || 60;
  const br = Math.sin(time * 2.4 + s0);
  let sy = 1 + 0.05 * br, sx = 1 - 0.035 * br;
  if (e.cd > 0 && e.cd < 0.34) {
    const q = Math.sin((0.34 - e.cd) / 0.34 * Math.PI);
    sy *= 1 - 0.21 * q; sx *= 1 + 0.14 * q;
  }
  if (e.flash > 0) {
    const hk = clamp(e.flash / 0.16, 0, 1);
    sy *= 1 - 0.14 * hk; sx *= 1 + 0.10 * hk;
  }
  // Ninja Adventure 行走图：按朝向行 + 行走帧
  const key = e.sheet; const info = NINJA_BB[key];
  const im = white ? NINJA_W[key] : NINJA[key];
  if (!im || !info) return;
  const row = e.row || 0;
  const fr = (e.frozen > 0) ? 0 : (Math.floor(e.walkT * 7 + s0) % 4);
  const bb = info.bb[row];
  const sc = h / bb.h, dw = bb.w * sc, dh = h;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (alpha !== undefined && alpha !== 1) ctx.globalAlpha = alpha;
  ctx.translate(e.x, e.y + 2);
  ctx.scale(sx, sy);
  ctx.drawImage(im, fr * info.fw + bb.x0, row * info.fh + bb.y0, bb.w, bb.h, -dw / 2, -dh, dw, dh);
  ctx.restore();
}
function drawBossBar() {
  const b = cave.boss;
  if (!b || b.dead) return;
  const w = 460, x = W / 2 - w / 2, y = 118;
  ctx.save();
  txt(b.name, W / 2, y - 16, 23, '#ffe9a8', 'center', 'rgba(20,10,6,.9)');
  // 像素块边框 + 分段血条
  ctx.fillStyle = 'rgba(18,10,10,.88)'; ctx.fillRect(x - 6, y - 6, w + 12, 28);
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(x - 6, y - 6, w + 12, 3); ctx.fillRect(x - 6, y + 19, w + 12, 3);
  ctx.fillRect(x - 6, y - 6, 3, 28); ctx.fillRect(x + w + 3, y - 6, 3, 28);
  const pct = clamp(b.hp / b.maxhp, 0, 1);
  const segs = 23, sw = (w - 4) / segs;
  for (let i = 0; i < segs; i++) {
    const on = (i + 0.5) / segs <= pct;
    ctx.fillStyle = on ? (i % 2 ? '#e04a32' : '#ff6a4a') : '#3a2020';
    ctx.fillRect(x + 2 + i * sw, y, Math.max(2, sw - 3), 16);
  }
  ctx.restore();
}

function drawCave() {
  const c = cave, p = c.player;
  ctx.save();
  if (c.shake > 0) ctx.translate(rnd(-c.shake, c.shake) * 0.5, rnd(-c.shake, c.shake) * 0.5);
  drawCaveRoomStage(c);
  drawCaveRoomProps(c);
  drawCaveObstacles();
  drawTelegraphs();
  // 毒圈
  for (const q of c.poisons) {
    const fade = (q.t < 0.3 ? q.t / 0.3 : (q.dur - q.t < 0.4 ? (q.dur - q.t) / 0.4 : 1));
    ctx.save();
    ctx.globalAlpha = 0.42 * fade; ctx.fillStyle = '#4a9a3a';
    ctx.beginPath(); ctx.ellipse(q.x, q.y, q.r, q.r * 0.72, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.85 * fade; ctx.strokeStyle = '#b6ff7a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(q.x, q.y, q.r, q.r * 0.72, 0, 0, TAU); ctx.stroke();
    ctx.restore();
    for (let i = 0; i < 4; i++) {
      const ph = ((time * 0.9 + i * 0.27 + q.seed) % 1);
      ctx.fillStyle = i % 2 ? '#a6ff7a' : '#3fa84a';
      ctx.fillRect(q.x + Math.sin(ph * 6 + i * 2) * q.r * 0.6 - 3, q.y - ph * 32 + 8, 6, 6);
    }
  }
  // 火墙
  for (const w of c.walls) {
    const fade = Math.min(1, w.t / 0.25) * Math.min(1, (w.dur - w.t) / 0.4);
    ctx.save(); ctx.globalAlpha = fade;
    for (let x = 0; x < w.w; x += 22) {
      const fl = Math.sin(time * 12 + x * 0.08 + w.seed) * 7;
      const hh = w.h + fl;
      ctx.fillStyle = '#b0301a'; ctx.fillRect(x, w.y + w.h - hh, 22, hh);
      ctx.fillStyle = '#ff7a2a'; ctx.fillRect(x + 3, w.y + w.h - hh * 0.8, 16, hh * 0.72);
      ctx.fillStyle = '#ffd24d'; ctx.fillRect(x + 6, w.y + w.h - hh * 0.45, 10, hh * 0.36);
    }
    ctx.restore();
  }
  // 掉落
  for (const d of c.drops) {
    ctx.fillStyle = 'rgba(0,0,0,.32)';
    ctx.beginPath(); ctx.ellipse(d.x, d.y + 10, 12, 5, 0, 0, TAU); ctx.fill();
    if (d.kind === 'heart') {
      ctx.globalAlpha = 0.26 + 0.12 * Math.sin(time * 6 + d.seed);
      ctx.fillStyle = '#ff6a7a'; ctx.beginPath(); ctx.arc(d.x, d.y - d.z - 6, 20, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
      txt('♥', d.x, d.y - d.z - 4 + Math.sin(time * 4 + d.seed) * 2, 34, '#ff5a6a', 'center', '#3a0a10');
    } else if (d.kind === 'chest') {
      ctx.globalAlpha = 0.3 + 0.14 * Math.sin(time * 5 + d.seed);
      ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.arc(d.x, d.y - d.z - 8, 24, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
      if (!drawTileSprite('element', CHEST_SPR, d.x - 22, d.y - d.z - 44 + Math.sin(time * 4 + d.seed) * 2, 44, 44)) icon('coin', d.x, d.y - d.z - 8, 30);
    } else {
      ctx.globalAlpha = 0.22 + 0.1 * Math.sin(time * 5 + d.seed);
      ctx.fillStyle = '#ffe066'; ctx.beginPath(); ctx.arc(d.x, d.y - d.z - 4, 19, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
      icon(MATICON[d.type], d.x, d.y - d.z - 6 + Math.sin(time * 4 + d.seed) * 2, 28);
    }
  }
  // 怪物
  const list = c.enemies.slice().sort((a, b) => a.y - b.y);
  for (const e of list) {
    const h = e.mh || 60;
    // 脚底淡影
    const sw = Math.min(e.r * 0.95, h * 0.32);
    ctx.fillStyle = 'rgba(12,8,6,.22)';
    ctx.beginPath(); ctx.ellipse(e.x, e.y + 2, sw, Math.max(4, h * 0.055), 0, 0, TAU); ctx.fill();
    if (e.elite) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,214,90,.85)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(e.x, e.y + 3, e.r * 1.35, e.r * 0.5, 0, 0, TAU); ctx.stroke();
      for (let i = 0; i < 5; i++) {
        const a = time * 2.2 + i * 1.2566;
        ctx.fillStyle = i % 2 ? '#ffe066' : '#fff2b0';
        ctx.fillRect(e.x + Math.cos(a) * e.r * 1.5 - 2.5, e.y - h * 0.5 + Math.sin(a * 1.4) * 12 - 2.5, 5, 5);
      }
      ctx.restore();
    }
    if (e.frozen > 0) {
      ctx.save(); ctx.globalAlpha = 0.22 + 0.08 * Math.sin(time * 10 + e.seed);
      ctx.fillStyle = '#8ad8ff';
      ctx.beginPath(); ctx.ellipse(e.x, e.y - h * 0.42, e.r * 1.15, h * 0.42, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
    drawMonster(e, 1, false);
    if (e.flash > 0) drawMonster(e, clamp(e.flash / 0.16, 0, 1) * 0.92, true);
    if (e.hp < e.maxhp || e.elite) {
      const w = Math.max(38, e.r * 2.4); const bx = e.x - w / 2, by = e.y - h - 8;
      rr(bx - 1, by - 1, w + 2, 9, 4); ctx.fillStyle = 'rgba(18,10,10,.88)'; ctx.fill();
      ctx.fillStyle = e.elite ? '#ffd24d' : '#ff5a4a'; rr(bx, by, Math.max(2, w * clamp(e.hp / e.maxhp, 0, 1)), 7, 3); ctx.fill();
    }
  }
  // 地面裂纹（像素块）
  for (const cr of c.cracks) {
    const k = clamp(1 - cr.age / cr.dur, 0, 1);
    ctx.save(); ctx.globalAlpha = Math.min(1, k * 1.8) * 0.82;
    const steps = Math.floor(cr.len / 14);
    for (let i = 0; i < steps; i++) {
      const t = i / steps, ang = cr.a + Math.sin(t * 7 + cr.seed) * 0.2;
      const px = cr.x + Math.cos(ang) * cr.len * t;
      const py = cr.y + Math.sin(ang) * cr.len * t * 0.42;
      ctx.fillStyle = i % 2 ? '#1a1008' : '#3a2412';
      ctx.fillRect(px - 5, py - 3, 10, 6);
    }
    ctx.restore();
  }
  // 分身
  for (const cl of c.clones) {
    if (cl.hp <= 0) continue;
    ctx.save(); ctx.fillStyle = 'rgba(10,7,5,.22)';
    ctx.beginPath(); ctx.ellipse(cl.x, cl.y + 6, cl.r * 1.1, 8, 0, 0, TAU); ctx.fill(); ctx.restore();
    drawBossSprite(cl, 0.68, false);
    if (cl.flash > 0) drawBossSprite(cl, clamp(cl.flash / 0.16, 0, 1) * 0.7, true);
    const cw = 40;
    ctx.fillStyle = 'rgba(18,10,10,.82)'; ctx.fillRect(cl.x - cw / 2 - 1, cl.y - cl.h - 8, cw + 2, 7);
    ctx.fillStyle = '#b07aff'; ctx.fillRect(cl.x - cw / 2, cl.y - cl.h - 7, Math.max(1, cw * clamp(cl.hp / cl.maxhp, 0, 1)), 5);
  }
  // Boss
  if (c.boss && !c.boss.dead) {
    const b = c.boss;
    ctx.save();
    ctx.fillStyle = 'rgba(10,7,5,.26)';
    ctx.beginPath(); ctx.ellipse(b.x, b.y + 10, b.r * 1.22, 12, 0, 0, TAU); ctx.fill();
    ctx.restore();
    drawBossSprite(b, 1, false);
    if (b.flash > 0) drawBossSprite(b, clamp(b.flash / 0.16, 0, 1) * 0.92, true);
  }
  // 闪电链
  for (const ch of c.chains) {
    const k = clamp(ch.t / ch.dur, 0, 1);
    ctx.save(); ctx.globalAlpha = 1 - k * 0.7;
    const segs = 7, pts = [];
    for (let i = 0; i <= segs; i++) {
      const tt = i / segs;
      const jx = i === 0 || i === segs ? 0 : rnd(-18, 18);
      const jy = i === 0 || i === segs ? 0 : rnd(-14, 14);
      pts.push({ x: ch.x1 + (ch.x2 - ch.x1) * tt + jx, y: ch.y1 + (ch.y2 - ch.y1) * tt + jy });
    }
    for (let pass = 0; pass < 2; pass++) {
      ctx.strokeStyle = pass ? '#fffbe0' : '#ffe066'; ctx.lineWidth = pass ? 3 : 8;
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.stroke();
    }
    ctx.restore();
  }
  // 吸血连线
  if (c.leech && c.boss && !c.boss.dead) {
    const L = c.leech;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,90,130,.75)'; ctx.lineWidth = 6;
    ctx.setLineDash([14, 9]); ctx.lineDashOffset = -time * 60;
    ctx.beginPath(); ctx.moveTo(L.x, L.y); ctx.lineTo(p.x, p.y - 12); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255,200,220,.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(L.x, L.y); ctx.lineTo(p.x, p.y - 12); ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const k = (time * 1.4 + i * 0.25) % 1;
      ctx.fillStyle = i % 2 ? '#ff9ab0' : '#ffd0e0';
      ctx.fillRect(L.x + (p.x - L.x) * k - 3, L.y + (p.y - 12 - L.y) * k - 3, 6, 6);
    }
    ctx.restore();
  }
  // 玩家（Ninja Adventure 主角 hero-spark）
  drawNinjaHero(p);
  if (p.frozen > 0) {
    ctx.save(); ctx.globalAlpha = 0.45; ctx.fillStyle = '#bfe8ff';
    ctx.beginPath(); ctx.ellipse(p.x, p.y - 22, 15, 24, 0, 0, TAU); ctx.fill();
    ctx.globalAlpha = 0.9; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(p.x, p.y - 22, 15, 24, 0, 0, TAU); ctx.stroke();
    ctx.restore();
  }
  // 玩家飞行物（手里剑 / 苦无 / 刀气）
  for (const s of c.shots) drawShotSprite(s);
  // 忍刀刀光
  drawBladeFx();
  // 火焰弹
  for (const f of c.fireballs) {
    const pl = 0.85 + 0.15 * Math.sin(time * 14 + f.seed);
    const cols = f.ice ? ['#2a5a8a', '#4a8ad8', '#7ab8ff', '#bfe8ff', '#ffffff'] : f.kind === 'poison' ? ['#1e5a2a', '#3fa84a', '#6ae07a', '#a6ff7a', '#e8ffd0'] : f.kind === 'orb' ? ['#5a2a8a', '#9a5ae0', '#c89aff', '#ffe066', '#fff6d0'] : ['#b0301a', '#ff7a2a', '#ffb03a', '#ffd24d', '#fff0a0'];
    ctx.save();
    for (let i = 0; i < 5; i++) {
      const ang = time * 9 + i * 1.2566 + f.seed;
      const rr0 = f.r * pl * (i === 0 ? 0.1 : 0.75);
      const sz = f.r * (i === 0 ? 0.9 : 0.62);
      ctx.fillStyle = cols[i];
      ctx.fillRect(f.x + Math.cos(ang) * rr0 - sz / 2, f.y + Math.sin(ang) * rr0 - sz / 2, sz, sz);
    }
    ctx.restore();
  }
  // 冲击环
  for (const r of c.rings) {
    const k = clamp(r.t / r.dur, 0, 1), R = r.r + (r.max - r.r) * k;
    ctx.save(); ctx.globalAlpha = 1 - k; ctx.fillStyle = r.color;
    const n = Math.max(18, Math.floor(R * 0.55));
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU;
      const sz = i % 2 ? 10 : 8;
      ctx.fillRect(r.x + Math.cos(a) * R - sz / 2, r.y + Math.sin(a) * R - sz / 2, sz, sz);
    }
    ctx.restore();
  }
  // 特效动画（斩击 / 爆炸 / 雷电 / 冰冻）
  for (const f of c.fxs) {
    const k = f.t / f.dur;
    drawNinjaFx(f.key, f.x, f.y, f.t, f.dur, f.size, { rot: f.rot || 0, alpha: k < 0.7 ? 1 : Math.max(0, (1 - k) / 0.3) });
  }
  // 金币雨（Boss 死亡）
  for (const cn of c.coinRain) icon('coin', cn.x, cn.y, 26, 1, cn.rot);
  // 前层薄雾
  drawRoomFog(0.62, true);
  // 飞向 HUD 的材料图标
  drawFlyIcons();
  drawJoystick(true);
  ctx.restore();
  if (c.hurtFlash > 0) {
    const k = clamp(c.hurtFlash / 0.6, 0, 1);
    ctx.save();
    const g = ctx.createRadialGradient(W / 2, H / 2, 210, W / 2, H / 2, 640);
    g.addColorStop(0, 'rgba(255,40,30,0)');
    g.addColorStop(0.6, 'rgba(255,40,30,' + (0.06 * k).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255,40,30,' + (0.3 * k).toFixed(3) + ')');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  if (c.bossIntroT > 0) {
    const k = clamp(c.bossIntroT / c.bossIntroDur, 0, 1);
    ctx.save();
    ctx.fillStyle = 'rgba(8,5,14,' + (0.58 * Math.min(1, (1 - k) * 3.2)).toFixed(3) + ')';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }
  drawFx();
  drawCaveMinimap(c);
  if (c.bossIntroT <= 0) drawBossBar();
  if (c.bannerT > 0) {
    const total = c.bannerKind === 'boss' ? 1.5 : 1.25;
    const a = clamp(c.bannerT / 0.3, 0, 1) * clamp((total - c.bannerT) / 0.12, 0, 1);
    ctx.save(); ctx.globalAlpha = a;
    if (c.bannerKind === 'boss') {
      // 像素块横幅
      ctx.fillStyle = 'rgba(24,8,8,.86)'; ctx.fillRect(W / 2 - 250, 118, 500, 112);
      ctx.fillStyle = '#ffcf8a';
      ctx.fillRect(W / 2 - 250, 118, 500, 6); ctx.fillRect(W / 2 - 250, 224, 500, 6);
      ctx.fillRect(W / 2 - 250, 118, 6, 112); ctx.fillRect(W / 2 + 244, 118, 6, 112);
      txt(c.banner, W / 2, 170, 60, '#ffcf8a', 'center', 'rgba(20,4,4,.95)');
      txt('BOSS 出现', W / 2, 210, 22, '#ff9a8a', 'center', 'rgba(20,4,4,.9)');
    } else {
      txt(c.banner, W / 2, 210, 78, '#ffe9a8', 'center', 'rgba(24,12,6,.95)');
    }
    ctx.restore();
  }
  if (c.roomFade > 0) { ctx.save(); ctx.fillStyle = 'rgba(0,0,0,' + Math.min(0.75, c.roomFade / 0.38 * 0.7).toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
}

/* ============================ HUD ============================ */
function refreshCaveHud() {
  const p = cave.player;
  const f = FLOORS[cave.floor - 1] || FLOORS[0];
  $('hpFill').style.width = Math.max(0, p.hp / p.maxhp * 100) + '%';
  $('hpTxt').textContent = '生命 ' + p.hp + ' / ' + p.maxhp;
  const rm = cave.room;
  $('waveTxt').textContent = cave.state === 'done' ? f.name + ' 通关！' : (f.name + ' · ' + (rm ? roomLabel(rm.type) + (rm.cleared && (rm.type === 'battle' || rm.type === 'elite') ? ' · 已清空' : '') : '探索中'));
  const lh = $('lootHud'); lh.innerHTML = '';
  for (const m of MATS) {
    const n = cave.loot[m.k] || 0; if (!n) continue;
    const d = document.createElement('div'); d.className = 'lootPill';
    d.appendChild(iconCvs(m.icon, 26));
    const s = document.createElement('span'); s.textContent = m.name + ' ×' + n;
    d.appendChild(s); lh.appendChild(d);
  }
}
let hintHideT = 0; const hintSeen = {};
function showHintOnce(text) {
  const el = $('hintBar'); if (!el) return;
  el.textContent = text; el.classList.add('show'); hintHideT = 2;
}
function refreshHud() {
  $('dayTxt').textContent = S.day;
  $('goldTxt').textContent = S.gold;
  $('shelfTxt').textContent = shelfUsed() + '/' + shelfCap();
  const tt = $('talentTxt'); if (tt) tt.textContent = S.tp;
  const upReady = shopUpgradeReady();
  const slv = $('shopLvTxt'); if (slv) slv.textContent = 'Lv.' + (S.shopLv || 1) + (upReady ? ' ↑' : '');
  const hms = $('hmShop'); if (hms) hms.classList.toggle('ready', upReady);
  const sb2 = $('stallBtn'); if (sb2) { sb2.textContent = shopOpen ? '打烊' : S.night ? '睡觉' : '开业'; sb2.classList.toggle('open', shopOpen); sb2.classList.toggle('night', !shopOpen && S.night); }
  const wt = $('whTxt'); if (wt) wt.textContent = whTotal();
  const ct = $('caveTxt'); if (ct) ct.textContent = caveRunsUsed() + '/' + caveLimit();
  const hk = hero.carry.length ? 'carry' : shopOpen ? 'open' : S.night ? 'night' : 'day';
  if (!hintSeen[hk]) {
    hintSeen[hk] = 1;
    showHintOnce(hero.carry.length ? ('抱着 ' + hero.carry.length + ' 件 → 送到店铺后墙后路')
      : shopOpen ? '点排队顾客交货 · 收银台收钱'
      : S.night ? '夜晚：可进左上山洞（出洞自动睡觉）'
      : '后院锻造 → 上架 → 店内开业（晚上打烊进山洞）');
  }
  refreshRecipe();
}
function refreshRecipe() {
  if (!recipeOpen) return;
  for (const r of RECIPES) {
    const el = recipeEls[r.id]; if (!el) continue;
    const show = r.st === recipeStation && recipeUnlocked(r);
    el.b.style.display = show ? '' : 'none';
    if (!show) continue;
    const locked = !recipeUnlocked(r);
    const parts = [];
    for (const m in r.cost) parts.push(MATNAME[m] + '×' + r.cost[m] + '(有' + (S.mats[m] || 0) + ')');
    if (locked) {
      const u = UNLOCK_DEFS.find(x => x.id === r.unlock);
      el.cost.textContent = '未解锁：' + (u ? u.need : '继续经营');
      el.price.textContent = '解锁后可制作';
      el.have.textContent = '—';
    } else {
      el.cost.textContent = '材料：' + parts.join('  ');
      el.price.textContent = '1级卖 ' + r.price + ' 金 · 2级×2 · 3级×4 · 极品×2';
      el.have.textContent = '货架 ' + cnt(r.id, 1) + '·' + cnt(r.id, 2) + '·' + cnt(r.id, 3) + '·极' + cnt(r.id, 4) + ' · 成品箱 ' + (S.pile[r.id][0] + S.pile[r.id][1] + S.pile[r.id][2] + S.pile[r.id][3]);
    }
    const ok = !locked && canAffordRecipe(r) && !ST[r.st].busy;
    el.b.classList.toggle('off', !ok);
  }
  const st = ST.forge;
  $('stationSub').textContent = st.busy
    ? '锻造中：' + RMAP[st.busy.id].name + '…'
    : '用材料锻造装备，解锁一件才会出现在列表里；偶尔敲出「极品」（卖价翻倍）；成品进院子成品箱，可点上架台或抱起送到后墙外自动上架';
  $('shelfNote').textContent = '货架格 ' + shelfUsed() + '/' + shelfCap() + ' · 件数 ' + totalProd() + (hero.carry.length ? ' · 抱着 ' + hero.carry.length : '');
}
function openRecipe(st) {
  if (scene !== 'camp' || modalKind || changing) return;
  recipeStation = 'forge'; recipeOpen = true;
  $('stationTitle').textContent = '锻造炉';
  $('recipePanel').classList.add('show');
  refreshRecipe();
}
function closeRecipe() { recipeOpen = false; $('recipePanel').classList.remove('show'); }

/* ============================ 弹窗 ============================ */
function openModal(kind, title) {
  modalKind = kind;
  $('modalTitle').textContent = title;
  $('modalBody').innerHTML = '';
  $('modalFoot').innerHTML = '';
  const box = document.querySelector('.modal-box'); if (box) box.classList.remove('wide');
  $('modal').style.display = 'flex';
}
function closeModal() { if (modalKind === 'talent') talentView = null; $('modal').style.display = 'none'; modalKind = null; }
function shelfPut(type, lvl, n) {
  let moved = 0;
  for (let i = 0; i < n; i++) {
    if (S.pile[type][lvl - 1] <= 0) break;
    if (cnt(type, lvl) <= 0 && shelfUsed() >= shelfCap()) {
      toast('货架格满了：' + shelfUsed() + '/' + shelfCap() + ' 格，先下架或升级店铺扩容');
      SFX.deny(); break;
    }
    S.pile[type][lvl - 1]--;
    pushShelf(type, lvl);
    moved++;
  }
  if (moved) { save(); refreshHud(); }
  return moved;
}
function shelfTake(type, lvl, n) {
  const take = Math.min(n, cnt(type, lvl));
  if (take <= 0) return 0;
  S.prod[type][lvl - 1] -= take;
  S.pile[type][lvl - 1] += take;
  SFX.shelf(); save(); refreshHud();
  return take;
}
function shelfPutAll() {
  let moved = 0;
  for (const r of RECIPES) for (let l = 4; l >= 1; l--) {
    while (S.pile[r.id][l - 1] > 0) {
      if (cnt(r.id, l) <= 0 && shelfUsed() >= shelfCap()) {
        toast('货架格满了：' + shelfUsed() + '/' + shelfCap() + ' 格');
        SFX.deny();
        if (moved) { save(); refreshHud(); }
        return moved;
      }
      S.pile[r.id][l - 1]--;
      pushShelf(r.id, l);
      moved++;
    }
  }
  if (moved) { save(); refreshHud(); }
  return moved;
}
function openShelfBin() {
  if (scene !== 'camp' || changing) return;
  if (modalKind && modalKind !== 'bin') return;
  closeRecipe();
  openModal('bin', '上架台 · 货架与成品箱');
  const body = $('modalBody');
  const cap = shelfCap(), used = shelfUsed();
  const sub = document.createElement('div'); sub.className = 'msub';
  sub.textContent = '点成品箱卡片整叠上架 · 点货架卡片整叠收回 · 同种同档占 1 格';
  body.appendChild(sub);

  const mkCard = (type, lvl, n, onShelf) => {
    const r = RMAP[type], isRare = lvl === RARE_LV;
    const c = document.createElement('button'); c.type = 'button';
    c.className = 'binCard' + (isRare ? ' rare' : '') + (onShelf ? ' on' : '');
    c.appendChild(iconCvs(r.icon, 40));
    const nm = document.createElement('div'); nm.className = 'bcName'; nm.textContent = r.name;
    const lv = document.createElement('div'); lv.className = 'bcLv' + (isRare ? ' rare' : '');
    lv.textContent = isRare ? '★极品' : lvl + '级';
    const ct = document.createElement('div'); ct.className = 'bcCnt'; ct.textContent = '×' + n;
    const pr = document.createElement('div'); pr.className = 'bcPrice';
    const mul = isRare ? 2 * (1 + 0.25 * talentLv('rarePrice')) : Math.pow(2, lvl - 1);
    pr.textContent = Math.round(r.price * mul * (1 + 0.08 * (S.day - 1))) + ' 金';
    c.appendChild(nm); c.appendChild(lv); c.appendChild(ct); c.appendChild(pr);
    if (onShelf) c.addEventListener('click', () => { shelfTake(type, lvl, n); openShelfBin(); });
    else c.addEventListener('click', () => { shelfPut(type, lvl, n); openShelfBin(); });
    return c;
  };

  // 货架格子
  const h1 = document.createElement('div'); h1.className = 'binHead';
  h1.innerHTML = '货架 <span class="binCnt">' + used + ' / ' + cap + ' 格</span><span class="binHint">点卡片收回成品箱</span>';
  body.appendChild(h1);
  const grid1 = document.createElement('div'); grid1.className = 'shelfGrid';
  const on = shelfEntries();
  on.forEach(e => grid1.appendChild(mkCard(e.type, e.lvl, e.n, true)));
  for (let i = used; i < cap; i++) {
    const e = document.createElement('div'); e.className = 'slotEmpty'; e.textContent = '空';
    grid1.appendChild(e);
  }
  body.appendChild(grid1);

  // 成品箱
  let pileTotal = 0; for (const r of RECIPES) for (const c of S.pile[r.id]) pileTotal += c;
  const h2 = document.createElement('div'); h2.className = 'binHead';
  h2.innerHTML = '成品箱 <span class="binCnt">共 ' + pileTotal + ' 件</span><span class="binHint">点卡片一下全部上架</span>';
  body.appendChild(h2);
  const grid2 = document.createElement('div'); grid2.className = 'binGrid';
  if (!pileTotal) {
    const e = document.createElement('div'); e.className = 'binEmpty'; e.textContent = '成品箱是空的，去后院锻造炉做装备吧';
    grid2.appendChild(e);
  } else {
    for (const r of RECIPES) for (let l = 4; l >= 1; l--) {
      const n = S.pile[r.id][l - 1];
      if (n > 0) grid2.appendChild(mkCard(r.id, l, n, false));
    }
  }
  body.appendChild(grid2);
  const foot = $('modalFoot');
  foot.appendChild(bigBtn('一键全部上架', () => { shelfPutAll(); openShelfBin(); }));
  foot.appendChild(bigBtn('关闭', closeModal, 'ghost'));
}

function openWarehouse() {
  if (scene !== 'camp' || modalKind) return;
  closeRecipe();
  openModal('warehouse', '仓库 · 材料');
  const body = $('modalBody');
  const sub = document.createElement('div'); sub.className = 'msub';
  sub.textContent = '从山洞带回的材料直接放进仓库；锻造武器时自动从这里扣除。';
  body.appendChild(sub);
  const grid = document.createElement('div'); grid.className = 'whGrid';
  for (const m of MATS) {
    const locked = !matUnlocked(m.k);
    const cell = document.createElement('div'); cell.className = 'whCell' + (locked ? ' locked' : '');
    cell.appendChild(iconCvs(m.icon, 54));
    const nm = document.createElement('div'); nm.className = 'whName'; nm.textContent = m.name;
    const num = document.createElement('div'); num.className = 'whNum';
    if (locked) num.innerHTML = '<small>未解锁</small>';
    else num.textContent = '×' + (S.mats[m.k] || 0);
    cell.appendChild(nm); cell.appendChild(num);
    grid.appendChild(cell);
  }
  body.appendChild(grid);
  $('modalFoot').appendChild(bigBtn('关闭', closeModal));
}
function showIntro() {
  const el = $('intro'); if (!el) return;
  el.classList.add('show');
}
function closeIntro() {
  const el = $('intro'); if (!el) return;
  el.classList.remove('show');
  if (!S.introSeen) { S.introSeen = true; save(); }
}
function resetGame() {
  try { localStorage.removeItem(KEY); } catch (e) { }
  S = defaultState(); S.introSeen = true; save(); sfxOn = S.sfx !== false;
  shopOpen = false; customers = []; earnToday = 0; soldToday = 0; emo = null;
  ST.forge.busy = null; hero.carry = [];
  hero.x = 470; hero.y = 566; hero.outfit = 'shop'; hero.facing = 'down';
  streetSpawnT = 1.0;
  hero.moving = false; hero.wasMoving = false; hero.walkFrame = 0; hero.walkIdx = 0; hero.walkDist = 0;
  light.cur = 0; light.target = 0;
  closeRecipe(); closeModal(); refreshHud();
  toast('已重置到第 1 天');
}
function openDev() {
  if (modalKind && modalKind !== 'help') return;
  openModal('dev', '开发者测试');
  const body = $('modalBody');
  const note = document.createElement('div'); note.className = 'devNote';
  note.textContent = '自用测试入口：改动立即生效并保存。';
  body.appendChild(note);
  const st = document.createElement('div'); st.className = 'devStatus';
  const refreshDev = () => {
    st.textContent = '当前：第 ' + S.day + ' 天 · 金币 ' + S.gold + ' · 天赋点 ' + S.tp + ' · 累计卖出 ' + S.sold
      + (S.allUnlocked ? ' · 已全解锁' : '');
  };
  refreshDev(); body.appendChild(st);

  const sec1 = document.createElement('div'); sec1.className = 'devSec'; sec1.textContent = '跳转天数';
  body.appendChild(sec1);
  const row1 = document.createElement('div'); row1.className = 'devRow';
  for (const d of [1, 5, 10, 15, 22, 30, 40]) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'devBtn'; b.textContent = '第 ' + d + ' 天';
    b.addEventListener('click', () => { S.day = d; save(); refreshHud(); checkUnlocks(true); refreshDev(); toast('已跳转到第 ' + d + ' 天'); });
    row1.appendChild(b);
  }
  body.appendChild(row1);

  const sec2 = document.createElement('div'); sec2.className = 'devSec'; sec2.textContent = '资源 / 解锁';
  body.appendChild(sec2);
  const row2 = document.createElement('div'); row2.className = 'devRow';
  const addBtn = (label, fn) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'devBtn'; b.textContent = label;
    b.addEventListener('click', () => { fn(); save(); refreshHud(); refreshDev(); });
    row2.appendChild(b);
  };
  addBtn('金币 +500', () => { S.gold += 500; toast('金币 +500'); });
  addBtn('材料各 +20', () => { for (const m of MATS) S.mats[m.k] = (S.mats[m.k] || 0) + 20; toast('每种材料 +20'); });
  addBtn('解锁全部商品', () => {
    S.allUnlocked = true;
    for (const u of UNLOCK_DEFS) S.noticed[u.id] = true;
    toast('已解锁全部商品与配方');
  });
  addBtn('天赋点 +5', () => { S.tp += 5; toast('天赋点 +5'); });
  body.appendChild(row2);

  const sec3 = document.createElement('div'); sec3.className = 'devSec'; sec3.textContent = '重置';
  body.appendChild(sec3);
  const row3 = document.createElement('div'); row3.className = 'devRow';
  const rb = document.createElement('button'); rb.type = 'button'; rb.className = 'devBtn danger'; rb.textContent = '重置存档，从第 1 天重新开始';
  rb.addEventListener('click', () => {
    if (confirm('确定重置存档，从第 1 天重新开始？所有进度会清空。')) resetGame();
  });
  row3.appendChild(rb); body.appendChild(row3);

  $('modalFoot').appendChild(bigBtn('返回帮助', openHelp));
  $('modalFoot').appendChild(bigBtn('关闭', closeModal));
}

function showSummary(reason) {
  const f = FLOORS[cave.floor - 1] || FLOORS[0];
  const title = reason === 'clear' ? f.name + ' 通关！大丰收' : reason === 'dead' ? '受伤撤退…' : '撤退回营地';
  openModal('summary', title);
  const body = $('modalBody');
  const kept = cave.returned || {};
  let total = 0; for (const m of MATS) total += kept[m.k] || 0;
  const sub = document.createElement('div'); sub.className = 'msub';
  sub.textContent = reason === 'clear'
    ? '击败了 ' + f.boss.name + '，这趟带回 ' + total + ' 个材料（全部保留）'
    : '打不过先撤，这趟带回 ' + total + ' 个材料（撤退/受伤只保留一半）';
  body.appendChild(sub);
  const grid = document.createElement('div'); grid.className = 'lootGrid';
  for (const m of MATS) {
    const n = kept[m.k] || 0; if (!n) continue;
    const cell = document.createElement('div'); cell.className = 'lootCell';
    cell.appendChild(iconCvs(m.icon, 56));
    const nm = document.createElement('div'); nm.className = 'ln'; nm.textContent = m.name + ' ×' + n;
    cell.appendChild(nm); grid.appendChild(cell);
  }
  if (!grid.children.length) {
    const e = document.createElement('div'); e.className = 'msub'; e.textContent = '这次什么也没带回来，下次再去！';
    grid.appendChild(e);
  }
  body.appendChild(grid);
  const btn = bigBtn('确认', () => {
    closeModal();
    if (afterSummary) { const fn = afterSummary; afterSummary = null; fn(); }
    refreshHud();
  });
  $('modalFoot').appendChild(btn);
}

function shopUpgradeReady() {
  const lv = S.shopLv || 1;
  if (lv >= 4) return false;
  const nx = SHOP_LV_DEFS[lv + 1];
  return S.gold >= nx.needGold && S.sold >= nx.needSold;
}
function openShopUpgrade() {
  if (scene !== 'camp' || modalKind) return;
  closeRecipe();
  openModal('shopup', '店铺升级');
  renderShopUpgradeModal();
}
function renderShopUpgradeModal() {
  const body = $('modalBody'); body.innerHTML = '';
  const lv = S.shopLv || 1;
  const cur = SHOP_LV_DEFS[lv];
  const sub = document.createElement('div'); sub.className = 'msub';
  sub.textContent = '当前 Lv.' + lv + '「' + cur.name + '」 · 累计卖出 ' + S.sold + ' 件 · 金币 ' + S.gold + ' · 货架容量 ' + shelfCap() + ' 格';
  body.appendChild(sub);
  if (lv >= 4) {
    const ok = document.createElement('div'); ok.className = 'shopCond ok';
    ok.textContent = '店铺已是最高级「忍村总铺」';
    body.appendChild(ok);
  } else {
    const nx = SHOP_LV_DEFS[lv + 1];
    const row = (label, now, need) => {
      const d = document.createElement('div'); d.className = 'shopCond' + (now >= need ? ' ok' : '');
      d.innerHTML = '<span>' + label + '</span><b>' + Math.min(now, need) + ' / ' + need + (now >= need ? '  ✓' : '') + '</b>';
      body.appendChild(d);
    };
    row('累计卖出', S.sold, nx.needSold);
    row('金币', S.gold, nx.needGold);
    const info = document.createElement('div'); info.className = 'msub';
    info.textContent = '升级到 Lv.' + (lv + 1) + '「' + nx.name + '」：换整张新店铺地图 + 金光纸屑欢呼，货架容量 ' + [0, 12, 18, 24, 36][lv] + ' → ' + [0, 12, 18, 24, 36][lv + 1];
    body.appendChild(info);
  }
  const foot = $('modalFoot'); foot.innerHTML = '';
  if (lv < 4) {
    const nx = SHOP_LV_DEFS[lv + 1];
    const ok = S.gold >= nx.needGold && S.sold >= nx.needSold;
    const btn = bigBtn(ok ? '升级（扣 ' + nx.needGold + ' 金）' : '条件未达标', () => {
      const cur2 = S.shopLv || 1;
      if (cur2 >= 4) return;
      const tgt = SHOP_LV_DEFS[cur2 + 1];
      if (S.gold < tgt.needGold) { toast('金币不够（还差 ' + (tgt.needGold - S.gold) + ' 金）'); SFX.deny(); return; }
      if (S.sold < tgt.needSold) { toast('累计销量不够（还差 ' + (tgt.needSold - S.sold) + ' 件）'); SFX.deny(); return; }
      S.gold -= tgt.needGold; save(); refreshHud(); closeModal();
      startShopUpgradeFx(cur2, cur2 + 1);
    });
    if (!ok) btn.disabled = true; else btn.classList.add('ready');
    foot.appendChild(btn);
  }
  foot.appendChild(bigBtn('关闭', closeModal, 'ghost'));
}
let upRows = [];
function upCost(u) { const disc = Math.max(0.75, 1 - 0.05 * talentLv('shopDiscount')); return Math.max(5, Math.round(u.base * Math.pow(u.inc, S.up[u.id]) * disc / 5) * 5); }
function upDesc(u) {
  const l = S.up[u.id];
  if (u.id === 'dmg') return '手里剑伤害 ' + (12 + 5 * l) + (l < u.max ? ' → ' + (12 + 5 * (l + 1)) : '（已满级）');
  if (u.id === 'spd') return '移动速度 +' + Math.round((Math.pow(1.12, l) - 1) * 100) + '%' + (l < u.max ? ' → +' + Math.round((Math.pow(1.12, l + 1) - 1) * 100) + '%' : '（已满级）');
  if (u.id === 'craft') return '制作时间 -' + Math.round((1 - Math.pow(0.82, l)) * 100) + '%' + (l < u.max ? ' → -' + Math.round((1 - Math.pow(0.82, l + 1)) * 100) + '%' : '（已满级）');
  return '顾客耐心 ' + (24 + 4 * l) + ' 秒' + (l < u.max ? ' → ' + (24 + 4 * (l + 1)) + ' 秒' : '（已满级）');
}
function buildUpgradeModal() {
  openModal('upgrade', S.night ? '打烊啦！夜晚到了' : '休息一下');
  const body = $('modalBody');
  const sub = document.createElement('div'); sub.className = 'msub';
  sub.textContent = '今日收入 +' + earnToday + ' 金 · 卖出 ' + soldToday + ' 件 · 金币 ' + S.gold + (S.tp > 0 ? ' · 天赋点 ' + S.tp : '') + ' · 先升级再决定进洞或睡觉';
  body.appendChild(sub);
  // 店铺升级（金币 + 累计销量）
  const lv = S.shopLv || 1;
  const lvList = document.createElement('div'); lvList.className = 'uList'; body.appendChild(lvList);
  const lrow = document.createElement('div'); lrow.className = 'urow';
  const linfo = document.createElement('div'); linfo.className = 'uinfo';
  const lnm = document.createElement('div'); lnm.className = 'uname';
  const lds = document.createElement('div'); lds.className = 'udesc';
  const lbtn = document.createElement('button'); lbtn.type = 'button'; lbtn.className = 'ubuy';
  if (lv >= 4) {
    lnm.textContent = '店铺等级 Lv.4 · ' + SHOP_LV_DEFS[4].name + '（已满级）';
    lds.textContent = '店铺已经是忍村最大的一间啦';
    lbtn.textContent = '已满级'; lbtn.disabled = true;
  } else {
    const nx = SHOP_LV_DEFS[lv + 1];
    lnm.textContent = '升级店铺 Lv.' + lv + ' → Lv.' + (lv + 1) + ' · ' + nx.name;
    lds.textContent = '需要 累计卖出 ' + nx.needSold + ' 件 + ' + nx.needGold + ' 金（当前 销量 ' + S.sold + ' / 金币 ' + S.gold + '）· 升级后换新店铺地图';
    const canUp = S.gold >= nx.needGold && S.sold >= nx.needSold;
    lbtn.textContent = canUp ? '升级' : '未达标';
    lbtn.disabled = !canUp;
    if (canUp) lbtn.classList.add('ready');
    lbtn.addEventListener('click', () => {
      const cur = S.shopLv || 1;
      if (cur >= 4) return;
      const tgt = SHOP_LV_DEFS[cur + 1];
      if (S.gold < tgt.needGold) { toast('金币不够'); SFX.deny(); return; }
      if (S.sold < tgt.needSold) { toast('累计销量不够（还差 ' + (tgt.needSold - S.sold) + ' 件）'); SFX.deny(); return; }
      S.gold -= tgt.needGold; S.shopLv = cur + 1; save(); refreshHud();
      closeModal();
      startShopUpgradeFx(cur, cur + 1);
    });
  }
  linfo.appendChild(lnm); linfo.appendChild(lds);
  lrow.appendChild(linfo); lrow.appendChild(lbtn);
  lvList.appendChild(lrow);
  const list = document.createElement('div'); list.className = 'uList'; body.appendChild(list);
  upRows = [];
  for (const u of UPG) {
    const row = document.createElement('div'); row.className = 'urow';
    const info = document.createElement('div'); info.className = 'uinfo';
    const nm = document.createElement('div'); nm.className = 'uname'; nm.textContent = u.name;
    const lv = document.createElement('span'); lv.className = 'ulv'; nm.appendChild(lv);
    const ds = document.createElement('div'); ds.className = 'udesc';
    info.appendChild(nm); info.appendChild(ds);
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'ubuy';
    btn.addEventListener('click', () => {
      const cost = upCost(u);
      if (S.up[u.id] >= u.max) return;
      if (S.gold < cost) { toast('金币不够'); SFX.deny(); return; }
      S.gold -= cost; S.up[u.id]++; SFX.upg(); save();
      refreshUpgradeRows(); refreshHud();
    });
    row.appendChild(info); row.appendChild(btn);
    list.appendChild(row);
    upRows.push({ u, btn, lv, ds });
  }
  refreshUpgradeRows();
  const foot = $('modalFoot');
  if (S.night) {
    const canCave = caveLeft() > 0;
    const caveBtn = bigBtn(canCave ? '进山洞（' + caveLeft() + '次）' : '进洞已用完', () => { closeModal(); enterCave(); });
    if (!canCave) caveBtn.disabled = true;
    foot.appendChild(caveBtn);
    foot.appendChild(bigBtn('直接睡觉', () => sleepNextDay(), 'ghost'));
    foot.appendChild(bigBtn('先整理', closeModal, 'ghost'));
  } else {
    foot.appendChild(bigBtn('睡觉 · 开始第 ' + (S.day + 1) + ' 天', () => sleepNextDay()));
  }
}
function sleepNextDay(msg) {
  S.day++; S.night = false; earnToday = 0; soldToday = 0; light.target = 0;
  const vlg = talentLv('village');
  let vtxt = '';
  if (vlg) { const mk = Math.random() < 0.5 ? 'iron' : 'bone'; S.mats[mk] = (S.mats[mk] || 0) + vlg; vtxt = ' · 村民送来' + MATNAME[mk] + '×' + vlg; }
  save(); closeModal(); refreshHud(); checkUnlocks();
  toast((msg || ('第 ' + S.day + ' 天开始了：白天备货营业，晚上打烊后再进山洞')) + vtxt);
}
function refreshUpgradeRows() {
  const sub = $('modalBody').querySelector('.msub');
  if (sub) sub.textContent = '今日收入 +' + earnToday + ' 金 · 卖出 ' + soldToday + ' 件 · 金币 ' + S.gold + (S.tp > 0 ? ' · 天赋点 ' + S.tp : '') + ' · 先升级再决定进洞或睡觉';
  for (const r of upRows) {
    const u = r.u, l = S.up[u.id], cost = upCost(u);
    r.lv.textContent = ' Lv.' + l + ' / ' + u.max;
    r.ds.textContent = upDesc(u);
    if (l >= u.max) { r.btn.textContent = '已满级'; r.btn.disabled = true; }
    else { r.btn.textContent = '升级 ' + cost + ' 金'; r.btn.disabled = S.gold < cost; }
  }
}
let shopFx = null;
function startShopUpgradeFx(fromLv, toLv) {
  const L = SHOP_LV_DEFS[fromLv];
  const cx = (L.bld[0] + L.bld[1]) / 2, half = (L.bld[1] - L.bld[0]) / 2;
  S.shopLv = toLv; save(); refreshHud();
  shopFx = { t: 0, dur: 2.0, from: fromLv, to: toLv, done: false, parts: [], confetti: [] };
  for (let i = 0; i < 48; i++) {
    shopFx.parts.push({ x: cx + rnd(-half - 20, half + 20), y: rnd(430, 548), vx: rnd(-16, 16), vy: rnd(-160, -60), size: rnd(3, 7), life: rnd(0.9, 2.0), age: rnd(0, 0.5), col: pickOne(['#ffe066', '#fff2b0', '#ffd24d', '#ffb347']) });
  }
  for (let i = 0; i < 64; i++) {
    shopFx.confetti.push({ x: rnd(L.bld[0] - 10, L.bld[1] + 10), y: rnd(300, 380), vx: rnd(-70, 70), vy: rnd(-150, 20), g: 230, size: rnd(4, 8), rot: rnd(0, 6), spin: rnd(-8, 8), life: rnd(1.0, 2.2), age: rnd(0, 0.4), col: pickOne(['#ff7a7a', '#ffd24d', '#7ee06a', '#6ac8ff', '#f09aff', '#fff2b0']) });
  }
  SFX.cheer();
  refreshHud();
}
function updateShopFx(dt) {
  if (!shopFx) return;
  shopFx.t += dt;
  for (const p of shopFx.parts) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy -= 30 * dt; }
  for (const c of shopFx.confetti) { c.age += dt; c.vy += c.g * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.rot += c.spin * dt; }
  shopFx.parts = shopFx.parts.filter(p => p.age < p.life);
  shopFx.confetti = shopFx.confetti.filter(c => c.age < c.life);
  if (shopFx.t >= shopFx.dur && !shopFx.done) {
    shopFx.done = true;
    const to = shopFx.to;
    applyShopLevel(to);
    SFX.upg();
    floatText(CUR_LV.counter.x, CUR_LV.counter.y - 120, '店铺升级 Lv.' + to + '！', '#ffe066', 30, 1.6);
    toast('店铺升到 Lv.' + to + '「' + SHOP_LV_DEFS[to].name + '」！');
    save(); refreshHud();
  }
  if (shopFx.t >= shopFx.dur + 0.6) shopFx = null;
}
function drawShopFxBack() {
  if (!shopFx || shopFx.done || !campBgCv) return;
  const L = SHOP_LV_DEFS[shopFx.from];
  const x0 = L.bld[0] - 18, x1 = L.bld[1] + 18, y0 = 314, w = x1 - x0, h = 238;
  const cx = (x0 + x1) / 2, cy = y0 + h / 2;
  const k = Math.abs(Math.sin(shopFx.t * Math.PI * 2.2));
  const sc = 1 + 0.055 * k;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.translate(cx, cy); ctx.scale(sc, sc);
  ctx.drawImage(campBgCv, x0, y0, w, h, -w / 2, -h / 2, w, h);
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const gr = ctx.createRadialGradient(cx, cy, 50, cx, cy, w * 0.66);
  gr.addColorStop(0, 'rgba(255,226,130,' + (0.22 + 0.14 * k) * (1 - shopFx.t / shopFx.dur * 0.6) + ')');
  gr.addColorStop(0.55, 'rgba(255,206,100,' + (0.10 * k + 0.05) + ')');
  gr.addColorStop(1, 'rgba(255,206,100,0)');
  ctx.fillStyle = gr; ctx.fillRect(cx - w, cy - h, w * 2, h * 2);
  ctx.restore();
}
function drawShopFxFront() {
  if (!shopFx) return;
  ctx.save();
  for (const p of shopFx.parts) {
    const a = clamp(1 - p.age / p.life, 0, 1);
    ctx.globalAlpha = a; ctx.fillStyle = p.col;
    ctx.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
  }
  for (const c of shopFx.confetti) {
    const a = clamp((c.life - c.age) / 0.5, 0, 1);
    ctx.save(); ctx.globalAlpha = a; ctx.translate(c.x, c.y); ctx.rotate(c.rot);
    ctx.fillStyle = c.col; ctx.fillRect(-c.size / 2, -c.size / 3, c.size, c.size * 0.66);
    ctx.restore();
  }
  ctx.restore();
}
function openShop() {
  if (scene !== 'camp' || modalKind || changing) return;
  if (S.night) { toast('已经打烊了，明天再开业吧'); SFX.deny(); return; }
  closeRecipe();
  shopOpen = true; earnToday = 0; soldToday = 0; emo = null;
  // 开业时主角站到柜台后招呼顾客（可继续在店内自由走动）
  hero.x = CUR_LV.openPos.x; hero.y = CUR_LV.openPos.y; hero.facing = 'down'; hero.moving = false; hero.wasMoving = false;
  hero.walkFrame = 0; hero.walkIdx = 0; hero.walkDist = 0;
  SFX.openBell();
  light.target = 1;
  floatText(468, 470, '开业啦！', '#ffe066', 28, 1.1);
  refreshHud();
}
function endDay() {
  if (scene !== 'camp' || modalKind || changing) return;
  closeRecipe();
  const wasOpen = shopOpen;
  if (S.pendingGold > 0) {
    const amt = Math.round(S.pendingGold * (1 + 0.05 * talentLv('coinString'))); S.gold += amt; S.pendingGold = 0;
    floatText(COUNTER.x, COUNTER.y - 84, '自动收银 +' + amt + ' 金', '#ffe066', 24, 1.2);
    SFX.cash();
  }
  shopOpen = false;
  customers = customers.filter(c => c.state === 'street');
  reindexSlots(); emo = null;
  light.target = 2;
  if (wasOpen) { S.night = true; SFX.closeBell(); }
  save(); refreshHud();
  buildUpgradeModal();
}

/* ============================ 帮助 ============================ */
function openHelp() {
  if (modalKind && modalKind !== 'help' && modalKind !== 'dev') return;
  openModal('help', '忍村杂货铺 · 玩法');
  const body = $('modalBody');
  const lines = [
    '1. 按住屏幕拖动在营地走路。打怪捡回的材料直接进仓库，点右上角 ☰ 菜单里的「仓库」看数量；走到后院锻造炉按「锻造」，从仓库扣材料打装备，成品放进铁砧左边的成品箱。点成品箱或屏幕上方「货架」按钮打开上架台：上面是货架格子，下面是成品箱；点成品箱里的装备卡片整叠上架，点货架上的卡片整叠收回，同种同档堆叠占 1 格，货架格数随店铺等级扩容 12 / 18 / 24 / 36 格。也可以走近成品箱抱起（最多 10 件），走到店铺后墙外侧的后路自动上架。',
    '2. 点右下角木牌「开业」开始营业（再点变「打烊」，打烊后变「睡觉」，一块木牌三个状态轮换）。开业前街上只有路人走过，开业后每 4-7 秒来一个路人，货架有货时至少三成停下：一部分到柜台前排队，一部分进店在货架前逛，看中后自动成交（也可点顾客立即交货），钱飞到收银台；走近收银台点「收钱」入账，或者打烊自动收。',
    '3. 点右下角木牌「打烊」结束营业进入夜晚，弹窗里可以升级能力（花费已收紧，要攒钱）。店铺升级在右上角 ☰ 菜单「店铺」里：1→2 需累计卖出 30 件 + 300 金，2→3 需 90 件 + 900 金，3→4 需 200 件 + 2500 金；达标会发光，点升级扣金币换整张新地图（金光纸屑欢呼 2 秒），货架容量 12/18/24/36。',
    '3.5 店铺门口左侧有委托板：每天 3 个委托（只出已解锁装备、不重复），带客人头像和一句话；有普通、限时急单（5 分钟）、神秘委托（交付后揭晓重奖）、极品委托（只要 4 档极品）、连环委托（交完第 1 环追加第 2 环）、节日大单（大量同款），交货给金币 + 材料，只限当天（打烊后刷新）；点委托板或走近按「委托」查看。',
    '4. 走近左上山洞选层进洞（白天晚上都能进，营业中要先打烊）：每天默认进 1 次（随天数 / 店铺等级 / 天赋可加到 2-4 次），一趟材料约 20-30 个刚好够一天锻造 6-10 件；共 10 层，房间数随层数增加（1 层 4 房、2 层 5 房、3 层 6 房、4 层 7 房、5 层 8 房，6 层起每层再加 1 间）：入口、若干战斗房、精英房、Boss 房，以及商人 / 宝箱 / 祭坛随机 1 个；房间是不规则岩洞（有大有小、四角圆缺），清完一房开 2-4 个门选方向（精英房可抄近路直达 Boss），右上角小地图标已探索房间。进洞先 3 选 1 选本趟武器（手里剑远程 / 忍刀近战 / 苦无穿透），清房后的三选一优先出匹配强化（手里剑多重弹射、忍刀刀气吸血横扫、苦无穿透暴击），也会混入材料 +50% / 宝箱率 / 爱心。Boss 房门有骷髅牌 + 红光，商人 / 宝箱 / 祭坛门有小图标门牌。罐子木箱石头成堆摆放，打碎一个会连锁碎裂一片。Boss 每 12 秒召唤 2 只小怪（场上最多 10 只），还会放火球雨 / 毒液弹 / 环形弹幕（红圈预警记得走位躲开）。打不过可撤退（材料保留一半）。',
    '5. 营地左上的枯树是网状天赋树：40 个节点 / 76 级分战斗（攻击/攻速/暴击/移速/生命/吸血/范围/宝箱嗅觉/满载而归/破甲/寻宝）、经营（锻造速度/品质/极品溢价/客流/耐心/货架扩容/货架加层/委托奖励/店铺折扣/招牌）、后勤（每日进洞/小帮工学徒·伙计·掌柜/帮工勤快/仓库扩容/村子建设/季节活动/采集术/拾取术/省料/茶摊/钱串）三条分支；点亮相邻节点才解锁下一层，分支越深越贵（节点右上角数字是花费，1-4 点），点节点看说明再确认点亮，点亮时节点发光跳字、立刻生效；点亮越多树越茂盛。',
    '6. 锻造偶尔会敲出「极品」装备：卖价翻倍（×2），主角会高兴地跳起来；极品上架后金光环绕，还会吸引更多顾客进店。铁砧上方的小绿条是锻造进度，每敲一下都有叮当声和飞溅火花；升级里的「锻造速度」可以让敲得更快。右上角 ☰ 菜单里的「音效 开/关」可随时静音（同时停 BGM 与音效）。店铺背景音乐用仓库里的夜市 BGM（准备 / 营业两首循环，音量约为原来的三分之一，切换淡入淡出 1 秒）；进洞停 BGM 只留战斗音效（打击 / 爆炸 / 拾取 / 升级 / 宝箱做多做爽）；金币、卖货、收钱用短促的仓库市集音效。',
    '7. 装备全部摆在店铺货架里；不再用代码画长桌等家具，日后换大货架素材再接。',
    '金币、天数、库存、天赋、解锁进度都会自动保存。'
  ];
  for (const t of lines) {
    const p = document.createElement('div'); p.className = 'hpx'; p.textContent = t; body.appendChild(p);
  }
  const storyRow = document.createElement('div'); storyRow.className = 'sub2';
  storyRow.appendChild(bigBtn('游戏背景', () => { closeModal(); showIntro(); }));
  const sndBtn = bigBtn('声音：' + (sfxOn ? '开' : '关'), () => {
    sfxOn = !sfxOn; S.sfx = sfxOn; save();
    sndBtn.textContent = '声音：' + (sfxOn ? '开' : '关'); refreshMuteBtn();
    if (sfxOn) { audio(); bgmResume(); SFX.ding(); } else bgmPause();
  });
  storyRow.appendChild(sndBtn);
  body.appendChild(storyRow);
  const devLink = document.createElement('button');
  devLink.type = 'button'; devLink.className = 'devLink'; devLink.textContent = '开发者测试';
  devLink.addEventListener('click', openDev);
  body.appendChild(devLink);
  $('modalFoot').appendChild(bigBtn('知道了', closeModal));
}

/* ============================ 输入 ============================ */
function stagePos(e) {
  const r = stage.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
function onDown(e) {
  e.preventDefault();
  audio();
  if (modalKind) return;
  const p = stagePos(e);
  if (scene === 'cave') {
    joy.active = true; joy.id = e.pointerId;
    joy.bx = p.x; joy.by = p.y; joy.x = p.x; joy.y = p.y; joy.dx = 0; joy.dy = 0;
    try { cvs.setPointerCapture(e.pointerId); } catch (err) { }
    return;
  }
  if (shopOpen) {
    // 点顾客 = 交货（优先于一切场景热区，命中框按人物整体判定）
    let best = null, bd = 1e9;
    for (const c of customers) {
      if (c.dead) continue;
      const ch = c.h || NPC_H;
      const servable = c.state === 'queue' || c.state === 'toqueue' || c.state === 'cashwait';
      let score = 1e9;
      if (servable) {
        // 头顶需求图标（气泡）优先命中：点图标立即成交
        const by = custBubbleTop(c, time) + 21;
        if (Math.abs(p.x - c.x) <= 42 && Math.abs(p.y - by) <= 44) score = -1000;
      }
      if (score > -1000) {
        const hw = Math.max(34, ch * 0.44);
        const top = c.y - ch - 14, bot = c.y + 20;
        if (p.x < c.x - hw || p.x > c.x + hw || p.y < top || p.y > bot) continue;
        score = Math.hypot(p.x - c.x, p.y - (c.y - ch * 0.5));
      }
      if (score < bd) { bd = score; best = c; }
    }
    if (best) {
      if (best.state === 'queue' || best.state === 'toqueue' || best.state === 'cashwait') serveCustomer(best);
      return;
    }
    // 营业中点收银台 = 收钱
    if (Math.hypot(p.x - TAP.counter.x, p.y - TAP.counter.y) < TAP.counter.r + 10) { collectCash(); return; }
    if (Math.hypot(p.x - TAP.comm.x, p.y - TAP.comm.y) < TAP.comm.r) { openComm(); return; }
    if (Math.hypot(p.x - TAP.bin.x, p.y - TAP.bin.y) < TAP.bin.r) { openShelfBin(); return; }
    // 营业中其他位置不触发任何打烊/睡觉提示；只有走到小屋旁点小屋才打烊
    if (Math.hypot(p.x - TAP.house.x, p.y - TAP.house.y) < TAP.house.r) {
      if (heroNearHouse()) endDay();
      return;
    }
    if (recipeOpen) { closeRecipe(); return; }
    // 营业中点击招牌/货架不弹提示，下方摇杆照常可走动
    if (Math.hypot(p.x - TAP.stall.x, p.y - TAP.stall.y) < TAP.stall.r) return;
    joy.active = true; joy.id = e.pointerId;
    joy.bx = p.x; joy.by = p.y; joy.x = p.x; joy.y = p.y; joy.dx = 0; joy.dy = 0;
    try { cvs.setPointerCapture(e.pointerId); } catch (err) { }
    return;
  }
  if (changing) return;
  if (Math.hypot(p.x - TAP.cave.x, p.y - TAP.cave.y) < TAP.cave.r) { enterCave(); return; }
  if (Math.hypot(p.x - TAP.forge.x, p.y - TAP.forge.y) < TAP.forge.r) { openRecipe('forge'); return; }
  if (Math.hypot(p.x - TAP.talent.x, p.y - TAP.talent.y) < TAP.talent.r) { openTalent(); return; }
  if (Math.hypot(p.x - TAP.counter.x, p.y - TAP.counter.y) < TAP.counter.r + 10) { collectCash(); return; }
  if (Math.hypot(p.x - TAP.comm.x, p.y - TAP.comm.y) < TAP.comm.r) { openComm(); return; }
  if (Math.hypot(p.x - TAP.bin.x, p.y - TAP.bin.y) < TAP.bin.r) { openShelfBin(); return; }
  if (Math.hypot(p.x - TAP.house.x, p.y - TAP.house.y) < TAP.house.r) {
    if (heroNearHouse()) endDay();
    return;
  }
  if (Math.hypot(p.x - TAP.stall.x, p.y - TAP.stall.y) < TAP.stall.r) {
    if (recipeOpen) { closeRecipe(); return; }
    openShop(); return;
  }
  if (recipeOpen) { closeRecipe(); return; }
  joy.active = true; joy.id = e.pointerId;
  joy.bx = p.x; joy.by = p.y; joy.x = p.x; joy.y = p.y; joy.dx = 0; joy.dy = 0;
  try { cvs.setPointerCapture(e.pointerId); } catch (err) { }
}
function onMove(e) {
  if ((scene === 'cave' || scene === 'camp') && joy.active && e.pointerId === joy.id) {
    const p = stagePos(e);
    const R = 52;
    let dx = p.x - joy.bx, dy = p.y - joy.by;
    const d = Math.hypot(dx, dy);
    if (d > R) {
      // 摇杆基点跟着手指走，摇杆帽始终贴住手指：360 度跟手、无延迟
      const k = (d - R) / d;
      joy.bx += dx * k; joy.by += dy * k;
      dx = p.x - joy.bx; dy = p.y - joy.by;
    }
    joy.x = joy.bx + dx; joy.y = joy.by + dy;
    joy.dx = dx / R; joy.dy = dy / R;
  }
}
function onUp(e) {
  if (e.pointerId === joy.id) { joy.active = false; joy.id = -1; joy.dx = 0; joy.dy = 0; }
}
cvs.addEventListener('pointerdown', onDown);
window.addEventListener('pointermove', onMove);
window.addEventListener('pointerup', onUp);
window.addEventListener('pointercancel', onUp);
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'a' || k === 'arrowleft') keys.left = true;
  if (k === 'd' || k === 'arrowright') keys.right = true;
  if (k === 'w' || k === 'arrowup') keys.up = true;
  if (k === 's' || k === 'arrowdown') keys.down = true;
});
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (k === 'a' || k === 'arrowleft') keys.left = false;
  if (k === 'd' || k === 'arrowright') keys.right = false;
  if (k === 'w' || k === 'arrowup') keys.up = false;
  if (k === 's' || k === 'arrowdown') keys.down = false;
});
window.addEventListener('contextmenu', (e) => e.preventDefault());

/* ============================ 构建 UI ============================ */
function buildRecipePanel() {
  const row = $('recipeRow'); row.innerHTML = '';
  for (const r of RECIPES) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'recipe';
    const ic = iconCvs(r.icon, 66);
    const nm = document.createElement('div'); nm.className = 'rname'; nm.textContent = r.name;
    const cost = document.createElement('div'); cost.className = 'rcost';
    const price = document.createElement('div'); price.className = 'rprice';
    const have = document.createElement('div'); have.className = 'rhave';
    b.appendChild(ic); b.appendChild(nm); b.appendChild(cost); b.appendChild(price); b.appendChild(have);
    b.addEventListener('click', () => tryCraft(r.id));
    row.appendChild(b);
    recipeEls[r.id] = { b, cost, price, have };
  }
}
function refreshMuteBtn() { const mb = $('muteBtn'); if (mb) mb.textContent = sfxOn ? '音效 开' : '音效 关'; }
function toggleSfx() {
  sfxOn = !sfxOn; S.sfx = sfxOn; save(); refreshMuteBtn();
  if (sfxOn) { audio(); bgmResume(); SFX.ding(); } else bgmPause();
}
function bindUi() {
  $('actBtn').addEventListener('click', () => {
    const a = computeAct();
    if (a) a.fn();
  });
  $('retreatBtn').addEventListener('click', () => {
    if (scene === 'cave' && cave.state !== 'done') endCave('retreat');
  });
  $('rpClose').addEventListener('click', closeRecipe);
  $('helpBtn').addEventListener('click', openHelp);
  $('whBtn').addEventListener('click', () => { const hm = $('hudMenu'); if (hm) hm.classList.remove('show'); openWarehouse(); });
  const mb2 = $('menuBtn'); if (mb2) mb2.addEventListener('click', () => { const hm = $('hudMenu'); if (hm) hm.classList.toggle('show'); });
  const hmt = $('hmTalent'); if (hmt) hmt.addEventListener('click', () => { const hm = $('hudMenu'); if (hm) hm.classList.remove('show'); openTalent(); });
  const hms = $('hmShop'); if (hms) hms.addEventListener('click', () => { const hm = $('hudMenu'); if (hm) hm.classList.remove('show'); openShopUpgrade(); });
  const stb = $('stallBtn'); if (stb) stb.addEventListener('click', () => {
    if (scene !== 'camp' || modalKind || changing) return;
    if (shopOpen) { endDay(); return; }
    if (S.night) { sleepNextDay(); return; }
    openShop();
  });
  const sb = $('shelfBtn'); if (sb) sb.addEventListener('click', openShelfBin);
  const mb = $('muteBtn');
  if (mb) { refreshMuteBtn(); mb.addEventListener('click', toggleSfx); }
  $('intro').addEventListener('click', closeIntro);
  const ig = $('icGold'); const gx = ig.getContext('2d'); gx.imageSmoothingEnabled = false;
  if (IMG.coin) gx.drawImage(IMG.coin, 2, 4, 68, 64);
  else { gx.fillStyle = '#ffd24d'; gx.beginPath(); gx.arc(36, 36, 26, 0, TAU); gx.fill(); }
}

/* ============================ 主循环 ============================ */
function uiTick(dt) {
  if (toastT > 0) { toastT -= dt; if (toastT <= 0) $('toast').classList.remove('show'); }
  uiTimer += dt;
  if (uiTimer > 0.2) {
    uiTimer = 0;
    if (recipeOpen) refreshRecipe();
    if (modalKind === 'upgrade') refreshUpgradeRows();
  }
}
function loop(ts) {
  requestAnimationFrame(loop);
  if (!ready) return;
  if (!last) last = ts;
  const dt = Math.min(0.05, Math.max(0, (ts - last) / 1000));
  last = ts; time = ts / 1000;
  if (scene === 'camp') { updateCamp(dt); if (scene === 'camp') drawCamp(); else drawCave(); }
  else { updateCave(dt); if (scene === 'cave') drawCave(); else drawCamp(); }
  if (modalKind === 'talent' && talentView) drawTalentTree(time);
  updateLight(dt);
  updateBgm();
  uiTick(dt);
}

/* ============================ 启动 ============================ */
async function boot() {
  const jobs = [];
  for (const k in A.icons) jobs.push(loadImg(A.icons[k]).then(im => { IMGR[k] = im; IMG[k] = toneImg(im); }));
  for (const k in A.sheets) jobs.push(loadImg(A.sheets[k]).then(im => { IMG['sheet_' + k] = toneImg(im); }));
  jobs.push(loadImg(A.camp).then(im => { IMG.camp = toneImg(im); }));
  IMG.shopMaps = {};
  if (A.shopMaps) for (const k in A.shopMaps) jobs.push(loadImg(A.shopMaps[k]).then(im => { IMG.shopMaps[k] = im; }));
  IMG.tilesets = {};
  if (A.tilesets) for (const k in A.tilesets) jobs.push(loadImg(A.tilesets[k]).then(im => { IMG.tilesets[k] = im; }));
  jobs.push(loadImg(A.floor).then(im => { IMG.floor = toneImg(im); }));
  jobs.push(loadImg(A.rock).then(im => { IMG.rock = toneImg(im); }));
  jobs.push(loadImg(A.crate).then(im => { IMG.crate = toneImg(im); }));
  if (A.heroWalk) for (const k in A.heroWalk) jobs.push(loadImg(A.heroWalk[k]).then(im => { WALK_IMG[k] = toneImg(im); }));
  if (A.npcs) for (const k in A.npcs) jobs.push(loadImg(A.npcs[k]).then(im => { NPC_IMG[k] = toneImg(im); }));
  if (A.props) for (const k in A.props) jobs.push(loadImg(A.props[k]).then(im => { PROP[k] = toneImg(im); }));
  if (A.containers) for (const k in A.containers) jobs.push(loadImg(A.containers[k]).then(im => { CONT[k] = toneImg(im); }));
  if (A.crates) for (const k in A.crates) jobs.push(loadImg(A.crates[k]).then(im => { CRATE[k] = toneImg(im); }));
  if (A.extraIcons) for (const k in A.extraIcons) jobs.push(loadImg(A.extraIcons[k]).then(im => { IMG[k] = im; }));
  if (A.ninja) {
    for (const k in A.ninja.sheets) jobs.push(loadImg(A.ninja.sheets[k].data).then(im => { NINJA[k] = toneImg(im, 1.08); NINJA_FR[k] = { fw: A.ninja.sheets[k].frameWidth, fh: A.ninja.sheets[k].frameHeight }; }));
    if (A.ninja.images) for (const k in A.ninja.images) jobs.push(loadImg(A.ninja.images[k]).then(im => { NINJA_IMG[k] = im; }));
  }
  await Promise.all(jobs);
  ninjaPrep();
  tintNinjaVariant('grunt', 'slime', '#7fe07a'); // 像素素材库小怪变色：绿忍（原史莱姆位）
  buildBossTints();
  // 逐个验收人物帧绑定：7 个 NPC 各 3 走路帧 + 1 背面；主角 3 朝向×3 帧 + 3 搬运帧
  for (const p of NPC_KEYS) {
    const ks = (NPC_FRAME_KEYS[p] || []).concat([NPC_BACK_KEYS[p]]);
    if (ks.length !== 4 || ks.some(k => !NPC_IMG[k])) console.error('[忍村杂货铺] NPC 帧绑定缺失:', p, ks);
  }
  for (const o of ['shop', 'combat']) for (const v of ['Front', 'Back', 'Side']) for (let i = 0; i < 3; i++) {
    if (!WALK_IMG[o + v + i]) console.error('[忍村杂货铺] 主角帧缺失:', o + v + i);
  }
  for (const v of ['Front', 'Back', 'Side']) if (!WALK_IMG['carry' + v]) console.error('[忍村杂货铺] 搬运帧缺失:', v);
  applyShopLevel(S.shopLv || 1);
  ensureComm();
  for (const k in A.sheets) {
    const im = IMG['sheet_' + k]; if (!im) continue;
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const x = c.getContext('2d');
    x.drawImage(im, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
    SHEET_W[k] = c;
  }
  for (const k in BOSS) {
    const im = BOSS[k]; if (!im) continue;
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const x = c.getContext('2d');
    x.drawImage(im, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
    BOSS_W[k] = c;
  }
  for (const k in MON) {
    const im = MON[k]; if (!im) continue;
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const x = c.getContext('2d');
    x.drawImage(im, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height);
    MON_W[k] = c;
  }
  RECIPES.forEach(r => { bounceT[r.id] = 0; });
  streetSpawnT = 1.0;
  for (let i = 0; i < 2; i++) spawnWalker();
  // 旧存档已有进度，不重复提示解锁
  for (const u of UNLOCK_DEFS) if (u.test()) S.noticed[u.id] = true;
  buildRecipePanel();
  bindUi();
  if (!S.prod) S = defaultState();
  refreshHud();
  ready = true;
  if (!S.introSeen) showIntro();
  requestAnimationFrame(loop);
}
window.addEventListener('beforeunload', save);
boot();
})();
