// Every sound in the game is synthesised here, through the Web Audio context
// Phaser already owns — the project ships no audio files at all.
//
// Effects are short oscillator and noise envelopes. The music is a loop of bass,
// lead and hat steps, queued a little ahead of the clock by a Phaser timer on
// whichever scene asked for it.

const A = {
  ctx: null,
  master: null,
  compressor: null,
  sfx: null,
  music: null,
  reverb: null,
  drone: null,
  noise: null,
  pan: 0,
  shotAt: 0,
  hitAt: 0,
  killAt: 0,
  // How far the music is ducked for a menu or a ceremony, and the wave the
  // battle drums are climbing with.
  duck: 1,
  wave: 1
};

let track = null;
let unlockHooked = false;

// Kept deliberately low: the mix should sit under the player's ears, not shout
// at them. The compressor below is what lets a wall of explosions stay soft on
// the ears while still sounding big.
const MASTER_VOLUME = 0.5;
const SFX_VOLUME = 0.78;
// 音量: the music sits at about half the effects' volume, so it never covers
// a gunshot, a hit or a pickup.
const MUSIC_VOLUME = SFX_VOLUME * 0.5;

// 音乐开关: the setting is kept locally, on by default, and only the music is
// switched — the effects keep their own volume.
const MUSIC_KEY = 'meat-battle-music';
let musicOn = true;
try {
  if (typeof window !== 'undefined' && window.localStorage) {
    musicOn = window.localStorage.getItem(MUSIC_KEY) !== 'off';
  }
} catch (error) {
  musicOn = true;
}

export function initAudio(scene) {
  const sound = scene && scene.sound;
  const ctx = sound && sound.context;
  if (!ctx) return;

  if (A.ctx === ctx) return;
  A.ctx = ctx;
  A.drone = null;

  A.master = ctx.createGain();
  A.master.gain.value = MASTER_VOLUME;

  // A gentle glue compressor: it rounds off the peaks that make a busy mix
  // sound harsh, so volume can come from weight rather than brightness.
  if (ctx.createDynamicsCompressor) {
    const glue = ctx.createDynamicsCompressor();
    glue.threshold.value = -18;
    glue.knee.value = 22;
    glue.ratio.value = 3;
    glue.attack.value = 0.006;
    glue.release.value = 0.25;

    A.master.connect(glue);
    glue.connect(ctx.destination);
    A.compressor = glue;
  } else {
    A.master.connect(ctx.destination);
  }

  A.sfx = ctx.createGain();
  A.sfx.gain.value = SFX_VOLUME;
  A.sfx.connect(A.master);

  A.music = ctx.createGain();
  A.music.gain.value = musicOn ? MUSIC_VOLUME * (A.duck || 1) : 0;
  A.music.connect(A.master);

  // 余韵: a small plate of generated noise gives the plucked strings a room
  // to ring in. If the browser refuses the convolver the dry mix still stands.
  A.reverb = null;
  if (ctx.createConvolver) {
    try {
      const reverb = ctx.createConvolver();
      reverb.buffer = makeImpulse(ctx, 1.25, 2.8);
      const send = ctx.createGain();
      send.gain.value = 0.32;
      const warm = ctx.createBiquadFilter();
      warm.type = 'lowpass';
      warm.frequency.value = 3200;
      A.music.connect(send);
      send.connect(reverb);
      reverb.connect(warm);
      warm.connect(A.master);
      A.reverb = reverb;
    } catch (error) {
      A.reverb = null;
    }
  }

  A.noise = makeNoise(ctx, 0.5);
  hookUnlock();
}

/// iOS keeps the context asleep until the player touches something. The
/// gesture listeners wake it once, quietly, and never throw if it stays asleep.
export function resumeAudio() {
  if (!A.ctx) return;
  try {
    if (A.ctx.state === 'suspended' || A.ctx.state === 'interrupted') {
      const pending = A.ctx.resume();
      if (pending && pending.catch) pending.catch(() => {});
    }
  } catch (error) {
    // Still asleep: the next touch tries again.
  }
}

function hookUnlock() {
  if (unlockHooked || typeof window === 'undefined') return;
  unlockHooked = true;

  const wake = () => {
    resumeAudio();
    if (track && A.ctx) {
      // The clock starts now, so the loop picks up from this moment.
      track.next = Math.max(track.next, A.ctx.currentTime + 0.08);
    }
  };

  for (const name of ['pointerdown', 'touchstart', 'keydown']) {
    window.addEventListener(name, wake, { passive: true });
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) wake();
    });
  }
}

/// 混响: a short stereo impulse response — noise falling away fast — for the
/// convolver that sits behind the music bus.
function makeImpulse(ctx, seconds, decay) {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * seconds));
  const buffer = ctx.createBuffer(2, length, rate);

  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay);
    }
  }
  return buffer;
}

