/**
 * Parchment Planisphere — Core Engine & Initialization Foundation
 * ---------------------------------------------------------------------------
 * Architecture designed for incremental growth across 20 development phases.
 * Uses vanilla JavaScript organized into cohesive namespaces and reusable
 * helpers with a phase-module registry for decoupled feature additions.
 */

(function (global) {
  'use strict';

  /* =========================================================================
     1. Palette & Engine Configuration
     ========================================================================= */
  const PALETTE = Object.freeze({
    navyDeep: '#0b132b',
    navyMid: '#131e3d',
    navySurface: '#1c2541',
    parchmentLight: '#e8dcc4',
    parchmentMid: '#d8c5a0',
    parchmentEdge: '#b89f72',
    ivory: '#faf6ed',
    ivoryMuted: '#e5dec9',
    gold: '#d4af37',
    goldBright: '#f0d06b',
    goldAntique: '#9e7b1f',
    ink: '#241c14',
  });

  const CONFIG = Object.freeze({
    title: 'Parchment Planisphere',
    phaseLabel: 'Phase 0 — Foundation',
    maxDeltaSeconds: 0.05, // Clamp dt to prevent spiral on tab switch
    maxDpr: 2,
    ambientStarCount: 72,
    baseRingRotationSpeed: 0.08, // Radians per second
  });

  const GAME_STATES = Object.freeze({
    BOOT: 'boot',
    TITLE: 'title',
    ACTIVE: 'active',
    PAUSED: 'paused',
  });

  /* =========================================================================
     2. Reusable Math & Geometry Utilities
     ========================================================================= */
  const MathUtils = {
    TAU: Math.PI * 2,

    clamp(value, min, max) {
      return Math.max(min, Math.min(max, value));
    },

    lerp(start, end, t) {
      return start + (end - start) * t;
    },

    degToRad(degrees) {
      return (degrees * Math.PI) / 180;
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

    /**
     * Deterministic pseudo-random helper for repeatable ambient visuals.
     */
    seededRandom(seed) {
      const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
      return x - Math.floor(x);
    },
  };

  /* =========================================================================
     3. Reusable Canvas Drawing Primitives
     ========================================================================= */
  const DrawUtils = {
    drawRadialBackdrop(ctx, width, height, cx, cy, outerRadius) {
      const gradient = ctx.createRadialGradient(
        cx,
        cy,
        outerRadius * 0.1,
        cx,
        cy,
        Math.max(width, height) * 0.78
      );
      gradient.addColorStop(0, PALETTE.navySurface);
      gradient.addColorStop(0.55, PALETTE.navyMid);
      gradient.addColorStop(1, PALETTE.navyDeep);

      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, width, height);
    },

    drawCircle(ctx, x, y, radius, options = {}) {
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

    drawCompassRose(ctx, cx, cy, outerR, innerR, points, rotation = 0) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(rotation);

      ctx.beginPath();
      const totalVertices = points * 2;
      for (let i = 0; i < totalVertices; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const angle = (i / totalVertices) * MathUtils.TAU - Math.PI / 2;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        if (i === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.closePath();

      ctx.fillStyle = 'rgba(212, 175, 55, 0.22)';
      ctx.fill();
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1.25;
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

  /* =========================================================================
     4. Asset Loader & Phase Registry (Extension Backbone for 20 Phases)
     ========================================================================= */
  const AssetRegistry = {
    cache: new Map(),

    /**
     * Preloads a list of asset descriptors ({ key, type: 'image'|'json', src }).
     * Resolves cleanly even if manifest is empty during initial setup.
     */
    async loadManifest(manifest = []) {
      const tasks = manifest.map((entry) => this.loadEntry(entry));
      await Promise.all(tasks);
      return this.cache;
    },

    loadEntry(entry) {
      if (!entry || !entry.key || !entry.src) {
        return Promise.resolve(null);
      }
      if (this.cache.has(entry.key)) {
        return Promise.resolve(this.cache.get(entry.key));
      }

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

  /**
   * PhaseRegistry enables future development phases (1..20) to attach
   * isolated lifecycle hooks without modifying core engine plumbing.
   * Hook shape: { id, init?, onResize?, onInput?, update?, render? }
   */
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
     5. Responsive HiDPI Viewport Manager
     ========================================================================= */
  const Viewport = {
    canvas: null,
    ctx: null,
    width: 0,
    height: 0,
    dpr: 1,
    centerX: 0,
    centerY: 0,
    planisphereRadius: 0,

    attach(canvas) {
      this.canvas = canvas;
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
      this.planisphereRadius = Math.min(this.width, this.height) * 0.36;
    },
  };

  /* =========================================================================
     6. Input Manager (Pointer + Keyboard Foundation)
     ========================================================================= */
  const InputManager = {
    pointer: {
      x: 0,
      y: 0,
      active: false,
      down: false,
    },
    keysDown: new Set(),

    attach(canvas, onAction) {
      const updatePointer = (event) => {
        const rect = canvas.getBoundingClientRect();
        this.pointer.x = event.clientX - rect.left;
        this.pointer.y = event.clientY - rect.top;
        this.pointer.active = true;
      };

      canvas.addEventListener('pointermove', (event) => {
        updatePointer(event);
        onAction({ type: 'pointermove', pointer: { ...this.pointer } });
      });

      canvas.addEventListener('pointerdown', (event) => {
        updatePointer(event);
        this.pointer.down = true;
        onAction({ type: 'pointerdown', pointer: { ...this.pointer } });
      });

      window.addEventListener('pointerup', () => {
        if (!this.pointer.down) return;
        this.pointer.down = false;
        onAction({ type: 'pointerup', pointer: { ...this.pointer } });
      });

      canvas.addEventListener('pointerleave', () => {
        this.pointer.active = false;
      });

      window.addEventListener('keydown', (event) => {
        this.keysDown.add(event.code);
        onAction({ type: 'keydown', code: event.code, event });
      });

      window.addEventListener('keyup', (event) => {
        this.keysDown.delete(event.code);
      });
    },
  };

  /* =========================================================================
     7. Initial Scene Foundation Module (Phase 0 Scaffold)
     ========================================================================= */
  const FoundationScene = PhaseRegistry.register({
    id: 'phase-0-foundation',
    stars: [],
    ringAngleOuter: 0,
    ringAngleInner: 0,
    elapsed: 0,

    init(game) {
      this.stars = this.createAmbientStars(CONFIG.ambientStarCount);
      this.ringAngleOuter = 0;
      this.ringAngleInner = MathUtils.degToRad(22.5);
      this.elapsed = 0;
      void game;
    },

    createAmbientStars(count) {
      const stars = [];
      for (let i = 0; i < count; i++) {
        stars.push({
          nx: MathUtils.seededRandom(i * 3 + 1),
          ny: MathUtils.seededRandom(i * 3 + 2),
          size: 0.8 + MathUtils.seededRandom(i * 3 + 3) * 1.7,
          phase: MathUtils.seededRandom(i * 7 + 5) * MathUtils.TAU,
        });
      }
      return stars;
    },

    update(dt, state) {
      this.elapsed += dt;
      if (state.mode !== GAME_STATES.PAUSED) {
        const speedMultiplier = state.mode === GAME_STATES.ACTIVE ? 1 : 0.45;
        this.ringAngleOuter =
          (this.ringAngleOuter + CONFIG.baseRingRotationSpeed * speedMultiplier * dt) %
          MathUtils.TAU;
        this.ringAngleInner =
          (this.ringAngleInner - CONFIG.baseRingRotationSpeed * 1.4 * speedMultiplier * dt) %
          MathUtils.TAU;
      }
    },

    render(ctx, viewport, state) {
      const { width, height, centerX, centerY, planisphereRadius } = viewport;

      // 1. Deep navy celestial backdrop
      DrawUtils.drawRadialBackdrop(ctx, width, height, centerX, centerY, planisphereRadius);

      // 2. Subtle twinkling starfield
      this.renderStarfield(ctx, width, height);

      // 3. Planisphere parchment disc & brass concentric rings
      this.renderPlanisphereBase(ctx, centerX, centerY, planisphereRadius);

      // 4. Pointer tracking reticle when canvas is active
      if (state.mode === GAME_STATES.ACTIVE && InputManager.pointer.active) {
        DrawUtils.drawReticle(ctx, InputManager.pointer.x, InputManager.pointer.y, 14);
      }
    },

    renderStarfield(ctx, width, height) {
      ctx.save();
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        const alpha = 0.25 + 0.5 * (0.5 + 0.5 * Math.sin(this.elapsed * 1.4 + s.phase));
        ctx.fillStyle = `rgba(250, 246, 237, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(s.nx * width, s.ny * height, s.size, 0, MathUtils.TAU);
        ctx.fill();
      }
      ctx.restore();
    },

    renderPlanisphereBase(ctx, cx, cy, radius) {
      if (radius <= 8) return;

      // Outer brass bezel halo
      DrawUtils.drawCircle(ctx, cx, cy, radius * 1.07, {
        stroke: 'rgba(212, 175, 55, 0.35)',
        lineWidth: 1.5,
      });

      // Antique parchment dial gradient
      const parchmentGrad = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius);
      parchmentGrad.addColorStop(0, PALETTE.ivory);
      parchmentGrad.addColorStop(0.55, PALETTE.parchmentLight);
      parchmentGrad.addColorStop(0.92, PALETTE.parchmentMid);
      parchmentGrad.addColorStop(1, PALETTE.parchmentEdge);

      DrawUtils.drawCircle(ctx, cx, cy, radius, {
        fill: parchmentGrad,
        stroke: PALETTE.gold,
        lineWidth: 2.5,
      });

      // Inner ink & gold astrolabe rings
      DrawUtils.drawCircle(ctx, cx, cy, radius * 0.86, {
        stroke: PALETTE.goldAntique,
        lineWidth: 1.2,
      });
      DrawUtils.drawCircle(ctx, cx, cy, radius * 0.68, {
        stroke: 'rgba(36, 28, 20, 0.35)',
        lineWidth: 1,
        dash: [6, 5],
      });
      DrawUtils.drawCircle(ctx, cx, cy, radius * 0.44, {
        stroke: PALETTE.gold,
        lineWidth: 1.4,
      });

      // Rotating degree ticks (outer & inner dials)
      DrawUtils.drawRingTicks(ctx, cx, cy, radius * 0.98, 72, radius * 0.035, {
        stroke: PALETTE.ink,
        lineWidth: 1,
        majorEvery: 6,
        majorLength: radius * 0.07,
        rotation: this.ringAngleOuter,
      });

      DrawUtils.drawRingTicks(ctx, cx, cy, radius * 0.66, 24, radius * 0.03, {
        stroke: PALETTE.goldAntique,
        lineWidth: 1.2,
        majorEvery: 3,
        majorLength: radius * 0.055,
        rotation: this.ringAngleInner,
      });

      // Central compass emblem & pivot pin
      DrawUtils.drawCompassRose(
        ctx,
        cx,
        cy,
        radius * 0.34,
        radius * 0.11,
        8,
        this.ringAngleOuter * 0.5
      );
      DrawUtils.drawCircle(ctx, cx, cy, Math.max(4, radius * 0.045), {
        fill: PALETTE.navyDeep,
        stroke: PALETTE.goldBright,
        lineWidth: 2,
      });
    },
  });

  /* =========================================================================
     8. Core Game Application & Initialization System
     ========================================================================= */
  const GameApp = {
    state: {
      mode: GAME_STATES.BOOT,
      phase: CONFIG.phaseLabel,
      initialized: false,
    },
    dom: {},
    rafId: 0,
    lastTimestamp: 0,

    async init() {
      if (this.state.initialized) return;

      this.cacheDom();
      this.setStatusText('Loading instruments…');

      Viewport.attach(this.dom.canvas);
      await AssetRegistry.loadManifest([
        { key: 'emblem', type: 'image', src: 'assets/planisphere-emblem.svg' },
      ]);

      PhaseRegistry.invoke('init', this);
      this.bindEvents();

      this.state.initialized = true;
      this.setMode(GAME_STATES.TITLE);
      this.startLoop();
    },

    cacheDom() {
      this.dom = {
        shell: document.getElementById('game-shell'),
        canvas: document.getElementById('game-canvas'),
        statusText: document.getElementById('status-text'),
        btnStart: document.getElementById('btn-start'),
        hintText: document.getElementById('hint-text'),
      };
    },

    bindEvents() {
      window.addEventListener('resize', () => this.handleResize());
      window.addEventListener('orientationchange', () => this.handleResize());

      if (this.dom.btnStart) {
        this.dom.btnStart.addEventListener('click', () => {
          this.setMode(GAME_STATES.ACTIVE);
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
        if (action.code === 'Space' || action.code === 'Enter') {
          if (this.state.mode === GAME_STATES.TITLE) {
            action.event.preventDefault();
            this.setMode(GAME_STATES.ACTIVE);
          } else if (action.code === 'Space') {
            action.event.preventDefault();
            this.togglePause();
          }
        } else if (action.code === 'Escape' && this.state.mode !== GAME_STATES.TITLE) {
          this.setMode(GAME_STATES.TITLE);
        }
      }

      PhaseRegistry.invoke('onInput', action, this.state, Viewport);
    },

    togglePause() {
      if (this.state.mode === GAME_STATES.ACTIVE) {
        this.setMode(GAME_STATES.PAUSED);
      } else if (this.state.mode === GAME_STATES.PAUSED) {
        this.setMode(GAME_STATES.ACTIVE);
      }
    },

    setMode(nextMode) {
      this.state.mode = nextMode;
      if (this.dom.shell) {
        this.dom.shell.dataset.state = nextMode;
      }
      if (
        nextMode === GAME_STATES.ACTIVE &&
        this.dom.btnStart &&
        document.activeElement === this.dom.btnStart
      ) {
        this.dom.btnStart.blur();
      }

      const statusLabels = {
        [GAME_STATES.BOOT]: 'Initializing…',
        [GAME_STATES.TITLE]: 'Observatory Ready',
        [GAME_STATES.ACTIVE]: 'Canvas Active · Phase 0',
        [GAME_STATES.PAUSED]: 'Paused',
      };
      this.setStatusText(statusLabels[nextMode] || nextMode);

      if (this.dom.hintText) {
        this.dom.hintText.textContent =
          nextMode === GAME_STATES.ACTIVE
            ? 'Press Space to pause · Press Esc for title · Resize window freely'
            : 'Click Enter Observatory or press Space to preview canvas';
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
      PhaseRegistry.invoke('update', dt, this.state, Viewport);
    },

    render() {
      if (!Viewport.ctx) return;
      PhaseRegistry.invoke('render', Viewport.ctx, Viewport, this.state);
    },
  };

  /* =========================================================================
     9. Public Namespace & Bootstrap
     ========================================================================= */
  global.ParchmentPlanisphere = {
    CONFIG,
    PALETTE,
    GAME_STATES,
    MathUtils,
    DrawUtils,
    AssetRegistry,
    PhaseRegistry,
    Viewport,
    InputManager,
    GameApp,
  };

  document.addEventListener('DOMContentLoaded', () => {
    GameApp.init().catch((err) => {
      console.error('[Parchment Planisphere] Initialization failed:', err);
    });
  });
})(window);
