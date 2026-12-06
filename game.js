/**
 * Parchment Planisphere — Core Engine, Main Menu & 2D Game Canvas
 * ---------------------------------------------------------------------------
 * Clean modular architecture with separated Input, Update, and Render layers:
 *   1. Configuration, Palette & Constants
 *   2. Math & Formatting Utilities
 *   3. Canvas Drawing Primitives & Procedural Parchment Texture
 *   4. Asset Loader & Phase Registry
 *   5. Responsive HiDPI Viewport & Safe Board Layout
 *   6. Input Manager
 *   7. Shared Cosmos Layer (Stars, Constellations & Golden Motes)
 *   8. Phase 1: Main Menu Observatory Scene
 *   9. Phase 2: Centered 2D Parchment Game Board & Puzzle Area
 *  10. HUD, Controls & Folio Modal Controllers
 *  11. Game Application & requestAnimationFrame Loop
 */

(function (global) {
  'use strict';

  /* =========================================================================
     1. Palette, Constants & User Settings Defaults
     ========================================================================= */
  const PALETTE = Object.freeze({
    navyDeep: '#0b132b',
    navyMid: '#131e3d',
    navySurface: '#1c2541',
    parchmentLight: '#efe4ce',
    parchmentMid: '#dcc9a3',
    parchmentEdge: '#b99e6e',
    ivory: '#faf6ed',
    ivoryMuted: '#e6dec8',
    gold: '#d4af37',
    goldBright: '#f2d479',
    goldAntique: '#9a761c',
    goldDeep: '#6c5112',
    ink: '#241b13',
    portalBlue: '#2563eb',
    portalSky: '#60a5fa',
    portalCyan: '#bae6fd',
  });

  const CONFIG = Object.freeze({
    title: 'Parchment Planisphere',
    phaseLabel: 'Release 1.0 — Parchment Planisphere',
    maxDeltaSeconds: 0.05,
    maxDpr: 2,
    ambientStarCount: 96,
    maxGoldenParticles: 42,
    baseRingRotationSpeed: 0.075,
    initialInkSeconds: 120,
    inkDiscoveryBonus: 10,
    storageKey: 'parchment_planisphere_settings_v1',
    progressStorageKey: 'parchment_planisphere_progress_v1',
  });

  const GAME_STATES = Object.freeze({
    BOOT: 'boot',
    TITLE: 'title',
    ACTIVE: 'active',
    PAUSED: 'paused',
    GAME_OVER: 'gameover',
    VICTORY: 'victory',
  });

  const ROMAN_NUMERALS = Object.freeze([
    'XII', 'I', 'II', 'III', 'IV', 'V',
    'VI', 'VII', 'VIII', 'IX', 'X', 'XI',
  ]);

  const DEFAULT_SETTINGS = Object.freeze({
    particles: 'high',
    motion: 'normal',
    stars: 'rich',
    audioVolume: 75,
    music: 'on',
  });

  /* =========================================================================
     2. Reusable Math, Geometry & Time Utilities
     ========================================================================= */
  const MathUtils = {
    TAU: Math.PI * 2,

    clamp(value, min, max) {
      return Math.max(min, Math.min(max, value));
    },

    lerp(start, end, t) {
      return start + (end - start) * t;
    },

    polarToCartesian(cx, cy, radius, angleRad) {
      return {
        x: cx + Math.cos(angleRad) * radius,
        y: cy + Math.sin(angleRad) * radius,
      };
    },

    distance(x1, y1, x2, y2) {
      return Math.hypot(x2 - x1, y2 - y1);
    },

    normalizeAngle(angle) {
      const mod = angle % MathUtils.TAU;
      return mod < 0 ? mod + MathUtils.TAU : mod;
    },

    wrapAngleDelta(delta) {
      let d = (delta + Math.PI) % MathUtils.TAU;
      if (d < 0) d += MathUtils.TAU;
      return d - Math.PI;
    },

    seededRandom(seed) {
      const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
      return x - Math.floor(x);
    },

    formatTime(totalSeconds) {
      const safe = Math.max(0, Math.floor(totalSeconds));
      const mins = Math.floor(safe / 60);
      const secs = safe % 60;
      return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    },
  };

  /* =========================================================================
     3. Reusable Canvas Primitives & Procedural Parchment Texture
     ========================================================================= */
  const DrawUtils = {
    drawRadialBackdrop(ctx, width, height, cx, cy, outerRadius, stops = null) {
      const paletteStops = Array.isArray(stops) && stops.length >= 3
        ? stops
        : [PALETTE.navySurface, PALETTE.navyMid, PALETTE.navyDeep];
      const gradient = ctx.createRadialGradient(
        cx,
        cy,
        Math.max(12, outerRadius * 0.12),
        cx,
        cy,
        Math.max(width, height) * 0.8
      );
      gradient.addColorStop(0, paletteStops[0]);
      gradient.addColorStop(0.52, paletteStops[1]);
      gradient.addColorStop(1, paletteStops[2]);

      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    },

    drawCircle(ctx, x, y, radius, options = {}) {
      if (radius <= 0) return;
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, MathUtils.TAU);

      if (options.fill) {
        ctx.fillStyle = options.fill;
        ctx.fill();
      }
      if (options.stroke) {
        ctx.strokeStyle = options.stroke;
        ctx.lineWidth = options.lineWidth || 1;
        if (options.dash) {
          ctx.setLineDash(options.dash);
        }
        ctx.stroke();
      }
      ctx.restore();
    },

    drawRoundedRect(ctx, x, y, width, height, radius, options = {}) {
      const r = Math.max(0, Math.min(radius, width * 0.5, height * 0.5));
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + width - r, y);
      ctx.quadraticCurveTo(x + width, y, x + width, y + r);
      ctx.lineTo(x + width, y + height - r);
      ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
      ctx.lineTo(x + r, y + height);
      ctx.quadraticCurveTo(x, y + height, x, y + height - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();

      if (options.shadowColor) {
        ctx.shadowColor = options.shadowColor;
        ctx.shadowBlur = options.shadowBlur || 24;
        ctx.shadowOffsetY = options.shadowOffsetY || 10;
      }
      if (options.fill) {
        ctx.fillStyle = options.fill;
        ctx.fill();
      }

      // Reset shadow before stroking borders
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;

      if (options.stroke) {
        ctx.strokeStyle = options.stroke;
        ctx.lineWidth = options.lineWidth || 1;
        ctx.stroke();
      }
      ctx.restore();
    },

    drawCornerOrnament(ctx, x, y, size, cornerIndex) {
      // cornerIndex: 0=TL, 1=TR, 2=BR, 3=BL
      const startAngles = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
      const start = startAngles[cornerIndex] || 0;

      ctx.save();
      ctx.strokeStyle = PALETTE.goldAntique;
      ctx.fillStyle = PALETTE.gold;
      ctx.lineWidth = 1.25;

      ctx.beginPath();
      ctx.arc(x, y, size, start, start + Math.PI * 0.5);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, y, size * 0.62, start, start + Math.PI * 0.5);
      ctx.stroke();

      const midAngle = start + Math.PI * 0.25;
      const gem = MathUtils.polarToCartesian(x, y, size * 0.34, midAngle);
      ctx.beginPath();
      ctx.arc(gem.x, gem.y, Math.max(2, size * 0.12), 0, MathUtils.TAU);
      ctx.fill();

      ctx.restore();
    },

    drawRingTicks(ctx, cx, cy, radius, count, tickLength, options = {}) {
      const majorEvery = options.majorEvery || 0;
      const majorLength = options.majorLength || tickLength * 1.8;
      const rotation = options.rotation || 0;

      ctx.save();
      ctx.strokeStyle = options.stroke || PALETTE.gold;
      ctx.lineWidth = options.lineWidth || 1;

      for (let i = 0; i < count; i++) {
        const angle = rotation + (i / count) * MathUtils.TAU;
        const isMajor = majorEvery > 0 && i % majorEvery === 0;
        const innerR = radius - (isMajor ? majorLength : tickLength);
        const p1 = MathUtils.polarToCartesian(cx, cy, innerR, angle);
        const p2 = MathUtils.polarToCartesian(cx, cy, radius, angle);

        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
      ctx.restore();
    },

    drawStarSparkle(ctx, x, y, radius, alpha, color = PALETTE.ivory) {
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 1;

      ctx.beginPath();
      ctx.moveTo(x - radius * 2.2, y);
      ctx.lineTo(x + radius * 2.2, y);
      ctx.moveTo(x, y - radius * 2.2);
      ctx.lineTo(x, y + radius * 2.2);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(x, y, radius * 0.72, 0, MathUtils.TAU);
      ctx.fill();
      ctx.restore();
    },

    drawCompassRose(ctx, cx, cy, outerR, innerR, points, rotation = 0) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rotation);

      const total = points * 2;
      for (let i = 0; i < points; i++) {
        const tipAngle = (i / points) * MathUtils.TAU - Math.PI / 2;
        const leftAngle = ((i * 2 - 1) / total) * MathUtils.TAU - Math.PI / 2;
        const rightAngle = ((i * 2 + 1) / total) * MathUtils.TAU - Math.PI / 2;

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(leftAngle) * innerR, Math.sin(leftAngle) * innerR);
        ctx.lineTo(Math.cos(tipAngle) * outerR, Math.sin(tipAngle) * outerR);
        ctx.closePath();
        ctx.fillStyle = 'rgba(242, 212, 121, 0.78)';
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(tipAngle) * outerR, Math.sin(tipAngle) * outerR);
        ctx.lineTo(Math.cos(rightAngle) * innerR, Math.sin(rightAngle) * innerR);
        ctx.closePath();
        ctx.fillStyle = 'rgba(154, 118, 28, 0.72)';
        ctx.fill();
      }

      ctx.beginPath();
      for (let i = 0; i < total; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const a = (i / total) * MathUtils.TAU - Math.PI / 2;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = PALETTE.goldBright;
      ctx.lineWidth = 1.15;
      ctx.stroke();

      ctx.restore();
    },

    drawReticle(ctx, x, y, radius, alpha = 0.65) {
      ctx.save();
      ctx.globalAlpha = alpha;
      DrawUtils.drawCircle(ctx, x, y, radius, {
        stroke: PALETTE.goldBright,
        lineWidth: 1,
        dash: [4, 4],
      });
      DrawUtils.drawCircle(ctx, x, y, 2.5, { fill: PALETTE.ivory });
      ctx.restore();
    },
  };

  const ParchmentTexture = {
    pattern: null,

    getPattern(ctx) {
      if (this.pattern) return this.pattern;

      const size = 256;
      const offscreen = document.createElement('canvas');
      offscreen.width = size;
      offscreen.height = size;
      const octx = offscreen.getContext('2d');

      octx.fillStyle = PALETTE.parchmentLight;
      octx.fillRect(0, 0, size, size);

      // Subtle cross-hatched vellum fibers
      for (let i = 0; i < 900; i++) {
        const x = MathUtils.seededRandom(i * 5 + 1) * size;
        const y = MathUtils.seededRandom(i * 5 + 2) * size;
        const len = 1 + MathUtils.seededRandom(i * 5 + 3) * 4.5;
        const vertical = i % 5 === 0;
        octx.fillStyle =
          i % 3 === 0
            ? 'rgba(130, 96, 44, 0.05)'
            : i % 3 === 1
              ? 'rgba(255, 252, 245, 0.085)'
              : 'rgba(154, 118, 28, 0.035)';
        if (vertical) {
          octx.fillRect(x, y, 1, len);
        } else {
          octx.fillRect(x, y, len, 1);
        }
      }

      // Warm antique age mottling / foxing patches
      for (let j = 0; j < 26; j++) {
        const bx = MathUtils.seededRandom(j * 11 + 3) * size;
        const by = MathUtils.seededRandom(j * 11 + 7) * size;
        const br = 10 + MathUtils.seededRandom(j * 11 + 9) * 32;
        const g = octx.createRadialGradient(bx, by, 1, bx, by, br);
        g.addColorStop(0, j % 2 === 0 ? 'rgba(185, 158, 110, 0.09)' : 'rgba(130, 96, 44, 0.055)');
        g.addColorStop(1, 'rgba(185, 158, 110, 0)');
        octx.fillStyle = g;
        octx.beginPath();
        octx.arc(bx, by, br, 0, MathUtils.TAU);
        octx.fill();
      }

      // Fine sepia ink micro-flecks
      for (let k = 0; k < 55; k++) {
        const fx = MathUtils.seededRandom(k * 17 + 4) * size;
        const fy = MathUtils.seededRandom(k * 17 + 8) * size;
        octx.fillStyle = 'rgba(68, 48, 28, 0.075)';
        octx.fillRect(fx, fy, 1.1, 1.1);
      }

      this.pattern = ctx.createPattern(offscreen, 'repeat');
      return this.pattern;
    },
  };

  /* =========================================================================
     3a. Synthesized Observatory Sound Engine (Ambient Music + SFX, Web Audio)
     ========================================================================= */
  const SoundEngine = {
    ctx: null,
    sfxGain: null,
    ambientGain: null,
    ambientFilter: null,
    ambientTimerId: 0,
    ambientActive: false,
    ambientChordIndex: 0,
    lastHoverTimeMs: 0,
    AMBIENT_CHORDS: [
      [146.83, 220.0, 293.66, 349.23, 440.0], // Dm7 / A
      [130.81, 196.0, 261.63, 329.63, 392.0], // Cmaj7
      [116.54, 174.61, 233.08, 293.66, 349.23], // Bbmaj7
      [110.0, 164.81, 220.0, 261.63, 329.63], // Am7
    ],

    getVolume() {
      const vol =
        GameApp && GameApp.state && GameApp.state.settings
          ? GameApp.state.settings.audioVolume
          : 75;
      return MathUtils.clamp(Number(vol) / 100, 0, 1);
    },

    isMusicEnabled() {
      const settings = GameApp && GameApp.state ? GameApp.state.settings : DEFAULT_SETTINGS;
      return this.getVolume() > 0.01 && settings.music !== 'off';
    },

    ensureContext() {
      const vol = this.getVolume();
      if (vol <= 0.01) return null;

      try {
        if (!this.ctx) {
          const AudioCtx = global.AudioContext || global.webkitAudioContext;
          if (!AudioCtx) return null;
          this.ctx = new AudioCtx();

          this.sfxGain = this.ctx.createGain();
          this.sfxGain.gain.setValueAtTime(1, this.ctx.currentTime);
          this.sfxGain.connect(this.ctx.destination);

          this.ambientFilter = this.ctx.createBiquadFilter();
          this.ambientFilter.type = 'lowpass';
          this.ambientFilter.frequency.setValueAtTime(820, this.ctx.currentTime);
          this.ambientFilter.Q.setValueAtTime(0.6, this.ctx.currentTime);

          this.ambientGain = this.ctx.createGain();
          this.ambientGain.gain.setValueAtTime(0, this.ctx.currentTime);
          this.ambientFilter.connect(this.ambientGain);
          this.ambientGain.connect(this.ctx.destination);
        }
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return this.ctx;
      } catch {
        return null;
      }
    },

    syncAmbientState() {
      if (!this.ctx || !this.ambientGain) {
        if (!this.isMusicEnabled()) {
          this.stopAmbient();
        }
        return;
      }

      const enabled = this.isMusicEnabled() && document.visibilityState !== 'hidden';
      const now = this.ctx.currentTime;
      if (!enabled) {
        this.ambientGain.gain.cancelScheduledValues(now);
        this.ambientGain.gain.setTargetAtTime(0.0001, now, 0.08);
        this.stopAmbient();
        return;
      }

      const modeFactor =
        GameApp && GameApp.state && GameApp.state.mode === GAME_STATES.PAUSED ? 0.38 : 1;
      const targetVol = this.getVolume() * 0.14 * modeFactor;
      this.ambientGain.gain.cancelScheduledValues(now);
      this.ambientGain.gain.setTargetAtTime(targetVol, now, 0.35);

      if (!this.ambientActive) {
        this.startAmbient();
      }
    },

    startAmbient() {
      if (this.ambientActive || !this.isMusicEnabled()) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      this.ambientActive = true;
      this.syncAmbientState();
      this.playAmbientPhrase();

      if (this.ambientTimerId) {
        window.clearInterval(this.ambientTimerId);
      }
      this.ambientTimerId = window.setInterval(() => {
        if (!this.ambientActive || !this.isMusicEnabled()) {
          this.stopAmbient();
          return;
        }
        if (document.visibilityState === 'hidden') return;
        this.playAmbientPhrase();
      }, 3600);
    },

    stopAmbient() {
      this.ambientActive = false;
      if (this.ambientTimerId) {
        window.clearInterval(this.ambientTimerId);
        this.ambientTimerId = 0;
      }
    },

    playAmbientPhrase() {
      if (!this.ctx || !this.ambientFilter || !this.isMusicEnabled()) return;

      const chord = this.AMBIENT_CHORDS[this.ambientChordIndex % this.AMBIENT_CHORDS.length];
      this.ambientChordIndex += 1;
      const now = this.ctx.currentTime;

      // Soft celestial drone pad voices (root, fifth, celestial extension)
      for (let i = 0; i < 3; i++) {
        const osc = this.ctx.createOscillator();
        const voiceGain = this.ctx.createGain();
        osc.type = i === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(chord[i], now);
        osc.detune.setValueAtTime((i - 1) * 4, now);

        voiceGain.gain.setValueAtTime(0.0001, now);
        voiceGain.gain.linearRampToValueAtTime(i === 0 ? 0.32 : 0.14, now + 1.1);
        voiceGain.gain.exponentialRampToValueAtTime(0.0001, now + 3.7);

        osc.connect(voiceGain);
        voiceGain.connect(this.ambientFilter);
        osc.start(now);
        osc.stop(now + 3.85);
      }

      // Delicate upper celestial harp shimmer notes
      for (let h = 0; h < 2; h++) {
        const delay = 0.55 + h * 1.15;
        const noteFreq = chord[3 + (h % 2)] * (h === 1 ? 2 : 1);
        const harp = this.ctx.createOscillator();
        const harpGain = this.ctx.createGain();
        harp.type = 'sine';
        harp.frequency.setValueAtTime(noteFreq, now + delay);

        harpGain.gain.setValueAtTime(0.0001, now + delay);
        harpGain.gain.linearRampToValueAtTime(0.09, now + delay + 0.04);
        harpGain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 1.45);

        harp.connect(harpGain);
        harpGain.connect(this.ambientFilter);
        harp.start(now + delay);
        harp.stop(now + delay + 1.5);
      }
    },

    playTone(freqStart, freqEnd, duration, type = 'triangle', gainPeak = 0.14, delay = 0) {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const vol = this.getVolume();
      const now = ctx.currentTime + delay;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqStart, now);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
      }

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainPeak * vol, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      osc.connect(gain);
      gain.connect(this.sfxGain || ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    },

    playButtonHover() {
      const nowMs = performance.now();
      if (nowMs - this.lastHoverTimeMs < 75) return;
      this.lastHoverTimeMs = nowMs;
      this.playTone(620, 680, 0.032, 'sine', 0.024, 0);
    },

    playButtonClick() {
      this.playTone(460, 320, 0.045, 'triangle', 0.055, 0);
      this.playTone(740, 880, 0.04, 'sine', 0.035, 0.012);
    },

    playSwitchToggle(isActive) {
      // Crisp two-stage mechanical brass relay click + resonant tone
      const baseFreq = isActive ? 540 : 410;
      const tailFreq = isActive ? 760 : 320;
      this.playTone(180, 95, 0.055, 'square', 0.08, 0);
      this.playTone(baseFreq, tailFreq, 0.11, 'triangle', 0.14, 0.015);
    },

    playMirrorLock() {
      this.playTone(680, 520, 0.075, 'sine', 0.08, 0);
    },

    playWheelTick() {
      this.playTone(340, 260, 0.028, 'triangle', 0.032, 0);
    },

    playWheelStep() {
      this.playTone(260, 190, 0.05, 'triangle', 0.06, 0);
    },

    playConstellationChime() {
      // Warm harmonic chord on constellation discovery
      const notes = [523.25, 659.25, 783.99, 987.77, 1318.51]; // C5 E5 G5 B5 E6
      for (let i = 0; i < notes.length; i++) {
        this.playTone(notes[i], notes[i], i === 4 ? 0.65 : 0.48, 'sine', i === 4 ? 0.06 : 0.09, i * 0.058);
      }
    },

    playMisalignTone() {
      this.playTone(210, 165, 0.14, 'triangle', 0.09, 0);
    },

    playVictoryFanfare() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51]; // C5 E5 G5 C6 E6
      for (let i = 0; i < notes.length; i++) {
        this.playTone(notes[i], notes[i], 0.68, 'sine', 0.105, i * 0.085);
      }
    },

    playGameOver() {
      const notes = [329.63, 293.66, 246.94, 196.0]; // E4 D4 B3 G3
      for (let i = 0; i < notes.length; i++) {
        this.playTone(notes[i], notes[i] * 0.96, 0.45, 'triangle', 0.1, i * 0.11);
      }
    },

    playPortalOpen() {
      // Deep celestial resonance + ascending golden-blue shimmer
      this.playTone(196.0, 293.66, 0.72, 'triangle', 0.09, 0);
      const notes = [392.0, 493.88, 587.33, 783.99, 987.77]; // G4 B4 D5 G5 B5
      for (let i = 0; i < notes.length; i++) {
        this.playTone(notes[i] * 0.92, notes[i], 0.58, 'sine', 0.085, i * 0.075);
      }
    },

    playPortalEnter() {
      this.playTone(440, 880, 0.58, 'sine', 0.13, 0);
      this.playTone(659.25, 1318.5, 0.54, 'triangle', 0.08, 0.06);
      this.playTone(220, 440, 0.6, 'sine', 0.07, 0.03);
    },
  };

  /* =========================================================================
     3b. Antique Astronomical Manuscript Marginalia & Illustrations
     ========================================================================= */
  const ManuscriptDecor = {
    renderBoardLayers(ctx, board, inkRatio = 1) {
      const { x, y, width, height, cx, cy, puzzleRadius, cornerRadius } = board;
      const inset = Math.max(11, Math.min(width, height) * 0.028);
      const innerInset = inset + 6;
      const marginaliaAlpha = 0.14 + 0.86 * MathUtils.clamp(inkRatio, 0, 1);

      // 1. Subtle scribe margin ruling & faded illustrations inside parchment
      ctx.save();
      DrawUtils.drawRoundedRect(ctx, x, y, width, height, cornerRadius);
      ctx.clip();

      ctx.globalAlpha = marginaliaAlpha;
      this.renderScribeLines(ctx, x, y, width, height, inset);

      // 2. Faded astronomical illustrations & subtle constellations in wide wings
      const outerWing = cx - x - puzzleRadius * 1.15 - inset;
      if (outerWing >= 78) {
        this.renderWingIllustrations(ctx, board, inset, outerWing);
      }

      ctx.restore();

      // 3. Double-ruled antique manuscript border & gold corner filigree
      DrawUtils.drawRoundedRect(
        ctx,
        x + inset,
        y + inset,
        width - inset * 2,
        height - inset * 2,
        Math.max(6, cornerRadius - 4),
        { stroke: PALETTE.goldAntique, lineWidth: 1.35 }
      );
      DrawUtils.drawRoundedRect(
        ctx,
        x + innerInset,
        y + innerInset,
        width - innerInset * 2,
        height - innerInset * 2,
        Math.max(4, cornerRadius - 7),
        { stroke: 'rgba(154, 118, 28, 0.36)', lineWidth: 0.85 }
      );

      const ornamentSize = MathUtils.clamp(Math.min(width, height) * 0.056, 18, 32);
      DrawUtils.drawCornerOrnament(ctx, x + inset, y + inset, ornamentSize, 0);
      DrawUtils.drawCornerOrnament(ctx, x + width - inset, y + inset, ornamentSize, 1);
      DrawUtils.drawCornerOrnament(ctx, x + width - inset, y + height - inset, ornamentSize, 2);
      DrawUtils.drawCornerOrnament(ctx, x + inset, y + height - inset, ornamentSize, 3);

      // 4. Readable manuscript marginalia labels fading gradually with ink
      ctx.save();
      ctx.globalAlpha = 0.2 + 0.8 * MathUtils.clamp(inkRatio, 0, 1);
      this.renderTopBottomMarginalia(ctx, board, inset);
      ctx.restore();
    },

    renderScribeLines(ctx, x, y, width, height, inset) {
      ctx.save();
      ctx.strokeStyle = 'rgba(78, 56, 32, 0.075)';
      ctx.lineWidth = 0.8;

      const headerLineY = y + inset + 26;
      const footerLineY = y + height - inset - 24;
      ctx.beginPath();
      ctx.moveTo(x + inset + 26, headerLineY);
      ctx.lineTo(x + width - inset - 26, headerLineY);
      ctx.moveTo(x + inset + 26, footerLineY);
      ctx.lineTo(x + width - inset - 26, footerLineY);
      ctx.stroke();
      ctx.restore();
    },

    renderTopBottomMarginalia(ctx, board, inset) {
      const { x, y, width, height, cx } = board;
      const fontSize = MathUtils.clamp(Math.round(width * 0.015), 9, 12);

      ctx.save();
      ctx.font = `italic 600 ${fontSize}px "Palatino Linotype", "Book Antiqua", Georgia, serif`;
      ctx.fillStyle = 'rgba(54, 38, 22, 0.68)';
      ctx.textBaseline = 'middle';

      const theme =
        typeof LevelManager !== 'undefined' ? LevelManager.getCurrentLevel()?.theme : null;
      const headerLeft = (theme && theme.headerLeft) || 'FOLIO I · SPHAERA CAELESTIS';
      const headerRight = (theme && theme.headerRight) || 'DECLINATIO XXIII° XXVII′';
      const footerText =
        (theme && theme.footerText) || 'TABULA ASTRONOMICA  ◆  CALIBRATIO HORIZONTIS';

      const topTextY = y + inset + 14;
      if (width >= 420) {
        ctx.textAlign = 'left';
        ctx.fillText(headerLeft, x + inset + 28, topTextY);
        ctx.textAlign = 'right';
        ctx.fillText(headerRight, x + width - inset - 28, topTextY);
      } else {
        ctx.textAlign = 'center';
        ctx.fillText(headerLeft, cx, topTextY);
      }

      const bottomTextY = y + height - inset - 12;
      ctx.textAlign = 'center';
      ctx.font = `600 ${Math.max(8, fontSize - 1)}px "Palatino Linotype", "Book Antiqua", Georgia, serif`;
      ctx.fillStyle = 'rgba(92, 66, 36, 0.64)';
      ctx.fillText(footerText, cx, bottomTextY);
      ctx.restore();
    },

    renderWingIllustrations(ctx, board, inset, outerWing) {
      const { x, y, width, height, cx, puzzleRadius } = board;
      const leftCenterX = x + inset + outerWing * 0.5;
      const rightCenterX = x + width - inset - outerWing * 0.5;
      const topY = y + inset + height * 0.24;
      const botY = y + height - inset - height * 0.24;
      const figRadius = MathUtils.clamp(outerWing * 0.34, 18, 40);

      // Top-left: Faded Armillary Sphere illustration
      this.drawFadedArmillary(ctx, leftCenterX, topY, figRadius);

      // Top-right: Faded Lunar Cycle illustration
      this.drawFadedLunarCycle(ctx, rightCenterX, topY, figRadius);

      // Bottom-left: Subtle Constellation Drawing (Lyra)
      this.drawManuscriptConstellation(ctx, leftCenterX, botY, figRadius, [
        { dx: -0.55, dy: -0.45, major: true },
        { dx: -0.1, dy: -0.2 },
        { dx: 0.35, dy: -0.32 },
        { dx: 0.45, dy: 0.25 },
        { dx: -0.05, dy: 0.42 },
        { dx: -0.1, dy: -0.2 },
      ], 'LYRA');

      // Bottom-right: Subtle Constellation Drawing (Cygnus)
      this.drawManuscriptConstellation(ctx, rightCenterX, botY, figRadius, [
        { dx: 0, dy: -0.62, major: true },
        { dx: 0, dy: -0.1 },
        { dx: 0, dy: 0.55 },
        { dx: 0, dy: -0.1 },
        { dx: -0.62, dy: 0.05 },
        { dx: 0.62, dy: -0.12 },
      ], 'CYGNUS');

      // Subtle ruled marginalia script lines in side margins on spacious boards
      if (outerWing >= 84 && puzzleRadius > 0) {
        this.drawFadedMarginaliaNotes(ctx, leftCenterX, board.cy, figRadius * 1.1);
        this.drawFadedMarginaliaNotes(ctx, rightCenterX, board.cy, figRadius * 1.1);
      }
    },

    drawFadedArmillary(ctx, cx, cy, r) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = 'rgba(54, 38, 22, 0.28)';
      ctx.fillStyle = 'rgba(154, 118, 28, 0.24)';
      ctx.lineWidth = 1;

      // Meridian & tilted ecliptic ellipses
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, MathUtils.TAU);
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.96, r * 0.34, -0.35, 0, MathUtils.TAU);
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.38, r * 0.96, 0.25, 0, MathUtils.TAU);
      ctx.stroke();

      // Axis & central solar dot
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.16);
      ctx.lineTo(0, r * 1.16);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2.5, r * 0.14), 0, MathUtils.TAU);
      ctx.fill();

      this.drawCaption(ctx, 'ORBIS SOLIS', 0, r + 14);
      ctx.restore();
    },

    drawFadedLunarCycle(ctx, cx, cy, r) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = 'rgba(54, 38, 22, 0.28)';
      ctx.lineWidth = 1;

      // Orbit arc
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.95, Math.PI * 0.15, Math.PI * 0.85, true);
      ctx.stroke();

      const phases = [-0.75, -0.25, 0.25, 0.75];
      const moonR = Math.max(4.5, r * 0.2);
      for (let i = 0; i < phases.length; i++) {
        const mx = phases[i] * r * 1.15;
        const my = (i === 1 || i === 2 ? -1 : 1) * r * 0.12;
        ctx.beginPath();
        ctx.arc(mx, my, moonR, 0, MathUtils.TAU);
        ctx.fillStyle = i === 1 ? 'rgba(212, 175, 55, 0.35)' : 'rgba(54, 38, 22, 0.16)';
        ctx.fill();
        ctx.stroke();
      }

      this.drawCaption(ctx, 'CYCLUS LUNAE', 0, r + 14);
      ctx.restore();
    },

    drawManuscriptConstellation(ctx, cx, cy, r, nodes, label) {
      ctx.save();
      ctx.translate(cx, cy);

      // Dashed sepia connecting lines
      ctx.strokeStyle = 'rgba(78, 56, 32, 0.3)';
      ctx.lineWidth = 0.95;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      for (let i = 0; i < nodes.length; i++) {
        const px = nodes[i].dx * r;
        const py = nodes[i].dy * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.setLineDash([]);

      // Delicate gilded-sepia star points
      for (let i = 0; i < nodes.length; i++) {
        const px = nodes[i].dx * r;
        const py = nodes[i].dy * r;
        const sr = nodes[i].major ? 2.6 : 1.7;
        DrawUtils.drawCircle(ctx, px, py, sr, {
          fill: nodes[i].major ? 'rgba(212, 175, 55, 0.72)' : 'rgba(54, 38, 22, 0.45)',
          stroke: 'rgba(250, 246, 237, 0.65)',
          lineWidth: 0.6,
        });
      }

      this.drawCaption(ctx, label, 0, r + 14);
      ctx.restore();
    },

    drawFadedMarginaliaNotes(ctx, cx, cy, span) {
      ctx.save();
      ctx.strokeStyle = 'rgba(78, 56, 32, 0.16)';
      ctx.lineWidth = 0.9;
      for (let row = -1; row <= 1; row++) {
        const ly = cy + row * 8;
        const w = span * (row === 1 ? 0.65 : 0.95);
        ctx.beginPath();
        ctx.moveTo(cx - w * 0.5, ly);
        ctx.lineTo(cx + w * 0.5, ly);
        ctx.stroke();
      }
      ctx.restore();
    },

    drawCaption(ctx, text, x, y) {
      ctx.font = 'italic 600 9px "Palatino Linotype", "Book Antiqua", Georgia, serif';
      ctx.fillStyle = 'rgba(54, 38, 22, 0.48)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, x, y);
    },
  };

  /* =========================================================================
     4. Asset Loader & Phase Registry
     ========================================================================= */
  const AssetRegistry = {
    cache: new Map(),

    async loadManifest(manifest = []) {
      await Promise.all(manifest.map((entry) => this.loadEntry(entry)));
      return this.cache;
    },

    loadEntry(entry) {
      if (!entry || !entry.key || !entry.src) return Promise.resolve(null);
      if (this.cache.has(entry.key)) return Promise.resolve(this.cache.get(entry.key));

      if (entry.type === 'image') {
        return new Promise((resolve) => {
          const img = new Image();
          img.onload = () => {
            this.cache.set(entry.key, img);
            resolve(img);
          };
          img.onerror = () => {
            console.warn(`[Assets] Failed to load image: ${entry.src}`);
            resolve(null);
          };
          img.src = entry.src;
        });
      }

      return Promise.resolve(null);
    },

    get(key) {
      return this.cache.get(key) || null;
    },
  };

  const PhaseRegistry = {
    modules: [],

    register(moduleDef) {
      if (!moduleDef || !moduleDef.id) {
        throw new Error('Phase module requires an "id" property.');
      }
      this.modules.push(moduleDef);
      return moduleDef;
    },

    invoke(hookName, ...args) {
      for (let i = 0; i < this.modules.length; i++) {
        const mod = this.modules[i];
        if (typeof mod[hookName] === 'function') {
          mod[hookName](...args);
        }
      }
    },
  };

  /* =========================================================================
     5. Responsive HiDPI Viewport & Safe Game Board Layout
     ========================================================================= */
  const Viewport = {
    canvas: null,
    ctx: null,
    stageEl: null,
    hudTopEl: null,
    controlsEl: null,
    width: 0,
    height: 0,
    dpr: 1,
    centerX: 0,
    centerY: 0,
    planisphereRadius: 0,
    stageRect: null,
    board: {
      x: 0,
      y: 0,
      width: 0,
      height: 0,
      cx: 0,
      cy: 0,
      puzzleRadius: 0,
      cornerRadius: 16,
    },

    attach(canvas, elements = {}) {
      this.canvas = canvas;
      this.stageEl = elements.stageEl || null;
      this.hudTopEl = elements.hudTopEl || null;
      this.controlsEl = elements.controlsEl || null;
      this.ctx = canvas.getContext('2d', { alpha: false });
      this.resize();
    },

    resize() {
      if (!this.canvas || !this.ctx) return;

      const rect = this.canvas.getBoundingClientRect();
      this.width = Math.max(1, Math.floor(rect.width || window.innerWidth));
      this.height = Math.max(1, Math.floor(rect.height || window.innerHeight));
      this.dpr = Math.min(window.devicePixelRatio || 1, CONFIG.maxDpr);

      this.canvas.width = Math.floor(this.width * this.dpr);
      this.canvas.height = Math.floor(this.height * this.dpr);
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      this.centerX = this.width * 0.5;
      this.centerY = this.height * 0.5;
      this.planisphereRadius = Math.min(this.width, this.height) * 0.34;

      if (this.stageEl) {
        const sRect = this.stageEl.getBoundingClientRect();
        if (sRect.width > 0 && sRect.height > 0) {
          this.stageRect = {
            cx: sRect.left - rect.left + sRect.width * 0.5,
            cy: sRect.top - rect.top + sRect.height * 0.5,
            radius: MathUtils.clamp(Math.min(sRect.width, sRect.height) * 0.42, 48, 220),
          };
        }
      }

      this.computeBoardLayout();
    },

    computeBoardLayout() {
      const topHudHeight = this.hudTopEl ? this.hudTopEl.getBoundingClientRect().height : 0;
      const controlsHeight = this.controlsEl ? this.controlsEl.getBoundingClientRect().height : 0;

      if (document.documentElement) {
        document.documentElement.style.setProperty(
          '--hud-safe-top',
          `${Math.max(62, Math.round(topHudHeight + 8))}px`
        );
      }

      const topSafe = Math.max(76, topHudHeight + 14);
      const bottomSafe = Math.max(88, controlsHeight + 16);
      const sideMargin = MathUtils.clamp(this.width * 0.04, 14, 48);

      const availW = Math.max(200, this.width - sideMargin * 2);
      const availH = Math.max(200, this.height - topSafe - bottomSafe);

      // Centered proportional board frame inside the safe playfield
      const boardW = Math.min(availW, Math.max(availH * 1.16, 300), 860);
      const boardH = Math.min(availH, Math.max(boardW * 0.86, 260), 660);

      const x = (this.width - boardW) * 0.5;
      const y = topSafe + (availH - boardH) * 0.5;

      this.board = {
        x,
        y,
        width: boardW,
        height: boardH,
        cx: x + boardW * 0.5,
        cy: y + boardH * 0.5,
        puzzleRadius: Math.max(48, Math.min(boardW, boardH) * 0.365),
        cornerRadius: MathUtils.clamp(Math.min(boardW, boardH) * 0.036, 10, 20),
      };
    },
  };

  /* =========================================================================
     6. Input Manager (Separated Input Capture Layer with Pointer Lock Guard)
     ========================================================================= */
  const InputManager = {
    pointer: { x: 0, y: 0, nx: 0, ny: 0, active: false, down: false },
    activePointerId: null,

    attach(canvas, onAction) {
      const updatePointer = (event) => {
        const rect = canvas.getBoundingClientRect();
        this.pointer.x = event.clientX - rect.left;
        this.pointer.y = event.clientY - rect.top;
        this.pointer.nx = rect.width ? (this.pointer.x / rect.width - 0.5) * 2 : 0;
        this.pointer.ny = rect.height ? (this.pointer.y / rect.height - 0.5) * 2 : 0;
        this.pointer.active = true;
      };

      const releasePointer = (event) => {
        if (!this.pointer.down) return;
        if (event && this.activePointerId !== null && event.pointerId !== this.activePointerId) {
          return;
        }
        if (event) updatePointer(event);
        this.pointer.down = false;
        this.activePointerId = null;
        onAction({ type: 'pointerup', pointer: { ...this.pointer } });
      };

      window.addEventListener('pointermove', (event) => {
        if (this.pointer.down && this.activePointerId !== null && event.pointerId !== this.activePointerId) {
          return;
        }
        updatePointer(event);
        onAction({ type: 'pointermove', pointer: { ...this.pointer } });
      });

      canvas.addEventListener('pointerdown', (event) => {
        if (event.button !== undefined && event.button !== 0) return;
        if (this.pointer.down) return; // Prevent overlapping multi-pointer grabs
        this.activePointerId = event.pointerId;
        updatePointer(event);
        this.pointer.down = true;
        onAction({ type: 'pointerdown', pointer: { ...this.pointer } });
      });

      window.addEventListener('pointerup', releasePointer);
      window.addEventListener('pointercancel', releasePointer);
      window.addEventListener('blur', () => releasePointer(null));

      canvas.addEventListener('pointerleave', () => {
        if (!this.pointer.down) {
          this.pointer.active = false;
        }
      });

      window.addEventListener('keydown', (event) => {
        onAction({ type: 'keydown', code: event.code, event });
      });
    },
  };

  /* =========================================================================
     7. Shared Cosmos Layer (Stars, Constellations & Floating Golden Motes)
     ========================================================================= */
  const CosmosLayer = {
    stars: [],
    goldenMotes: [],
    constellations: [],
    elapsed: 0,
    parallaxX: 0,
    parallaxY: 0,

    init() {
      this.stars = this.createStars(CONFIG.ambientStarCount);
      this.goldenMotes = this.createGoldenMotes(CONFIG.maxGoldenParticles);
      this.constellations = this.createSkyConstellations();
      this.elapsed = 0;
    },

    createStars(count) {
      const stars = [];
      for (let i = 0; i < count; i++) {
        const layer = i % 3;
        stars.push({
          nx: MathUtils.seededRandom(i * 3 + 1),
          ny: MathUtils.seededRandom(i * 3 + 2),
          size: layer === 2 ? 1.5 + MathUtils.seededRandom(i * 5 + 3) * 1.1 : 0.65 + layer * 0.45,
          layer,
          sparkle: layer === 2 && i % 4 === 0,
          tint: i % 5 === 0 ? PALETTE.goldBright : PALETTE.ivory,
          phase: MathUtils.seededRandom(i * 7 + 5) * MathUtils.TAU,
          speed: 0.9 + MathUtils.seededRandom(i * 9 + 4) * 1.5,
        });
      }
      return stars;
    },

    createGoldenMotes(count) {
      const motes = [];
      for (let i = 0; i < count; i++) {
        motes.push({
          x: MathUtils.seededRandom(i * 13 + 2),
          y: MathUtils.seededRandom(i * 13 + 5),
          radius: 1.2 + MathUtils.seededRandom(i * 13 + 7) * 2.5,
          riseSpeed: 0.012 + MathUtils.seededRandom(i * 13 + 11) * 0.022,
          swayAmp: 0.008 + MathUtils.seededRandom(i * 13 + 17) * 0.016,
          swayFreq: 0.5 + MathUtils.seededRandom(i * 13 + 19) * 1.1,
          phase: MathUtils.seededRandom(i * 13 + 23) * MathUtils.TAU,
          alpha: 0.25 + MathUtils.seededRandom(i * 13 + 29) * 0.55,
        });
      }
      return motes;
    },

    createSkyConstellations() {
      return [
        [
          { x: 0.11, y: 0.24 },
          { x: 0.16, y: 0.31 },
          { x: 0.22, y: 0.28 },
          { x: 0.25, y: 0.38 },
          { x: 0.17, y: 0.42 },
        ],
        [
          { x: 0.77, y: 0.22 },
          { x: 0.83, y: 0.29 },
          { x: 0.89, y: 0.25 },
          { x: 0.85, y: 0.37 },
        ],
        [
          { x: 0.13, y: 0.67 },
          { x: 0.19, y: 0.73 },
          { x: 0.24, y: 0.69 },
          { x: 0.21, y: 0.8 },
        ],
        [
          { x: 0.78, y: 0.65 },
          { x: 0.84, y: 0.71 },
          { x: 0.9, y: 0.67 },
          { x: 0.86, y: 0.79 },
        ],
      ];
    },

    getActiveMoteCount(settingValue) {
      if (settingValue === 'off') return 0;
      if (settingValue === 'low') return 18;
      return this.goldenMotes.length;
    },

    update(dt, state) {
      this.elapsed += dt;
      const settings = state.settings || DEFAULT_SETTINGS;
      const motionFactor =
        state.mode === GAME_STATES.PAUSED || settings.motion === 'still'
          ? 0
          : settings.motion === 'serene'
            ? 0.45
            : 1;

      const targetPx = InputManager.pointer.active ? InputManager.pointer.nx * 10 : 0;
      const targetPy = InputManager.pointer.active ? InputManager.pointer.ny * 10 : 0;
      const smooth = Math.min(1, dt * 4.5);
      this.parallaxX = MathUtils.lerp(this.parallaxX, targetPx, smooth);
      this.parallaxY = MathUtils.lerp(this.parallaxY, targetPy, smooth);

      const activeMoteLimit = this.getActiveMoteCount(settings.particles);
      for (let i = 0; i < activeMoteLimit; i++) {
        const m = this.goldenMotes[i];
        m.y -= m.riseSpeed * dt * (0.6 + 0.4 * motionFactor);
        if (m.y < -0.04) {
          m.y = 1.04;
          m.x = MathUtils.seededRandom(this.elapsed * 3 + i) % 1;
        }
      }
    },

    backdropCache: null,
    backdropKey: '',

    getCachedBackdrop(width, height, focusX, focusY, focusRadius, activeTheme) {
      const themeId = activeTheme ? activeTheme.id : 'default';
      const key = `${width}x${height}:${Math.round(focusX)}:${Math.round(focusY)}:${Math.round(focusRadius)}:${themeId}`;
      if (this.backdropCache && this.backdropKey === key) {
        return this.backdropCache;
      }

      if (!this.backdropCache) {
        this.backdropCache = document.createElement('canvas');
      }
      this.backdropCache.width = width;
      this.backdropCache.height = height;
      const bctx = this.backdropCache.getContext('2d', { alpha: false });
      if (!bctx) return null;

      DrawUtils.drawRadialBackdrop(
        bctx,
        width,
        height,
        focusX,
        focusY,
        focusRadius,
        activeTheme ? activeTheme.skyStops : null
      );

      if (activeTheme && activeTheme.accentGlow) {
        const span = Math.max(width, height);
        const g1 = bctx.createRadialGradient(
          width * 0.18,
          height * 0.24,
          10,
          width * 0.18,
          height * 0.24,
          span * 0.45
        );
        g1.addColorStop(0, activeTheme.accentGlow);
        g1.addColorStop(1, 'rgba(15, 23, 42, 0)');
        bctx.fillStyle = g1;
        bctx.fillRect(0, 0, width, height);

        if (activeTheme.secondaryGlow) {
          const g2 = bctx.createRadialGradient(
            width * 0.84,
            height * 0.78,
            10,
            width * 0.84,
            height * 0.78,
            span * 0.42
          );
          g2.addColorStop(0, activeTheme.secondaryGlow);
          g2.addColorStop(1, 'rgba(15, 23, 42, 0)');
          bctx.fillStyle = g2;
          bctx.fillRect(0, 0, width, height);
        }
      }

      // Subtle outer celestial arcs
      bctx.save();
      bctx.strokeStyle = 'rgba(212, 175, 55, 0.08)';
      bctx.lineWidth = 1;
      const maxSpan = Math.max(width, height);
      const radii = [maxSpan * 0.24, maxSpan * 0.38, maxSpan * 0.54];
      for (let i = 0; i < radii.length; i++) {
        bctx.beginPath();
        bctx.setLineDash(i === 1 ? [6, 8] : []);
        bctx.arc(focusX, focusY, radii[i], 0, MathUtils.TAU);
        bctx.stroke();
      }
      bctx.restore();

      this.backdropKey = key;
      return this.backdropCache;
    },

    renderBackdropAndStars(ctx, viewport, state, focusX, focusY, focusRadius) {
      const { width, height } = viewport;
      const settings = state.settings || DEFAULT_SETTINGS;
      const activeTheme =
        state && state.mode !== GAME_STATES.TITLE && typeof LevelManager !== 'undefined'
          ? LevelManager.getCurrentLevel()?.theme
          : null;

      const cached = this.getCachedBackdrop(
        width,
        height,
        focusX,
        focusY,
        focusRadius,
        activeTheme
      );
      if (cached) {
        ctx.drawImage(cached, 0, 0);
      } else {
        DrawUtils.drawRadialBackdrop(
          ctx,
          width,
          height,
          focusX,
          focusY,
          focusRadius,
          activeTheme ? activeTheme.skyStops : null
        );
      }

      // Animated orbital rings, zodiac wheel & shattered fissures over cached sky
      if (activeTheme) {
        ctx.save();
        const span = Math.max(width, height);

        if (activeTheme.orbitRings) {
          ctx.save();
          ctx.translate(focusX, focusY);
          const tilts = [-0.42, 0.34];
          for (let i = 0; i < tilts.length; i++) {
            ctx.save();
            ctx.rotate(tilts[i] + Math.sin(this.elapsed * 0.08 + i) * 0.03);
            ctx.strokeStyle = i === 0 ? 'rgba(147, 197, 253, 0.16)' : 'rgba(242, 212, 121, 0.14)';
            ctx.lineWidth = 1.15;
            ctx.setLineDash([7, 9]);
            ctx.beginPath();
            ctx.ellipse(0, 0, span * (0.44 + i * 0.11), span * (0.19 + i * 0.05), 0, 0, MathUtils.TAU);
            ctx.stroke();

            // Orbiting astral sentinel node
            const nodeA = this.elapsed * (0.16 - i * 0.05) + i * 2.1;
            const nx = Math.cos(nodeA) * span * (0.44 + i * 0.11);
            const ny = Math.sin(nodeA) * span * (0.19 + i * 0.05);
            ctx.setLineDash([]);
            DrawUtils.drawCircle(ctx, nx, ny, 2.6, {
              fill: i === 0 ? PALETTE.portalCyan : PALETTE.goldBright,
            });
            ctx.restore();
          }
          ctx.restore();
        }

        if (activeTheme.zodiacWheel) {
          ctx.save();
          ctx.translate(focusX, focusY);
          ctx.rotate(this.elapsed * 0.018);
          const wheelR = Math.max(focusRadius * 1.62, Math.min(width, height) * 0.43);
          const innerZodiacR = wheelR * 0.84;

          ctx.strokeStyle = 'rgba(212, 175, 55, 0.2)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(0, 0, wheelR, 0, MathUtils.TAU);
          ctx.stroke();

          ctx.strokeStyle = 'rgba(192, 132, 252, 0.16)';
          ctx.setLineDash([4, 6]);
          ctx.beginPath();
          ctx.arc(0, 0, innerZodiacR, 0, MathUtils.TAU);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = '600 10px "Palatino Linotype", "Book Antiqua", Georgia, serif';
          for (let h = 0; h < 12; h++) {
            const angle = (h / 12) * MathUtils.TAU - Math.PI / 2;
            const p0 = MathUtils.polarToCartesian(0, 0, innerZodiacR, angle);
            const p1 = MathUtils.polarToCartesian(0, 0, wheelR, angle);
            ctx.strokeStyle = 'rgba(212, 175, 55, 0.16)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();

            const midA = angle + MathUtils.TAU / 24;
            const labelPos = MathUtils.polarToCartesian(0, 0, (innerZodiacR + wheelR) * 0.5, midA);
            ctx.fillStyle = h % 2 === 0 ? 'rgba(242, 212, 121, 0.34)' : 'rgba(216, 180, 254, 0.28)';
            ctx.fillText(ROMAN_NUMERALS[h], labelPos.x, labelPos.y);
          }
          ctx.restore();
        }

        if (activeTheme.shattered) {
          ctx.save();
          ctx.translate(focusX, focusY);
          const riftPulse = 0.55 + 0.45 * Math.sin(this.elapsed * 2.4);

          // Luminous shattered celestial fault-lines radiating across the heavens
          for (let f = 0; f < 7; f++) {
            const baseA = (f / 7) * MathUtils.TAU + 0.22;
            const p1 = MathUtils.polarToCartesian(0, 0, span * 0.18, baseA);
            const p2 = MathUtils.polarToCartesian(0, 0, span * 0.36, baseA + 0.08 * (f % 2 ? 1 : -1));
            const p3 = MathUtils.polarToCartesian(0, 0, span * 0.62, baseA - 0.05 * (f % 2 ? 1 : -1));

            ctx.strokeStyle =
              f % 2 === 0
                ? `rgba(244, 114, 182, ${(0.18 + 0.16 * riftPulse).toFixed(3)})`
                : `rgba(56, 189, 248, ${(0.2 + 0.18 * riftPulse).toFixed(3)})`;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.lineTo(p3.x, p3.y);
            ctx.stroke();

            DrawUtils.drawStarSparkle(
              ctx,
              p2.x,
              p2.y,
              2.8,
              0.45 + 0.4 * riftPulse,
              f % 2 === 0 ? PALETTE.portalCyan : PALETTE.goldBright
            );
          }

          // Dramatic drifting meteor streaks across the shattered sky
          for (let m = 0; m < 4; m++) {
            const cycle = ((this.elapsed * (0.28 + m * 0.06) + m * 0.27) % 1);
            const fade = Math.sin(cycle * Math.PI);
            const startX = -span * 0.48 + cycle * span * 0.96;
            const startY = (-0.34 + m * 0.21) * height + cycle * span * 0.18;
            ctx.strokeStyle = `rgba(242, 212, 121, ${(fade * 0.65).toFixed(3)})`;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(startX, startY);
            ctx.lineTo(startX - 38, startY - 11);
            ctx.stroke();
          }
          ctx.restore();
        }
        ctx.restore();
      }

      // Animated stars
      const rich = settings.stars !== 'soft';
      ctx.save();
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        const depth = (s.layer + 1) * 0.35;
        const sx = s.nx * width + this.parallaxX * depth;
        const sy = s.ny * height + this.parallaxY * depth;
        const wave = 0.5 + 0.5 * Math.sin(this.elapsed * s.speed + s.phase);
        const alpha = rich ? 0.22 + 0.65 * wave : 0.16 + 0.35 * wave;

        if (s.sparkle && rich) {
          DrawUtils.drawStarSparkle(ctx, sx, sy, s.size * 1.35, alpha * 0.9, s.tint);
        } else {
          ctx.globalAlpha = alpha;
          ctx.fillStyle = s.tint;
          ctx.beginPath();
          ctx.arc(sx, sy, s.size, 0, MathUtils.TAU);
          ctx.fill();
        }
      }
      ctx.restore();

      // Flanking sky constellations on wide screens
      if (width >= 680) {
        ctx.save();
        const pulse = 0.12 + 0.06 * Math.sin(this.elapsed * 0.6);
        ctx.strokeStyle = `rgba(212, 175, 55, ${pulse.toFixed(3)})`;
        ctx.fillStyle = 'rgba(250, 246, 237, 0.45)';
        ctx.lineWidth = 0.9;

        for (let c = 0; c < this.constellations.length; c++) {
          const nodes = this.constellations[c];
          ctx.beginPath();
          for (let n = 0; n < nodes.length; n++) {
            const px = nodes[n].x * width + this.parallaxX * 0.4;
            const py = nodes[n].y * height + this.parallaxY * 0.4;
            if (n === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();

          for (let n = 0; n < nodes.length; n++) {
            const px = nodes[n].x * width + this.parallaxX * 0.4;
            const py = nodes[n].y * height + this.parallaxY * 0.4;
            ctx.beginPath();
            ctx.arc(px, py, 1.8, 0, MathUtils.TAU);
            ctx.fill();
          }
        }
        ctx.restore();
      }
    },

    renderMotes(ctx, viewport, state) {
      const settings = state.settings || DEFAULT_SETTINGS;
      const count = this.getActiveMoteCount(settings.particles);
      if (count === 0) return;

      const sprite = this.getGlowSprite('gold');
      const { width, height } = viewport;
      ctx.save();
      for (let i = 0; i < count; i++) {
        const m = this.goldenMotes[i];
        const sway = Math.sin(this.elapsed * m.swayFreq + m.phase) * m.swayAmp;
        const mx = (m.x + sway) * width + this.parallaxX * 0.55;
        const my = m.y * height + this.parallaxY * 0.55;
        const flicker = 0.65 + 0.35 * Math.sin(this.elapsed * 2.1 + m.phase);
        const r = m.radius * 3.8;

        ctx.globalAlpha = m.alpha * flicker;
        if (sprite) {
          ctx.drawImage(sprite, mx - r, my - r, r * 2, r * 2);
        } else {
          ctx.fillStyle = PALETTE.goldBright;
          ctx.beginPath();
          ctx.arc(mx, my, m.radius, 0, MathUtils.TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    },

    glowSprites: null,

    getGlowSprite(tone = 'gold') {
      if (!this.glowSprites) {
        this.glowSprites = {};
        const defs = {
          gold: ['rgba(250, 246, 237, 0.96)', 'rgba(242, 212, 121, 0.65)', 'rgba(212, 175, 55, 0)'],
          cyan: ['rgba(250, 246, 237, 0.96)', 'rgba(147, 197, 253, 0.68)', 'rgba(56, 189, 248, 0)'],
          violet: ['rgba(250, 246, 237, 0.95)', 'rgba(216, 180, 254, 0.64)', 'rgba(139, 92, 246, 0)'],
        };
        for (const key in defs) {
          const canvas = document.createElement('canvas');
          canvas.width = 32;
          canvas.height = 32;
          const gctx = canvas.getContext('2d');
          const grad = gctx.createRadialGradient(16, 16, 0, 16, 16, 16);
          grad.addColorStop(0, defs[key][0]);
          grad.addColorStop(0.35, defs[key][1]);
          grad.addColorStop(1, defs[key][2]);
          gctx.fillStyle = grad;
          gctx.fillRect(0, 0, 32, 32);
          this.glowSprites[key] = canvas;
        }
      }
      return this.glowSprites[tone] || this.glowSprites.gold;
    },
  };

  /* =========================================================================
     7b. Pooled Glowing Interaction Particle System (Zero-GC Ring Buffer)
     ========================================================================= */
  const FXParticles = {
    MAX_SLOTS: 72,
    pool: [],
    cursor: 0,

    init() {
      this.pool = [];
      for (let i = 0; i < this.MAX_SLOTS; i++) {
        this.pool.push({
          active: false,
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          life: 0,
          maxLife: 1,
          size: 4,
          tone: 'gold',
        });
      }
      this.cursor = 0;
    },

    reset() {
      for (let i = 0; i < this.pool.length; i++) {
        this.pool[i].active = false;
      }
    },

    spawnBurst(x, y, count = 8, tone = 'gold', speed = 56, size = 5.5) {
      const settings = GameApp && GameApp.state ? GameApp.state.settings : DEFAULT_SETTINGS;
      if (settings.particles === 'off') return;
      if (this.pool.length === 0) this.init();

      const scaledCount = settings.particles === 'low' ? Math.max(2, Math.floor(count * 0.5)) : count;
      for (let i = 0; i < scaledCount; i++) {
        const slot = this.pool[this.cursor];
        this.cursor = (this.cursor + 1) % this.MAX_SLOTS;

        const angle = (i / scaledCount) * MathUtils.TAU + Math.random() * 0.45;
        const v = speed * (0.45 + Math.random() * 0.75);
        slot.active = true;
        slot.x = x;
        slot.y = y;
        slot.vx = Math.cos(angle) * v;
        slot.vy = Math.sin(angle) * v;
        slot.maxLife = 0.42 + Math.random() * 0.42;
        slot.life = slot.maxLife;
        slot.size = size * (0.75 + Math.random() * 0.65);
        slot.tone = tone;
      }
    },

    update(dt, state) {
      const settings = state && state.settings ? state.settings : DEFAULT_SETTINGS;
      if (settings.particles === 'off') {
        this.reset();
        return;
      }
      const drag = Math.exp(-3.4 * dt);
      for (let i = 0; i < this.pool.length; i++) {
        const p = this.pool[i];
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= drag;
        p.vy *= drag;
      }
    },

    render(ctx, state) {
      const settings = state && state.settings ? state.settings : DEFAULT_SETTINGS;
      if (settings.particles === 'off') return;

      ctx.save();
      for (let i = 0; i < this.pool.length; i++) {
        const p = this.pool[i];
        if (!p.active) continue;
        const alpha = MathUtils.clamp(p.life / p.maxLife, 0, 1);
        const sprite = CosmosLayer.getGlowSprite(p.tone);
        const r = p.size * (0.65 + 0.55 * alpha);
        ctx.globalAlpha = alpha * 0.92;
        if (sprite) {
          ctx.drawImage(sprite, p.x - r, p.y - r, r * 2, r * 2);
        } else {
          ctx.fillStyle = PALETTE.goldBright;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r * 0.45, 0, MathUtils.TAU);
          ctx.fill();
        }
      }
      ctx.restore();
    },
  };

  /* =========================================================================
     8. Phase 1: Main Menu Observatory Scene (Title State)
     ========================================================================= */
  const CelestialObservatoryScene = PhaseRegistry.register({
    id: 'phase-1-celestial-menu',
    chartStars: [],
    outerAngle: 0,
    reteAngle: 0.45,
    alidadeAngle: -0.65,
    astrolabePose: { x: 0, y: 0, r: 0, initialized: false },

    init() {
      this.chartStars = this.createChartStars();
    },

    createChartStars() {
      const pts = [];
      for (let i = 0; i < 18; i++) {
        const angle = (i / 18) * MathUtils.TAU + MathUtils.seededRandom(i + 40) * 0.22;
        const dist = 0.26 + MathUtils.seededRandom(i + 80) * 0.48;
        pts.push({ angle, dist, size: i % 3 === 0 ? 2.6 : 1.7 });
      }
      return pts;
    },

    update(dt, state, viewport) {
      if (state.mode !== GAME_STATES.TITLE && state.mode !== GAME_STATES.BOOT) return;

      const settings = state.settings || DEFAULT_SETTINGS;
      const motionFactor =
        settings.motion === 'still' ? 0 : settings.motion === 'serene' ? 0.45 : 1;
      const pace = CONFIG.baseRingRotationSpeed * motionFactor;

      this.outerAngle = (this.outerAngle + pace * dt) % MathUtils.TAU;
      this.reteAngle = (this.reteAngle - pace * 1.35 * dt) % MathUtils.TAU;
      this.alidadeAngle = (this.alidadeAngle + pace * 0.55 * dt) % MathUtils.TAU;

      const target = viewport.stageRect || {
        cx: viewport.centerX,
        cy: viewport.centerY,
        radius: viewport.planisphereRadius,
      };

      if (!this.astrolabePose.initialized) {
        this.astrolabePose.x = target.cx;
        this.astrolabePose.y = target.cy;
        this.astrolabePose.r = target.radius;
        this.astrolabePose.initialized = true;
      } else {
        const poseLerp = Math.min(1, dt * 8);
        this.astrolabePose.x = MathUtils.lerp(this.astrolabePose.x, target.cx, poseLerp);
        this.astrolabePose.y = MathUtils.lerp(this.astrolabePose.y, target.cy, poseLerp);
        this.astrolabePose.r = MathUtils.lerp(this.astrolabePose.r, target.radius, poseLerp);
      }
    },

    render(ctx, viewport, state) {
      if (state.mode !== GAME_STATES.TITLE && state.mode !== GAME_STATES.BOOT) return;

      const { x: ax, y: ay, r: ar } = this.astrolabePose;
      CosmosLayer.renderBackdropAndStars(ctx, viewport, state, ax, ay, ar);
      this.renderAstrolabe(ctx, ax, ay, ar);
      CosmosLayer.renderMotes(ctx, viewport, state);
    },

    renderAstrolabe(ctx, cx, cy, radius) {
      if (radius <= 12) return;

      ctx.save();

      const aura = ctx.createRadialGradient(cx, cy, radius * 0.4, cx, cy, radius * 1.45);
      aura.addColorStop(0, 'rgba(212, 175, 55, 0.22)');
      aura.addColorStop(0.6, 'rgba(28, 37, 65, 0.14)');
      aura.addColorStop(1, 'rgba(11, 19, 43, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.45, 0, MathUtils.TAU);
      ctx.fill();

      const throneY = cy - radius * 1.11;
      DrawUtils.drawCircle(ctx, cx, throneY, radius * 0.085, {
        stroke: PALETTE.gold,
        lineWidth: 2,
      });
      DrawUtils.drawCircle(ctx, cx, throneY + radius * 0.06, radius * 0.032, {
        fill: PALETTE.goldBright,
        stroke: PALETTE.navyDeep,
        lineWidth: 1.2,
      });

      DrawUtils.drawCircle(ctx, cx, cy, radius * 1.14, {
        stroke: 'rgba(212, 175, 55, 0.26)',
        lineWidth: 1,
        dash: [4, 6],
      });

      const brassGrad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
      brassGrad.addColorStop(0, PALETTE.goldBright);
      brassGrad.addColorStop(0.35, PALETTE.gold);
      brassGrad.addColorStop(0.7, PALETTE.goldAntique);
      brassGrad.addColorStop(1, PALETTE.goldBright);

      DrawUtils.drawCircle(ctx, cx, cy, radius * 1.03, {
        fill: brassGrad,
        stroke: PALETTE.goldDeep,
        lineWidth: 1.6,
      });

      DrawUtils.drawCircle(ctx, cx, cy, radius * 0.96, {
        fill: PALETTE.navyDeep,
        stroke: PALETTE.gold,
        lineWidth: 1.2,
      });

      this.renderRomanChapterRing(ctx, cx, cy, radius * 0.895, this.outerAngle * 0.25);

      const tympanR = radius * 0.82;
      const parchmentPattern = ParchmentTexture.getPattern(ctx);
      DrawUtils.drawCircle(ctx, cx, cy, tympanR, {
        fill: parchmentPattern || PALETTE.parchmentLight,
      });

      const vignette = ctx.createRadialGradient(cx, cy, tympanR * 0.15, cx, cy, tympanR);
      vignette.addColorStop(0, 'rgba(250, 246, 237, 0.45)');
      vignette.addColorStop(0.68, 'rgba(220, 201, 163, 0.12)');
      vignette.addColorStop(1, 'rgba(130, 96, 44, 0.34)');
      DrawUtils.drawCircle(ctx, cx, cy, tympanR, {
        fill: vignette,
        stroke: PALETTE.goldAntique,
        lineWidth: 1.6,
      });

      this.renderTympanEngravings(ctx, cx, cy, tympanR);

      DrawUtils.drawRingTicks(ctx, cx, cy, tympanR * 0.985, 72, radius * 0.025, {
        stroke: 'rgba(36, 27, 19, 0.65)',
        lineWidth: 0.9,
        majorEvery: 6,
        majorLength: radius * 0.048,
        rotation: this.outerAngle,
      });

      this.renderBrassRete(ctx, cx, cy, tympanR, this.reteAngle);
      this.renderAlidade(ctx, cx, cy, radius * 0.8, this.alidadeAngle);

      DrawUtils.drawCompassRose(
        ctx,
        cx,
        cy,
        radius * 0.24,
        radius * 0.082,
        8,
        this.outerAngle * 0.5
      );
      DrawUtils.drawCircle(ctx, cx, cy, Math.max(4.5, radius * 0.042), {
        fill: PALETTE.navyDeep,
        stroke: PALETTE.goldBright,
        lineWidth: 1.8,
      });

      ctx.restore();
    },

    renderRomanChapterRing(ctx, cx, cy, textRadius, rotation) {
      ctx.save();
      const fontSize = Math.max(8, Math.round(textRadius * 0.085));
      ctx.font = `600 ${fontSize}px "Palatino Linotype", "Book Antiqua", Georgia, serif`;
      ctx.fillStyle = PALETTE.ivoryMuted;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < 12; i++) {
        const angle = rotation + (i / 12) * MathUtils.TAU - Math.PI / 2;
        const pos = MathUtils.polarToCartesian(cx, cy, textRadius, angle);
        ctx.save();
        ctx.translate(pos.x, pos.y);
        ctx.rotate(angle + Math.PI / 2);
        ctx.fillText(ROMAN_NUMERALS[i], 0, 0);
        ctx.restore();
      }
      ctx.restore();
    },

    renderTympanEngravings(ctx, cx, cy, tympanR) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, tympanR - 1, 0, MathUtils.TAU);
      ctx.clip();

      DrawUtils.drawCircle(ctx, cx, cy, tympanR * 0.72, {
        stroke: 'rgba(36, 27, 19, 0.25)',
        lineWidth: 1,
      });
      DrawUtils.drawCircle(ctx, cx, cy, tympanR * 0.46, {
        stroke: 'rgba(154, 118, 28, 0.42)',
        lineWidth: 1,
        dash: [4, 4],
      });

      ctx.strokeStyle = 'rgba(154, 118, 28, 0.48)';
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      for (let i = 0; i < this.chartStars.length; i++) {
        const cs = this.chartStars[i];
        const pos = MathUtils.polarToCartesian(
          cx,
          cy,
          cs.dist * tympanR,
          cs.angle + this.outerAngle * 0.4
        );
        if (i % 3 === 0) ctx.moveTo(pos.x, pos.y);
        else ctx.lineTo(pos.x, pos.y);
      }
      ctx.stroke();

      for (let i = 0; i < this.chartStars.length; i++) {
        const cs = this.chartStars[i];
        const pos = MathUtils.polarToCartesian(
          cx,
          cy,
          cs.dist * tympanR,
          cs.angle + this.outerAngle * 0.4
        );
        DrawUtils.drawCircle(ctx, pos.x, pos.y, cs.size, {
          fill: i % 3 === 0 ? PALETTE.navyDeep : PALETTE.goldAntique,
          stroke: PALETTE.ivory,
          lineWidth: 0.6,
        });
      }
      ctx.restore();
    },

    renderBrassRete(ctx, cx, cy, tympanR, angle) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);

      const ecY = -tympanR * 0.14;
      const ecR = tympanR * 0.56;
      DrawUtils.drawCircle(ctx, 0, ecY, ecR, {
        stroke: PALETTE.gold,
        lineWidth: Math.max(2.2, tympanR * 0.036),
      });
      DrawUtils.drawCircle(ctx, 0, ecY, ecR - tympanR * 0.018, {
        stroke: PALETTE.goldBright,
        lineWidth: 0.9,
      });

      ctx.strokeStyle = PALETTE.goldAntique;
      ctx.fillStyle = PALETTE.goldBright;
      ctx.lineWidth = 1.4;

      const pointerAngles = [0.25, 1.35, 2.35, 3.65, 4.85, 5.75];
      for (let i = 0; i < pointerAngles.length; i++) {
        const pa = pointerAngles[i];
        const base = MathUtils.polarToCartesian(0, ecY, ecR, pa);
        const tip = MathUtils.polarToCartesian(0, ecY, ecR * (i % 2 === 0 ? 1.24 : 0.72), pa + 0.12);

        ctx.beginPath();
        ctx.moveTo(base.x, base.y);
        ctx.quadraticCurveTo((base.x + tip.x) * 0.5 + 6, (base.y + tip.y) * 0.5 - 6, tip.x, tip.y);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(tip.x, tip.y, 2.3, 0, MathUtils.TAU);
        ctx.fill();
      }

      ctx.restore();
    },

    renderAlidade(ctx, cx, cy, spanR, angle) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);

      ctx.strokeStyle = 'rgba(212, 175, 55, 0.72)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-spanR, 0);
      ctx.lineTo(spanR, 0);
      ctx.stroke();

      DrawUtils.drawCircle(ctx, spanR * 0.88, 0, Math.max(3.5, spanR * 0.032), {
        fill: PALETTE.goldBright,
        stroke: PALETTE.navyDeep,
        lineWidth: 1,
      });

      const moonX = -spanR * 0.88;
      const moonR = Math.max(4, spanR * 0.038);
      ctx.fillStyle = PALETTE.ivory;
      ctx.beginPath();
      ctx.arc(moonX, 0, moonR, 0, MathUtils.TAU);
      ctx.fill();
      ctx.fillStyle = PALETTE.navyDeep;
      ctx.beginPath();
      ctx.arc(moonX + moonR * 0.42, -moonR * 0.12, moonR * 0.82, 0, MathUtils.TAU);
      ctx.fill();

      ctx.restore();
    },
  });

  /* =========================================================================
     9. Reusable Star-Wheel Renderer & Interactive Star-Wheel Mechanism
     ========================================================================= */
  const StarWheelRenderer = {
    GLYPH_SEQUENCE: ['sun', 'crescent', 'star8', 'planet', 'comet', 'equinox'],

    CONSTELLATION_SECTORS: [
      {
        angleOffset: 0.12,
        nodes: [
          { da: -0.34, dr: -0.22, major: true },
          { da: -0.14, dr: 0.16 },
          { da: 0.08, dr: -0.08 },
          { da: 0.28, dr: 0.2, major: true },
          { da: 0.42, dr: -0.18 },
        ],
      },
      {
        angleOffset: MathUtils.TAU / 3 + 0.15,
        nodes: [
          { da: -0.32, dr: 0.12 },
          { da: -0.05, dr: -0.24, major: true },
          { da: 0.22, dr: 0.08 },
          { da: 0.36, dr: -0.2 },
          { da: -0.05, dr: -0.24 },
        ],
      },
      {
        angleOffset: (MathUtils.TAU * 2) / 3 + 0.18,
        nodes: [
          { da: -0.36, dr: -0.1 },
          { da: -0.16, dr: 0.22 },
          { da: 0.06, dr: 0.24, major: true },
          { da: 0.26, dr: 0.12 },
          { da: 0.38, dr: -0.16 },
        ],
      },
    ],

    /**
     * Reusable annular ring band drawer using even-odd fill.
     */
    drawRingAnnulus(ctx, cx, cy, innerR, outerR, options = {}) {
      if (outerR <= innerR || innerR < 0) return;

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, outerR, 0, MathUtils.TAU, false);
      ctx.arc(cx, cy, innerR, 0, MathUtils.TAU, true);

      if (options.fill) {
        ctx.fillStyle = options.fill;
        ctx.fill('evenodd');
      }

      if (options.highlightAlpha > 0) {
        ctx.strokeStyle = `rgba(242, 212, 121, ${options.highlightAlpha.toFixed(3)})`;
        ctx.lineWidth = options.highlightWidth || 3;
        ctx.beginPath();
        ctx.arc(cx, cy, outerR - 1, 0, MathUtils.TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, innerR + 1, 0, MathUtils.TAU);
        ctx.stroke();
      }

      if (options.stroke) {
        ctx.strokeStyle = options.stroke;
        ctx.lineWidth = options.lineWidth || 1.2;
        ctx.beginPath();
        ctx.arc(cx, cy, outerR, 0, MathUtils.TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, innerR, 0, MathUtils.TAU);
        ctx.stroke();
      }
      ctx.restore();
    },

    /**
     * Reusable vector celestial symbol renderer.
     */
    drawCelestialGlyph(ctx, x, y, size, type, rotation = 0, color = PALETTE.goldBright) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rotation);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = Math.max(1, size * 0.14);

      if (type === 'sun') {
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.42, 0, MathUtils.TAU);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.14, 0, MathUtils.TAU);
        ctx.fill();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * MathUtils.TAU;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * size * 0.58, Math.sin(a) * size * 0.58);
          ctx.lineTo(Math.cos(a) * size * 0.88, Math.sin(a) * size * 0.88);
          ctx.stroke();
        }
      } else if (type === 'crescent') {
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.68, -Math.PI * 0.45, Math.PI * 0.45, true);
        ctx.arc(size * 0.28, 0, size * 0.56, Math.PI * 0.36, -Math.PI * 0.36, false);
        ctx.closePath();
        ctx.fill();
      } else if (type === 'star8') {
        ctx.beginPath();
        for (let i = 0; i < 16; i++) {
          const r = i % 2 === 0 ? size * 0.86 : size * 0.28;
          const a = (i / 16) * MathUtils.TAU;
          const px = Math.cos(a) * r;
          const py = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      } else if (type === 'planet') {
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.38, 0, MathUtils.TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(0, 0, size * 0.86, size * 0.26, -0.45, 0, MathUtils.TAU);
        ctx.stroke();
      } else if (type === 'comet') {
        ctx.beginPath();
        ctx.arc(-size * 0.24, -size * 0.12, size * 0.24, 0, MathUtils.TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-size * 0.08, -size * 0.22);
        ctx.quadraticCurveTo(size * 0.35, -size * 0.1, size * 0.72, size * 0.35);
        ctx.moveTo(-size * 0.14, 0);
        ctx.quadraticCurveTo(size * 0.24, size * 0.22, size * 0.55, size * 0.56);
        ctx.stroke();
      } else {
        // 'equinox'
        ctx.beginPath();
        ctx.moveTo(0, -size * 0.76);
        ctx.lineTo(size * 0.52, 0);
        ctx.lineTo(0, size * 0.76);
        ctx.lineTo(-size * 0.52, 0);
        ctx.closePath();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, size * 0.16, 0, MathUtils.TAU);
        ctx.fill();
      }

      ctx.restore();
    },

    /**
     * Reusable radial divider spokes and jewel studs.
     */
    drawSectorDividers(ctx, cx, cy, innerR, outerR, count, rotation, options = {}) {
      ctx.save();
      ctx.strokeStyle = options.stroke || 'rgba(212, 175, 55, 0.45)';
      ctx.lineWidth = options.lineWidth || 1;

      for (let i = 0; i < count; i++) {
        const angle = rotation + (i / count) * MathUtils.TAU;
        const p1 = MathUtils.polarToCartesian(cx, cy, innerR, angle);
        const p2 = MathUtils.polarToCartesian(cx, cy, outerR, angle);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        if (options.studColor) {
          const mid = MathUtils.polarToCartesian(cx, cy, (innerR + outerR) * 0.5, angle);
          DrawUtils.drawCircle(ctx, mid.x, mid.y, options.studRadius || 1.8, {
            fill: options.studColor,
          });
        }
      }
      ctx.restore();
    },

    /**
     * Reusable constellation arc plotter for circular parchment rings.
     */
    drawConstellationRingPatterns(ctx, cx, cy, midR, bandHalfWidth, rotation) {
      ctx.save();
      for (let s = 0; s < this.CONSTELLATION_SECTORS.length; s++) {
        const sector = this.CONSTELLATION_SECTORS[s];
        const baseAngle = rotation + sector.angleOffset;
        const points = sector.nodes.map((node) => {
          const a = baseAngle + node.da;
          const r = midR + node.dr * bandHalfWidth * 1.45;
          const pt = MathUtils.polarToCartesian(cx, cy, r, a);
          return { x: pt.x, y: pt.y, major: Boolean(node.major) };
        });

        // Sepia-gold constellation connecting lines
        ctx.strokeStyle = 'rgba(108, 81, 18, 0.58)';
        ctx.lineWidth = 1.1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        for (let i = 0; i < points.length; i++) {
          if (i === 0) ctx.moveTo(points[i].x, points[i].y);
          else ctx.lineTo(points[i].x, points[i].y);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        // Ivory & gold stars
        for (let i = 0; i < points.length; i++) {
          const p = points[i];
          if (p.major) {
            DrawUtils.drawStarSparkle(ctx, p.x, p.y, 2.7, 0.92, PALETTE.navyDeep);
            DrawUtils.drawCircle(ctx, p.x, p.y, 2.5, {
              fill: PALETTE.goldBright,
              stroke: PALETTE.navyDeep,
              lineWidth: 0.9,
            });
          } else {
            DrawUtils.drawCircle(ctx, p.x, p.y, 2.1, {
              fill: PALETTE.ivory,
              stroke: PALETTE.goldAntique,
              lineWidth: 0.9,
            });
          }
        }
      }
      ctx.restore();
    },

    /**
     * Reusable star-beam prism emitter gem on the Star Wheel.
     */
    drawEmitterNode(ctx, cx, cy, ringR, angle) {
      const pos = MathUtils.polarToCartesian(cx, cy, ringR, angle);
      ctx.save();
      const glow = ctx.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, 10);
      glow.addColorStop(0, 'rgba(250, 246, 237, 0.95)');
      glow.addColorStop(0.45, 'rgba(242, 212, 121, 0.55)');
      glow.addColorStop(1, 'rgba(212, 175, 55, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 10, 0, MathUtils.TAU);
      ctx.fill();

      ctx.translate(pos.x, pos.y);
      ctx.rotate(angle);
      ctx.fillStyle = PALETTE.ivory;
      ctx.strokeStyle = PALETTE.goldBright;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(4.5, 0);
      ctx.lineTo(0, 3.2);
      ctx.lineTo(-4.5, 0);
      ctx.lineTo(0, -3.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    },

    /**
     * Reusable central rotating hub renderer.
     */
    drawRotatingHub(ctx, cx, cy, hubR, rotation, flags = {}) {
      const highlight = flags.selected ? 0.85 : flags.hovered ? 0.5 : 0;

      if (highlight > 0) {
        const halo = ctx.createRadialGradient(cx, cy, hubR * 0.4, cx, cy, hubR * 1.42);
        halo.addColorStop(0, `rgba(242, 212, 121, ${(highlight * 0.45).toFixed(3)})`);
        halo.addColorStop(1, 'rgba(242, 212, 121, 0)');
        DrawUtils.drawCircle(ctx, cx, cy, hubR * 1.42, { fill: halo });
      }

      // Gilded outer collar
      const collarGrad = ctx.createLinearGradient(cx - hubR, cy - hubR, cx + hubR, cy + hubR);
      collarGrad.addColorStop(0, PALETTE.goldBright);
      collarGrad.addColorStop(0.5, PALETTE.gold);
      collarGrad.addColorStop(1, PALETTE.goldAntique);

      DrawUtils.drawCircle(ctx, cx, cy, hubR, {
        fill: PALETTE.navyDeep,
        stroke: flags.selected || flags.hovered ? PALETTE.goldBright : collarGrad,
        lineWidth: flags.selected ? 2.8 : 2.2,
      });

      // Ivory chapter inlay inside hub
      DrawUtils.drawCircle(ctx, cx, cy, hubR * 0.78, {
        stroke: PALETTE.ivoryMuted,
        lineWidth: 1,
        dash: [2, 3],
      });

      // Rotating 8-point gold/ivory compass rose
      DrawUtils.drawCompassRose(ctx, cx, cy, hubR * 0.72, hubR * 0.25, 8, rotation);

      // Center ivory & gold boss
      DrawUtils.drawCircle(ctx, cx, cy, Math.max(4, hubR * 0.21), {
        fill: PALETTE.ivory,
        stroke: PALETTE.goldAntique,
        lineWidth: 1.5,
      });
      DrawUtils.drawCircle(ctx, cx, cy, Math.max(1.8, hubR * 0.08), {
        fill: PALETTE.navyDeep,
      });

      // Level 5 Grand Keystone Alignment indicator on Central Compass Hub
      const curLevel = typeof LevelManager !== 'undefined' ? LevelManager.getCurrentLevel() : null;
      if (curLevel && curLevel.requiresHubAlignment) {
        const targetAngle = curLevel.hubTargetAngle || 0;
        const aligned =
          !StarWheel.layers.hub.isSnapping &&
          Math.abs(MathUtils.wrapAngleDelta(rotation - targetAngle)) < 0.08;

        // Stationary keystone socket on outer hub bezel
        const socketPos = MathUtils.polarToCartesian(cx, cy, hubR, targetAngle - Math.PI / 2);
        DrawUtils.drawCircle(ctx, socketPos.x, socketPos.y, Math.max(3, hubR * 0.14), {
          fill: aligned ? PALETTE.portalCyan : '#111b36',
          stroke: aligned ? PALETTE.goldBright : PALETTE.gold,
          lineWidth: 1.4,
        });

        // Rotating keystone pointer tip on compass rose
        const tipPos = MathUtils.polarToCartesian(
          cx,
          cy,
          hubR * 0.84,
          rotation - Math.PI / 2
        );
        DrawUtils.drawCircle(ctx, tipPos.x, tipPos.y, Math.max(2.6, hubR * 0.12), {
          fill: aligned ? PALETTE.goldBright : PALETTE.portalCyan,
          stroke: PALETTE.navyDeep,
          lineWidth: 1,
        });
      }
    },

    render(ctx, cx, cy, radius, wheel, pulseWave = 0) {
      if (radius <= 20) return;

      const outerRimInner = radius * 0.93;
      const layerOuter = wheel.layers.outer;
      const layerMiddle = wheel.layers.middle;
      const layerInner = wheel.layers.inner;
      const layerHub = wheel.layers.hub;

      // 1. Fixed outer brass calibration rim
      const bezelGrad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
      bezelGrad.addColorStop(0, PALETTE.goldBright);
      bezelGrad.addColorStop(0.5, PALETTE.gold);
      bezelGrad.addColorStop(1, PALETTE.goldAntique);

      ctx.save();
      ctx.shadowColor = 'rgba(36, 27, 20, 0.36)';
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 5;
      DrawUtils.drawCircle(ctx, cx, cy, radius, { fill: PALETTE.navyDeep });
      ctx.restore();

      this.drawRingAnnulus(ctx, cx, cy, outerRimInner, radius, {
        fill: bezelGrad,
        stroke: PALETTE.goldDeep,
        lineWidth: 1.4,
      });
      DrawUtils.drawRingTicks(ctx, cx, cy, radius * 0.99, 72, radius * 0.028, {
        stroke: PALETTE.navyDeep,
        lineWidth: 0.95,
        majorEvery: 6,
        majorLength: radius * 0.052,
      });

      // 2. Layer 0 — Outer Zodiac & Celestial Symbol Ring (Dark Navy + Gold Glyphs)
      const outerR1 = radius * layerOuter.innerRatio;
      const outerR2 = radius * layerOuter.outerRatio;
      const outerGrad = ctx.createRadialGradient(cx, cy, outerR1, cx, cy, outerR2);
      outerGrad.addColorStop(0, PALETTE.navyMid);
      outerGrad.addColorStop(0.55, PALETTE.navyDeep);
      outerGrad.addColorStop(1, '#070d1f');

      const outerHighlight =
        wheel.selectedLayerId === 'outer'
          ? Math.max(0.85, layerOuter.snapFlash)
          : wheel.hoveredLayerId === 'outer'
            ? 0.48
            : layerOuter.snapFlash * 0.65;
      this.drawRingAnnulus(ctx, cx, cy, outerR1, outerR2, {
        fill: outerGrad,
        stroke: PALETTE.gold,
        lineWidth: 1.5,
        highlightAlpha: outerHighlight,
        highlightWidth: 2.8 + layerOuter.snapFlash * 1.4,
      });

      this.drawSectorDividers(ctx, cx, cy, outerR1, outerR2, 12, layerOuter.angle, {
        stroke: 'rgba(212, 175, 55, 0.32)',
        studColor: PALETTE.ivoryMuted,
        studRadius: 1.4,
      });

      const glyphRadius = (outerR1 + outerR2) * 0.5;
      const glyphSize = Math.max(5.5, (outerR2 - outerR1) * 0.34);
      for (let i = 0; i < 12; i++) {
        const angle = layerOuter.angle + ((i + 0.5) / 12) * MathUtils.TAU - Math.PI / 2;
        const pos = MathUtils.polarToCartesian(cx, cy, glyphRadius, angle);
        const glyphType = this.GLYPH_SEQUENCE[i % this.GLYPH_SEQUENCE.length];
        const color = i % 2 === 0 ? PALETTE.goldBright : PALETTE.ivory;
        this.drawCelestialGlyph(ctx, pos.x, pos.y, glyphSize, glyphType, angle + Math.PI / 2, color);
      }

      // 3. Layer 1 — Middle Constellation & Star-Chart Ring (Parchment + Ivory/Gold Stars)
      const midR1 = radius * layerMiddle.innerRatio;
      const midR2 = radius * layerMiddle.outerRatio;
      const parchmentPattern = ParchmentTexture.getPattern(ctx);
      const midHighlight =
        wheel.selectedLayerId === 'middle'
          ? Math.max(0.9, layerMiddle.snapFlash)
          : wheel.hoveredLayerId === 'middle'
            ? 0.55
            : layerMiddle.snapFlash * 0.65;

      this.drawRingAnnulus(ctx, cx, cy, midR1, midR2, {
        fill: parchmentPattern || PALETTE.parchmentLight,
        stroke: PALETTE.goldAntique,
        lineWidth: 1.6,
        highlightAlpha: midHighlight,
        highlightWidth: 3 + layerMiddle.snapFlash * 1.4,
      });

      // Subtle ivory sheen ring inside parchment band
      DrawUtils.drawCircle(ctx, cx, cy, (midR1 + midR2) * 0.5, {
        stroke: 'rgba(250, 246, 237, 0.55)',
        lineWidth: 1,
        dash: [4, 5],
      });
      DrawUtils.drawRingTicks(ctx, cx, cy, midR2 * 0.99, 36, radius * 0.02, {
        stroke: 'rgba(36, 27, 19, 0.55)',
        lineWidth: 0.9,
        majorEvery: 3,
        majorLength: radius * 0.038,
        rotation: layerMiddle.angle,
      });

      this.drawConstellationRingPatterns(
        ctx,
        cx,
        cy,
        (midR1 + midR2) * 0.5,
        (midR2 - midR1) * 0.5,
        layerMiddle.angle
      );

      // Emitter prism nodes feeding active Mirror Panels
      if (
        StarWheel.isLayerActive('outer') &&
        (MirrorPanels.isPanelActive('M2') || MirrorPanels.isPanelActive('M4'))
      ) {
        this.drawEmitterNode(ctx, cx, cy, glyphRadius, layerOuter.angle);
        this.drawEmitterNode(ctx, cx, cy, glyphRadius, layerOuter.angle + Math.PI);
      }
      if (StarWheel.isLayerActive('middle')) {
        this.drawEmitterNode(ctx, cx, cy, (midR1 + midR2) * 0.5, layerMiddle.angle - Math.PI / 6);
        const m3Panel = MirrorPanels.getById('M3');
        if (MirrorPanels.isPanelActive('M3') && m3Panel && m3Panel.sourceRing === 'middle') {
          this.drawEmitterNode(
            ctx,
            cx,
            cy,
            (midR1 + midR2) * 0.5,
            layerMiddle.angle + (5 * Math.PI) / 6
          );
        }
      }

      // 4. Layer 2 — Inner Planisphere Rete Ring (Ivory & Brushed Gold Filigree)
      const inR1 = radius * layerInner.innerRatio;
      const inR2 = radius * layerInner.outerRatio;
      const innerGrad = ctx.createRadialGradient(cx, cy, inR1, cx, cy, inR2);
      innerGrad.addColorStop(0, PALETTE.navySurface);
      innerGrad.addColorStop(0.55, PALETTE.navyMid);
      innerGrad.addColorStop(1, PALETTE.navyDeep);

      const innerHighlight =
        wheel.selectedLayerId === 'inner'
          ? Math.max(0.9, layerInner.snapFlash)
          : wheel.hoveredLayerId === 'inner'
            ? 0.52
            : layerInner.snapFlash * 0.65;
      this.drawRingAnnulus(ctx, cx, cy, inR1, inR2, {
        fill: innerGrad,
        stroke: PALETTE.gold,
        lineWidth: 1.5,
        highlightAlpha: innerHighlight,
        highlightWidth: 2.8 + layerInner.snapFlash * 1.4,
      });

      this.drawSectorDividers(ctx, cx, cy, inR1, inR2, 6, layerInner.angle, {
        stroke: PALETTE.goldBright,
        lineWidth: 1.25,
        studColor: PALETTE.ivory,
        studRadius: 2.1,
      });

      // Small gold pointers extending slightly toward the middle ring
      for (let p = 0; p < 6; p++) {
        const angle = layerInner.angle + (p / 6) * MathUtils.TAU - Math.PI / 2;
        const baseL = MathUtils.polarToCartesian(cx, cy, inR2 - 1, angle - 0.05);
        const baseR = MathUtils.polarToCartesian(cx, cy, inR2 - 1, angle + 0.05);
        const tip = MathUtils.polarToCartesian(cx, cy, inR2 + radius * 0.045, angle);

        ctx.save();
        ctx.fillStyle = p % 2 === 0 ? PALETTE.goldBright : PALETTE.ivory;
        ctx.strokeStyle = PALETTE.navyDeep;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(baseL.x, baseL.y);
        ctx.lineTo(tip.x, tip.y);
        ctx.lineTo(baseR.x, baseR.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      const m3InnerPanel = MirrorPanels.getById('M3');
      if (StarWheel.isLayerActive('inner') && MirrorPanels.isPanelActive('M3') && m3InnerPanel && m3InnerPanel.sourceRing === 'inner') {
        const innerEmitterR = (inR1 + inR2) * 0.5;
        this.drawEmitterNode(ctx, cx, cy, innerEmitterR, layerInner.angle - Math.PI / 6);
        this.drawEmitterNode(ctx, cx, cy, innerEmitterR, layerInner.angle + (5 * Math.PI) / 6);
      }

      // 5. Central Rotating Hub
      const hubR = radius * layerHub.outerRatio;
      this.drawRotatingHub(ctx, cx, cy, hubR, layerHub.angle, {
        selected: wheel.selectedLayerId === 'hub',
        hovered: wheel.hoveredLayerId === 'hub',
      });

      // 6. Subtle active-rotation motion arc feedback on dragged/snapping ring
      const activeLayer = wheel.layers[wheel.draggingLayerId || wheel.selectedLayerId];
      if (
        activeLayer &&
        activeLayer.id !== 'hub' &&
        (wheel.draggingLayerId || activeLayer.isSnapping || activeLayer.snapFlash > 0.05)
      ) {
        const midArcR = radius * ((activeLayer.innerRatio + activeLayer.outerRatio) * 0.5);
        const arcAlpha = wheel.draggingLayerId ? 0.42 : Math.max(0.25, activeLayer.snapFlash * 0.55);
        const arcCenter = activeLayer.angle - Math.PI * 0.5;
        ctx.save();
        ctx.strokeStyle = `rgba(242, 212, 121, ${arcAlpha.toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, midArcR, arcCenter - 0.35, arcCenter + 0.35);
        ctx.stroke();
        ctx.restore();
      }

      // 7. Stationary Top Index Pointer on Outer Calibration Rim (12 o'clock)
      const tipY = cy - outerRimInner + 2;
      const topY = cy - radius - 2;
      ctx.save();
      ctx.fillStyle = PALETTE.ivory;
      ctx.strokeStyle = PALETTE.navyDeep;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, tipY);
      ctx.lineTo(cx - radius * 0.038, topY);
      ctx.lineTo(cx + radius * 0.038, topY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // 8. Radial harmonic pulse when hub is activated or inspected
      if (pulseWave > 0) {
        const progress = 1 - pulseWave;
        const rippleR = MathUtils.lerp(hubR * 0.8, radius * 0.96, progress);
        ctx.save();
        ctx.globalAlpha = pulseWave * 0.78;
        DrawUtils.drawCircle(ctx, cx, cy, rippleR, {
          stroke: PALETTE.goldBright,
          lineWidth: 2.2,
        });
        ctx.restore();
      }
    },
  };

  const StarWheel = {
    layers: {
      outer: {
        id: 'outer',
        label: 'Outer Celestial Ring',
        innerRatio: 0.68,
        outerRatio: 0.93,
        steps: 12,
        snapStep: MathUtils.TAU / 12,
        angle: 0,
        targetAngle: 0,
        velocity: 0,
        isSnapping: false,
        snapFlash: 0,
      },
      middle: {
        id: 'middle',
        label: 'Constellation Ring',
        innerRatio: 0.4,
        outerRatio: 0.68,
        steps: 12,
        snapStep: MathUtils.TAU / 12,
        angle: MathUtils.TAU / 12,
        targetAngle: MathUtils.TAU / 12,
        velocity: 0,
        isSnapping: false,
        snapFlash: 0,
      },
      inner: {
        id: 'inner',
        label: 'Inner Planisphere Rete',
        innerRatio: 0.2,
        outerRatio: 0.4,
        steps: 6,
        snapStep: MathUtils.TAU / 6,
        angle: -MathUtils.TAU / 6,
        targetAngle: -MathUtils.TAU / 6,
        velocity: 0,
        isSnapping: false,
        snapFlash: 0,
      },
      hub: {
        id: 'hub',
        label: 'Central Compass Hub',
        innerRatio: 0,
        outerRatio: 0.2,
        steps: 8,
        snapStep: MathUtils.TAU / 8,
        angle: 0,
        targetAngle: 0,
        velocity: 0,
        isSnapping: false,
        snapFlash: 0,
      },
    },
    order: ['hub', 'inner', 'middle', 'outer'],
    activeLayerIds: ['outer', 'middle', 'inner'],
    hoveredLayerId: null,
    selectedLayerId: 'middle',
    draggingLayerId: null,
    wasSelectedBeforePress: false,
    lastPointerAngle: 0,
    dragStartX: 0,
    dragStartY: 0,
    dragMovedPx: 0,

    isLayerActive(id) {
      return id === 'hub' || this.activeLayerIds.indexOf(id) !== -1;
    },

    reset(startAngles = {}, activeIds = ['outer', 'middle', 'inner']) {
      this.activeLayerIds = Array.isArray(activeIds) && activeIds.length > 0
        ? [...activeIds]
        : ['outer', 'middle', 'inner'];
      const defaults = {
        outer: startAngles.outer !== undefined ? startAngles.outer : 0,
        middle: startAngles.middle !== undefined ? startAngles.middle : MathUtils.TAU / 12,
        inner: startAngles.inner !== undefined ? startAngles.inner : -MathUtils.TAU / 6,
        hub: startAngles.hub !== undefined ? startAngles.hub : 0,
      };
      for (let i = 0; i < this.order.length; i++) {
        const id = this.order[i];
        const layer = this.layers[id];
        layer.angle = defaults[id];
        layer.targetAngle = defaults[id];
        layer.velocity = 0;
        layer.isSnapping = false;
        layer.snapFlash = 0;
      }
      this.hoveredLayerId = null;
      this.selectedLayerId = this.activeLayerIds[0] || 'middle';
      this.draggingLayerId = null;
      this.wasSelectedBeforePress = false;
      this.dragMovedPx = 0;
    },

    hitTest(px, py, cx, cy, radius) {
      if (radius <= 0) return null;
      const dist = MathUtils.distance(px, py, cx, cy);
      const rNorm = dist / radius;
      if (rNorm > 0.93) return null;

      if (rNorm <= this.layers.hub.outerRatio) {
        return 'hub';
      }

      // Single-wheel levels map any ring touch directly to the active main wheel
      if (this.activeLayerIds.length === 1) {
        return this.activeLayerIds[0];
      }

      for (let i = 0; i < this.order.length; i++) {
        const layer = this.layers[this.order[i]];
        if (!this.isLayerActive(layer.id)) continue;
        if (rNorm >= layer.innerRatio && rNorm <= layer.outerRatio) {
          return layer.id;
        }
      }
      return null;
    },

    getPositionInfo(layerId = this.selectedLayerId) {
      const layer = this.layers[layerId];
      if (!layer) return null;

      const norm = MathUtils.normalizeAngle(layer.angle);
      const degrees = Math.round((norm * 180) / Math.PI) % 360;
      const rawStep = Math.round(layer.angle / layer.snapStep);
      const stepIndex = ((rawStep % layer.steps) + layer.steps) % layer.steps;

      return {
        id: layer.id,
        label: layer.label,
        angleRad: norm,
        degrees,
        stepIndex,
        totalSteps: layer.steps,
      };
    },

    selectNextLayer() {
      const cycle = [...this.activeLayerIds, 'hub'];
      const idx = cycle.indexOf(this.selectedLayerId);
      const next = cycle[(idx + 1) % cycle.length];
      this.selectedLayerId = next;
      return this.layers[next];
    },

    selectById(id) {
      if (this.layers[id] && this.isLayerActive(id)) {
        this.selectedLayerId = id;
        return this.layers[id];
      }
      return null;
    },

    snapLayer(layerId) {
      const layer = this.layers[layerId];
      if (!layer) return;
      layer.targetAngle = Math.round(layer.angle / layer.snapStep) * layer.snapStep;
      layer.velocity = 0;
      layer.isSnapping = true;
    },

    stepRotate(layerId, direction) {
      if (this.draggingLayerId) return null;
      const layer = this.layers[layerId];
      if (!layer) return null;
      const dir = direction >= 0 ? 1 : -1;
      const baseIndex = Math.round(layer.targetAngle / layer.snapStep);
      layer.targetAngle = (baseIndex + dir) * layer.snapStep;
      layer.velocity = 0;
      layer.isSnapping = true;
      return layer;
    },

    beginDrag(px, py, cx, cy, radius) {
      const hitId = this.hitTest(px, py, cx, cy, radius);
      if (!hitId) return null;

      this.wasSelectedBeforePress = this.selectedLayerId === hitId;
      this.selectedLayerId = hitId;
      this.draggingLayerId = hitId;
      this.dragStartX = px;
      this.dragStartY = py;
      this.dragMovedPx = 0;
      this.lastPointerAngle = Math.atan2(py - cy, px - cx);

      const layer = this.layers[hitId];
      layer.velocity = 0;
      layer.isSnapping = false;
      layer.targetAngle = layer.angle;
      this.lastDragTickStep = Math.round(layer.angle / layer.snapStep);
      return layer;
    },

    updateDrag(px, py, cx, cy, dt) {
      if (!this.draggingLayerId) return;
      const layer = this.layers[this.draggingLayerId];
      if (!layer) return;

      this.dragMovedPx = Math.max(
        this.dragMovedPx,
        MathUtils.distance(px, py, this.dragStartX, this.dragStartY)
      );

      // Pole deadzone guard prevents atan2 jump near exact center
      if (MathUtils.distance(px, py, cx, cy) < 8) return;

      const currentAngle = Math.atan2(py - cy, px - cx);
      const delta = MathUtils.wrapAngleDelta(currentAngle - this.lastPointerAngle);
      this.lastPointerAngle = currentAngle;

      layer.angle += delta;
      layer.targetAngle = layer.angle;

      const tickStep = Math.round(layer.angle / layer.snapStep);
      if (tickStep !== this.lastDragTickStep) {
        this.lastDragTickStep = tickStep;
        SoundEngine.playWheelTick();
      }

      if (this.draggingLayerId !== 'hub' && dt > 0) {
        const instantVel = MathUtils.clamp(delta / dt, -10, 10);
        layer.velocity = MathUtils.lerp(layer.velocity, instantVel, 0.55);
      }
    },

    endDrag(px, cx) {
      if (!this.draggingLayerId) return { clickedHub: false, steppedLayer: null };
      const id = this.draggingLayerId;
      const layer = this.layers[id];
      const wasClick = this.dragMovedPx < 6;

      this.draggingLayerId = null;

      if (wasClick) {
        if (id === 'hub') {
          this.stepRotate('hub', 1);
          return { clickedHub: true, steppedLayer: layer };
        }
        if (this.wasSelectedBeforePress) {
          const dir = px >= cx ? 1 : -1;
          this.stepRotate(id, dir);
          return { clickedHub: false, steppedLayer: layer };
        }
        this.snapLayer(id);
        return { clickedHub: false, steppedLayer: null };
      }

      if (id === 'hub' || Math.abs(layer.velocity) <= 0.45) {
        this.snapLayer(id);
      } else {
        layer.isSnapping = false;
      }

      return { clickedHub: false, steppedLayer: null };
    },

    update(dt, isActive) {
      if (!isActive) return;

      const coastDamping = Math.exp(-7 * dt);
      const snapLerp = 1 - Math.exp(-16 * dt);

      for (let i = 0; i < this.order.length; i++) {
        const id = this.order[i];
        const layer = this.layers[id];

        if (layer.snapFlash > 0) {
          layer.snapFlash = Math.max(0, layer.snapFlash - dt * 2.6);
        }

        if (this.draggingLayerId === id) continue;

        if (!layer.isSnapping && Math.abs(layer.velocity) > 0.45) {
          layer.angle += layer.velocity * dt;
          layer.targetAngle = layer.angle;
          layer.velocity *= coastDamping;
          if (Math.abs(layer.velocity) <= 0.45) {
            this.snapLayer(id);
          }
          continue;
        }

        const diff = layer.targetAngle - layer.angle;
        if (Math.abs(diff) > 0.0008) {
          layer.angle = MathUtils.lerp(layer.angle, layer.targetAngle, snapLerp);
        } else if (layer.isSnapping) {
          layer.angle = MathUtils.normalizeAngle(layer.targetAngle);
          layer.targetAngle = layer.angle;
          layer.isSnapping = false;
          layer.snapFlash = 1;
          SoundEngine.playWheelStep();
        }
      }
    },
  };

  /* =========================================================================
     9b. Mirror Panel Mechanism & Constellation Alignment System
     ========================================================================= */
  const MirrorPanels = {
    STEP_RAD: Math.PI / 4, // Exactly 45 degrees per switch toggle
    TOGGLE_DEBOUNCE_MS: 220,

    panels: [
      {
        id: 'M1',
        roman: 'I',
        stationAngle: -Math.PI / 6, // -30° (NE)
        defaultSourceRing: 'middle',
        sourceRing: 'middle',
        emitterOffsets: [-Math.PI / 6, (5 * Math.PI) / 6],
        initialNormal: Math.PI / 2, // 90°
        defaultTargetNormal: Math.PI, // 180°
        targetNormal: Math.PI, // 180°
        switchOffset: { rx: 1.15, ry: -0.28 },
        angle: Math.PI / 2,
        targetAngle: Math.PI / 2,
        isRotating: false,
        toggleActive: false,
        toggleSide: -1,
        leverVisual: -1,
        switchPulse: 0,
        conduitPulse: 0,
        lastToggleMs: 0,
        snapFlash: 0,
        wheelAligned: false,
        mirrorAligned: false,
        isAligned: false,
      },
      {
        id: 'M2',
        roman: 'II',
        stationAngle: Math.PI / 6, // +30° (SE)
        defaultSourceRing: 'outer',
        sourceRing: 'outer',
        emitterOffsets: [0, Math.PI],
        initialNormal: Math.PI / 2, // 90°
        defaultTargetNormal: Math.PI, // 180°
        targetNormal: Math.PI, // 180°
        switchOffset: { rx: 1.15, ry: 0.28 },
        angle: Math.PI / 2,
        targetAngle: Math.PI / 2,
        isRotating: false,
        toggleActive: false,
        toggleSide: -1,
        leverVisual: -1,
        switchPulse: 0,
        conduitPulse: 0,
        lastToggleMs: 0,
        snapFlash: 0,
        wheelAligned: false,
        mirrorAligned: false,
        isAligned: false,
      },
      {
        id: 'M3',
        roman: 'III',
        stationAngle: (5 * Math.PI) / 6, // +150° (SW)
        defaultSourceRing: 'middle',
        sourceRing: 'middle',
        emitterOffsets: [-Math.PI / 6, (5 * Math.PI) / 6],
        initialNormal: (3 * Math.PI) / 2, // 270°
        defaultTargetNormal: 0, // 0°
        targetNormal: 0, // 0°
        switchOffset: { rx: -1.15, ry: 0.28 },
        angle: (3 * Math.PI) / 2,
        targetAngle: (3 * Math.PI) / 2,
        isRotating: false,
        toggleActive: false,
        toggleSide: -1,
        leverVisual: -1,
        switchPulse: 0,
        conduitPulse: 0,
        lastToggleMs: 0,
        snapFlash: 0,
        wheelAligned: false,
        mirrorAligned: false,
        isAligned: false,
      },
      {
        id: 'M4',
        roman: 'IV',
        stationAngle: -(5 * Math.PI) / 6, // -150° (NW)
        defaultSourceRing: 'outer',
        sourceRing: 'outer',
        emitterOffsets: [0, Math.PI],
        initialNormal: (7 * Math.PI) / 4, // 315°
        defaultTargetNormal: 0, // 0°
        targetNormal: 0, // 0°
        switchOffset: { rx: -1.15, ry: -0.28 },
        angle: (7 * Math.PI) / 4,
        targetAngle: (7 * Math.PI) / 4,
        isRotating: false,
        toggleActive: false,
        toggleSide: -1,
        leverVisual: -1,
        switchPulse: 0,
        conduitPulse: 0,
        lastToggleMs: 0,
        snapFlash: 0,
        wheelAligned: false,
        mirrorAligned: false,
        isAligned: false,
      },
    ],
    activePanelIds: ['M1', 'M2', 'M3', 'M4'],
    switchTargets: { M1: ['M1'], M2: ['M2'], M3: ['M3'], M4: ['M4'] },
    hoveredSwitchId: null,
    hoveredMirrorId: null,
    pressedSwitchId: null,
    focusedMirrorId: 'M1',

    isPanelActive(id) {
      return this.activePanelIds.indexOf(id) !== -1;
    },

    getActivePanels() {
      return this.panels.filter((p) => this.isPanelActive(p.id));
    },

    getSwitchTargets(switchId) {
      const targetIds = this.switchTargets[switchId] || [switchId];
      return targetIds
        .map((id) => this.getById(id))
        .filter((p) => p && this.isPanelActive(p.id));
    },

    reset(startNormals = null, activeIds = ['M1', 'M2', 'M3', 'M4'], options = {}) {
      this.activePanelIds = Array.isArray(activeIds) && activeIds.length > 0
        ? [...activeIds]
        : ['M1', 'M2', 'M3', 'M4'];
      this.switchTargets = {
        M1: ['M1'],
        M2: ['M2'],
        M3: ['M3'],
        M4: ['M4'],
        ...(options && options.mirrorLinks ? options.mirrorLinks : {}),
      };
      const sourceOverrides = options && options.sourceRings ? options.sourceRings : {};
      const targetOverrides = options && options.targetNormals ? options.targetNormals : {};
      for (let i = 0; i < this.panels.length; i++) {
        const p = this.panels[i];
        p.sourceRing = sourceOverrides[p.id] || p.defaultSourceRing || p.sourceRing;
        p.targetNormal =
          targetOverrides[p.id] !== undefined
            ? targetOverrides[p.id]
            : p.defaultTargetNormal !== undefined
              ? p.defaultTargetNormal
              : p.targetNormal;
        const startAngle =
          startNormals && startNormals[i] !== undefined ? startNormals[i] : p.initialNormal;
        p.angle = startAngle;
        p.targetAngle = startAngle;
        p.isRotating = false;
        p.toggleActive = false;
        p.toggleSide = -1;
        p.leverVisual = -1;
        p.switchPulse = 0;
        p.conduitPulse = 0;
        p.lastToggleMs = 0;
        p.lastAffectedIds = [];
        p.snapFlash = 0;
        p.wheelAligned = false;
        p.mirrorAligned = false;
        p.isAligned = false;
      }
      this.hoveredSwitchId = null;
      this.hoveredMirrorId = null;
      this.pressedSwitchId = null;
      this.focusedMirrorId = this.activePanelIds[0] || 'M1';
      this.evaluateAlignment();
    },

    getById(id) {
      for (let i = 0; i < this.panels.length; i++) {
        if (this.panels[i].id === id) return this.panels[i];
      }
      return null;
    },

    getOrientationDegrees(panel) {
      const norm = MathUtils.normalizeAngle(panel.angle);
      return Math.round((norm * 180) / Math.PI) % 360;
    },

    computeReflectionDir(inAngle, normalAngle) {
      const ux = Math.cos(inAngle);
      const uy = Math.sin(inAngle);
      const nx = Math.cos(normalAngle);
      const ny = Math.sin(normalAngle);
      const dot = ux * nx + uy * ny;

      // Beam must strike the silvered front face of the mirror
      if (dot >= -0.15) {
        return { hitsFront: false, x: 0, y: 0 };
      }
      return {
        hitsFront: true,
        x: ux - 2 * dot * nx,
        y: uy - 2 * dot * ny,
      };
    },

    getStationGeometry(panel, board) {
      const { cx, cy, puzzleRadius } = board;
      const mirrorDist = puzzleRadius * 1.22;
      const mirrorPos = MathUtils.polarToCartesian(cx, cy, mirrorDist, panel.stationAngle);
      const switchPos = {
        x: cx + panel.switchOffset.rx * puzzleRadius,
        y: cy + panel.switchOffset.ry * puzzleRadius,
      };
      const targetRef = this.computeReflectionDir(panel.stationAngle, panel.targetNormal);
      const receptorDist = puzzleRadius * 0.29;
      const receptorPos = {
        x: mirrorPos.x + targetRef.x * receptorDist,
        y: mirrorPos.y + targetRef.y * receptorDist,
      };

      const mirrorRadius = MathUtils.clamp(puzzleRadius * 0.112, 12, 23);
      const switchRadius = MathUtils.clamp(puzzleRadius * 0.092, 10, 18);
      const receptorRadius = MathUtils.clamp(puzzleRadius * 0.118, 12, 22);

      return {
        mirrorPos,
        switchPos,
        receptorPos,
        mirrorRadius,
        switchRadius,
        receptorRadius,
        receptorDist,
      };
    },

    hitTestSwitch(px, py, board) {
      const active = this.getActivePanels();
      for (let i = 0; i < active.length; i++) {
        const panel = active[i];
        const geo = this.getStationGeometry(panel, board);
        const halfW = geo.switchRadius * 1.15 + 5;
        const halfH = geo.switchRadius * 1.3 + 5;
        if (
          Math.abs(px - geo.switchPos.x) <= halfW &&
          Math.abs(py - geo.switchPos.y) <= halfH
        ) {
          return panel.id;
        }
      }
      return null;
    },

    hitTestMirror(px, py, board) {
      const active = this.getActivePanels();
      for (let i = 0; i < active.length; i++) {
        const panel = active[i];
        const geo = this.getStationGeometry(panel, board);
        if (MathUtils.distance(px, py, geo.mirrorPos.x, geo.mirrorPos.y) <= geo.mirrorRadius + 6) {
          return panel.id;
        }
      }
      return null;
    },

    /**
     * Toggles the designated switch and rotates its connected mirror panel(s) by exactly 45°.
     * Rejects overlapping calls while any connected mirror is animating or within debounce window.
     */
    toggleSwitch(id, nowMs = performance.now()) {
      if (!this.isPanelActive(id)) return null;
      const panel = this.getById(id);
      if (!panel) return null;

      const targets = this.getSwitchTargets(id);
      if (
        targets.length === 0 ||
        targets.some((t) => t.isRotating) ||
        nowMs - panel.lastToggleMs < this.TOGGLE_DEBOUNCE_MS
      ) {
        return null;
      }

      panel.lastToggleMs = nowMs;
      panel.toggleActive = !panel.toggleActive;
      panel.toggleSide = panel.toggleActive ? 1 : -1;
      for (let i = 0; i < targets.length; i++) {
        targets[i].targetAngle += this.STEP_RAD; // Exactly +45 degrees
        targets[i].isRotating = true;
      }
      panel.lastAffectedIds = targets.map((t) => t.id);
      panel.switchPulse = 1;
      panel.conduitPulse = 1;
      this.focusedMirrorId = targets[0].id;

      SoundEngine.playSwitchToggle(panel.toggleActive);
      return panel;
    },

    evaluateAlignment() {
      let alignedCount = 0;
      const active = this.getActivePanels();
      for (let i = 0; i < active.length; i++) {
        const p = active[i];
        const ring = StarWheel.layers[p.sourceRing];
        let wheelMatch = false;

        if (ring) {
          for (let e = 0; e < p.emitterOffsets.length; e++) {
            const emitterWorld = ring.angle + p.emitterOffsets[e];
            if (Math.abs(MathUtils.wrapAngleDelta(emitterWorld - p.stationAngle)) < 0.085) {
              wheelMatch = true;
              break;
            }
          }
        }

        const mirrorMatch =
          !p.isRotating &&
          Math.abs(MathUtils.wrapAngleDelta(p.angle - p.targetNormal)) < 0.06;

        p.wheelAligned = wheelMatch;
        p.mirrorAligned = mirrorMatch;
        p.isAligned = wheelMatch && mirrorMatch;
        if (p.isAligned) alignedCount += 1;
      }
      return alignedCount;
    },

    update(dt, isActive) {
      if (!isActive) return 0;

      const rotLerp = 1 - Math.exp(-18 * dt);
      for (let i = 0; i < this.panels.length; i++) {
        const p = this.panels[i];

        if (p.snapFlash > 0) {
          p.snapFlash = Math.max(0, p.snapFlash - dt * 2.5);
        }
        if (p.switchPulse > 0) {
          p.switchPulse = Math.max(0, p.switchPulse - dt * 2.8);
        }
        if (p.conduitPulse > 0) {
          p.conduitPulse = Math.max(0, p.conduitPulse - dt * 3.2);
        }

        p.leverVisual = MathUtils.lerp(p.leverVisual, p.toggleSide, Math.min(1, dt * 16));

        const diff = p.targetAngle - p.angle;
        if (Math.abs(diff) > 0.001) {
          p.angle = MathUtils.lerp(p.angle, p.targetAngle, rotLerp);
        } else if (p.isRotating) {
          p.angle = MathUtils.normalizeAngle(p.targetAngle);
          p.targetAngle = p.angle;
          p.isRotating = false;
          p.snapFlash = 1;
          SoundEngine.playMirrorLock();
        }
      }

      return this.evaluateAlignment();
    },
  };

  const MirrorPanelRenderer = {
    renderAll(ctx, board, inkRatio = 1) {
      const active = MirrorPanels.getActivePanels();
      const level = typeof LevelManager !== 'undefined' ? LevelManager.getCurrentLevel() : null;
      const showAllHints = Boolean(level && level.visualHints);
      const sessionHint =
        typeof GameApp !== 'undefined' &&
        GameApp.state &&
        GameApp.state.session &&
        GameApp.state.session.hintActiveTimer > 0
          ? GameApp.state.session.activeHintInfo
          : null;
      for (let i = 0; i < active.length; i++) {
        const panel = active[i];
        const geo = MirrorPanels.getStationGeometry(panel, board);

        this.renderConduit(ctx, panel, geo, board);
        this.renderConstellationBeam(ctx, panel, geo, board);
        const showPanelHint =
          !panel.isAligned &&
          (showAllHints || (sessionHint && sessionHint.mirrorId === panel.id));
        if (showPanelHint) {
          this.renderVisualHints(ctx, panel, geo);
        }
        this.renderReceptor(ctx, panel, geo, board, inkRatio);
        this.renderMirrorHousing(ctx, panel, geo);
        this.renderSwitchMedallion(ctx, panel, geo);
      }
    },

    renderVisualHints(ctx, panel, geo) {
      const pulse = 0.45 + 0.55 * Math.sin((CosmosLayer.elapsed || 0) * 3.2);
      const { x, y } = geo.mirrorPos;

      ctx.save();
      // 1. Target reflection guide sightline toward constellation receptor
      if (!panel.mirrorAligned) {
        ctx.strokeStyle = `rgba(96, 165, 250, ${(0.22 + 0.18 * pulse).toFixed(3)})`;
        ctx.lineWidth = 1.35;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(geo.receptorPos.x, geo.receptorPos.y);
        ctx.stroke();

        // Target normal aim tick on mirror gimbal perimeter
        const tickInner = MathUtils.polarToCartesian(x, y, geo.mirrorRadius * 1.16, panel.targetNormal);
        const tickOuter = MathUtils.polarToCartesian(x, y, geo.mirrorRadius * 1.46, panel.targetNormal);
        ctx.setLineDash([]);
        ctx.strokeStyle = `rgba(242, 212, 121, ${(0.55 + 0.35 * pulse).toFixed(3)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(tickInner.x, tickInner.y);
        ctx.lineTo(tickOuter.x, tickOuter.y);
        ctx.stroke();

        DrawUtils.drawCircle(ctx, tickOuter.x, tickOuter.y, 2.3, {
          fill: PALETTE.portalCyan,
        });
      }
      ctx.restore();
    },

    renderConduit(ctx, panel, geo, board) {
      const targets = MirrorPanels.getSwitchTargets(panel.id);
      const { cx, cy, puzzleRadius } = board;

      for (let i = 0; i < targets.length; i++) {
        const target = targets[i];
        const targetGeo =
          target.id === panel.id ? geo : MirrorPanels.getStationGeometry(target, board);
        const p0 = geo.switchPos;
        const p1 = targetGeo.mirrorPos;

        const isCross = target.id !== panel.id;
        const active =
          MirrorPanels.hoveredSwitchId === panel.id ||
          MirrorPanels.hoveredMirrorId === target.id ||
          target.isAligned ||
          panel.toggleActive;

        // Route cross-station conduits smoothly around the outer perimeter of the wheel
        let ctrlX = (p0.x + p1.x) * 0.5;
        let ctrlY = (p0.y + p1.y) * 0.5;
        if (isCross) {
          const midDist = MathUtils.distance(ctrlX, ctrlY, cx, cy);
          if (midDist < puzzleRadius * 1.15) {
            ctrlY = cy + puzzleRadius * 1.24 * (ctrlY >= cy ? 1 : -1);
          } else {
            const outAngle = Math.atan2(ctrlY - cy, ctrlX - cx);
            const push = Math.max(midDist, puzzleRadius * 1.16);
            ctrlX = cx + Math.cos(outAngle) * push;
            ctrlY = cy + Math.sin(outAngle) * push;
          }
        }

        ctx.save();
        ctx.strokeStyle = target.isAligned
          ? 'rgba(212, 175, 55, 0.9)'
          : active
            ? isCross
              ? 'rgba(180, 134, 34, 0.85)'
              : 'rgba(154, 118, 28, 0.78)'
            : isCross
              ? 'rgba(139, 92, 246, 0.34)'
              : 'rgba(154, 118, 28, 0.36)';
        ctx.lineWidth = active ? (isCross ? 2.2 : 2) : 1.35;
        ctx.setLineDash(target.isAligned || panel.conduitPulse > 0 ? [] : isCross ? [5, 4] : [3, 3]);
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        if (isCross) {
          ctx.quadraticCurveTo(ctrlX, ctrlY, p1.x, p1.y);
        } else {
          ctx.lineTo(p1.x, p1.y);
        }
        ctx.stroke();

        // Travelling golden impulse spark along conduit during switch toggle
        if (panel.conduitPulse > 0) {
          const t = 1 - panel.conduitPulse;
          const u = 1 - t;
          const sx = isCross
            ? u * u * p0.x + 2 * u * t * ctrlX + t * t * p1.x
            : MathUtils.lerp(p0.x, p1.x, t);
          const sy = isCross
            ? u * u * p0.y + 2 * u * t * ctrlY + t * t * p1.y
            : MathUtils.lerp(p0.y, p1.y, t);
          DrawUtils.drawCircle(ctx, sx, sy, 3.4, {
            fill: PALETTE.goldBright,
            stroke: PALETTE.ivory,
            lineWidth: 0.8,
          });
        }
        ctx.restore();
      }
    },

    renderConstellationBeam(ctx, panel, geo, board) {
      const { cx, cy, puzzleRadius } = board;
      const sourceLayer = StarWheel.layers[panel.sourceRing];
      const emitRatio = sourceLayer
        ? (sourceLayer.innerRatio + sourceLayer.outerRatio) * 0.5
        : 0.93;
      const wheelEdge = MathUtils.polarToCartesian(cx, cy, puzzleRadius * emitRatio, panel.stationAngle);

      // Incoming starlight beam from Star Wheel emitter to Mirror Panel
      if (panel.wheelAligned) {
        ctx.save();
        ctx.strokeStyle = panel.isAligned
          ? 'rgba(242, 212, 121, 0.92)'
          : 'rgba(250, 246, 237, 0.52)';
        ctx.lineWidth = panel.isAligned ? 2.6 : 1.6;
        ctx.beginPath();
        ctx.moveTo(wheelEdge.x, wheelEdge.y);
        ctx.lineTo(geo.mirrorPos.x, geo.mirrorPos.y);
        ctx.stroke();
        ctx.restore();
      }

      // Outgoing reflected sightline or energized reflection ray
      const ref = MirrorPanels.computeReflectionDir(panel.stationAngle, panel.angle);
      if (!ref.hitsFront) return;

      const beamLen = geo.receptorDist * (panel.isAligned ? 1 : 0.85);
      const endX = geo.mirrorPos.x + ref.x * beamLen;
      const endY = geo.mirrorPos.y + ref.y * beamLen;

      ctx.save();
      if (panel.isAligned) {
        ctx.strokeStyle = 'rgba(242, 212, 121, 0.95)';
        ctx.lineWidth = 2.8;
        ctx.shadowColor = 'rgba(242, 212, 121, 0.75)';
        ctx.shadowBlur = 10;
      } else if (panel.wheelAligned) {
        ctx.strokeStyle = 'rgba(212, 175, 55, 0.58)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([4, 4]);
      } else {
        ctx.strokeStyle = 'rgba(108, 81, 18, 0.28)';
        ctx.lineWidth = 1.1;
        ctx.setLineDash([2, 4]);
      }

      ctx.beginPath();
      ctx.moveTo(geo.mirrorPos.x, geo.mirrorPos.y);
      ctx.lineTo(endX, endY);
      ctx.stroke();
      ctx.restore();
    },

    renderReceptor(ctx, panel, geo, board, inkRatio = 1) {
      ConstellationRenderer.renderReceptorConstellation(ctx, panel, geo, board, inkRatio);
    },

    renderMirrorHousing(ctx, panel, geo) {
      const { x, y } = geo.mirrorPos;
      const r = geo.mirrorRadius;
      const isFocused =
        MirrorPanels.hoveredMirrorId === panel.id ||
        MirrorPanels.hoveredSwitchId === panel.id ||
        MirrorPanels.focusedMirrorId === panel.id;

      // Subtle gimbal base on parchment
      DrawUtils.drawCircle(ctx, x, y, r * 1.18, {
        fill: 'rgba(11, 19, 43, 0.14)',
        stroke:
          panel.isAligned || panel.snapFlash > 0.1
            ? PALETTE.goldBright
            : isFocused
              ? PALETTE.gold
              : 'rgba(154, 118, 28, 0.45)',
        lineWidth: isFocused || panel.isAligned ? 1.5 : 1,
      });

      // Rotating bevelled brass-and-silvered-ivory mirror prism
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(panel.angle);

      const prismW = r * 0.52;
      const prismH = r * 1.48;

      // Dark navy housing back
      DrawUtils.drawRoundedRect(ctx, -prismW * 0.72, -prismH * 0.5, prismW, prismH, 3, {
        fill: PALETTE.navyDeep,
        stroke: PALETTE.goldAntique,
        lineWidth: 1.4,
      });

      // Reflective silvered-ivory front mirror face (+X side is the normal direction)
      ctx.fillStyle = panel.isAligned ? PALETTE.goldBright : PALETTE.ivory;
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1;
      ctx.fillRect(prismW * 0.08, -prismH * 0.44, prismW * 0.42, prismH * 0.88);
      ctx.strokeRect(prismW * 0.08, -prismH * 0.44, prismW * 0.42, prismH * 0.88);

      // Gold normal-direction indicator chevron
      ctx.fillStyle = panel.isAligned ? PALETTE.goldBright : PALETTE.gold;
      ctx.beginPath();
      ctx.moveTo(prismW * 0.96, 0);
      ctx.lineTo(prismW * 0.54, -3.5);
      ctx.lineTo(prismW * 0.54, 3.5);
      ctx.closePath();
      ctx.fill();

      ctx.restore();

      // Orientation angle label right beside the mirror housing
      const degStr = String(MirrorPanels.getOrientationDegrees(panel)).padStart(3, '0');
      const fontSize = MathUtils.clamp(Math.round(r * 0.58), 9, 11);
      const labelDirY = panel.stationAngle < 0 ? -1 : 1;

      ctx.save();
      ctx.font = `700 ${fontSize}px "Palatino Linotype", "Book Antiqua", Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = panel.isAligned ? PALETTE.goldDeep : PALETTE.ink;
      ctx.fillText(
        `${panel.roman} · ${degStr}°`,
        x,
        y + labelDirY * (r + fontSize * 0.95)
      );
      ctx.restore();
    },

    renderSwitchMedallion(ctx, panel, geo) {
      const { x, y } = geo.switchPos;
      const r = geo.switchRadius;
      const hovered = MirrorPanels.hoveredSwitchId === panel.id;
      const pressed = MirrorPanels.pressedSwitchId === panel.id;
      const isEngaged = panel.toggleActive;

      // Toggle ripple pulse animation
      if (panel.switchPulse > 0) {
        const rippleR = MathUtils.lerp(r * 0.95, r * 1.75, 1 - panel.switchPulse);
        ctx.save();
        ctx.globalAlpha = panel.switchPulse * 0.75;
        DrawUtils.drawCircle(ctx, x, y, rippleR, {
          stroke: PALETTE.goldBright,
          lineWidth: 1.8,
        });
        ctx.restore();
      }

      if (hovered || isEngaged) {
        const haloR = r * 1.38;
        const halo = ctx.createRadialGradient(x, y, r * 0.4, x, y, haloR);
        halo.addColorStop(0, isEngaged ? 'rgba(242, 212, 121, 0.32)' : 'rgba(212, 175, 55, 0.2)');
        halo.addColorStop(1, 'rgba(212, 175, 55, 0)');
        DrawUtils.drawCircle(ctx, x, y, haloR, { fill: halo });
      }

      // Escutcheon mechanical plate behind medallion
      const plateW = r * 2.15;
      const plateH = r * 2.45;
      const pressOffsetY = pressed ? 1.2 : 0;
      DrawUtils.drawRoundedRect(
        ctx,
        x - plateW * 0.5,
        y - plateH * 0.5 + pressOffsetY,
        plateW,
        plateH,
        6,
        {
          fill: isEngaged ? '#162344' : PALETTE.navyDeep,
          stroke: hovered || isEngaged ? PALETTE.goldBright : PALETTE.goldAntique,
          lineWidth: hovered ? 1.9 : 1.4,
          shadowColor: 'rgba(11, 19, 43, 0.35)',
          shadowBlur: pressed ? 2 : 7,
          shadowOffsetY: pressed ? 1 : 3,
        }
      );

      // Corner brass rivets
      const revX = plateW * 0.36;
      const revY = plateH * 0.37;
      const rivetR = Math.max(1.1, r * 0.08);
      const rivets = [
        [-revX, -revY],
        [revX, -revY],
        [-revX, revY],
        [revX, revY],
      ];
      for (let i = 0; i < rivets.length; i++) {
        DrawUtils.drawCircle(ctx, x + rivets[i][0], y + rivets[i][1] + pressOffsetY, rivetR, {
          fill: PALETTE.gold,
        });
      }

      // Active / Inactive status jewel at top of escutcheon
      const jewelY = y - plateH * 0.33 + pressOffsetY;
      DrawUtils.drawCircle(ctx, x, jewelY, Math.max(2.3, r * 0.17), {
        fill: isEngaged ? PALETTE.goldBright : '#253256',
        stroke: isEngaged ? PALETTE.ivory : 'rgba(212, 175, 55, 0.45)',
        lineWidth: 0.9,
      });

      // Recessed brass switch well
      const wellY = y + r * 0.14 + pressOffsetY;
      DrawUtils.drawCircle(ctx, x, wellY, r * 0.66, {
        fill: pressed ? '#070c1c' : '#091024',
        stroke: isEngaged ? PALETTE.gold : PALETTE.goldAntique,
        lineWidth: 1.2,
      });

      // Busy rotation progress arc (guards double-click visually)
      if (panel.isRotating) {
        const remain = MathUtils.clamp(
          Math.abs(panel.targetAngle - panel.angle) / MirrorPanels.STEP_RAD,
          0,
          1
        );
        ctx.save();
        ctx.strokeStyle = PALETTE.goldBright;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, wellY, r * 0.82, -Math.PI * 0.5, -Math.PI * 0.5 + (1 - remain) * MathUtils.TAU);
        ctx.stroke();
        ctx.restore();
      }

      // Animated mechanical brass toggle lever arm
      const leverAngle = panel.leverVisual * 0.58;
      ctx.save();
      ctx.translate(x, wellY);
      ctx.rotate(leverAngle);

      ctx.strokeStyle = isEngaged ? PALETTE.goldBright : PALETTE.ivoryMuted;
      ctx.lineWidth = Math.max(2.1, r * 0.22);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, r * 0.15);
      ctx.lineTo(0, -r * 0.55);
      ctx.stroke();

      DrawUtils.drawCircle(ctx, 0, -r * 0.55, Math.max(2.5, r * 0.22), {
        fill: isEngaged ? PALETTE.goldBright : PALETTE.ivory,
        stroke: PALETTE.goldAntique,
        lineWidth: 0.9,
      });
      ctx.restore();

      // Switch numeral + target routing + Active/Inactive state tag
      const targets = MirrorPanels.getSwitchTargets(panel.id);
      const isCustomRoute = targets.length > 1 || (targets[0] && targets[0].id !== panel.id);
      const tagLabel = isCustomRoute
        ? `SW ${panel.roman} → ${targets.map((t) => t.roman).join('+')}`
        : `SW ${panel.roman} · ${isEngaged ? 'ON' : 'OFF'}`;
      const tagSize = MathUtils.clamp(Math.round(r * 0.56), 8, 10);
      ctx.save();
      ctx.font = `700 ${tagSize}px "Palatino Linotype", "Book Antiqua", Georgia, serif`;
      ctx.fillStyle = isEngaged ? PALETTE.goldDeep : PALETTE.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        tagLabel,
        x,
        y + plateH * 0.5 + tagSize * 0.95
      );
      ctx.restore();
    },
  };

  /* =========================================================================
     9c. Reusable Constellation Discovery, Alignment & Rendering System
     ========================================================================= */
  const CONSTELLATION_CATALOG = [
    {
      id: 'lyra',
      name: 'Lyra',
      latinTitle: 'The Celestial Harp',
      mirrorId: 'M1',
      sourceRing: 'middle',
      stars: [
        { x: -0.62, y: -0.35, major: true },
        { x: -0.14, y: -0.56 },
        { x: 0.48, y: -0.24 },
        { x: 0.36, y: 0.46, major: true },
        { x: -0.26, y: 0.38 },
      ],
      edges: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 1],
      ],
    },
    {
      id: 'orionis',
      name: 'Orionis',
      latinTitle: "The Hunter's Bow",
      mirrorId: 'M2',
      sourceRing: 'outer',
      stars: [
        { x: -0.52, y: -0.56, major: true },
        { x: 0.52, y: -0.48 },
        { x: -0.22, y: 0.02 },
        { x: 0.02, y: -0.04, major: true },
        { x: 0.24, y: -0.1 },
        { x: -0.44, y: 0.56 },
        { x: 0.48, y: 0.52, major: true },
      ],
      edges: [
        [0, 2],
        [1, 4],
        [2, 3],
        [3, 4],
        [2, 5],
        [4, 6],
        [5, 6],
      ],
    },
    {
      id: 'cassiopeia',
      name: 'Cassiopeia',
      latinTitle: 'The Crowned Queen',
      mirrorId: 'M3',
      sourceRing: 'middle',
      stars: [
        { x: -0.74, y: -0.24 },
        { x: -0.34, y: 0.38, major: true },
        { x: 0, y: -0.18 },
        { x: 0.36, y: 0.36, major: true },
        { x: 0.74, y: -0.28 },
      ],
      edges: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
      ],
    },
    {
      id: 'cygnus',
      name: 'Cygnus',
      latinTitle: 'The Northern Swan',
      mirrorId: 'M4',
      sourceRing: 'outer',
      stars: [
        { x: 0, y: -0.72, major: true },
        { x: 0, y: -0.08, major: true },
        { x: 0, y: 0.68 },
        { x: -0.68, y: -0.15 },
        { x: 0.68, y: 0.04 },
      ],
      edges: [
        [0, 1],
        [1, 2],
        [3, 1],
        [1, 4],
      ],
    },
    {
      id: 'draco',
      name: 'Draco',
      latinTitle: 'The Astral Dragon',
      mirrorId: 'M2',
      sourceRing: 'outer',
      catalogDefault: false,
      stars: [
        { x: -0.72, y: 0.44 },
        { x: -0.46, y: 0.14, major: true },
        { x: -0.58, y: -0.34 },
        { x: -0.14, y: -0.54, major: true },
        { x: 0.18, y: -0.22 },
        { x: 0.56, y: -0.34, major: true },
        { x: 0.74, y: -0.02 },
        { x: 0.46, y: 0.18 },
        { x: 0.08, y: 0.34, major: true },
      ],
      edges: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 5],
        [5, 6],
        [6, 7],
        [7, 4],
        [4, 8],
      ],
    },
    {
      id: 'scorpius',
      name: 'Scorpius',
      latinTitle: 'The Celestial Scorpion',
      mirrorId: 'M1',
      sourceRing: 'middle',
      catalogDefault: false,
      stars: [
        { x: -0.68, y: 0.42 },
        { x: -0.58, y: 0.64, major: true },
        { x: -0.26, y: 0.52 },
        { x: -0.06, y: 0.14 },
        { x: 0.16, y: -0.14, major: true },
        { x: 0.46, y: -0.34 },
        { x: 0.66, y: -0.58, major: true },
        { x: 0.68, y: -0.1 },
      ],
      edges: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 5],
        [5, 6],
        [4, 7],
      ],
    },
    {
      id: 'aquarius',
      name: 'Aquarius',
      latinTitle: 'The Water Bearer',
      mirrorId: 'M2',
      sourceRing: 'outer',
      catalogDefault: false,
      stars: [
        { x: -0.54, y: -0.46, major: true },
        { x: -0.18, y: -0.58 },
        { x: 0.14, y: -0.32, major: true },
        { x: -0.22, y: -0.18 },
        { x: 0.34, y: -0.02 },
        { x: 0.08, y: 0.24 },
        { x: 0.44, y: 0.42 },
        { x: 0.18, y: 0.64, major: true },
        { x: 0.68, y: 0.58 },
      ],
      edges: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 0],
        [2, 4],
        [4, 5],
        [5, 6],
        [6, 7],
        [6, 8],
      ],
    },
    {
      id: 'sagittarius',
      name: 'Sagittarius',
      latinTitle: 'The Celestial Archer',
      mirrorId: 'M3',
      sourceRing: 'inner',
      catalogDefault: false,
      stars: [
        { x: -0.62, y: 0.36 },
        { x: -0.28, y: -0.02, major: true },
        { x: 0.06, y: -0.44 },
        { x: 0.56, y: -0.54, major: true },
        { x: 0.34, y: 0.04, major: true },
        { x: 0.68, y: 0.28 },
        { x: -0.06, y: 0.48 },
        { x: -0.42, y: -0.38 },
      ],
      edges: [
        [0, 1],
        [1, 2],
        [2, 3],
        [1, 4],
        [4, 5],
        [4, 6],
        [6, 0],
        [7, 1],
        [1, 3],
      ],
    },
    {
      id: 'andromeda',
      name: 'Andromeda',
      latinTitle: 'The Chained Maiden',
      mirrorId: 'M1',
      sourceRing: 'middle',
      catalogDefault: false,
      stars: [
        { x: -0.7, y: 0.42 },
        { x: -0.34, y: 0.16, major: true },
        { x: 0.02, y: -0.08, major: true },
        { x: 0.42, y: -0.36 },
        { x: 0.72, y: -0.58, major: true },
        { x: -0.46, y: -0.26 },
        { x: -0.1, y: -0.48 },
        { x: 0.24, y: 0.28 },
        { x: 0.56, y: 0.52 },
      ],
      edges: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
        [1, 5],
        [5, 6],
        [6, 2],
        [2, 7],
        [7, 8],
      ],
    },
    {
      id: 'pegasus',
      name: 'Pegasus',
      latinTitle: 'The Winged Constellation',
      mirrorId: 'M2',
      sourceRing: 'outer',
      catalogDefault: false,
      stars: [
        { x: -0.34, y: -0.34, major: true },
        { x: 0.28, y: -0.34, major: true },
        { x: 0.28, y: 0.28, major: true },
        { x: -0.34, y: 0.28, major: true },
        { x: -0.68, y: -0.58 },
        { x: -0.74, y: -0.22 },
        { x: 0.62, y: -0.56 },
        { x: 0.72, y: -0.16 },
        { x: 0.54, y: 0.62 },
        { x: -0.58, y: 0.62 },
      ],
      edges: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 0],
        [0, 4],
        [4, 5],
        [5, 3],
        [1, 6],
        [6, 7],
        [2, 8],
        [3, 9],
      ],
    },
    {
      id: 'perseus',
      name: 'Perseus',
      latinTitle: 'Champion of the Rift',
      mirrorId: 'M3',
      sourceRing: 'inner',
      catalogDefault: false,
      stars: [
        { x: 0.04, y: -0.7, major: true },
        { x: -0.18, y: -0.32 },
        { x: 0.04, y: 0.02, major: true },
        { x: 0.26, y: -0.24 },
        { x: 0.58, y: -0.44 },
        { x: -0.48, y: 0.28 },
        { x: -0.72, y: 0.58 },
        { x: 0.38, y: 0.38, major: true },
        { x: 0.56, y: 0.66 },
      ],
      edges: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
        [2, 5],
        [5, 6],
        [2, 7],
        [7, 8],
        [1, 3],
      ],
    },
    {
      id: 'hydra',
      name: 'Hydra',
      latinTitle: 'The Shattered Serpent',
      mirrorId: 'M4',
      sourceRing: 'outer',
      catalogDefault: false,
      stars: [
        { x: -0.74, y: -0.16, major: true },
        { x: -0.56, y: -0.44 },
        { x: -0.32, y: -0.24 },
        { x: -0.52, y: 0.06 },
        { x: -0.12, y: 0.14, major: true },
        { x: 0.14, y: -0.18 },
        { x: 0.36, y: 0.26, major: true },
        { x: 0.58, y: -0.06 },
        { x: 0.72, y: 0.36 },
        { x: 0.44, y: 0.62 },
      ],
      edges: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 0],
        [3, 4],
        [4, 5],
        [5, 6],
        [6, 7],
        [7, 8],
        [6, 9],
      ],
    },
    {
      id: 'corona',
      name: 'Corona Borealis',
      latinTitle: 'The Imperial Crown',
      mirrorId: 'M1',
      sourceRing: 'middle',
      catalogDefault: false,
      stars: [
        { x: -0.68, y: -0.06, major: true },
        { x: -0.52, y: 0.34 },
        { x: -0.22, y: 0.56 },
        { x: 0.02, y: 0.62, major: true },
        { x: 0.28, y: 0.54 },
        { x: 0.56, y: 0.3 },
        { x: 0.68, y: -0.1, major: true },
        { x: 0.02, y: -0.46, major: true },
        { x: 0, y: 0.06 },
      ],
      edges: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 5],
        [5, 6],
        [0, 7],
        [7, 6],
        [7, 8],
        [8, 3],
      ],
    },
    {
      id: 'auriga',
      name: 'Auriga',
      latinTitle: 'The Celestial Charioteer',
      mirrorId: 'M2',
      sourceRing: 'outer',
      catalogDefault: false,
      stars: [
        { x: -0.16, y: -0.66, major: true },
        { x: -0.58, y: -0.18 },
        { x: -0.44, y: 0.44, major: true },
        { x: 0.16, y: 0.62 },
        { x: 0.58, y: 0.2 },
        { x: 0.46, y: -0.38, major: true },
        { x: -0.04, y: -0.06 },
        { x: -0.32, y: -0.36 },
        { x: 0.28, y: 0.02 },
      ],
      edges: [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 5],
        [5, 0],
        [0, 7],
        [7, 6],
        [6, 8],
        [8, 4],
      ],
    },
    {
      id: 'centaurus',
      name: 'Centaurus',
      latinTitle: 'Guardian of the Vault',
      mirrorId: 'M3',
      sourceRing: 'inner',
      catalogDefault: false,
      stars: [
        { x: 0.04, y: -0.68, major: true },
        { x: -0.22, y: -0.24 },
        { x: 0.26, y: -0.22 },
        { x: -0.04, y: 0.14, major: true },
        { x: -0.52, y: 0.04 },
        { x: -0.68, y: 0.48 },
        { x: 0.44, y: 0.18 },
        { x: 0.68, y: 0.54, major: true },
        { x: 0.12, y: 0.62 },
        { x: -0.24, y: 0.58 },
      ],
      edges: [
        [0, 1],
        [0, 2],
        [1, 2],
        [1, 3],
        [2, 3],
        [1, 4],
        [4, 5],
        [3, 6],
        [6, 7],
        [3, 8],
        [3, 9],
      ],
    },
    {
      id: 'phoenix',
      name: 'Phoenix',
      latinTitle: 'The Eternal Starbird',
      mirrorId: 'M4',
      sourceRing: 'outer',
      catalogDefault: false,
      stars: [
        { x: 0, y: -0.68, major: true },
        { x: -0.14, y: -0.22 },
        { x: 0.14, y: -0.22 },
        { x: -0.72, y: -0.34, major: true },
        { x: -0.44, y: 0.04 },
        { x: 0.72, y: -0.34, major: true },
        { x: 0.44, y: 0.04 },
        { x: 0, y: 0.24, major: true },
        { x: -0.24, y: 0.66 },
        { x: 0.24, y: 0.66 },
      ],
      edges: [
        [0, 1],
        [0, 2],
        [1, 2],
        [1, 4],
        [4, 3],
        [2, 6],
        [6, 5],
        [4, 7],
        [6, 7],
        [7, 8],
        [7, 9],
      ],
    },
  ];

  const ConstellationSystem = {
    allEntries: [],
    entries: [],
    discoveredIds: new Set(),
    activeBanner: null,
    harmonyBannerShown: false,

    init(catalog = CONSTELLATION_CATALOG) {
      this.allEntries = catalog.map((def) => this.createEntry(def));
      this.entries = [...this.allEntries];
      this.reset();
    },

    createEntry(def) {
      return {
        ...def,
        status: 'unaligned', // 'unaligned' | 'partial' | 'aligned'
        wheelAligned: false,
        mirrorAligned: false,
        discovered: false,
        hiddenPattern: false,
        glowAnim: 0, // 0..1 trace-in glow animation upon discovery
        pulse: 0,
        incorrectFlash: 0,
      };
    },

    registerPattern(def) {
      if (!def || !def.id) return null;
      const entry = this.createEntry(def);
      this.allEntries.push(entry);
      this.entries.push(entry);
      return entry;
    },

    reset(activeIds = null, options = {}) {
      this.discoveredIds.clear();
      this.activeBanner = null;
      this.harmonyBannerShown = false;
      this.entries =
        Array.isArray(activeIds) && activeIds.length > 0
          ? this.allEntries.filter((e) => activeIds.indexOf(e.id) !== -1)
          : this.allEntries.filter((e) => e.catalogDefault !== false);

      const hidden = Boolean(options && options.hiddenConstellations);
      for (let i = 0; i < this.allEntries.length; i++) {
        const e = this.allEntries[i];
        e.status = 'unaligned';
        e.wheelAligned = false;
        e.mirrorAligned = false;
        e.discovered = false;
        e.hiddenPattern = hidden;
        e.glowAnim = 0;
        e.pulse = 0;
        e.incorrectFlash = 0;
      }
    },

    getByMirrorId(mirrorId) {
      for (let i = 0; i < this.entries.length; i++) {
        if (this.entries[i].mirrorId === mirrorId) return this.entries[i];
      }
      return null;
    },

    getDiscoveredCount() {
      return this.discoveredIds.size;
    },

    isDiscovered(id) {
      return this.discoveredIds.has(id);
    },

    /**
     * Reusable detection check comparing StarWheel + MirrorPanels alignment
     * against all registered constellation definitions.
     */
    evaluate(starWheel, mirrorPanels) {
      let alignedCount = 0;
      const newlyDiscovered = [];

      for (let i = 0; i < this.entries.length; i++) {
        const entry = this.entries[i];
        const mirror = mirrorPanels.getById(entry.mirrorId);
        const ring = starWheel.layers[entry.sourceRing];

        const wheelReady = Boolean(mirror && mirror.wheelAligned && ring && !ring.isSnapping);
        const mirrorReady = Boolean(mirror && mirror.mirrorAligned);

        entry.wheelAligned = wheelReady;
        entry.mirrorAligned = mirrorReady;

        if (wheelReady && mirrorReady) {
          entry.status = 'aligned';
          alignedCount += 1;

          if (!this.discoveredIds.has(entry.id)) {
            this.discoveredIds.add(entry.id);
            entry.discovered = true;
            entry.glowAnim = 0.01;
            entry.pulse = 1;
            newlyDiscovered.push(entry);
          }
        } else if (wheelReady || mirrorReady) {
          entry.status = 'partial';
        } else {
          entry.status = 'unaligned';
        }
      }

      if (newlyDiscovered.length > 0) {
        const names = newlyDiscovered.map((c) => c.name).join(' & ');
        const title =
          newlyDiscovered.length === 1
            ? `${newlyDiscovered[0].name} — ${newlyDiscovered[0].latinTitle}`
            : `${names} Awakened`;
        const isAll = this.discoveredIds.size === this.entries.length;
        const isHiddenSign = Boolean(newlyDiscovered[0] && newlyDiscovered[0].hiddenPattern);
        this.activeBanner = {
          kicker: isAll
            ? isHiddenSign
              ? 'Hidden Zodiac Unveiled'
              : 'All Constellations Charted'
            : isHiddenSign
              ? 'Zodiac Sign Discovered'
              : 'Constellation Discovered',
          title,
          timer: 3.1,
          isHarmony: isAll,
        };
      }

      return {
        alignedCount,
        discoveredCount: this.discoveredIds.size,
        newlyDiscovered: newlyDiscovered[0] || null,
        newlyDiscoveredNames: newlyDiscovered.map((c) => c.name),
      };
    },

    /**
     * Evaluates whether settled positions are misaligned and triggers subtle
     * incorrect-alignment feedback with a clear diagnostic hint.
     */
    detectIncorrectAlignment(targetRingId = null) {
      const mismatched = [];
      for (let i = 0; i < this.entries.length; i++) {
        const e = this.entries[i];
        if (e.status === 'aligned') continue;
        if (targetRingId && e.sourceRing !== targetRingId) continue;

        if (e.wheelAligned && !e.mirrorAligned) {
          e.incorrectFlash = 0.95;
          const labelName = e.hiddenPattern && !e.discovered ? 'hidden sign' : e.name;
          mismatched.push(`Rotate Mirror ${e.mirrorId.replace('M', '')} to complete ${labelName}`);
        } else if (!e.wheelAligned && e.mirrorAligned) {
          e.incorrectFlash = 0.95;
          const ringLabel =
            e.sourceRing === 'outer'
              ? 'Outer Ring'
              : e.sourceRing === 'inner'
                ? 'Inner Ring'
                : 'Middle Ring';
          const labelName = e.hiddenPattern && !e.discovered ? 'hidden sign' : e.name;
          mismatched.push(`Align ${ringLabel} for ${labelName}`);
        } else if (!targetRingId) {
          e.incorrectFlash = 0.65;
        }
      }

      if (mismatched.length > 0) {
        return { isMisaligned: true, message: mismatched[0] };
      }
      if (!targetRingId && this.discoveredIds.size < this.entries.length) {
        const maxRoman = MirrorPanels.getActivePanels()
          .map((p) => p.roman)
          .join(', ');
        return {
          isMisaligned: true,
          message: `Misaligned: Align Wheel emitters with Mirrors ${maxRoman}`,
        };
      }
      return { isMisaligned: false, message: '' };
    },

    update(dt, starWheel, mirrorPanels) {
      const result = this.evaluate(starWheel, mirrorPanels);

      for (let i = 0; i < this.entries.length; i++) {
        const e = this.entries[i];
        if (e.discovered && e.glowAnim < 1) {
          e.glowAnim = Math.min(1, e.glowAnim + dt * 1.15);
        }
        if (e.pulse > 0) {
          e.pulse = Math.max(0, e.pulse - dt * 0.9);
        }
        if (e.incorrectFlash > 0) {
          e.incorrectFlash = Math.max(0, e.incorrectFlash - dt * 1.6);
        }
      }

      if (this.activeBanner) {
        this.activeBanner.timer -= dt;
        if (this.activeBanner.timer <= 0) {
          this.activeBanner = null;
        }
      }

      return result;
    },
  };

  const ConstellationRenderer = {
    /**
     * Renders a connected-star constellation node at each Mirror Receptor,
     * animating glowing line traces on discovery and copper flash on misalignment.
     */
    renderReceptorConstellation(ctx, panel, geo, board, inkRatio = 1) {
      const entry = ConstellationSystem.getByMirrorId(panel.id);
      const { x, y } = geo.receptorPos;
      const r = geo.receptorRadius;

      const isAligned = entry ? entry.status === 'aligned' : panel.isAligned;
      const isDiscovered = entry ? entry.discovered : false;
      const isPartial = entry ? entry.status === 'partial' : false;
      const incorrectFlash = entry ? entry.incorrectFlash : 0;
      const glowAnim = entry ? entry.glowAnim : 0;
      const pulse = entry ? entry.pulse : 0;

      // Discovery expanding starlight halo & dual zodiac shockwave rings
      if (isAligned || isDiscovered || pulse > 0) {
        const auraR = r * (1.8 + pulse * 0.9);
        const auraAlpha = isAligned ? 0.55 : isDiscovered ? 0.28 : pulse * 0.45;
        const aura = ctx.createRadialGradient(x, y, 0, x, y, auraR);
        aura.addColorStop(0, `rgba(242, 212, 121, ${auraAlpha.toFixed(3)})`);
        aura.addColorStop(1, 'rgba(242, 212, 121, 0)');
        DrawUtils.drawCircle(ctx, x, y, auraR, { fill: aura });

        if (pulse > 0.05) {
          const ringExpand = r * (1.05 + (1 - pulse) * 1.45);
          DrawUtils.drawCircle(ctx, x, y, ringExpand, {
            stroke: `rgba(242, 212, 121, ${(pulse * 0.85).toFixed(3)})`,
            lineWidth: 2,
          });
          DrawUtils.drawCircle(ctx, x, y, ringExpand * 0.78, {
            stroke: `rgba(192, 132, 252, ${(pulse * 0.7).toFixed(3)})`,
            lineWidth: 1.4,
            dash: [3, 3],
          });
        }
      }

      // Incorrect alignment subtle copper-amber warning halo
      if (incorrectFlash > 0) {
        DrawUtils.drawCircle(ctx, x, y, r * 1.38, {
          stroke: `rgba(214, 108, 78, ${(incorrectFlash * 0.78).toFixed(3)})`,
          lineWidth: 2,
        });
      }

      // Medallion disc
      DrawUtils.drawCircle(ctx, x, y, r, {
        fill: isAligned || isDiscovered ? PALETTE.navyDeep : 'rgba(14, 22, 46, 0.88)',
        stroke:
          incorrectFlash > 0.2
            ? '#d66c4e'
            : isAligned
              ? PALETTE.goldBright
              : isDiscovered
                ? PALETTE.gold
                : isPartial
                  ? 'rgba(212, 175, 55, 0.72)'
                  : PALETTE.goldAntique,
        lineWidth: isAligned ? 2.2 : 1.4,
      });

      if (entry) {
        this.drawPatternInsideNode(
          ctx,
          x,
          y,
          r * 0.66,
          entry,
          glowAnim,
          isAligned,
          isDiscovered,
          inkRatio
        );
        this.drawNameLabel(ctx, x, y, r, entry, board);
      }
    },

    drawPatternInsideNode(ctx, cx, cy, scale, entry, glowAnim, isAligned, isDiscovered, inkRatio = 1) {
      const { stars, edges } = entry;
      const totalEdges = edges.length;
      const traceProgress = isDiscovered ? MathUtils.clamp(glowAnim * 1.25, 0, 1) : 0;

      const isVeiled = Boolean(entry.hiddenPattern && !isDiscovered);

      ctx.save();

      // 1. Base guide edges fade gently for standard constellations; hidden zodiac conceals lines until discovered
      if (isVeiled) {
        const veilAlpha = (0.28 + 0.14 * Math.sin((CosmosLayer.elapsed || 0) * 2.6)).toFixed(3);
        DrawUtils.drawCircle(ctx, cx, cy, scale * 0.9, {
          stroke: `rgba(192, 132, 252, ${veilAlpha})`,
          lineWidth: 1,
          dash: [2, 4],
        });
        ctx.font = `700 ${Math.max(8, Math.round(scale * 0.75))}px "Palatino Linotype", Georgia, serif`;
        ctx.fillStyle = 'rgba(216, 180, 254, 0.52)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', cx, cy + 1);
      } else {
        const guideAlpha = isDiscovered ? 0.28 : 0.05 + 0.19 * MathUtils.clamp(inkRatio, 0, 1);
        ctx.strokeStyle = isDiscovered
          ? `rgba(212, 175, 55, ${guideAlpha.toFixed(3)})`
          : `rgba(230, 222, 200, ${guideAlpha.toFixed(3)})`;
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        for (let i = 0; i < edges.length; i++) {
          const a = stars[edges[i][0]];
          const b = stars[edges[i][1]];
          ctx.moveTo(cx + a.x * scale, cy + a.y * scale);
          ctx.lineTo(cx + b.x * scale, cy + b.y * scale);
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 2. Animated glowing constellation lines when discovered/aligned
      if (isDiscovered && traceProgress > 0) {
        ctx.strokeStyle = isAligned ? PALETTE.goldBright : PALETTE.gold;
        ctx.lineWidth = isAligned ? 1.85 : 1.35;
        ctx.shadowColor = 'rgba(242, 212, 121, 0.85)';
        ctx.shadowBlur = isAligned ? 9 : 4;

        const exactEdgePos = traceProgress * totalEdges;
        ctx.beginPath();
        for (let i = 0; i < totalEdges; i++) {
          if (i >= exactEdgePos) break;
          const segT = Math.min(1, exactEdgePos - i);
          const a = stars[edges[i][0]];
          const b = stars[edges[i][1]];
          const ax = cx + a.x * scale;
          const ay = cy + a.y * scale;
          const bx = cx + MathUtils.lerp(a.x, b.x, segT) * scale;
          const by = cy + MathUtils.lerp(a.y, b.y, segT) * scale;
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
      }

      // 3. Connected stars
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const sx = cx + s.x * scale;
        const sy = cy + s.y * scale;
        const starSize = s.major ? 2.4 : 1.55;

        if (isDiscovered && s.major) {
          DrawUtils.drawStarSparkle(
            ctx,
            sx,
            sy,
            starSize * 0.85,
            isAligned ? 0.95 : 0.72,
            PALETTE.goldBright
          );
        } else {
          DrawUtils.drawCircle(ctx, sx, sy, starSize, {
            fill: isDiscovered ? PALETTE.ivory : 'rgba(230, 222, 200, 0.5)',
          });
        }
      }

      ctx.restore();
    },

    drawNameLabel(ctx, x, y, r, entry, board) {
      const fontSize = MathUtils.clamp(Math.round(r * 0.62), 8, 11);
      const isTop = y < board.cy;
      const labelY = isTop ? y - r - fontSize * 0.85 : y + r + fontSize * 0.9;
      const text = entry.discovered
        ? entry.name.toUpperCase()
        : entry.hiddenPattern
          ? 'HIDDEN SIGN'
          : '···';

      ctx.save();
      ctx.font = `700 ${fontSize}px "Palatino Linotype", "Book Antiqua", Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle =
        entry.status === 'aligned'
          ? PALETTE.goldDeep
          : entry.discovered
            ? PALETTE.navyDeep
            : 'rgba(78, 63, 47, 0.58)';
      ctx.fillText(text, x, labelY);
      ctx.restore();
    },

    renderDiscoveryBanner(ctx, board) {
      const banner = ConstellationSystem.activeBanner;
      if (!banner) return;

      const fadeIn = MathUtils.clamp((3.1 - banner.timer) * 4, 0, 1);
      const fadeOut = MathUtils.clamp(banner.timer * 2.2, 0, 1);
      const alpha = Math.min(fadeIn, fadeOut);
      if (alpha <= 0.01) return;

      const { y, width, cx } = board;
      const inset = Math.max(11, Math.min(width, board.height) * 0.028);
      const bannerW = Math.min(width - inset * 4, 340);
      const bannerH = 40;
      const bx = cx - bannerW * 0.5;
      const by = y + inset + 32;

      ctx.save();
      ctx.globalAlpha = alpha;
      DrawUtils.drawRoundedRect(ctx, bx, by, bannerW, bannerH, 9, {
        fill: 'rgba(11, 19, 43, 0.92)',
        stroke: banner.isHarmony ? PALETTE.goldBright : PALETTE.gold,
        lineWidth: 1.5,
        shadowColor: 'rgba(4, 8, 22, 0.48)',
        shadowBlur: 16,
        shadowOffsetY: 5,
      });

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 9px "Segoe UI", system-ui, sans-serif';
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText(banner.kicker.toUpperCase(), cx, by + 13);

      ctx.font = '700 13px "Palatino Linotype", "Book Antiqua", Georgia, serif';
      ctx.fillStyle = PALETTE.ivory;
      ctx.fillText(`✦  ${banner.title}  ✦`, cx, by + 28);
      ctx.restore();
    },

    renderDiscoveredTracker(ctx, board) {
      const { y, width, height, cx } = board;
      if (width < 420 || height < 350) return;

      const inset = Math.max(11, Math.min(width, height) * 0.028);
      const trackerY = y + height - inset - 32;
      const fontSize = MathUtils.clamp(Math.round(width * 0.0145), 9, 11);

      ctx.save();
      ctx.font = `700 ${fontSize}px "Palatino Linotype", "Book Antiqua", Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const items = ConstellationSystem.entries;
      const spacing = Math.min(108, (width - inset * 4) / items.length);
      const startX = cx - ((items.length - 1) * spacing) * 0.5;

      for (let i = 0; i < items.length; i++) {
        const e = items[i];
        const ix = startX + i * spacing;
        const label = e.discovered
          ? `✦ ${e.name}`
          : e.hiddenPattern
            ? '◇ Occulted'
            : `◇ ${e.name}`;
        ctx.fillStyle =
          e.status === 'aligned'
            ? PALETTE.goldDeep
            : e.discovered
              ? PALETTE.navyDeep
              : 'rgba(78, 63, 47, 0.42)';
        ctx.fillText(label, ix, trackerY);
      }
      ctx.restore();
    },
  };

  /* =========================================================================
     9d. Level Progression Manager & Celestial Sky Portal System
     ========================================================================= */
  const LevelManager = {
    LEVELS: [
      {
        id: 'level-1-awakening',
        roman: 'I',
        label: 'I · Awakening',
        title: 'Level 1: Celestial Awakening',
        inkSeconds: 120,
        wheelStart: { outer: 0, middle: MathUtils.TAU / 12, inner: -MathUtils.TAU / 6 },
        mirrorStarts: [Math.PI / 2, Math.PI / 2, (3 * Math.PI) / 2, (7 * Math.PI) / 4],
        activeWheelIds: ['middle'],
        activeMirrorIds: ['M1'],
        activeConstellations: ['lyra'],
        isTutorial: true,
        visualHints: false,
        theme: {
          id: 'dawn',
          skyStops: ['#1b2a4a', '#111b36', '#070b18'],
          accentGlow: null,
          orbitRings: false,
          boardWash: null,
          headerLeft: 'FOLIO I · SPHAERA CAELESTIS',
          headerRight: 'DECLINATIO XXIII° XXVII′',
          footerText: 'TABULA ASTRONOMICA  ◆  CALIBRATIO HORIZONTIS',
        },
      },
      {
        id: 'level-2-astral',
        roman: 'II',
        label: 'II · Astral',
        title: 'Level 2: Astral Alignment',
        inkSeconds: 95,
        wheelStart: { outer: MathUtils.TAU / 4, middle: MathUtils.TAU / 6, inner: 0 },
        mirrorStarts: [Math.PI / 2, Math.PI / 4, (5 * Math.PI) / 4, (3 * Math.PI) / 2],
        activeWheelIds: ['outer', 'middle'],
        activeMirrorIds: ['M1', 'M2'],
        activeConstellations: ['lyra', 'draco'],
        isTutorial: false,
        visualHints: true,
        theme: {
          id: 'astral',
          skyStops: ['#22306a', '#151944', '#080a1f'],
          accentGlow: 'rgba(99, 179, 237, 0.2)',
          secondaryGlow: 'rgba(139, 92, 246, 0.16)',
          orbitRings: true,
          boardWash: 'rgba(165, 196, 232, 0.16)',
          headerLeft: 'FOLIO II · CONIUNCTIO ASTRALIS',
          headerRight: 'ASCENSIO RECTA XIIh XLm',
          footerText: 'SPECULUM ASTRALE  ◆  HARMONIA BINARIA',
        },
      },
      {
        id: 'level-3-zodiac',
        roman: 'III',
        label: 'III · Zodiac',
        title: 'Level 3: The Hidden Zodiac',
        inkSeconds: 80,
        wheelStart: { outer: MathUtils.TAU / 3, middle: MathUtils.TAU / 6, inner: -MathUtils.TAU / 3 },
        mirrorStarts: [Math.PI / 4, Math.PI / 4, (3 * Math.PI) / 2, (7 * Math.PI) / 4],
        activeWheelIds: ['outer', 'middle', 'inner'],
        activeMirrorIds: ['M1', 'M2', 'M3'],
        mirrorLinks: {
          M1: ['M2'],
          M2: ['M1'],
          M3: ['M3', 'M2'],
        },
        mirrorSourceRings: {
          M1: 'middle',
          M2: 'outer',
          M3: 'inner',
        },
        activeConstellations: ['scorpius', 'aquarius', 'sagittarius'],
        hiddenConstellations: true,
        isTutorial: false,
        visualHints: false,
        theme: {
          id: 'zodiac',
          zodiacWheel: true,
          skyStops: ['#2a183b', '#171130', '#070614'],
          accentGlow: 'rgba(192, 132, 252, 0.2)',
          secondaryGlow: 'rgba(212, 175, 55, 0.16)',
          orbitRings: true,
          boardWash: 'rgba(196, 158, 212, 0.14)',
          headerLeft: 'FOLIO III · ZODIACUS OCCULTUS',
          headerRight: 'SOLSTITIUM · XII SIGNIS',
          footerText: 'ARCANUM ZODIACALE  ◆  CAELUM REVELATUM',
        },
      },
      {
        id: 'level-4-shattered',
        roman: 'IV',
        label: 'IV · Shattered',
        title: 'Level 4: The Shattered Heavens',
        inkSeconds: 90,
        inkDrainMultiplier: 1.5,
        maxHints: 2,
        wheelStart: { outer: MathUtils.TAU / 3, middle: MathUtils.TAU / 4, inner: -MathUtils.TAU / 3 },
        mirrorStarts: [Math.PI / 2, (7 * Math.PI) / 4, (3 * Math.PI) / 2, Math.PI],
        activeWheelIds: ['outer', 'middle', 'inner'],
        activeMirrorIds: ['M1', 'M2', 'M3', 'M4'],
        mirrorLinks: {
          M1: ['M2', 'M4'],
          M2: ['M1'],
          M3: ['M3', 'M2'],
          M4: ['M4'],
        },
        mirrorSourceRings: {
          M1: 'middle',
          M2: 'outer',
          M3: 'inner',
          M4: 'outer',
        },
        mirrorTargets: {
          M1: (5 * Math.PI) / 4, // 225°
          M2: (3 * Math.PI) / 4, // 135°
          M3: Math.PI / 4, // 45°
          M4: (7 * Math.PI) / 4, // 315°
        },
        activeConstellations: ['andromeda', 'pegasus', 'perseus', 'hydra'],
        hiddenConstellations: true,
        isTutorial: false,
        visualHints: false,
        theme: {
          id: 'shattered',
          shattered: true,
          skyStops: ['#2e1529', '#191032', '#050510'],
          accentGlow: 'rgba(244, 114, 182, 0.19)',
          secondaryGlow: 'rgba(56, 189, 248, 0.2)',
          orbitRings: true,
          boardWash: 'rgba(186, 152, 224, 0.16)',
          headerLeft: 'FOLIO IV · CAELUM FRACTUM',
          headerRight: 'RIFT IV · CDL° / CCXXV°',
          footerText: 'FRACTURA CAELESTIS  ◆  ULTIMA HARMONIA',
        },
      },
      {
        id: 'level-5-grand',
        roman: 'V',
        label: 'V · Grand',
        title: 'Level 5: The Grand Planisphere',
        inkSeconds: 60,
        inkDrainMultiplier: 1.1,
        maxHints: 1,
        wheelStart: {
          outer: Math.PI,
          middle: (5 * Math.PI) / 6,
          inner: MathUtils.TAU / 6,
          hub: Math.PI,
        },
        mirrorStarts: [0, (3 * Math.PI) / 2, (3 * Math.PI) / 4, Math.PI / 2],
        activeWheelIds: ['outer', 'middle', 'inner'],
        activeMirrorIds: ['M1', 'M2', 'M3', 'M4'],
        mirrorLinks: {
          M1: ['M2'],
          M2: ['M1', 'M2'],
          M3: ['M3', 'M2'],
          M4: ['M4', 'M1'],
        },
        mirrorSourceRings: {
          M1: 'middle',
          M2: 'outer',
          M3: 'inner',
          M4: 'outer',
        },
        mirrorTargets: {
          M1: Math.PI, // 180°
          M2: (3 * Math.PI) / 4, // 135°
          M3: Math.PI / 4, // 45°
          M4: (7 * Math.PI) / 4, // 315°
        },
        requiresHubAlignment: true,
        hubTargetAngle: 0,
        activeConstellations: ['corona', 'auriga', 'centaurus', 'phoenix'],
        hiddenConstellations: true,
        isTutorial: false,
        visualHints: false,
        isFinale: true,
        theme: {
          id: 'grand',
          shattered: true,
          zodiacWheel: true,
          skyStops: ['#251c48', '#11163a', '#040510'],
          accentGlow: 'rgba(242, 212, 121, 0.22)',
          secondaryGlow: 'rgba(96, 165, 250, 0.22)',
          orbitRings: true,
          boardWash: 'rgba(222, 198, 134, 0.16)',
          headerLeft: 'FOLIO V · PLANISPHAERIUM MAGNUM',
          headerRight: 'HARMONIA UNIVERSA · CCCLX°',
          footerText: 'OPUS MAGNUM CAELESTE  ◆  PORTA AETERNITATIS',
        },
      },
    ],
    currentIndex: 0,
    completedLevelIds: new Set(),
    completedRecords: {},
    listeners: [],
    lastCompletion: null,

    loadProgress() {
      try {
        const raw = localStorage.getItem(CONFIG.progressStorageKey);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.completedIds)) {
          const validIds = new Set(this.LEVELS.map((lvl) => lvl.id));
          this.completedLevelIds = new Set(
            parsed.completedIds.filter((id) => validIds.has(id))
          );
        }
        if (parsed && parsed.records && typeof parsed.records === 'object') {
          this.completedRecords = { ...parsed.records };
        }
        if (parsed && typeof parsed.selectedIndex === 'number' && this.isLevelUnlocked(parsed.selectedIndex)) {
          this.currentIndex = parsed.selectedIndex;
        } else {
          this.currentIndex = this.getHighestUnlockedIndex();
        }
      } catch {
        // Fallback safely if localStorage is unavailable or malformed
      }
    },

    saveProgress() {
      try {
        const payload = {
          selectedIndex: this.currentIndex,
          completedIds: Array.from(this.completedLevelIds),
          records: this.completedRecords,
          updatedAt: Date.now(),
        };
        localStorage.setItem(CONFIG.progressStorageKey, JSON.stringify(payload));
      } catch {
        // Ignore storage quota / privacy mode errors cleanly
      }
    },

    isLevelCompleted(levelId) {
      return this.completedLevelIds.has(levelId);
    },

    isLevelUnlocked(index) {
      if (index <= 0) return true;
      if (index >= this.LEVELS.length) return false;
      const lvl = this.LEVELS[index];
      const prev = this.LEVELS[index - 1];
      return this.isLevelCompleted(prev.id) || this.isLevelCompleted(lvl.id);
    },

    getHighestUnlockedIndex() {
      for (let i = 0; i < this.LEVELS.length; i++) {
        if (!this.isLevelCompleted(this.LEVELS[i].id) && this.isLevelUnlocked(i)) {
          return i;
        }
      }
      return 0;
    },

    getCampaignSummary() {
      let totalBestTimeSeconds = 0;
      let inkSum = 0;
      let inkSamples = 0;
      let totalConstellations = 0;
      let chartedConstellations = 0;

      for (let i = 0; i < this.LEVELS.length; i++) {
        const lvl = this.LEVELS[i];
        const constCount = Array.isArray(lvl.activeConstellations) ? lvl.activeConstellations.length : 0;
        totalConstellations += constCount;
        const rec = this.completedRecords[lvl.id];
        if (this.isLevelCompleted(lvl.id)) {
          chartedConstellations += constCount;
          if (rec) {
            totalBestTimeSeconds += rec.bestTimeSeconds || 0;
            inkSum += rec.bestInkPct || 0;
            inkSamples += 1;
          }
        }
      }

      return {
        completedCount: this.completedLevelIds.size,
        totalLevels: this.LEVELS.length,
        totalConstellations,
        chartedConstellations,
        totalBestTimeSeconds,
        avgBestInkPct: inkSamples > 0 ? Math.round(inkSum / inkSamples) : 0,
      };
    },

    getCurrentLevel() {
      return this.LEVELS[this.currentIndex] || this.LEVELS[0];
    },

    getNextLevel() {
      return this.LEVELS[this.currentIndex + 1] || null;
    },

    hasNextLevel() {
      return this.currentIndex + 1 < this.LEVELS.length;
    },

    setLevel(index) {
      this.currentIndex = MathUtils.clamp(index, 0, this.LEVELS.length - 1);
      return this.getCurrentLevel();
    },

    advanceLevel() {
      if (this.hasNextLevel()) {
        this.currentIndex += 1;
      } else {
        this.currentIndex = 0;
      }
      return this.getCurrentLevel();
    },

    onLevelComplete(callback) {
      if (typeof callback === 'function') {
        this.listeners.push(callback);
      }
    },

    completeCurrentLevel(state) {
      const level = this.getCurrentLevel();
      this.completedLevelIds.add(level.id);
      const session = state && state.session ? state.session : {};
      const inkPreservedPct =
        session.inkMax > 0
          ? Math.max(0, Math.ceil((session.inkRemaining / session.inkMax) * 100))
          : 0;

      const prev = this.completedRecords[level.id];
      const elapsedSeconds = session.elapsedSeconds || 0;
      this.completedRecords[level.id] = {
        levelId: level.id,
        title: level.title || level.label,
        bestInkPct: prev ? Math.max(prev.bestInkPct || 0, inkPreservedPct) : inkPreservedPct,
        bestTimeSeconds: prev
          ? Math.min(prev.bestTimeSeconds || elapsedSeconds, elapsedSeconds)
          : elapsedSeconds,
        completedAt: Date.now(),
      };
      this.saveProgress();

      const payload = {
        levelId: level.id,
        levelIndex: this.currentIndex,
        levelLabel: level.label,
        levelTitle: level.title || level.label,
        elapsedSeconds,
        inkPreservedPct,
        hasNextLevel: this.hasNextLevel(),
      };
      this.lastCompletion = payload;

      for (let i = 0; i < this.listeners.length; i++) {
        this.listeners[i](payload);
      }
      try {
        document.dispatchEvent(new CustomEvent('planisphere:levelcomplete', { detail: payload }));
      } catch {
        // Ignore if CustomEvent unavailable
      }
      return payload;
    },
  };

  const SkyPortal = {
    state: 'inactive', // 'inactive' | 'opening' | 'open' | 'entering' | 'entered'
    isUnlocked: false,
    openProgress: 0,
    enterProgress: 0,
    hovered: false,
    elapsed: 0,

    reset() {
      this.state = 'inactive';
      this.isUnlocked = false;
      this.openProgress = 0;
      this.enterProgress = 0;
      this.hovered = false;
      this.elapsed = 0;
    },

    unlock() {
      if (this.isUnlocked) return false;
      this.isUnlocked = true;
      this.state = 'opening';
      this.openProgress = 0;
      this.enterProgress = 0;
      SoundEngine.playPortalOpen();
      return true;
    },

    canEnter() {
      return (
        this.isUnlocked &&
        (this.state === 'open' || (this.state === 'opening' && this.openProgress >= 0.7))
      );
    },

    enter() {
      if (!this.canEnter()) return false;
      this.state = 'entering';
      this.enterProgress = 0;
      this.hovered = false;
      SoundEngine.playPortalEnter();
      return true;
    },

    hitTest(px, py, cx, cy, puzzleRadius) {
      if (!this.canEnter() || puzzleRadius <= 0) return false;
      return MathUtils.distance(px, py, cx, cy) <= puzzleRadius * 0.38;
    },

    update(dt) {
      this.elapsed += dt;

      if (this.state === 'opening') {
        const openDur = LevelManager.getCurrentLevel()?.isFinale ? 1.45 : 0.95;
        this.openProgress = Math.min(1, this.openProgress + dt / openDur);
        if (this.openProgress >= 1) {
          this.state = 'open';
        }
      } else if (this.state === 'entering') {
        const enterDur = LevelManager.getCurrentLevel()?.isFinale ? 1.65 : 0.85;
        this.enterProgress = Math.min(1, this.enterProgress + dt / enterDur);
        if (this.enterProgress >= 1) {
          this.state = 'entered';
          return { completedEntry: true };
        }
      }
      return { completedEntry: false };
    },
  };

  const SkyPortalRenderer = {
    render(ctx, board) {
      const { cx, cy, puzzleRadius } = board;
      if (puzzleRadius <= 20) return;

      // Dormant portal seal ring when inactive
      if (!SkyPortal.isUnlocked) {
        DrawUtils.drawCircle(ctx, cx, cy, puzzleRadius * 0.22, {
          stroke: 'rgba(96, 165, 250, 0.2)',
          lineWidth: 1,
          dash: [3, 4],
        });
        return;
      }

      const currentLevel = LevelManager.getCurrentLevel();
      const isFinale = Boolean(currentLevel && currentLevel.isFinale);
      const easeOpen = 1 - Math.pow(1 - SkyPortal.openProgress, 3);
      const easeEnter = SkyPortal.enterProgress * SkyPortal.enterProgress;
      const baseR = puzzleRadius * (isFinale ? 0.43 : 0.38) * easeOpen;
      const portalR = baseR * (1 + easeEnter * (isFinale ? 2.25 : 1.85));
      const t = SkyPortal.elapsed;

      ctx.save();

      // Epic final portal-opening corona rays & shockwave rings
      if (isFinale && SkyPortal.state === 'opening') {
        const burstR = puzzleRadius * (0.28 + easeOpen * 0.95);
        ctx.save();
        ctx.globalAlpha = MathUtils.clamp((1 - SkyPortal.openProgress) * 0.85, 0, 0.85);
        DrawUtils.drawCircle(ctx, cx, cy, burstR, {
          stroke: PALETTE.goldBright,
          lineWidth: 2.6,
        });
        DrawUtils.drawCircle(ctx, cx, cy, burstR * 0.72, {
          stroke: PALETTE.portalCyan,
          lineWidth: 1.8,
          dash: [5, 5],
        });
        for (let ray = 0; ray < 12; ray++) {
          const ra = t * 0.85 + (ray / 12) * MathUtils.TAU;
          const pIn = MathUtils.polarToCartesian(cx, cy, portalR * 0.8, ra);
          const pOut = MathUtils.polarToCartesian(cx, cy, burstR * 1.12, ra);
          ctx.strokeStyle = ray % 2 === 0 ? PALETTE.goldBright : PALETTE.portalCyan;
          ctx.lineWidth = ray % 2 === 0 ? 1.8 : 1.2;
          ctx.beginPath();
          ctx.moveTo(pIn.x, pIn.y);
          ctx.lineTo(pOut.x, pOut.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 1. Outer golden & celestial-blue radiant aura
      const auraR = portalR * (isFinale ? 1.95 : 1.65);
      const aura = ctx.createRadialGradient(cx, cy, portalR * 0.15, cx, cy, auraR);
      aura.addColorStop(0, 'rgba(250, 246, 237, 0.95)');
      aura.addColorStop(0.32, isFinale ? 'rgba(186, 230, 253, 0.8)' : 'rgba(96, 165, 250, 0.72)');
      aura.addColorStop(0.65, isFinale ? 'rgba(242, 212, 121, 0.48)' : 'rgba(212, 175, 55, 0.38)');
      aura.addColorStop(1, 'rgba(37, 99, 235, 0)');
      DrawUtils.drawCircle(ctx, cx, cy, auraR, { fill: aura });

      // Grand Finale double counter-rotating celestial seal halos
      if (isFinale && SkyPortal.state !== 'entering') {
        const sealR1 = portalR * 1.18;
        const sealR2 = portalR * 1.38;
        DrawUtils.drawCircle(ctx, cx, cy, sealR1, {
          stroke: 'rgba(242, 212, 121, 0.72)',
          lineWidth: 1.5,
          dash: [6, 4],
        });
        DrawUtils.drawCircle(ctx, cx, cy, sealR2, {
          stroke: 'rgba(186, 230, 253, 0.56)',
          lineWidth: 1.2,
          dash: [3, 6],
        });
        for (let k = 0; k < 12; k++) {
          const ka = t * (k % 2 === 0 ? 0.45 : -0.35) + (k / 12) * MathUtils.TAU;
          const kPos = MathUtils.polarToCartesian(cx, cy, k % 2 === 0 ? sealR1 : sealR2, ka);
          DrawUtils.drawStarSparkle(
            ctx,
            kPos.x,
            kPos.y,
            2.2,
            0.82,
            k % 2 === 0 ? PALETTE.goldBright : PALETTE.portalCyan
          );
        }
      }

      // 2. Deep cosmic portal core gradient
      const coreGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, portalR);
      coreGrad.addColorStop(0, '#faf6ed');
      coreGrad.addColorStop(0.28, PALETTE.portalCyan);
      coreGrad.addColorStop(0.62, PALETTE.portalSky);
      coreGrad.addColorStop(0.88, PALETTE.portalBlue);
      coreGrad.addColorStop(1, PALETTE.navyDeep);

      DrawUtils.drawCircle(ctx, cx, cy, portalR, {
        fill: coreGrad,
        stroke: SkyPortal.hovered ? PALETTE.ivory : PALETTE.goldBright,
        lineWidth: SkyPortal.hovered ? 3 : 2.2,
      });

      // 3. Swirling golden and blue vortex arcs
      const vortexRings = isFinale ? 4 : 3;
      for (let ring = 0; ring < vortexRings; ring++) {
        const ringR = portalR * (isFinale ? 0.34 + ring * 0.18 : 0.45 + ring * 0.22);
        const dir = ring % 2 === 0 ? 1 : -1;
        const spin = t * (1.4 + ring * 0.55) * dir;
        ctx.strokeStyle =
          ring % 2 === 1 ? 'rgba(242, 212, 121, 0.88)' : 'rgba(186, 230, 253, 0.84)';
        ctx.lineWidth = ring === 1 ? 2.1 : 1.5;

        for (let seg = 0; seg < 3; seg++) {
          const a0 = spin + (seg * MathUtils.TAU) / 3;
          ctx.beginPath();
          ctx.arc(cx, cy, ringR, a0, a0 + 1.15);
          ctx.stroke();
        }
      }

      // 4. Orbiting golden and sapphire starlight particles around portal rim
      const particleCount = isFinale ? 16 : 10;
      for (let p = 0; p < particleCount; p++) {
        const orbitA = t * (isFinale ? 1.9 : 1.6) + (p / particleCount) * MathUtils.TAU;
        const orbitR = portalR * (0.76 + 0.16 * Math.sin(t * 3 + p));
        const pos = MathUtils.polarToCartesian(cx, cy, orbitR, orbitA);
        DrawUtils.drawCircle(ctx, pos.x, pos.y, p % 2 === 0 ? 2.5 : 1.85, {
          fill: p % 2 === 0 ? PALETTE.goldBright : PALETTE.portalCyan,
        });
      }

      // 5. Interactive gateway prompt when open and ready to enter
      if (SkyPortal.canEnter() && SkyPortal.state !== 'entering') {
        const pulse = 0.8 + 0.2 * Math.sin(t * 4);
        const fontSize = MathUtils.clamp(Math.round(portalR * (isFinale ? 0.18 : 0.22)), 9, 13);
        ctx.globalAlpha = pulse;
        ctx.font = `700 ${fontSize}px "Palatino Linotype", "Book Antiqua", Georgia, serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = PALETTE.navyDeep;
        ctx.fillText(isFinale ? 'GRAND PORTAL' : 'ENTER', cx, cy + 1);
      }

      // 6. Celebratory celestial seal waves & epic ascension flare during portal entry transition
      if (SkyPortal.state === 'entering') {
        const waveCount = isFinale ? 3 : 1;
        for (let w = 0; w < waveCount; w++) {
          const waveR = puzzleRadius * (0.3 + easeEnter * (1.18 + w * 0.24));
          ctx.globalAlpha = MathUtils.clamp((1 - easeEnter) * (0.9 - w * 0.18), 0, 0.9);
          DrawUtils.drawCircle(ctx, cx, cy, waveR, {
            stroke: w % 2 === 0 ? PALETTE.goldBright : PALETTE.portalCyan,
            lineWidth: w === 0 ? 2.6 : 1.7,
            dash: w === 1 ? [6, 5] : undefined,
          });
        }

        const primaryWaveR = puzzleRadius * (0.3 + easeEnter * 1.32);
        const rayCount = isFinale ? 12 : 8;
        ctx.globalAlpha = MathUtils.clamp((1 - easeEnter * 0.7) * 0.92, 0, 0.92);
        for (let r = 0; r < rayCount; r++) {
          const rayAngle = t * 2.1 + (r * MathUtils.TAU) / rayCount;
          const p0 = MathUtils.polarToCartesian(cx, cy, portalR * 0.45, rayAngle);
          const p1 = MathUtils.polarToCartesian(cx, cy, primaryWaveR * (isFinale ? 1.25 : 1.06), rayAngle);
          ctx.strokeStyle = r % 2 === 0 ? PALETTE.goldBright : PALETTE.portalCyan;
          ctx.lineWidth = isFinale ? 2.2 : r % 2 === 0 ? 1.8 : 1.3;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }

        ctx.globalAlpha = MathUtils.clamp(easeEnter * 0.9, 0, 0.9);
        DrawUtils.drawCircle(ctx, cx, cy, puzzleRadius * (0.6 + easeEnter * (isFinale ? 1.85 : 1.4)), {
          fill: 'rgba(250, 246, 237, 0.94)',
        });
      }

      ctx.restore();
    },
  };

  /* =========================================================================
     9e. Interactive Tutorial & Level Visual Hint System
     ========================================================================= */
  const TutorialGuide = {
    getStepInfo(state) {
      const level = LevelManager.getCurrentLevel();
      if (!level || !state || state.mode !== GAME_STATES.ACTIVE) {
        return null;
      }

      if (
        !level.isTutorial &&
        !level.visualHints &&
        state.session &&
        state.session.hintActiveTimer > 0 &&
        state.session.activeHintInfo
      ) {
        return state.session.activeHintInfo;
      }

      if (!level.isTutorial && !level.visualHints) {
        return null;
      }

      if (SkyPortal.isUnlocked) {
        if (SkyPortal.state === 'entering' || SkyPortal.state === 'entered') {
          return null;
        }
        return level.isTutorial
          ? {
              step: 3,
              total: 3,
              title: 'Step 3 of 3 · Enter the Sky Portal',
              hint: 'Lyra is harmonized! Click the glowing Sky Portal at the center.',
              target: 'portal',
            }
          : {
              title: 'Astral Harmony · Portal Unlocked',
              hint: 'Lyra and Draco are aligned! Click the glowing center Sky Portal.',
              target: 'portal',
              isHint: true,
            };
      }

      const m1 = MirrorPanels.getById('M1');

      if (level.isTutorial) {
        if (m1 && !m1.wheelAligned) {
          return {
            step: 1,
            total: 3,
            title: 'Step 1 of 3 · Align the Star Wheel',
            hint: 'Drag the gold star wheel (or use Rotate CCW / Q) until its beam hits Mirror I.',
            target: 'middle',
            mirrorId: 'M1',
          };
        }
        return {
          step: 2,
          total: 3,
          title: 'Step 2 of 3 · Rotate Mirror I',
          hint: 'Click Switch SW I twice to turn Mirror I to 180° onto Lyra.',
          target: 'switch',
          mirrorId: 'M1',
        };
      }

      // Level 2 visual hint progression across both rings, switches & constellations
      const m2 = MirrorPanels.getById('M2');
      if (m1 && !m1.isAligned) {
        if (!m1.wheelAligned) {
          return {
            title: 'Astral Hint · Alignment I of II (Lyra)',
            hint: 'Rotate the middle Constellation Ring until starlight reaches Mirror I.',
            target: 'middle',
            mirrorId: 'M1',
            isHint: true,
          };
        }
        return {
          title: 'Astral Hint · Switch SW I (Lyra)',
          hint: 'Click Switch SW I to turn Mirror I toward the glowing blue tick (180°).',
          target: 'switch',
          mirrorId: 'M1',
          isHint: true,
        };
      }

      if (m2 && !m2.isAligned) {
        if (!m2.wheelAligned) {
          return {
            title: 'Astral Hint · Alignment II of II (Draco)',
            hint: 'Now drag the Outer Celestial Ring so its emitter hits Mirror II.',
            target: 'outer',
            mirrorId: 'M2',
            isHint: true,
          };
        }
        return {
          title: 'Astral Hint · Switch SW II (Draco)',
          hint: 'Click Switch SW II to angle Mirror II toward the blue sightline (180°).',
          target: 'switch',
          mirrorId: 'M2',
          isHint: true,
        };
      }

      return null;
    },

    render(ctx, board, state) {
      const info = this.getStepInfo(state);
      if (!info || board.puzzleRadius <= 20) return;

      const t = CosmosLayer.elapsed || 0;
      const pulse = 0.5 + 0.5 * Math.sin(t * 4.2);
      const { cx, cy, puzzleRadius } = board;

      ctx.save();

      // 1. Subtle animated golden target ring on the relevant puzzle object
      if (info.target === 'middle' || info.target === 'wheel') {
        DrawUtils.drawCircle(ctx, cx, cy, puzzleRadius * (0.64 + 0.025 * pulse), {
          stroke: `rgba(242, 212, 121, ${(0.35 + 0.45 * pulse).toFixed(3)})`,
          lineWidth: 2,
          dash: [6, 5],
        });
      } else if (info.target === 'outer') {
        DrawUtils.drawCircle(ctx, cx, cy, puzzleRadius * (0.9 + 0.02 * pulse), {
          stroke: `rgba(186, 230, 253, ${(0.35 + 0.42 * pulse).toFixed(3)})`,
          lineWidth: 2,
          dash: [7, 5],
        });
      } else if (info.target === 'inner') {
        DrawUtils.drawCircle(ctx, cx, cy, puzzleRadius * (0.3 + 0.02 * pulse), {
          stroke: `rgba(244, 114, 182, ${(0.4 + 0.42 * pulse).toFixed(3)})`,
          lineWidth: 2,
          dash: [5, 4],
        });
      } else if (info.target === 'hub') {
        DrawUtils.drawCircle(ctx, cx, cy, puzzleRadius * (0.21 + 0.02 * pulse), {
          stroke: `rgba(242, 212, 121, ${(0.55 + 0.42 * pulse).toFixed(3)})`,
          lineWidth: 2.4,
        });
      } else if (info.target === 'switch') {
        const panel = MirrorPanels.getById(info.switchId || info.mirrorId || 'M1');
        if (panel) {
          const geom = MirrorPanels.getStationGeometry(panel, board);
          DrawUtils.drawCircle(
            ctx,
            geom.switchPos.x,
            geom.switchPos.y,
            geom.switchRadius * (1.75 + 0.35 * pulse),
            {
              stroke: `rgba(242, 212, 121, ${(0.45 + 0.45 * pulse).toFixed(3)})`,
              lineWidth: 2.2,
              dash: [4, 4],
            }
          );
        }
      } else if (info.target === 'portal') {
        DrawUtils.drawCircle(ctx, cx, cy, puzzleRadius * (0.43 + 0.04 * pulse), {
          stroke: `rgba(186, 230, 253, ${(0.48 + 0.42 * pulse).toFixed(3)})`,
          lineWidth: 2.2,
        });
      }

      // 2. Interactive instruction / hint banner inside the parchment top margin
      // Yield cleanly while a constellation discovery announcement banner is active
      if (!ConstellationSystem.activeBanner) {
        const inset = Math.max(11, Math.min(board.width, board.height) * 0.028);
        const bannerW = Math.min(board.width - inset * 3, 470);
        const bannerH = 38;
        const bx = cx - bannerW * 0.5;
        const by = board.y + inset + 26;

        DrawUtils.drawRoundedRect(ctx, bx, by, bannerW, bannerH, 9, {
          fill: info.isHint ? 'rgba(17, 25, 62, 0.92)' : 'rgba(11, 19, 43, 0.9)',
          stroke: info.isHint ? PALETTE.portalSky : PALETTE.gold,
          lineWidth: 1.3,
          shadowColor: 'rgba(4, 8, 22, 0.4)',
          shadowBlur: 14,
          shadowOffsetY: 4,
        });

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 9.5px "Palatino Linotype", "Book Antiqua", Georgia, serif';
        ctx.fillStyle = info.isHint ? PALETTE.portalCyan : PALETTE.goldBright;
        ctx.fillText(info.title.toUpperCase(), cx, by + 12.5);

        const hintFontSize = bannerW < 360 ? 10 : 11;
        ctx.font = `500 ${hintFontSize}px "Segoe UI", system-ui, sans-serif`;
        ctx.fillStyle = PALETTE.ivory;
        ctx.fillText(info.hint, cx, by + 26.5, bannerW - 18);
      }

      ctx.restore();
    },
  };

  /* =========================================================================
     10. Phase 2–10: Centered 2D Parchment Game Board & Sky Portal Gameplay
         (Input, Update, and Rendering cleanly separated)
     ========================================================================= */
  const GameBoardScene = PhaseRegistry.register({
    id: 'phase-10-sky-portal',
    hoveringPuzzleArea: false,
    pulseWave: 0,
    inspectFlash: 0,
    lastDragTime: 0,

    init(game) {
      ConstellationSystem.init();
      this.resetBoardState(game.state);
    },

    resetBoardState(state) {
      const level = LevelManager.getCurrentLevel();
      StarWheel.reset(level.wheelStart, level.activeWheelIds);
      MirrorPanels.reset(level.mirrorStarts, level.activeMirrorIds, {
        sourceRings: level.mirrorSourceRings,
        mirrorLinks: level.mirrorLinks,
        targetNormals: level.mirrorTargets,
      });
      ConstellationSystem.reset(level.activeConstellations, {
        hiddenConstellations: Boolean(level.hiddenConstellations),
      });
      SkyPortal.reset();
      FXParticles.reset();
      this.pulseWave = 0;
      this.inspectFlash = 0;
      this.hubPromptShown = false;
      if (state && state.session) {
        state.session.levelLabel = level.label;
        state.session.elapsedSeconds = 0;
        state.session.inkMax = level.inkSeconds;
        state.session.inkRemaining = level.inkSeconds;
        state.session.completedSteps = 0;
        state.session.totalSteps = ConstellationSystem.entries.length;
        state.session.chartCompleted = false;
        state.session.portalUnlocked = false;
        state.session.hintsMax = level.maxHints || 0;
        state.session.hintsRemaining = level.maxHints || 0;
        state.session.hintActiveTimer = 0;
        state.session.activeHintInfo = null;
      }
      this.updateStatusReadout(state);
      HudController.resetSessionNotifications();
      HudController.sync(state);
    },

    triggerLimitedHint(state) {
      if (!state || state.mode !== GAME_STATES.ACTIVE || !state.session) return false;
      if (state.session.hintsMax <= 0) return false;
      if (state.session.hintsRemaining <= 0) {
        GameApp.setStatusText('No Hints Remaining');
        this.lastStatusLabel = '';
        return false;
      }

      let nextHint = null;
      if (SkyPortal.isUnlocked) {
        nextHint = {
          title: `Limited Hint (${state.session.hintsRemaining - 1} left) · Portal Ready`,
          hint: 'All shattered constellations harmonized! Click the glowing Sky Portal.',
          target: 'portal',
          isHint: true,
        };
      } else {
        const active = MirrorPanels.getActivePanels();
        for (let i = 0; i < active.length; i++) {
          const p = active[i];
          if (p.isAligned) continue;
          if (!p.wheelAligned) {
            const ringNames = {
              outer: 'Outer Ring',
              middle: 'Middle Ring',
              inner: 'Inner Rete',
            };
            nextHint = {
              title: `Limited Hint (${state.session.hintsRemaining - 1} left) · Mirror ${p.roman}`,
              hint: `Rotate ${ringNames[p.sourceRing] || p.sourceRing} to align starlight onto Mirror ${p.roman}.`,
              target: p.sourceRing,
              mirrorId: p.id,
              isHint: true,
            };
          } else {
            const targetDeg = String(
              Math.round((MathUtils.normalizeAngle(p.targetNormal) * 180) / Math.PI) % 360
            ).padStart(3, '0');
            const feedingPanels = MirrorPanels.getActivePanels().filter((sw) =>
              MirrorPanels.getSwitchTargets(sw.id).some((t) => t.id === p.id)
            );
            const feedingSwitches = feedingPanels.map((sw) => `SW ${sw.roman}`).join(' / ');
            nextHint = {
              title: `Limited Hint (${state.session.hintsRemaining - 1} left) · Mirror ${p.roman} → ${targetDeg}°`,
              hint: `Use ${feedingSwitches} (45° steps) to orient Mirror ${p.roman} to the blue tick (${targetDeg}°).`,
              target: 'switch',
              mirrorId: p.id,
              switchId: feedingPanels[0] ? feedingPanels[0].id : p.id,
              isHint: true,
            };
          }
          break;
        }
      }

      if (!nextHint) {
        const curLevel = LevelManager.getCurrentLevel();
        if (curLevel && curLevel.requiresHubAlignment && !GameBoardScene.isHubKeystoneAligned()) {
          nextHint = {
            title: `Limited Hint (${state.session.hintsRemaining - 1} left) · Keystone Hub`,
            hint: 'Click or drag the Central Compass Hub to align its tip north (000°) and unlock the Grand Portal.',
            target: 'hub',
            isHint: true,
          };
        }
      }

      if (!nextHint) return false;
      state.session.hintsRemaining -= 1;
      state.session.hintActiveTimer = 7.0;
      state.session.activeHintInfo = nextHint;
      this.triggerInspectPulse();
      SoundEngine.playMirrorLock();
      GameApp.setStatusText(`Hint Revealed · ${state.session.hintsRemaining} left`);
      this.lastStatusLabel = '';
      HudController.sync(state);
      return true;
    },

    getInkRatio(state) {
      if (!state || !state.session || !state.session.inkMax) return 1;
      return MathUtils.clamp(state.session.inkRemaining / state.session.inkMax, 0, 1);
    },

    triggerSwitchToggle(switchId) {
      const toggled = MirrorPanels.toggleSwitch(switchId, performance.now());
      if (!toggled) return false;
      const targets = MirrorPanels.getSwitchTargets(switchId);
      const summary = targets
        .map((t) => {
          const deg = String(
            Math.round((MathUtils.normalizeAngle(t.targetAngle) * 180) / Math.PI) % 360
          ).padStart(3, '0');
          return `M ${t.roman} → ${deg}°`;
        })
        .join(' · ');
      const stateText = toggled.toggleActive ? 'ON' : 'OFF';
      GameApp.setStatusText(`SW ${toggled.roman} ${stateText} · ${summary}`);
      this.lastStatusLabel = '';

      if (Viewport && Viewport.board && Viewport.board.puzzleRadius > 20) {
        const swGeo = MirrorPanels.getStationGeometry(toggled, Viewport.board);
        FXParticles.spawnBurst(swGeo.switchPos.x, swGeo.switchPos.y, 7, 'gold', 46, 4.5);
        for (let i = 0; i < targets.length; i++) {
          const tGeo = MirrorPanels.getStationGeometry(targets[i], Viewport.board);
          FXParticles.spawnBurst(tGeo.mirrorPos.x, tGeo.mirrorPos.y, 6, 'cyan', 42, 4.5);
        }
      }
      return true;
    },

    isHubKeystoneAligned() {
      const level = LevelManager.getCurrentLevel();
      if (!level || !level.requiresHubAlignment) return true;
      const hub = StarWheel.layers.hub;
      return Boolean(
        hub &&
          !hub.isSnapping &&
          Math.abs(MathUtils.wrapAngleDelta(hub.angle - (level.hubTargetAngle || 0))) < 0.08
      );
    },

    triggerInspectPulse() {
      this.pulseWave = 1;
      this.inspectFlash = 1;
    },

    lastStatusLabel: '',
    lastBadgeLabel: '',

    updateStatusReadout(state) {
      if (!state || (state.mode !== GAME_STATES.ACTIVE && state.mode !== GAME_STATES.PAUSED)) {
        this.lastStatusLabel = '';
        this.lastBadgeLabel = '';
        return;
      }
      if (state.mode === GAME_STATES.PAUSED) {
        if (this.lastStatusLabel !== 'Paused') {
          GameApp.setStatusText('Paused');
          this.lastStatusLabel = 'Paused';
        }
        return;
      }
      const pos = StarWheel.getPositionInfo();
      if (pos) {
        const degStr = String(pos.degrees).padStart(3, '0');
        const nextStatus = `${pos.label} · ${degStr}°`;
        if (nextStatus !== this.lastStatusLabel) {
          GameApp.setStatusText(nextStatus);
          this.lastStatusLabel = nextStatus;
        }
        const shortNames = {
          outer: 'Outer',
          middle: 'Middle',
          inner: 'Inner',
          hub: 'Hub',
        };
        const nextBadge = `${shortNames[pos.id] || pos.id} · ${degStr}°`;
        if (nextBadge !== this.lastBadgeLabel) {
          const badge = document.getElementById('wheel-angle-badge');
          if (badge) badge.textContent = nextBadge;
          this.lastBadgeLabel = nextBadge;
        }
      }
    },

    syncWheelCursor(viewport, state) {
      if (!viewport.canvas) return;
      if (state.mode !== GAME_STATES.ACTIVE) {
        viewport.canvas.style.cursor = 'default';
        return;
      }
      if (StarWheel.draggingLayerId) {
        viewport.canvas.style.cursor = 'grabbing';
      } else if (SkyPortal.hovered || MirrorPanels.hoveredSwitchId || StarWheel.hoveredLayerId === 'hub') {
        viewport.canvas.style.cursor = 'pointer';
      } else if (MirrorPanels.hoveredMirrorId) {
        viewport.canvas.style.cursor = 'help';
      } else if (StarWheel.hoveredLayerId) {
        viewport.canvas.style.cursor = 'grab';
      } else {
        viewport.canvas.style.cursor = 'default';
      }
    },

    /* --- Input Handling --- */
    onInput(action, state, viewport) {
      if (
        (state.mode === GAME_STATES.GAME_OVER || state.mode === GAME_STATES.VICTORY) &&
        action.type === 'keydown' &&
        !action.event.repeat &&
        action.code === 'KeyR'
      ) {
        GameApp.restartChart();
        return;
      }

      if (state.mode !== GAME_STATES.ACTIVE && state.mode !== GAME_STATES.PAUSED) {
        this.hoveringPuzzleArea = false;
        StarWheel.hoveredLayerId = null;
        MirrorPanels.hoveredSwitchId = null;
        MirrorPanels.hoveredMirrorId = null;
        MirrorPanels.pressedSwitchId = null;
        this.syncWheelCursor(viewport, state);
        return;
      }

      if (MenuController.activeModalId) return;

      if (
        state.mode === GAME_STATES.ACTIVE &&
        (SkyPortal.state === 'entering' || SkyPortal.state === 'entered')
      ) {
        return;
      }

      const { cx, cy, puzzleRadius } = viewport.board;

      if (action.type === 'pointermove') {
        const dist = MathUtils.distance(action.pointer.x, action.pointer.y, cx, cy);
        this.hoveringPuzzleArea = dist <= puzzleRadius;

        if (state.mode === GAME_STATES.ACTIVE) {
          const now = performance.now();
          const dragDt = this.lastDragTime ? Math.max(0.004, (now - this.lastDragTime) / 1000) : 0.016;
          this.lastDragTime = now;

          if (StarWheel.draggingLayerId) {
            StarWheel.hoveredLayerId = StarWheel.draggingLayerId;
            SkyPortal.hovered = false;
            MirrorPanels.hoveredSwitchId = null;
            MirrorPanels.hoveredMirrorId = null;
            StarWheel.updateDrag(action.pointer.x, action.pointer.y, cx, cy, dragDt);
            this.updateStatusReadout(state);
          } else if (!MirrorPanels.pressedSwitchId) {
            SkyPortal.hovered = SkyPortal.hitTest(
              action.pointer.x,
              action.pointer.y,
              cx,
              cy,
              puzzleRadius
            );
            MirrorPanels.hoveredSwitchId = SkyPortal.hovered
              ? null
              : MirrorPanels.hitTestSwitch(action.pointer.x, action.pointer.y, viewport.board);
            MirrorPanels.hoveredMirrorId =
              SkyPortal.hovered || MirrorPanels.hoveredSwitchId
                ? null
                : MirrorPanels.hitTestMirror(action.pointer.x, action.pointer.y, viewport.board);
            StarWheel.hoveredLayerId =
              SkyPortal.hovered || MirrorPanels.hoveredSwitchId || MirrorPanels.hoveredMirrorId
                ? null
                : StarWheel.hitTest(action.pointer.x, action.pointer.y, cx, cy, puzzleRadius);
          }
          this.syncWheelCursor(viewport, state);
        }
      }

      if (action.type === 'pointerdown' && state.mode === GAME_STATES.ACTIVE) {
        if (StarWheel.draggingLayerId || MirrorPanels.pressedSwitchId) return;

        // 0. Check unlocked Sky Portal entry first
        if (SkyPortal.hitTest(action.pointer.x, action.pointer.y, cx, cy, puzzleRadius)) {
          if (SkyPortal.enter()) {
            GameApp.setStatusText('Entering Sky Portal…');
            this.lastStatusLabel = '';
            this.syncWheelCursor(viewport, state);
          }
          return;
        }

        // 1. Check Mirror Switch Medallions
        const switchId = MirrorPanels.hitTestSwitch(
          action.pointer.x,
          action.pointer.y,
          viewport.board
        );
        if (switchId) {
          MirrorPanels.pressedSwitchId = switchId;
          MirrorPanels.hoveredSwitchId = switchId;
          this.syncWheelCursor(viewport, state);
          return;
        }

        // 2. Check Mirror Housing inspection
        const mirrorId = MirrorPanels.hitTestMirror(
          action.pointer.x,
          action.pointer.y,
          viewport.board
        );
        if (mirrorId) {
          MirrorPanels.focusedMirrorId = mirrorId;
          const m = MirrorPanels.getById(mirrorId);
          if (m) {
            const deg = String(MirrorPanels.getOrientationDegrees(m)).padStart(3, '0');
            const swLabels = MirrorPanels.getActivePanels()
              .filter((sw) => MirrorPanels.getSwitchTargets(sw.id).some((t) => t.id === m.id))
              .map((sw) => `SW ${sw.roman}`)
              .join(' / ');
            GameApp.setStatusText(
              `Mirror ${m.roman} · ${deg}° (${swLabels ? `Click ${swLabels}` : 'Locked'})`
            );
            this.lastStatusLabel = '';
          }
          return;
        }

        // 3. Otherwise begin Star Wheel interaction
        this.lastDragTime = performance.now();
        const selected = StarWheel.beginDrag(
          action.pointer.x,
          action.pointer.y,
          cx,
          cy,
          puzzleRadius
        );
        if (selected) {
          StarWheel.hoveredLayerId = selected.id;
          this.inspectFlash = 0.65;
          this.updateStatusReadout(state);
          this.syncWheelCursor(viewport, state);
        }
      }

      if (action.type === 'pointerup') {
        if (MirrorPanels.pressedSwitchId) {
          const targetSwitchId = MirrorPanels.pressedSwitchId;
          MirrorPanels.pressedSwitchId = null;

          if (state.mode === GAME_STATES.ACTIVE) {
            const releaseSwitchId = MirrorPanels.hitTestSwitch(
              action.pointer.x,
              action.pointer.y,
              viewport.board
            );
            if (releaseSwitchId === targetSwitchId) {
              this.triggerSwitchToggle(targetSwitchId);
            }
            MirrorPanels.hoveredSwitchId = releaseSwitchId;
          }
          this.syncWheelCursor(viewport, state);
          return;
        }

        const { clickedHub, steppedLayer } = StarWheel.endDrag(action.pointer.x, cx);
        if (clickedHub) {
          this.triggerInspectPulse();
          if (LevelManager.getCurrentLevel()?.requiresHubAlignment) {
            if (this.isHubKeystoneAligned()) {
              SoundEngine.playConstellationChime();
              GameApp.setStatusText('Keystone Hub Aligned · 000°');
              this.lastStatusLabel = '';
            } else {
              this.updateStatusReadout(state);
            }
          } else {
            StarWheel.selectNextLayer();
            const diag = ConstellationSystem.detectIncorrectAlignment();
            if (diag.isMisaligned) {
              SoundEngine.playMisalignTone();
              GameApp.setStatusText(diag.message);
              this.lastStatusLabel = '';
            }
          }
        } else if (steppedLayer) {
          this.inspectFlash = 0.55;
        }
        if (state.mode === GAME_STATES.ACTIVE) {
          StarWheel.hoveredLayerId = StarWheel.hitTest(
            action.pointer.x,
            action.pointer.y,
            cx,
            cy,
            puzzleRadius
          );
          if (!clickedHub) {
            this.updateStatusReadout(state);
          }
        }
        this.syncWheelCursor(viewport, state);
      }

      if (action.type === 'keydown') {
        if (action.event.repeat) return; // Prevent multiple triggers on held key

        if (action.code === 'KeyR') {
          if (
            !MenuController.activeModalId &&
            SkyPortal.state !== 'entering' &&
            SkyPortal.state !== 'entered'
          ) {
            this.resetBoardState(state);
            HudController.sync(state);
          }
        } else if (state.mode === GAME_STATES.ACTIVE) {
          if (action.code === 'Enter' && SkyPortal.canEnter()) {
            action.event.preventDefault();
            if (SkyPortal.enter()) {
              GameApp.setStatusText('Entering Sky Portal…');
              this.lastStatusLabel = '';
            }
          } else if (action.code === 'ArrowLeft') {
            action.event.preventDefault();
            StarWheel.stepRotate(StarWheel.selectedLayerId, -1);
            this.updateStatusReadout(state);
          } else if (action.code === 'ArrowRight') {
            action.event.preventDefault();
            StarWheel.stepRotate(StarWheel.selectedLayerId, 1);
            this.updateStatusReadout(state);
          } else if (action.code === 'Digit1') {
            StarWheel.selectById('outer');
            this.updateStatusReadout(state);
          } else if (action.code === 'Digit2') {
            StarWheel.selectById('middle');
            this.updateStatusReadout(state);
          } else if (action.code === 'Digit3') {
            StarWheel.selectById('inner');
            this.updateStatusReadout(state);
          } else if (action.code === 'Digit4') {
            StarWheel.selectById('hub');
            this.updateStatusReadout(state);
          } else if (
            action.code === 'Digit5' ||
            action.code === 'Digit6' ||
            action.code === 'Digit7' ||
            action.code === 'Digit8'
          ) {
            const idx = Number(action.code.slice(-1)) - 5;
            const targetMirror = MirrorPanels.panels[idx];
            if (targetMirror) {
              this.triggerSwitchToggle(targetMirror.id);
            }
          } else if (action.code === 'KeyH') {
            this.triggerLimitedHint(state);
          }
        }
      }
    },

    /* --- Update Step --- */
    update(dt, state) {
      const visibleMode =
        state.mode === GAME_STATES.ACTIVE ||
        state.mode === GAME_STATES.PAUSED ||
        state.mode === GAME_STATES.GAME_OVER ||
        state.mode === GAME_STATES.VICTORY;
      if (!visibleMode) return;

      if (state.mode === GAME_STATES.ACTIVE) {
        state.session.elapsedSeconds += dt;
        StarWheel.update(dt, true);
        MirrorPanels.update(dt, true);
        FXParticles.update(dt, state);
        const constellationState = ConstellationSystem.update(dt, StarWheel, MirrorPanels);

        if (state.session) {
          state.session.completedSteps = constellationState.discoveredCount;
        }

        if (constellationState.newlyDiscovered) {
          this.triggerInspectPulse();
          SoundEngine.playConstellationChime();

          if (state.session && !state.session.chartCompleted) {
            const bonus = CONFIG.inkDiscoveryBonus * constellationState.newlyDiscoveredNames.length;
            state.session.inkRemaining = Math.min(
              state.session.inkMax,
              state.session.inkRemaining + bonus
            );
          }

          const label = constellationState.newlyDiscoveredNames.join(' & ');
          GameApp.setStatusText(`Discovered · ${label}! (+${CONFIG.inkDiscoveryBonus}s Ink)`);
          this.lastStatusLabel = '';
          if (Viewport && Viewport.board && Viewport.board.puzzleRadius > 20) {
            for (let c = 0; c < ConstellationSystem.entries.length; c++) {
              const entry = ConstellationSystem.entries[c];
              if (constellationState.newlyDiscoveredNames.indexOf(entry.name) !== -1) {
                const m = MirrorPanels.getById(entry.mirrorId);
                if (m) {
                  const rGeo = MirrorPanels.getStationGeometry(m, Viewport.board);
                  FXParticles.spawnBurst(
                    rGeo.receptorPos.x,
                    rGeo.receptorPos.y,
                    14,
                    entry.hiddenPattern ? 'violet' : 'gold',
                    72,
                    6
                  );
                }
              }
            }
          }
          const bonusSec = CONFIG.inkDiscoveryBonus * constellationState.newlyDiscoveredNames.length;
          HudController.notify(
            'Constellation Awakened',
            `${label} (+${bonusSec}s Ink)`,
            'success',
            2600
          );
        } else if (StarWheel.draggingLayerId) {
          this.updateStatusReadout(state);
        }

        // Unlock Sky Portal only when ALL constellation, mirror & keystone conditions are met
        const hubReady = this.isHubKeystoneAligned();
        const allAligned =
          constellationState.alignedCount >= ConstellationSystem.entries.length &&
          constellationState.discoveredCount >= ConstellationSystem.entries.length &&
          hubReady;

        if (
          constellationState.alignedCount >= ConstellationSystem.entries.length &&
          !hubReady &&
          !SkyPortal.isUnlocked &&
          !this.hubPromptShown
        ) {
          this.hubPromptShown = true;
          GameApp.setStatusText('4 Constellations Charted · Align Center Hub Keystone to 000°!');
          this.lastStatusLabel = '';
        }

        if (allAligned && !SkyPortal.isUnlocked) {
          SkyPortal.unlock();
          if (Viewport && Viewport.board && Viewport.board.puzzleRadius > 20) {
            FXParticles.spawnBurst(Viewport.board.cx, Viewport.board.cy, 20, 'cyan', 95, 6.5);
            FXParticles.spawnBurst(Viewport.board.cx, Viewport.board.cy, 14, 'gold', 68, 6);
          }
          if (state.session) {
            state.session.portalUnlocked = true;
            state.session.chartCompleted = true; // Preserve ink once puzzle is solved
          }
          GameApp.setStatusText(
            LevelManager.getCurrentLevel()?.isFinale
              ? 'Grand Celestial Portal Awakened · Enter at Center!'
              : 'Sky Portal Awakened · Click Center Portal to Enter'
          );
          this.lastStatusLabel = '';
          HudController.notify(
            LevelManager.getCurrentLevel()?.isFinale ? 'Grand Portal Unlocked' : 'Portal Unlocked',
            'Click the glowing gateway at center (or press Enter) to ascend!',
            'portal',
            3600
          );
        }

        const portalStatus = SkyPortal.update(dt);
        if (portalStatus.completedEntry) {
          LevelManager.completeCurrentLevel(state);
          SoundEngine.playVictoryFanfare();
          const completedTitle = LevelManager.getCurrentLevel()?.title || 'Chart Complete';
          HudController.notify('Level Complete', `${completedTitle} Harmonized!`, 'success', 3800);
          GameApp.setMode(GAME_STATES.VICTORY);
        } else if (state.session && !state.session.chartCompleted) {
          if (state.session.hintActiveTimer > 0) {
            state.session.hintActiveTimer = Math.max(0, state.session.hintActiveTimer - dt);
            if (state.session.hintActiveTimer <= 0) {
              state.session.activeHintInfo = null;
            }
          }

          // Gradual urgency: ink evaporates faster as marginalia fades & on higher charts
          const ratio = this.getInkRatio(state);
          if (ratio <= 0.25 && !HudController.lowInkNotified) {
            HudController.lowInkNotified = true;
            HudController.notify(
              'Urgent · Ink Fading',
              'Marginalia ink below 25% — align remaining stars quickly!',
              'warning',
              3200
            );
          }
          const levelDrain = LevelManager.getCurrentLevel()?.inkDrainMultiplier || 1;
          const drainRate = (ratio > 0.55 ? 1 : ratio > 0.25 ? 1.15 : 1.3) * levelDrain;
          state.session.inkRemaining = Math.max(0, state.session.inkRemaining - dt * drainRate);

          if (state.session.inkRemaining <= 0) {
            SoundEngine.playGameOver();
            HudController.notify(
              'Chart Failed',
              'Marginalia ink dried out before unlocking the Sky Portal.',
              'danger',
              3800
            );
            GameApp.setMode(GAME_STATES.GAME_OVER);
          }
        }
      }

      if (this.pulseWave > 0) {
        this.pulseWave = Math.max(0, this.pulseWave - dt * 1.4);
      }
      if (this.inspectFlash > 0) {
        this.inspectFlash = Math.max(0, this.inspectFlash - dt * 1.8);
      }

      HudController.sync(state);
    },

    /* --- Render Step --- */
    render(ctx, viewport, state) {
      const visibleMode =
        state.mode === GAME_STATES.ACTIVE ||
        state.mode === GAME_STATES.PAUSED ||
        state.mode === GAME_STATES.GAME_OVER ||
        state.mode === GAME_STATES.VICTORY;
      if (!visibleMode) return;

      const { board } = viewport;
      const inkRatio = this.getInkRatio(state);

      // 1. Deep navy starlit observatory sky
      CosmosLayer.renderBackdropAndStars(
        ctx,
        viewport,
        state,
        board.cx,
        board.cy,
        board.puzzleRadius
      );
      CosmosLayer.renderMotes(ctx, viewport, state);

      // 2. Centered antique parchment game board & fading manuscript borders
      this.renderCenteredBoard(ctx, board, inkRatio);

      // 3. Centered main puzzle area inside the board
      this.renderPuzzleArea(ctx, board, inkRatio, state);

      // 4. Subtle reticle outside the interactive star wheel
      if (
        state.mode === GAME_STATES.ACTIVE &&
        InputManager.pointer.active &&
        !StarWheel.hoveredLayerId &&
        !StarWheel.draggingLayerId
      ) {
        DrawUtils.drawReticle(ctx, InputManager.pointer.x, InputManager.pointer.y, 11, 0.42);
      }

      // 5. Paused state veil over the board
      if (state.mode === GAME_STATES.PAUSED) {
        this.renderPausedVeil(ctx, board);
      }
    },

    renderCenteredBoard(ctx, board, inkRatio = 1) {
      const { x, y, width, height, cx, cy, cornerRadius } = board;
      const parchmentPattern = ParchmentTexture.getPattern(ctx);

      // Base antique parchment board sheet
      DrawUtils.drawRoundedRect(ctx, x, y, width, height, cornerRadius, {
        fill: parchmentPattern || PALETTE.parchmentLight,
        stroke: PALETTE.gold,
        lineWidth: 2.2,
        shadowColor: 'rgba(2, 5, 16, 0.72)',
        shadowBlur: 34,
        shadowOffsetY: 14,
      });

      // Warm radial vignette + subtle low-ink urgency edge wash
      ctx.save();
      DrawUtils.drawRoundedRect(ctx, x, y, width, height, cornerRadius);
      ctx.clip();

      const levelTheme = LevelManager.getCurrentLevel()?.theme;
      const vignette = ctx.createRadialGradient(
        cx,
        cy,
        Math.min(width, height) * 0.14,
        cx,
        cy,
        Math.max(width, height) * 0.68
      );
      vignette.addColorStop(0, 'rgba(250, 246, 237, 0.42)');
      vignette.addColorStop(0.65, (levelTheme && levelTheme.boardWash) || 'rgba(220, 201, 163, 0.12)');
      if (inkRatio < 0.35 && !GameApp.state.session.chartCompleted) {
        const urgency = (1 - inkRatio / 0.35) * (0.28 + 0.1 * Math.sin(CosmosLayer.elapsed * 5));
        vignette.addColorStop(1, `rgba(148, 58, 38, ${(0.22 + urgency).toFixed(3)})`);
      } else {
        vignette.addColorStop(1, 'rgba(130, 96, 44, 0.32)');
      }
      ctx.fillStyle = vignette;
      ctx.fillRect(x, y, width, height);

      // Subtle celestial meridian grid lines across parchment
      const gridAlpha = 0.03 + 0.07 * inkRatio;
      ctx.strokeStyle = `rgba(36, 27, 19, ${gridAlpha.toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, y + 18);
      ctx.lineTo(cx, y + height - 18);
      ctx.moveTo(x + 18, cy);
      ctx.lineTo(x + width - 18, cy);
      ctx.stroke();

      // Faint diagonal astronomical sightlines
      ctx.strokeStyle = `rgba(154, 118, 28, ${(0.04 + 0.1 * inkRatio).toFixed(3)})`;
      ctx.setLineDash([5, 7]);
      ctx.beginPath();
      ctx.moveTo(x + 28, y + 28);
      ctx.lineTo(x + width - 28, y + height - 28);
      ctx.moveTo(x + width - 28, y + 28);
      ctx.lineTo(x + 28, y + height - 28);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.restore();

      // Antique manuscript borders, scribe lines, marginalia & faded illustrations
      ManuscriptDecor.renderBoardLayers(ctx, board, inkRatio);
    },

    renderPuzzleArea(ctx, board, inkRatio = 1, state = GameApp.state) {
      const { cx, cy, puzzleRadius } = board;
      if (puzzleRadius <= 20) return;

      // Outer carved parchment & gold ring halo for layered depth
      const currentTheme = LevelManager.getCurrentLevel()?.theme;
      DrawUtils.drawCircle(ctx, cx, cy, puzzleRadius * 1.13, {
        stroke: currentTheme && currentTheme.zodiacWheel
          ? 'rgba(126, 79, 178, 0.36)'
          : 'rgba(154, 118, 28, 0.34)',
        lineWidth: currentTheme && currentTheme.zodiacWheel ? 1.3 : 1,
        dash: [3, 5],
      });
      if (currentTheme && currentTheme.zodiacWheel) {
        DrawUtils.drawRingTicks(ctx, cx, cy, puzzleRadius * 1.15, 24, puzzleRadius * 0.03, {
          stroke: 'rgba(154, 118, 28, 0.42)',
          lineWidth: 1,
          majorEvery: 2,
          majorLength: puzzleRadius * 0.055,
        });
      }
      this.renderCardinalCompassLabels(ctx, cx, cy, puzzleRadius * 1.07);

      // Subtle hover / inspect illumination around the centered star wheel
      if (this.hoveringPuzzleArea || this.inspectFlash > 0) {
        const glowAlpha = Math.max(this.hoveringPuzzleArea ? 0.14 : 0, this.inspectFlash * 0.28);
        const hoverGlow = ctx.createRadialGradient(
          cx,
          cy,
          puzzleRadius * 0.68,
          cx,
          cy,
          puzzleRadius * 1.18
        );
        hoverGlow.addColorStop(0, `rgba(212, 175, 55, ${glowAlpha.toFixed(3)})`);
        hoverGlow.addColorStop(1, 'rgba(212, 175, 55, 0)');
        DrawUtils.drawCircle(ctx, cx, cy, puzzleRadius * 1.18, { fill: hoverGlow });
      }

      // Render the centered multi-layer interactive star wheel
      StarWheelRenderer.render(ctx, cx, cy, puzzleRadius, StarWheel, this.pulseWave);

      // Render interactive mirror panels, switches, reflections & constellation receptors
      MirrorPanelRenderer.renderAll(ctx, board, inkRatio);

      // Render celestial Sky Portal in the center of the planisphere
      SkyPortalRenderer.render(ctx, board);

      // Render pooled glowing interaction sparks (wheel, switches, discovery, portal)
      FXParticles.render(ctx, state);

      // Render interactive Level 1 tutorial instructions & target beacons
      TutorialGuide.render(ctx, board, state);

      // Render discovered constellation tracker & animated discovery banner
      ConstellationRenderer.renderDiscoveredTracker(ctx, board);
      ConstellationRenderer.renderDiscoveryBanner(ctx, board);
    },

    renderCardinalCompassLabels(ctx, cx, cy, ringR) {
      const cardinals = ['N', 'E', 'S', 'W'];
      const fontSize = MathUtils.clamp(Math.round(ringR * 0.075), 9, 13);

      ctx.save();
      ctx.font = `700 ${fontSize}px "Palatino Linotype", "Book Antiqua", Georgia, serif`;
      ctx.fillStyle = PALETTE.goldAntique;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < 4; i++) {
        const angle = (i * Math.PI) / 2 - Math.PI / 2;
        const pos = MathUtils.polarToCartesian(cx, cy, ringR, angle);
        ctx.fillText(cardinals[i], pos.x, pos.y);
      }
      ctx.restore();
    },

    renderPausedVeil(ctx, board) {
      const { x, y, width, height, cx, cy, cornerRadius } = board;
      DrawUtils.drawRoundedRect(ctx, x, y, width, height, cornerRadius, {
        fill: 'rgba(11, 19, 43, 0.72)',
      });

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 ${Math.max(20, Math.round(board.puzzleRadius * 0.2))}px "Palatino Linotype", "Book Antiqua", Georgia, serif`;
      ctx.fillStyle = PALETTE.goldBright;
      ctx.fillText('Observatory Paused', cx, cy - 10);

      ctx.font = `500 ${Math.max(12, Math.round(board.puzzleRadius * 0.09))}px "Segoe UI", system-ui, sans-serif`;
      ctx.fillStyle = PALETTE.ivoryMuted;
      ctx.fillText('Press Space or click Resume to continue', cx, cy + 20);
      ctx.restore();
    },
  });

  /* =========================================================================
     10. HUD, Bottom Controls & Folio Modal Controllers
     ========================================================================= */
  const HudController = {
    dom: {},
    lastTimerText: '',
    lastProgressText: '',
    lastLevelText: '',
    lastLevelPipKey: '',
    lastProgressPipKey: '',
    lastInkText: '',
    lastInkState: '',
    lastPortalState: '',
    lastHintText: '',
    lastMutedState: null,
    lowInkNotified: false,
    toastTimeoutId: 0,

    bind(game) {
      this.dom = {
        level: document.getElementById('hud-level'),
        levelPips: document.getElementById('hud-level-pips'),
        timerCard: document.getElementById('hud-timer-card'),
        timer: document.getElementById('hud-timer'),
        inkCard: document.getElementById('hud-ink-card'),
        inkText: document.getElementById('hud-ink-text'),
        inkFill: document.getElementById('hud-ink-fill'),
        inkWrap: document.getElementById('hud-ink-bar-wrap'),
        progressText: document.getElementById('hud-progress-text'),
        progressPips: document.getElementById('hud-progress-pips'),
        progressFill: document.getElementById('hud-progress-fill'),
        progressWrap: document.getElementById('hud-progress-bar-wrap'),
        portalCard: document.getElementById('hud-portal-card'),
        portalStatus: document.getElementById('hud-portal-status'),
        ctrlRotateCcw: document.getElementById('ctrl-rotate-ccw'),
        ctrlRotateCw: document.getElementById('ctrl-rotate-cw'),
        ctrlPause: document.getElementById('ctrl-pause'),
        ctrlPauseLabel: document.getElementById('ctrl-pause-label'),
        ctrlHint: document.getElementById('ctrl-hint'),
        ctrlHintLabel: document.getElementById('ctrl-hint-label'),
        ctrlReset: document.getElementById('ctrl-reset'),
        ctrlSound: document.getElementById('ctrl-sound'),
        ctrlSoundLabel: document.getElementById('ctrl-sound-label'),
        ctrlSoundWaves: document.getElementById('ctrl-sound-waves'),
        ctrlSoundMute: document.getElementById('ctrl-sound-mute'),
        ctrlMenu: document.getElementById('ctrl-menu'),
        hintText: document.getElementById('hint-text'),
        hudToast: document.getElementById('hud-toast'),
        hudToastKicker: document.getElementById('hud-toast-kicker'),
        hudToastMsg: document.getElementById('hud-toast-msg'),
      };

      if (this.dom.ctrlRotateCcw) {
        this.dom.ctrlRotateCcw.addEventListener('click', () => {
          if (
            game.state.mode === GAME_STATES.ACTIVE &&
            SkyPortal.state !== 'entering' &&
            SkyPortal.state !== 'entered'
          ) {
            StarWheel.stepRotate(StarWheel.selectedLayerId, -1);
            GameBoardScene.updateStatusReadout(game.state);
          }
        });
      }
      if (this.dom.ctrlRotateCw) {
        this.dom.ctrlRotateCw.addEventListener('click', () => {
          if (
            game.state.mode === GAME_STATES.ACTIVE &&
            SkyPortal.state !== 'entering' &&
            SkyPortal.state !== 'entered'
          ) {
            StarWheel.stepRotate(StarWheel.selectedLayerId, 1);
            GameBoardScene.updateStatusReadout(game.state);
          }
        });
      }
      if (this.dom.ctrlHint) {
        this.dom.ctrlHint.addEventListener('click', () => {
          if (SkyPortal.state !== 'entering' && SkyPortal.state !== 'entered') {
            GameBoardScene.triggerLimitedHint(game.state);
          }
        });
      }
      if (this.dom.ctrlPause) {
        this.dom.ctrlPause.addEventListener('click', () => {
          if (SkyPortal.state !== 'entering' && SkyPortal.state !== 'entered') {
            game.togglePause();
          }
        });
      }
      if (this.dom.ctrlReset) {
        this.dom.ctrlReset.addEventListener('click', () => {
          if (SkyPortal.state !== 'entering' && SkyPortal.state !== 'entered') {
            GameBoardScene.resetBoardState(game.state);
            this.sync(game.state);
            this.notify('Chart Reset', 'All rings, mirrors, and marginalia restored.', 'gold', 2000);
          }
        });
      }
      if (this.dom.ctrlSound) {
        this.dom.ctrlSound.addEventListener('click', () => {
          game.toggleSound();
        });
      }
      if (this.dom.ctrlMenu) {
        this.dom.ctrlMenu.addEventListener('click', () => {
          game.setMode(GAME_STATES.TITLE);
        });
      }
    },

    resetSessionNotifications() {
      this.lowInkNotified = false;
      this.clearNotification();
    },

    notify(kicker, message, tone = 'gold', durationMs = 2800) {
      if (!this.dom.hudToast) return;
      if (this.toastTimeoutId) {
        window.clearTimeout(this.toastTimeoutId);
        this.toastTimeoutId = 0;
      }

      if (this.dom.hudToastKicker) this.dom.hudToastKicker.textContent = kicker;
      if (this.dom.hudToastMsg) this.dom.hudToastMsg.textContent = message;

      this.dom.hudToast.classList.remove('is-portal', 'is-warning', 'is-danger');
      if (tone === 'portal' || tone === 'warning' || tone === 'danger') {
        this.dom.hudToast.classList.add(`is-${tone}`);
      }

      this.dom.hudToast.hidden = false;
      requestAnimationFrame(() => {
        if (this.dom.hudToast) {
          this.dom.hudToast.classList.add('is-open');
        }
      });

      if (durationMs > 0) {
        this.toastTimeoutId = window.setTimeout(() => {
          this.clearNotification();
        }, durationMs);
      }
    },

    clearNotification() {
      if (!this.dom.hudToast) return;
      if (this.toastTimeoutId) {
        window.clearTimeout(this.toastTimeoutId);
        this.toastTimeoutId = 0;
      }
      this.dom.hudToast.classList.remove('is-open');
      window.setTimeout(() => {
        if (this.dom.hudToast && !this.dom.hudToast.classList.contains('is-open')) {
          this.dom.hudToast.hidden = true;
        }
      }, 240);
    },

    getContextualHint(state, currentLevel) {
      if (state.mode === GAME_STATES.PAUSED) {
        return 'Observatory paused · Press Space or click Resume to continue · M toggles sound';
      }
      if (SkyPortal.state === 'entering' || SkyPortal.state === 'entered') {
        return 'Ascending through the Sky Portal…';
      }
      if (SkyPortal.isUnlocked) {
        return currentLevel && currentLevel.isFinale
          ? 'Grand Celestial Portal unlocked · Click the center gateway or press Enter!'
          : 'Sky Portal unlocked · Click the center gateway or press Enter to traverse!';
      }
      if (!currentLevel) return '';
      if (currentLevel.id === 'level-1-awakening') {
        return 'Level 1 · Drag or rotate the star wheel, then click SW I twice to awaken Lyra';
      }
      if (currentLevel.id === 'level-2-astral') {
        return 'Level 2 · Align Constellation Ring (SW I) & Outer Ring (SW II) for Lyra & Draco';
      }
      if (currentLevel.id === 'level-3-zodiac') {
        return 'Level 3 · Align all 3 rings & trace cross-linked SW I–III conduits to unveil hidden zodiac signs';
      }
      if (currentLevel.id === 'level-4-shattered') {
        return 'Level 4 · Orient mirrors to 45° corners via SW I–IV · Ink fades fast · Press H for Limited Hint';
      }
      if (currentLevel.isFinale) {
        return 'Level 5 · Awaken all 4 hidden guardians + align Center Hub Keystone (000°) · Press H for Hint';
      }
      return 'Drag rings to align stars · Toggle switches to rotate mirrors 45° · R to restart';
    },

    sync(state) {
      const session = state.session;
      if (!session) return;
      const currentLevel = LevelManager.getCurrentLevel();

      // 1. Current Level & 5-Chart Pips
      const levelText = session.levelLabel;
      if (this.dom.level && levelText !== this.lastLevelText) {
        this.dom.level.textContent = levelText;
        this.lastLevelText = levelText;
      }

      if (this.dom.levelPips) {
        const pipKey = `${LevelManager.currentIndex}:${Array.from(LevelManager.completedLevelIds).join(',')}`;
        if (pipKey !== this.lastLevelPipKey) {
          this.lastLevelPipKey = pipKey;
          this.dom.levelPips.innerHTML = '';
          for (let i = 0; i < LevelManager.LEVELS.length; i++) {
            const lvl = LevelManager.LEVELS[i];
            const pip = document.createElement('span');
            pip.className = 'hud-level-pip';
            if (LevelManager.isLevelCompleted(lvl.id)) {
              pip.classList.add('is-done');
            }
            if (i === LevelManager.currentIndex) {
              pip.classList.add('is-active');
            }
            pip.title = lvl.title || lvl.label;
            this.dom.levelPips.appendChild(pip);
          }
        }
      }

      // 2. Ink Countdown Timer & Gauge Bar
      const drainMult = (currentLevel && currentLevel.inkDrainMultiplier) || 1;
      const remainingSec = Math.max(0, Math.ceil(session.inkRemaining / drainMult));
      const timerText = MathUtils.formatTime(remainingSec);
      if (this.dom.timer && timerText !== this.lastTimerText) {
        this.dom.timer.textContent = timerText;
        this.lastTimerText = timerText;
      }

      const inkRatio = session.inkMax > 0 ? MathUtils.clamp(session.inkRemaining / session.inkMax, 0, 1) : 0;
      const inkPct = Math.ceil(inkRatio * 100);
      const inkText = `${inkPct}%`;
      if (this.dom.inkText && inkText !== this.lastInkText) {
        this.dom.inkText.textContent = inkText;
        this.lastInkText = inkText;
        if (this.dom.inkFill) {
          this.dom.inkFill.style.width = `${inkPct}%`;
        }
        if (this.dom.inkWrap) {
          this.dom.inkWrap.setAttribute('aria-valuenow', String(inkPct));
        }
      }

      const inkState = inkPct <= 25 ? 'low' : inkPct <= 50 ? 'warning' : 'normal';
      if (inkState !== this.lastInkState) {
        if (this.dom.inkCard) {
          this.dom.inkCard.classList.toggle('is-warning', inkState === 'warning');
          this.dom.inkCard.classList.toggle('is-low', inkState === 'low');
        }
        if (this.dom.timerCard) {
          this.dom.timerCard.classList.toggle('is-warning', inkState === 'warning');
          this.dom.timerCard.classList.toggle('is-low', inkState === 'low');
        }
        this.lastInkState = inkState;
      }

      // 3. Constellation Discovery Progress & Pips
      const progressText = `${session.completedSteps} / ${session.totalSteps}`;
      if (this.dom.progressText && progressText !== this.lastProgressText) {
        this.dom.progressText.textContent = progressText;
        this.lastProgressText = progressText;
        const pct = session.totalSteps > 0
          ? Math.round((session.completedSteps / session.totalSteps) * 100)
          : 0;
        if (this.dom.progressFill) {
          this.dom.progressFill.style.width = `${pct}%`;
        }
        if (this.dom.progressWrap) {
          this.dom.progressWrap.setAttribute('aria-valuenow', String(pct));
        }
      }

      if (this.dom.progressPips) {
        const entries = ConstellationSystem.entries || [];
        const sig = entries.map((e) => (e.status === 'aligned' ? '2' : e.discovered ? '1' : '0')).join('');
        if (sig !== this.lastProgressPipKey) {
          this.lastProgressPipKey = sig;
          this.dom.progressPips.innerHTML = '';
          for (let i = 0; i < entries.length; i++) {
            const e = entries[i];
            const dot = document.createElement('span');
            dot.className = 'hud-const-pip';
            if (e.discovered) dot.classList.add('is-discovered');
            if (e.status === 'aligned') dot.classList.add('is-aligned');
            dot.title = e.discovered ? e.name : e.hiddenPattern ? 'Hidden Sign' : e.name;
            this.dom.progressPips.appendChild(dot);
          }
        }
      }

      // 4. Portal Unlocking Status
      if (this.dom.portalCard && this.dom.portalStatus) {
        const pState = SkyPortal.state; // 'inactive' | 'opening' | 'open' | 'entering' | 'entered'
        if (pState !== this.lastPortalState) {
          this.lastPortalState = pState;
          const labels = {
            inactive: 'Locked',
            opening: 'Opening…',
            open: 'Unlocked',
            entering: 'Entering…',
            entered: 'Entered',
          };
          this.dom.portalStatus.textContent = labels[pState] || 'Locked';
          this.dom.portalCard.classList.toggle('is-opening', pState === 'opening');
          this.dom.portalCard.classList.toggle('is-unlocked', pState === 'open' || pState === 'entering');
          this.dom.portalCard.classList.toggle('is-entered', pState === 'entered');
        }
      }

      // 5. Bottom Controls (Pause, Hint, Sound) & Contextual Message
      if (this.dom.ctrlPauseLabel) {
        this.dom.ctrlPauseLabel.textContent =
          state.mode === GAME_STATES.PAUSED ? 'Resume' : 'Pause';
      }

      if (this.dom.ctrlSound) {
        const isMuted = !state.settings || Number(state.settings.audioVolume) <= 0;
        if (isMuted !== this.lastMutedState) {
          this.lastMutedState = isMuted;
          this.dom.ctrlSound.classList.toggle('is-muted', isMuted);
          this.dom.ctrlSound.setAttribute('aria-pressed', String(!isMuted));
          if (this.dom.ctrlSoundLabel) {
            this.dom.ctrlSoundLabel.textContent = isMuted ? 'Muted' : 'Sound';
          }
          if (this.dom.ctrlSoundWaves) this.dom.ctrlSoundWaves.hidden = isMuted;
          if (this.dom.ctrlSoundMute) this.dom.ctrlSoundMute.hidden = !isMuted;
        }
      }

      if (this.dom.ctrlHint) {
        const hasLimitedHints = (session.hintsMax || 0) > 0;
        this.dom.ctrlHint.hidden = !hasLimitedHints;
        if (hasLimitedHints) {
          const left = session.hintsRemaining || 0;
          this.dom.ctrlHint.disabled =
            left <= 0 || state.mode !== GAME_STATES.ACTIVE || session.chartCompleted;
          if (this.dom.ctrlHintLabel) {
            this.dom.ctrlHintLabel.textContent = `Hint (${left})`;
          }
        }
      }

      if (this.dom.hintText) {
        const nextHint = this.getContextualHint(state, currentLevel);
        if (nextHint !== this.lastHintText) {
          this.dom.hintText.textContent = nextHint;
          this.lastHintText = nextHint;
        }
      }
    },
  };

  const EndgameController = {
    isOpen: false,
    lastKind: 'gameover',

    bind(game) {
      this.overlay = document.getElementById('endgame-overlay');
      this.kicker = document.getElementById('endgame-kicker');
      this.title = document.getElementById('endgame-title');
      this.message = document.getElementById('endgame-message');
      this.statFirstLabel = document.getElementById('endgame-stat-first-label');
      this.statConstellations = document.getElementById('endgame-stat-constellations');
      this.statSecondLabel = document.getElementById('endgame-stat-second-label');
      this.statSecondVal = document.getElementById('endgame-stat-second-val');
      this.statThirdCard = document.getElementById('endgame-stat-third-card');
      this.statThirdLabel = document.getElementById('endgame-stat-third-label');
      this.statThirdVal = document.getElementById('endgame-stat-third-val');
      this.atlasList = document.getElementById('endgame-atlas-list');
      this.btnNextChart = document.getElementById('btn-next-chart');
      this.btnNextChartLabel = document.getElementById('btn-next-chart-label');
      this.btnRestart = document.getElementById('btn-restart-chart');
      this.btnRestartLabel = document.getElementById('btn-restart-chart-label');
      this.btnMenu = document.getElementById('btn-endgame-menu');

      if (this.btnNextChart) {
        this.btnNextChart.addEventListener('click', () => game.advanceToNextChart());
      }
      if (this.btnRestart) {
        this.btnRestart.addEventListener('click', () => {
          const fromStart = this.lastKind === 'victory' && !LevelManager.hasNextLevel();
          game.restartChart(fromStart);
        });
      }
      if (this.btnMenu) {
        this.btnMenu.addEventListener('click', () => game.setMode(GAME_STATES.TITLE));
      }
    },

    open(kind, state) {
      if (!this.overlay) return;
      this.lastKind = kind;
      const isVictory = kind === 'victory';
      const session = state.session || {};
      const currentLevel = LevelManager.getCurrentLevel();
      const nextLevel = LevelManager.getNextLevel();
      const inkPct =
        session.inkMax > 0
          ? Math.max(0, Math.ceil((session.inkRemaining / session.inkMax) * 100))
          : 0;

      if (this.kicker) {
        this.kicker.textContent = isVictory
          ? nextLevel
            ? 'Sky Portal Traversed'
            : 'Grand Planisphere Harmonized'
          : 'Marginalia Exhausted';
      }
      if (this.title) {
        this.title.textContent = isVictory
          ? nextLevel
            ? `Chart ${currentLevel.roman} Complete`
            : 'Grand Victory · Planisphere Mastered'
          : 'The Ink Has Faded';
      }
      if (this.message) {
        this.message.textContent = isVictory
          ? nextLevel
            ? `You entered the celestial portal of ${currentLevel.label}. The next star chart awaits.`
            : 'You conquered all five charts, harmonized the Grand Planisphere, and ascended through the Final Celestial Portal!'
          : 'The marginalia ink dried out before the sky portal could be awakened.';
      }
      const isFinaleVictory = isVictory && !nextLevel;
      const summary = LevelManager.getCampaignSummary();

      if (this.statFirstLabel) {
        this.statFirstLabel.textContent = isFinaleVictory ? 'Charts Mastered' : 'Constellations';
      }
      if (this.statConstellations) {
        this.statConstellations.textContent = isFinaleVictory
          ? `${summary.completedCount} / ${summary.totalLevels}`
          : `${session.completedSteps || 0} / ${session.totalSteps || ConstellationSystem.entries.length || 1}`;
      }
      if (this.statSecondLabel) {
        this.statSecondLabel.textContent = isFinaleVictory
          ? 'Total Time'
          : isVictory
            ? 'Ink Preserved'
            : 'Time Elapsed';
      }
      if (this.statSecondVal) {
        this.statSecondVal.textContent = isFinaleVictory
          ? MathUtils.formatTime(summary.totalBestTimeSeconds)
          : isVictory
            ? `${inkPct}%`
            : MathUtils.formatTime(session.elapsedSeconds || 0);
      }

      if (this.statThirdCard) {
        this.statThirdCard.hidden = !isFinaleVictory;
        if (isFinaleVictory) {
          if (this.statThirdLabel) this.statThirdLabel.textContent = 'Avg Ink Preserved';
          if (this.statThirdVal) this.statThirdVal.textContent = `${summary.avgBestInkPct}%`;
        }
      }

      if (this.atlasList) {
        this.atlasList.hidden = !isVictory;
        if (isVictory) {
          this.atlasList.innerHTML = '';
          for (let i = 0; i < LevelManager.LEVELS.length; i++) {
            const lvl = LevelManager.LEVELS[i];
            const done = LevelManager.isLevelCompleted(lvl.id);
            const rec = LevelManager.completedRecords[lvl.id];
            const li = document.createElement('li');
            li.className = `endgame-atlas-item${done ? ' is-done' : ''}`;

            const titleSpan = document.createElement('span');
            titleSpan.className = 'endgame-atlas-title';
            titleSpan.textContent = `${done ? '✦' : '◇'} ${lvl.title || lvl.label}`;

            const metaSpan = document.createElement('span');
            metaSpan.className = 'endgame-atlas-meta';
            metaSpan.textContent =
              done && rec
                ? `${MathUtils.formatTime(rec.bestTimeSeconds || 0)} · ${rec.bestInkPct || 0}% Ink`
                : done
                  ? 'Completed'
                  : 'Uncharted';

            li.appendChild(titleSpan);
            li.appendChild(metaSpan);
            this.atlasList.appendChild(li);
          }
        }
      }

      if (this.btnNextChart) {
        this.btnNextChart.hidden = !(isVictory && nextLevel);
      }
      if (this.btnNextChartLabel && nextLevel) {
        this.btnNextChartLabel.textContent = `Enter ${nextLevel.label}`;
      }
      if (this.btnRestartLabel) {
        this.btnRestartLabel.textContent =
          isVictory && !nextLevel ? 'Play Again' : isVictory ? 'Replay Chart' : 'Restart Chart';
      }

      this.overlay.hidden = false;
      this.overlay.setAttribute('aria-hidden', 'false');
      this.isOpen = true;

      requestAnimationFrame(() => {
        this.overlay.classList.add('is-open');
        const focusTarget = isVictory && nextLevel && this.btnNextChart ? this.btnNextChart : this.btnRestart;
        if (focusTarget) focusTarget.focus();
      });
    },

    close() {
      if (!this.overlay || !this.isOpen) return;
      this.overlay.classList.remove('is-open');
      this.overlay.setAttribute('aria-hidden', 'true');
      this.isOpen = false;
      window.setTimeout(() => {
        if (!this.isOpen && this.overlay) {
          this.overlay.hidden = true;
        }
      }, 240);
    },
  };

  const MenuController = {
    activeModalId: null,
    lastTriggerEl: null,

    loadSettings() {
      try {
        const raw = global.localStorage.getItem(CONFIG.storageKey);
        if (!raw) return { ...DEFAULT_SETTINGS };
        return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
      } catch {
        return { ...DEFAULT_SETTINGS };
      }
    },

    saveSettings(settings) {
      try {
        global.localStorage.setItem(CONFIG.storageKey, JSON.stringify(settings));
      } catch {
        // Ignore storage errors in restricted contexts
      }
    },

    bind(game) {
      document.querySelectorAll('[data-modal-target]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.openModal(btn.getAttribute('data-modal-target'), btn);
        });
      });

      document.querySelectorAll('[data-close-modal]').forEach((btn) => {
        btn.addEventListener('click', () => this.closeModal());
      });

      if (game.dom.modalBackdrop) {
        game.dom.modalBackdrop.addEventListener('click', (event) => {
          if (event.target === game.dom.modalBackdrop) {
            this.closeModal();
          }
        });
      }

      this.syncSettingsInputs(game);
    },

    syncSettingsInputs(game) {
      const settings = game.state.settings;
      const particlesEl = document.getElementById('setting-particles');
      const motionEl = document.getElementById('setting-motion');
      const starsEl = document.getElementById('setting-stars');
      const musicEl = document.getElementById('setting-music');
      const audioEl = document.getElementById('setting-audio');

      if (particlesEl) {
        particlesEl.value = settings.particles;
        particlesEl.addEventListener('change', () => {
          settings.particles = particlesEl.value;
          this.saveSettings(settings);
        });
      }
      if (motionEl) {
        motionEl.value = settings.motion;
        motionEl.addEventListener('change', () => {
          settings.motion = motionEl.value;
          this.saveSettings(settings);
        });
      }
      if (starsEl) {
        starsEl.value = settings.stars;
        starsEl.addEventListener('change', () => {
          settings.stars = starsEl.value;
          this.saveSettings(settings);
        });
      }
      if (musicEl) {
        musicEl.value = settings.music || 'on';
        musicEl.addEventListener('change', () => {
          settings.music = musicEl.value;
          this.saveSettings(settings);
          SoundEngine.syncAmbientState();
        });
      }
      if (audioEl) {
        audioEl.value = String(settings.audioVolume);
        audioEl.addEventListener('input', () => {
          settings.audioVolume = Number(audioEl.value);
          if (settings.audioVolume > 0) {
            game.lastAudioVolume = settings.audioVolume;
          }
          this.saveSettings(settings);
          SoundEngine.syncAmbientState();
          HudController.sync(game.state);
        });
      }
    },

    openModal(modalKey, triggerEl = null) {
      const backdrop = document.getElementById('modal-backdrop');
      const targetModal = document.getElementById(`modal-${modalKey}`);
      if (!backdrop || !targetModal) return;

      StarWheel.draggingLayerId = null;
      MirrorPanels.pressedSwitchId = null;

      this.lastTriggerEl = triggerEl;
      document.querySelectorAll('.folio-modal').forEach((el) => {
        el.hidden = el !== targetModal;
      });

      backdrop.hidden = false;
      backdrop.setAttribute('aria-hidden', 'false');
      this.activeModalId = modalKey;

      requestAnimationFrame(() => {
        backdrop.classList.add('is-open');
        const closeBtn = targetModal.querySelector('[data-close-modal]');
        if (closeBtn) closeBtn.focus();
      });
    },

    closeModal() {
      if (!this.activeModalId) return;
      const backdrop = document.getElementById('modal-backdrop');
      if (!backdrop) return;

      backdrop.classList.remove('is-open');
      backdrop.setAttribute('aria-hidden', 'true');
      const triggerToRestore = this.lastTriggerEl;
      this.activeModalId = null;
      this.lastTriggerEl = null;

      window.setTimeout(() => {
        if (!this.activeModalId) {
          backdrop.hidden = true;
          document.querySelectorAll('.folio-modal').forEach((el) => {
            el.hidden = true;
          });
          if (triggerToRestore && typeof triggerToRestore.focus === 'function') {
            triggerToRestore.focus();
          }
        }
      }, 220);
    },
  };

  /* =========================================================================
     11. Core Game Application & requestAnimationFrame Loop
     ========================================================================= */
  const GameApp = {
    state: {
      mode: GAME_STATES.BOOT,
      phase: CONFIG.phaseLabel,
      initialized: false,
      settings: { ...DEFAULT_SETTINGS },
      session: {
        levelLabel: 'I · Awakening',
        elapsedSeconds: 0,
        inkMax: CONFIG.initialInkSeconds,
        inkRemaining: CONFIG.initialInkSeconds,
        completedSteps: 0,
        totalSteps: 1,
        chartCompleted: false,
        portalUnlocked: false,
      },
    },
    dom: {},
    rafId: 0,
    lastTimestamp: 0,
    lastAudioVolume: DEFAULT_SETTINGS.audioVolume,

    async init() {
      if (this.state.initialized) return;

      this.state.settings = MenuController.loadSettings();
      if (this.state.settings.audioVolume > 0) {
        this.lastAudioVolume = this.state.settings.audioVolume;
      }
      LevelManager.loadProgress();
      this.cacheDom();
      this.setStatusText('Aligning Spheres…');

      Viewport.attach(this.dom.canvas, {
        stageEl: this.dom.astrolabeStage,
        hudTopEl: this.dom.hudTop,
        controlsEl: this.dom.controlsBar,
      });

      await AssetRegistry.loadManifest([
        { key: 'emblem', type: 'image', src: 'assets/planisphere-emblem.svg' },
        { key: 'divider', type: 'image', src: 'assets/celestial-divider.svg' },
      ]);

      CosmosLayer.init();
      FXParticles.init();
      PhaseRegistry.invoke('init', this);

      this.bindEvents();
      MenuController.bind(this);
      HudController.bind(this);
      EndgameController.bind(this);
      HudController.sync(this.state);

      Viewport.resize();

      this.state.initialized = true;
      this.setMode(GAME_STATES.TITLE);
      this.startLoop();
    },

    cacheDom() {
      this.dom = {
        shell: document.getElementById('game-shell'),
        canvas: document.getElementById('game-canvas'),
        astrolabeStage: document.getElementById('astrolabe-stage'),
        hudTop: document.getElementById('game-hud-top'),
        controlsBar: document.getElementById('game-controls-bar'),
        statusText: document.getElementById('status-text'),
        btnPlay: document.getElementById('btn-play'),
        btnPlayLabel: document.getElementById('btn-play-label'),
        menuProgressNote: document.getElementById('menu-progress-note'),
        menuChartPills: document.getElementById('menu-chart-pills'),
        btnBackMenu: document.getElementById('btn-back-menu'),
        modalBackdrop: document.getElementById('modal-backdrop'),
      };
    },

    bindEvents() {
      window.addEventListener('resize', () => this.handleResize());
      window.addEventListener('orientationchange', () => this.handleResize());
      document.addEventListener('visibilitychange', () => {
        SoundEngine.syncAmbientState();
      });

      const unlockAudio = () => {
        if (SoundEngine.isMusicEnabled()) {
          SoundEngine.startAmbient();
        }
      };
      window.addEventListener('pointerdown', unlockAudio, { once: true, passive: true });
      window.addEventListener('keydown', unlockAudio, { once: true, passive: true });

      if (this.dom.shell) {
        let lastHoveredBtn = null;
        this.dom.shell.addEventListener('pointerover', (event) => {
          const btn = event.target instanceof Element ? event.target.closest('button') : null;
          if (btn !== lastHoveredBtn) {
            lastHoveredBtn = btn;
            if (btn && !btn.disabled) {
              SoundEngine.playButtonHover();
            }
          }
        });
        this.dom.shell.addEventListener('click', (event) => {
          const btn = event.target instanceof Element ? event.target.closest('button') : null;
          if (btn && !btn.disabled && btn.id !== 'ctrl-sound') {
            SoundEngine.playButtonClick();
          }
        });
      }

      if (this.dom.btnPlay) {
        this.dom.btnPlay.addEventListener('click', () => {
          this.setMode(GAME_STATES.ACTIVE);
        });
      }

      if (this.dom.btnBackMenu) {
        this.dom.btnBackMenu.addEventListener('click', () => {
          this.setMode(GAME_STATES.TITLE);
        });
      }

      InputManager.attach(this.dom.canvas, (action) => this.handleInput(action));
    },

    handleResize() {
      Viewport.resize();
      PhaseRegistry.invoke('onResize', Viewport, this.state);
    },

    handleInput(action) {
      if (action.type === 'keydown') {
        if (action.code === 'Escape') {
          if (MenuController.activeModalId) {
            MenuController.closeModal();
            return;
          }
          if (this.state.mode !== GAME_STATES.TITLE) {
            this.setMode(GAME_STATES.TITLE);
            return;
          }
        }

        if (
          action.code === 'Space' &&
          !MenuController.activeModalId &&
          (this.state.mode === GAME_STATES.ACTIVE || this.state.mode === GAME_STATES.PAUSED)
        ) {
          action.event.preventDefault();
          this.togglePause();
        } else if (action.code === 'KeyM' && !MenuController.activeModalId) {
          this.toggleSound();
        }
      }

      PhaseRegistry.invoke('onInput', action, this.state, Viewport);
    },

    restartChart(resetToFirst = false) {
      if (resetToFirst) {
        LevelManager.setLevel(0);
      }
      EndgameController.close();
      GameBoardScene.resetBoardState(this.state);
      this.setMode(GAME_STATES.ACTIVE);
    },

    advanceToNextChart() {
      LevelManager.advanceLevel();
      LevelManager.saveProgress();
      EndgameController.close();
      GameBoardScene.resetBoardState(this.state);
      this.setMode(GAME_STATES.ACTIVE);
    },

    toggleSound() {
      const currentVol = Number(this.state.settings.audioVolume) || 0;
      if (currentVol > 0) {
        this.lastAudioVolume = currentVol;
        this.state.settings.audioVolume = 0;
        this.setStatusText('Observatory Sound Muted');
      } else {
        this.state.settings.audioVolume = this.lastAudioVolume > 0 ? this.lastAudioVolume : DEFAULT_SETTINGS.audioVolume;
        this.setStatusText('Observatory Sound Enabled');
        SoundEngine.playWheelStep();
      }
      const audioEl = document.getElementById('setting-audio');
      if (audioEl) {
        audioEl.value = String(this.state.settings.audioVolume);
      }
      MenuController.saveSettings(this.state.settings);
      SoundEngine.syncAmbientState();
      HudController.sync(this.state);
    },

    togglePause() {
      if (SkyPortal.state === 'entering' || SkyPortal.state === 'entered') return;
      if (this.state.mode === GAME_STATES.ACTIVE) {
        this.setMode(GAME_STATES.PAUSED);
      } else if (this.state.mode === GAME_STATES.PAUSED) {
        this.setMode(GAME_STATES.ACTIVE);
      }
    },

    setMode(nextMode) {
      const currentLevel = LevelManager.getCurrentLevel();
      if (
        nextMode === GAME_STATES.ACTIVE &&
        this.state.mode === GAME_STATES.TITLE &&
        (this.state.session.inkRemaining <= 0 ||
          this.state.session.chartCompleted ||
          this.state.session.levelLabel !== currentLevel.label)
      ) {
        GameBoardScene.resetBoardState(this.state);
      }

      this.state.mode = nextMode;
      if (this.dom.shell) {
        this.dom.shell.dataset.state = nextMode;
      }

      if (nextMode === GAME_STATES.TITLE) {
        HudController.clearNotification();
      }

      if (nextMode === GAME_STATES.GAME_OVER) {
        EndgameController.open('gameover', this.state);
      } else if (nextMode === GAME_STATES.VICTORY) {
        EndgameController.open('victory', this.state);
      } else {
        EndgameController.close();
      }

      if (nextMode !== GAME_STATES.ACTIVE) {
        StarWheel.draggingLayerId = null;
        StarWheel.hoveredLayerId = null;
        SkyPortal.hovered = false;
        MirrorPanels.pressedSwitchId = null;
        MirrorPanels.hoveredSwitchId = null;
        MirrorPanels.hoveredMirrorId = null;
        GameBoardScene.syncWheelCursor(Viewport, this.state);
      }

      if (
        nextMode === GAME_STATES.ACTIVE &&
        document.activeElement instanceof HTMLElement &&
        document.activeElement.closest('.menu-overlay')
      ) {
        document.activeElement.blur();
      }

      const statusLabels = {
        [GAME_STATES.BOOT]: 'Aligning Spheres…',
        [GAME_STATES.TITLE]: 'Observatory Ready',
        [GAME_STATES.ACTIVE]: 'Chart Active',
        [GAME_STATES.PAUSED]: 'Paused',
        [GAME_STATES.GAME_OVER]: 'Ink Exhausted',
        [GAME_STATES.VICTORY]: 'Chart Complete',
      };
      this.setStatusText(statusLabels[nextMode] || nextMode);
      GameBoardScene.updateStatusReadout(this.state);
      HudController.sync(this.state);
      SoundEngine.syncAmbientState();
      if (nextMode === GAME_STATES.TITLE || nextMode === GAME_STATES.VICTORY) {
        this.updateMenuProgressNote();
      }

      requestAnimationFrame(() => Viewport.resize());
    },

    updateMenuProgressNote() {
      const completedCount = LevelManager.completedLevelIds.size;
      const totalLevels = LevelManager.LEVELS.length;
      const level1Done = LevelManager.isLevelCompleted('level-1-awakening');
      const current = LevelManager.getCurrentLevel();

      if (this.dom.menuProgressNote) {
        if (completedCount > 0) {
          this.dom.menuProgressNote.hidden = false;
          this.dom.menuProgressNote.textContent =
            completedCount >= totalLevels
              ? `✦ All ${totalLevels} Celestial Charts Mastered — Grand Victory Achieved`
              : completedCount === 1 && level1Done
                ? '✦ Level 1: Celestial Awakening Completed'
                : `✦ ${completedCount} of ${totalLevels} Celestial Charts Completed`;
        } else {
          this.dom.menuProgressNote.hidden = true;
        }
      }

      if (this.dom.btnPlayLabel) {
        this.dom.btnPlayLabel.textContent =
          completedCount > 0 ? `Play · ${current.label}` : 'Play Game';
      }

      if (this.dom.menuChartPills) {
        this.dom.menuChartPills.innerHTML = '';
        for (let i = 0; i < totalLevels; i++) {
          const lvl = LevelManager.LEVELS[i];
          const unlocked = LevelManager.isLevelUnlocked(i);
          const done = LevelManager.isLevelCompleted(lvl.id);
          const selected = i === LevelManager.currentIndex;

          const pill = document.createElement('button');
          pill.type = 'button';
          pill.className = 'atlas-pill';
          if (done) pill.classList.add('is-done');
          if (selected) pill.classList.add('is-selected');
          pill.disabled = !unlocked;
          pill.textContent = `${done ? '✦ ' : unlocked ? '' : '🔒 '}${lvl.roman}`;
          pill.title = unlocked
            ? `${lvl.title || lvl.label}${done ? ' (Completed)' : ''}`
            : `Complete ${LevelManager.LEVELS[i - 1].label} to unlock`;
          pill.setAttribute('aria-pressed', String(selected));
          pill.addEventListener('click', () => {
            if (!LevelManager.isLevelUnlocked(i)) return;
            LevelManager.setLevel(i);
            LevelManager.saveProgress();
            GameBoardScene.resetBoardState(this.state);
            this.updateMenuProgressNote();
          });
          this.dom.menuChartPills.appendChild(pill);
        }
      }
    },

    setStatusText(text) {
      if (this.dom.statusText) {
        this.dom.statusText.textContent = text;
      }
    },

    startLoop() {
      this.lastTimestamp = performance.now();
      const tick = (now) => {
        const rawDt = (now - this.lastTimestamp) / 1000;
        this.lastTimestamp = now;
        const dt = MathUtils.clamp(rawDt, 0, CONFIG.maxDeltaSeconds);

        this.update(dt);
        this.render();

        this.rafId = window.requestAnimationFrame(tick);
      };
      this.rafId = window.requestAnimationFrame(tick);
    },

    update(dt) {
      CosmosLayer.update(dt, this.state);
      PhaseRegistry.invoke('update', dt, this.state, Viewport);
    },

    render() {
      if (!Viewport.ctx) return;
      PhaseRegistry.invoke('render', Viewport.ctx, Viewport, this.state);
    },
  };

  /* =========================================================================
     12. Public Namespace & Bootstrap
     ========================================================================= */
  global.ParchmentPlanisphere = {
    CONFIG,
    PALETTE,
    GAME_STATES,
    MathUtils,
    DrawUtils,
    ParchmentTexture,
    SoundEngine,
    ManuscriptDecor,
    StarWheelRenderer,
    StarWheel,
    MirrorPanels,
    MirrorPanelRenderer,
    CONSTELLATION_CATALOG,
    ConstellationSystem,
    ConstellationRenderer,
    LevelManager,
    SkyPortal,
    SkyPortalRenderer,
    TutorialGuide,
    AssetRegistry,
    PhaseRegistry,
    Viewport,
    InputManager,
    CosmosLayer,
    FXParticles,
    HudController,
    EndgameController,
    MenuController,
    GameApp,
  };

  document.addEventListener('DOMContentLoaded', () => {
    GameApp.init().catch((err) => {
      console.error('[Parchment Planisphere] Initialization failed:', err);
    });
  });
})(window);