function makeNoise(ctx, seconds) {
  const frames = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, frames, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < frames; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function clock() {
  return A.ctx ? A.ctx.currentTime : 0;
}

/// Where a sound sits in the stereo field, from the x of whatever made it. A
/// hit on the left of the arena lands a little to the left; the player's own
/// actions stay near the middle, so nothing ever sounds detached.
export function panFor(x, width) {
  if (!Number.isFinite(x) || !Number.isFinite(width) || width <= 0) return 0;
  const n = (x / width) * 2 - 1;
  return Math.max(-0.5, Math.min(0.5, n * 0.7));
}

/// Routes one voice through a panner when the browser allows it. Every voice
/// builds its own, so a hundred overlapping shots still pan independently.
function connectPan(node, dest, pan) {
  const ctx = A.ctx;
  if (!ctx || !dest) return;

  if (pan && Math.abs(pan) > 0.01 && ctx.createStereoPanner) {
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    node.connect(panner);
    panner.connect(dest);
    return;
  }

  node.connect(dest);
}

function tone(opts) {
  const ctx = A.ctx;
  if (!ctx) return;

  const {
    freq = 440,
    to = null,
    type = 'square',
    dur = 0.12,
    vol = 0.2,
    at = 0,
    pan = 0,
    bus = A.sfx
  } = opts;

  if (!bus) return;

  const start = A.ctx.currentTime + Math.max(0, at);
  const stop = start + Math.max(0.02, dur);

  const osc = A.ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(Math.max(20, freq), start);
  if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), stop);

  const gain = A.ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), start + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, stop);

  osc.connect(gain);
  connectPan(gain, bus, pan);
  osc.start(start);
  osc.stop(stop + 0.03);
}

function noise(opts) {
  const ctx = A.ctx;
  if (!ctx || !A.noise) return;

  const {
    dur = 0.18,
    vol = 0.25,
    at = 0,
    filter = 1200,
    type = 'lowpass',
    slide = null,
    pan = 0,
    bus = A.sfx
  } = opts;

  if (!bus) return;

  const start = A.ctx.currentTime + Math.max(0, at);
  const stop = start + Math.max(0.02, dur);

  const src = A.ctx.createBufferSource();
  src.buffer = A.noise;

  const band = A.ctx.createBiquadFilter();
  band.type = type;
  band.frequency.setValueAtTime(Math.max(60, filter), start);
  if (slide) {
    band.frequency.exponentialRampToValueAtTime(Math.max(60, slide), stop);
  }

  const gain = A.ctx.createGain();
  gain.gain.setValueAtTime(Math.max(0.0002, vol), start);
  gain.gain.exponentialRampToValueAtTime(0.0001, stop);

  src.connect(band);
  band.connect(gain);
  connectPan(gain, bus, pan);
  src.start(start);
  src.stop(stop + 0.03);
}

