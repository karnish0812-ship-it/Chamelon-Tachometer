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

    PREDATORS: Object.freeze({
      telegraphDuration: 1.5, // 1.5s amber warning ring before active scan
      scanDuration: 1.6, // Active scan window
      spikeRpm: 20, // +20 RPM spike if shifting during active scan
      shakeDuration: 0.32,
      shakeIntensity: 9,
      ringRadius: 28,
      eyes: Object.freeze([
        { x: 112, y: 270, idleMin: 3.4, idleMax: 5.2, initialDelay: 2.2 },
        { x: 235, y: 185, idleMin: 4.0, idleMax: 6.0, initialDelay: 5.0 },
        { x: 1168, y: 255, idleMin: 3.6, idleMax: 5.6, initialDelay: 3.6 },
      ]),
    }),

    LEVELS: Object.freeze([
      {
        id: 1,
        name: "Canopy Start",
        duration: 40, // 40s guided starter
        flywheels: 1,
        noiseCap: 100,
        rpmDrift: 8.5, // Gentle RPM drift
        sentryCalm: true,
        eyeScanPenalty: false, // Disabled in Level 1; show friendly Wait on Glow pulse
        noiseBlockInterval: 0,
        noiseBlockDuration: 0,
        noiseBlockThreshold: 100,
        hintDuration: 3.0,
        hintText: "Click / 1-4 Cool · Watch Glow · Keep Noise Low",
        hazards: [],
      },
      {
        id: 2,
        name: "Twin Flywheel",
        duration: 50, // 50s Level 2
        flywheels: 2, // 2 coupled flywheels
        noiseCap: 85, // Tighter Noise cap
        rpmDrift: 10.5,
        sentryCalm: false,
        eyeScanPenalty: true,
        noiseBlockInterval: 12, // Noise Block pulse every 12s
        noiseBlockDuration: 1.5, // Pauses cooling for 1.5s if Noise > 55
        noiseBlockThreshold: 55,
        hintDuration: 3.5,
        hintText: "1-2 Cool · Coupled Pull +5 RPM · Noise Cap 85",
        hazards: [],
      },
      {
        id: 3,
        name: "Split Canopy",
        duration: 60, // 60s Level 3
        flywheels: 3, // 3 coupled flywheels across split upper/lower lanes
        noiseCap: 85,
        rpmDrift: 11.0,
        sentryCalm: false,
        eyeScanPenalty: true,
        eyeBlinkInterrupt: true, // Alternating lane-locked eye blink interrupt
        eyeLockSpikeRpm: 22, // +22 RPM spike if shifting locked lane
        eyeLockNoise: 12, // +12 Noise if shifting locked lane
        noiseBlockInterval: 11,
        noiseBlockDuration: 1.5,
        noiseBlockThreshold: 55,
        hintDuration: 3.5,
        hintText: "Keys 1 / 2 / 3 Cool · Avoid Locked Lane Glow",
        hazards: [],
      },
      {
        id: 4,
        name: "Wind Canopy",
        duration: 60,
        flywheels: 3,
        noiseCap: 85,
        rpmDrift: 11.2,
        sentryCalm: false,
        eyeScanPenalty: true,
        eyeBlinkInterrupt: true,
        eyeLockSpikeRpm: 22,
        eyeLockNoise: 12,
        noiseBlockInterval: 12,
        noiseBlockDuration: 1.5,
        noiseBlockThreshold: 55,
        vineGustInterval: 15, // Wind wave every 15s
        vineGustTelegraph: 1.2, // Directional wind streak 1.2s before impact
        vineGustShiftRpm: 8, // +8 RPM to all gauges
        hintDuration: 3.5,
        hintText: "Watch Wind Streaks · Pre-Cool Before Gust (+8 RPM)",
        hazards: [],
      },
    ]),
  });
})();
