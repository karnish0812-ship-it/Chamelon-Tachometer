(() => {
  "use strict";

  const CFG = window.GAME_CONFIG;
  const { WIDTH, HEIGHT, MAX_DT, MODES, COLORS, TACHOMETER } = CFG;

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const hudBar = document.getElementById("hudBar");
  const controlBar = document.getElementById("controlBar");
  const hudLevel = document.getElementById("hudLevel");
  const hudTime = document.getElementById("hudTime");
  const hudNoise = document.getElementById("hudNoise");
  const noiseFill = document.getElementById("noiseFill");

  const winLevel = document.getElementById("winLevel");
  const winTime = document.getElementById("winTime");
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
    elapsed: 0,
    rpm: TACHOMETER.idleRpm,
    displayRpm: TACHOMETER.idleRpm,
    noise: 14,
    flywheelAngle: 0,
    coolPulses: [],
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
    coolFlywheel,
  };
  window.gameState = gameState;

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

  function syncHud() {
    const noisePct = Math.round(gameState.noise);
    hudLevel.textContent = String(gameState.level);
    hudTime.textContent = `${gameState.time.toFixed(1)}s`;
    hudNoise.textContent = `${noisePct}%`;
    noiseFill.style.width = `${Math.max(4, Math.min(100, noisePct))}%`;
    noiseFill.style.backgroundColor =
      noisePct >= 80 ? COLORS.zoneRed : noisePct >= 55 ? COLORS.zoneAmber : COLORS.zoneGreen;

    winLevel.textContent = String(gameState.level);
    winTime.textContent = `${gameState.time.toFixed(1)}s`;
    loseNoise.textContent = `${noisePct}%`;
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
    gameState.rpm = TACHOMETER.idleRpm;
    gameState.displayRpm = TACHOMETER.idleRpm;
    gameState.noise = 14;
    gameState.coolPulses = [];
    gameState.hazards = [];
    setMode(MODES.PLAY);
  }

  function coolFlywheel() {
    if (gameState.mode !== MODES.PLAY) return;
    gameState.rpm = Math.max(TACHOMETER.minRpm, gameState.rpm - TACHOMETER.coolAmount);
    gameState.coolPulses.push({
      radius: 158,
      maxRadius: 268,
      alpha: 0.72,
    });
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

    if (gameState.mode === MODES.PLAY) {
      gameState.time += dt;
      // Gentle climb so player can test cooling immediately
      gameState.rpm = Math.min(TACHOMETER.maxRpm, gameState.rpm + TACHOMETER.riseRate * dt);
      const targetNoise = Math.max(8, Math.min(100, gameState.rpm * 0.92 + 6));
      gameState.noise += (targetNoise - gameState.noise) * Math.min(1, dt * 4);
    } else {
      // Calm animated showcase needle in MENU / WIN / LOSE
      const showcaseRpm = 42 + Math.sin(gameState.elapsed * 0.9) * 28;
      gameState.rpm = Math.max(TACHOMETER.minRpm, Math.min(TACHOMETER.maxRpm, showcaseRpm));
      gameState.noise = Math.round(gameState.rpm * 0.75 + 10);
    }

    // Smooth damped needle interpolation
    const ease = 1 - Math.exp(-TACHOMETER.needleSmooth * dt);
    gameState.displayRpm += (gameState.rpm - gameState.displayRpm) * ease;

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

    syncHud();
  }

  function drawLayeredJungle() {
    // Sky / deep canopy gradient
    const grad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    grad.addColorStop(0, COLORS.bgTop);
    grad.addColorStop(0.55, COLORS.bgMid);
    grad.addColorStop(1, COLORS.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Subtle sunlit mist shaft behind the central gauge
    const mist = ctx.createRadialGradient(WIDTH * 0.5, HEIGHT * 0.42, 30, WIDTH * 0.5, HEIGHT * 0.46, 520);
    mist.addColorStop(0, "rgba(41, 242, 154, 0.17)");
    mist.addColorStop(0.45, "rgba(16, 86, 58, 0.1)");
    mist.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = mist;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Layer 1: Far misty silhouettes & trunks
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

    // Layer 2: Distant foliage horizon
    ctx.fillStyle = COLORS.canopyFar;
    ctx.beginPath();
    ctx.moveTo(0, HEIGHT);
    ctx.quadraticCurveTo(210, HEIGHT - 210, 460, HEIGHT - 150);
    ctx.quadraticCurveTo(640, HEIGHT - 110, 820, HEIGHT - 155);
    ctx.quadraticCurveTo(1070, HEIGHT - 220, WIDTH, HEIGHT - 140);
    ctx.lineTo(WIDTH, HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Layer 3: Mid-ground foliage banks flanking the walkway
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
    const topY = HEIGHT * 0.58;
    const topHalf = 112;
    const botHalf = 310;

    ctx.save();

    // Grounded soft shadow beneath walkway edges
    ctx.fillStyle = "rgba(0, 0, 0, 0.38)";
    ctx.beginPath();
    ctx.moveTo(cx - topHalf - 12, topY);
    ctx.lineTo(cx + topHalf + 12, topY);
    ctx.lineTo(cx + botHalf + 24, HEIGHT);
    ctx.lineTo(cx - botHalf - 24, HEIGHT);
    ctx.closePath();
    ctx.fill();

    // Main stone perspective slab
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

    // Subtle glowing stone border edges
    ctx.strokeStyle = COLORS.stoneHighlight;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx - topHalf, topY);
    ctx.lineTo(cx - botHalf, HEIGHT);
    ctx.moveTo(cx + topHalf, topY);
    ctx.lineTo(cx + botHalf, HEIGHT);
    ctx.stroke();

    // Horizontal stone slab seams (perspective-spaced)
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

      // Alternating center joint
      const offset = i % 2 === 0 ? 0 : half * 0.28;
      ctx.beginPath();
      ctx.moveTo(cx - offset, y);
      ctx.lineTo(cx - offset * 1.12, y + (HEIGHT - topY) * 0.14);
      ctx.stroke();
    }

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

  function drawFlywheelGauge() {
    const cx = WIDTH * 0.5;
    const cy = HEIGHT * 0.47; // Generous clearance from top HUD and bottom control badge
    const radius = 148;
    const startAngle = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    const endAngle = startAngle + sweep;

    const rpmToAngle = (rpm) => {
      const clamped = Math.max(TACHOMETER.minRpm, Math.min(TACHOMETER.maxRpm, rpm));
      return startAngle + (clamped / TACHOMETER.maxRpm) * sweep;
    };

    const greenEndAngle = rpmToAngle(TACHOMETER.greenEnd);
    const amberEndAngle = rpmToAngle(TACHOMETER.amberEnd);
    const needleAngle = rpmToAngle(gameState.displayRpm);
    const zoneColor = getZoneColor(gameState.displayRpm);

    ctx.save();

    // Soft ring pulses emitted on cool (-25 RPM)
    for (const p of gameState.coolPulses) {
      ctx.strokeStyle = `rgba(111, 247, 190, ${Math.max(0, p.alpha)})`;
      ctx.lineWidth = 4;
      ctx.shadowColor = COLORS.zoneGreen;
      ctx.shadowBlur = 16;
      ctx.beginPath();
      ctx.arc(cx, cy, p.radius, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Outer rotating flywheel rim with subtle spokes/teeth
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(gameState.flywheelAngle);
    ctx.strokeStyle = "rgba(41, 242, 154, 0.16)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, radius + 34, 0, Math.PI * 2);
    ctx.stroke();

    const notches = 12;
    for (let i = 0; i < notches; i++) {
      const a = (i / notches) * Math.PI * 2;
      ctx.strokeStyle = i % 3 === 0 ? "rgba(111, 247, 190, 0.34)" : "rgba(41, 242, 154, 0.18)";
      ctx.lineWidth = i % 3 === 0 ? 5 : 3;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (radius + 26), Math.sin(a) * (radius + 26));
      ctx.lineTo(Math.cos(a) * (radius + 42), Math.sin(a) * (radius + 42));
      ctx.stroke();
    }
    ctx.restore();

    // Gauge housing backdrop
    ctx.shadowBlur = 0;
    ctx.fillStyle = "rgba(3, 18, 12, 0.84)";
    ctx.strokeStyle = "rgba(41, 242, 154, 0.32)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Background track
    ctx.lineWidth = 18;
    ctx.lineCap = "round";
    ctx.strokeStyle = COLORS.dialTrack;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, endAngle);
    ctx.stroke();

    // Green / Amber / Red zone arcs
    ctx.lineCap = "butt";
    ctx.lineWidth = 18;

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

    // Subtle crisp ticks at 0, 20, 40, 60, 80, 100
    for (let rpm = 0; rpm <= 100; rpm += 20) {
      const a = rpmToAngle(rpm);
      ctx.strokeStyle = "rgba(234, 255, 245, 0.65)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * (radius - 17), cy + Math.sin(a) * (radius - 17));
      ctx.lineTo(cx + Math.cos(a) * (radius + 11), cy + Math.sin(a) * (radius + 11));
      ctx.stroke();

      ctx.fillStyle = "rgba(234, 255, 245, 0.78)";
      ctx.font = "700 13px 'Segoe UI', system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        String(rpm),
        cx + Math.cos(a) * (radius - 34),
        cy + Math.sin(a) * (radius - 34)
      );
    }

    // Active glow arc up to current needle
    ctx.lineCap = "round";
    ctx.lineWidth = 6;
    ctx.shadowColor = zoneColor;
    ctx.shadowBlur = 16;
    ctx.strokeStyle = zoneColor;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, startAngle, needleAngle);
    ctx.stroke();

    // Smooth needle
    ctx.shadowColor = zoneColor;
    ctx.shadowBlur = 14;
    ctx.strokeStyle = COLORS.textMain;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx - Math.cos(needleAngle) * 18, cy - Math.sin(needleAngle) * 18);
    ctx.lineTo(cx + Math.cos(needleAngle) * (radius - 26), cy + Math.sin(needleAngle) * (radius - 26));
    ctx.stroke();

    // Center hub
    ctx.fillStyle = zoneColor;
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#03150e";
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.fill();

    // Digital readout cleanly placed below the hub
    ctx.shadowBlur = 0;
    ctx.textAlign = "center";
    ctx.fillStyle = COLORS.textMain;
    ctx.font = "800 44px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText(`${Math.round(gameState.displayRpm)}`, cx, cy + 72);

    ctx.fillStyle = zoneColor;
    ctx.font = "800 13px 'Segoe UI', system-ui, sans-serif";
    ctx.fillText("RPM", cx, cy + 100);

    ctx.restore();
  }

  function render() {
    drawLayeredJungle();
    drawStoneWalkway();
    drawGlowingVines();
    drawFlywheelGauge();
    drawSpores();
  }

  // Event wiring
  document.getElementById("btnPlay").addEventListener("click", startGame);
  document.getElementById("btnWinRestart").addEventListener("click", startGame);
  document.getElementById("btnLoseRestart").addEventListener("click", startGame);
  document.getElementById("btnRestartHud").addEventListener("click", startGame);
  document.getElementById("btnCool").addEventListener("click", coolFlywheel);
  canvas.addEventListener("click", coolFlywheel);

  window.addEventListener("keydown", (e) => {
    gameState.input.keys[e.code] = true;
    if (e.code === "KeyR") {
      e.preventDefault();
      startGame();
      return;
    }
    if ((e.code === "Space" || e.code === "Digit1") && !e.repeat) {
      e.preventDefault();
      coolFlywheel();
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
