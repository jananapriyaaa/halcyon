import { CONFIG } from "./config.js";

/**
 * Starter scene demonstrating movement, input, boundaries, and delta-time animation.
 * Replace or extend this class with your game entities and logic.
 */
export class GameScene {
  constructor() {
    this.reset();
  }

  reset() {
    this.player = {
      x: CONFIG.logicalWidth / 2,
      y: CONFIG.logicalHeight / 2,
      radius: CONFIG.player.radius,
      speed: CONFIG.player.speed,
      color: CONFIG.player.color,
    };
    this.trail = [];
    this.time = 0;
  }

  update(dt, engine) {
    this.time += dt;

    let dx = 0;
    let dy = 0;

    if (engine.keys.has("arrowleft") || engine.keys.has("a")) dx -= 1;
    if (engine.keys.has("arrowright") || engine.keys.has("d")) dx += 1;
    if (engine.keys.has("arrowup") || engine.keys.has("w")) dy -= 1;
    if (engine.keys.has("arrowdown") || engine.keys.has("s")) dy += 1;

    if (dx !== 0 || dy !== 0) {
      const length = Math.hypot(dx, dy);
      this.player.x += (dx / length) * this.player.speed * dt;
      this.player.y += (dy / length) * this.player.speed * dt;
    } else if (engine.pointer.active) {
      const toX = engine.pointer.x - this.player.x;
      const toY = engine.pointer.y - this.player.y;
      const dist = Math.hypot(toX, toY);
      if (dist > 4) {
        const step = Math.min(dist, this.player.speed * dt);
        this.player.x += (toX / dist) * step;
        this.player.y += (toY / dist) * step;
      }
    }

    // Clamp player inside logical canvas bounds
    const r = this.player.radius;
    this.player.x = Math.max(r, Math.min(engine.width - r, this.player.x));
    this.player.y = Math.max(r, Math.min(engine.height - r, this.player.y));

    // Update subtle motion trail
    this.trail.push({ x: this.player.x, y: this.player.y });
    if (this.trail.length > 18) {
      this.trail.shift();
    }
  }

  render(ctx, engine) {
    // Background
    ctx.fillStyle = "#020617";
    ctx.fillRect(0, 0, engine.width, engine.height);

    // Subtle coordinate grid
    ctx.strokeStyle = "rgba(51, 65, 85, 0.35)";
    ctx.lineWidth = 1;
    const step = 64;
    ctx.beginPath();
    for (let x = step; x < engine.width; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, engine.height);
    }
    for (let y = step; y < engine.height; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(engine.width, y);
    }
    ctx.stroke();

    // Trail
    for (let i = 0; i < this.trail.length; i++) {
      const point = this.trail[i];
      const alpha = (i + 1) / this.trail.length;
      ctx.beginPath();
      ctx.arc(point.x, point.y, this.player.radius * alpha * 0.75, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(56, 189, 248, ${alpha * 0.25})`;
      ctx.fill();
    }

    // Pulsing player ring
    const pulse = 1 + Math.sin(this.time * 4) * 0.06;
    ctx.beginPath();
    ctx.arc(this.player.x, this.player.y, this.player.radius * pulse, 0, Math.PI * 2);
    ctx.fillStyle = this.player.color;
    ctx.fill();

    ctx.lineWidth = 3;
    ctx.strokeStyle = "#e0f2fe";
    ctx.stroke();
  }
}