export const Sfx = {
  /// One gun sound per weapon family, so the loadout can be heard as well as
  /// seen: a kinetic pop, an energy pew, a rocket's launch, a blade's whoosh.
  /// Ten weapons fire on their own timers, so the whole thing is rate-limited —
  /// it is the texture of the battle, not ten separate guns.
  shoot(style = 'bullet', pan = 0) {
    if (!A.ctx || clock() - A.shotAt < 0.05) return;
    A.shotAt = clock();

    if (style === 'energy') {
      // Laser: a falling whistle with a little air on top, never a shrill beep.
      tone({ freq: 1180, to: 520, type: 'sine', dur: 0.08, vol: 0.032, pan });
      tone({
        freq: 1760,
        to: 880,
        type: 'triangle',
        dur: 0.05,
        vol: 0.016,
        at: 0.01,
        pan
      });
      noise({ dur: 0.05, vol: 0.012, filter: 3200, type: 'highpass', pan });
      return;
    }

    if (style === 'explosive') {
      // Rocket: the launch is a low push and a hiss of escaping air.
      tone({ freq: 150, to: 60, type: 'triangle', dur: 0.18, vol: 0.07, pan });
      noise({ dur: 0.22, vol: 0.048, filter: 900, slide: 300, pan });
      return;
    }

    if (style === 'blade') {
      // Thrown blade: a short, airy sweep rather than a report.
      noise({
        dur: 0.16,
        vol: 0.055,
        filter: 1800,
        slide: 700,
        type: 'bandpass',
        pan
      });
      tone({ freq: 900, to: 300, type: 'triangle', dur: 0.08, vol: 0.018, pan });
      return;
    }

    // Kinetic: a soft pop, not a crack.
    tone({ freq: 620, to: 300, type: 'square', dur: 0.055, vol: 0.034, pan });
    noise({ dur: 0.035, vol: 0.018, filter: 2200, type: 'highpass', pan });
  },

  /// 平底锅: a metal ring, short and slightly detuned, so it reads as a pan
  /// rather than another gun.
  clang(pan = 0) {
    if (!A.ctx || clock() - (A.clangAt || 0) < 0.09) return;
    A.clangAt = clock();

    tone({ freq: 604, to: 560, type: 'triangle', dur: 0.28, vol: 0.07, pan });
    tone({ freq: 912, to: 880, type: 'square', dur: 0.16, vol: 0.024, pan });
    tone({ freq: 1480, to: 1420, type: 'sine', dur: 0.12, vol: 0.016, pan });
    noise({ dur: 0.06, vol: 0.026, filter: 2600, type: 'bandpass', pan });
  },

  hit(pan = 0) {
    if (!A.ctx || clock() - A.hitAt < 0.05) return;
    A.hitAt = clock();
    noise({ dur: 0.05, vol: 0.045, filter: 3200, type: 'bandpass', pan });
  },

  kill(pan = 0) {
    if (!A.ctx || clock() - A.killAt < 0.06) return;
    A.killAt = clock();
    tone({ freq: 220, to: 70, type: 'triangle', dur: 0.14, vol: 0.065, pan });
    noise({ dur: 0.12, vol: 0.07, filter: 900, slide: 240, pan });
  },

  coin(pan = 0) {
    // A vacuumed pile of coins lands in the same frame; one chime is the sound.
    if (!A.ctx || clock() - (A.coinAt || 0) < 0.06) return;
    A.coinAt = clock();
    tone({ freq: 1046, type: 'square', dur: 0.05, vol: 0.04, pan });
    tone({ freq: 1568, type: 'square', dur: 0.06, vol: 0.03, at: 0.05, pan });
  },

  /// 连杀赏金 milestone: twenty or fifty kills in a row. A shower of bright
  /// coin chimes tumbling down the scale — a jackpot, never a siren.
  coinRain() {
    if (!A.ctx || clock() - (A.rainAt || 0) < 0.8) return;
    A.rainAt = clock();

    for (let i = 0; i < 9; i++) {
      const freq = 1568 + (i % 3) * 330 - i * 48;
      const at = i * 0.055;
      tone({ freq, type: 'square', dur: 0.07, vol: 0.032 - i * 0.002, at });
      tone({ freq: freq * 1.5, type: 'sine', dur: 0.09, vol: 0.016, at: at + 0.01 });
    }
    noise({ dur: 0.5, vol: 0.02, filter: 6200, type: 'highpass' });
  },

  gem(pan = 0) {
    if (!A.ctx || clock() - (A.gemAt || 0) < 0.05) return;
    A.gemAt = clock();
    tone({ freq: 880, type: 'sine', dur: 0.045, vol: 0.028, pan });
  },

  hurt(pan = 0) {
    tone({ freq: 190, to: 55, type: 'sawtooth', dur: 0.28, vol: 0.14, pan });
    noise({ dur: 0.22, vol: 0.12, filter: 1400, slide: 300, pan });
  },

  /// A low thump that gets heavier and closer to the surface as the run turns
  /// bad. The HUD calls it more often and with more power under 30% and 15%.
  heartbeat(power = 1) {
    const p = Math.max(0.2, Math.min(1, power));
    const vol = 0.1 + 0.16 * p;

    tone({ freq: 76 - 10 * p, to: 36, type: 'sine', dur: 0.14, vol });
    tone({
      freq: 66 - 8 * p,
      to: 30,
      type: 'sine',
      dur: 0.16,
      vol: vol * 0.8,
      at: 0.2
    });
    noise({ dur: 0.09, vol: vol * 0.22, filter: 220, slide: 90 });
  },

  dash() {
    noise({ dur: 0.2, vol: 0.1, filter: 500, slide: 2600, type: 'bandpass' });
  },

  blink() {
    tone({ freq: 1400, to: 420, type: 'sine', dur: 0.18, vol: 0.09 });
    noise({ dur: 0.14, vol: 0.05, filter: 2200, slide: 600, type: 'bandpass' });
  },

  levelUp() {
    const notes = [523, 659, 784, 1046];
    notes.forEach((freq, i) =>
      tone({ freq, type: 'triangle', dur: 0.16, vol: 0.08, at: i * 0.07 })
    );
  },

  waveClear() {
    [392, 523, 659].forEach((freq, i) =>
      tone({ freq, type: 'square', dur: 0.2, vol: 0.06, at: i * 0.1 })
    );
  },

  gameOver() {
    [392, 330, 262, 196].forEach((freq, i) =>
      tone({ freq, type: 'sawtooth', dur: 0.5, vol: 0.1, at: i * 0.22 })
    );
    noise({ dur: 0.8, vol: 0.09, filter: 700, slide: 120, at: 0.1 });
  },

  buy() {
    tone({ freq: 660, type: 'square', dur: 0.07, vol: 0.06 });
    tone({ freq: 990, type: 'square', dur: 0.09, vol: 0.05, at: 0.07 });
  },

  click() {
    tone({ freq: 720, type: 'square', dur: 0.035, vol: 0.045 });
  },

  /// 换一批: a quick riffle of short notes rising, like cards being shuffled
  /// and dealt — the refresh key's own sound, distinct from a purchase.
  refresh() {
    if (!A.ctx || clock() - (A.refreshAt || 0) < 0.25) return;
    A.refreshAt = clock();

    const notes = [523, 587, 659, 740, 880];
    notes.forEach((freq, i) =>
      tone({ freq, type: 'triangle', dur: 0.05, vol: 0.05, at: i * 0.045 })
    );
    noise({ dur: 0.12, vol: 0.03, filter: 3400, type: 'highpass', at: 0.02 });
  },

  /// 出售: two coins dropping down a scale, the mirror of a purchase.
  sell() {
    tone({ freq: 990, type: 'square', dur: 0.06, vol: 0.05 });
    tone({ freq: 660, type: 'square', dur: 0.08, vol: 0.045, at: 0.08 });
    tone({ freq: 440, type: 'square', dur: 0.1, vol: 0.035, at: 0.16 });
  },

  /// 取消: a soft low blip that closes a sheet without a fuss.
  cancel() {
    tone({ freq: 420, to: 300, type: 'sine', dur: 0.09, vol: 0.045 });
  },

  /// 继续战斗: a firm two-note rise, the run's own "onwards".
  confirm() {
    tone({ freq: 520, type: 'triangle', dur: 0.08, vol: 0.06 });
    tone({ freq: 780, type: 'triangle', dur: 0.12, vol: 0.06, at: 0.09 });
  },

  /// A boss arriving: a sub-bass swell that is felt more than heard, then a
  /// two-tone alarm over it. Dark and slow, never loud and sharp.
  boss() {
    tone({ freq: 58, to: 26, type: 'sine', dur: 1.5, vol: 0.28 });
    tone({ freq: 40, to: 20, type: 'triangle', dur: 1.7, vol: 0.15, at: 0.02 });
    noise({ dur: 1.3, vol: 0.085, filter: 240, slide: 70 });

    tone({ freq: 740, type: 'square', dur: 0.32, vol: 0.032, at: 0.42 });
    tone({ freq: 555, type: 'square', dur: 0.34, vol: 0.032, at: 0.8 });
    tone({ freq: 740, type: 'square', dur: 0.36, vol: 0.028, at: 1.18 });
    tone({ freq: 370, to: 300, type: 'sawtooth', dur: 0.5, vol: 0.018, at: 1.55 });
  },

  flame(pan = 0) {
    noise({
      dur: 0.35,
      vol: 0.12,
      filter: 700,
      slide: 260,
      type: 'bandpass',
      pan
    });
    tone({ freq: 120, to: 80, type: 'sawtooth', dur: 0.3, vol: 0.045, pan });
  },

  mine(pan = 0) {
    noise({ dur: 0.32, vol: 0.16, filter: 1200, slide: 180, pan });
    tone({ freq: 140, to: 50, type: 'square', dur: 0.25, vol: 0.09, pan });
  },

  zap(pan = 0) {
    tone({ freq: 1600, to: 320, type: 'square', dur: 0.2, vol: 0.07, pan });
    noise({
      dur: 0.18,
      vol: 0.06,
      filter: 3000,
      slide: 900,
      type: 'bandpass',
      pan
    });
  },

  /// 蒸汽爆发: fire landing on ice. A hiss of scalded air over a soft low bloom,
  /// with a little air escaping at the front.
  steam(pan = 0) {
    if (!A.ctx || clock() - (A.steamAt || 0) < 0.08) return;
    A.steamAt = clock();

    noise({
      dur: 0.34,
      vol: 0.085,
      filter: 2600,
      slide: 700,
      type: 'bandpass',
      pan
    });
    noise({ dur: 0.2, vol: 0.038, filter: 900, slide: 300, pan, at: 0.04 });
    tone({ freq: 320, to: 140, type: 'sine', dur: 0.26, vol: 0.05, pan });
  },

  /// The third frost layer pinning an enemy: a short crystal tick, quiet enough
  /// to be heard under a wall of gunfire.
  freeze(pan = 0) {
    if (!A.ctx || clock() - (A.freezeAt || 0) < 0.12) return;
    A.freezeAt = clock();

    tone({ freq: 2200, to: 1180, type: 'sine', dur: 0.13, vol: 0.028, pan });
    noise({ dur: 0.1, vol: 0.022, filter: 5200, type: 'highpass', pan });
  },

  heal() {
    tone({ freq: 660, type: 'sine', dur: 0.18, vol: 0.07 });
    tone({ freq: 990, type: 'sine', dur: 0.22, vol: 0.05, at: 0.12 });
  },

  /// 数据盲盒 landing on the floor: a quiet two-note chime, so the player hears
  /// something arrive without it sounding like a reward already claimed.
  lootAppear() {
    tone({ freq: 784, type: 'sine', dur: 0.14, vol: 0.035 });
    tone({ freq: 1175, type: 'sine', dur: 0.2, vol: 0.028, at: 0.1 });
  },

  /// The box popping open: three quick rising bell notes, a music box wound by
  /// hand. Short and bright, never shrill.
  lootDing() {
    const notes = [1318.5, 1760, 2349.3];
    notes.forEach((freq, i) => {
      tone({ freq, type: 'sine', dur: 0.26, vol: 0.07, at: i * 0.075 });
      tone({
        freq: freq * 2,
        type: 'triangle',
        dur: 0.11,
        vol: 0.014,
        at: i * 0.075
      });
    });

    // A breath of air on the front, which is what makes it read as "crisp".
    noise({ dur: 0.05, vol: 0.018, filter: 5200, type: 'highpass', at: 0.02 });
  },

  /// A purple or gold drop landed: a burst of electric static, then a low boom
  /// underneath it.
  lootBurst(pan = 0) {
    noise({
      dur: 0.26,
      vol: 0.085,
      filter: 900,
      slide: 6000,
      type: 'bandpass',
      pan
    });

    for (let i = 0; i < 4; i++) {
      tone({
        freq: 2400,
        to: 700,
        type: 'square',
        dur: 0.05,
        vol: 0.018,
        at: 0.02 + i * 0.05,
        pan
      });
    }

    tone({ freq: 150, to: 38, type: 'sine', dur: 0.5, vol: 0.15, at: 0.06, pan });
    noise({ dur: 0.3, vol: 0.045, filter: 700, slide: 200, at: 0.05, pan });
  }
};

