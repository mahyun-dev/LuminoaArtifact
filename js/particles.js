'use strict';

// ─────────────────────────────────────────────────────────────
//  LUMINOA ARTIFACT  ·  Particle System
// ─────────────────────────────────────────────────────────────

class ParticleSystem {
  constructor() {
    this.canvas = document.getElementById('particle-canvas');
    this.ctx    = this.canvas.getContext('2d');
    this.particles = [];
    this.raf = null;
    this._resize();
    window.addEventListener('resize', () => this._resize());
  }

  _resize() {
    this.canvas.width  = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }

  // Generic burst emitter
  emit(x, y, preset) {
    const defs = PARTICLE_PRESETS[preset] || PARTICLE_PRESETS.success;
    for (let i = 0; i < defs.count; i++) {
      const angle  = Math.random() * Math.PI * 2;
      const speed  = defs.speed * (0.5 + Math.random());
      const size   = defs.size * (0.5 + Math.random());
      const color  = defs.colors[Math.floor(Math.random() * defs.colors.length)];
      const life   = defs.life * (0.7 + Math.random() * 0.6);
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - defs.upBias,
        size,
        color,
        life,
        maxLife: life,
        gravity: defs.gravity,
        rotation: Math.random() * Math.PI * 2,
        rotSpeed: (Math.random() - 0.5) * 0.2,
        shape: defs.shape || 'circle',
      });
    }
    this._start();
  }

  // Sparkle rain from top
  emitRain(preset, duration = 2000) {
    const startTime = Date.now();
    const interval  = setInterval(() => {
      if (Date.now() - startTime > duration) { clearInterval(interval); return; }
      const x = Math.random() * this.canvas.width;
      const y = -10;
      this.emit(x, y, preset);
    }, 80);
    this._start();
  }

  // Screen flash overlay
  flash(color, alpha = 0.35, duration = 400) {
    const start = Date.now();
    const doFlash = () => {
      const t   = (Date.now() - start) / duration;
      if (t >= 1) return;
      const a   = alpha * (1 - t);
      this.ctx.save();
      this.ctx.globalAlpha = a;
      this.ctx.fillStyle   = color;
      this.ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      this.ctx.restore();
      requestAnimationFrame(doFlash);
    };
    requestAnimationFrame(doFlash);
  }

  _start() {
    if (!this.raf) this.raf = requestAnimationFrame(() => this._loop());
  }

  _loop() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    this.particles = this.particles.filter(p => {
      p.x  += p.vx;
      p.y  += p.vy;
      p.vy += p.gravity;
      p.vx *= 0.98;
      p.life -= 1;
      p.rotation += p.rotSpeed;

      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);
      ctx.fillStyle = p.color;

      if (p.shape === 'star') {
        this._drawStar(ctx, p.size);
      } else if (p.shape === 'diamond') {
        ctx.beginPath();
        ctx.moveTo(0, -p.size);
        ctx.lineTo(p.size * 0.6, 0);
        ctx.lineTo(0, p.size);
        ctx.lineTo(-p.size * 0.6, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
      return p.life > 0;
    });

    if (this.particles.length > 0) {
      this.raf = requestAnimationFrame(() => this._loop());
    } else {
      this.raf = null;
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    }
  }

  _drawStar(ctx, size) {
    const spikes = 5;
    const outerR = size;
    const innerR = size * 0.4;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r     = i % 2 === 0 ? outerR : innerR;
      const angle = (i * Math.PI) / spikes;
      if (i === 0) ctx.moveTo(Math.cos(angle) * r, Math.sin(angle) * r);
      else ctx.lineTo(Math.cos(angle) * r, Math.sin(angle) * r);
    }
    ctx.closePath();
    ctx.fill();
  }
}

// ─── Particle Presets ─────────────────────────────────────────
const PARTICLE_PRESETS = {
  success: {
    count: 60, speed: 7, size: 8, upBias: 3, gravity: 0.18, life: 70,
    colors: ['#ffd700','#ffec6e','#fffde0','#ffa000','#fff176'],
    shape: 'star',
  },
  fail: {
    count: 30, speed: 5, size: 6, upBias: 2, gravity: 0.15, life: 50,
    colors: ['#ef4444','#fca5a5','#ff8888','#b91c1c'],
    shape: 'circle',
  },
  break: {
    count: 80, speed: 9, size: 10, upBias: 4, gravity: 0.22, life: 90,
    colors: ['#1a1a2e','#6b21a8','#ff3333','#7c3aed','#111111','#440000'],
    shape: 'diamond',
  },
  victory: {
    count: 100, speed: 8, size: 9, upBias: 4, gravity: 0.15, life: 100,
    colors: ['#ffd700','#a855f7','#06b6d4','#22c55e','#f59e0b','#fff'],
    shape: 'star',
  },
  levelup: {
    count: 50, speed: 6, size: 8, upBias: 5, gravity: 0.12, life: 80,
    colors: ['#ffd700','#ffffff','#a855f7'],
    shape: 'star',
  },
  hit: {
    count: 15, speed: 4, size: 5, upBias: 2, gravity: 0.2, life: 35,
    colors: ['#fca5a5','#ef4444','#ffffff'],
    shape: 'circle',
  },
  heal: {
    count: 20, speed: 3, size: 6, upBias: 4, gravity: -0.05, life: 50,
    colors: ['#4ade80','#86efac','#ffffff'],
    shape: 'circle',
  },
  rain_gold: {
    count: 3, speed: 2, size: 6, upBias: -3, gravity: 0.12, life: 120,
    colors: ['#ffd700','#fbbf24','#fffde0'],
    shape: 'star',
  },
};

const Particles = new ParticleSystem();
