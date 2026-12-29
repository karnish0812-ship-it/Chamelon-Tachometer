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
      riseRate: 11.5, // RPM/sec natural climb during PLAY
      needleSmooth: 7.5, // Smooth easing rate
    }),

    LEVELS: Object.freeze([
      { id: 1, name: "Canopy Start", targetScore: 100, hazards: [] },
    ]),
  });
})();