// ---------------------------------------------------------------- music

// 都节音阶: the Japanese miyako-bushi scale — root, minor second, fourth,
// fifth and minor sixth (D, Eb, G, A, Bb on D). Every note in every track is
// written as a degree, so the whole score stays in one mode.
const MIYAKO = [0, 1, 5, 7, 8];

function miyako(base, degree) {
  const step = ((degree % MIYAKO.length) + MIYAKO.length) % MIYAKO.length;
  const octave = Math.floor(degree / MIYAKO.length);
  return base + MIYAKO[step] + octave * 12;
}

/// 拨弦: one plucked string — a triangle body that twangs a touch sharp at
/// the attack, a sawtooth octave that carries the plectrum's bite and dies in
/// a blink, and a lowpass that closes as the note rings out. The music bus
/// carries the room's reverb, so the strings ring on after the finger leaves.
function pluck(note, at, vol, dur, opts = {}) {
  const ctx = A.ctx;
  const bus = opts.bus || A.music;
  if (!ctx || !bus || !note) return;

  const freq = midi(note);
  const start = ctx.currentTime + Math.max(0, at);
  const stop = start + Math.max(0.09, dur);

  const out = ctx.createGain();
  out.gain.setValueAtTime(Math.max(0.0002, vol), start);
  out.gain.exponentialRampToValueAtTime(0.0001, stop);
  connectPan(out, bus, opts.pan || 0);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.Q.value = 1.1;
  filter.frequency.setValueAtTime(Math.min(6800, freq * 11), start);
  filter.frequency.exponentialRampToValueAtTime(
    Math.max(320, freq * 1.7),
    stop
  );
  filter.connect(out);

  const body = ctx.createOscillator();
  body.type = 'triangle';
  body.frequency.setValueAtTime(freq * 1.015, start);
  body.frequency.exponentialRampToValueAtTime(Math.max(30, freq), start + 0.05);
  body.connect(filter);

  const top = ctx.createOscillator();
  top.type = 'sawtooth';
  top.frequency.setValueAtTime(freq * 2, start);
  const topGain = ctx.createGain();
  topGain.gain.setValueAtTime(
    Math.max(0.0002, vol * 0.34 * (opts.bright || 1)),
    start
  );
  topGain.gain.exponentialRampToValueAtTime(
    0.0001,
    start + Math.min(0.2, dur * 0.55)
  );
  top.connect(topGain);
  topGain.connect(filter);

  body.start(start);
  body.stop(stop + 0.04);
  top.start(start);
  top.stop(start + Math.min(0.24, dur) + 0.04);

  // 拨片: a breath of high air as the finger leaves the string.
  noise({
    dur: 0.02,
    vol: Math.max(0.003, vol * 0.22),
    filter: 3800,
    type: 'highpass',
    at,
    pan: opts.pan || 0,
    bus
  });
}

