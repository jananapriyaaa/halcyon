export const CONFIG = {
  // Logical coordinate space for consistent gameplay across screen sizes
  logicalWidth: 1280,
  logicalHeight: 720,

  // Clamp delta time (seconds) to avoid physics jumps when tab is backgrounded
  maxDeltaTime: 0.05,

  // Demo player settings
  player: {
    radius: 22,
    speed: 380,
    color: "#38bdf8",
  },
};
