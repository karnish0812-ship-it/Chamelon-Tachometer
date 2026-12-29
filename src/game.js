(() => {
  "use strict";

  const CFG = window.GAME_CONFIG;
  const { WIDTH, HEIGHT, MAX_DT, MODES, COLORS } = CFG;

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const hudBar = document.getElementById("hudBar");
  const hudLevel = document.getElementById("hudLevel");
  const hudScore = document.getElementById("hudScore");
  const hudRpm = document.getElementById("hudRpm");
  const hudTime = document.getElementById("hudTime");

  const winScore = document.getElementById("winScore");
  const winTime = document.getElementById("winTime");
  const loseScore = document.getElementById("loseScore");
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
    elapsed: 0,
    rpm: CFG.TACHOMETER.idleRpm,
    targetRpm: CFG.TACHOMETER.idleRpm,
    chameleonHue: 152,
    levels: CFG.LEVELS.map((lvl) => ({ ...lvl, hazards: [...lvl.hazards] })),
    hazards: [],
    player: {
      x: WIDTH * 0.5,
      y: HEIGHT * 0.58,
      radius: 26,
      vx: 0,
      vy: 0,
    },
    input: {
      keys: Object.create(null),
    },
    setMode,
    restart: startGame,
  };
  window.gameState = gameState;

  // Atmospheric glowing vines (procedural bezier curves)
  const vines = [
    { x: 110, depth: 0.9, sway: 22, speed: 0.85, length: 470, nodes: 5, hue: 148 },
    { x: 240, depth: 0.55, sway: 16, speed: 0.62, length: 340, nodes: 4, hue: 132 },
    { x: 430, depth: 0.4, sway: 12, speed: 0.5, length: 240, nodes: 3, hue: 158 },
    { x: 860, depth: 0.45, sway: 14, speed: 0.58, length: 265, nodes: 3, hue: 142 },
    { x: 1045, depth: 0.65, sway: 18, speed: 0.72, length: 390, nodes: 4, hue: 122 },
    { x: 1185, depth: 0.95, sway: 24, speed: 0.9, length: 520, nodes: 5, hue: 150 },
  ];

  // Floating emerald spores / fireflies
  const spores = Array.from({ length: 38 }, (_, i) => ({
    x: (i * 197) % WIDTH,
    y: (i * 131) % HEIGHT,
    r: 1.5 + (i % 4) * 0.8,
    speedY: 10 + (i % 5) * 6,
    drift: 0.4 + (i % 3) * 0.35,
    phase: i * 0.7,
    alpha: 0.25 + (i % 4) * 0.16,
  }));

  function syncOverlays() {
    Object.entries(overlays).forEach(([mode, el]) => {
      el.classList.toggle("overlay--active", gameState.mode === mode);
    });
    hudBar.classList.toggle("is-visible", gameState.mode === MODES.PLAY);
  }

  function syncHud() {
    hudLevel.textContent = String(gameState.level);
    hudScore.textContent = String(Math.floor(gameState.score));
    hudRpm.textContent = String(Math.round(gameState.rpm));
    hudTime.textContent = `${gameState.time.toFixed(1)}s`;

    winScore.textContent = String(Math.floor(gameState.score));
    winTime.textContent = `${gameState.time.toFixed(1)}s`;
    loseScore.textContent = String(Math.floor(gameState.score));
    loseTime.textContent = `${gameState.time.toFixed(1)}s`;
  }

  function setMode(nextMode) {
    if (!MODES[nextMode]) return;
    gameState.mode = nextMode;
    syncOverlays();
    syncHud();
  }

  function startGame() {
    gameState.level = 1;
    gameState.score = 0;
    gameState.time = 0;
    gameState.rpm = CFG.TACHOMETER.idleRpm;
    gameState.targetRpm = CFG.TACHOMETER.idleRpm;
    gameState.hazards = [];
    setMode(MODES.PLAY);
  }

  function update(dt) {
    gameState.elapsed += dt;

    // Drift emerald spores continuously across all modes
    for (const s of spores) {
      s.y -= s.speedY * dt;
      s.x += Math.sin(gameState.elapsed * s.drift + s.phase) * 14 * dt;
      if (s.y < -12) {
        s.y = HEIGHT + 12;
        s.x = (s.x + 173 + WIDTH) % WIDTH;
      }
    }

    if (gameState.mode === MODES.PLAY) {
      gameState.time += dt;
      // Gentle living idle RPM pulse until later phases wire full tachometer controls
      gameState.targetRpm =
        CFG.TACHOMETER.idleRpm + Math.sin(gameState.elapsed * 2.1) * 420 + 420;
      gameState.rpm += (gameState.targetRpm - gameState.rpm) * Math.min(1, dt * 6);
    } else {
      const menuPulse =
        CFG.TACHOMETER.idleRpm + Math.sin(gameState.elapsed * 1.1) * 600 + 800;
      gameState.rpm += (menuPulse - gameState.rpm) * Math.min(1, dt * 3);
    }

    syncHud();
  }

  function drawBackground() {
    const grad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    grad.addColorStop(0, COLORS.bgTop);
    grad.addColorStop(0.55, COLORS.bgMid);
    grad.addColorStop(1, COLORS.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Subtle emerald canopy light shafts
    const glow = ctx.createRadialGradient(WIDTH * 0.5, HEIGHT * 0.12, 40, WIDTH * 0.5, HEIGHT * 0.35, 620);
    glow.addColorStop(0, "rgba(41, 242, 154, 0.16)");
    glow.addColorStop(0.5, "rgba(18, 92, 62, 0.08)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Distant jungle silhouette mounds
    ctx.fillStyle = COLORS.canopyDark;
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT);
    ctx.quadraticCurveTo(220, HEIGHT - 150, 480, HEIGHT - 95);
    ctx.quadraticCurveTo(740, HEIGHT - 40, 1020, HEIGHT - 140);
    ctx.quadraticCurveTo(1180, HEIGHT - 190, WIDTH, HEIGHT - 110);
    ctx.lineTo(WIDTH, HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Closer foliage ridge
    ctx.fillStyle = COLORS.canopyMid;
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT);
    ctx.quadraticCurveTo(180, HEIGHT - 90, 390, HEIGHT - 55);
    ctx.quadraticCurveTo(640, HEIGHT - 18, 910, HEIGHT - 85);
    ctx.quadraticCurveTo(1120, HEIGHT - 120, WIDTH, HEIGHT - 60);
    ctx.lineTo(WIDTH, HEIGHT);
    ctx.closePath();
    ctx.fill();
  }

  function drawGlowingVines() {
    const t = gameState.elapsed;
    ctx.save();
    ctx.lineCap = "round";

    for (const v of vines) {
      const sway1 = Math.sin(t * v.speed + v.x * 0.01) * v.sway;
      const sway2 = Math.cos(t * (v.speed * 0.8) + v.x * 0.02) * (v.sway * 1.15);

      const cp1x = v.x + sway1;
      const cp1y = v.length * 0.35;
      const cp2x = v.x - sway2 * 0.7;
      const cp2y = v.length * 0.72;
      const endX = v.x + sway2;
      const endY = v.length;

      // Outer glow pass
      ctx.shadowColor = `hsla(${v.hue}, 92%, 62%, ${0.75 * v.depth})`;
      ctx.shadowBlur = 18 * v.depth;
      ctx.strokeStyle = `hsla(${v.hue}, 88%, 56%, ${0.28 + 0.35 * v.depth})`;
      ctx.lineWidth = 4 + 4 * v.depth;
      ctx.beginPath();
      ctx.moveTo(v.x, -10);
      ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, endX, endY);
      ctx.stroke();

      // Inner bright core
      ctx.shadowBlur = 6;
      ctx.strokeStyle = `hsla(${v.hue}, 100%, 74%, ${0.45 + 0.45 * v.depth})`;
      ctx.lineWidth = 1.6 + 1.5 * v.depth;
      ctx.beginPath();
      ctx.moveTo(v.x, -10);
      ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, endX, endY);
      ctx.stroke();

      // Glowing bud nodes along the vine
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
        const pulse = 0.75 + Math.sin(t * 2.4 + i * 1.4 + v.x) * 0.25;

        ctx.fillStyle = `hsla(${v.hue + 14}, 100%, 78%, ${0.65 * v.depth * pulse})`;
        ctx.beginPath();
        ctx.arc(bx, by, (2.6 + 2.2 * v.depth) * pulse, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawSpores() {
    ctx.save();
    for (const s of spores) {
      const flicker = 0.6 + Math.sin(gameState.elapsed * 2.8 + s.phase) * 0.4;
      ctx.fillStyle = `rgba(168, 255, 212, ${s.alpha * flicker})`;
      ctx.shadowColor = "rgba(41, 242, 154, 0.7)";
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawTachometerPreview() {
    const cx = WIDTH * 0.5;
    const cy = HEIGHT * 0.58;
    const radius = 152;
    const startAngle = Math.PI * 0.78;
    const endAngle = Math.PI * 2.22;
    const ratio = Math.max(
      0,
      Math.min(1, (gameState.rpm - CFG.TACHOMETER.minRpm) / CFG.TACHOMETER.maxRpm)
    );
    const valueAngle = startAngle + (endAngle - startAngle) * ratio;

    ctx.save();

    // Soft glass ring backdrop
    ctx.fillStyle = "rgba(3, 18, 12, 0.52)";
    ctx.strokeStyle = "rgba(41, 242, 154, 0.24)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Track arc
    ctx.lineWidth = 18;
    ctx.lineCap = "round";
    ctx.strokeStyle = COLORS.dialTrack;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, endAngle);
    ctx.stroke();

    // Active RPM arc
    ctx.shadowColor = COLORS.dialAccent;
    ctx.shadowBlur = 20;
    ctx.strokeStyle =
      gameState.rpm >= CFG.TACHOMETER.redlineRpm ? COLORS.dialDanger : COLORS.dialAccent;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, valueAngle);
    ctx.stroke();

    // Needle
    ctx.shadowBlur = 12;
    ctx.strokeStyle = COLORS.textMain;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(
      cx + Math.cos(valueAngle) * (radius - 24),
      cy + Math.sin(valueAngle) * (radius - 24)
    );
    ctx.stroke();

    // Center hub
    ctx.fillStyle = COLORS.dialAccent;
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fill();

    // Minimal digital readout
    ctx.shadowBlur = 0;
    ctx.textAlign = "center";
    ctx.fillStyle = COLORS.textMain;
    ctx.font = "800 40px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(`${Math.round(gameState.rpm)}`, cx, cy + 72);

    ctx.fillStyle = COLORS.textMuted;
    ctx.font = "700 13px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("RPM", cx, cy + 94);

    ctx.restore();
  }

  function render() {
    drawBackground();
    drawGlowingVines();
    drawTachometerPreview();
    drawSpores();
  }

  // Event wiring
  document.getElementById("btnPlay").addEventListener("click", startGame);
  document.getElementById("btnWinRestart").addEventListener("click", startGame);
  document.getElementById("btnLoseRestart").addEventListener("click", startGame);
  document.getElementById("btnRestartHud").addEventListener("click", startGame);

  window.addEventListener("keydown", (e) => {
    gameState.input.keys[e.code] = true;
    if (e.code === "KeyR") {
      e.preventDefault();
      startGame();
    }
  });

  window.addEventListener("keyup", (e) => {
    gameState.input.keys[e.code] = false;
  });

  // Main fixed-clamped loop (dt <= 0.05s)
  let lastTime = performance.now();
  function loop(now) {
    const rawDt = (now - lastTime) / 1000;
    lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0), MAX_DT);

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  syncOverlays();
  syncHud();
  requestAnimationFrame(loop);
})();