/// 太鼓: the low drum that gives the battle its pulse — a sine dropping fast
/// into the floor, with a skin slap from the noise on the front. The boss's
/// big drum is lower, longer, and has a second sub thump underneath it.
function taikoHit(at, vol = 0.1, heavy = false) {
  const top = heavy ? 86 : 112;
  const bottom = heavy ? 30 : 42;
  tone({
    freq: top,
    to: bottom,
    type: 'sine',
    dur: heavy ? 0.34 : 0.22,
    vol,
    at,
    bus: A.music
  });
  if (heavy) {
    tone({
      freq: top * 0.55,
      to: 24,
      type: 'sine',
      dur: 0.46,
      vol: vol * 0.7,
      at,
      bus: A.music
    });
  }
  noise({
    dur: heavy ? 0.06 : 0.045,
    vol: vol * 0.34,
    filter: heavy ? 1000 : 1500,
    type: 'bandpass',
    at,
    bus: A.music
  });
}

// Each track is one bar of sixteen steps, written in miyako-bushi degrees from
// the track's own base midi note. `taiko` lays the low drum in; in battle
// `extraTaiko` steps join one by one as the wave climbs, so the drums only
// ever thicken. `drone` keeps the quiet ambient bed under the menus.
const TRACKS = {
  // 首页/选角: slow and unhurried — sparse plucks over the ambient bed.
  menu: {
    bpm: 66,
    bassBase: 38,
    leadBase: 50,
    arpBase: 62,
    padBase: 50,
    bass: [
      0, null, null, null, null, null, null, null,
      3, null, null, null, 2, null, null, null
    ],
    bassVol: 0.085,
    lead: [
      5, null, null, null, 6, null, 5, null,
      4, null, null, null, 2, null, null, null
    ],
    leadVol: 0.065,
    arp: [
      null, null, null, null, 7, null, null, null,
      null, null, null, null, 8, null, 7, null
    ],
    arpVol: 0.026,
    pad: [0, 2, 4],
    padVol: 0.034,
    taiko: null,
    shaker: null,
    drone: true
  },
  // 商店: the slowest and lightest — a few soft plucks and a hush of brush.
  shop: {
    bpm: 54,
    bassBase: 38,
    leadBase: 50,
    arpBase: 62,
    padBase: 50,
    bass: [
      0, null, null, null, null, null, null, null,
      0, null, null, null, null, null, 2, null
    ],
    bassVol: 0.06,
    lead: [
      4, null, null, null, null, null, 5, null,
      null, null, 3, null, null, null, 2, null
    ],
    leadVol: 0.05,
    arp: [
      null, null, null, null, 6, null, null, null,
      null, null, 5, null, null, null, null, null
    ],
    arpVol: 0.02,
    pad: [0, 2, 4],
    padVol: 0.028,
    taiko: null,
    shaker: [
      0, 0, 0, 0, 1, 0, 0, 0,
      0, 0, 0, 0, 0, 0, 1, 0
    ],
    shakerVol: 0.006,
    drone: false
  },
  // 战斗: faster, with a taiko pulse that thickens as the waves climb.
  battle: {
    bpm: 140,
    bassBase: 38,
    leadBase: 50,
    arpBase: 62,
    padBase: 50,
    bass: [
      0, null, 0, null, 2, null, null, 3,
      0, null, 0, null, 4, null, 3, null
    ],
    bassVol: 0.085,
    lead: [
      5, null, 7, 5, 6, null, 5, null,
      4, 5, null, 7, 6, null, 5, null
    ],
    leadVol: 0.06,
    arp: [
      0, 2, 4, 2, 0, 2, 4, 5,
      3, 4, 2, 4, 3, 2, 1, 2
    ],
    arpVol: 0.024,
    pad: [0, 2, 4],
    padVol: 0.03,
    taiko: [
      2, 0, 0, 0, 1, 0, 0, 0,
      2, 0, 0, 0, 1, 0, 1, 0
    ],
    // 波次越往后鼓点越密: one more step joins every three waves.
    extraTaiko: [6, 2, 10, 3, 7, 11, 15, 13],
    taikoVol: 0.095,
    shaker: [
      0, 1, 0, 1, 0, 1, 0, 1,
      0, 1, 0, 1, 0, 1, 0, 1
    ],
    shakerVol: 0.018
  },
  // Boss: a tighter, darker fight — heavier drums, tense lead, low pad.
  boss: {
    bpm: 152,
    bassBase: 38,
    leadBase: 50,
    arpBase: 62,
    padBase: 50,
    heavy: true,
    bass: [
      0, 0, null, 0, 0, null, 1, null,
      0, 0, null, 0, 0, null, 3, 2
    ],
    bassVol: 0.09,
    lead: [
      5, null, 5, 6, null, 5, null, 4,
      3, null, 4, null, 5, 6, 7, null
    ],
    leadVol: 0.065,
    arp: [
      0, 3, 1, 3, 0, 3, 2, 3,
      0, 3, 1, 3, 2, 4, 3, 1
    ],
    arpVol: 0.025,
    pad: [0, 1, 3],
    padVol: 0.036,
    taiko: [
      2, 0, 1, 0, 2, 0, 1, 1,
      2, 0, 1, 0, 2, 1, 2, 1
    ],
    taikoVol: 0.13,
    shaker: [
      1, 0, 1, 0, 1, 0, 1, 1,
      1, 0, 1, 0, 1, 1, 1, 1
    ],
    shakerVol: 0.022
  }
};

