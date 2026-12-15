// Synthesised sound: no audio files needed.
export class Sound {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.crowdGain = null;
  }

  init() {
    if (this.ctx) return;
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { this.enabled = false; return; }
    const c = this.ctx;
    this.master = c.createGain();
    this.master.gain.value = 0.7;
    this.master.connect(c.destination);
    // noise buffer reused by everything
    const len = c.sampleRate * 2;
    this.noise = c.createBuffer(1, len, c.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // crowd bed
    const src = c.createBufferSource();
    src.buffer = this.noise; src.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 700; bp.Q.value = 0.6;
    this.crowdGain = c.createGain(); this.crowdGain.gain.value = 0.05;
    src.connect(bp).connect(this.crowdGain).connect(this.master);
    src.start();
  }

  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  burst({ freq = 1000, q = 1, dur = 0.1, gain = 0.5, type = 'bandpass' }) {
    if (!this.ctx || !this.enabled) return;
    const c = this.ctx;
    const s = c.createBufferSource(); s.buffer = this.noise;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain();
    const t = c.currentTime;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f).connect(g).connect(this.master);
    s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }

  tone(freq, dur, gain = 0.3, type = 'sine') {
    if (!this.ctx || !this.enabled) return;
    const c = this.ctx; const t = c.currentTime;
    const o = c.createOscillator(); o.type = type; o.frequency.value = freq;
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }

  bat(power = 1) {
    this.burst({ freq: 2200, q: 2, dur: 0.07, gain: 0.5 * power });
    this.tone(880 + power * 200, 0.09, 0.25 * power, 'triangle');
  }
  edge() { this.burst({ freq: 3500, q: 4, dur: 0.04, gain: 0.3 }); }
  bounce() { this.burst({ freq: 300, q: 1, dur: 0.06, gain: 0.25, type: 'lowpass' }); }
  pad() { this.burst({ freq: 200, q: 1, dur: 0.08, gain: 0.4, type: 'lowpass' }); }
  stumps() { this.tone(520, 0.12, 0.35, 'square'); this.burst({ freq: 1600, q: 3, dur: 0.12, gain: 0.4 }); }
  click() { this.tone(660, 0.05, 0.12, 'triangle'); }

  cheer(level = 1, dur = 2.5) {
    if (!this.ctx || !this.crowdGain) return;
    const g = this.crowdGain.gain; const t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0.05 + 0.4 * level, t + 0.25);
    g.linearRampToValueAtTime(0.05, t + dur);
  }

  groan() {
    this.cheer(0.35, 1.2);
  }
}
