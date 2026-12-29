(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const hudScore = document.getElementById("hud-score");
  const hudLives = document.getElementById("hud-lives");
  const hudState = document.getElementById("hud-state");
  const hudLevel = document.getElementById("hud-level");
  const hudOrbs = document.getElementById("hud-orbs");
  const hudSwitch = document.getElementById("hud-switch");
  const hudTime = document.getElementById("hud-time");
  const hudRealm = document.getElementById("hud-realm");
  const muteBtn = document.getElementById("mute-btn");

  const WIDTH = 960;
  const HEIGHT = 540;

  // --- Responsive High-DPI Rendering Context ---
  function resizeCanvas() {
    const wrap = canvas.parentElement;
    if (!wrap) return;

    const rect = wrap.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Fit 16:9 logical world inside the available container
    const scale = Math.min(rect.width / WIDTH, rect.height / HEIGHT);
    const displayW = Math.floor(WIDTH * scale);
    const displayH = Math.floor(HEIGHT * scale);

    canvas.style.width = `${displayW}px`;
    canvas.style.height = `${displayH}px`;

    canvas.width = Math.max(1, Math.floor(displayW * dpr));
    canvas.height = Math.max(1, Math.floor(displayH * dpr));

    // Map logical 960x540 coordinates to the scaled backing store
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
  }

  window.addEventListener("resize", resizeCanvas);
  if (typeof ResizeObserver !== "undefined" && canvas.parentElement) {
    new ResizeObserver(resizeCanvas).observe(canvas.parentElement);
  }
  resizeCanvas();

  // --- Web Audio Synthesizer ---
  let audioCtx = null;
  let muted = false;

  function ensureAudio() {
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) audioCtx = new AudioContext();
    }
    if (audioCtx && audioCtx.state === "suspended") {
      audioCtx.resume();
    }
  }

  function playTone(freq, duration, type = "sine", volume = 0.12, slideTo = null) {
    if (muted) return;
    ensureAudio();
    if (!audioCtx) return;

    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  const sfx = {
    jump: () => playTone(260, 0.14, "triangle", 0.14, 480),
    switchLight: () => playTone(420, 0.16, "sine", 0.12, 680),
    switchShadow: () => playTone(320, 0.18, "sawtooth", 0.08, 170),
    orb: () => {
      playTone(580, 0.1, "sine", 0.12, 880);
      setTimeout(() => playTone(880, 0.14, "sine", 0.1, 1180), 60);
    },
    death: () => playTone(190, 0.28, "sawtooth", 0.14, 55),
    blocked: () => {
      playTone(140, 0.08, "square", 0.08, 110);
      setTimeout(() => playTone(110, 0.1, "square", 0.08, 90), 85);
    },
    win: () => {
      playTone(440, 0.12, "triangle", 0.12, 554);
      setTimeout(() => playTone(554, 0.12, "triangle", 0.12, 659), 90);
      setTimeout(() => playTone(659, 0.25, "triangle", 0.14, 880), 180);
    },
  };

  // --- Procedural Dark-Ambient Background Music ---
  let bgmStarted = false;
  let bgmStep = 0;
  const lightNotes = [220, 261.63, 329.63, 392, 329.63, 261.63];
  const shadowNotes = [196, 233.08, 293.66, 349.23, 293.66, 233.08];

  function startBGM() {
    if (bgmStarted) return;
    bgmStarted = true;
    setInterval(() => {
      if (muted || gameState !== "playing") return;
      const scale = realm === "light" ? lightNotes : shadowNotes;
      const freq = scale[bgmStep % scale.length];
      playTone(freq, 0.42, "sine", 0.035);
      bgmStep++;
    }, 450);
  }

  muteBtn.addEventListener("click", () => {
    muted = !muted;
    muteBtn.textContent = muted ? "🔇" : "🔊";
  });

  // --- Levels ---
  // realm: "both" | "light" | "shadow"
  const LEVELS = [
    {
      name: "1. Dual Awakening",
      hint: "Press SPACE or SHIFT to switch between Light and Shadow.",
      start: { x: 60, y: 420 },
      portal: { x: 870, y: 410 },
      platforms: [
        { x: 0, y: 480, w: 260, h: 60, realm: "both" },
        { x: 310, y: 420, w: 140, h: 22, realm: "light" },
        { x: 500, y: 360, w: 140, h: 22, realm: "shadow" },
        { x: 700, y: 480, w: 260, h: 60, realm: "both" },
      ],
      hazards: [],
      orbs: [
        { x: 380, y: 380, realm: "light" },
        { x: 570, y: 320, realm: "shadow" },
      ],
    },
    {
      name: "2. Mind the Gap",
      hint: "Collect all orbs to unlock the exit portal.",
      start: { x: 55, y: 420 },
      portal: { x: 875, y: 150 },
      platforms: [
        { x: 0, y: 480, w: 210, h: 60, realm: "both" },
        { x: 260, y: 420, w: 130, h: 20, realm: "shadow" },
        { x: 440, y: 350, w: 130, h: 20, realm: "light" },
        { x: 620, y: 280, w: 130, h: 20, realm: "shadow" },
        { x: 790, y: 220, w: 170, h: 24, realm: "both" },
      ],
      hazards: [
        { x: 295, y: 404, w: 60, h: 16, realm: "light" },
        { x: 480, y: 310, w: 24, h: 24, realm: "both", type: "saw", moveX: 45, moveSpeed: 0.003 },
      ],
      orbs: [
        { x: 325, y: 375, realm: "shadow" },
        { x: 505, y: 305, realm: "light" },
        { x: 685, y: 235, realm: "shadow" },
      ],
    },
    {
      name: "3. Phase Shift",
      hint: "Switch mid-air to land on platforms of the other realm!",
      start: { x: 60, y: 420 },
      portal: { x: 870, y: 410 },
      platforms: [
        { x: 0, y: 480, w: 170, h: 60, realm: "both" },
        { x: 230, y: 440, w: 110, h: 20, realm: "light" },
        { x: 390, y: 380, w: 110, h: 20, realm: "shadow", moveX: 45, moveSpeed: 0.0022 },
        { x: 550, y: 320, w: 110, h: 20, realm: "light", crumble: true },
        { x: 710, y: 390, w: 100, h: 20, realm: "shadow" },
        { x: 810, y: 480, w: 150, h: 60, realm: "both" },
      ],
      hazards: [
        { x: 255, y: 424, w: 60, h: 16, realm: "shadow" },
        { x: 575, y: 304, w: 60, h: 16, realm: "shadow" },
        { x: 440, y: 320, w: 24, h: 24, realm: "both", type: "saw", moveY: 36, moveSpeed: 0.0035 },
      ],
      orbs: [
        { x: 285, y: 395, realm: "light" },
        { x: 445, y: 335, realm: "shadow" },
        { x: 605, y: 275, realm: "light" },
      ],
    },
    {
      name: "4. Twin Towers",
      hint: "Ascend the alternating tower, then drop to the portal.",
      start: { x: 60, y: 420 },
      portal: { x: 860, y: 410 },
      platforms: [
        { x: 0, y: 480, w: 180, h: 60, realm: "both" },
        { x: 210, y: 410, w: 120, h: 20, realm: "light", bounce: true },
        { x: 90, y: 330, w: 120, h: 20, realm: "shadow" },
        { x: 230, y: 250, w: 120, h: 20, realm: "light", crumble: true },
        { x: 410, y: 200, w: 160, h: 20, realm: "both", moveY: 28, moveSpeed: 0.002 },
        { x: 620, y: 260, w: 120, h: 20, realm: "shadow" },
        { x: 780, y: 480, w: 180, h: 60, realm: "both" },
      ],
      hazards: [
        { x: 455, y: 184, w: 70, h: 16, realm: "light" },
        { x: 310, y: 340, w: 24, h: 24, realm: "shadow", type: "saw", moveX: 60, moveSpeed: 0.0032 },
      ],
      orbs: [
        { x: 150, y: 285, realm: "shadow" },
        { x: 290, y: 205, realm: "light" },
        { x: 680, y: 215, realm: "shadow" },
      ],
    },
    {
      name: "5. Eclipse Finale",
      hint: "Master both realms to escape the Eclipse.",
      start: { x: 50, y: 420 },
      portal: { x: 880, y: 120 },
      platforms: [
        { x: 0, y: 480, w: 150, h: 60, realm: "both" },
        { x: 190, y: 430, w: 100, h: 18, realm: "shadow" },
        { x: 340, y: 370, w: 100, h: 18, realm: "light", bounce: true },
        { x: 190, y: 290, w: 100, h: 18, realm: "shadow" },
        { x: 360, y: 220, w: 120, h: 18, realm: "light" },
        { x: 540, y: 260, w: 110, h: 18, realm: "shadow", moveX: 50, moveSpeed: 0.0025 },
        { x: 690, y: 200, w: 110, h: 18, realm: "light", crumble: true },
        { x: 820, y: 190, w: 140, h: 22, realm: "both" },
      ],
      hazards: [
        { x: 365, y: 354, w: 50, h: 16, realm: "shadow" },
        { x: 565, y: 244, w: 60, h: 16, realm: "light" },
        { x: 460, y: 290, w: 26, h: 26, realm: "both", type: "saw", moveY: 45, moveSpeed: 0.004 },
      ],
      orbs: [
        { x: 240, y: 245, realm: "shadow" },
        { x: 420, y: 175, realm: "light" },
        { x: 595, y: 210, realm: "shadow" },
        { x: 745, y: 155, realm: "light" },
      ],
    },
  ];

  // --- Game State ---
  let currentLevelIdx = 0;
  let deaths = 0;
  let score = 0;
  let bestScore = Number(localStorage.getItem("shadowSwitchBestScore") || 0);
  let lives = 3;
  let completedLevels = 0;
  let elapsedMs = 0;
  let lastFrameTime = null;
  let realm = "light"; // "light" | "shadow"
  let gameState = "start"; // "start" | "playing" | "paused" | "gameover" | "victory"
  let shakeTime = 0;
  let transitionAlpha = 0;

  const keys = {
    left: false,
    right: false,
    up: false,
  };

  const player = {
    // Position & Size
    x: 60,
    y: 420,
    w: 28,
    h: 36,
    // Speed & Physics Properties
    speed: 4.6,
    jumpForce: 11.4,
    gravity: 0.56,
    maxFallSpeed: 14,
    friction: 0.72,
    // Movement State
    vx: 0,
    vy: 0,
    facing: 1, // 1 = right, -1 = left
    onGround: false,
    airJumps: 1,
    coyoteTimer: 0,
    jumpBuffer: 0,
    dashCooldown: 0,
    dashTimer: 0,
    animTime: 0,
    scaleX: 1,
    scaleY: 1,
    trail: [],
  };

  const shadowChar = {
    // Position & Size
    x: 24,
    y: 420,
    w: 28,
    h: 36,
    // Speed & Movement Properties
    speed: 3.8,
    followDistance: 46,
    vx: 0,
    vy: 0,
    facing: 1,
    bobTime: 0,
  };
  let particles = [];
  let swapEffect = null; // { x1, y1, x2, y2, life }
  let swapAnim = null; // { active, progress, duration, pStartX, pStartY, sStartX, sStartY }
  let orbsState = [];
  const ambientMotes = Array.from({ length: 36 }, () => ({
    x: Math.random() * WIDTH,
    y: Math.random() * HEIGHT,
    r: 0.8 + Math.random() * 1.8,
    vx: (Math.random() - 0.5) * 0.25,
    vy: -0.15 - Math.random() * 0.35,
    alpha: 0.15 + Math.random() * 0.35,
  }));

  function loadLevel(idx) {
    currentLevelIdx = idx;
    const lvl = LEVELS[idx];
    realm = "light";
    player.x = lvl.start.x;
    player.y = lvl.start.y;
    player.vx = 0;
    player.vy = 0;
    player.onGround = false;
    player.airJumps = 1;
    player.coyoteTimer = 0;
    player.jumpBuffer = 0;
    player.dashCooldown = 0;
    player.dashTimer = 0;
    player.animTime = 0;
    player.scaleX = 1;
    player.scaleY = 1;
    player.trail = [];
    swapAnim = null;
    swapEffect = null;
    shadowChar.x = Math.max(8, lvl.start.x - shadowChar.followDistance);
    shadowChar.y = lvl.start.y;
    shadowChar.vx = 0;
    shadowChar.vy = 0;
    shadowChar.facing = 1;
    // Reset crumbling platforms
    for (const plat of lvl.platforms) {
      plat.crumbleTimer = 0;
      plat.respawnTimer = 0;
    }
    orbsState = lvl.orbs.map((o) => ({ ...o, collected: false }));
    particles = [];
    updateHUD();
  }

  function updateHUD() {
    const lvl = LEVELS[currentLevelIdx];
    const collected = orbsState.filter((o) => o.collected).length;
    if (hudScore) hudScore.textContent = String(score);
    if (hudLives) hudLives.textContent = "♥".repeat(Math.max(0, lives)) || "0";
    if (hudState) hudState.textContent = gameState.toUpperCase();
    hudLevel.textContent = `${currentLevelIdx + 1} / ${LEVELS.length}`;
    hudOrbs.textContent = `${collected} / ${orbsState.length}`;
    if (hudSwitch) {
      const switching = Boolean(swapAnim && swapAnim.active);
      hudSwitch.textContent = switching ? "ACTIVE" : "READY";
      hudSwitch.className = `value ${switching ? "realm-shadow" : "realm-light"}`;
    }
    hudRealm.textContent = realm.toUpperCase();
    hudRealm.className = `value ${realm === "light" ? "realm-light" : "realm-shadow"}`;
  }

  function spawnParticles(x, y, color, count = 14) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1 + Math.random() * 4;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        decay: 0.025 + Math.random() * 0.025,
        size: 2 + Math.random() * 3,
        color,
      });
    }
    if (particles.length > 150) {
      particles.splice(0, particles.length - 150);
    }
  }

  function switchRealm() {
    if (gameState !== "playing") return;

    if (lastFrameTime !== null) {
      elapsedMs += Math.min(50, time - lastFrameTime);
    }
    lastFrameTime = time;
    if (hudTime) hudTime.textContent = `${(elapsedMs / 1000).toFixed(1)}s`;

    // Smooth position-exchange animation
    if (swapAnim && swapAnim.active) {
      swapAnim.progress++;
      const t = Math.min(1, swapAnim.progress / swapAnim.duration);
      // Ease-in-out cubic
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      player.x = swapAnim.pStartX + (swapAnim.sStartX - swapAnim.pStartX) * ease;
      player.y = swapAnim.pStartY + (swapAnim.sStartY - swapAnim.pStartY) * ease;
      player.vx = 0;
      player.vy = 0;

      shadowChar.x = swapAnim.sStartX + (swapAnim.pStartX - swapAnim.sStartX) * ease;
      shadowChar.y = swapAnim.sStartY + (swapAnim.pStartY - swapAnim.sStartY) * ease;
      shadowChar.bobTime += 0.15;

      if (t >= 1) {
        swapAnim = null;
        updateHUD();
        spawnParticles(player.x + player.w / 2, player.y + player.h / 2, "#38bdf8", 10);
        spawnParticles(shadowChar.x + shadowChar.w / 2, shadowChar.y + shadowChar.h / 2, "#a855f7", 10);
      }
      return;
    }
    realm = realm === "light" ? "shadow" : "light";
    transitionAlpha = 0.45;
    if (realm === "light") {
      sfx.switchLight();
      spawnParticles(player.x + player.w / 2, player.y + player.h / 2, "#38bdf8", 12);
    } else {
      sfx.switchShadow();
      spawnParticles(player.x + player.w / 2, player.y + player.h / 2, "#c084fc", 12);
    }
    updateHUD();
  }

  function updateBestScore() {
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem("shadowSwitchBestScore", String(bestScore));
    }
  }

  function killPlayer() {
    deaths++;
    lives--;
    shakeTime = 14;
    sfx.death();
    spawnParticles(player.x + player.w / 2, player.y + player.h / 2, "#f43f5e", 22);
    if (lives <= 0) {
      updateBestScore();
      gameState = "gameover";
      updateHUD();
    } else {
      loadLevel(currentLevelIdx);
    }
  }

  function startNewRun() {
    startBGM();
    deaths = 0;
    score = 0;
    lives = 3;
    completedLevels = 0;
    elapsedMs = 0;
    lastFrameTime = null;
    gameState = "playing";
    loadLevel(0);
  }

  // --- Input ---
  window.addEventListener("keydown", (e) => {
    if (["ArrowLeft", "ArrowRight", "ArrowUp", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = true;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = true;
    if (e.code === "ArrowUp" || e.code === "KeyW") {
      if (!keys.up) player.jumpBuffer = 8;
      keys.up = true;
    }
    if ((e.code === "Space" || e.code === "ShiftLeft" || e.code === "ShiftRight") && !e.repeat) {
      if (gameState === "start" || gameState === "gameover" || gameState === "victory") {
        startNewRun();
      } else if (gameState === "playing") {
        switchRealm();
      }
    }
    if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat) {
      if (gameState === "playing") {
        gameState = "paused";
        lastFrameTime = null;
        updateHUD();
      } else if (gameState === "paused") {
        gameState = "playing";
        lastFrameTime = null;
        updateHUD();
      }
    }
    if (e.code === "KeyE" && !e.repeat) {
      if (gameState === "playing" && !swapAnim) {
        // Validate safe landing positions before switching
        const targetPX = Math.max(0, Math.min(WIDTH - player.w, shadowChar.x));
        const targetPY = Math.max(0, Math.min(HEIGHT - player.h, shadowChar.y));
        const targetSX = Math.max(0, Math.min(WIDTH - shadowChar.w, player.x));
        const targetSY = Math.max(0, Math.min(HEIGHT - shadowChar.h, player.y));

        if (
          !isSafePosition(targetPX, targetPY, player.w, player.h) ||
          !isSafePosition(targetSX, targetSY, shadowChar.w, shadowChar.h)
        ) {
          // Blocked: destination is inside a solid platform or hazard
          sfx.blocked();
          shakeTime = 6;
          spawnParticles(shadowChar.x + shadowChar.w / 2, shadowChar.y + shadowChar.h / 2, "#f43f5e", 10);
          return;
        }

        swapAnim = {
          active: true,
          progress: 0,
          duration: 16,
          pStartX: player.x,
          pStartY: player.y,
          sStartX: targetPX,
          sStartY: targetPY,
        };

        // Visual & audio feedback at start of swap
        sfx.switchLight();
        transitionAlpha = 0.22;
        spawnParticles(player.x + player.w / 2, player.y + player.h / 2, "#38bdf8", 14);
        spawnParticles(shadowChar.x + shadowChar.w / 2, shadowChar.y + shadowChar.h / 2, "#a855f7", 14);
        swapEffect = {
          x1: player.x + player.w / 2,
          y1: player.y + player.h / 2,
          x2: shadowChar.x + shadowChar.w / 2,
          y2: shadowChar.y + shadowChar.h / 2,
          life: 1,
        };
      }
    }
    if (e.code === "KeyF" && !e.repeat) {
      if (gameState === "playing" && player.dashCooldown <= 0) {
        player.dashTimer = 9;
        player.dashCooldown = 45;
        sfx.switchShadow();
        spawnParticles(player.x + player.w / 2, player.y + player.h / 2, "#38bdf8", 12);
      }
    }
    if (e.code === "KeyR" && !e.repeat) {
      if (gameState === "start") {
      ctx.save();
      ctx.fillStyle = "rgba(7, 9, 15, 0.78)";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.textAlign = "center";
      ctx.fillStyle = "#f8fafc";
      ctx.font = "700 44px 'Segoe UI', sans-serif";
      ctx.fillText("SHADOW SWITCH", WIDTH / 2, HEIGHT / 2 - 26);
      ctx.fillStyle = "#38bdf8";
      ctx.font = "500 18px 'Segoe UI', sans-serif";
      ctx.fillText("Press SPACE or Click to Start", WIDTH / 2, HEIGHT / 2 + 18);
      ctx.restore();
    } else if (gameState === "paused") {
      ctx.save();
      ctx.fillStyle = "rgba(7, 9, 15, 0.68)";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.textAlign = "center";
      ctx.fillStyle = "#f8fafc";
      ctx.font = "700 40px 'Segoe UI', sans-serif";
      ctx.fillText("PAUSED", WIDTH / 2, HEIGHT / 2 - 12);
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "500 16px 'Segoe UI', sans-serif";
      ctx.fillText(`Completed Levels: ${completedLevels} / ${LEVELS.length}  •  Press P to Resume`, WIDTH / 2, HEIGHT / 2 + 24);
      ctx.restore();
    } else if (gameState === "gameover") {
      ctx.save();
      ctx.fillStyle = "rgba(7, 9, 15, 0.82)";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.textAlign = "center";
      ctx.fillStyle = "#f43f5e";
      ctx.font = "700 44px 'Segoe UI', sans-serif";
      ctx.fillText("GAME OVER", WIDTH / 2, HEIGHT / 2 - 24);
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "500 18px 'Segoe UI', sans-serif";
      ctx.fillText(`Score: ${score}  •  Best: ${bestScore}  •  Levels: ${completedLevels} / ${LEVELS.length}`, WIDTH / 2, HEIGHT / 2 + 18);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "400 15px 'Segoe UI', sans-serif";
      ctx.fillText("Press SPACE, R, or Click to Retry", WIDTH / 2, HEIGHT / 2 + 48);
      ctx.restore();
    } else if (gameState === "victory") {
        deaths = 0;
        gameState = "playing";
        loadLevel(0);
      } else {
        loadLevel(currentLevelIdx);
      }
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") keys.left = false;
    if (e.code === "ArrowRight" || e.code === "KeyD") keys.right = false;
    if (e.code === "ArrowUp" || e.code === "KeyW") keys.up = false;
  });

  canvas.addEventListener("mousedown", () => {
    if (gameState === "start" || gameState === "gameover" || gameState === "victory") {
      startNewRun();
    } else if (gameState === "playing") {
      switchRealm();
    }
  });

  // --- Physics & Collision ---
  function isSolid(obj) {
    if (obj.respawnTimer && obj.respawnTimer > 0) return false;
    return obj.realm === "both" || obj.realm === realm;
  }

  function rectsOverlap(a, b) {
    return (
      a.x < b.x + b.w &&
      a.x + a.w > b.x &&
      a.y < b.y + b.h &&
      a.y + a.h > b.y
    );
  }

  function isSafePosition(x, y, w, h) {
    if (x < 0 || x + w > WIDTH || y < 0 || y + h > HEIGHT) return false;
    const box = { x, y, w, h };
    const lvl = LEVELS[currentLevelIdx];
    for (const plat of lvl.platforms) {
      if (isSolid(plat) && rectsOverlap(box, plat)) return false;
    }
    for (const haz of lvl.hazards) {
      if (isSolid(haz) && rectsOverlap(box, haz)) return false;
    }
    return true;
  }

  function resolveShadowCollisions(prevX, prevY) {
    const lvl = LEVELS[currentLevelIdx];
    shadowChar.x = Math.max(0, Math.min(WIDTH - shadowChar.w, shadowChar.x));
    shadowChar.y = Math.max(0, Math.min(HEIGHT - shadowChar.h, shadowChar.y));

    for (const plat of lvl.platforms) {
      if (!isSolid(plat)) continue;
      if (rectsOverlap(shadowChar, plat)) {
        // Push shadow out along the axis with smaller penetration
        const overlapX = Math.min(shadowChar.x + shadowChar.w - plat.x, plat.x + plat.w - shadowChar.x);
        const overlapY = Math.min(shadowChar.y + shadowChar.h - plat.y, plat.y + plat.h - shadowChar.y);
        if (overlapX < overlapY) {
          shadowChar.x = prevX < plat.x ? plat.x - shadowChar.w : plat.x + plat.w;
        } else {
          shadowChar.y = prevY < plat.y ? plat.y - shadowChar.h : plat.y + plat.h;
        }
      }
    }
  }

  function update(time) {
    if (shakeTime > 0) shakeTime--;
    if (transitionAlpha > 0) transitionAlpha = Math.max(0, transitionAlpha - 0.04);
    if (swapEffect) {
      swapEffect.life -= 0.07;
      if (swapEffect.life <= 0) swapEffect = null;
    }

    // Update ambient motes
    for (const m of ambientMotes) {
      m.x += m.vx;
      m.y += m.vy;
      if (m.y < -5) m.y = HEIGHT + 5;
      if (m.x < -5) m.x = WIDTH + 5;
      if (m.x > WIDTH + 5) m.x = -5;
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= p.decay;
      if (p.life <= 0) particles.splice(i, 1);
    }

    if (gameState !== "playing") return;

    if (lastFrameTime !== null) {
      elapsedMs += Math.min(50, time - lastFrameTime);
    }
    lastFrameTime = time;
    if (hudTime) hudTime.textContent = `${(elapsedMs / 1000).toFixed(1)}s`;

    // Smooth position-exchange animation
    if (swapAnim && swapAnim.active) {
      swapAnim.progress++;
      const t = Math.min(1, swapAnim.progress / swapAnim.duration);
      // Ease-in-out cubic
      const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

      player.x = swapAnim.pStartX + (swapAnim.sStartX - swapAnim.pStartX) * ease;
      player.y = swapAnim.pStartY + (swapAnim.sStartY - swapAnim.pStartY) * ease;
      player.vx = 0;
      player.vy = 0;

      shadowChar.x = swapAnim.sStartX + (swapAnim.pStartX - swapAnim.sStartX) * ease;
      shadowChar.y = swapAnim.sStartY + (swapAnim.pStartY - swapAnim.sStartY) * ease;
      shadowChar.bobTime += 0.15;

      if (t >= 1) {
        swapAnim = null;
        updateHUD();
        spawnParticles(player.x + player.w / 2, player.y + player.h / 2, "#38bdf8", 10);
        spawnParticles(shadowChar.x + shadowChar.w / 2, shadowChar.y + shadowChar.h / 2, "#a855f7", 10);
      }
      return;
    }

    const lvl = LEVELS[currentLevelIdx];

    // Update moving platforms
    for (const plat of lvl.platforms) {
      if (plat.baseX === undefined) plat.baseX = plat.x;
      if (plat.baseY === undefined) plat.baseY = plat.y;
      const prevX = plat.x;
      const prevY = plat.y;
      if (plat.moveX) {
        plat.x = plat.baseX + Math.sin(time * (plat.moveSpeed || 0.002)) * plat.moveX;
      }
      if (plat.moveY) {
        plat.y = plat.baseY + Math.sin(time * (plat.moveSpeed || 0.002)) * plat.moveY;
      }
      plat.dx = plat.x - prevX;
      plat.dy = plat.y - prevY;

      // Disappearing / crumbling platform timers
      if (plat.crumbleTimer > 0) {
        plat.crumbleTimer--;
        if (plat.crumbleTimer === 0) {
          plat.respawnTimer = 110;
          spawnParticles(plat.x + plat.w / 2, plat.y + plat.h / 2, "#f59e0b", 10);
        }
      } else if (plat.respawnTimer > 0) {
        plat.respawnTimer--;
      }
    }

    // Update moving hazards / obstacles
    for (const haz of lvl.hazards) {
      if (haz.baseX === undefined) haz.baseX = haz.x;
      if (haz.baseY === undefined) haz.baseY = haz.y;
      if (haz.moveX) {
        haz.x = haz.baseX + Math.sin(time * (haz.moveSpeed || 0.003)) * haz.moveX;
      }
      if (haz.moveY) {
        haz.y = haz.baseY + Math.sin(time * (haz.moveSpeed || 0.003)) * haz.moveY;
      }
    }

    // Dash timers
    if (player.dashCooldown > 0) player.dashCooldown--;
    if (player.dashTimer > 0) {
      player.dashTimer--;
      player.vx = player.facing * 10.5;
      player.vy = 0;
    } else if (keys.left && !keys.right) {
      player.vx = -player.speed;
      player.facing = -1;
    } else if (keys.right && !keys.left) {
      player.vx = player.speed;
      player.facing = 1;
    } else {
      player.vx *= player.friction;
      if (Math.abs(player.vx) < 0.1) player.vx = 0;
    }

    if (Math.abs(player.vx) > 0.4 && player.onGround) {
      player.animTime += 0.25;
    } else {
      player.animTime = 0;
    }

    // Coyote time & jump buffer
    if (player.onGround) {
      player.coyoteTimer = 7;
    } else if (player.coyoteTimer > 0) {
      player.coyoteTimer--;
    }

    if (player.jumpBuffer > 0) {
      player.jumpBuffer--;
    }

    if (player.jumpBuffer > 0 && (player.coyoteTimer > 0 || player.airJumps > 0)) {
      const isAirJump = player.coyoteTimer <= 0;
      if (isAirJump) player.airJumps--;
      player.vy = -player.jumpForce;
      player.onGround = false;
      player.coyoteTimer = 0;
      player.jumpBuffer = 0;
      player.scaleX = 0.78;
      player.scaleY = 1.24;
      sfx.jump();
      spawnParticles(player.x + player.w / 2, player.y + player.h, isAirJump ? "#38bdf8" : "#e2e8f0", 7);
    }

    // Gravity
    player.vy = Math.min(player.vy + player.gravity, player.maxFallSpeed);

    // Move X & resolve
    player.x += player.vx;
    if (player.x < 0) player.x = 0;
    if (player.x + player.w > WIDTH) player.x = WIDTH - player.w;

    for (const plat of lvl.platforms) {
      if (!isSolid(plat)) continue;
      if (rectsOverlap(player, plat)) {
        if (player.vx > 0) player.x = plat.x - player.w;
        else if (player.vx < 0) player.x = plat.x + plat.w;
        player.vx = 0;
      }
    }

    // Move Y & resolve (prevent moving above the top of the canvas)
    player.y += player.vy;
    if (player.y < 0) {
      player.y = 0;
      player.vy = 0;
    }
    player.onGround = false;

    for (const plat of lvl.platforms) {
      if (!isSolid(plat)) continue;
      if (rectsOverlap(player, plat)) {
        if (player.vy > 0) {
          player.y = plat.y - player.h;
          if (plat.bounce) {
            player.vy = -15.2;
            player.onGround = false;
            sfx.jump();
            spawnParticles(player.x + player.w / 2, plat.y, "#10b981", 12);
          } else {
            if (!player.onGround && player.vy > 3) {
              player.scaleX = 1.22;
              player.scaleY = 0.78;
            }
            player.vy = 0;
            player.onGround = true;
            player.airJumps = 1;
            if (plat.dx) player.x += plat.dx;
            if (plat.dy) player.y += plat.dy;
            if (plat.crumble && !plat.crumbleTimer && !plat.respawnTimer) {
              plat.crumbleTimer = 32;
            }
          }
        } else if (player.vy < 0) {
          player.y = plat.y + plat.h;
          player.vy = 0;
        }
      }
    }

    // Ease squash & stretch back to normal
    player.scaleX += (1 - player.scaleX) * 0.2;
    player.scaleY += (1 - player.scaleY) * 0.2;

    // Trail
    player.trail.push({ x: player.x, y: player.y, realm });
    if (player.trail.length > 8) player.trail.shift();

    // Update separate Shadow Character (follows behind player with smooth easing + own collision)
    const prevSX = shadowChar.x;
    const prevSY = shadowChar.y;
    const targetX = player.x - player.facing * shadowChar.followDistance;
    const targetY = player.y;
    shadowChar.vx = (targetX - shadowChar.x) * 0.1;
    shadowChar.vy = (targetY - shadowChar.y) * 0.1;
    shadowChar.x += shadowChar.vx;
    shadowChar.y += shadowChar.vy;
    shadowChar.facing = player.facing;
    shadowChar.bobTime += 0.08;
    resolveShadowCollisions(prevSX, prevSY);

    // Fall out of bounds
    if (player.y > HEIGHT + 40) {
      killPlayer();
      return;
    }

    // Hazards
    for (const haz of lvl.hazards) {
      if (!isSolid(haz)) continue;
      if (rectsOverlap(player, haz)) {
        killPlayer();
        return;
      }
    }

    // Orbs
    for (const orb of orbsState) {
      if (orb.collected) continue;
      if (orb.realm !== "both" && orb.realm !== realm) continue;
      const dx = player.x + player.w / 2 - orb.x;
      const dy = player.y + player.h / 2 - orb.y;
      if (Math.hypot(dx, dy) < 24) {
        orb.collected = true;
        score += 100;
        sfx.orb();
        spawnParticles(orb.x, orb.y, orb.realm === "light" ? "#38bdf8" : "#c084fc", 16);
        updateHUD();
      }
    }

    // Portal
    const allCollected = orbsState.every((o) => o.collected);
    if (allCollected) {
      const px = lvl.portal.x;
      const py = lvl.portal.y;
      const dx = player.x + player.w / 2 - px;
      const dy = player.y + player.h / 2 - py;
      if (Math.hypot(dx, dy) < 32) {
        score += 500;
        completedLevels = Math.max(completedLevels, currentLevelIdx + 1);
        sfx.win();
        if (currentLevelIdx + 1 < LEVELS.length) {
          loadLevel(currentLevelIdx + 1);
        } else {
          updateBestScore();
          gameState = "victory";
          updateHUD();
        }
      }
    }
  }

  // --- Rendering ---
  function drawBackground(time) {
    // Deep dark shadow-themed sky
    const grad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    if (realm === "light") {
      grad.addColorStop(0, "#091326");
      grad.addColorStop(0.55, "#0f223d");
      grad.addColorStop(1, "#07101f");
    } else {
      grad.addColorStop(0, "#07040f");
      grad.addColorStop(0.55, "#15092b");
      grad.addColorStop(1, "#090414");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Eclipse Moon
    const moonX = WIDTH * 0.78;
    const moonY = HEIGHT * 0.22;
    const coronaColor = realm === "light" ? "rgba(56, 189, 248, 0.22)" : "rgba(192, 132, 252, 0.26)";
    const moonGlow = ctx.createRadialGradient(moonX, moonY, 26, moonX, moonY, 110);
    moonGlow.addColorStop(0, coronaColor);
    moonGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = moonGlow;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 110, 0, Math.PI * 2);
    ctx.fill();

    // Eclipse core & rim
    ctx.fillStyle = "#05060c";
    ctx.beginPath();
    ctx.arc(moonX, moonY, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = realm === "light" ? "rgba(56, 189, 248, 0.65)" : "rgba(192, 132, 252, 0.75)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Distant silhouette monoliths / ruins
    ctx.fillStyle = realm === "light" ? "rgba(6, 14, 28, 0.65)" : "rgba(10, 5, 22, 0.75)";
    const spires = [
      { x: 40, w: 55, h: 170 },
      { x: 130, w: 38, h: 120 },
      { x: 260, w: 70, h: 200 },
      { x: 410, w: 45, h: 145 },
      { x: 560, w: 80, h: 220 },
      { x: 720, w: 50, h: 160 },
      { x: 840, w: 65, h: 190 },
    ];
    for (const s of spires) {
      ctx.fillRect(s.x, HEIGHT - s.h, s.w, s.h);
    }

    // Subtle atmospheric grid
    ctx.strokeStyle = realm === "light" ? "rgba(56, 189, 248, 0.045)" : "rgba(192, 132, 252, 0.05)";
    ctx.lineWidth = 1;
    for (let x = 0; x < WIDTH; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y < HEIGHT; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WIDTH, y);
      ctx.stroke();
    }

    // Ambient drifting motes
    ctx.save();
    const moteColor = realm === "light" ? "56, 189, 248" : "192, 132, 252";
    for (const m of ambientMotes) {
      const flicker = 0.7 + 0.3 * Math.sin(time * 0.003 + m.x);
      ctx.fillStyle = `rgba(${moteColor}, ${m.alpha * flicker})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawPlatform(plat) {
    const solid = isSolid(plat);
    ctx.save();
    if (!solid) {
      ctx.globalAlpha = 0.22;
      ctx.setLineDash([6, 6]);
    }

    let bodyColor = "#14192b";
    let rimColor = "#64748b";
    if (plat.realm === "light") {
      bodyColor = "#0c2d48";
      rimColor = "#38bdf8";
    } else if (plat.realm === "shadow") {
      bodyColor = "#241142";
      rimColor = "#c084fc";
    }

    // Main stone body
    ctx.fillStyle = bodyColor;
    ctx.fillRect(plat.x, plat.y, plat.w, plat.h);

    if (solid) {
      // Glowing top rim (emerald for bounce pads, amber for crumbling)
      ctx.fillStyle = plat.bounce ? "#10b981" : plat.crumble ? "#f59e0b" : rimColor;
      ctx.fillRect(plat.x, plat.y, plat.w, 3);

      // Subtle inner bevel
      ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
      ctx.lineWidth = 1;
      ctx.strokeRect(plat.x + 0.5, plat.y + 0.5, plat.w - 1, plat.h - 1);
    } else {
      ctx.strokeStyle = rimColor;
      ctx.lineWidth = 1.5;
      ctx.strokeRect(plat.x, plat.y, plat.w, plat.h);
    }
    ctx.restore();
  }

  function drawHazard(haz, time) {
    const solid = isSolid(haz);
    ctx.save();
    if (!solid) ctx.globalAlpha = 0.2;

    if (haz.type === "saw") {
      const cx = haz.x + haz.w / 2;
      const cy = haz.y + haz.h / 2;
      const r = haz.w / 2;
      ctx.translate(cx, cy);
      ctx.rotate(time * 0.008);
      ctx.fillStyle = "#f43f5e";
      ctx.shadowColor = "#f43f5e";
      ctx.shadowBlur = solid ? 12 : 0;

      // Saw teeth
      const teeth = 8;
      ctx.beginPath();
      for (let i = 0; i < teeth * 2; i++) {
        const angle = (i * Math.PI) / teeth;
        const rad = i % 2 === 0 ? r : r * 0.55;
        const px = Math.cos(angle) * rad;
        const py = Math.sin(angle) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#0f172a";
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "#f43f5e";
      const spikes = Math.max(2, Math.floor(haz.w / 14));
      const sw = haz.w / spikes;
      for (let i = 0; i < spikes; i++) {
        const sx = haz.x + i * sw;
        ctx.beginPath();
        ctx.moveTo(sx, haz.y + haz.h);
        ctx.lineTo(sx + sw / 2, haz.y);
        ctx.lineTo(sx + sw, haz.y + haz.h);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawOrb(orb, time) {
    if (orb.collected) return;
    const active = orb.realm === "both" || orb.realm === realm;
    const pulse = Math.sin(time * 0.006) * 3;
    ctx.save();
    if (!active) ctx.globalAlpha = 0.25;
    ctx.fillStyle = orb.realm === "light" ? "#0ea5e9" : "#c084fc";
    ctx.shadowColor = ctx.fillStyle;
    ctx.shadowBlur = active ? 14 : 0;
    ctx.beginPath();
    ctx.arc(orb.x, orb.y + pulse * 0.5, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(orb.x - 3, orb.y + pulse * 0.5 - 3, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPortal(portal, unlocked, time) {
    ctx.save();
    ctx.translate(portal.x, portal.y);
    ctx.rotate(time * 0.002);
    ctx.strokeStyle = unlocked ? "#10b981" : "#64748b";
    ctx.lineWidth = 4;
    ctx.shadowColor = unlocked ? "#10b981" : "transparent";
    ctx.shadowBlur = unlocked ? 18 : 0;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 1.65);
    ctx.stroke();

    ctx.rotate(-time * 0.004);
    ctx.strokeStyle = unlocked ? "#6ee7b7" : "#475569";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 1.5);
    ctx.stroke();
    ctx.restore();
  }

  function drawShadowCharacter() {
    ctx.save();
    const cx = shadowChar.x + shadowChar.w / 2;
    const cy = shadowChar.y + shadowChar.h / 2 + Math.sin(shadowChar.bobTime) * 3;
    ctx.translate(cx, cy);
    ctx.scale(shadowChar.facing, 1);

    // Dark shadow aura
    ctx.shadowColor = "#581c87";
    ctx.shadowBlur = 14;

    // Wispy dark cloak
    ctx.fillStyle = "#090612";
    ctx.beginPath();
    ctx.moveTo(-6, -4);
    ctx.lineTo(-17, 6 + Math.cos(shadowChar.bobTime * 1.5) * 3);
    ctx.lineTo(-11, 15);
    ctx.lineTo(-3, 9);
    ctx.closePath();
    ctx.fill();

    // Dark torso
    ctx.fillStyle = "#07050d";
    ctx.strokeStyle = "#6b21a8";
    ctx.lineWidth = 1.5;
    ctx.fillRect(-9, -6, 18, 18);
    ctx.strokeRect(-9, -6, 18, 18);

    // Dark hood
    ctx.fillRect(-10, -18, 20, 14);
    ctx.strokeRect(-10, -18, 20, 14);

    // Glowing shadow eyes
    ctx.shadowColor = "#a855f7";
    ctx.shadowBlur = 8;
    ctx.fillStyle = "#a855f7";
    ctx.fillRect(1, -13, 6, 3);

    // Dark lower wisps
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#1e1035";
    ctx.fillRect(-7, 12, 4, 5);
    ctx.fillRect(2, 12, 4, 5);

    ctx.restore();
  }

  function drawPlayer() {
    const accent = realm === "light" ? "#38bdf8" : "#c084fc";
    const bodyFill = realm === "light" ? "#e2e8f0" : "#1e1b2e";
    const cloakFill = realm === "light" ? "#0284c7" : "#7e22ce";

    // Ease squash & stretch back to normal
    player.scaleX += (1 - player.scaleX) * 0.2;
    player.scaleY += (1 - player.scaleY) * 0.2;

    // Trail
    for (let i = 0; i < player.trail.length; i++) {
      const t = player.trail[i];
      ctx.save();
      ctx.globalAlpha = (i / player.trail.length) * 0.22;
      ctx.fillStyle = t.realm === "light" ? "#38bdf8" : "#c084fc";
      ctx.fillRect(t.x + 4, t.y + 4, player.w - 8, player.h - 8);
      ctx.restore();
    }

    ctx.save();
    const cx = player.x + player.w / 2;
    const cy = player.y + player.h / 2;
    ctx.translate(cx, cy);
    ctx.scale(player.facing * player.scaleX, player.scaleY);

    // Subtle glow behind sprite so it stands out clearly on dark platforms
    ctx.shadowColor = accent;
    ctx.shadowBlur = 12;

    // Flowing scarf / cape
    const capeWave = Math.sin(player.animTime * 1.5) * 3;
    ctx.fillStyle = cloakFill;
    ctx.beginPath();
    ctx.moveTo(-6, -4);
    ctx.lineTo(-16, 4 + capeWave);
    ctx.lineTo(-12, 12 + capeWave * 0.5);
    ctx.lineTo(-4, 8);
    ctx.closePath();
    ctx.fill();

    // Torso
    ctx.fillStyle = bodyFill;
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.fillRect(-9, -6, 18, 18);
    ctx.strokeRect(-9, -6, 18, 18);

    // Head / Hood
    ctx.fillStyle = bodyFill;
    ctx.fillRect(-10, -18, 20, 14);
    ctx.strokeRect(-10, -18, 20, 14);

    // Glowing Visor / Eyes
    ctx.shadowBlur = 6;
    ctx.fillStyle = accent;
    ctx.fillRect(1, -13, 7, 4);

    // Legs (animated when running)
    ctx.shadowBlur = 0;
    const legOffset = player.onGround ? Math.sin(player.animTime * 2) * 3 : 2;
    ctx.fillStyle = accent;
    ctx.fillRect(-7, 12, 5, 6 + legOffset * 0.4);
    ctx.fillRect(2, 12, 5, 6 - legOffset * 0.4);

    ctx.restore();
  }

  function drawOverlayText() {
    const lvl = LEVELS[currentLevelIdx];
    ctx.save();
    ctx.font = "600 14px 'Segoe UI', sans-serif";
    ctx.fillStyle = "rgba(241, 245, 249, 0.88)";
    ctx.fillText(lvl.name, 18, 28);

    ctx.font = "400 13px 'Segoe UI', sans-serif";
    ctx.fillStyle = "rgba(203, 213, 225, 0.72)";
    ctx.fillText(lvl.hint, 18, 48);
    ctx.restore();

    if (gameState === "start") {
      ctx.save();
      ctx.fillStyle = "rgba(7, 9, 15, 0.78)";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.textAlign = "center";
      ctx.fillStyle = "#f8fafc";
      ctx.font = "700 44px 'Segoe UI', sans-serif";
      ctx.fillText("SHADOW SWITCH", WIDTH / 2, HEIGHT / 2 - 26);
      ctx.fillStyle = "#38bdf8";
      ctx.font = "500 18px 'Segoe UI', sans-serif";
      ctx.fillText("Press SPACE or Click to Start", WIDTH / 2, HEIGHT / 2 + 18);
      ctx.restore();
    } else if (gameState === "paused") {
      ctx.save();
      ctx.fillStyle = "rgba(7, 9, 15, 0.68)";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.textAlign = "center";
      ctx.fillStyle = "#f8fafc";
      ctx.font = "700 40px 'Segoe UI', sans-serif";
      ctx.fillText("PAUSED", WIDTH / 2, HEIGHT / 2 - 12);
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "500 16px 'Segoe UI', sans-serif";
      ctx.fillText(`Completed Levels: ${completedLevels} / ${LEVELS.length}  •  Press P to Resume`, WIDTH / 2, HEIGHT / 2 + 24);
      ctx.restore();
    } else if (gameState === "gameover") {
      ctx.save();
      ctx.fillStyle = "rgba(7, 9, 15, 0.82)";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.textAlign = "center";
      ctx.fillStyle = "#f43f5e";
      ctx.font = "700 44px 'Segoe UI', sans-serif";
      ctx.fillText("GAME OVER", WIDTH / 2, HEIGHT / 2 - 24);
      ctx.fillStyle = "#cbd5e1";
      ctx.font = "500 18px 'Segoe UI', sans-serif";
      ctx.fillText(`Score: ${score}  •  Best: ${bestScore}  •  Levels: ${completedLevels} / ${LEVELS.length}`, WIDTH / 2, HEIGHT / 2 + 18);
      ctx.fillStyle = "#94a3b8";
      ctx.font = "400 15px 'Segoe UI', sans-serif";
      ctx.fillText("Press SPACE, R, or Click to Retry", WIDTH / 2, HEIGHT / 2 + 48);
      ctx.restore();
    } else if (gameState === "victory") {
      ctx.save();
      ctx.fillStyle = "rgba(7, 9, 15, 0.78)";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);

      ctx.textAlign = "center";
      ctx.fillStyle = "#f8fafc";
      ctx.font = "700 42px 'Segoe UI', sans-serif";
      ctx.fillText("ECLIPSE CONQUERED!", WIDTH / 2, HEIGHT / 2 - 24);

      ctx.fillStyle = "#cbd5e1";
      ctx.font = "500 18px 'Segoe UI', sans-serif";
      const secs = (elapsedMs / 1000).toFixed(1);
      const stars = deaths === 0 ? "★★★" : deaths <= 3 ? "★★☆" : "★☆☆";
      ctx.fillText(`Time: ${secs}s  •  Score: ${score}  •  Best: ${bestScore}  •  Rating: ${stars}`, WIDTH / 2, HEIGHT / 2 + 22);
      ctx.font = "400 15px 'Segoe UI', sans-serif";
      ctx.fillStyle = "#94a3b8";
      ctx.fillText("Press SPACE or R to Play Again", WIDTH / 2, HEIGHT / 2 + 54);
      ctx.restore();
    }
  }

  function render(time) {
    ctx.save();
    if (shakeTime > 0) {
      const dx = (Math.random() - 0.5) * 8;
      const dy = (Math.random() - 0.5) * 8;
      ctx.translate(dx, dy);
    }

    drawBackground(time);

    const lvl = LEVELS[currentLevelIdx];
    for (const plat of lvl.platforms) drawPlatform(plat);
    for (const haz of lvl.hazards) drawHazard(haz, time);
    for (const orb of orbsState) drawOrb(orb, time);

    const allCollected = orbsState.every((o) => o.collected);
    drawPortal(lvl.portal, allCollected, time);
    drawShadowCharacter();
    drawPlayer();

    // Visual aura rings around both characters during active swap animation
    if (swapAnim && swapAnim.active) {
      const t = swapAnim.progress / swapAnim.duration;
      const ringRadius = 22 + Math.sin(t * Math.PI) * 14;

      ctx.save();
      ctx.globalAlpha = 0.85 * (1 - t * 0.3);
      ctx.lineWidth = 3;

      // Ring around player
      ctx.strokeStyle = "#38bdf8";
      ctx.shadowColor = "#38bdf8";
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(player.x + player.w / 2, player.y + player.h / 2, ringRadius, 0, Math.PI * 2);
      ctx.stroke();

      // Ring around shadow character
      ctx.strokeStyle = "#a855f7";
      ctx.shadowColor = "#a855f7";
      ctx.beginPath();
      ctx.arc(shadowChar.x + shadowChar.w / 2, shadowChar.y + shadowChar.h / 2, ringRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Swap beam visual feedback
    if (swapEffect) {
      ctx.save();
      ctx.globalAlpha = swapEffect.life;
      const beamGrad = ctx.createLinearGradient(swapEffect.x1, swapEffect.y1, swapEffect.x2, swapEffect.y2);
      beamGrad.addColorStop(0, "#a855f7");
      beamGrad.addColorStop(1, "#38bdf8");
      ctx.strokeStyle = beamGrad;
      ctx.lineWidth = 4 * swapEffect.life;
      ctx.shadowColor = "#38bdf8";
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(swapEffect.x1, swapEffect.y1);
      ctx.lineTo(swapEffect.x2, swapEffect.y2);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      ctx.restore();
    }

    // Realm switch flash
    if (transitionAlpha > 0) {
      ctx.fillStyle = realm === "light" ? `rgba(56, 189, 248, ${transitionAlpha})` : `rgba(192, 132, 252, ${transitionAlpha})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
    }

    // Atmospheric vignette
    const vig = ctx.createRadialGradient(
      WIDTH / 2,
      HEIGHT / 2,
      WIDTH * 0.28,
      WIDTH / 2,
      HEIGHT / 2,
      WIDTH * 0.65
    );
    vig.addColorStop(0, "rgba(0, 0, 0, 0)");
    vig.addColorStop(1, "rgba(3, 4, 10, 0.55)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.restore();
    drawOverlayText();
  }

  function loop(time) {
    update(time);
    render(time);
    requestAnimationFrame(loop);
  }

  loadLevel(0);
  requestAnimationFrame(loop);
})();
