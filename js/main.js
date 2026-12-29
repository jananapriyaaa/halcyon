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
const nodesDisplay = document.getElementById("nodesDisplay");
const pressureDisplay = document.getElementById("pressureDisplay");
const scoreDisplay = document.getElementById("scoreDisplay");
const comboDisplay = document.getElementById("comboDisplay");
const timerDisplay = document.getElementById("timerDisplay");
const warningBar = document.getElementById("warningBar");
const levelDisplay = document.getElementById("levelDisplay");
const levelTransitionOverlay = document.getElementById("levelTransitionOverlay");
const transitionTitle = document.getElementById("transitionTitle");
const transitionSummary = document.getElementById("transitionSummary");
const transitionStats = document.getElementById("transitionStats");
const nextLevelBtn = document.getElementById("nextLevelBtn");
const replayLevelBtn = document.getElementById("replayLevelBtn");

let currentLevel = 1;
let transitionShown = false;
let totalScore = 0;

const scene = new GameScene();

const engine = new GameEngine(canvas, {
  onUpdate: (dt, eng) => {
    scene.update(dt, eng);
    const total = scene.hypsometers.length;
    const active = scene.nextNodeIndex;
    const pct = Math.round((active / total) * 100);
    const avgPressure = Math.round(
      (scene.hypsometers.reduce((sum, hm) => sum + hm.pressure, 0) / total) * 100
    );

    if (nodesDisplay) nodesDisplay.textContent = `Nodes: ${active}/${total}`;
    if (pressureDisplay) pressureDisplay.textContent = `Pressure: ${avgPressure}%`;
    if (progressDisplay) progressDisplay.textContent = `Progress: ${pct}%`;
    if (scoreDisplay) scoreDisplay.textContent = `${totalScore + scene.score} pts`;
    if (comboDisplay) comboDisplay.textContent = `x${Math.max(1, scene.combo)}`;
    if (timerDisplay) {
      timerDisplay.textContent = `${scene.timeLeft.toFixed(1)}s`;
      timerDisplay.classList.toggle("timer-low", scene.timeLeft <= 10 && !scene.sequenceComplete);
    }

    if (scene.sequenceComplete && !transitionShown && levelTransitionOverlay) {
      transitionShown = true;
      if (transitionTitle) {
        transitionTitle.textContent = `Level ${currentLevel} Complete!`;
      }
      if (transitionSummary) {
        if (currentLevel === 1) {
          transitionSummary.textContent = "All 3 shaft measurements complete. Level 2 — Deep Tide Survey is unlocked!";
        } else if (currentLevel === 2) {
          transitionSummary.textContent = "All 5 elevation measurements complete. Level 3 — Storm Surge Summit is unlocked!";
        } else {
          transitionSummary.textContent = "All coastal elevation surveys stabilized. You mastered Halcyon!";
        }
      }
      if (transitionStats) {
        const passLabel = scene.cleanPass ? "Clean Pass" : "Completed";
        const combined = totalScore + scene.score;
        transitionStats.textContent = `Level Score: ${scene.score} pts · Total Score: ${combined} pts · Time Left: ${scene.timeLeft.toFixed(1)}s · ${passLabel}`;
      }
      if (nextLevelBtn) {
        nextLevelBtn.textContent = currentLevel < 3 ? `Start Level ${currentLevel + 1}` : "Restart All Levels";
      }
      levelTransitionOverlay.classList.remove("hidden");
    }

    if (warningBar) {
      let msg = "";
      let isDanger = false;
      if (scene.roundOver) {
        msg = "Time expired! Press Reset to restart Level 1.";
        isDanger = true;
      } else if (scene.timeLeft <= 10 && !scene.sequenceComplete) {
        msg = `Low time warning: ${scene.timeLeft.toFixed(1)}s remaining — activate Node ${active + 1}!`;
        isDanger = true;
      } else if (scene.statusNotice.timer > 0 && scene.statusNotice.color === "#f59e0b") {
        msg = scene.statusNotice.text;
      } else if (avgPressure >= 85 && !scene.sequenceComplete) {
        msg = "High barometric pressure — complete the final node to stabilize!";
      }
      warningBar.textContent = msg;
      warningBar.classList.toggle("hidden", !msg);
      warningBar.classList.toggle("danger", isDanger);
    }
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
  transitionShown = false;
  if (levelTransitionOverlay) levelTransitionOverlay.classList.add("hidden");
  scene.reset();
  engine.render();
});

if (nextLevelBtn) {
  nextLevelBtn.addEventListener("click", () => {
    if (currentLevel < 3) {
      totalScore += scene.score;
      currentLevel += 1;
    } else {
      totalScore = 0;
      currentLevel = 1;
    }
    transitionShown = false;
    if (levelTransitionOverlay) levelTransitionOverlay.classList.add("hidden");
    if (levelDisplay) {
      const names = {
        1: "Lvl 1 · Coastal Survey",
        2: "Lvl 2 · Deep Tide Survey",
        3: "Lvl 3 · Storm Surge Summit",
      };
      levelDisplay.textContent = names[currentLevel] || names[1];
    }
    scene.loadLevel(currentLevel);
    engine.render();
  });
}

if (replayLevelBtn) {
  replayLevelBtn.addEventListener("click", () => {
    transitionShown = false;
    if (levelTransitionOverlay) levelTransitionOverlay.classList.add("hidden");
    scene.reset();
    engine.render();
  });
}

window.addEventListener("keydown", (e) => {
  if (e.code === "Space" && engine.state !== "idle") {
    e.preventDefault();
    engine.togglePause();
  }
});
