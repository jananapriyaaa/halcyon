/**
 * Reusable obstacle system with movement, collision detection,
 * warning animations, gameplay effects, cooldowns, and reset support.
 */

export class Obstacle {
  /**
   * @param {Object} opts
   * @param {string} opts.id
   * @param {"patrol" | "geyser"} opts.type
   * @param {number} opts.x
   * @param {number} opts.y
   * @param {number} [opts.radius=20]
   * @param {number} [opts.width=36]
   * @param {number} [opts.height=160]
   * @param {number} [opts.rangeX=140]
   * @param {number} [opts.speed=85]
   * @param {number} [opts.hitCooldown=1.4]
   * @param {number} [opts.cycleDuration=4.5]
   * @param {number} [opts.warningDuration=1.2]
   * @param {number} [opts.activeDuration=1.2]
   * @param {number} [opts.knockback=320]
   * @param {number} [opts.timePenalty=2.0]
   * @param {string} [opts.warningText="Obstacle hit!"]
   */
  constructor(opts) {
    this.initial = { ...opts };
    this.reset();
  }

  reset() {
    const o = this.initial;
    this.id = o.id;
    this.type = o.type;
    this.baseX = o.x;
    this.baseY = o.y;
    this.x = o.x;
    this.y = o.y;
    this.radius = o.radius ?? 20;
    this.width = o.width ?? 36;
    this.height = o.height ?? 160;
    this.rangeX = o.rangeX ?? 140;
    this.speed = o.speed ?? 85;
    this.dir = o.dir ?? 1;

    this.hitCooldownDuration = o.hitCooldown ?? 1.4;
    this.hitCooldown = 0;
    this.hitFlash = 0;

    // Telegraph / active cycle for geyser-style hazards
    this.cycleDuration = o.cycleDuration ?? 4.5;
    this.warningDuration = o.warningDuration ?? 1.2;
    this.activeDuration = o.activeDuration ?? 1.2;
    this.cycleTimer = o.initialOffset ?? 0;
    this.state = "idle"; // "idle" | "warning" | "active"

    this.knockback = o.knockback ?? 320;
    this.timePenalty = o.timePenalty ?? 2.0;
    this.warningText = o.warningText ?? "Obstacle hit!";
    this.animPhase = 0;
  }

  update(dt) {
    this.animPhase += dt * 4;
    if (this.hitCooldown > 0) this.hitCooldown = Math.max(0, this.hitCooldown - dt);
    if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt * 3);

