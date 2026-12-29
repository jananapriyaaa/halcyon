import { GameEngine } from "./engine.js";
import { GameScene } from "./game.js";

const canvas = document.getElementById("gameCanvas");
const startOverlay = document.getElementById("startOverlay");
const startBtn = document.getElementById("startBtn");
const togglePauseBtn = document.getElementById("togglePauseBtn");
const resetBtn = document.getElementById("resetBtn");
const fpsDisplay = document.getElementById("fpsDisplay");
const stateDisplay = document.getElementById("stateDisplay");
const statusDot = document.getElementById("statusDot");
const progressDisplay = document.getElementById("progressDisplay");
const scoreDisplay = document.getElementById("scoreDisplay");
const comboDisplay = document.getElementById("comboDisplay");
const timerDisplay = document.getElementById("timerDisplay");

const scene = new GameScene();

const engine = new GameEngine(canvas, {
  onUpdate: (dt, eng) => {
    scene.update(dt, eng);
    if (progressDisplay) progressDisplay.textContent = `${scene.nextNodeIndex}/${scene.hypsometers.length}`;
    if (scoreDisplay) scoreDisplay.textContent = `${scene.score} pts`;
    if (comboDisplay) comboDisplay.textContent = `x${Math.max(1, scene.combo)}`;
    if (timerDisplay) timerDisplay.textContent = `${scene.timeLeft.toFixed(1)}s`;
  },
  onRender: (ctx, eng) => scene.render(ctx, eng),
  onTelemetry: (state, fps) => {
    fpsDisplay.textContent = `${fps} FPS`;
    stateDisplay.textContent = state.charAt(0).toUpperCase() + state.slice(1);
    statusDot.className = `dot ${state}`;

    const isIdle = state === "idle";
    startOverlay.classList.toggle("hidden", !isIdle);
    togglePauseBtn.disabled = isIdle;
    togglePauseBtn.textContent = state === "paused" ? "Resume" : "Pause";
  },
});

startBtn.addEventListener("click", () => {
  engine.start();
});

togglePauseBtn.addEventListener("click", () => {
  engine.togglePause();
});

resetBtn.addEventListener("click", () => {
  scene.reset();
  engine.render();
});

window.addEventListener("keydown", (e) => {
  if (e.code === "Space" && engine.state !== "idle") {
    e.preventDefault();
    engine.togglePause();
  }
});