function midi(note) {
  return 440 * Math.pow(2, (note - 69) / 12);
}

function pickNote(list, index) {
  if (!list || list.length === 0) return null;
  const note = list[index % list.length];
  return note === undefined ? null : note;
}

function scheduleMusic() {
  const ctx = A.ctx;
  if (!ctx || !track) return;

  // 解锁: a phone keeps the audio asleep until the first touch; the clock
  // stands still, so the loop waits instead of piling notes up.
  if (ctx.state !== 'running') {
    track.next = ctx.currentTime + 0.12;
    return;
  }

  const def = TRACKS[track.name] || TRACKS.battle;
  const stepLen = 60 / def.bpm / 4;
  const wave = track.name === 'battle' ? A.wave || 1 : 1;
  const dense = Math.min(
    def.extraTaiko ? def.extraTaiko.length : 0,
    Math.floor(wave / 3)
  );
  let guard = 0;

  while (track.next < ctx.currentTime + 0.6 && guard < 48) {
    guard += 1;

    const step = track.step;
    const index = step % 16;
    const at = Math.max(0, track.next - ctx.currentTime);

    if (musicOn) {
      const bassNote = pickNote(def.bass, step);
      if (bassNote !== null) {
        pluck(
          miyako(def.bassBase, bassNote),
          at,
          def.bassVol,
          stepLen * 4.4,
          { bright: 0.45, pan: -0.16 }
        );
      }

      const leadNote = pickNote(def.lead, step);
      if (leadNote !== null) {
        pluck(
          miyako(def.leadBase, leadNote),
          at,
          def.leadVol,
          stepLen * 2.8,
          { bright: 1, pan: 0.12 }
        );
      }

      const arpNote = pickNote(def.arp, step);
      if (arpNote !== null) {
        pluck(
          miyako(def.arpBase, arpNote),
          at,
          def.arpVol,
          stepLen * 1.8,
          { bright: 1.3, pan: -0.26 }
        );
      }

      // 太鼓: in battle every three waves adds one more drum step.
      let hit = def.taiko ? pickNote(def.taiko, step) : 0;
      if (
        !hit &&
        def.extraTaiko &&
        dense > 0 &&
        def.extraTaiko.indexOf(index) >= 0 &&
        def.extraTaiko.indexOf(index) < dense
      ) {
        hit = 1;
      }
      if (hit) {
        const vol = def.taikoVol || 0.09;
        taikoHit(at, hit >= 2 ? vol : vol * 0.72, !!def.heavy);
      }

      if (def.shaker && pickNote(def.shaker, step)) {
        noise({
          dur: 0.04,
          vol: def.shakerVol || 0.018,
          filter: 6200,
          type: 'bandpass',
          at,
          pan: 0.2,
          bus: A.music
        });
      }

      // One chord per bar, held under everything else.
      if (index === 0 && def.pad) {
        def.pad.forEach((degree, i) =>
          tone({
            freq: midi(miyako(def.padBase, degree)),
            type: 'triangle',
            dur: stepLen * 15,
            vol: def.padVol,
            at: at + i * 0.014,
            bus: A.music
          })
        );
      }
    }

    track.step += 1;
    track.next += stepLen;
  }
}