    if (this.type === "patrol") {
      this.x += this.dir * this.speed * dt;
      if (this.x > this.baseX + this.rangeX) {
        this.x = this.baseX + this.rangeX;
        this.dir = -1;
      } else if (this.x < this.baseX - this.rangeX) {
        this.x = this.baseX - this.rangeX;
        this.dir = 1;
      }
      this.state = "active";
    } else if (this.type === "geyser") {
      this.cycleTimer = (this.cycleTimer + dt) % this.cycleDuration;
      const warnStart = this.cycleDuration - this.warningDuration - this.activeDuration;
      const activeStart = this.cycleDuration - this.activeDuration;

      if (this.cycleTimer >= activeStart) {
        this.state = "active";
      } else if (this.cycleTimer >= warnStart) {
        this.state = "warning";
      } else {
        this.state = "idle";
      }
    }
  }

  checkCollision(player) {
    if (this.hitCooldown > 0 || this.state !== "active") return false;

    if (this.type === "patrol") {
      const dist = Math.hypot(player.x - this.x, player.y - this.y);
      return dist < this.radius + player.radius;
    }

    if (this.type === "geyser") {
      const halfW = this.width / 2;
      const left = this.x - halfW;
      const right = this.x + halfW;
      const top = this.y - this.height;
      const bottom = this.y;

      const closestX = Math.max(left, Math.min(player.x, right));
      const closestY = Math.max(top, Math.min(player.y, bottom));
      const dx = player.x - closestX;
      const dy = player.y - closestY;
      return dx * dx + dy * dy < player.radius * player.radius;
    }

    return false;
  }

  applyEffect(player, scene) {
    this.hitCooldown = this.hitCooldownDuration;
    this.hitFlash = 1.0;

    if (this.type === "patrol") {
      const dx = player.x - this.x;
      const dy = player.y - this.y;
      const len = Math.hypot(dx, dy) || 1;
      player.vx = (dx / len) * this.knockback;
      player.vy = (dy / len) * this.knockback;
    } else if (this.type === "geyser") {
      player.vy = -this.knockback * 1.15;
      player.vx += (Math.random() - 0.5) * 180;
    }

    player.squashX = 1.28;
    player.squashY = 0.72;

    if (!scene.sequenceComplete && !scene.roundOver) {
      scene.combo = 0;
      scene.cleanPass = false;
      scene.timeLeft = Math.max(0, scene.timeLeft - this.timePenalty);
      scene.floatingTexts.push({
        x: player.x,
        y: player.y - 24,
        text: `-${this.timePenalty.toFixed(0)}s  Combo Lost`,
        color: "#f87171",
        life: 1.2,
        maxLife: 1.2,
      });
      scene.statusNotice = {
        text: this.warningText,
        timer: 2.0,
        color: "#f87171",
      };
    }
  }

  render(ctx) {
    if (this.type === "patrol") {
      this._renderPatrol(ctx);
    } else if (this.type === "geyser") {
      this._renderGeyser(ctx);
    }
  }

  _renderPatrol(ctx) {
    const pulse = 1 + Math.sin(this.animPhase) * 0.14;
    const isCooldown = this.hitCooldown > 0;

    // Warning halo ring
    ctx.save();
    ctx.strokeStyle = isCooldown
      ? "rgba(148, 163, 184, 0.35)"
      : `rgba(248, 113, 113, ${0.38 + 0.28 * Math.sin(this.animPhase * 1.5)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius * 1.38 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    // Spiky sea urchin / buoy body
    ctx.fillStyle = this.hitFlash > 0 ? "#fef08a" : isCooldown ? "#475569" : "#991b1b";
    ctx.strokeStyle = isCooldown ? "#94a3b8" : "#f87171";
    ctx.lineWidth = 2;
    ctx.beginPath();
    const spikes = 10;
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i * Math.PI) / spikes + this.animPhase * 0.25;
      const r = i % 2 === 0 ? this.radius + 5 : this.radius - 4;
      const px = this.x + Math.cos(a) * r;
      const py = this.y + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing core
    ctx.fillStyle = isCooldown ? "#94a3b8" : "#fca5a5";
    ctx.beginPath();
    ctx.arc(this.x, this.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  _renderGeyser(ctx) {
    ctx.save();

    // Vent nozzle base
    ctx.fillStyle = "#334155";
    ctx.strokeStyle = this.state === "warning" ? "#f59e0b" : this.state === "active" ? "#f87171" : "#64748b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(this.x - 18, this.y - 8, 36, 12, 4);
    ctx.fill();
    ctx.stroke();

    if (this.state === "warning") {
      // Flashing telegraph danger column before eruption
      const flash = 0.2 + 0.25 * Math.sin(this.animPhase * 4.5);
      ctx.fillStyle = `rgba(245, 158, 11, ${flash})`;
      ctx.fillRect(this.x - this.width * 0.4, this.y - this.height, this.width * 0.8, this.height);

      ctx.strokeStyle = "rgba(251, 191, 36, 0.85)";
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(this.x - this.width * 0.4, this.y - this.height, this.width * 0.8, this.height);
      ctx.setLineDash([]);
    } else if (this.state === "active") {
      // Active pressurized steam jet
      const jetGrad = ctx.createLinearGradient(0, this.y, 0, this.y - this.height);
      jetGrad.addColorStop(0, "rgba(248, 113, 113, 0.78)");
      jetGrad.addColorStop(0.5, "rgba(224, 242, 254, 0.65)");
      jetGrad.addColorStop(1, "rgba(224, 242, 254, 0.05)");
      ctx.fillStyle = jetGrad;
      ctx.fillRect(this.x - this.width / 2, this.y - this.height, this.width, this.height);
    }

    ctx.restore();
  }
}

export class ObstacleManager {
  constructor(configs = []) {
    this.obstacles = configs.map((cfg) => new Obstacle(cfg));
  }

  reset() {
    for (const obs of this.obstacles) {
      obs.reset();
    }
  }

  update(dt, player, scene) {
    for (const obs of this.obstacles) {
      obs.update(dt);
      if (obs.checkCollision(player)) {
        obs.applyEffect(player, scene);
      }
    }
  }

  render(ctx) {
    for (const obs of this.obstacles) {
      obs.render(ctx);
    }
  }
}
