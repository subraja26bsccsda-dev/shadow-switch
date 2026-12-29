(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const hudLevel = document.getElementById("hud-level");
  const hudOrbs = document.getElementById("hud-orbs");
  const hudDeaths = document.getElementById("hud-deaths");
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
    win: () => {
      playTone(440, 0.12, "triangle", 0.12, 554);
      setTimeout(() => playTone(554, 0.12, "triangle", 0.12, 659), 90);
      setTimeout(() => playTone(659, 0.25, "triangle", 0.14, 880), 180);
    },
  };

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
        { x: 390, y: 380, w: 110, h: 20, realm: "shadow" },
        { x: 550, y: 320, w: 110, h: 20, realm: "light" },
        { x: 710, y: 390, w: 100, h: 20, realm: "shadow" },
        { x: 810, y: 480, w: 150, h: 60, realm: "both" },
      ],
      hazards: [
        { x: 255, y: 424, w: 60, h: 16, realm: "shadow" },
        { x: 575, y: 304, w: 60, h: 16, realm: "shadow" },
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
        { x: 210, y: 410, w: 120, h: 20, realm: "light" },
        { x: 90, y: 330, w: 120, h: 20, realm: "shadow" },
        { x: 230, y: 250, w: 120, h: 20, realm: "light" },
        { x: 410, y: 200, w: 160, h: 20, realm: "both" },
        { x: 620, y: 260, w: 120, h: 20, realm: "shadow" },
        { x: 780, y: 480, w: 180, h: 60, realm: "both" },
      ],
      hazards: [
        { x: 455, y: 184, w: 70, h: 16, realm: "light" },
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
        { x: 340, y: 370, w: 100, h: 18, realm: "light" },
        { x: 190, y: 290, w: 100, h: 18, realm: "shadow" },
        { x: 360, y: 220, w: 120, h: 18, realm: "light" },
        { x: 540, y: 260, w: 110, h: 18, realm: "shadow" },
        { x: 690, y: 200, w: 110, h: 18, realm: "light" },
        { x: 820, y: 190, w: 140, h: 22, realm: "both" },
      ],
      hazards: [
        { x: 365, y: 354, w: 50, h: 16, realm: "shadow" },
        { x: 565, y: 244, w: 60, h: 16, realm: "light" },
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
  let realm = "light"; // "light" | "shadow"
  let gameState = "playing"; // "playing" | "victory"
  let shakeTime = 0;
  let transitionAlpha = 0;

  const keys = {
    left: false,
    right: false,
    up: false,
  };

  const player = {
    x: 60,
    y: 420,
    w: 28,
    h: 36,
    vx: 0,
    vy: 0,
    onGround: false,
    coyoteTimer: 0,
    jumpBuffer: 0,
    trail: [],
  };

  let orbsState = [];
  let particles = [];

  function loadLevel(idx) {
    currentLevelIdx = idx;
    const lvl = LEVELS[idx];
    realm = "light";
    player.x = lvl.start.x;
    player.y = lvl.start.y;
    player.vx = 0;
    player.vy = 0;
    player.onGround = false;
    player.coyoteTimer = 0;
    player.jumpBuffer = 0;
    player.trail = [];
    orbsState = lvl.orbs.map((o) => ({ ...o, collected: false }));
    particles = [];
    updateHUD();
  }

  function updateHUD() {
    const lvl = LEVELS[currentLevelIdx];
    const collected = orbsState.filter((o) => o.collected).length;
    hudLevel.textContent = `${currentLevelIdx + 1} / ${LEVELS.length}`;
    hudOrbs.textContent = `${collected} / ${orbsState.length}`;
    hudDeaths.textContent = String(deaths);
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
  }

  function switchRealm() {
    if (gameState !== "playing") return;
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

  function killPlayer() {
    deaths++;
    shakeTime = 14;
    sfx.death();
    spawnParticles(player.x + player.w / 2, player.y + player.h / 2, "#f43f5e", 22);
    loadLevel(currentLevelIdx);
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
      if (gameState === "victory") {
        deaths = 0;
        gameState = "playing";
        loadLevel(0);
      } else {
        switchRealm();
      }
    }
    if (e.code === "KeyR" && !e.repeat) {
      if (gameState === "victory") {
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
    if (gameState === "victory") {
      deaths = 0;
      gameState = "playing";
      loadLevel(0);
    } else {
      switchRealm();
    }
  });

  // --- Physics & Collision ---
  function isSolid(obj) {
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

  function update() {
    if (shakeTime > 0) shakeTime--;
    if (transitionAlpha > 0) transitionAlpha = Math.max(0, transitionAlpha - 0.04);

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= p.decay;
      if (p.life <= 0) particles.splice(i, 1);
    }

    if (gameState !== "playing") return;

    const lvl = LEVELS[currentLevelIdx];

    // Horizontal movement
    const moveSpeed = 4.6;
    if (keys.left && !keys.right) {
      player.vx = -moveSpeed;
    } else if (keys.right && !keys.left) {
      player.vx = moveSpeed;
    } else {
      player.vx *= 0.72;
      if (Math.abs(player.vx) < 0.1) player.vx = 0;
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

    if (player.jumpBuffer > 0 && player.coyoteTimer > 0) {
      player.vy = -11.4;
      player.onGround = false;
      player.coyoteTimer = 0;
      player.jumpBuffer = 0;
      sfx.jump();
      spawnParticles(player.x + player.w / 2, player.y + player.h, "#e2e8f0", 6);
    }

    // Gravity
    player.vy = Math.min(player.vy + 0.56, 14);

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

    // Move Y & resolve
    player.y += player.vy;
    player.onGround = false;

    for (const plat of lvl.platforms) {
      if (!isSolid(plat)) continue;
      if (rectsOverlap(player, plat)) {
        if (player.vy > 0) {
          player.y = plat.y - player.h;
          player.vy = 0;
          player.onGround = true;
        } else if (player.vy < 0) {
          player.y = plat.y + plat.h;
          player.vy = 0;
        }
      }
    }

    // Trail
    player.trail.push({ x: player.x, y: player.y, realm });
    if (player.trail.length > 8) player.trail.shift();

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
        sfx.win();
        if (currentLevelIdx + 1 < LEVELS.length) {
          loadLevel(currentLevelIdx + 1);
        } else {
          gameState = "victory";
        }
      }
    }
  }

  // --- Rendering ---
  function drawBackground() {
    if (realm === "light") {
      const grad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
      grad.addColorStop(0, "#e0f2fe");
      grad.addColorStop(1, "#bae6fd");
      ctx.fillStyle = grad;
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
      grad.addColorStop(0, "#0f0a1e");
      grad.addColorStop(1, "#1e1035");
      ctx.fillStyle = grad;
    }
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    // Subtle grid
    ctx.strokeStyle = realm === "light" ? "rgba(14, 116, 144, 0.08)" : "rgba(192, 132, 252, 0.08)";
    ctx.lineWidth = 1;
    for (let x = 0; x < WIDTH; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, HEIGHT);
      ctx.stroke();
    }
    for (let y = 0; y < HEIGHT; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WIDTH, y);
      ctx.stroke();
    }
  }

  function drawPlatform(plat) {
    const solid = isSolid(plat);
    ctx.save();
    if (!solid) {
      ctx.globalAlpha = 0.22;
      ctx.setLineDash([6, 6]);
    }

    if (plat.realm === "both") {
      ctx.fillStyle = realm === "light" ? "#1e293b" : "#cbd5e1";
      ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
    } else if (plat.realm === "light") {
      ctx.fillStyle = "#0284c7";
      ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
      if (!solid) {
        ctx.strokeStyle = "#0284c7";
        ctx.strokeRect(plat.x, plat.y, plat.w, plat.h);
      }
    } else {
      ctx.fillStyle = "#9333ea";
      ctx.fillRect(plat.x, plat.y, plat.w, plat.h);
      if (!solid) {
        ctx.strokeStyle = "#c084fc";
        ctx.strokeRect(plat.x, plat.y, plat.w, plat.h);
      }
    }
    ctx.restore();
  }

  function drawHazard(haz) {
    const solid = isSolid(haz);
    ctx.save();
    if (!solid) ctx.globalAlpha = 0.2;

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

  function drawPlayer() {
    // Trail
    for (let i = 0; i < player.trail.length; i++) {
      const t = player.trail[i];
      ctx.save();
      ctx.globalAlpha = (i / player.trail.length) * 0.22;
      ctx.fillStyle = t.realm === "light" ? "#0284c7" : "#c084fc";
      ctx.fillRect(t.x, t.y, player.w, player.h);
      ctx.restore();
    }

    // Body
    ctx.save();
    ctx.fillStyle = realm === "light" ? "#0f172a" : "#f8fafc";
    ctx.strokeStyle = realm === "light" ? "#38bdf8" : "#c084fc";
    ctx.lineWidth = 2.5;
    ctx.fillRect(player.x, player.y, player.w, player.h);
    ctx.strokeRect(player.x, player.y, player.w, player.h);

    // Eyes
    ctx.fillStyle = realm === "light" ? "#38bdf8" : "#9333ea";
    const eyeOffsetX = player.vx >= 0 ? 15 : 5;
    ctx.fillRect(player.x + eyeOffsetX, player.y + 10, 4, 6);
    ctx.fillRect(player.x + eyeOffsetX + 6, player.y + 10, 4, 6);
    ctx.restore();
  }

  function drawOverlayText() {
    const lvl = LEVELS[currentLevelIdx];
    ctx.save();
    ctx.font = "600 14px 'Segoe UI', sans-serif";
    ctx.fillStyle = realm === "light" ? "rgba(15, 23, 42, 0.75)" : "rgba(241, 245, 249, 0.8)";
    ctx.fillText(lvl.name, 18, 28);

    ctx.font = "400 13px 'Segoe UI', sans-serif";
    ctx.fillStyle = realm === "light" ? "rgba(15, 23, 42, 0.6)" : "rgba(203, 213, 225, 0.68)";
    ctx.fillText(lvl.hint, 18, 48);
    ctx.restore();

    if (gameState === "victory") {
      ctx.save();
      ctx.fillStyle = "rgba(7, 9, 15, 0.78)";
      ctx.fillRect(0, 0, WIDTH, HEIGHT);

      ctx.textAlign = "center";
      ctx.fillStyle = "#f8fafc";
      ctx.font = "700 42px 'Segoe UI', sans-serif";
      ctx.fillText("ECLIPSE CONQUERED!", WIDTH / 2, HEIGHT / 2 - 24);

      ctx.fillStyle = "#cbd5e1";
      ctx.font = "500 18px 'Segoe UI', sans-serif";
      ctx.fillText(`Total Deaths: ${deaths}  •  Press SPACE or Click to Play Again`, WIDTH / 2, HEIGHT / 2 + 24);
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

    drawBackground();

    const lvl = LEVELS[currentLevelIdx];
    for (const plat of lvl.platforms) drawPlatform(plat);
    for (const haz of lvl.hazards) drawHazard(haz);
    for (const orb of orbsState) drawOrb(orb, time);

    const allCollected = orbsState.every((o) => o.collected);
    drawPortal(lvl.portal, allCollected, time);
    drawPlayer();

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

    ctx.restore();
    drawOverlayText();
  }

  function loop(time) {
    update();
    render(time);
    requestAnimationFrame(loop);
  }

  loadLevel(0);
  requestAnimationFrame(loop);
})();