/// The ambient bed behind the menus: a low A2 with a fifth and a slightly
/// detuned octave above it, filtered down to a warm hum, plus a slow LFO that
/// breathes the filter and a whisper of air. No beat — the battle brings that.
function startDrone() {
  const ctx = A.ctx;
  if (!ctx || !A.music || A.drone || !musicOn) return;

  const gain = A.ctx.createGain();
  gain.gain.value = 0.0001;
  gain.gain.setTargetAtTime(0.058, ctx.currentTime + 0.05, 1.6);
  gain.connect(A.music);

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 340;
  filter.Q.value = 0.8;
  filter.connect(gain);

  const oscs = [];
  const voices = [
    { mult: 1, type: 'sine', vol: 0.9 },
    { mult: 1.5, type: 'triangle', vol: 0.22 },
    { mult: 2.01, type: 'triangle', vol: 0.1 }
  ];
  const root = 110; // A2

  for (const voice of voices) {
    const osc = ctx.createOscillator();
    osc.type = voice.type;
    osc.frequency.value = root * voice.mult;

    const mix = ctx.createGain();
    mix.gain.value = voice.vol;
    osc.connect(mix);
    mix.connect(filter);
    osc.start();
    oscs.push(osc);
  }

  const lfo = ctx.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = 0.07;
  const lfoGain = ctx.createGain();
  lfoGain.gain.value = 150;
  lfo.connect(lfoGain);
  lfoGain.connect(filter.frequency);
  lfo.start();
  oscs.push(lfo);

  const sources = [];
  if (A.noise) {
    const air = ctx.createBufferSource();
    air.buffer = A.noise;
    air.loop = true;

    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 2200;
    band.Q.value = 0.7;

    const airGain = ctx.createGain();
    airGain.gain.value = 0.012;

    air.connect(band);
    band.connect(airGain);
    airGain.connect(A.music);
    air.start();
    sources.push(air);
  }

  A.drone = { gain, oscs, sources };
}

