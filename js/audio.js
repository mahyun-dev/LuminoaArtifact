'use strict';

// ─────────────────────────────────────────────────────────────
//  LUMINOA ARTIFACT  ·  Audio System  (Web Audio API)
//  No external files needed — all sounds generated procedurally
// ─────────────────────────────────────────────────────────────

class AudioManager {
  constructor() {
    this._ctx = null;
    this._enabled = true;
    this._initialized = false;
  }

  // Lazy-init on first user interaction
  _init() {
    if (this._initialized) return;
    try {
      this._ctx = new (window.AudioContext || window.webkitAudioContext)();
      this._initialized = true;
    } catch (_) {
      this._enabled = false;
    }
  }

  setEnabled(on) {
    this._enabled = on;
  }

  // ── Low-level: Play a tone ──────────────────────────────────
  _tone(freq, type, startTime, duration, gainVal = 0.3, decayMs = null) {
    if (!this._enabled || !this._ctx) return;
    const osc  = this._ctx.createOscillator();
    const gain = this._ctx.createGain();
    osc.connect(gain);
    gain.connect(this._ctx.destination);
    osc.type      = type;
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(gainVal, startTime);
    const end = startTime + duration;
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.start(startTime);
    osc.stop(end + 0.01);
    if (decayMs) {
      osc.frequency.exponentialRampToValueAtTime(freq * 0.5, end);
    }
  }

  // ── High-level sound effects ────────────────────────────────

  play(name) {
    this._init();
    if (!this._enabled || !this._ctx) return;
    const now = this._ctx.currentTime;

    switch (name) {
      case 'enhance_start':
        this._tone(220, 'sine',   now,       0.08, 0.2);
        this._tone(330, 'sine',   now+0.05,  0.08, 0.2);
        this._tone(440, 'sine',   now+0.10,  0.10, 0.25);
        break;

      case 'enhance_success':
        // Ascending fanfare
        [523, 659, 784, 1047].forEach((f, i) => {
          this._tone(f, 'triangle', now + i * 0.09, 0.3, 0.3);
        });
        this._tone(1047, 'sine', now + 0.4, 0.6, 0.35);
        break;

      case 'enhance_fail':
        this._tone(300, 'sawtooth', now,       0.12, 0.25);
        this._tone(200, 'sawtooth', now+0.12,  0.15, 0.25);
        this._tone(150, 'square',   now+0.27,  0.20, 0.2);
        break;

      case 'enhance_break':
        // Dramatic destruction
        this._tone(200, 'sawtooth', now,       0.25, 0.4);
        this._tone(100, 'sawtooth', now+0.15,  0.30, 0.4);
        this._tone(50,  'square',   now+0.35,  0.50, 0.35);
        this._noise(now+0.2, 0.4, 0.3);
        break;

      case 'battle_hit':
        this._tone(180, 'square',  now, 0.08, 0.25);
        break;

      case 'battle_crit':
        this._tone(280, 'square',   now,      0.06, 0.3);
        this._tone(340, 'triangle', now+0.06, 0.10, 0.3);
        break;

      case 'battle_victory':
        [523, 659, 784, 523, 784, 1047].forEach((f, i) => {
          this._tone(f, 'triangle', now + i * 0.12, 0.25, 0.25);
        });
        break;

      case 'battle_defeat':
        [400, 320, 240].forEach((f, i) => {
          this._tone(f, 'sawtooth', now + i * 0.15, 0.3, 0.25);
        });
        break;

      case 'coin':
        this._tone(880, 'triangle', now,      0.06, 0.3);
        this._tone(1320,'triangle', now+0.06, 0.08, 0.3);
        break;

      case 'buy':
        this._tone(440, 'sine', now,      0.1, 0.2);
        this._tone(660, 'sine', now+0.08, 0.1, 0.2);
        break;

      case 'error':
        this._tone(160, 'square', now,      0.1, 0.25);
        this._tone(140, 'square', now+0.1,  0.15, 0.25);
        break;

      case 'click':
        this._tone(660, 'sine', now, 0.04, 0.1);
        break;

      case 'achievement':
        [523, 659, 784, 1047, 1047].forEach((f, i) => {
          this._tone(f, 'triangle', now + i * 0.1, 0.25, 0.35);
        });
        break;

      case 'legend':
        // Epic legend achievement sound
        [262, 330, 392, 523, 659, 784, 1047].forEach((f, i) => {
          this._tone(f, 'triangle', now + i * 0.08, 0.35, 0.3);
        });
        this._tone(1047, 'sine', now + 0.56, 1.5, 0.4);
        break;

      case 'stock_buy':
        this._tone(550, 'sine', now,      0.1, 0.2);
        this._tone(660, 'sine', now+0.08, 0.1, 0.2);
        break;

      case 'stock_sell':
        this._tone(440, 'sine', now,      0.1, 0.2);
        this._tone(330, 'sine', now+0.08, 0.1, 0.2);
        break;
    }
  }

  // ── Noise burst (for destruction) ──────────────────────────
  _noise(startTime, duration, gain = 0.2) {
    if (!this._ctx) return;
    const bufSize = Math.floor(this._ctx.sampleRate * duration);
    const buf     = this._ctx.createBuffer(1, bufSize, this._ctx.sampleRate);
    const data    = buf.getChannelData(0);
    for (let i = 0; i < bufSize; i++) data[i] = Math.random() * 2 - 1;
    const src  = this._ctx.createBufferSource();
    const gn   = this._ctx.createGain();
    src.buffer = buf;
    src.connect(gn);
    gn.connect(this._ctx.destination);
    gn.gain.setValueAtTime(gain, startTime);
    gn.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    src.start(startTime);
    src.stop(startTime + duration + 0.01);
  }
}

const Audio = new AudioManager();
