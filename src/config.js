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
      canopyDark: "#041610",
      canopyMid: "#07261b",
      vineCore: "#4effa6",
      vineGlow: "rgba(41, 242, 154, 0.48)",
      vineLime: "#9bff59",
      spore: "#a8ffd4",
      dialTrack: "rgba(132, 191, 164, 0.22)",
      dialAccent: "#29f29a",
      dialHot: "#ffbe3b",
      dialDanger: "#ff5d6c",
      textMain: "#eafff5",
      textMuted: "#7eb89c",
    }),

    TACHOMETER: Object.freeze({
      minRpm: 0,
      maxRpm: 9000,
      idleRpm: 1200,
      redlineRpm: 7600,
    }),

    LEVELS: Object.freeze([
      { id: 1, name: "Canopy Start", targetScore: 100, hazards: [] },
    ]),
  });
})();
