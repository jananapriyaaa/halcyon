export const CONFIG = {
  // Logical coordinate space for consistent gameplay across screen sizes
  logicalWidth: 1280,
  logicalHeight: 720,

  // Clamp delta time (seconds) to avoid physics jumps when tab is backgrounded
  maxDeltaTime: 0.05,

  // Demo player settings
  player: {
    radius: 16,
    speed: 340,
    color: "#e0f2fe",
  },

  // Coastal environment settings
  environment: {
    horizonY: 255,
    waterBaseY: 365,
    shaftCount: 6,
    birdCount: 5,
    bubbleCount: 18,
  },
};
