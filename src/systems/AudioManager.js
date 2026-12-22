/**
 * Менеджер звука на Web Audio API.
 * Вся музыка и эффекты СИНТЕЗИРУЮТСЯ процедурно (оригинальный звук, без сторонних
 * аудиофайлов — игра полностью самостоятельна).
 * Независимое управление музыкой и SFX (ТЗ раздел 15).
 */
export class AudioManager {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    this.musicEnabled = true;
    this.sfxEnabled = true;
    this._musicTimer = null;
    this._musicStep = 0;
    this._musicPlaying = false;
    this._runOsc = null;
    this._runGain = null;
    this._noiseBuffer = null;
    this._initialized = false;
  }

  /** Инициализация после первого пользовательского жеста (политика автоплея). */
  init() {
    if (this._initialized) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.9;
    this.masterGain.connect(this.ctx.destination);

    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.45;
    this.musicGain.connect(this.masterGain);

    this.sfxGain = this.ctx.createGain();
    this.sfxGain.gain.value = 0.9;
    this.sfxGain.connect(this.masterGain);

    // Кеш белого шума
    const len = this.ctx.sampleRate * 1.5;
    this._noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = this._noiseBuffer.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;

    this._initialized = true;
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMusicEnabled(on) {
    this.musicEnabled = on;
    if (this.musicGain) this.musicGain.gain.value = on ? 0.45 : 0;
  }

  setSfxEnabled(on) {
    this.sfxEnabled = on;
    if (this.sfxGain) this.sfxGain.gain.value = on ? 0.9 : 0;
  }

  // ================= Базовые примитивы синтеза =================

  _tone({ freq = 440, type = 'sine', dur = 0.15, gain = 0.5, slideTo = null, attack = 0.005, dest = null }) {
    if (!this._initialized) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(dest || this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _noise({ dur = 0.12, gain = 0.4, filterFreq = 1200, q = 1, filterType = 'bandpass', dest = null }) {
    if (!this._initialized) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuffer;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    filter.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(dest || this.sfxGain);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  // ================= SFX (оригинальные) =================

  sfxCoin() {
    this._tone({ freq: 1320, type: 'triangle', dur: 0.07, gain: 0.35 });
    this._tone({ freq: 1760, type: 'triangle', dur: 0.12, gain: 0.3, slideTo: 2100 });
  }

  sfxJump() {
    this._tone({ freq: 320, type: 'square', dur: 0.16, gain: 0.22, slideTo: 640 });
    this._tone({ freq: 160, type: 'sine', dur: 0.12, gain: 0.3, slideTo: 320 });
  }

  sfxRoll() {
    this._noise({ dur: 0.28, gain: 0.35, filterFreq: 700, filterType: 'lowpass' });
  }

  sfxLand() {
    this._noise({ dur: 0.09, gain: 0.3, filterFreq: 300, filterType: 'lowpass' });
  }

  sfxPowerup() {
    const base = 440;
    [0, 4, 7, 12].forEach((semis, i) => {
      setTimeout(() => {
        this._tone({ freq: base * Math.pow(2, semis / 12), type: 'triangle', dur: 0.18, gain: 0.3 });
      }, i * 70);
    });
  }

  sfxJetpack() {
    this._noise({ dur: 0.5, gain: 0.35, filterFreq: 900, filterType: 'bandpass' });
    this._tone({ freq: 180, type: 'sawtooth', dur: 0.5, gain: 0.18, slideTo: 420 });
  }

  sfxBoard() {
    this._tone({ freq: 520, type: 'sawtooth', dur: 0.22, gain: 0.28, slideTo: 120 });
    this._noise({ dur: 0.25, gain: 0.3, filterFreq: 1600 });
  }

  sfxBoardBreak() {
    this._noise({ dur: 0.35, gain: 0.5, filterFreq: 900, filterType: 'bandpass' });
    this._tone({ freq: 240, type: 'square', dur: 0.2, gain: 0.25, slideTo: 60 });
  }

  sfxCollision() {
    this._noise({ dur: 0.4, gain: 0.55, filterFreq: 400, filterType: 'lowpass' });
    this._tone({ freq: 120, type: 'square', dur: 0.3, gain: 0.35, slideTo: 45 });
  }

  sfxCoinBonus() {
    [880, 1108, 1318, 1760].forEach((f, i) => {
      setTimeout(() => this._tone({ freq: f, type: 'triangle', dur: 0.1, gain: 0.3 }), i * 60);
    });
  }

  sfxMenu() {
    this._tone({ freq: 660, type: 'triangle', dur: 0.08, gain: 0.22 });
  }

  sfxMenuBack() {
    this._tone({ freq: 440, type: 'triangle', dur: 0.08, gain: 0.2, slideTo: 330 });
  }

  sfxPurchase() {
    [523, 659, 784, 1046].forEach((f, i) => {
      setTimeout(() => this._tone({ freq: f, type: 'triangle', dur: 0.12, gain: 0.28 }), i * 70);
    });
  }

  sfxError() {
    this._tone({ freq: 220, type: 'square', dur: 0.12, gain: 0.25, slideTo: 160 });
    setTimeout(() => this._tone({ freq: 180, type: 'square', dur: 0.16, gain: 0.25, slideTo: 120 }), 110);
  }

  sfxMissionDone() {
    [660, 880, 1100].forEach((f, i) => {
      setTimeout(() => this._tone({ freq: f, type: 'triangle', dur: 0.16, gain: 0.3 }), i * 90);
    });
  }

  // ================= Бег (петля) =================

  startRunSteps() {
    if (!this._initialized || this._runOsc) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = 0; // модулируем
    g.gain.value = 0.0;
    osc.connect(g).connect(this.sfxGain);
    osc.start();
    this._runOsc = osc;
    this._runGain = g;
  }

  /** dt-интегрированный пульс шагов (вызывать из игрового цикла). */
  updateRunSteps(speed, onGround, rolling) {
    if (!this._runOsc) return;
    if (onGround && speed > 4 && !rolling) {
      // Тихий шум шагов, частота привязана к скорости
      const rate = Math.min(6, 1.2 + speed * 0.06);
      if (!this._stepAcc) this._stepAcc = 0;
      this._stepAcc += 1 / 60;
      if (this._stepAcc > 1 / rate) {
        this._stepAcc = 0;
        this._noise({ dur: 0.06, gain: 0.055, filterFreq: 500 + Math.random() * 300, filterType: 'bandpass' });
      }
    }
  }

  stopRunSteps() {
    if (this._runOsc) {
      try {
        this._runGain.gain.value = 0;
        this._runOsc.stop();
      } catch (e) {
        /* ignore */
      }
      this._runOsc = null;
      this._runGain = null;
    }
  }

  // ================= Фоновая музыка (процедурный луп) =================

  startMusic() {
    if (!this._initialized || this._musicPlaying) return;
    this._musicPlaying = true;
    this._musicStep = 0;

    // Бас-линия и арпеджио в неоновом стиле (Am — F — C — G)
    const progression = [
      [220.0, 261.63, 329.63, 440.0],
      [174.61, 220.0, 261.63, 349.23],
      [196.0, 246.94, 293.66, 392.0],
      [196.0, 246.94, 293.66, 493.88],
    ];
    const bass = [110, 87.31, 98, 98];

    const tick = () => {
      if (!this._musicPlaying) return;
      const bar = Math.floor(this._musicStep / 8) % 4;
      const step = this._musicStep % 8;
      const notes = progression[bar];

      // Арпеджио
      const n = notes[step % 4] * (step >= 4 ? 2 : 1);
      this._tone({ freq: n, type: 'triangle', dur: 0.22, gain: 0.11, dest: this.musicGain });

      // Бас каждые 2 шага
      if (step % 2 === 0) {
        this._tone({ freq: bass[bar], type: 'sawtooth', dur: 0.32, gain: 0.16, dest: this.musicGain });
      }

      // Хэт (шум) на слабые доли
      if (step % 2 === 1) {
        this._noise({ dur: 0.05, gain: 0.05, filterFreq: 6000, filterType: 'highpass', dest: this.musicGain });
      }

      // Бочка на первые шаги бара
      if (step === 0 || step === 4) {
        this._tone({ freq: 90, type: 'sine', dur: 0.18, gain: 0.22, slideTo: 50, dest: this.musicGain });
      }

      this._musicStep++;
      this._musicTimer = setTimeout(tick, 250); // 120 BPM восьмыми
    };
    tick();
  }

  stopMusic() {
    this._musicPlaying = false;
    clearTimeout(this._musicTimer);
    this._musicTimer = null;
  }

  pauseAll() {
    this.stopMusic();
    this.stopRunSteps();
    this.resume();
  }
}
