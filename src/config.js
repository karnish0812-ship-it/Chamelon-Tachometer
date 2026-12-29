(() => {
  "use strict";

  window.GAME_CONFIG = Object.freeze({
    TITLE: "G0953: Chameleon Tachometer",
    WIDTH: 1280,
    HEIGHT: 720,
    MAX_DT: 0.05, // Clamped frame delta in seconds

    MODES: Object.freeze({
      MENU: "MENU",
      PLAY: "PLAY",
      WIN: "WIN",
      LOSE: "LOSE",
    }),

    COLORS: Object.freeze({
      bgTop: "#03110c",
      bgMid: "#062319",
      bgBottom: "#020b08",
      canopyFar: "#051a13",
      canopyMid: "#07261b",
      canopyNear: "#041610",
      stoneBase: "#24332d",
      stoneTop: "#33473f",
      stoneSeam: "#14201b",
      stoneHighlight: "rgba(111, 247, 190, 0.14)",
      vineCore: "#4effa6",
      vineLime: "#9bff59",
      spore: "#a8ffd4",
      zoneGreen: "#29f29a",
      zoneAmber: "#ffbe3b",
      zoneRed: "#ff5d6c",
      dialTrack: "rgba(132, 191, 164, 0.18)",
      textMain: "#eafff5",
      textMuted: "#7eb89c",
    }),

    TACHOMETER: Object.freeze({
      minRpm: 0,
      maxRpm: 100,
      idleRpm: 24,
      greenEnd: 60,
      amberEnd: 82,
      coolAmount: 25,
      riseRate: 11.5,
      needleSmooth: 7.5,
    }),

    NOISE: Object.freeze({
      min: 0,
      max: 100,
      shiftRise: 10, // +10 on each pigment shift
      drainRate: 6, // -6/s after idle delay
      idleDelay: 1.2, // seconds idle before draining
    }),

    SENTRY: Object.freeze({
      y: 590,
      patrolHalfWidth: 165,
      calmSpeed: 0.55, // Calm patrol in Level 1
      alertSpeed: 1.15, // Faster patrol in higher levels
      coneLength: 140,
      coneHalfAngle: 0.34,
    }),

    LEVELS: Object.freeze([
      { id: 1, name: "Canopy Start", targetScore: 100, sentryCalm: true, hazards: [] },
    ]),
  });
})();
