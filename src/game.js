(() => {
  "use strict";

  const CFG = window.GAME_CONFIG;
  const { WIDTH, HEIGHT, MAX_DT, MODES, COLORS, TACHOMETER, NOISE, SENTRY, PREDATORS } = CFG;

  const canvas = document.getElementById("gameCanvas");
  const canvasFrame = document.getElementById("canvasFrame");
  const ctx = canvas.getContext("2d");

  const hudBar = document.getElementById("hudBar");
  const controlBar = document.getElementById("controlBar");
  const hudLevel = document.getElementById("hudLevel");
  const hudTime = document.getElementById("hudTime");
  const hudNoise = document.getElementById("hudNoise");
  const noiseFill = document.getElementById("noiseFill");
  const alertFlash = document.getElementById("alertFlash");
  const hintStrip = document.getElementById("hintStrip");
  const waitOnGlow = document.getElementById("waitOnGlow");
  const sentinelBadge = document.getElementById("sentinelBadge");
  const btnNextLevel = document.getElementById("btnNextLevel");

  const btnMute = document.getElementById("btnMute");
  const iconSoundOn = document.getElementById("iconSoundOn");
  const iconSoundOff = document.getElementById("iconSoundOff");

  const winLevel = document.getElementById("winLevel");
  const winTime = document.getElementById("winTime");
  const loseReason = document.getElementById("loseReason");
  const loseNoise = document.getElementById("loseNoise");
  const loseTime = document.getElementById("loseTime");

  const overlays = {
    [MODES.MENU]: document.getElementById("overlayMenu"),
    [MODES.WIN]: document.getElementById("overlayWin"),
    [MODES.LOSE]: document.getElementById("overlayLose"),
  };

  // Expose gameState globally so later phases can safely extend levels and hazards
  const gameState = {
    mode: MODES.MENU,
    level: 1,
    score: 0,
    time: 0,
    timeLeft: CFG.LEVELS[0].duration,
    hintTimer: 0,
    elapsed: 0,
    rpm: TACHOMETER.idleRpm,
    displayRpm: TACHOMETER.idleRpm,
    noise: 0,
    noiseCap: 100,
    noiseIdleTimer: 0,
    noiseBlockTimer: 0,
    noiseBlockActiveTimer: 0,
    gustTimer: 0,
    gustTelegraphTimer: 0,
    gustActive: false,
    gustWaveAlpha: 0,
    coolingPaused: false,
    alertTriggered: false,
    muted: false,
    flywheelAngle: 0,
    gauges: [],
    coolPulses: [],
    particles: [],
    popups: [],
    confetti: [],
    shakeTimer: 0,
    redFlashAlpha: 0,
    predatorEyes: PREDATORS.eyes.map((e, i) => ({
      id: i,
      x: e.x,
      y: e.y,
      state: "IDLE",
      timer: e.initialDelay,
      idleMin: e.idleMin,
      idleMax: e.idleMax,
      lockedLane: i % 3,
    })),
    sentry: {
      x: WIDTH * 0.5,
      y: SENTRY.y,
      dir: 1,
      phase: 0,
      calm: true,
    },
    levels: CFG.LEVELS.map((lvl) => ({ ...lvl, hazards: [...lvl.hazards] })),
    hazards: [],
    player: {
      x: WIDTH * 0.5,
      y: HEIGHT * 0.5,
      radius: 26,
      vx: 0,
      vy: 0,
    },
    input: {
      keys: Object.create(null),
    },
    setMode,
    restart: startGame,
    startLevel,
    coolFlywheel,
    toggleMute,
  };
  window.gameState = gameState;

  // Lightweight Web Audio helper with safe browser unlock (respects mute toggle)
  let audioCtx = null;
  function unlockAudio() {
    try {
      if (!audioCtx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        audioCtx = new AudioCtx();
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
    } catch {
      // Ignore audio errors on restricted environments
    }
  }
  window.addEventListener("pointerdown", unlockAudio, { once: true, passive: true });
  window.addEventListener("keydown", unlockAudio, { once: true, passive: true });

  function playTone(freq, duration, type = "sine", volume = 0.08) {
    if (gameState.muted) return;
    unlockAudio();
    if (!audioCtx) return;
    try {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(volume, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch {
      // Ignore audio errors on restricted environments
    }
  }

  function spawnCoolParticles(x, y, color) {
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const spd = 95 + Math.random() * 140;
      gameState.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        r: 2.2 + Math.random() * 2.8,
        color,
        alpha: 0.95,
        life: 0.48 + Math.random() * 0.22,
        maxLife: 0.7,
      });
    }
  }

  function spawnPopup(x, y, text, color) {
    gameState.popups.push({
      x,
      y,
      text,
      color,
      vy: -62,
      life: 0.78,
      maxLife: 0.78,
    });
  }

  function triggerAlertFlash() {
    alertFlash.classList.remove("is-flashing");
    // Force reflow so the animation replays cleanly
    void alertFlash.offsetWidth;
    alertFlash.classList.add("is-flashing");
    playTone(540, 0.22, "sawtooth", 0.09);
    setTimeout(() => playTone(420, 0.3, "sawtooth", 0.09), 180);
  }

  function toggleMute() {
    gameState.muted = !gameState.muted;
    btnMute.setAttribute("aria-pressed", String(gameState.muted));
    iconSoundOn.hidden = gameState.muted;
    iconSoundOff.hidden = !gameState.muted;
  }

  // Layered background tree trunks for jungle depth
  const farTrunks = [
    { x: 95, w: 34, skew: 10 },
    { x: 265, w: 28, skew: -8 },
    { x: 420, w: 22, skew: 6 },
    { x: 865, w: 24, skew: -6 },
    { x: 1015, w: 30, skew: 8 },
    { x: 1190, w: 38, skew: -10 },
  ];

  // Atmospheric glowing vines (kept clear of center gauge)
  const vines = [
    { x: 96, depth: 0.9, sway: 20, speed: 0.85, length: 485, nodes: 5, hue: 148 },
    { x: 225, depth: 0.58, sway: 15, speed: 0.62, length: 350, nodes: 4, hue: 132 },
    { x: 360, depth: 0.42, sway: 12, speed: 0.52, length: 240, nodes: 3, hue: 158 },
    { x: 925, depth: 0.45, sway: 13, speed: 0.58, length: 255, nodes: 3, hue: 142 },
    { x: 1060, depth: 0.65, sway: 17, speed: 0.72, length: 395, nodes: 4, hue: 124 },
    { x: 1188, depth: 0.95, sway: 22, speed: 0.9, length: 525, nodes: 5, hue: 150 },
  ];

  // Floating emerald spores / fireflies
  const spores = Array.from({ length: 34 }, (_, i) => ({
    x: (i * 197) % WIDTH,
    y: (i * 131) % HEIGHT,
    r: 1.4 + (i % 4) * 0.75,
    speedY: 10 + (i % 5) * 5.5,
    drift: 0.4 + (i % 3) * 0.35,
    phase: i * 0.7,
    alpha: 0.24 + (i % 4) * 0.15,
  }));

  // Floating leaf motes drifting gently on the breeze
  const leafMotes = Array.from({ length: 14 }, (_, i) => ({
    x: (i * 211) % WIDTH,
    y: (i * 157) % HEIGHT,
    vx: 18 + (i % 4) * 10,
    vy: 14 + (i % 3) * 8,
    size: 5 + (i % 3) * 2.5,
    rot: i * 0.9,
    vRot: 0.7 + (i % 3) * 0.4,
    phase: i * 1.1,
  }));

  function syncOverlays() {
    Object.entries(overlays).forEach(([mode, el]) => {
      el.classList.toggle("overlay--active", gameState.mode === mode);
    });
    const isPlaying = gameState.mode === MODES.PLAY;
    hudBar.classList.toggle("is-visible", isPlaying);
    controlBar.classList.toggle("is-visible", isPlaying);
  }

  function getZoneColor(rpm) {
    if (rpm >= TACHOMETER.amberEnd) return COLORS.zoneRed;
    if (rpm >= TACHOMETER.greenEnd) return COLORS.zoneAmber;
    return COLORS.zoneGreen;
  }

  function getCurrentLevel() {
    return (
      gameState.levels.find((lvl) => lvl.id === gameState.level) ||
      gameState.levels[0]
    );
  }

  function spawnConfetti() {
    const palette = ["#29f29a", "#8cff4f", "#6ff7be", "#ffd166", "#eafff5", "#4ef5ff"];
    gameState.confetti = Array.from({ length: 84 }, (_, i) => ({
      x: WIDTH * (0.15 + Math.random() * 0.7),
      y: HEIGHT * (0.2 + Math.random() * 0.25),
      vx: (Math.random() - 0.5) * 260,
      vy: -140 - Math.random() * 220,
      size: 4 + Math.random() * 6,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 8,
      color: palette[i % palette.length],
      alpha: 1,
    }));
  }

  function triggerWin() {
    spawnConfetti();
    playTone(523.25, 0.14, "triangle", 0.08);
    setTimeout(() => playTone(659.25, 0.16, "triangle", 0.08), 110);
    setTimeout(() => playTone(783.99, 0.28, "triangle", 0.09), 220);
    setMode(MODES.WIN);
  }

  function syncHud() {
    const noiseVal = Math.round(gameState.noise);
    const cap = gameState.noiseCap || NOISE.max;
    const displayTimer = Math.max(0, gameState.timeLeft);
    hudLevel.textContent = String(gameState.level);
    hudTime.textContent = `${displayTimer.toFixed(1)}s`;
    hudNoise.textContent = `${noiseVal}/${cap}`;
    const noisePct = (noiseVal / cap) * 100;
    noiseFill.style.width = `${Math.max(0, Math.min(100, noisePct))}%`;
    noiseFill.style.backgroundColor =
      noisePct >= 80 ? COLORS.zoneRed : noisePct >= 50 ? COLORS.zoneAmber : COLORS.zoneGreen;

    winLevel.textContent = String(gameState.level);
    winTime.textContent = `${gameState.time.toFixed(1)}s`;
    loseNoise.textContent = `${noiseVal}/${cap}`;
    loseTime.textContent = `${gameState.time.toFixed(1)}s`;

    const isPlaying = gameState.mode === MODES.PLAY;
    hintStrip.classList.toggle("is-visible", isPlaying && gameState.hintTimer > 0);
    const lvl = getCurrentLevel();
    const eyeWarning = gameState.predatorEyes.some((eye) => eye.state !== "IDLE");
    waitOnGlow.classList.toggle("is-visible", isPlaying && !lvl.eyeScanPenalty && eyeWarning);
    sentinelBadge.classList.toggle("is-visible", isPlaying && gameState.coolingPaused);
    const isRedline =
      isPlaying && gameState.gauges.some((g) => g.displayRpm > 80);
    canvasFrame.classList.toggle("is-redline", isRedline);
    btnNextLevel.hidden = gameState.level >= gameState.levels.length;
  }

  function setMode(nextMode) {
    if (!MODES[nextMode]) return;
    gameState.mode = nextMode;
    syncOverlays();
    syncHud();
  }

  function resetPredatorEyes() {
    const lvl = getCurrentLevel();
    gameState.predatorEyes.forEach((eye, i) => {
      const def = PREDATORS.eyes[i];
      eye.state = "IDLE";
      eye.lockedLane = i % 3;
      // Alternating staggered cycles for Level 3 eye blink interrupt
      eye.timer = lvl.eyeBlinkInterrupt ? 1.8 + i * 2.4 : def.initialDelay;
    });
    gameState.shakeTimer = 0;
    gameState.redFlashAlpha = 0;
  }

  function buildGaugesForLevel(count) {
    const idle = TACHOMETER.idleRpm;
    if (count === 3) {
      return [
        { x: 365, y: 222, r: 86, rpm: idle, displayRpm: idle, angle: 0, tint: "#29f29a", label: "1", lane: "UPPER" },
        { x: 915, y: 222, r: 86, rpm: idle + 4, displayRpm: idle + 4, angle: 0, tint: "#38f2d8", label: "2", lane: "UPPER" },
        { x: 640, y: 326, r: 86, rpm: idle + 8, displayRpm: idle + 8, angle: 0, tint: "#9bff59", label: "3", lane: "LOWER" },
      ];
    }
    if (count === 2) {
      return [
        { x: WIDTH * 0.34, y: HEIGHT * 0.44, r: 108, rpm: idle, displayRpm: idle, angle: 0, tint: "#29f29a", label: "1", lane: "LEFT" },
        { x: WIDTH * 0.66, y: HEIGHT * 0.44, r: 108, rpm: idle + 4, displayRpm: idle + 4, angle: 0, tint: "#38f2d8", label: "2", lane: "RIGHT" },
      ];
    }
    return [
      { x: WIDTH * 0.5, y: HEIGHT * 0.43, r: 138, rpm: idle, displayRpm: idle, angle: 0, tint: "#29f29a", label: "1", lane: "CENTER" },
    ];
  }

  function startLevel(levelId) {
    gameState.level = levelId;
    const lvl = getCurrentLevel();
    gameState.score = 0;
    gameState.time = 0;
    gameState.timeLeft = lvl.duration || 40;
    gameState.hintTimer = lvl.hintDuration || 3.0;
    hintStrip.textContent = lvl.hintText || "Click / 1-4 Cool · Watch Glow · Keep Noise Low";
    gameState.rpm = TACHOMETER.idleRpm;
    gameState.displayRpm = TACHOMETER.idleRpm;
    gameState.gauges = buildGaugesForLevel(lvl.flywheels || 1);
    gameState.noise = 0;
    gameState.noiseCap = lvl.noiseCap || NOISE.max;
    gameState.noiseIdleTimer = 0;
    gameState.noiseBlockTimer = 0;
    gameState.noiseBlockActiveTimer = 0;
    gameState.gustTimer = 0;
    gameState.gustTelegraphTimer = 0;
    gameState.gustActive = false;
    gameState.gustWaveAlpha = 0;
    gameState.coolingPaused = false;
    gameState.alertTriggered = false;
    gameState.coolPulses = [];
    gameState.particles = [];
    gameState.popups = [];
    gameState.confetti = [];
    gameState.hazards = [];
    gameState.sentry.phase = 0;
    gameState.sentry.calm = Boolean(lvl.sentryCalm);
    gameState.sentry.x = WIDTH * 0.5;
    gameState.sentry.y = SENTRY.y;
    resetPredatorEyes();
    alertFlash.classList.remove("is-flashing");
    setMode(MODES.PLAY);
  }

  function startGame() {
    startLevel(gameState.level || 1);
  }

  function triggerNoiseLose() {
    if (gameState.alertTriggered) return;
    gameState.alertTriggered = true;
    gameState.noise = gameState.noiseCap || NOISE.max;
    loseReason.textContent = "ALERT";
    triggerAlertFlash();
    setMode(MODES.LOSE);
  }

  function coolFlywheel(targetIndex = -1) {
    if (gameState.mode !== MODES.PLAY) return;

    // Noise Block interrupt pauses cooling for 1.5s while sentinel is listening
    if (gameState.coolingPaused) {
      playTone(190, 0.08, "square", 0.05);
      return;
    }

    const gauges = gameState.gauges;
    let idx = targetIndex;
    if (idx < 0 || idx >= gauges.length) {
      // Pick the hottest gauge when using Space or clicking outside a specific gauge
      idx = 0;
      for (let i = 1; i < gauges.length; i++) {
        if (gauges[i].rpm > gauges[idx].rpm) idx = i;
      }
    }
    const targetGauge = gauges[idx];
    if (!targetGauge) return;

    const lvl = getCurrentLevel();
    // Check if any predator eye is actively scanning (or locked onto this lane in Level 3)
    const lockingEye = lvl.eyeBlinkInterrupt
      ? gameState.predatorEyes.find((eye) => eye.state === "SCAN" && eye.lockedLane === idx)
      : null;
    const caughtScanning = lvl.eyeBlinkInterrupt
      ? Boolean(lockingEye)
      : lvl.eyeScanPenalty && gameState.predatorEyes.some((eye) => eye.state === "SCAN");

    let noiseRise = NOISE.shiftRise;
    if (caughtScanning) {
      const spike = lvl.eyeBlinkInterrupt ? (lvl.eyeLockSpikeRpm || 22) : PREDATORS.spikeRpm;
      if (lvl.eyeBlinkInterrupt) {
        noiseRise = lvl.eyeLockNoise || 12;
      }
      targetGauge.rpm = Math.min(TACHOMETER.maxRpm, targetGauge.rpm + spike);
      gameState.shakeTimer = PREDATORS.shakeDuration;
      gameState.redFlashAlpha = 0.44;
      spawnPopup(targetGauge.x, targetGauge.y - targetGauge.r * 0.65, `+${spike}`, COLORS.zoneRed);
      playTone(170, 0.22, "sawtooth", 0.1);
    } else {
      // Pigment shift cools target gauge and emits a soft ring pulse
      targetGauge.rpm = Math.max(TACHOMETER.minRpm, targetGauge.rpm - TACHOMETER.coolAmount);
      // Coupled gauges share a mild +5 RPM pull on shift
      if (gauges.length > 1) {
        if (idx - 1 >= 0) {
          gauges[idx - 1].rpm = Math.min(TACHOMETER.maxRpm, gauges[idx - 1].rpm + 5);
        }
        if (idx + 1 < gauges.length) {
          gauges[idx + 1].rpm = Math.min(TACHOMETER.maxRpm, gauges[idx + 1].rpm + 5);
        }
      }
      gameState.coolPulses.push({
        x: targetGauge.x,
        y: targetGauge.y,
        radius: targetGauge.r + 10,
        maxRadius: targetGauge.r + 88,
        color: targetGauge.tint,
        alpha: 0.72,
      });
      spawnCoolParticles(targetGauge.x, targetGauge.y, targetGauge.tint);
      spawnPopup(
        targetGauge.x,
        targetGauge.y - targetGauge.r * 0.65,
        `-${TACHOMETER.coolAmount}`,
        targetGauge.tint
      );
      playTone(320 + idx * 45, 0.11, "triangle", 0.06);
    }

    gameState.rpm = Math.max(...gauges.map((g) => g.rpm));

    // Noise rises (+10 normal shift, +12 locked lane interrupt) and resets idle timer
    const cap = gameState.noiseCap || NOISE.max;
    gameState.noise = Math.min(cap, gameState.noise + noiseRise);
    gameState.noiseIdleTimer = 0;

    if (gameState.noise >= cap) {
      triggerNoiseLose();
    }
  }

  function update(dt) {
    gameState.elapsed += dt;

    // Drift emerald spores continuously
    for (const s of spores) {
      s.y -= s.speedY * dt;
      s.x += Math.sin(gameState.elapsed * s.drift + s.phase) * 12 * dt;
      if (s.y < -12) {
        s.y = HEIGHT + 12;
        s.x = (s.x + 173 + WIDTH) % WIDTH;
      }
    }

    // Drift leaf motes (accelerate during wind gust telegraph/wave)
    const gustBoost = gameState.mode === MODES.PLAY && gameState.gustActive ? 4.2 : 1;
    for (const m of leafMotes) {
      m.x += m.vx * gustBoost * dt;
      m.y += (m.vy + Math.sin(gameState.elapsed * 2 + m.phase) * 10) * dt;
      m.rot += m.vRot * gustBoost * dt;
      if (m.x > WIDTH + 24) m.x = -24;
      if (m.y > HEIGHT + 24) m.y = -24;
    }
    if (gameState.gustWaveAlpha > 0) {
      gameState.gustWaveAlpha = Math.max(0, gameState.gustWaveAlpha - dt * 1.1);
    }

    // Patrol sentry along the central stone walkway (calm in Level 1)
    gameState.sentry.calm = gameState.level === 1;
    const sentrySpeed = gameState.sentry.calm ? SENTRY.calmSpeed : SENTRY.alertSpeed;
    const prevX = gameState.sentry.x;
    gameState.sentry.phase += dt * sentrySpeed;
    gameState.sentry.x = WIDTH * 0.5 + Math.sin(gameState.sentry.phase) * SENTRY.patrolHalfWidth;
    gameState.sentry.dir = gameState.sentry.x >= prevX ? 1 : -1;
    // Step closer on the walkway during a Noise Block interrupt
    const targetSentryY = gameState.coolingPaused ? SENTRY.y - 36 : SENTRY.y;
    gameState.sentry.y += (targetSentryY - gameState.sentry.y) * Math.min(1, dt * 6);

    if (gameState.mode === MODES.PLAY) {
      const lvl = getCurrentLevel();
      gameState.time += dt;
      gameState.timeLeft = Math.max(0, gameState.timeLeft - dt);
      if (gameState.hintTimer > 0) {
        gameState.hintTimer = Math.max(0, gameState.hintTimer - dt);
      }

      // Noise Block pulse every 12s (Level 2+): pauses cooling for 1.5s if Noise > 55
      if (lvl.noiseBlockInterval > 0) {
        if (gameState.noiseBlockActiveTimer > 0) {
          gameState.noiseBlockActiveTimer = Math.max(0, gameState.noiseBlockActiveTimer - dt);
          gameState.coolingPaused = gameState.noiseBlockActiveTimer > 0;
        } else {
          gameState.noiseBlockTimer += dt;
          if (gameState.noiseBlockTimer >= lvl.noiseBlockInterval) {
            gameState.noiseBlockTimer = 0;
            if (gameState.noise > (lvl.noiseBlockThreshold || 55)) {
              gameState.noiseBlockActiveTimer = lvl.noiseBlockDuration || 1.5;
              gameState.coolingPaused = true;
              playTone(280, 0.2, "sawtooth", 0.08);
            }
          }
        }
      }

      // Vine Gust Interrupt (Level 4+): 1.2s directional wind streak before +8 RPM wave
      if (lvl.vineGustInterval > 0) {
        if (gameState.gustActive) {
          gameState.gustTelegraphTimer -= dt;
          if (gameState.gustTelegraphTimer <= 0) {
            gameState.gustActive = false;
            gameState.gustWaveAlpha = 0.42;
            const shift = lvl.vineGustShiftRpm || 8;
            for (const g of gameState.gauges) {
              g.rpm = Math.min(TACHOMETER.maxRpm, g.rpm + shift);
              spawnPopup(g.x, g.y - g.r * 0.65, `+${shift}`, "#a8ffd4");
            }
            gameState.rpm = Math.max(...gameState.gauges.map((g) => g.rpm));
            playTone(240, 0.28, "sine", 0.07);
          }
        } else {
          gameState.gustTimer += dt;
          if (gameState.gustTimer >= lvl.vineGustInterval) {
            gameState.gustTimer = 0;
            gameState.gustActive = true;
            gameState.gustTelegraphTimer = lvl.vineGustTelegraph || 1.2;
          }
        }
      }

      // Gentle RPM drift configured per level
      const drift = lvl.rpmDrift ?? TACHOMETER.riseRate;
      for (let i = 0; i < gameState.gauges.length; i++) {
        const g = gameState.gauges[i];
        g.rpm = Math.min(TACHOMETER.maxRpm, g.rpm + (drift + i * 0.6) * dt);
      }
      if (gameState.gauges.length > 0) {
        gameState.rpm = Math.max(...gameState.gauges.map((g) => g.rpm));
      }

      // Noise drains -6/s after 1.2s idle
      gameState.noiseIdleTimer += dt;
      if (gameState.noiseIdleTimer >= NOISE.idleDelay && gameState.noise > NOISE.min) {
        gameState.noise = Math.max(NOISE.min, gameState.noise - NOISE.drainRate * dt);
      }

      // Update 3 camouflaged predator eyes: IDLE -> TELEGRAPH (1.5s) -> SCAN
      for (const eye of gameState.predatorEyes) {
        eye.timer -= dt;
        if (eye.timer <= 0) {
          if (eye.state === "IDLE") {
            eye.state = "TELEGRAPH";
            eye.timer = PREDATORS.telegraphDuration;
          } else if (eye.state === "TELEGRAPH") {
            eye.state = "SCAN";
            eye.timer = PREDATORS.scanDuration;
          } else {
            eye.state = "IDLE";
            eye.timer = eye.idleMin + Math.random() * (eye.idleMax - eye.idleMin);
          }
        }
      }

      // Clear level when countdown reaches 0
      if (gameState.timeLeft <= 0) {
        triggerWin();
      }
    } else if (gameState.mode === MODES.WIN) {
      // Animate celebratory confetti & vine sparkles
      for (const c of gameState.confetti) {
        c.vy += 320 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.rot += c.vRot * dt;
        if (c.y > HEIGHT + 24) {
          c.y = -16;
          c.x = WIDTH * (0.1 + Math.random() * 0.8);
          c.vy = 60 + Math.random() * 110;
        }
      }
    } else if (gameState.mode === MODES.MENU) {
      // Calm animated showcase needle in MENU
      const showcaseRpm = 42 + Math.sin(gameState.elapsed * 0.9) * 28;
      gameState.rpm = Math.max(TACHOMETER.minRpm, Math.min(TACHOMETER.maxRpm, showcaseRpm));
    }

    // Decay brief red screen-shake
    if (gameState.shakeTimer > 0) {
      gameState.shakeTimer = Math.max(0, gameState.shakeTimer - dt);
    }
    if (gameState.redFlashAlpha > 0) {
      gameState.redFlashAlpha = Math.max(0, gameState.redFlashAlpha - dt * 1.45);
    }

    // Smooth damped needle interpolation for all active gauges
    const ease = 1 - Math.exp(-TACHOMETER.needleSmooth * dt);
    gameState.displayRpm += (gameState.rpm - gameState.displayRpm) * ease;
    for (let i = 0; i < gameState.gauges.length; i++) {
      const g = gameState.gauges[i];
      if (gameState.mode === MODES.MENU) {
        g.rpm = gameState.rpm;
      }
      g.displayRpm += (g.rpm - g.displayRpm) * ease;
      const dir = i % 2 === 0 ? 1 : -1;
      g.angle += dir * (0.35 + (g.displayRpm / 100) * 5.2) * dt;
    }

    // Spin flywheel proportional to live RPM
    gameState.flywheelAngle += (0.35 + (gameState.displayRpm / 100) * 5.2) * dt;

    // Expand & fade soft cooling ring pulses
    for (let i = gameState.coolPulses.length - 1; i >= 0; i--) {
      const p = gameState.coolPulses[i];
      p.radius += 190 * dt;
      p.alpha -= 1.25 * dt;
      if (p.alpha <= 0 || p.radius >= p.maxRadius) {
        gameState.coolPulses.splice(i, 1);
      }
    }

    // Update cooling particle bursts
    for (let i = gameState.particles.length - 1; i >= 0; i--) {
      const pt = gameState.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.94;
      pt.vy *= 0.94;
      pt.life -= dt;
      pt.alpha = Math.max(0, pt.life / pt.maxLife);
      if (pt.life <= 0) gameState.particles.splice(i, 1);
    }

    // Update floating -25 / +20 popups
    for (let i = gameState.popups.length - 1; i >= 0; i--) {
      const pop = gameState.popups[i];
      pop.y += pop.vy * dt;
      pop.life -= dt;
      if (pop.life <= 0) gameState.popups.splice(i, 1);
    }

    syncHud();
  }

  function drawLayeredJungle() {
    const grad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    grad.addColorStop(0, COLORS.bgTop);
    grad.addColorStop(0.55, COLORS.bgMid);
    grad.addColorStop(1, COLORS.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    const mist = ctx.createRadialGradient(WIDTH * 0.5, HEIGHT * 0.42, 30, WIDTH * 0.5, HEIGHT * 0.46, 520);
    mist.addColorStop(0, "rgba(41, 242, 154, 0.17)");
    mist.addColorStop(0.45, "rgba(16, 86, 58, 0.1)");
    mist.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = mist;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.fillStyle = COLORS.canopyFar;
    for (const tr of farTrunks) {
      ctx.beginPath();
      ctx.moveTo(tr.x - tr.w * 0.5, HEIGHT);
      ctx.lineTo(tr.x - tr.w * 0.36 + tr.skew, 0);
      ctx.lineTo(tr.x + tr.w * 0.36 + tr.skew, 0);
      ctx.lineTo(tr.x + tr.w * 0.5, HEIGHT);
      ctx.closePath();
      ctx.fill();
    }

    ctx.fillStyle = COLORS.canopyFar;
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT);
    ctx.quadraticCurveTo(210, HEIGHT - 210, 460, HEIGHT - 150);
    ctx.quadraticCurveTo(640, HEIGHT - 110, 820, HEIGHT - 155);
    ctx.quadraticCurveTo(1070, HEIGHT - 220, WIDTH, HEIGHT - 140);
    ctx.lineTo(WIDTH, HEIGHT);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = COLORS.canopyMid;
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT);
    ctx.quadraticCurveTo(180, HEIGHT - 155, 415, HEIGHT - 110);
    ctx.lineTo(445, HEIGHT);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(WIDTH, HEIGHT);
    ctx.quadraticCurveTo(1100, HEIGHT - 165, 865, HEIGHT - 110);
    ctx.lineTo(835, HEIGHT);
    ctx.closePath();
    ctx.fill();
  }

  function drawStoneWalkway() {
    const cx = WIDTH * 0.5;
    const topY = HEIGHT * 0.62;
    const topHalf = 112;
    const botHalf = 310;

    ctx.save();

    ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
    ctx.beginPath();
    ctx.moveTo(cx - topHalf - 12, topY);
    ctx.lineTo(cx + topHalf + 12, topY);
    ctx.lineTo(cx + botHalf + 24, HEIGHT);
    ctx.lineTo(cx - botHalf - 24, HEIGHT);
    ctx.closePath();
    ctx.fill();

    const stoneGrad = ctx.createLinearGradient(0, topY, 0, HEIGHT);
    stoneGrad.addColorStop(0, COLORS.stoneTop);
    stoneGrad.addColorStop(1, COLORS.stoneBase);
    ctx.fillStyle = stoneGrad;
    ctx.beginPath();
    ctx.moveTo(cx - topHalf, topY);
    ctx.lineTo(cx + topHalf, topY);
    ctx.lineTo(cx + botHalf, HEIGHT);
    ctx.lineTo(cx - botHalf, HEIGHT);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = COLORS.stoneHighlight;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - topHalf, topY);
    ctx.lineTo(cx - botHalf, HEIGHT);
    ctx.moveTo(cx + topHalf, topY);
    ctx.lineTo(cx + botHalf, HEIGHT);
    ctx.stroke();

    ctx.strokeStyle = COLORS.stoneSeam;
    ctx.lineWidth = 2;
    const rows = 5;
    for (let i = 1; i < rows; i++) {
      const t = (i / rows) * (i / rows) * 0.85 + (i / rows) * 0.15;
      const y = topY + (HEIGHT - topY) * t;
      const half = topHalf + (botHalf - topHalf) * t;
      ctx.beginPath();
      ctx.moveTo(cx - half, y);
      ctx.lineTo(cx + half, y);
      ctx.stroke();

      const offset = i % 2 === 0 ? 0 : half * 0.28;
      ctx.beginPath();
      ctx.moveTo(cx - offset, y);
      ctx.lineTo(cx - offset * 1.12, y + (HEIGHT - topY) * 0.14);
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawPatrollingSentry() {
    const sx = gameState.sentry.x;
    const sy = gameState.sentry.y;
    const dir = gameState.sentry.dir;
    const highNoise = gameState.noise >= 75;
    const coneColor = highNoise
      ? "rgba(255, 93, 108, 0.28)"
      : gameState.sentry.calm
      ? "rgba(41, 242, 154, 0.18)"
      : "rgba(255, 190, 59, 0.22)";
    const eyeColor = highNoise
      ? COLORS.zoneRed
      : gameState.sentry.calm
      ? COLORS.zoneGreen
      : COLORS.zoneAmber;

    ctx.save();

    // Soft vision cone sweeping in patrol direction
    const baseAngle = dir > 0 ? 0 : Math.PI;
    const coneGrad = ctx.createRadialGradient(sx, sy - 22, 6, sx, sy - 22, SENTRY.coneLength);
    coneGrad.addColorStop(0, coneColor);
    coneGrad.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 22);
    ctx.arc(
      sx,
      sy - 22,
      SENTRY.coneLength,
      baseAngle - SENTRY.coneHalfAngle,
      baseAngle + SENTRY.coneHalfAngle
    );
    ctx.closePath();
    ctx.fill();

    // Ground contact shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.42)";
    ctx.beginPath();
    ctx.ellipse(sx, sy + 12, 22, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sentry body (compact silhouette)
    ctx.fillStyle = "#102820";
    ctx.strokeStyle = eyeColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(sx - 15, sy - 34, 30, 38, 12);
    ctx.fill();
    ctx.stroke();

    // Glowing sensor eye facing patrol direction
    ctx.fillStyle = eyeColor;
    ctx.shadowColor = eyeColor;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(sx + dir * 7, sy - 21, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawGlowingVines() {
    const t = gameState.elapsed;
    ctx.save();
    ctx.lineCap = "round";

    for (const v of vines) {
      const sway1 = Math.sin(t * v.speed + v.x * 0.01) * v.sway;
      const sway2 = Math.cos(t * (v.speed * 0.8) + v.x * 0.02) * (v.sway * 1.1);

      const cp1x = v.x + sway1;
      const cp1y = v.length * 0.35;
      const cp2x = v.x - sway2 * 0.7;
      const cp2y = v.length * 0.72;
      const endX = v.x + sway2;
      const endY = v.length;

      ctx.shadowColor = `hsla(${v.hue}, 92%, 62%, ${0.7 * v.depth})`;
      ctx.shadowBlur = 16 * v.depth;
      ctx.strokeStyle = `hsla(${v.hue}, 88%, 56%, ${0.26 + 0.32 * v.depth})`;
      ctx.lineWidth = 4 + 3.5 * v.depth;
      ctx.beginPath();
      ctx.moveTo(v.x, -10);
      ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, endX, endY);
      ctx.stroke();

      ctx.shadowBlur = 6;
      ctx.strokeStyle = `hsla(${v.hue}, 100%, 74%, ${0.42 + 0.42 * v.depth})`;
      ctx.lineWidth = 1.5 + 1.4 * v.depth;
      ctx.beginPath();
      ctx.moveTo(v.x, -10);
      ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, endX, endY);
      ctx.stroke();

      for (let i = 1; i <= v.nodes; i++) {
        const u = i / (v.nodes + 0.3);
        const inv = 1 - u;
        const bx =
          inv * inv * inv * v.x +
          3 * inv * inv * u * cp1x +
          3 * inv * u * u * cp2x +
          u * u * u * endX;
        const by =
          inv * inv * inv * -10 +
          3 * inv * inv * u * cp1y +
          3 * inv * u * u * cp2y +
          u * u * u * endY;
        const pulse = 0.75 + Math.sin(t * 2.2 + i * 1.4 + v.x) * 0.25;

        ctx.fillStyle = `hsla(${v.hue + 14}, 100%, 78%, ${0.62 * v.depth * pulse})`;
        ctx.beginPath();
        ctx.arc(bx, by, (2.4 + 2 * v.depth) * pulse, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawSpores() {
    ctx.save();
    for (const s of spores) {
      const flicker = 0.6 + Math.sin(gameState.elapsed * 2.6 + s.phase) * 0.4;
      ctx.fillStyle = `rgba(168, 255, 212, ${s.alpha * flicker})`;
      ctx.shadowColor = "rgba(41, 242, 154, 0.7)";
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawSingleFlywheel(g) {
    const { x: cx, y: cy, r: radius, displayRpm: rpmValue, angle, tint, label } = g;
    const startAngle = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    const endAngle = startAngle + sweep;

    const rpmToAngle = (rpm) => {
      const clamped = Math.max(TACHOMETER.minRpm, Math.min(TACHOMETER.maxRpm, rpm));
      return startAngle + (clamped / TACHOMETER.maxRpm) * sweep;
    };

    const greenEndAngle = rpmToAngle(TACHOMETER.greenEnd);
    const amberEndAngle = rpmToAngle(TACHOMETER.amberEnd);
    const needleAngle = rpmToAngle(rpmValue);
    const zoneColor = gameState.coolingPaused ? COLORS.zoneAmber : getZoneColor(rpmValue);
    const compact = radius < 115;

    ctx.save();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.strokeStyle = `${tint}29`;
    ctx.lineWidth = compact ? 4.5 : 6;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 22, 0, Math.PI * 2);
    ctx.stroke();

    const notches = 12;
    for (let i = 0; i < notches; i++) {
      const a = (i / notches) * Math.PI * 2;
      ctx.strokeStyle = i % 3 === 0 ? `${tint}66` : `${tint}2e`;
      ctx.lineWidth = i % 3 === 0 ? 4 : 2.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (radius + 16), Math.sin(a) * (radius + 16));
      ctx.lineTo(Math.cos(a) * (radius + 28), Math.sin(a) * (radius + 28));
      ctx.stroke();
    }
    ctx.restore();

    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(3, 18, 12, 0.86)";
    ctx.strokeStyle = gameState.coolingPaused ? "rgba(255, 190, 59, 0.7)" : `${tint}77`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.lineWidth = compact ? 12 : 16;
    ctx.lineCap = "round";
    ctx.strokeStyle = COLORS.dialTrack;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, endAngle);
    ctx.stroke();

    ctx.lineCap = "butt";
    ctx.strokeStyle = "rgba(41, 242, 154, 0.52)";
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, greenEndAngle);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 190, 59, 0.62)";
    ctx.beginPath();
    ctx.arc(cx, cy, radius, greenEndAngle, amberEndAngle);
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 93, 108, 0.72)";
    ctx.beginPath();
    ctx.arc(cx, cy, radius, amberEndAngle, endAngle);
    ctx.stroke();

    const tickStep = compact ? 25 : 20;
    for (let rpm = 0; rpm <= 100; rpm += tickStep) {
      const a = rpmToAngle(rpm);
      ctx.strokeStyle = "rgba(234, 255, 245, 0.65)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (radius - 12), cy + Math.sin(a) * (radius - 12));
      ctx.lineTo(cx + Math.cos(a) * (radius + 8), cy + Math.sin(a) * (radius + 8));
      ctx.stroke();

      ctx.fillStyle = "rgba(234, 255, 245, 0.78)";
      ctx.font = `700 ${compact ? 10 : 12}px 'Segoe UI', system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        String(rpm),
        cx + Math.cos(a) * (radius - 25),
        cy + Math.sin(a) * (radius - 25)
      );
    }

    ctx.lineCap = "round";
    ctx.lineWidth = 5.5;
    ctx.shadowColor = zoneColor;
    ctx.shadowBlur = 14;
    ctx.strokeStyle = zoneColor;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, needleAngle);
    ctx.stroke();

    // Crisp tapered gauge needle
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(needleAngle);
    ctx.shadowColor = zoneColor;
    ctx.shadowBlur = 12;
    ctx.fillStyle = COLORS.textMain;
    ctx.beginPath();
    ctx.moveTo(-14, -(compact ? 2.5 : 3.2));
    ctx.lineTo(radius - 18, 0);
    ctx.lineTo(-14, compact ? 2.5 : 3.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = zoneColor;
    ctx.beginPath();
    ctx.arc(cx, cy, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#03150e";
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();

    // Direct lane key badge (1, 2, 3) for instant muscle memory
    const badgeY = cy - radius * 0.44;
    ctx.shadowBlur = 0;
    ctx.fillStyle = tint;
    ctx.beginPath();
    ctx.roundRect(cx - 14, badgeY - 12, 28, 24, 7);
    ctx.fill();
    ctx.fillStyle = "#03150e";
    ctx.font = "900 13px 'Segoe UI', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, cx, badgeY);

    ctx.fillStyle = COLORS.textMain;
    ctx.font = `800 ${compact ? 26 : 40}px 'Segoe UI', system-ui, sans-serif`;
    ctx.fillText(`${Math.round(rpmValue)}`, cx, cy + (compact ? 42 : 66));

    ctx.fillStyle = zoneColor;
    ctx.font = "800 11px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(gameState.coolingPaused ? "PAUSED" : "RPM", cx, cy + (compact ? 60 : 90));

    ctx.restore();
  }

  function drawFlywheelGauge() {
    const gauges = gameState.gauges;
    const lvl = getCurrentLevel();

    // Draw subtle lane-lock beams & countdown rings in Level 3 (eye blink interrupt)
    if (lvl.eyeBlinkInterrupt) {
      for (const eye of gameState.predatorEyes) {
        if (eye.state === "IDLE") continue;
        const g = gauges[eye.lockedLane];
        if (!g) continue;
        const isScan = eye.state === "SCAN";
        const color = isScan ? COLORS.zoneRed : COLORS.zoneAmber;
        const maxT = isScan ? PREDATORS.scanDuration : PREDATORS.telegraphDuration;
        const pct = Math.max(0, Math.min(1, eye.timer / maxT));

        ctx.save();
        ctx.strokeStyle = isScan ? "rgba(255, 93, 108, 0.34)" : "rgba(255, 190, 59, 0.24)";
        ctx.lineWidth = isScan ? 3.5 : 2;
        ctx.setLineDash(isScan ? [] : [8, 8]);
        ctx.beginPath();
        ctx.moveTo(eye.x, eye.y);
        ctx.lineTo(g.x, g.y);
        ctx.stroke();

        // Red/amber countdown ring around the locked lane gauge
        ctx.setLineDash([]);
        ctx.strokeStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 14;
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        ctx.arc(g.x, g.y, g.r + 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Draw vine coupling beams between adjacent flywheels
    if (gauges.length > 1) {
      ctx.save();
      ctx.strokeStyle = gameState.coolingPaused
        ? "rgba(255, 190, 59, 0.52)"
        : "rgba(41, 242, 154, 0.4)";
      ctx.lineWidth = 6;
      ctx.shadowColor = gameState.coolingPaused ? COLORS.zoneAmber : COLORS.zoneGreen;
      ctx.shadowBlur = 12;
      for (let i = 0; i < gauges.length - 1; i++) {
        const a = gauges[i];
        const b = gauges[i + 1];
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Soft ring pulses emitted per cooled gauge
    ctx.save();
    for (const p of gameState.coolPulses) {
      ctx.strokeStyle = `rgba(111, 247, 190, ${Math.max(0, p.alpha)})`;
      ctx.lineWidth = 4;
      ctx.shadowColor = p.color || COLORS.zoneGreen;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(p.x ?? WIDTH * 0.5, p.y ?? HEIGHT * 0.44, p.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    for (const g of gauges) {
      drawSingleFlywheel(g);
    }
  }

  function drawPredatorEyes() {
    const r = PREDATORS.ringRadius;
    for (const eye of gameState.predatorEyes) {
      const { x, y, state, timer } = eye;
      ctx.save();

      // Subtle dark camouflaged backing disc
      ctx.fillStyle = "rgba(4, 20, 14, 0.72)";
      ctx.strokeStyle =
        state === "SCAN"
          ? "rgba(255, 93, 108, 0.55)"
          : state === "TELEGRAPH"
          ? "rgba(255, 190, 59, 0.45)"
          : "rgba(41, 242, 154, 0.24)";
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (state === "IDLE") {
        // Glowing eye-closed icon (gentle breathing pulse)
        const pulse = 0.68 + Math.sin(gameState.elapsed * 2.2 + eye.id * 1.7) * 0.22;
        ctx.strokeStyle = `rgba(111, 247, 190, ${pulse})`;
        ctx.shadowColor = COLORS.zoneGreen;
        ctx.shadowBlur = 10;
        ctx.lineWidth = 2.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(x, y - 3, 11, Math.PI * 0.18, Math.PI * 0.82);
        ctx.stroke();
        // Tiny closed lashes
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(x - 6, y + 7);
        ctx.lineTo(x - 8, y + 11);
        ctx.moveTo(x, y + 8);
        ctx.lineTo(x, y + 12);
        ctx.moveTo(x + 6, y + 7);
        ctx.lineTo(x + 8, y + 11);
        ctx.stroke();
      } else if (state === "TELEGRAPH") {
        // Crisp 1.5s amber warning countdown ring
        const progress = Math.max(0, Math.min(1, timer / PREDATORS.telegraphDuration));
        ctx.strokeStyle = "rgba(255, 190, 59, 0.22)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(x, y, r + 6, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = COLORS.zoneAmber;
        ctx.shadowColor = COLORS.zoneAmber;
        ctx.shadowBlur = 14;
        ctx.lineWidth = 4.5;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(x, y, r + 6, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
        ctx.stroke();

        // Half-opening amber eye
        ctx.fillStyle = "rgba(255, 190, 59, 0.25)";
        ctx.beginPath();
        ctx.ellipse(x, y, 13, 5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = COLORS.zoneAmber;
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Active SCAN: bright open predator eye with pulsing red ring
        const pulse = 0.8 + Math.sin(gameState.elapsed * 16) * 0.2;
        ctx.strokeStyle = COLORS.zoneRed;
        ctx.shadowColor = COLORS.zoneRed;
        ctx.shadowBlur = 18;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(x, y, r + 7, 0, Math.PI * 2);
        ctx.stroke();

        // Eye sclera / iris glow
        ctx.fillStyle = `rgba(255, 93, 108, ${0.32 * pulse})`;
        ctx.beginPath();
        ctx.moveTo(x - 16, y);
        ctx.quadraticCurveTo(x, y - 13, x + 16, y);
        ctx.quadraticCurveTo(x, y + 13, x - 16, y);
        ctx.fill();
        ctx.strokeStyle = COLORS.zoneRed;
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // Slit pupil
        ctx.fillStyle = "#ffe5e8";
        ctx.beginPath();
        ctx.ellipse(x, y, 3.2, 8.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  function drawConfetti() {
    if (gameState.confetti.length === 0) return;
    ctx.save();
    for (const c of gameState.confetti) {
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rot);
      ctx.fillStyle = c.color;
      ctx.shadowColor = c.color;
      ctx.shadowBlur = 10;
      ctx.fillRect(-c.size * 0.5, -c.size * 0.3, c.size, c.size * 0.6);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawParticlesAndPopups() {
    ctx.save();
    for (const pt of gameState.particles) {
      ctx.fillStyle = pt.color;
      ctx.globalAlpha = pt.alpha;
      ctx.shadowColor = pt.color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const pop of gameState.popups) {
      const a = Math.max(0, pop.life / pop.maxLife);
      ctx.globalAlpha = a;
      ctx.font = "900 22px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = pop.color;
      ctx.shadowColor = pop.color;
      ctx.shadowBlur = 12;
      ctx.fillText(pop.text, pop.x, pop.y);
    }
    ctx.restore();
  }

  function drawLeafMotesAndWind() {
    ctx.save();
    // Leaf motes
    for (const m of leafMotes) {
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.rotate(m.rot);
      ctx.fillStyle = "rgba(140, 255, 79, 0.36)";
      ctx.beginPath();
      ctx.ellipse(0, 0, m.size, m.size * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Directional wind streak telegraph (1.2s before impact, paused in WIN/LOSE)
    if (gameState.mode === MODES.PLAY && gameState.gustActive) {
      const progress = 1 - Math.max(0, gameState.gustTelegraphTimer / 1.2);
      ctx.strokeStyle = `rgba(168, 255, 212, ${0.28 + progress * 0.42})`;
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      for (let i = 0; i < 6; i++) {
        const y = 120 + i * 76;
        const xStart = (progress * 1.2 - 0.15) * WIDTH + (i % 2) * 90;
        ctx.beginPath();
        ctx.moveTo(xStart - 190, y);
        ctx.lineTo(xStart + 30, y);
        ctx.stroke();
      }
    }

    if (gameState.gustWaveAlpha > 0) {
      ctx.fillStyle = `rgba(168, 255, 212, ${gameState.gustWaveAlpha * 0.22})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }
    ctx.restore();
  }

  function render() {
    ctx.save();
    if (gameState.shakeTimer > 0) {
      const mag = PREDATORS.shakeIntensity * (gameState.shakeTimer / PREDATORS.shakeDuration);
      ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
    }

    drawLayeredJungle();
    drawStoneWalkway();
    drawPatrollingSentry();
    drawGlowingVines();
    drawPredatorEyes();
    drawFlywheelGauge();
    drawParticlesAndPopups();
    drawLeafMotesAndWind();
    drawSpores();
    drawConfetti();

    if (gameState.redFlashAlpha > 0) {
      ctx.fillStyle = `rgba(255, 62, 82, ${gameState.redFlashAlpha})`;
      ctx.fillRect(-20, -20, WIDTH + 40, HEIGHT + 40);
    }
    ctx.restore();
  }

  // Event wiring
  document.getElementById("btnPlay").addEventListener("click", () => startLevel(1));
  document.getElementById("btnNextLevel").addEventListener("click", () => startLevel(gameState.level + 1));
  document.getElementById("btnWinRestart").addEventListener("click", startGame);
  document.getElementById("btnLoseRestart").addEventListener("click", startGame);
  document.getElementById("btnRestartHud").addEventListener("click", startGame);
  document.getElementById("btnCool").addEventListener("click", () => coolFlywheel(-1));
  btnMute.addEventListener("click", toggleMute);
  canvas.addEventListener("click", (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * WIDTH;
    const y = ((e.clientY - rect.top) / rect.height) * HEIGHT;
    const hitIdx = gameState.gauges.findIndex((g) => Math.hypot(x - g.x, y - g.y) <= g.r + 24);
    coolFlywheel(hitIdx);
  });

  window.addEventListener("keydown", (e) => {
    gameState.input.keys[e.code] = true;
    if (e.code === "KeyR") {
      e.preventDefault();
      startGame();
      return;
    }
    if (e.repeat) return;
    if (e.code === "Digit1") {
      e.preventDefault();
      coolFlywheel(0);
    } else if (e.code === "Digit2") {
      e.preventDefault();
      coolFlywheel(1);
    } else if (e.code === "Digit3") {
      e.preventDefault();
      coolFlywheel(2);
    } else if (e.code === "Digit4" || e.code === "Space") {
      e.preventDefault();
      coolFlywheel(-1);
    }
  });

  window.addEventListener("keyup", (e) => {
    gameState.input.keys[e.code] = false;
  });

  let lastTime = performance.now();
  function loop(now) {
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0), MAX_DT);

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  gameState.gauges = buildGaugesForLevel(1);
  syncOverlays();
  syncHud();
  requestAnimationFrame(loop);
})();
