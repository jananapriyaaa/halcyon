import { CONFIG } from "./config.js";

export class GameEngine {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {Object} hooks
   * @param {(dt: number, engine: GameEngine) => void} hooks.onUpdate
   * @param {(ctx: CanvasRenderingContext2D, engine: GameEngine) => void} hooks.onRender
   * @param {(state: string, fps: number) => void} [hooks.onTelemetry]
   */
  constructor(canvas, { onUpdate, onRender, onTelemetry } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.onUpdate = onUpdate || (() => {});
    this.onRender = onRender || (() => {});
    this.onTelemetry = onTelemetry || (() => {});

    this.width = CONFIG.logicalWidth;
    this.height = CONFIG.logicalHeight;
    this.dpr = 1;

    this.state = "idle"; // "idle" | "running" | "paused"
    this.rafId = null;
    this.lastTime = 0;

    // FPS tracking
    this.fps = 0;
    this._frameCount = 0;
    this._fpsTimer = 0;

    // Input state
    this.keys = new Set();
    this.pointer = { active: false, x: this.width / 2, y: this.height / 2 };

    this._handleResize = this.resize.bind(this);
    this._loop = this.loop.bind(this);

    this._bindEvents();
    this.resize();
    this.render();
  }

  _bindEvents() {
    window.addEventListener("resize", this._handleResize);
    window.addEventListener("keydown", this._onKeyDown);
    window.addEventListener("keyup", this._onKeyUp);

    this.canvas.addEventListener("pointerdown", this._onPointerDown);
    this.canvas.addEventListener("pointermove", this._onPointerMove);
    window.addEventListener("pointerup", this._onPointerUp);
    window.addEventListener("pointercancel", this._onPointerUp);
  }

  destroy() {
    this.stop();
    window.removeEventListener("resize", this._handleResize);
    window.removeEventListener("keydown", this._onKeyDown);
    window.removeEventListener("keyup", this._onKeyUp);

    this.canvas.removeEventListener("pointerdown", this._onPointerDown);
    this.canvas.removeEventListener("pointermove", this._onPointerMove);
    window.removeEventListener("pointerup", this._onPointerUp);
    window.removeEventListener("pointercancel", this._onPointerUp);
  }

  _onKeyDown = (e) => {
    const key = e.key.toLowerCase();
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) {
      e.preventDefault();
    }
    this.keys.add(key);
  };

  _onKeyUp = (e) => {
    this.keys.delete(e.key.toLowerCase());
  };

  _toLogicalCoords(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const scaleX = this.width / rect.width;
    const scaleY = this.height / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }

  _onPointerDown = (e) => {
    const pos = this._toLogicalCoords(e.clientX, e.clientY);
    this.pointer.active = true;
    this.pointer.x = pos.x;
    this.pointer.y = pos.y;
  };

  _onPointerMove = (e) => {
    if (!this.pointer.active) return;
    const pos = this._toLogicalCoords(e.clientX, e.clientY);
    this.pointer.x = pos.x;
    this.pointer.y = pos.y;
  };

  _onPointerUp = () => {
    this.pointer.active = false;
  };

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.max(1, Math.floor(rect.width * this.dpr));
    this.canvas.height = Math.max(1, Math.floor(rect.height * this.dpr));

    // Scale drawing context so rendering always uses logical coordinates
    const scaleX = this.canvas.width / this.width;
    const scaleY = this.canvas.height / this.height;
    this.ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);

    if (this.state !== "running") {
      this.render();
    }
  }

  start() {
    if (this.state === "running") return;
    this.state = "running";
    this.lastTime = performance.now();
    this._emitTelemetry();
    this.rafId = requestAnimationFrame(this._loop);
  }

  pause() {
    if (this.state !== "running") return;
    this.state = "paused";
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this._emitTelemetry();
  }

  togglePause() {
    if (this.state === "running") {
      this.pause();
    } else if (this.state === "paused") {
      this.start();
    }
  }

  stop() {
    this.state = "idle";
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.fps = 0;
    this._frameCount = 0;
    this._fpsTimer = 0;
    this._emitTelemetry();
  }

  loop(now) {
    if (this.state !== "running") return;

    const rawDt = (now - this.lastTime) / 1000;
    const dt = Math.min(Math.max(rawDt, 0), CONFIG.maxDeltaTime);
    this.lastTime = now;

    // Update FPS once per ~0.5s
    this._frameCount += 1;
    this._fpsTimer += rawDt;
    if (this._fpsTimer >= 0.5) {
      this.fps = Math.round(this._frameCount / this._fpsTimer);
      this._frameCount = 0;
      this._fpsTimer = 0;
      this._emitTelemetry();
    }

    this.onUpdate(dt, this);
    this.render();

    this.rafId = requestAnimationFrame(this._loop);
  }

  render() {
    this.ctx.clearRect(0, 0, this.width, this.height);
    this.onRender(this.ctx, this);
  }

  _emitTelemetry() {
    this.onTelemetry(this.state, this.fps);
  }
}