function stopDrone() {
  const drone = A.drone;
  A.drone = null;
  if (!drone || !A.ctx) return;

  const ctx = A.ctx;
  const stopAt = ctx.currentTime + 1.1;

  try {
    drone.gain.gain.cancelScheduledValues(ctx.currentTime);
    drone.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.3);
  } catch (error) {
    // A closed context is already silent; nothing to fade.
  }

  for (const node of drone.oscs.concat(drone.sources)) {
    try {
      node.stop(stopAt);
    } catch (error) {
      // Already stopped.
    }
  }
}

/// The menu keeps its ambient bed; the run hands the low end to the taiko.
function syncAmbience() {
  if (!musicOn) {
    stopDrone();
    return;
  }
  if (track && track.name === 'menu') startDrone();
  else stopDrone();
}

/// Switches the running loop: 'menu', 'shop', 'battle' or 'boss'. The scene
/// that started the music keeps scheduling it.
export function setMusicTrack(name) {
  if (!track || !name || track.name === name) return;
  track.name = name;
  track.step = 0;
  syncAmbience();
}

/// 波次越往后鼓点越密: the wave the battle drums are climbing with. Only the
/// battle loop reads it; the menus, the shop and the boss keep their own pace.
export function setMusicWave(wave) {
  A.wave = Math.max(1, Math.floor(wave || 1));
}

/// 音乐开关: whether the background music plays; the effects are untouched.
export function isMusicOn() {
  return musicOn;
}

export function setMusicOn(on) {
  musicOn = !!on;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(MUSIC_KEY, musicOn ? 'on' : 'off');
    }
  } catch (error) {
    // No storage: the choice just will not survive a reload.
  }
  applyMusicGain();
  syncAmbience();
  return musicOn;
}

function applyMusicGain() {
  if (!A.ctx || !A.music) return;
  const target = musicOn ? MUSIC_VOLUME * (A.duck || 1) : 0;
  const now = A.ctx.currentTime;
  try {
    A.music.gain.cancelScheduledValues(now);
    A.music.gain.setTargetAtTime(target, now, 0.15);
  } catch (error) {
    A.music.gain.value = target;
  }
}

/// Pulls the music back while a menu sits over the run, and puts it back after.
export function duckMusic(scale) {
  if (!Number.isFinite(scale)) return;
  A.duck = Math.max(0.12, Math.min(1, scale));
  applyMusicGain();
}

export function startMusic(scene, name) {
  initAudio(scene);
  if (!A.ctx || !scene || !scene.time) return;
  if (track && track.scene === scene && track.name === name) return;

  stopMusic();

  track = {
    scene,
    name: name || 'battle',
    step: 0,
    next: A.ctx.currentTime + 0.12,
    timer: null
  };

  const timer = scene.time.addEvent({
    delay: 140,
    loop: true,
    callback: scheduleMusic
  });
  track.timer = timer;

  scene.events.once('shutdown', () => {
    if (track && track.timer === timer) stopMusic();
  });

  syncAmbience();
  scheduleMusic();
}

/// Stops the step sequencer only. The ambient bed is left alone on purpose, so
/// moving between menu screens never makes it swell and drop; the next track
/// that starts decides whether it belongs.
export function stopMusic() {
  if (track && track.timer) track.timer.remove();
  track = null;
}
