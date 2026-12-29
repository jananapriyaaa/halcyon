import { CONFIG } from "./config.js";

/**
 * 2D Coastal Environment scene with sky, ocean-themed background,
 * vertical light shafts, animated layered water, rocky ledges,
 * tidepools, and interactive environmental elements.
 */
export class GameScene {
  constructor() {
    this.reset();
  }

  reset() {
    const w = CONFIG.logicalWidth;
    const h = CONFIG.logicalHeight;

    this.time = 0;

    // Player lantern/orb that can glide through the coastal scene
    this.player = {
      x: w * 0.5,
      y: CONFIG.environment.waterBaseY - 12,
      radius: CONFIG.player.radius,
      speed: CONFIG.player.speed,
      color: CONFIG.player.color,
      bobPhase: 0,
    };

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
      { x: 315, y: 585, rx: 132, ry: 42, color: "#0c4a6e" },
      { x: 675, y: 615, rx: 168, ry: 50, color: "#0e7490" },
      { x: 1010, y: 575, rx: 112, ry: 36, color: "#155e75" },
    ];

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

  update(dt, engine) {
    this.time += dt;
    const w = engine.width;
    const h = engine.height;

    // Player movement (WASD / Arrows / pointer drag)
    let dx = 0;
    let dy = 0;

    if (engine.keys.has("arrowleft") || engine.keys.has("a")) dx -= 1;
    if (engine.keys.has("arrowright") || engine.keys.has("d")) dx += 1;
    if (engine.keys.has("arrowup") || engine.keys.has("w")) dy -= 1;
    if (engine.keys.has("arrowdown") || engine.keys.has("s")) dy += 1;

    let moving = false;
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      this.player.x += (dx / len) * this.player.speed * dt;
      this.player.y += (dy / len) * this.player.speed * dt;
      moving = true;
    } else if (engine.pointer.active) {
      const toX = engine.pointer.x - this.player.x;
      const toY = engine.pointer.y - this.player.y;
      const dist = Math.hypot(toX, toY);
      if (dist > 4) {
        const step = Math.min(dist, this.player.speed * dt);
        this.player.x += (toX / dist) * step;
        this.player.y += (toY / dist) * step;
        moving = true;
      }
    }

    const r = this.player.radius;
    this.player.x = Math.max(r, Math.min(w - r, this.player.x));
    this.player.y = Math.max(r, Math.min(h - r, this.player.y));

    // Motion trail
    this.trail.push({ x: this.player.x, y: this.player.y });
    if (this.trail.length > 16) this.trail.shift();

    // Interactive ripples and splashes when moving through water or tidepools
    if (moving && this._isInWaterOrPool(this.player.x, this.player.y)) {
      if (this.time - this._lastRippleTime > 0.12) {
        this._spawnRipple(this.player.x, this.player.y, 58);
        this._spawnSplash(this.player.x, this.player.y, 2);
        this._lastRippleTime = this.time;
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

    // Individual boulder highlights on left and right edges
    this._drawBoulder(ctx, 85, 565, 105, 68, "#475569", "#1e293b");
    this._drawBoulder(ctx, 500, 565, 82, 34, "#475569", "#1e293b");
    this._drawBoulder(ctx, 1195, 555, 115, 74, "#475569", "#1e293b");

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

      ctx.strokeStyle = "rgba(186, 230, 253, 0.24)";
      ctx.lineWidth = 2;
      const offset = Math.sin(this.time * 1.6 + pool.x * 0.01) * 18;
      ctx.beginPath();
      ctx.ellipse(pool.x + offset, pool.y - 6, pool.rx * 0.62, pool.ry * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();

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
    // Soft glowing trail
    for (let i = 0; i < this.trail.length; i++) {
      const point = this.trail[i];
      const alpha = (i + 1) / this.trail.length;
      ctx.beginPath();
      ctx.arc(point.x, point.y, this.player.radius * alpha * 0.75, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(186, 230, 253, ${alpha * 0.22})`;
      ctx.fill();
    }

    // Outer lantern halo
    const bob = Math.sin(this.time * 3.5) * 3;
    const py = this.player.y + bob;
    const glow = ctx.createRadialGradient(this.player.x, py, 2, this.player.x, py, this.player.radius * 2.8);
    glow.addColorStop(0, "rgba(224, 242, 254, 0.95)");
    glow.addColorStop(0.45, "rgba(56, 189, 248, 0.45)");
    glow.addColorStop(1, "rgba(56, 189, 248, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(this.player.x, py, this.player.radius * 2.8, 0, Math.PI * 2);
    ctx.fill();

    // Core orb
    ctx.beginPath();
    ctx.arc(this.player.x, py, this.player.radius * 0.72, 0, Math.PI * 2);
    ctx.fillStyle = this.player.color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();
  }
}
