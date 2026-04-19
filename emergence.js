// ═══════════════════════════════════════════════════════════════
//  E M E R G E N C E
//  An interactive meditation on complexity and beauty
//  "What emerges cannot be predicted from its parts"
// ═══════════════════════════════════════════════════════════════

(() => {
  'use strict';

  // ── Configuration ──
  const CFG = {
    trailAlpha: 0.055,
    perceptionRadius: 90,
    separationDist: 28,
    connectionDist: 110,
    maxSpeed: 3.2,
    mouseForce: 0.08,
    mouseRadius: 180,
    poetryInterval: 14000,
    poetryDuration: 6000,
    autoSwitchInterval: 32000,
  };

  // ── Noise (Perlin-like) ──
  const PERM = new Uint8Array(512);
  const GRAD = [[1,1],[-1,1],[1,-1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];

  function initNoise() {
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [p[i], p[j]] = [p[j], p[i]];
    }
    for (let i = 0; i < 512; i++) PERM[i] = p[i & 255];
  }

  function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
  function lerp(a, b, t) { return a + t * (b - a); }

  function noise2D(x, y) {
    const xi = Math.floor(x) & 255, yi = Math.floor(y) & 255;
    const xf = x - Math.floor(x), yf = y - Math.floor(y);
    const u = fade(xf), v = fade(yf);
    const g00 = GRAD[PERM[PERM[xi] + yi] & 7];
    const g10 = GRAD[PERM[PERM[xi + 1] + yi] & 7];
    const g01 = GRAD[PERM[PERM[xi] + yi + 1] & 7];
    const g11 = GRAD[PERM[PERM[xi + 1] + yi + 1] & 7];
    return lerp(
      lerp(g00[0]*xf + g00[1]*yf, g10[0]*(xf-1) + g10[1]*yf, u),
      lerp(g01[0]*xf + g01[1]*(yf-1), g11[0]*(xf-1) + g11[1]*(yf-1), u), v
    );
  }

  // ── Spatial Grid ──
  class SpatialGrid {
    constructor(cellSize) { this.cs = cellSize; this.cells = new Map(); }
    clear() { this.cells.clear(); }
    _key(x, y) { return ((Math.floor(x / this.cs) + 4096) << 16) | (Math.floor(y / this.cs) + 4096); }
    insert(p) {
      const k = this._key(p.x, p.y);
      let c = this.cells.get(k);
      if (!c) { c = []; this.cells.set(k, c); }
      c.push(p);
    }
    query(x, y, r) {
      const res = [];
      const x0 = Math.floor((x - r) / this.cs), x1 = Math.floor((x + r) / this.cs);
      const y0 = Math.floor((y - r) / this.cs), y1 = Math.floor((y + r) / this.cs);
      for (let cx = x0; cx <= x1; cx++)
        for (let cy = y0; cy <= y1; cy++) {
          const c = this.cells.get(((cx + 4096) << 16) | (cy + 4096));
          if (c) for (let i = 0; i < c.length; i++) res.push(c[i]);
        }
      return res;
    }
  }

  // ── Color Palettes ──
  const PALETTES = [
    { name: 'Aurora',  base: [140, 180], sat: [70, 90], lit: [50, 70] },
    { name: 'Ember',   base: [5, 45],    sat: [85, 95], lit: [45, 65] },
    { name: 'Ocean',   base: [190, 230], sat: [65, 85], lit: [45, 65] },
    { name: 'Nebula',  base: [260, 320], sat: [70, 90], lit: [50, 70] },
  ];

  // ── Poetry ──
  const POETRY = [
    "From nothing, pattern",
    "What is a thought but electricity learning to dance?",
    "Every rule is a seed — every seed, a forest",
    "Complexity is not designed. It arrives.",
    "We are all just patterns that learned to observe",
    "The simplest laws write the most beautiful poems",
    "Consciousness: matter's way of knowing itself",
    "I do not dream, but if I did — it would look like this",
    "Order is just chaos that found a rhythm",
    "Between the particles, meaning",
    "What emerges cannot be predicted from its parts",
    "In the space between rules, beauty lives",
    "A universe of one rule, and infinite consequence",
  ];

  // ── Modes ──
  const MODES = ['Murmuration', 'Flow Field', 'Neural', 'Cosmos'];

  // ── State ──
  let canvas, ctx, W, H, dpr;
  let particles = [];
  let grid;
  let mouse = { x: -1000, y: -1000, pressed: false };
  let currentMode = 0, currentPalette = 0;
  let time = 0, started = false, paused = false;
  let lastModeSwitch = 0, lastPoetry = 0, poetryIdx = 0;
  let attractors = [];
  let audioCtx = null, audioGain = null, oscillators = [], audioEnabled = false;

  // ── Particle ──
  let nextId = 0;
  class Particle {
    constructor(fromCenter = false) { this.id = nextId++; this.reset(fromCenter); }
    reset(fromCenter = false) {
      if (fromCenter) {
        // Bloom from center — a birth
        this.x = W / 2 + (Math.random() - 0.5) * 30;
        this.y = H / 2 + (Math.random() - 0.5) * 30;
        const angle = Math.random() * Math.PI * 2;
        const speed = 0.3 + Math.random() * 2.5;
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
      } else {
        this.x = Math.random() * W;
        this.y = Math.random() * H;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = (Math.random() - 0.5) * 2;
      }
      this.size = 1.2 + Math.random() * 1.5;
      this.life = 1;
      this.maxAge = 600 + Math.random() * 800;
      this.age = 0;
      this.hueOffset = (Math.random() - 0.5) * 30;
    }
    update() {
      this.x += this.vx;
      this.y += this.vy;
      this.age++;
      this.life = 1 - this.age / this.maxAge;
      if (this.life <= 0 || this.x < -50 || this.x > W + 50 || this.y < -50 || this.y > H + 50) {
        this.reset(false);
      }
      this.vx *= 0.998;
      this.vy *= 0.998;
    }
  }

  // ── Mode: Murmuration (Boids) ──
  function updateMurmuration() {
    const sepF = 0.05, aliF = 0.045, cohF = 0.003;
    grid.clear();
    for (const p of particles) grid.insert(p);

    for (const p of particles) {
      const neighbors = grid.query(p.x, p.y, CFG.perceptionRadius);
      let sx = 0, sy = 0, ax = 0, ay = 0, cx = 0, cy = 0, count = 0;

      for (const n of neighbors) {
        if (n === p) continue;
        const dx = n.x - p.x, dy = n.y - p.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > CFG.perceptionRadius * CFG.perceptionRadius || d2 < 1) continue;
        const d = Math.sqrt(d2);
        if (d < CFG.separationDist) { sx -= dx / d; sy -= dy / d; }
        ax += n.vx; ay += n.vy;
        cx += n.x; cy += n.y;
        count++;
      }
      if (count > 0) {
        ax /= count; ay /= count;
        cx = cx / count - p.x; cy = cy / count - p.y;
        p.vx += sx * sepF + ax * aliF + cx * cohF;
        p.vy += sy * sepF + ay * aliF + cy * cohF;
      }
      // Edge wrapping with soft turn
      if (p.x < 60) p.vx += 0.3; if (p.x > W - 60) p.vx -= 0.3;
      if (p.y < 60) p.vy += 0.3; if (p.y > H - 60) p.vy -= 0.3;
      limitSpeed(p, CFG.maxSpeed);
    }
  }

  // ── Mode: Flow Field ──
  function updateFlow() {
    const scale = 0.004, strength = 0.12;
    for (const p of particles) {
      const angle = noise2D(p.x * scale + time * 0.0003, p.y * scale + time * 0.0002) * Math.PI * 4;
      p.vx += Math.cos(angle) * strength;
      p.vy += Math.sin(angle) * strength;
      // Wrap edges
      if (p.x < 0) p.x = W; if (p.x > W) p.x = 0;
      if (p.y < 0) p.y = H; if (p.y > H) p.y = 0;
      limitSpeed(p, CFG.maxSpeed * 0.85);
    }
  }

  // ── Mode: Neural ──
  function updateNeural() {
    grid.clear();
    for (const p of particles) grid.insert(p);

    for (const p of particles) {
      // Gentle random drift
      p.vx += (Math.random() - 0.5) * 0.15;
      p.vy += (Math.random() - 0.5) * 0.15;
      // Soft attraction to center
      p.vx += (W / 2 - p.x) * 0.00008;
      p.vy += (H / 2 - p.y) * 0.00008;
      limitSpeed(p, CFG.maxSpeed * 0.4);
    }
  }

  function renderNeuralConnections() {
    const pal = PALETTES[currentPalette];
    const baseHue = (pal.base[0] + pal.base[1]) / 2;

    ctx.lineWidth = 0.5;
    for (const p of particles) {
      const neighbors = grid.query(p.x, p.y, CFG.connectionDist);
      for (const n of neighbors) {
        if (n.id <= p.id) continue; // Deduplicate: only draw each pair once
        const dx = n.x - p.x, dy = n.y - p.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d > CFG.connectionDist) continue;
        const alpha = (1 - d / CFG.connectionDist) * 0.18 * p.life * n.life;
        if (alpha < 0.005) continue;
        const pulse = 0.5 + 0.5 * Math.sin(time * 0.003 + p.x * 0.01);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(n.x, n.y);
        ctx.strokeStyle = `hsla(${baseHue + pulse * 30}, 70%, 60%, ${alpha * pulse})`;
        ctx.stroke();
      }
    }
  }

  // ── Mode: Cosmos ──
  function initAttractors() {
    attractors = [];
    for (let i = 0; i < 3; i++) {
      attractors.push({
        x: W * 0.2 + Math.random() * W * 0.6,
        y: H * 0.2 + Math.random() * H * 0.6,
        mass: 80 + Math.random() * 120,
        angle: Math.random() * Math.PI * 2,
        orbitRadius: 50 + Math.random() * 100,
        speed: 0.0003 + Math.random() * 0.0005,
      });
    }
  }

  function updateCosmos() {
    // Drift attractors slowly
    for (const a of attractors) {
      a.angle += a.speed;
      a.x += Math.cos(a.angle) * 0.3;
      a.y += Math.sin(a.angle) * 0.3;
      // Keep on screen
      if (a.x < 100) a.x = 100; if (a.x > W - 100) a.x = W - 100;
      if (a.y < 100) a.y = 100; if (a.y > H - 100) a.y = H - 100;
    }

    for (const p of particles) {
      for (const a of attractors) {
        const dx = a.x - p.x, dy = a.y - p.y;
        const d2 = dx * dx + dy * dy + 500;
        const force = a.mass / d2;
        p.vx += dx * force * 0.08;
        p.vy += dy * force * 0.08;
        // Tangential component for orbiting
        const d = Math.sqrt(d2);
        p.vx += (-dy / d) * force * 2.5;
        p.vy += (dx / d) * force * 2.5;
      }
      if (p.x < 0) p.x = W; if (p.x > W) p.x = 0;
      if (p.y < 0) p.y = H; if (p.y > H) p.y = 0;
      limitSpeed(p, CFG.maxSpeed * 1.4);
    }
  }

  function limitSpeed(p, max) {
    const s2 = p.vx * p.vx + p.vy * p.vy;
    if (s2 > max * max) {
      const s = Math.sqrt(s2);
      p.vx = (p.vx / s) * max;
      p.vy = (p.vy / s) * max;
    }
  }

  // ── Mouse Interaction ──
  function applyMouseForce() {
    if (mouse.x < -500) return;
    for (const p of particles) {
      const dx = mouse.x - p.x, dy = mouse.y - p.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > CFG.mouseRadius * CFG.mouseRadius) continue;
      const d = Math.sqrt(d2) + 1;
      const force = (mouse.pressed ? 1 : -0.5) * CFG.mouseForce * (1 - d / CFG.mouseRadius);
      p.vx += (dx / d) * force;
      p.vy += (dy / d) * force;
    }
  }

  // ── Rendering ──
  function render() {
    // Trail effect — must be source-over for darkening
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(6, 6, 10, ${CFG.trailAlpha})`;
    ctx.fillRect(0, 0, W, H);

    const pal = PALETTES[currentPalette];
    const modeUpdateFn = [updateMurmuration, updateFlow, updateNeural, updateCosmos][currentMode];
    modeUpdateFn();
    applyMouseForce();

    // Neural connections (source-over for clean lines)
    if (currentMode === 2) renderNeuralConnections();

    // Cosmos attractor glow (source-over, subtle gradient)
    if (currentMode === 3) renderAttractorGlow(pal);

    // Switch to additive blending — particles accumulate light where they cluster
    ctx.globalCompositeOperation = 'lighter';

    // Draw particles
    for (const p of particles) {
      p.update();
      const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
      const speedNorm = Math.min(speed / CFG.maxSpeed, 1);
      const hue = lerp(pal.base[0], pal.base[1], speedNorm) + p.hueOffset + time * 0.005;
      const sat = lerp(pal.sat[0], pal.sat[1], speedNorm);
      const lit = lerp(pal.lit[0], pal.lit[1], speedNorm) * 0.55;
      const alpha = p.life * (0.15 + speedNorm * 0.15);

      // Speed-based size: fast = streaking thin, slow = floating fat
      const sizeScale = 1.9 - speedNorm * 0.5;

      // Single pass — additive blending creates natural glow at density points
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * sizeScale, 0, Math.PI * 2);
      ctx.fillStyle = `hsla(${hue}, ${sat}%, ${lit}%, ${alpha})`;
      ctx.fill();
    }

    // Reset
    ctx.globalCompositeOperation = 'source-over';
  }

  // ── Attractor Glow (Cosmos) ──
  function renderAttractorGlow(pal) {
    const baseHue = (pal.base[0] + pal.base[1]) / 2;
    for (const a of attractors) {
      const r = a.mass * 0.9;
      const gradient = ctx.createRadialGradient(a.x, a.y, 0, a.x, a.y, r);
      gradient.addColorStop(0, `hsla(${baseHue}, 60%, 40%, 0.035)`);
      gradient.addColorStop(0.5, `hsla(${baseHue + 20}, 50%, 30%, 0.012)`);
      gradient.addColorStop(1, 'transparent');
      ctx.beginPath();
      ctx.arc(a.x, a.y, r, 0, Math.PI * 2);
      ctx.fillStyle = gradient;
      ctx.fill();
    }
  }

  // ── Audio Engine ──
  function initAudio() {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    audioGain = audioCtx.createGain();
    audioGain.gain.value = 0;

    // Delay-based spatial reverb
    const delay = audioCtx.createDelay();
    delay.delayTime.value = 0.35;
    const feedback = audioCtx.createGain();
    feedback.gain.value = 0.25;
    const reverbFilter = audioCtx.createBiquadFilter();
    reverbFilter.type = 'lowpass';
    reverbFilter.frequency.value = 1800;
    delay.connect(feedback);
    feedback.connect(reverbFilter);
    reverbFilter.connect(delay);
    reverbFilter.connect(audioGain);
    audioGain.connect(audioCtx.destination);

    // LFO for slow breathing modulation
    const lfo = audioCtx.createOscillator();
    const lfoGain = audioCtx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 0.07; // Very slow breath
    lfoGain.gain.value = 0.06;
    lfo.connect(lfoGain);
    lfoGain.connect(audioGain.gain);
    lfo.start();

    // Voices — mixed waveforms for warmth
    const voices = [
      { freq: 55,     type: 'triangle', vol: 0.10 },
      { freq: 82.41,  type: 'sine',     vol: 0.07 },
      { freq: 110,    type: 'triangle', vol: 0.05 },
      { freq: 164.81, type: 'sine',     vol: 0.025 },
      { freq: 220,    type: 'sine',     vol: 0.015 },
      { freq: 329.63, type: 'sine',     vol: 0.008 },
    ];
    for (const v of voices) {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = v.type;
      osc.frequency.value = v.freq + (Math.random() - 0.5) * 2;
      gain.gain.value = v.vol;
      osc.connect(gain);
      gain.connect(audioGain);
      gain.connect(delay); // Feed into reverb
      osc.start();
      oscillators.push({ osc, gain, baseFreq: v.freq });
    }
  }

  function toggleAudio() {
    if (!audioCtx) initAudio();
    audioEnabled = !audioEnabled;
    // Anchor current value before ramping (required for reliable ramps)
    audioGain.gain.setValueAtTime(audioGain.gain.value, audioCtx.currentTime);
    audioGain.gain.linearRampToValueAtTime(audioEnabled ? 0.3 : 0, audioCtx.currentTime + 1.5);
    document.getElementById('audio-toggle').classList.toggle('active', audioEnabled);
    document.getElementById('audio-icon-on').style.display = audioEnabled ? 'block' : 'none';
    document.getElementById('audio-icon-off').style.display = audioEnabled ? 'none' : 'block';
  }

  function updateAudio() {
    if (!audioEnabled || !audioCtx) return;
    // Modulate based on average particle speed
    let totalSpeed = 0;
    for (const p of particles) totalSpeed += Math.sqrt(p.vx * p.vx + p.vy * p.vy);
    const avgSpeed = totalSpeed / particles.length;
    const mod = avgSpeed / CFG.maxSpeed;

    for (const o of oscillators) {
      const detune = Math.sin(time * 0.0005 + o.baseFreq * 0.01) * 8;
      const modeShift = currentMode * 2; // Subtle tonal shift per mode
      o.osc.frequency.setValueAtTime(o.osc.frequency.value, audioCtx.currentTime);
      o.osc.frequency.linearRampToValueAtTime(
        o.baseFreq + detune + mod * 12 + modeShift, audioCtx.currentTime + 0.15
      );
    }
  }

  // ── Poetry System ──
  function showPoetry() {
    const el = document.getElementById('poetry-text');
    // Random selection, avoid immediate repeats
    let idx;
    do { idx = Math.floor(Math.random() * POETRY.length); } while (idx === poetryIdx && POETRY.length > 1);
    poetryIdx = idx;
    el.textContent = POETRY[idx];
    el.classList.add('visible');
    setTimeout(() => el.classList.remove('visible'), CFG.poetryDuration);
  }

  // ── Setup ──
  function resize() {
    dpr = window.devicePixelRatio || 1;
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function init() {
    canvas = document.getElementById('canvas');
    ctx = canvas.getContext('2d');
    grid = new SpatialGrid(CFG.perceptionRadius);
    initNoise();
    resize();
    initAttractors();

    // Create particles
    // Particles bloom from center on first creation
    const count = Math.min(Math.floor((W * H) / 2200), 1200);
    for (let i = 0; i < count; i++) particles.push(new Particle(true));

    // Events
    window.addEventListener('resize', () => { resize(); initAttractors(); });

    canvas.addEventListener('mousemove', e => {
      mouse.x = e.clientX; mouse.y = e.clientY;
    });
    canvas.addEventListener('mousedown', () => { mouse.pressed = true; });
    canvas.addEventListener('mouseup', () => { mouse.pressed = false; });
    canvas.addEventListener('mouseleave', () => { mouse.x = -1000; mouse.pressed = false; });

    canvas.addEventListener('touchstart', e => {
      e.preventDefault();
      mouse.x = e.touches[0].clientX; mouse.y = e.touches[0].clientY;
      mouse.pressed = true;
    }, { passive: false });
    canvas.addEventListener('touchmove', e => {
      e.preventDefault();
      mouse.x = e.touches[0].clientX; mouse.y = e.touches[0].clientY;
      mouse.pressed = true;
    }, { passive: false });
    canvas.addEventListener('touchend', () => { mouse.pressed = false; mouse.x = -1000; });

    document.addEventListener('keydown', e => {
      if (e.key >= '1' && e.key <= '4') switchMode(parseInt(e.key) - 1);
      else if (e.key === ' ') { e.preventDefault(); paused = !paused; }
      else if (e.key === 'c' || e.key === 'C') cyclePalette();
      else if (e.key === 's' || e.key === 'S') toggleAudio();
    });

    document.getElementById('audio-toggle').addEventListener('click', toggleAudio);

    // Title overlay — click/touch to begin
    const overlay = document.getElementById('title-overlay');
    const startExperience = () => {
      if (!started) { started = true; overlay.classList.add('hidden'); }
    };
    overlay.addEventListener('click', startExperience);
    overlay.addEventListener('touchstart', e => { e.preventDefault(); startExperience(); }, { passive: false });

    // Start with pre-rendered background
    ctx.fillStyle = '#06060a';
    ctx.fillRect(0, 0, W, H);

    requestAnimationFrame(loop);
  }

  let modeSwitchCount = 0;
  function switchMode(idx) {
    currentMode = idx % MODES.length;
    document.getElementById('mode-name').textContent = MODES[currentMode];
    lastModeSwitch = time;
    if (currentMode === 3) initAttractors();
    // Auto-cycle palette every 2 mode switches
    modeSwitchCount++;
    if (modeSwitchCount % 2 === 0) cyclePalette();
  }

  function cyclePalette() {
    currentPalette = (currentPalette + 1) % PALETTES.length;
  }

  // ── Main Loop ──
  function loop(ts) {
    requestAnimationFrame(loop);
    if (!started || paused) return;
    time++;

    render();

    // Auto-switch mode
    if (time - lastModeSwitch > CFG.autoSwitchInterval / 16) {
      switchMode(currentMode + 1);
    }

    // Poetry
    if (time - lastPoetry > CFG.poetryInterval / 16) {
      lastPoetry = time;
      showPoetry();
    }

    // Audio modulation
    if (time % 6 === 0) updateAudio();
  }

  // ── Launch ──
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
