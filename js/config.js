export const CONFIG = {
  // Logical coordinate space for consistent gameplay across screen sizes
  logicalWidth: 1280,
  logicalHeight: 720,

  // Clamp delta time (seconds) to avoid physics jumps when tab is backgrounded
  maxDeltaTime: 0.05,

  // Player movement & physics settings
  player: {
    radius: 16,
    maxSpeed: 360,
    boostSpeed: 520,
    acceleration: 1850,
    friction: 7.5,
    color: "#e0f2fe",
    interactRadius: 115,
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
