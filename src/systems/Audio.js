import { clamp } from '../core/Config.js';

// Web Audio API asosidagi protsedural ovoz tizimi (tashqi fayllarsiz)
export class AudioSystem {
  constructor(save) {
    this.save = save;
    this.ctx = null;
    this.ready = false;
    this.muted = !save.data.sound;
    this.engineRunning = false;
  }

  init() {
    if (this.ready) {
      this.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      this.ctx = new AC();
    } catch (err) {
      console.warn('AudioContext yaratilmadi:', err);
      return;
    }
    const ctx = this.ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.55;
    this.master.connect(ctx.destination);

    // Shovqin buferi
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuffer = buffer;

    // ---- Dvigatel ----
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;
    this.engineFilter = ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 720;
    this.engineFilter.Q.value = 6;
    this.engineGain.connect(this.engineFilter);
    this.engineFilter.connect(this.master);

    this.osc1 = ctx.createOscillator();
    this.osc1.type = 'sawtooth';
    this.osc1.frequency.value = 58;
    this.osc2 = ctx.createOscillator();
    this.osc2.type = 'square';
    this.osc2.frequency.value = 29;
    this.osc3 = ctx.createOscillator();
    this.osc3.type = 'triangle';
    this.osc3.frequency.value = 116;
    const g2 = ctx.createGain();
    g2.gain.value = 0.45;
    const g3 = ctx.createGain();
    g3.gain.value = 0.3;
    this.osc1.connect(this.engineGain);
    this.osc2.connect(g2).connect(this.engineGain);
    this.osc3.connect(g3).connect(this.engineGain);
    this.osc1.start();
    this.osc2.start();
    this.osc3.start();

    // ---- Shamol ----
    this.wind = ctx.createBufferSource();
    this.wind.buffer = buffer;
    this.wind.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 900;
    this.windFilter.Q.value = 0.7;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.wind.connect(this.windFilter).connect(this.windGain).connect(this.master);
    this.wind.start();

    // ---- Drift shovqini ----
    this.drift = ctx.createBufferSource();
    this.drift.buffer = buffer;
    this.drift.loop = true;
    this.driftFilter = ctx.createBiquadFilter();
    this.driftFilter.type = 'bandpass';
    this.driftFilter.frequency.value = 1700;
    this.driftFilter.Q.value = 2.2;
    this.driftGain = ctx.createGain();
    this.driftGain.gain.value = 0;
    this.drift.connect(this.driftFilter).connect(this.driftGain).connect(this.master);
    this.drift.start();

    // ---- Past chastotali g'uvillash ----
    this.rumble = ctx.createBufferSource();
    this.rumble.buffer = buffer;
    this.rumble.loop = true;
    this.rumbleFilter = ctx.createBiquadFilter();
    this.rumbleFilter.type = 'lowpass';
    this.rumbleFilter.frequency.value = 140;
    this.rumbleGain = ctx.createGain();
    this.rumbleGain.gain.value = 0;
    this.rumble.connect(this.rumbleFilter).connect(this.rumbleGain).connect(this.master);
    this.rumble.start();

    this.ready = true;
    this.engineRunning = true;
    this.resume();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.cancelScheduledValues(this.ctx.currentTime);
      this.master.gain.linearRampToValueAtTime(muted ? 0 : 0.55, this.ctx.currentTime + 0.25);
    }
    this.save.set('sound', !muted);
  }

  toggle() {
    this.setMuted(!this.muted);
    return !this.muted;
  }

  update(dt, p) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const speedRatio = clamp(p.speed / 260, 0, 1.2);
    const throttle = p.throttle ? 1 : 0;

    const baseFreq = 44 + speedRatio * 210 + throttle * 16 + (p.nitro ? 26 : 0);
    this.osc1.frequency.setTargetAtTime(baseFreq, t, 0.06);
    this.osc2.frequency.setTargetAtTime(baseFreq * 0.5, t, 0.06);
    this.osc3.frequency.setTargetAtTime(baseFreq * 2.02, t, 0.06);
    this.engineFilter.frequency.setTargetAtTime(420 + speedRatio * 2200 + throttle * 380, t, 0.08);

    const engineVol = 0.032 + speedRatio * 0.052 + throttle * 0.026;
    this.engineGain.gain.setTargetAtTime(engineVol, t, 0.09);

    this.windGain.gain.setTargetAtTime(speedRatio * 0.16, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(600 + speedRatio * 1800, t, 0.15);
    this.rumbleGain.gain.setTargetAtTime(0.05 + speedRatio * 0.09, t, 0.12);

    const driftTarget = p.drift ? 0.1 + clamp(p.slip / 12, 0, 1) * 0.14 : 0;
    this.driftGain.gain.setTargetAtTime(driftTarget, t, 0.07);
    this.driftFilter.frequency.setTargetAtTime(1300 + clamp(p.slip / 12, 0, 1) * 1200, t, 0.1);
  }

  noiseBurst(opts = {}) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = opts.type || 'lowpass';
    filter.frequency.setValueAtTime(opts.freqStart || 1200, t);
    filter.frequency.exponentialRampToValueAtTime(opts.freqEnd || 220, t + (opts.dur || 0.35));
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(opts.vol || 0.35, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + (opts.dur || 0.35));
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t);
    src.stop(t + (opts.dur || 0.35) + 0.05);
  }

  tone(freq, dur, opts = {}) {
    if (!this.ready) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(freq, t);
    if (opts.slideTo) osc.frequency.exponentialRampToValueAtTime(opts.slideTo, t + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(opts.vol || 0.12, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  crash(strength = 1) {
    const s = clamp(strength, 0.25, 1.4);
    this.noiseBurst({ vol: 0.42 * s, dur: 0.4, freqStart: 1600, freqEnd: 120 });
    this.tone(90, 0.32, { type: 'sine', vol: 0.24 * s, slideTo: 42 });
  }

  coin() {
    this.tone(980, 0.09, { type: 'triangle', vol: 0.1, slideTo: 1460 });
    setTimeout(() => this.tone(1460, 0.08, { type: 'triangle', vol: 0.07 }), 55);
  }

  pickup() {
    this.tone(420, 0.16, { type: 'square', vol: 0.08, slideTo: 980 });
  }

  nitroPickup() {
    this.noiseBurst({ type: 'bandpass', vol: 0.22, dur: 0.34, freqStart: 600, freqEnd: 2600 });
    this.tone(320, 0.22, { type: 'sawtooth', vol: 0.06, slideTo: 720 });
  }

  ramp() {
    this.noiseBurst({ type: 'bandpass', vol: 0.18, dur: 0.3, freqStart: 300, freqEnd: 1400 });
  }

  land(strength = 1) {
    this.noiseBurst({ vol: 0.22 * clamp(strength, 0.2, 1), dur: 0.2, freqStart: 500, freqEnd: 90 });
  }

  ui() {
    this.tone(520, 0.06, { type: 'square', vol: 0.05, slideTo: 660 });
  }

  gameOver() {
    this.tone(320, 0.5, { type: 'triangle', vol: 0.1, slideTo: 120 });
  }
}
