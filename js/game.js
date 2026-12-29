import { CONFIG } from "./config.js";
import { ObstacleManager } from "./obstacles.js";

/**
 * 2D Coastal Environment scene with sky, ocean-themed background,
 * vertical light shafts, animated layered water, rocky ledges,
 * tidepools, and interactive environmental elements.
 */
export class GameScene {
  constructor() {
    this.level = 1;
    this.reset();
  }

  loadLevel(level = 1) {
    this.level = level;
    this.reset();
  }

  reset() {
    const w = CONFIG.logicalWidth;
    const h = CONFIG.logicalHeight;

    this.time = 0;

    // Player lantern/orb with smooth velocity-based physics and animation state
    this.player = {
      x: w * 0.5,
      y: CONFIG.environment.waterBaseY - 12,
      vx: 0,
      vy: 0,
      angle: 0,
      radius: CONFIG.player.radius,
      color: CONFIG.player.color,
      squashX: 1,
      squashY: 1,
      animPhase: 0,
      pulseCooldown: 0,
    };

    // Optional mouse target when user clicks on the canvas
    this.moveTarget = null;
    this.interactionPulses = [];
    this.interactPrompt = null; // { x, y, label }
    this._wasEPressed = false;
    this._wasPointerDown = false;

    // Solid boulder colliders (shared between rendering and collision detection)
    this.boulders = [
      { x: 85, y: 565, rx: 105, ry: 68, topColor: "#475569", bottomColor: "#1e293b" },
      { x: 500, y: 565, rx: 82, ry: 34, topColor: "#475569", bottomColor: "#1e293b" },
      { x: 1195, y: 555, rx: 115, ry: 74, topColor: "#475569", bottomColor: "#1e293b" },
    ];

    this.trail = [];
    this.ripples = [];
    this.splashes = [];

    // Vertical light shafts (god rays)
    this.shafts = Array.from({ length: CONFIG.environment.shaftCount }, (_, i) => ({
      baseX: 120 + i * 205 + Math.sin(i * 1.9) * 45,
      width: 55 + (i % 3) * 32,
      alpha: 0.08 + (i % 2) * 0.05,
      speed: 0.25 + (i % 3) * 0.11,
      phase: i * 1.3,
    }));

    // Distant drifting clouds
    this.clouds = [
      { x: 140, y: 82, w: 190, h: 36, speed: 9 },
      { x: 520, y: 60, w: 240, h: 42, speed: 6 },
      { x: 930, y: 98, w: 210, h: 34, speed: 11 },
      { x: 1180, y: 70, w: 160, h: 28, speed: 7 },
    ];

    // Seagulls that glide and can be startled when player/pointer approaches
    this.birds = Array.from({ length: CONFIG.environment.birdCount }, (_, i) => ({
      x: 160 + i * 230,
      y: 110 + (i % 3) * 34,
      vx: 32 + (i % 3) * 14,
      vy: 0,
      wingPhase: i * 1.4,
      scale: 0.8 + (i % 3) * 0.2,
      startleTimer: 0,
    }));

    // Ambient floating sea mist / bubbles in tidepools
    this.bubbles = Array.from({ length: CONFIG.environment.bubbleCount }, (_, i) => ({
      x: 180 + (i * 53) % (w - 360),
      y: 520 + (i * 37) % 160,
      r: 2 + (i % 4),
      speed: 14 + (i % 5) * 6,
      phase: i * 0.9,
    }));

    // Interactive tidepool definitions
    this.tidepools = [
      { x: 315, y: 585, rx: 132, ry: 42, color: "#0c4a6e", glow: 0 },
      { x: 675, y: 615, rx: 168, ry: 50, color: "#0e7490", glow: 0 },
      { x: 1010, y: 575, rx: 112, ry: 36, color: "#155e75", glow: 0 },
    ];

    // Introductory level: 2 hypsometer nodes connected in sequence (1 -> 2)
    this.hypsometers = [
      {
        id: 1,
        label: "H-1",
        x: 300,
        y: 486,
        nodeX: 300,
        nodeY: 420,
        activated: false,
        pressure: 0.1,
        targetPressure: 0.1,
        heat: 0,
        boilPhase: 0,
        errorFlash: 0,
        steam: [],
        tubeBubbles: Array.from({ length: 10 }, (_, i) => ({
          y: i * 8,
          xOffset: ((i % 3) - 1) * 4,
          r: 1.5 + (i % 3) * 0.7,
          speed: 22 + (i % 4) * 10,
        })),
      },
      {
        id: 2,
        label: "H-2",
        x: 960,
        y: 480,
        nodeX: 960,
        nodeY: 414,
        activated: false,
        pressure: 0.1,
        targetPressure: 0.1,
        heat: 0,
        boilPhase: 1.2,
        errorFlash: 0,
        steam: [],
        tubeBubbles: Array.from({ length: 10 }, (_, i) => ({
          y: i * 8,
          xOffset: ((i % 3) - 1) * 4,
          r: 1.5 + (i % 3) * 0.7,
          speed: 24 + (i % 4) * 10,
        })),
      },
    ];
    this.nextNodeIndex = 0; // Sequence: 1 -> 2
    this.sequenceComplete = false;
    this.statusNotice = { text: "", timer: 0, color: "#38bdf8" };

    // Three vertical measurement shafts (measured as nodes connect)
    this.measurementShafts = [
      { id: 1, x: 300, baseY: 420, targetHeight: 12.4, measured: 0, active: false },
      { id: 2, x: 640, baseY: 430, targetHeight: 18.6, measured: 0, active: false },
      { id: 3, x: 960, baseY: 414, targetHeight: 24.8, measured: 0, active: false },
    ];

    // Slippery wet platforms (dramatically reduce player friction while crossing)
    this.slipperyPlatforms = [
      { x: 420, y: 458, w: 170, h: 18 },
      { x: 690, y: 448, w: 170, h: 18 },
    ];
    this.onSlipperySurface = false;

    // Temporary pressure fluctuation obstacle timer
    this.pressureFluctuation = {
      timer: this.level === 2 ? 4.0 : 6.0,
      duration: 0,
      strength: 0,
    };

    // Level 2 challenging environment: 3 hypsometer nodes, 5 shafts, moon-tide eddies,
    // directional water currents, and temporarily blocked shafts.
    // Level 3 final underwater environment: 4 hypsometer nodes, 7 shafts,
    // darker abyssal ocean visuals, bioluminescence, and glowing machinery.
    if (this.level === 3) {
      const makeBubbles = () =>
        Array.from({ length: 12 }, (_, i) => ({
          y: i * 6,
          xOffset: ((i % 3) - 1) * 4,
          r: 1.5 + (i % 3) * 0.7,
          speed: 26 + (i % 4) * 10,
        }));

      this.hypsometers = [
        { id: 1, label: "H-1", x: 180, y: 492, nodeX: 180, nodeY: 426, activated: false, pressure: 0.1, targetPressure: 0.1, heat: 0, boilPhase: 0, errorFlash: 0, leaking: false, leakFlash: 0, steam: [], tubeBubbles: makeBubbles() },
        { id: 2, label: "H-2", x: 485, y: 472, nodeX: 485, nodeY: 406, activated: false, pressure: 0.1, targetPressure: 0.1, heat: 0, boilPhase: 0.9, errorFlash: 0, leaking: false, leakFlash: 0, steam: [], tubeBubbles: makeBubbles() },
        { id: 3, label: "H-3", x: 795, y: 472, nodeX: 795, nodeY: 406, activated: false, pressure: 0.1, targetPressure: 0.1, heat: 0, boilPhase: 1.8, errorFlash: 0, leaking: false, leakFlash: 0, steam: [], tubeBubbles: makeBubbles() },
        { id: 4, label: "H-4", x: 1100, y: 490, nodeX: 1100, nodeY: 424, activated: false, pressure: 0.1, targetPressure: 0.1, heat: 0, boilPhase: 2.7, errorFlash: 0, leaking: false, leakFlash: 0, steam: [], tubeBubbles: makeBubbles() },
      ];

      this.measurementShafts = [
        { id: 1, x: 180, baseY: 426, targetHeight: 8.5, measured: 0, active: false, blocked: false, blockTimer: 2.0 },
        { id: 2, x: 332, baseY: 432, targetHeight: 12.0, measured: 0, active: false, blocked: false, blockTimer: 3.4 },
        { id: 3, x: 485, baseY: 406, targetHeight: 15.5, measured: 0, active: false, blocked: false, blockTimer: 4.1 },
        { id: 4, x: 640, baseY: 420, targetHeight: 19.0, measured: 0, active: false, blocked: false, blockTimer: 2.8 },
        { id: 5, x: 795, baseY: 406, targetHeight: 22.5, measured: 0, active: false, blocked: false, blockTimer: 3.6 },
        { id: 6, x: 948, baseY: 432, targetHeight: 26.0, measured: 0, active: false, blocked: false, blockTimer: 4.4 },
        { id: 7, x: 1100, baseY: 424, targetHeight: 29.5, measured: 0, active: false, blocked: false, blockTimer: 3.1 },
      ];

      this.eddies = [
        { x: 340, y: 310, baseX: 340, rangeX: 95, speed: 82, dir: 1, r: 44, phase: 0 },
        { x: 640, y: 345, baseX: 640, rangeX: 130, speed: 92, dir: -1, r: 48, phase: 1.5 },
        { x: 940, y: 300, baseX: 940, rangeX: 100, speed: 85, dir: 1, r: 44, phase: 3.1 },
      ];

      this.currents = [
        { x: 220, y: 265, w: 320, h: 46, forceX: 170 },
        { x: 740, y: 365, w: 340, h: 46, forceX: -175 },
      ];

      this.bioParticles = Array.from({ length: 32 }, (_, i) => ({
        x: (i * 41) % w,
        y: 120 + (i * 29) % (h - 160),
        r: 1.5 + (i % 3) * 1.1,
        speed: 10 + (i % 5) * 4,
        phase: i * 0.7,
      }));
    } else if (this.level === 2) {
      const makeBubbles = () =>
        Array.from({ length: 10 }, (_, i) => ({
          y: i * 8,
          xOffset: ((i % 3) - 1) * 4,
          r: 1.5 + (i % 3) * 0.7,
          speed: 24 + (i % 4) * 10,
        }));

      this.hypsometers = [
        { id: 1, label: "H-1", x: 210, y: 488, nodeX: 210, nodeY: 422, activated: false, pressure: 0.1, targetPressure: 0.1, heat: 0, boilPhase: 0, errorFlash: 0, steam: [], tubeBubbles: makeBubbles() },
        { id: 2, label: "H-2", x: 640, y: 472, nodeX: 640, nodeY: 406, activated: false, pressure: 0.1, targetPressure: 0.1, heat: 0, boilPhase: 1.1, errorFlash: 0, steam: [], tubeBubbles: makeBubbles() },
        { id: 3, label: "H-3", x: 1055, y: 482, nodeX: 1055, nodeY: 416, activated: false, pressure: 0.1, targetPressure: 0.1, heat: 0, boilPhase: 2.2, errorFlash: 0, steam: [], tubeBubbles: makeBubbles() },
      ];

      this.measurementShafts = [
        { id: 1, x: 210, baseY: 422, targetHeight: 10.2, measured: 0, active: false, blocked: false, blockTimer: 1.5 },
        { id: 2, x: 425, baseY: 430, targetHeight: 14.8, measured: 0, active: false, blocked: false, blockTimer: 3.0 },
        { id: 3, x: 640, baseY: 406, targetHeight: 19.4, measured: 0, active: false, blocked: false, blockTimer: 4.2 },
        { id: 4, x: 850, baseY: 428, targetHeight: 23.6, measured: 0, active: false, blocked: false, blockTimer: 2.4 },
        { id: 5, x: 1055, baseY: 416, targetHeight: 28.2, measured: 0, active: false, blocked: false, blockTimer: 3.8 },
      ];

      this.eddies = [
        { x: 420, y: 315, baseX: 420, rangeX: 110, speed: 68, dir: 1, r: 44, phase: 0 },
        { x: 840, y: 350, baseX: 840, rangeX: 120, speed: 78, dir: -1, r: 48, phase: 1.8 },
      ];

      this.currents = [
        { x: 260, y: 270, w: 300, h: 48, forceX: 145 },
        { x: 700, y: 370, w: 320, h: 48, forceX: -155 },
      ];
    } else {
      this.eddies = [];
      this.currents = [];
    }

    // Pressure leakage state & repair bonus timer
    this.leakTimer = this.level === 2 ? 5.5 : 8.5;
    for (const hm of this.hypsometers) {
      hm.leaking = false;
      hm.leakFlash = 0;
    }

    // Collapsing platforms (warning shake -> collapse -> automatic recovery)
    this.collapsingPlatforms =
      this.level >= 2
        ? [
            { x: 545, y: 492, w: 120, h: 16, state: "solid", timer: 0, shake: 0 },
            { x: 920, y: 486, w: 110, h: 16, state: "solid", timer: 0, shake: 0 },
          ]
        : [];

    // Sudden pressure-drop event (periodic warning + rapid drop + recovery)
    this.pressureDrop = {
      timer: this.level === 3 ? 7.0 : 12.0,
      active: false,
      duration: 0,
    };

    // Collapsing platforms with warning shake & recovery visual
    for (const cp of this.collapsingPlatforms) {
      if (cp.state === "collapsed") {
        ctx.save();
        ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
        ctx.setLineDash([5, 5]);
        ctx.strokeRect(cp.x, cp.y, cp.w, cp.h);
        ctx.setLineDash([]);
        ctx.restore();
        continue;
      }
      ctx.save();
      ctx.fillStyle = cp.state === "warning" ? "#b45309" : "#475569";
      ctx.strokeStyle = cp.state === "warning" ? "#fde047" : "#94a3b8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cp.x + cp.shake, cp.y, cp.w, cp.h, 5);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Rotating water-current barriers (timed opening & closing gates)
    this.rotatingBarriers =
      this.level >= 2
        ? [
            { x: 430, y: 390, len: 88, angle: 0, targetAngle: 0, timer: 0, open: false, period: 3.2, cooldown: 0 },
            { x: 850, y: 380, len: 88, angle: 0, targetAngle: 0, timer: 1.6, open: true, period: 3.2, cooldown: 0 },
          ]
        : [];

    // Elevation measurement, combo scoring & countdown timer
    this.score = 0;
    this.combo = 0;
    this.cleanPass = true;
    this.timeLeft = this.level === 2 ? 40.0 : 45.0;
    this.roundOver = false;
    this.elevationTargets = this.level === 2 ? [10.2, 19.4, 28.2] : [12.4, 24.8];
    this.measuredHeights = this.elevationTargets.map(() => 0);
    this.floatingTexts = [];

    // Reusable obstacle system (patrolling sea mines & erupting steam geysers)
    this.obstacleManager = new ObstacleManager([
      {
        id: "urchin-left",
        type: "patrol",
        x: 415,
        y: 350,
        radius: 18,
        rangeX: 110,
        speed: 95,
        hitCooldown: 1.5,
        knockback: 310,
        timePenalty: 2.0,
        warningText: "Warning: Sea urchin impact! (-2s)",
      },
      {
        id: "urchin-right",
        type: "patrol",
        x: 845,
        y: 315,
        radius: 18,
        rangeX: 120,
        speed: 110,
        dir: -1,
        hitCooldown: 1.5,
        knockback: 310,
        timePenalty: 2.0,
        warningText: "Warning: Sea urchin impact! (-2s)",
      },
      {
        id: "geyser-mid",
        type: "geyser",
        x: 430,
        y: 512,
        width: 34,
        height: 175,
        cycleDuration: 4.8,
        warningDuration: 1.2,
        activeDuration: 1.2,
        initialOffset: 1.1,
        hitCooldown: 1.6,
        knockback: 340,
        timePenalty: 3.0,
        warningText: "Warning: Steam geyser blast! (-3s)",
      },
      {
        id: "geyser-east",
        type: "geyser",
        x: 860,
        y: 510,
        width: 34,
        height: 175,
        cycleDuration: 5.2,
        warningDuration: 1.2,
        activeDuration: 1.2,
        initialOffset: 3.0,
        hitCooldown: 1.6,
        knockback: 340,
        timePenalty: 3.0,
        warningText: "Warning: Steam geyser blast! (-3s)",
      },
    ]);

    // Interactive kelp/anemones inside tidepools
    this.kelp = [
      { x: 250, y: 598, h: 36, phase: 0.2, bend: 0, color: "#2dd4bf" },
      { x: 285, y: 604, h: 28, phase: 1.1, bend: 0, color: "#14b8a6" },
      { x: 365, y: 596, h: 32, phase: 2.3, bend: 0, color: "#34d399" },
      { x: 600, y: 628, h: 42, phase: 0.7, bend: 0, color: "#2dd4bf" },
      { x: 642, y: 636, h: 30, phase: 1.9, bend: 0, color: "#38bdf8" },
      { x: 735, y: 630, h: 38, phase: 2.8, bend: 0, color: "#34d399" },
      { x: 965, y: 588, h: 28, phase: 0.5, bend: 0, color: "#2dd4bf" },
      { x: 1045, y: 586, h: 34, phase: 1.6, bend: 0, color: "#14b8a6" },
    ];

    // Small starfish accents resting in tidepools
    this.starfish = [
      { x: 325, y: 596, r: 9, color: "#fb7185", rot: 0.3 },
      { x: 685, y: 624, r: 10, color: "#f97316", rot: 1.1 },
      { x: 1012, y: 586, r: 8, color: "#f472b6", rot: 0.8 },
    ];

    // Tiny darting crab that scurries away when approached
    this.crab = {
      x: 495,
      y: 558,
      baseX: 495,
      vx: 0,
      scurryTimer: 0,
    };

    // Subtle pointer interaction throttle
    this._lastRippleTime = 0;
  }

  _spawnRipple(x, y, maxRadius = 64, color = "rgba(186, 230, 253, 0.65)") {
    this.ripples.push({ x, y, r: 4, maxRadius, alpha: 0.85, color });
    if (this.ripples.length > 28) {
      this.ripples.shift();
    }
  }

  _spawnSplash(x, y, count = 6) {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI + Math.random() * Math.PI;
      const speed = 45 + Math.random() * 95;
      this.splashes.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 20,
        r: 2 + Math.random() * 2.5,
        life: 0.55 + Math.random() * 0.3,
        maxLife: 0.85,
      });
    }
    if (this.splashes.length > 48) {
      this.splashes.splice(0, this.splashes.length - 48);
    }
  }

  _isInWaterOrPool(x, y) {
    const waterLine = CONFIG.environment.waterBaseY - 10;
    if (y >= waterLine && y <= 505) return true;
    for (const pool of this.tidepools) {
      const nx = (x - pool.x) / pool.rx;
      const ny = (y - pool.y) / pool.ry;
      if (nx * nx + ny * ny <= 1.05) return true;
    }
    return false;
  }

  _triggerInteraction(x, y) {
    if (this.player.pulseCooldown > 0) return;
    this.player.pulseCooldown = 0.35;

    const maxR = CONFIG.player.interactRadius;
    this.interactionPulses.push({ x, y, r: 8, maxRadius: maxR, alpha: 0.95 });
    this._spawnRipple(x, y, maxR * 0.85);
    this._spawnSplash(x, y, 8);

    // Activate nearby tidepools
    for (const pool of this.tidepools) {
      const dist = Math.hypot(x - pool.x, y - pool.y);
      if (dist < pool.rx + maxR * 0.65) {
        pool.glow = 1.0;
        this._spawnRipple(pool.x, pool.y, pool.rx * 0.72);
      }
    }

    // Startle nearby seagulls
    for (const bird of this.birds) {
      const dist = Math.hypot(x - bird.x, y - bird.y);
      if (dist < maxR * 1.9) {
        bird.startleTimer = 1.9;
        bird.vy = -70;
        bird.vx = bird.x >= x ? 115 : -115;
      }
    }

    // Push nearby kelp
    for (const k of this.kelp) {
      const dist = Math.hypot(x - k.x, y - k.y);
      if (dist < maxR * 1.2) {
        k.bend += Math.sign(k.x - x || 1) * 34;
      }
    }

    // Scurry crab
    const crabDist = Math.hypot(x - this.crab.x, y - this.crab.y);
    if (crabDist < maxR * 1.4) {
      this.crab.vx = this.crab.x >= x ? 165 : -165;
      this.crab.scurryTimer = 1.0;
    }

    // Repair leaking hypsometer node OR activate next node in sequence
    for (let i = 0; i < this.hypsometers.length; i++) {
      const hm = this.hypsometers[i];
      const d = Math.hypot(x - hm.nodeX, y - hm.nodeY);
      if (d <= maxR * 0.95 && hm.leaking) {
        hm.leaking = false;
        hm.targetPressure = Math.max(hm.targetPressure, 0.78);
        this.score += 75;
        this.floatingTexts.push({
          x: hm.nodeX,
          y: hm.nodeY - 26,
          text: "+75  Repaired!",
          color: "#34d399",
          life: 1.2,
          maxLife: 1.2,
        });
        this.statusNotice = {
          text: `Node ${hm.id} leak repaired! Pressure recovering.`,
          timer: 2.0,
          color: "#34d399",
        };
        this._spawnRipple(hm.nodeX, hm.nodeY, 56);
        break;
      }
      if (d <= maxR * 0.95 && !hm.activated) {
        if (this.roundOver) break;
        if (i === this.nextNodeIndex) {
          hm.activated = true;
          hm.targetPressure = 0.72 + i * 0.08;
          this.nextNodeIndex += 1;
          this.combo += 1;

          const nodePoints = 150 * this.combo;
          const timeBonus = this.cleanPass ? 5.0 : 3.0;
          this.score += nodePoints;
          this.timeLeft = Math.min(99, this.timeLeft + timeBonus);
          this.floatingTexts.push({
            x: hm.nodeX,
            y: hm.nodeY - 26,
            text: `+${nodePoints}  +${timeBonus.toFixed(0)}s`,
            color: "#38bdf8",
            life: 1.4,
            maxLife: 1.4,
          });

          this._spawnRipple(hm.nodeX, hm.nodeY, 64);
          this._spawnSplash(hm.nodeX, hm.y - 68, 6);

          if (this.nextNodeIndex >= this.hypsometers.length) {
            this.sequenceComplete = true;
            const completionBonus = 500 + (this.cleanPass ? 300 : 0);
            const finalTimeBonus = this.cleanPass ? 10.0 : 0;
            this.score += completionBonus;
            this.timeLeft = Math.min(99, this.timeLeft + finalTimeBonus);
            for (const station of this.hypsometers) {
              station.targetPressure = 0.92;
            }
            this.statusNotice = {
              text: this.cleanPass
                ? `Clean Elevation Complete! +${completionBonus} pts (+10s)`
                : `Elevation Complete! +${completionBonus} pts`,
              timer: 5.0,
              color: "#34d399",
            };
          } else {
            this.statusNotice = {
              text: `Shaft ${hm.id}: ${this.elevationTargets[i].toFixed(1)}m  |  x${this.combo} Combo`,
              timer: 2.6,
              color: "#38bdf8",
            };
          }
        } else {
          hm.errorFlash = 1.0;
          this.combo = 0;
          this.cleanPass = false;
          this.statusNotice = {
            text: `Wrong order — Combo reset! Activate Node ${this.nextNodeIndex + 1}`,
            timer: 2.2,
            color: "#f59e0b",
          };
        }
        break;
      }
    }
  }

  _resolveBoulderCollisions() {
    const p = this.player;
    for (const b of this.boulders) {
      // Expand ellipse by player radius for smooth circle-vs-ellipse check
      const rx = b.rx + p.radius;
      const ry = b.ry + p.radius;
      const dx = p.x - b.x;
      const dy = p.y - b.y;
      const norm = (dx * dx) / (rx * rx) + (dy * dy) / (ry * ry);

      if (norm < 1 && norm > 0.0001) {
        const scale = 1 / Math.sqrt(norm);
        const targetX = b.x + dx * scale;
        const targetY = b.y + dy * scale;

        // Push player smoothly outside the boulder
        p.x = targetX;
        p.y = targetY;

        // Compute outward surface normal and remove inward velocity component
        const nx = (dx / (rx * rx));
        const ny = (dy / (ry * ry));
        const nLen = Math.hypot(nx, ny) || 1;
        const unx = nx / nLen;
        const uny = ny / nLen;

        const vn = p.vx * unx + p.vy * uny;
        if (vn < 0) {
          p.vx -= vn * unx * 1.25;
          p.vy -= vn * uny * 1.25;
          p.squashX = 0.85;
          p.squashY = 1.15;
        }
      }
    }
  }

  update(dt, engine) {
    this.time += dt;
    const w = engine.width;
    const h = engine.height;
    const p = this.player;

    if (p.pulseCooldown > 0) p.pulseCooldown = Math.max(0, p.pulseCooldown - dt);

    // Keyboard input direction
    let ix = 0;
    let iy = 0;
    if (engine.keys.has("arrowleft") || engine.keys.has("a")) ix -= 1;
    if (engine.keys.has("arrowright") || engine.keys.has("d")) ix += 1;
    if (engine.keys.has("arrowup") || engine.keys.has("w")) iy -= 1;
    if (engine.keys.has("arrowdown") || engine.keys.has("s")) iy += 1;

    const isBoosting = engine.keys.has("shift");
    const maxSpeed = isBoosting ? CONFIG.player.boostSpeed : CONFIG.player.maxSpeed;
    const accel = CONFIG.player.acceleration * (isBoosting ? 1.35 : 1);

    // Edge-triggered pointer click sets a target destination (and interacts if close)
    const pointerJustPressed = engine.pointer.active && !this._wasPointerDown;
    this._wasPointerDown = engine.pointer.active;
    if (pointerJustPressed) {
      const clickDist = Math.hypot(engine.pointer.x - p.x, engine.pointer.y - p.y);
      if (clickDist <= p.radius * 2.4) {
        this._triggerInteraction(p.x, p.y);
      } else {
        this.moveTarget = { x: engine.pointer.x, y: engine.pointer.y };
        this._spawnRipple(engine.pointer.x, engine.pointer.y, 28);
      }
    }

    // Apply smooth acceleration from keyboard or mouse
    if (ix !== 0 || iy !== 0) {
      this.moveTarget = null;
      const len = Math.hypot(ix, iy);
      p.vx += (ix / len) * accel * dt;
      p.vy += (iy / len) * accel * dt;
    } else if (engine.pointer.active) {
      this.moveTarget = null;
      const toX = engine.pointer.x - p.x;
      const toY = engine.pointer.y - p.y;
      const dist = Math.hypot(toX, toY);
      if (dist > 8) {
        p.vx += (toX / dist) * accel * dt;
        p.vy += (toY / dist) * accel * dt;
      }
    } else if (this.moveTarget) {
      const toX = this.moveTarget.x - p.x;
      const toY = this.moveTarget.y - p.y;
      const dist = Math.hypot(toX, toY);
      if (dist > 10) {
        p.vx += (toX / dist) * accel * 0.9 * dt;
        p.vy += (toY / dist) * accel * 0.9 * dt;
      } else {
        this.moveTarget = null;
      }
    }

    // Apply smooth friction/damping (reduced on slippery wet platforms)
    this.onSlipperySurface = this.slipperyPlatforms.some(
      (pl) =>
        p.x >= pl.x - p.radius * 0.4 &&
        p.x <= pl.x + pl.w + p.radius * 0.4 &&
        p.y >= pl.y - p.radius &&
        p.y <= pl.y + pl.h + p.radius * 0.5
    );
    const activeFriction = this.onSlipperySurface ? 1.15 : CONFIG.player.friction;
    const damping = Math.exp(-activeFriction * dt);
    p.vx *= damping;
    p.vy *= damping;

    // Clamp max speed
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > maxSpeed) {
      p.vx = (p.vx / speed) * maxSpeed;
      p.vy = (p.vy / speed) * maxSpeed;
    }

    // Integrate position
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // Boundary restrictions with soft bounce
    const r = p.radius;
    const minY = r + 14;
    const maxY = h - r - 6;
    if (p.x < r) {
      p.x = r;
      p.vx = Math.abs(p.vx) * 0.35;
    } else if (p.x > w - r) {
      p.x = w - r;
      p.vx = -Math.abs(p.vx) * 0.35;
    }
    if (p.y < minY) {
      p.y = minY;
      p.vy = Math.abs(p.vy) * 0.35;
    } else if (p.y > maxY) {
      p.y = maxY;
      p.vy = -Math.abs(p.vy) * 0.35;
    }

    // Solid boulder collision detection & resolution
    this._resolveBoulderCollisions();

    // Update reusable obstacles (movement, warnings, collisions, cooldowns)
    if (this.obstacleManager) {
      this.obstacleManager.update(dt, p, this);
    }

    // Update facing angle & squash-and-stretch animations
    const currentSpeed = Math.hypot(p.vx, p.vy);
    const moving = currentSpeed > 24;
    if (moving) {
      p.angle = Math.atan2(p.vy, p.vx);
    }
    const stretch = Math.min(0.24, currentSpeed / 1800);
    p.squashX += (1 + stretch - p.squashX) * Math.min(1, dt * 12);
    p.squashY += (1 - stretch * 0.7 - p.squashY) * Math.min(1, dt * 12);
    p.animPhase += (3.2 + currentSpeed * 0.025) * dt;

    // Edge-triggered interaction key [E]
    const ePressed = engine.keys.has("e");
    if (ePressed && !this._wasEPressed) {
      this._triggerInteraction(p.x, p.y);
    }
    this._wasEPressed = ePressed;

    // Motion trail
    this.trail.push({ x: p.x, y: p.y });
    if (this.trail.length > 16) this.trail.shift();

    // Interactive ripples and splashes when moving through water or tidepools
    if (moving && this._isInWaterOrPool(p.x, p.y)) {
      if (this.time - this._lastRippleTime > 0.12) {
        this._spawnRipple(p.x, p.y, 58);
        this._spawnSplash(p.x, p.y, 2);
        this._lastRippleTime = this.time;
      }
    }

      // Determine nearby interactable prompt
    this.interactPrompt = null;
    for (let i = 0; i < this.hypsometers.length; i++) {
      const hm = this.hypsometers[i];
      if (hm.leaking && Math.hypot(p.x - hm.nodeX, p.y - hm.nodeY) < 100) {
        this.interactPrompt = { x: hm.nodeX, y: hm.nodeY - 32, label: `[E] Repair ${hm.label} Leak` };
        break;
      }
      if (!hm.activated && Math.hypot(p.x - hm.nodeX, p.y - hm.nodeY) < 95) {
        const label =
          i === this.nextNodeIndex
            ? `[E] Activate Node ${hm.id}`
            : `[!] Need Node ${this.nextNodeIndex + 1} first`;
        this.interactPrompt = { x: hm.nodeX, y: hm.nodeY - 30, label };
        break;
      }
    }
    if (!this.interactPrompt) {
      for (const pool of this.tidepools) {
        if (Math.hypot(p.x - pool.x, p.y - pool.y) < pool.rx + 42) {
          this.interactPrompt = { x: p.x, y: p.y - 34, label: "[E] Splash Tidepool" };
          break;
        }
      }
    }
    if (!this.interactPrompt && Math.hypot(p.x - this.crab.x, p.y - this.crab.y) < 120) {
      this.interactPrompt = { x: p.x, y: p.y - 34, label: "[E] Startle Crab" };
    }

    // Countdown timer and elevation beam progress
    if (!this.sequenceComplete && !this.roundOver) {
      this.timeLeft = Math.max(0, this.timeLeft - dt);
      if (this.timeLeft <= 0) {
        this.roundOver = true;
        this.statusNotice = {
          text: "Time Up! Press Reset to try again",
          timer: 99,
          color: "#f87171",
        };
      }
    }
    for (let i = 0; i < this.hypsometers.length; i++) {
      const target = this.hypsometers[i].activated ? this.elevationTargets[i] : 0;
      this.measuredHeights[i] += (target - this.measuredHeights[i]) * Math.min(1, dt * 3.2);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y -= 32 * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }

    // Update temporary pressure fluctuations
    const pf = this.pressureFluctuation;
    if (!this.sequenceComplete && !this.roundOver) {
      if (pf.duration > 0) {
        pf.duration = Math.max(0, pf.duration - dt);
        pf.strength = Math.sin(this.time * 12) * 0.22;
      } else {
        pf.timer -= dt;
        pf.strength *= Math.exp(-5 * dt);
        if (pf.timer <= 0) {
          pf.duration = 2.6;
          pf.timer = 9.0;
          this.statusNotice = {
            text: "Warning: Temporary pressure fluctuation!",
            timer: 2.2,
            color: "#f59e0b",
          };
        }
      }
    } else {
      pf.strength = 0;
    }

    // Update the vertical measurement shafts & Level 2 blocked-shaft cycles
    // Level 3 final underwater environment: 4 hypsometer nodes, 7 shafts,
    // darker abyssal ocean visuals, bioluminescence, and glowing machinery.
    if (this.level === 3) {
      const makeBubbles = () =>
        Array.from({ length: 12 }, (_, i) => ({
          y: i * 6,
          xOffset: ((i % 3) - 1) * 4,
          r: 1.5 + (i % 3) * 0.7,
          speed: 26 + (i % 4) * 10,
        }));

      this.hypsometers = [
        { id: 1, label: "H-1", x: 180, y: 492, nodeX: 180, nodeY: 426, activated: false, pressure: 0.1, targetPressure: 0.1, heat: 0, boilPhase: 0, errorFlash: 0, leaking: false, leakFlash: 0, steam: [], tubeBubbles: makeBubbles() },
        { id: 2, label: "H-2", x: 485, y: 472, nodeX: 485, nodeY: 406, activated: false, pressure: 0.1, targetPressure: 0.1, heat: 0, boilPhase: 0.9, errorFlash: 0, leaking: false, leakFlash: 0, steam: [], tubeBubbles: makeBubbles() },
        { id: 3, label: "H-3", x: 795, y: 472, nodeX: 795, nodeY: 406, activated: false, pressure: 0.1, targetPressure: 0.1, heat: 0, boilPhase: 1.8, errorFlash: 0, leaking: false, leakFlash: 0, steam: [], tubeBubbles: makeBubbles() },
        { id: 4, label: "H-4", x: 1100, y: 490, nodeX: 1100, nodeY: 424, activated: false, pressure: 0.1, targetPressure: 0.1, heat: 0, boilPhase: 2.7, errorFlash: 0, leaking: false, leakFlash: 0, steam: [], tubeBubbles: makeBubbles() },
      ];

      this.measurementShafts = [
        { id: 1, x: 180, baseY: 426, targetHeight: 8.5, measured: 0, active: false, blocked: false, blockTimer: 2.0 },
        { id: 2, x: 332, baseY: 432, targetHeight: 12.0, measured: 0, active: false, blocked: false, blockTimer: 3.4 },
        { id: 3, x: 485, baseY: 406, targetHeight: 15.5, measured: 0, active: false, blocked: false, blockTimer: 4.1 },
        { id: 4, x: 640, baseY: 420, targetHeight: 19.0, measured: 0, active: false, blocked: false, blockTimer: 2.8 },
        { id: 5, x: 795, baseY: 406, targetHeight: 22.5, measured: 0, active: false, blocked: false, blockTimer: 3.6 },
        { id: 6, x: 948, baseY: 432, targetHeight: 26.0, measured: 0, active: false, blocked: false, blockTimer: 4.4 },
        { id: 7, x: 1100, baseY: 424, targetHeight: 29.5, measured: 0, active: false, blocked: false, blockTimer: 3.1 },
      ];

      this.eddies = [
        { x: 340, y: 310, baseX: 340, rangeX: 95, speed: 82, dir: 1, r: 44, phase: 0 },
        { x: 640, y: 345, baseX: 640, rangeX: 130, speed: 92, dir: -1, r: 48, phase: 1.5 },
        { x: 940, y: 300, baseX: 940, rangeX: 100, speed: 85, dir: 1, r: 44, phase: 3.1 },
      ];

      this.currents = [
        { x: 220, y: 265, w: 320, h: 46, forceX: 170 },
        { x: 740, y: 365, w: 340, h: 46, forceX: -175 },
      ];

      this.bioParticles = Array.from({ length: 32 }, (_, i) => ({
        x: (i * 41) % w,
        y: 120 + (i * 29) % (h - 160),
        r: 1.5 + (i % 3) * 1.1,
        speed: 10 + (i % 5) * 4,
        phase: i * 0.7,
      }));
    } else if (this.level === 2) {
      this.measurementShafts[0].active = this.hypsometers[0].activated;
      this.measurementShafts[1].active = this.hypsometers[0].activated;
      this.measurementShafts[2].active = this.hypsometers[1].activated;
      this.measurementShafts[3].active = this.hypsometers[1].activated;
      this.measurementShafts[4].active = this.hypsometers[2].activated;
      for (const shaft of this.measurementShafts) {
        shaft.blockTimer -= dt;
        if (shaft.blockTimer <= 0) {
          shaft.blocked = !shaft.blocked;
          shaft.blockTimer = shaft.blocked ? 2.4 : 4.2;
        }
      }
    } else {
      this.measurementShafts[0].active = this.hypsometers[0].activated;
      this.measurementShafts[1].active = this.sequenceComplete || this.hypsometers[0].activated;
      this.measurementShafts[2].active = this.hypsometers[1].activated;
    }
    for (const shaft of this.measurementShafts) {
      const target = shaft.active && !shaft.blocked ? shaft.targetHeight : 0;
      shaft.measured += (target - shaft.measured) * Math.min(1, dt * 3.0);
    }

    // Update collapsing platforms (touch -> warning shake -> collapse -> recover)
    for (const cp of this.collapsingPlatforms) {
      const touching =
        p.x >= cp.x - p.radius * 0.4 &&
        p.x <= cp.x + cp.w + p.radius * 0.4 &&
        p.y >= cp.y - p.radius &&
        p.y <= cp.y + cp.h + p.radius * 0.4;

      if (cp.state === "solid" && touching) {
        cp.state = "warning";
        cp.timer = 1.1;
        this.statusNotice = {
          text: "Warning: Platform collapsing!",
          timer: 1.4,
          color: "#f59e0b",
        };
      } else if (cp.state === "warning") {
        cp.timer -= dt;
        cp.shake = Math.sin(this.time * 48) * 3.5;
        if (cp.timer <= 0) {
          cp.state = "collapsed";
          cp.timer = 3.2;
          cp.shake = 0;
          if (touching) {
            p.vy += 180;
            this.combo = 0;
          }
        }
      } else if (cp.state === "collapsed") {
        cp.timer -= dt;
        if (cp.timer <= 0) {
          cp.state = "solid";
        }
      }
    }

    // Sudden pressure-drop event (warning + rapid drop + automatic recovery)
    const pd = this.pressureDrop;
    if (!this.sequenceComplete && !this.roundOver) {
      if (pd.active) {
        pd.duration -= dt;
        for (const hm of this.hypsometers) {
          if (hm.activated) {
            hm.pressure = Math.max(0.08, hm.pressure - 0.16 * dt);
          }
        }
        if (pd.duration <= 0) {
          pd.active = false;
          pd.timer = this.level === 3 ? 11.0 : 14.0;
          this.statusNotice = {
            text: "Pressure drop ended — recovering.",
            timer: 1.8,
            color: "#34d399",
          };
        }
      } else {
        pd.timer -= dt;
        if (pd.timer <= 0) {
          pd.active = true;
          pd.duration = 2.2;
          this.statusNotice = {
            text: "ALERT: Sudden pressure drop across all tubes!",
            timer: 2.2,
            color: "#f87171",
          };
        }
      }
    }

    // Update rotating water-current barriers (timed open/close + collision detection)
    for (const b of this.rotatingBarriers) {
      b.timer += dt;
      if (b.timer >= b.period) {
        b.timer = 0;
        b.open = !b.open;
      }
      b.targetAngle = b.open ? -Math.PI * 0.48 : 0;
      b.angle += (b.targetAngle - b.angle) * Math.min(1, dt * 4.5);
      if (b.cooldown > 0) b.cooldown = Math.max(0, b.cooldown - dt);

      // Segment-vs-circle collision detection against rotating barrier arm
      const x1 = b.x - Math.cos(b.angle) * (b.len * 0.5);
      const y1 = b.y - Math.sin(b.angle) * (b.len * 0.5);
      const x2 = b.x + Math.cos(b.angle) * (b.len * 0.5);
      const y2 = b.y + Math.sin(b.angle) * (b.len * 0.5);

      const abx = x2 - x1;
      const aby = y2 - y1;
      const abLenSq = abx * abx + aby * aby || 1;
      const t = Math.max(0, Math.min(1, ((p.x - x1) * abx + (p.y - y1) * aby) / abLenSq));
      const cx = x1 + t * abx;
      const cy = y1 + t * aby;
      const dx = p.x - cx;
      const dy = p.y - cy;
      const dist = Math.hypot(dx, dy);

      if (dist < p.radius + 7) {
        const nx = dx / (dist || 1);
        const ny = dy / (dist || 1);
        p.x = cx + nx * (p.radius + 7);
        p.y = cy + ny * (p.radius + 7);
        p.vx = nx * 240;
        p.vy = ny * 240;
        if (b.cooldown <= 0 && !this.sequenceComplete && !this.roundOver) {
          b.cooldown = 1.2;
          this.combo = 0;
          this.statusNotice = {
            text: "Warning: Rotating current barrier blocked your path!",
            timer: 1.8,
            color: "#f59e0b",
          };
        }
      }
    }

    // Update Level 2 directional water currents
    for (const cur of this.currents) {
      if (p.x >= cur.x && p.x <= cur.x + cur.w && p.y >= cur.y && p.y <= cur.y + cur.h) {
        p.vx += cur.forceX * dt * 2.2;
      }
    }

    // Update Level 2 moving moon-tide eddies (swirling pull vortex)
    for (const eddy of this.eddies) {
      eddy.phase += dt * 4.5;
      eddy.x += eddy.dir * eddy.speed * dt;
      if (eddy.x > eddy.baseX + eddy.rangeX) eddy.dir = -1;
      if (eddy.x < eddy.baseX - eddy.rangeX) eddy.dir = 1;

      const dx = eddy.x - p.x;
      const dy = eddy.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist < eddy.r * 2.1 && dist > 6) {
        const pull = (1 - dist / (eddy.r * 2.1)) * 260;
        p.vx += (dx / dist) * pull * dt;
        p.vy += (dy / dist) * pull * dt;
      }
    }

    // Timed pressure leakage & gradual pressure loss on active hypsometers
    if (!this.sequenceComplete && !this.roundOver) {
      const activeNodes = this.hypsometers.filter((h) => h.activated && !h.leaking);
      if (activeNodes.length > 0) {
        this.leakTimer -= dt;
        if (this.leakTimer <= 0) {
          const target = activeNodes[Math.floor(Math.random() * activeNodes.length)];
          target.leaking = true;
          this.leakTimer = this.level === 2 ? 6.5 : 9.5;
          this.statusNotice = {
            text: `Warning: Pressure leak at ${target.label}! Press [E] to repair`,
            timer: 2.8,
            color: "#f59e0b",
          };
        }
      }
    }

    // Update hypsometer machines (pressure, leaks, boiling bubbles, steam, error flash)
    if (this.statusNotice.timer > 0) {
      this.statusNotice.timer = Math.max(0, this.statusNotice.timer - dt);
    }
    for (const hm of this.hypsometers) {
      const targetHeat = hm.activated ? 1 : 0;
      hm.heat += (targetHeat - hm.heat) * Math.min(1, dt * 2.2);
      if (hm.leaking) {
        hm.leakFlash += dt * 7;
        hm.pressure = Math.max(0.08, hm.pressure - (this.level === 2 ? 0.085 : 0.06) * dt);
      } else {
        const jitter = hm.activated ? Math.sin(this.time * 9 + hm.boilPhase) * 0.025 : 0;
        const desired = Math.max(0.05, Math.min(0.98, hm.targetPressure + jitter + pf.strength));
        hm.pressure += (desired - hm.pressure) * Math.min(1, dt * 2.4);
      }
      hm.boilPhase += (hm.activated ? 8.5 : 1.5) * dt;
      if (hm.errorFlash > 0) hm.errorFlash = Math.max(0, hm.errorFlash - dt * 2.6);

      // Animate boiling bubbles inside barometric tube
      const maxColH = 68;
      for (const b of hm.tubeBubbles) {
        b.y += b.speed * (hm.activated ? 2.4 : 0.3) * dt;
        if (b.y > maxColH) {
          b.y = 2;
        }
      }

      // Emit wispy steam from top vent when active
      if (hm.activated && Math.random() < dt * 7) {
        hm.steam.push({
          x: hm.x + (Math.random() - 0.5) * 6,
          y: hm.y - 98,
          vx: (Math.random() - 0.5) * 14,
          vy: -26 - Math.random() * 18,
          r: 4 + Math.random() * 3,
          life: 1.1,
          maxLife: 1.1,
        });
      }
      for (let i = hm.steam.length - 1; i >= 0; i--) {
        const s = hm.steam[i];
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.r += 7 * dt;
        s.life -= dt;
        if (s.life <= 0) hm.steam.splice(i, 1);
      }
    }

    // Fade tidepool interaction glow
    for (const pool of this.tidepools) {
      if (pool.glow > 0) pool.glow = Math.max(0, pool.glow - dt * 0.9);
    }

    // Update interaction pulses
    for (let i = this.interactionPulses.length - 1; i >= 0; i--) {
      const pulse = this.interactionPulses[i];
      pulse.r += 240 * dt;
      pulse.alpha = Math.max(0, 1 - pulse.r / pulse.maxRadius);
      if (pulse.r >= pulse.maxRadius) {
        this.interactionPulses.splice(i, 1);
      }
    }

    // Update clouds
    for (const c of this.clouds) {
      c.x += c.speed * dt;
      if (c.x - c.w > w) c.x = -c.w;
    }

    // Update seagulls (startle if player passes nearby)
    for (const bird of this.birds) {
      const dist = Math.hypot(this.player.x - bird.x, this.player.y - bird.y);
      if (dist < 120 && bird.startleTimer <= 0) {
        bird.startleTimer = 1.6;
        bird.vy = -55;
        bird.vx = bird.x >= this.player.x ? 95 : -95;
      }

      if (bird.startleTimer > 0) {
        bird.startleTimer -= dt;
        bird.vy += 26 * dt;
      } else {
        bird.vy = Math.sin(this.time * 1.4 + bird.wingPhase) * 8;
        const targetVx = bird.vx >= 0 ? 34 : -34;
        bird.vx += (targetVx - bird.vx) * dt * 1.5;
      }

      bird.x += bird.vx * dt;
      bird.y += bird.vy * dt;
      bird.y = Math.max(40, Math.min(220, bird.y));
      bird.wingPhase += (bird.startleTimer > 0 ? 14 : 6.5) * dt;

      if (bird.x > w + 60) bird.x = -60;
      if (bird.x < -60) bird.x = w + 60;
    }

    // Update kelp sway & bend away from player
    for (const k of this.kelp) {
      const dist = Math.hypot(this.player.x - k.x, this.player.y - k.y);
      const targetBend = dist < 95 ? Math.sign(k.x - this.player.x || 1) * (1 - dist / 95) * 28 : 0;
      k.bend += (targetBend - k.bend) * Math.min(1, dt * 6);
    }

    // Update darting crab on the rock ledge
    const crabDist = Math.hypot(this.player.x - this.crab.x, this.player.y - this.crab.y);
    if (crabDist < 110) {
      this.crab.vx = this.player.x < this.crab.x ? 120 : -120;
      this.crab.scurryTimer = 0.7;
    } else if (this.crab.scurryTimer > 0) {
      this.crab.scurryTimer -= dt;
    } else {
      this.crab.vx = (this.crab.baseX - this.crab.x) * 1.2;
    }
    this.crab.x += this.crab.vx * dt;
    this.crab.x = Math.max(425, Math.min(565, this.crab.x));

    // Update tidepool ambient bubbles
    for (const b of this.bubbles) {
      b.y -= b.speed * dt;
      if (b.y < 515) {
        b.y = 675;
      }
    }

    // Update ripples
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.r += 78 * dt;
      rp.alpha = Math.max(0, 1 - rp.r / rp.maxRadius);
      if (rp.r >= rp.maxRadius) {
        this.ripples.splice(i, 1);
      }
    }

    // Update splash droplets
    for (let i = this.splashes.length - 1; i >= 0; i--) {
      const sp = this.splashes[i];
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 260 * dt;
      sp.life -= dt;
      if (sp.life <= 0) {
        this.splashes.splice(i, 1);
      }
    }
  }

  render(ctx, engine) {
    const w = engine.width;
    const h = engine.height;

    this._drawSkyAndSun(ctx, w);
    this._drawClouds(ctx);
    this._drawDistantHeadlands(ctx, w);
    this._drawBirds(ctx);
    this._drawOceanWaves(ctx, w, h);
    this._drawVerticalShafts(ctx, h);
    this._drawRockyShore(ctx, w, h);

    // Level 3 darker abyssal ocean overlay & bioluminescent particles
    if (this.level === 3 && this.bioParticles) {
      ctx.save();
      ctx.fillStyle = "rgba(2, 6, 23, 0.42)";
      ctx.fillRect(0, 0, w, h);
      for (const bp of this.bioParticles) {
        const py = (bp.y - this.time * bp.speed) % h;
        const y = py < 0 ? py + h : py;
        const glow = 0.35 + 0.45 * Math.sin(this.time * 2.5 + bp.phase);
        ctx.fillStyle = `rgba(45, 212, 191, ${glow})`;
        ctx.beginPath();
        ctx.arc(bp.x + Math.sin(this.time + bp.phase) * 8, y, bp.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    this._drawHypsometers(ctx, w);
    this.obstacleManager.render(ctx);
    this._drawTidepools(ctx);
    this._drawRipples(ctx);
    this._drawCrab(ctx);
    this._drawPlayer(ctx);
    this._drawSplashes(ctx);
  }

  _drawSkyAndSun(ctx, w) {
    const horizonY = CONFIG.environment.horizonY;
    const skyGrad = ctx.createLinearGradient(0, 0, 0, horizonY + 80);
    skyGrad.addColorStop(0, "#0b192c");
    skyGrad.addColorStop(0.45, "#113f67");
    skyGrad.addColorStop(0.78, "#2b7a9b");
    skyGrad.addColorStop(1, "#7dd3fc");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, horizonY + 80);

    // Sun glow near the horizon
    const sunX = w * 0.56;
    const sunY = horizonY - 22;
    const sunGlow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 240);
    sunGlow.addColorStop(0, "rgba(254, 249, 195, 0.92)");
    sunGlow.addColorStop(0.25, "rgba(253, 224, 71, 0.45)");
    sunGlow.addColorStop(0.6, "rgba(56, 189, 248, 0.16)");
    sunGlow.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = sunGlow;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 240, 0, Math.PI * 2);
    ctx.fill();

    // Sun disc
    ctx.fillStyle = "rgba(254, 249, 195, 0.95)";
    ctx.beginPath();
    ctx.arc(sunX, sunY, 28, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawClouds(ctx) {
    ctx.fillStyle = "rgba(224, 242, 254, 0.16)";
    for (const c of this.clouds) {
      ctx.beginPath();
      ctx.ellipse(c.x, c.y, c.w * 0.5, c.h * 0.5, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x - c.w * 0.25, c.y + 6, c.w * 0.3, c.h * 0.4, 0, 0, Math.PI * 2);
      ctx.ellipse(c.x + c.w * 0.28, c.y + 8, c.w * 0.28, c.h * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawDistantHeadlands(ctx, w) {
    const horizonY = CONFIG.environment.horizonY;

    // Far sea stacks & cliff silhouette
    ctx.fillStyle = "#163a54";
    ctx.beginPath();
    ctx.moveTo(0, horizonY + 12);
    ctx.lineTo(0, horizonY - 48);
    ctx.quadraticCurveTo(95, horizonY - 75, 195, horizonY - 36);
    ctx.quadraticCurveTo(260, horizonY - 12, 330, horizonY + 12);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(w * 0.72, horizonY + 12);
    ctx.quadraticCurveTo(w * 0.8, horizonY - 58, w * 0.88, horizonY - 42);
    ctx.quadraticCurveTo(w * 0.94, horizonY - 84, w, horizonY - 62);
    ctx.lineTo(w, horizonY + 12);
    ctx.closePath();
    ctx.fill();

    // Small solitary sea stack
    ctx.fillStyle = "#1e4b6a";
    ctx.beginPath();
    ctx.moveTo(410, horizonY + 8);
    ctx.lineTo(426, horizonY - 44);
    ctx.lineTo(448, horizonY - 38);
    ctx.lineTo(462, horizonY + 8);
    ctx.closePath();
    ctx.fill();
  }

  _drawBirds(ctx) {
    ctx.strokeStyle = "rgba(15, 23, 42, 0.65)";
    ctx.lineWidth = 2;
    for (const bird of this.birds) {
      const flap = Math.sin(bird.wingPhase) * 6 * bird.scale;
      const span = 12 * bird.scale;
      ctx.beginPath();
      ctx.moveTo(bird.x - span, bird.y + flap);
      ctx.quadraticCurveTo(bird.x - span * 0.45, bird.y - 5 * bird.scale, bird.x, bird.y);
      ctx.quadraticCurveTo(bird.x + span * 0.45, bird.y - 5 * bird.scale, bird.x + span, bird.y + flap);
      ctx.stroke();
    }
  }

  _drawOceanWaves(ctx, w, h) {
    const horizonY = CONFIG.environment.horizonY;

    // Deep ocean backdrop
    const seaGrad = ctx.createLinearGradient(0, horizonY, 0, h);
    seaGrad.addColorStop(0, "#0284c7");
    seaGrad.addColorStop(0.28, "#0369a1");
    seaGrad.addColorStop(0.65, "#0c4a6e");
    seaGrad.addColorStop(1, "#082f49");
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, horizonY, w, h - horizonY);

    // Sun shimmer path across the water
    const sunX = w * 0.56;
    ctx.fillStyle = "rgba(254, 249, 195, 0.22)";
    for (let i = 0; i < 11; i++) {
      const y = horizonY + 12 + i * 16;
      const width = 42 + i * 18 + Math.sin(this.time * 2 + i) * 14;
      const offset = Math.sin(this.time * 1.4 + i * 0.9) * 12;
      ctx.fillRect(sunX - width / 2 + offset, y, width, 3.5);
    }

    // Layered animated waves
    const layers = [
      { y: 292, amp: 6, freq: 0.011, speed: 0.9, color: "rgba(14, 165, 233, 0.42)", foam: false },
      { y: 334, amp: 9, freq: 0.009, speed: -1.2, color: "rgba(2, 132, 199, 0.62)", foam: true },
      { y: 382, amp: 12, freq: 0.0075, speed: 1.45, color: "rgba(3, 105, 161, 0.78)", foam: true },
      { y: 438, amp: 14, freq: 0.0068, speed: -1.1, color: "rgba(7, 89, 133, 0.92)", foam: true },
    ];

    for (const layer of layers) {
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 16) {
        const y =
          layer.y +
          Math.sin(x * layer.freq + this.time * layer.speed) * layer.amp +
          Math.cos(x * layer.freq * 0.5 - this.time * layer.speed * 0.7) * (layer.amp * 0.35);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = layer.color;
      ctx.fill();

      if (layer.foam) {
        ctx.beginPath();
        for (let x = 0; x <= w; x += 16) {
          const y =
            layer.y +
            Math.sin(x * layer.freq + this.time * layer.speed) * layer.amp +
            Math.cos(x * layer.freq * 0.5 - this.time * layer.speed * 0.7) * (layer.amp * 0.35);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = "rgba(224, 242, 254, 0.45)";
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
    }
  }

  _drawVerticalShafts(ctx, h) {
    ctx.save();
    ctx.globalCompositeOperation = "screen";
    for (const shaft of this.shafts) {
      const sway = Math.sin(this.time * shaft.speed + shaft.phase) * 28;
      const topX = shaft.baseX + sway;
      const bottomX = topX - 75;
      const alpha = shaft.alpha * (0.75 + 0.25 * Math.sin(this.time * 0.8 + shaft.phase));

      const grad = ctx.createLinearGradient(topX, 0, bottomX, h * 0.92);
      grad.addColorStop(0, `rgba(186, 230, 253, ${alpha * 1.4})`);
      grad.addColorStop(0.55, `rgba(125, 211, 252, ${alpha})`);
      grad.addColorStop(1, "rgba(56, 189, 248, 0)");

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(topX - shaft.width * 0.35, 0);
      ctx.lineTo(topX + shaft.width * 0.35, 0);
      ctx.lineTo(bottomX + shaft.width * 0.95, h * 0.92);
      ctx.lineTo(bottomX - shaft.width * 0.95, h * 0.92);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  _drawRockyShore(ctx, w, h) {
    // Midground rocky shelf
    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.moveTo(0, 495);
    ctx.quadraticCurveTo(150, 445, 280, 488);
    ctx.quadraticCurveTo(450, 465, 620, 505);
    ctx.quadraticCurveTo(830, 455, 1020, 492);
    ctx.quadraticCurveTo(1160, 455, w, 485);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Foreground textured coastal rock bed
    const rockGrad = ctx.createLinearGradient(0, 495, 0, h);
    rockGrad.addColorStop(0, "#334155");
    rockGrad.addColorStop(0.45, "#1e293b");
    rockGrad.addColorStop(1, "#0f172a");
    ctx.fillStyle = rockGrad;
    ctx.beginPath();
    ctx.moveTo(0, 530);
    ctx.bezierCurveTo(140, 485, 260, 525, 420, 530);
    ctx.bezierCurveTo(560, 535, 690, 515, 860, 540);
    ctx.bezierCurveTo(1010, 560, 1140, 505, w, 525);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // Individual boulder highlights (shared with collision detection)
    for (const b of this.boulders) {
      this._drawBoulder(ctx, b.x, b.y, b.rx, b.ry, b.topColor, b.bottomColor);
    }

    // Subtle seafoam wash along the rocky shoreline edge
    const wash = Math.sin(this.time * 1.45) * 7;
    ctx.strokeStyle = "rgba(224, 242, 254, 0.35)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 502 + wash);
    ctx.quadraticCurveTo(220, 478 - wash * 0.5, 440, 496 + wash);
    ctx.quadraticCurveTo(680, 518 - wash * 0.6, 940, 492 + wash);
    ctx.quadraticCurveTo(1120, 474 - wash * 0.4, w, 496 + wash);
    ctx.stroke();
  }

  _drawBoulder(ctx, x, y, rx, ry, topColor, bottomColor) {
    const grad = ctx.createLinearGradient(x, y - ry, x, y + ry);
    grad.addColorStop(0, topColor);
    grad.addColorStop(1, bottomColor);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Moss accent
    ctx.fillStyle = "rgba(52, 211, 153, 0.16)";
    ctx.beginPath();
    ctx.ellipse(x - rx * 0.18, y - ry * 0.52, rx * 0.45, ry * 0.22, -0.15, 0, Math.PI * 2);
    ctx.fill();
  }

  _drawHypsometers(ctx, w) {
    // Slippery wet platforms with shimmering surface sheen
    for (const pl of this.slipperyPlatforms) {
      ctx.save();
      const pGrad = ctx.createLinearGradient(pl.x, pl.y, pl.x, pl.y + pl.h);
      pGrad.addColorStop(0, "rgba(125, 211, 252, 0.85)");
      pGrad.addColorStop(0.5, "rgba(14, 165, 233, 0.7)");
      pGrad.addColorStop(1, "rgba(30, 41, 59, 0.92)");
      ctx.fillStyle = pGrad;
      ctx.strokeStyle = "rgba(224, 242, 254, 0.75)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(pl.x, pl.y, pl.w, pl.h, 6);
      ctx.fill();
      ctx.stroke();

      // Animated sheen highlight
      const sheenX = pl.x + ((this.time * 55) % (pl.w - 30));
      ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
      ctx.fillRect(sheenX, pl.y + 3, 28, 3);
      ctx.restore();
    }

    // Collapsing platforms (warning shake -> collapse -> automatic recovery)
    this.collapsingPlatforms =
      this.level >= 2
        ? [
            { x: 545, y: 492, w: 120, h: 16, state: "solid", timer: 0, shake: 0 },
            { x: 920, y: 486, w: 110, h: 16, state: "solid", timer: 0, shake: 0 },
          ]
        : [];

    // Sudden pressure-drop event (periodic warning + rapid drop + recovery)
    this.pressureDrop = {
      timer: this.level === 3 ? 7.0 : 12.0,
      active: false,
      duration: 0,
    };

    // Collapsing platforms with warning shake & recovery visual
    for (const cp of this.collapsingPlatforms) {
      if (cp.state === "collapsed") {
        ctx.save();
        ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
        ctx.setLineDash([5, 5]);
        ctx.strokeRect(cp.x, cp.y, cp.w, cp.h);
        ctx.setLineDash([]);
        ctx.restore();
        continue;
      }
      ctx.save();
      ctx.fillStyle = cp.state === "warning" ? "#b45309" : "#475569";
      ctx.strokeStyle = cp.state === "warning" ? "#fde047" : "#94a3b8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(cp.x + cp.shake, cp.y, cp.w, cp.h, 5);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Rotating water-current barriers (timed opening & closing gates)
    for (const b of this.rotatingBarriers) {
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      ctx.fillStyle = b.open ? "rgba(56, 189, 248, 0.55)" : "rgba(248, 113, 113, 0.72)";
      ctx.strokeStyle = b.open ? "#bae6fd" : "#fecaca";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-b.len * 0.5, -6, b.len, 12, 6);
      ctx.fill();
      ctx.stroke();

      // Pivot hub
      ctx.fillStyle = "#e2e8f0";
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Level 2 directional water currents
    for (const cur of this.currents) {
      ctx.save();
      ctx.fillStyle = "rgba(56, 189, 248, 0.14)";
      ctx.strokeStyle = "rgba(125, 211, 252, 0.38)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(cur.x, cur.y, cur.w, cur.h, 8);
      ctx.fill();
      ctx.stroke();

      const dir = Math.sign(cur.forceX);
      ctx.strokeStyle = "rgba(224, 242, 254, 0.65)";
      ctx.lineWidth = 2;
      const flow = ((this.time * 90) % 44) * dir;
      for (let cx = cur.x + 28; cx < cur.x + cur.w - 20; cx += 44) {
        const ax = cur.x + ((cx - cur.x + flow + cur.w) % cur.w);
        const ay = cur.y + cur.h * 0.5;
        ctx.beginPath();
        ctx.moveTo(ax - 6 * dir, ay - 7);
        ctx.lineTo(ax + 6 * dir, ay);
        ctx.lineTo(ax - 6 * dir, ay + 7);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Level 2 moving moon-tide eddies
    for (const eddy of this.eddies) {
      ctx.save();
      ctx.translate(eddy.x, eddy.y);
      ctx.rotate(eddy.phase);
      for (let ring = 0; ring < 3; ring++) {
        ctx.strokeStyle = `rgba(186, 230, 253, ${0.5 - ring * 0.12})`;
        ctx.lineWidth = 2.5 - ring * 0.5;
        ctx.beginPath();
        ctx.arc(0, 0, eddy.r - ring * 11, ring * 1.1, ring * 1.1 + Math.PI * 1.35);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Vertical measurement shafts (with live elevation readouts & blocked-shaft gates)
    for (const shaft of this.measurementShafts) {
      if (shaft.blocked) {
        ctx.save();
        ctx.fillStyle = "rgba(248, 113, 113, 0.25)";
        ctx.strokeStyle = "rgba(248, 113, 113, 0.8)";
        ctx.lineWidth = 2;
        ctx.fillRect(shaft.x - 18, shaft.baseY - 120, 36, 90);
        ctx.strokeRect(shaft.x - 18, shaft.baseY - 120, 36, 90);
        ctx.fillStyle = "#fee2e2";
        ctx.font = "700 10px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("BLOCKED", shaft.x, shaft.baseY - 72);
        ctx.restore();
      } else if (shaft.active && shaft.measured > 0.2) {
        const beamH = (shaft.measured / shaft.targetHeight) * 230;
        const topY = shaft.baseY - beamH;
        const beamGrad = ctx.createLinearGradient(shaft.x, shaft.baseY, shaft.x, topY);
        beamGrad.addColorStop(0, "rgba(56, 189, 248, 0.7)");
        beamGrad.addColorStop(1, "rgba(52, 211, 153, 0.15)");
        ctx.strokeStyle = beamGrad;
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(shaft.x, shaft.baseY - 12);
        ctx.lineTo(shaft.x, topY);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
        ctx.strokeStyle = this.sequenceComplete ? "#34d399" : "#38bdf8";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(shaft.x - 28, topY - 12, 56, 20, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#f8fafc";
        ctx.font = "600 11px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`${shaft.measured.toFixed(1)}m`, shaft.x, topY - 2);
      }
    }

    // Connection conduit pipes between sequential nodes (1 -> 2)
    for (let i = 0; i < this.hypsometers.length - 1; i++) {
      const a = this.hypsometers[i];
      const b = this.hypsometers[i + 1];
      const connected = a.activated && b.activated;
      const midX = (a.nodeX + b.nodeX) * 0.5;
      const midY = Math.min(a.nodeY, b.nodeY) + 38;

      ctx.save();
      ctx.lineWidth = connected ? 5 : 3;
      ctx.strokeStyle = connected ? "rgba(56, 189, 248, 0.85)" : "rgba(71, 85, 105, 0.7)";
      ctx.beginPath();
      ctx.moveTo(a.nodeX, a.nodeY);
      ctx.quadraticCurveTo(midX, midY, b.nodeX, b.nodeY);
      ctx.stroke();

      // Animated energy pulse traveling along connected conduit
      if (connected) {
        const t = (this.time * 0.75 + i * 0.35) % 1;
        const inv = 1 - t;
        const px = inv * inv * a.nodeX + 2 * inv * t * midX + t * t * b.nodeX;
        const py = inv * inv * a.nodeY + 2 * inv * t * midY + t * t * b.nodeY;
        ctx.fillStyle = this.sequenceComplete ? "#34d399" : "#e0f2fe";
        ctx.beginPath();
        ctx.arc(px, py, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Draw each hypsometer machine
    for (let i = 0; i < this.hypsometers.length; i++) {
      const hm = this.hypsometers[i];
      const isNext = !hm.activated && i === this.nextNodeIndex;

      // Steam puffs rising from top vent
      for (const s of hm.steam) {
        const a = Math.max(0, s.life / s.maxLife) * 0.35;
        ctx.fillStyle = `rgba(224, 242, 254, ${a})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Visible leak warning badge on leaking hypsometer
      if (hm.leaking) {
        const pulse = 0.7 + 0.3 * Math.sin(hm.leakFlash);
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = "rgba(220, 38, 38, 0.9)";
        ctx.strokeStyle = "#fecaca";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(hm.nodeX - 30, hm.y - 126, 60, 18, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.font = "700 10px system-ui, -apple-system, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("LEAK! [E]", hm.nodeX, hm.y - 117);
        ctx.restore();
      }

      // Base pedestal & boiler chamber
      ctx.fillStyle = "#1e293b";
      ctx.strokeStyle = "#64748b";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(hm.x - 28, hm.y - 26, 56, 30, 6);
      ctx.fill();
      ctx.stroke();

      // Heating coil glow inside boiler chamber
      if (hm.heat > 0.02) {
        ctx.fillStyle = `rgba(251, 146, 60, ${hm.heat * (0.65 + 0.25 * Math.sin(hm.boilPhase))})`;
        ctx.beginPath();
        ctx.roundRect(hm.x - 16, hm.y - 16, 32, 12, 4);
        ctx.fill();
      }

      // Barometric glass tube
      const tubeX = hm.x - 10;
      const tubeY = hm.y - 98;
      const tubeW = 20;
      const tubeH = 72;

      ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(tubeX, tubeY, tubeW, tubeH, 8);
      ctx.fill();
      ctx.stroke();

      // Boiling liquid column inside tube
      const colH = 12 + hm.pressure * 52;
      const colY = tubeY + tubeH - colH - 2;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(tubeX + 2, tubeY + 2, tubeW - 4, tubeH - 4, 6);
      ctx.clip();

      const colGrad = ctx.createLinearGradient(0, colY, 0, tubeY + tubeH);
      if (hm.activated) {
        colGrad.addColorStop(0, "#38bdf8");
        colGrad.addColorStop(1, "#0284c7");
      } else {
        colGrad.addColorStop(0, "#475569");
        colGrad.addColorStop(1, "#334155");
      }
      ctx.fillStyle = colGrad;
      ctx.fillRect(tubeX + 2, colY, tubeW - 4, colH + 4);

      // Rising boiling bubbles
      ctx.fillStyle = hm.activated ? "rgba(224, 242, 254, 0.85)" : "rgba(148, 163, 184, 0.45)";
      for (const b of hm.tubeBubbles) {
        const by = tubeY + tubeH - 4 - b.y;
        if (by >= colY) {
          ctx.beginPath();
          ctx.arc(hm.x + b.xOffset, by, b.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();

      // Tube graduation ticks
      ctx.strokeStyle = "rgba(226, 232, 240, 0.55)";
      ctx.lineWidth = 1;
      for (let t = 0; t <= 5; t++) {
        const ty = tubeY + 10 + t * 10;
        ctx.beginPath();
        ctx.moveTo(tubeX + tubeW - 6, ty);
        ctx.lineTo(tubeX + tubeW - 1, ty);
        ctx.stroke();
      }

      // Pressure gauge dial on the right side
      const gx = hm.x + 28;
      const gy = hm.y - 54;
      const gr = 14;
      ctx.fillStyle = "#0f172a";
      ctx.strokeStyle = "#94a3b8";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Gauge colored arc
      ctx.strokeStyle = hm.pressure > 0.78 ? "#34d399" : "#38bdf8";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(gx, gy, gr - 3, Math.PI * 0.75, Math.PI * 0.75 + hm.pressure * Math.PI * 1.5);
      ctx.stroke();

      // Gauge needle
      const needleAngle = Math.PI * 0.75 + hm.pressure * Math.PI * 1.5;
      ctx.strokeStyle = "#f8fafc";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + Math.cos(needleAngle) * (gr - 4), gy + Math.sin(needleAngle) * (gr - 4));
      ctx.stroke();

      // Measurement node beacon at top of hypsometer
      const nodePulse = isNext ? 1 + Math.sin(this.time * 5) * 0.16 : 1;
      ctx.beginPath();
      ctx.arc(hm.nodeX, hm.nodeY, 12 * nodePulse, 0, Math.PI * 2);
      ctx.fillStyle = hm.errorFlash > 0
        ? `rgba(245, 158, 11, ${0.5 + hm.errorFlash * 0.5})`
        : hm.activated
          ? this.sequenceComplete
            ? "#34d399"
            : "#38bdf8"
          : isNext
            ? "rgba(56, 189, 248, 0.35)"
            : "rgba(30, 41, 59, 0.85)";
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = hm.activated ? "#e0f2fe" : isNext ? "#38bdf8" : "#64748b";
      ctx.stroke();

      ctx.fillStyle = hm.activated ? "#082f49" : "#f8fafc";
      ctx.font = "700 11px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(hm.id), hm.nodeX, hm.nodeY + 0.5);

      // Vertical elevation measurement beam rising into shaft when activated
      if (hm.activated && this.measuredHeights[i] > 0.2) {
        const beamH = (this.measuredHeights[i] / this.elevationTargets[i]) * 240;
        const topY = hm.nodeY - beamH;
        const beamGrad = ctx.createLinearGradient(hm.nodeX, hm.nodeY, hm.nodeX, topY);
        beamGrad.addColorStop(0, "rgba(56, 189, 248, 0.7)");
        beamGrad.addColorStop(1, "rgba(52, 211, 153, 0.15)");
        ctx.strokeStyle = beamGrad;
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(hm.nodeX, hm.nodeY - 14);
        ctx.lineTo(hm.nodeX, topY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Elevation marker tag
        ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
        ctx.strokeStyle = this.sequenceComplete ? "#34d399" : "#38bdf8";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(hm.nodeX - 28, topY - 12, 56, 20, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#f8fafc";
        ctx.font = "600 11px system-ui, -apple-system, sans-serif";
        ctx.fillText(`${this.measuredHeights[i].toFixed(1)}m`, hm.nodeX, topY - 2);
      }
    }

    // Floating score/time bonus popups
    for (const ft of this.floatingTexts) {
      const a = Math.max(0, ft.life / ft.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = "700 13px system-ui, -apple-system, sans-serif";
      ctx.fillStyle = ft.color;
      ctx.textAlign = "center";
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // Compact measurement progress bar at bottom center
    const barW = 240;
    const barH = 8;
    const barX = (w - barW) / 2;
    const barY = 696;
    const progress = this.nextNodeIndex / this.hypsometers.length;
    ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 4);
    ctx.fill();
    if (progress > 0) {
      ctx.fillStyle = this.sequenceComplete ? "#34d399" : "#38bdf8";
      ctx.beginPath();
      ctx.roundRect(barX, barY, barW * progress, barH, 4);
      ctx.fill();
    }

    // Status banner for sequence feedback
    if (this.statusNotice.timer > 0) {
      const alpha = Math.min(1, this.statusNotice.timer * 1.5);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = "600 13px system-ui, -apple-system, sans-serif";
      const text = this.statusNotice.text;
      const tw = ctx.measureText(text).width + 24;
      const tx = (w - tw) / 2;
      const ty = 18;
      ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
      ctx.strokeStyle = this.statusNotice.color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(tx, ty, tw, 30, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#f8fafc";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, w / 2, ty + 15);
      ctx.restore();
    }
  }

  _drawTidepools(ctx) {
    for (const pool of this.tidepools) {
      // Rim shadow
      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.ellipse(pool.x, pool.y, pool.rx + 8, pool.ry + 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Glowing pool water
      const grad = ctx.createRadialGradient(
        pool.x - pool.rx * 0.2,
        pool.y - pool.ry * 0.2,
        8,
        pool.x,
        pool.y,
        pool.rx
      );
      grad.addColorStop(0, "#22d3ee");
      grad.addColorStop(0.5, pool.color);
      grad.addColorStop(1, "#082f49");

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(pool.x, pool.y, pool.rx, pool.ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Animated caustic shimmer rings
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(pool.x, pool.y, pool.rx - 2, pool.ry - 2, 0, 0, Math.PI * 2);
      ctx.clip();

      ctx.strokeStyle = `rgba(186, 230, 253, ${0.24 + pool.glow * 0.45})`;
      ctx.lineWidth = 2 + pool.glow * 2;
      const offset = Math.sin(this.time * 1.6 + pool.x * 0.01) * 18;
      ctx.beginPath();
      ctx.ellipse(pool.x + offset, pool.y - 6, pool.rx * 0.62, pool.ry * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();

      if (pool.glow > 0.01) {
        ctx.fillStyle = `rgba(125, 211, 252, ${pool.glow * 0.25})`;
        ctx.fillRect(pool.x - pool.rx, pool.y - pool.ry, pool.rx * 2, pool.ry * 2);
      }

      ctx.restore();
    }

    // Starfish in tidepools
    for (const sf of this.starfish) {
      ctx.save();
      ctx.translate(sf.x, sf.y);
      ctx.rotate(sf.rot);
      ctx.fillStyle = sf.color;
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const angle = (i * Math.PI) / 5;
        const radius = i % 2 === 0 ? sf.r : sf.r * 0.42;
        const px = Math.cos(angle) * radius;
        const py = Math.sin(angle) * radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Interactive swaying kelp / anemones
    for (const k of this.kelp) {
      const sway = Math.sin(this.time * 2.2 + k.phase) * 7 + k.bend;
      ctx.strokeStyle = k.color;
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(k.x, k.y);
      ctx.quadraticCurveTo(k.x + sway * 0.55, k.y - k.h * 0.55, k.x + sway, k.y - k.h);
      ctx.stroke();
    }

    // Ambient floating bubbles
    ctx.strokeStyle = "rgba(224, 242, 254, 0.45)";
    ctx.lineWidth = 1.2;
    for (const b of this.bubbles) {
      const wobble = Math.sin(this.time * 2 + b.phase) * 6;
      ctx.beginPath();
      ctx.arc(b.x + wobble, b.y, b.r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  _drawCrab(ctx) {
    const { x, y } = this.crab;
    ctx.save();
    ctx.translate(x, y);

    // Legs
    ctx.strokeStyle = "#ea580c";
    ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * 6, 1);
      ctx.lineTo(side * 14, -4);
      ctx.moveTo(side * 6, 4);
      ctx.lineTo(side * 15, 3);
      ctx.stroke();
    }

    // Shell
    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.ellipse(0, 0, 9, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.arc(-3, -4, 1.3, 0, Math.PI * 2);
    ctx.arc(3, -4, 1.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  _drawRipples(ctx) {
    for (const rp of this.ripples) {
      ctx.strokeStyle = `rgba(186, 230, 253, ${rp.alpha * 0.7})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  _drawSplashes(ctx) {
    for (const sp of this.splashes) {
      const alpha = Math.max(0, sp.life / sp.maxLife);
      ctx.fillStyle = `rgba(224, 242, 254, ${alpha * 0.85})`;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _drawPlayer(ctx) {
    const p = this.player;

    // Subtle target ring when moving toward a clicked position
    if (this.moveTarget) {
      const pulse = 1 + Math.sin(this.time * 6) * 0.15;
      ctx.strokeStyle = "rgba(186, 230, 253, 0.5)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(this.moveTarget.x, this.moveTarget.y, 10 * pulse, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Interaction pulse rings
    for (const pulse of this.interactionPulses) {
      ctx.strokeStyle = `rgba(125, 211, 252, ${pulse.alpha * 0.85})`;
      ctx.lineWidth = 3 * pulse.alpha + 1;
      ctx.beginPath();
      ctx.arc(pulse.x, pulse.y, pulse.r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Soft glowing trail
    for (let i = 0; i < this.trail.length; i++) {
      const point = this.trail[i];
      const alpha = (i + 1) / this.trail.length;
      ctx.beginPath();
      ctx.arc(point.x, point.y, p.radius * alpha * 0.72, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(186, 230, 253, ${alpha * 0.22})`;
      ctx.fill();
    }

    const bob = Math.sin(p.animPhase) * 2.5;
    const py = p.y + bob;

    // Outer lantern halo
    const glow = ctx.createRadialGradient(p.x, py, 2, p.x, py, p.radius * 2.8);
    glow.addColorStop(0, "rgba(224, 242, 254, 0.95)");
    glow.addColorStop(0.45, "rgba(56, 189, 248, 0.45)");
    glow.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.x, py, p.radius * 2.8, 0, Math.PI * 2);
    ctx.fill();

    // Animated player orb with rotation and squash & stretch
    ctx.save();
    ctx.translate(p.x, py);
    ctx.rotate(p.angle);
    ctx.scale(p.squashX, p.squashY);

    // Core orb
    ctx.beginPath();
    ctx.arc(0, 0, p.radius * 0.75, 0, Math.PI * 2);
    ctx.fillStyle = p.color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();

    // Small glowing directional crest
    ctx.fillStyle = "#38bdf8";
    ctx.beginPath();
    ctx.arc(p.radius * 0.35, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // On-canvas interaction prompt
    if (this.interactPrompt) {
      ctx.save();
      ctx.font = "600 12px system-ui, -apple-system, sans-serif";
      const text = this.interactPrompt.label;
      const metrics = ctx.measureText(text);
      const pw = metrics.width + 16;
      const ph = 24;
      const px = Math.max(8, Math.min(CONFIG.logicalWidth - pw - 8, this.interactPrompt.x - pw / 2));
      const ppy = Math.max(12, this.interactPrompt.y - ph / 2);

      ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
      ctx.strokeStyle = "rgba(56, 189, 248, 0.75)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(px, ppy, pw, ph, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#f8fafc";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, px + pw / 2, ppy + ph / 2);
      ctx.restore();
    }
  }
}
