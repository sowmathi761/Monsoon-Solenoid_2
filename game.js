(() => {
  "use strict";

  const VIEW_W = 960;
  const VIEW_H = 580;

  const PHYSICS = {
    gravity: 1550,
    moveSpeed: 275,
    groundAccel: 2450,
    groundDecel: 2250,
    airAccel: 1750,
    airDecel: 600,
    jumpVelocity: -585,
    maxFallSpeed: 880,
    coyoteTime: 0.11,
    jumpBuffer: 0.12
  };

  // DOM References
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const hudLevel = document.getElementById("hud-level");
  const hudPulses = document.getElementById("hud-pulses");
  const hudCycleDots = Array.from(document.querySelectorAll("#hud-cycle .cycle-dot"));
  const hudSwitches = document.getElementById("hud-switches");
  const hudWaterFill = document.getElementById("hud-water-fill");
  const hudWaterText = document.getElementById("hud-water-text");
  const hudStatus = document.getElementById("hud-status");

  const gameToast = document.getElementById("game-toast");
  const tutorialBanner = document.getElementById("tutorial-banner");

  const screens = {
    title: document.getElementById("screen-title"),
    levels: document.getElementById("screen-levels"),
    pause: document.getElementById("screen-pause"),
    complete: document.getElementById("screen-complete"),
    gameover: document.getElementById("screen-gameover"),
    victory: document.getElementById("screen-victory")
  };

  const levelGrid = document.getElementById("level-grid");
  const btnSound = document.getElementById("btn-sound");
  const btnPause = document.getElementById("btn-pause");
  const btnRestart = document.getElementById("btn-restart");
  const btnLevelsTop = document.getElementById("btn-levels-top");

  const completeMessage = document.getElementById("complete-message");
  const completePulses = document.getElementById("complete-pulses");
  const completeTime = document.getElementById("complete-time");
  const gameoverReason = document.getElementById("gameover-reason");
  const victoryPulses = document.getElementById("victory-pulses");
  const victoryTime = document.getElementById("victory-time");
  const victoryTotalPulses = document.getElementById("victory-total-pulses");

  // Procedural Web Audio Synthesizer (zero external audio dependencies)
  const SoundFX = (() => {
    let audioCtx = null;
    let enabled = true;

    function ensureCtx() {
      if (!enabled) return null;
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) audioCtx = new Ctx();
      }
      if (audioCtx && audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    }

    function playTone(freq, endFreq, duration, type = "sine", gainVal = 0.08, delay = 0) {
      try {
        const ac = ensureCtx();
        if (!ac) return;
        const t = ac.currentTime + delay;
        const osc = ac.createOscillator();
        const gain = ac.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t);
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), t + duration);
        gain.gain.setValueAtTime(gainVal, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
        osc.connect(gain);
        gain.connect(ac.destination);
        osc.start(t);
        osc.stop(t + duration);
      } catch (_) {}
    }

    return {
      isEnabled: () => enabled,
      toggle: () => {
        enabled = !enabled;
        btnSound.textContent = enabled ? "🔊" : "🔇";
        return enabled;
      },
      jump: () => playTone(240, 460, 0.12, "triangle", 0.07),
      solenoid: () => {
        playTone(320, 740, 0.16, "sine", 0.09);
        playTone(580, 960, 0.14, "triangle", 0.05, 0.04);
      },
      gateOpen: () => playTone(150, 290, 0.22, "sawtooth", 0.05),
      reverse: () => {
        playTone(520, 240, 0.14, "sawtooth", 0.07);
        playTone(260, 620, 0.18, "square", 0.05, 0.07);
      },
      error: () => playTone(210, 120, 0.18, "sawtooth", 0.07),
      lose: () => {
        playTone(260, 110, 0.25, "sawtooth", 0.08);
        playTone(170, 75, 0.35, "triangle", 0.08, 0.12);
      },
      win: () => {
        playTone(440, 440, 0.14, "triangle", 0.08, 0);
        playTone(554, 554, 0.14, "triangle", 0.08, 0.1);
        playTone(659, 659, 0.14, "triangle", 0.08, 0.2);
        playTone(880, 880, 0.32, "sine", 0.09, 0.3);
      }
    };
  })();

  // Level Blueprints (All 4 Playable Levels)
  const LEVEL_DEFS = [
    {
      id: 1,
      name: "Calm Terrace",
      difficulty: "Easy",
      diffClass: "",
      summary: "Learn movement, jumping, and pulsing a solenoid switch to raise your first pin-lock gate.",
      width: 960,
      height: 580,
      spawn: { x: 85, y: 420 },
      waterStartY: 540,
      waterRiseRate: 0,
      waterAccelPerSwitch: 0,
      requireOrder: false,
      allowToggleSwitch: true,
      exit: { x: 865, y: 275 },
      platforms: [
        { id: "p1", x: 30, y: 470, w: 230, h: 110, kind: "terrace" },
        { id: "p2", x: 300, y: 410, w: 170, h: 24, kind: "wood" },
        { id: "p3", x: 510, y: 345, w: 190, h: 26, kind: "terrace" },
        { id: "p4", x: 735, y: 275, w: 200, h: 305, kind: "terrace" },
        { id: "p5", x: 325, y: 500, w: 130, h: 80, kind: "stone" }
      ],
      conveyors: [],
      movingPlatforms: [],
      gates: [
        { id: "g1", x: 765, y: 175, w: 22, h: 100, label: "G1" }
      ],
      switches: [
        { id: "s1", x: 600, y: 345, order: 1, targets: ["g1"], label: "S1" }
      ],
      hazards: []
    },
    {
      id: 2,
      name: "Reversing Conveyor",
      difficulty: "Easy-Medium",
      diffClass: "",
      summary: "Activate two switches to unlock the upper sluice. Every 3rd solenoid pulse reverses all conveyors.",
      width: 960,
      height: 580,
      spawn: { x: 65, y: 420 },
      waterStartY: 544,
      waterRiseRate: 0,
      waterAccelPerSwitch: 0,
      requireOrder: false,
      allowToggleSwitch: false,
      exit: { x: 85, y: 185 },
      platforms: [
        { id: "p1", x: 20, y: 470, w: 170, h: 110, kind: "terrace" },
        { id: "p2", x: 460, y: 410, w: 175, h: 170, kind: "terrace" },
        { id: "p3", x: 680, y: 350, w: 250, h: 230, kind: "terrace" },
        { id: "p4", x: 760, y: 275, w: 125, h: 22, kind: "wood" },
        { id: "p5", x: 305, y: 205, w: 135, h: 24, kind: "wood" },
        { id: "p6", x: 35, y: 185, w: 220, h: 26, kind: "terrace" }
      ],
      conveyors: [
        { id: "c1", x: 225, y: 440, w: 200, h: 24, dir: 1, speed: 105 },
        { id: "c2", x: 495, y: 235, w: 215, h: 24, dir: 1, speed: 115 }
      ],
      movingPlatforms: [],
      gates: [
        { id: "g1", x: 200, y: 85, w: 22, h: 100, label: "EXIT", requireAllSwitches: true }
      ],
      switches: [
        { id: "s1", x: 525, y: 410, order: 1, targets: [], label: "S1" },
        { id: "s2", x: 850, y: 350, order: 2, targets: ["g1"], label: "S2" }
      ],
      hazards: [
        { id: "h1", kind: "spikes", x: 745, y: 336, w: 38, h: 14 }
      ]
    },
    {
      id: 3,
      name: "Rising Monsoon",
      difficulty: "Medium",
      diffClass: "medium",
      summary: "Activate switches 1 → 2 → 3 in strict sequence as monsoon floodwaters accelerate upward.",
      width: 960,
      height: 580,
      spawn: { x: 75, y: 435 },
      waterStartY: 556,
      waterRiseRate: 5.5,
      waterAccelPerSwitch: 2.8,
      requireOrder: true,
      allowToggleSwitch: false,
      exit: { x: 855, y: 120 },
      platforms: [
        { id: "p1", x: 30, y: 485, w: 240, h: 95, kind: "terrace" },
        { id: "p2", x: 320, y: 445, w: 145, h: 22, kind: "wood" },
        { id: "p3", x: 515, y: 410, w: 220, h: 170, kind: "terrace" },
        { id: "p4", x: 775, y: 345, w: 155, h: 235, kind: "terrace" },
        { id: "p5", x: 220, y: 265, w: 260, h: 24, kind: "stone" },
        { id: "p6", x: 195, y: 160, w: 190, h: 24, kind: "terrace" },
        { id: "p7", x: 440, y: 145, w: 175, h: 24, kind: "wood" },
        { id: "p8", x: 675, y: 120, w: 255, h: 24, kind: "terrace" }
      ],
      conveyors: [],
      movingPlatforms: [
        { id: "m1", x: 540, y: 280, w: 115, h: 20, startX: 530, endX: 655, startY: 280, endY: 280, speed: 95, powered: false },
        { id: "m2", x: 55, y: 265, w: 110, h: 20, startX: 55, endX: 55, startY: 265, endY: 185, speed: 68, powered: true }
      ],
      gates: [
        { id: "g1", x: 778, y: 245, w: 20, h: 100, label: "G1" },
        { id: "g2", x: 210, y: 65, w: 20, h: 95, label: "G2" },
        { id: "g3", x: 720, y: 20, w: 22, h: 100, label: "EXIT", requireAllSwitches: true }
      ],
      switches: [
        { id: "s1", x: 615, y: 410, order: 1, targets: ["g1", "m1"], label: "1" },
        { id: "s2", x: 265, y: 265, order: 2, targets: ["g2"], label: "2" },
        { id: "s3", x: 525, y: 145, order: 3, targets: ["g3"], label: "3" }
      ],
      hazards: [
        { id: "h1", kind: "spikes", x: 345, y: 251, w: 34, h: 14 }
      ]
    },
    {
      id: 4,
      name: "Final Sluice Challenge",
      difficulty: "Hard",
      diffClass: "hard",
      summary: "Master the grand terrace: sequence 4 solenoids (1 → 2 → 3 → 4), ride reversed conveyors, dodge hazards, and outrun the surge.",
      width: 1440,
      height: 760,
      spawn: { x: 80, y: 600 },
      waterStartY: 736,
      waterRiseRate: 4.5,
      waterAccelPerSwitch: 1.8,
      requireOrder: true,
      allowToggleSwitch: false,
      exit: { x: 1335, y: 135 },
      platforms: [
        { id: "p1", x: 30, y: 650, w: 220, h: 110, kind: "terrace" },
        { id: "p2", x: 550, y: 595, w: 240, h: 165, kind: "terrace" },
        { id: "p3", x: 845, y: 555, w: 240, h: 205, kind: "terrace" },
        { id: "p4", x: 1140, y: 495, w: 270, h: 265, kind: "terrace" },
        { id: "p5", x: 1090, y: 415, w: 180, h: 24, kind: "stone" },
        { id: "p6", x: 560, y: 365, w: 250, h: 24, kind: "terrace" },
        { id: "p7", x: 40, y: 305, w: 210, h: 26, kind: "terrace" },
        { id: "p8", x: 200, y: 190, w: 230, h: 24, kind: "stone" },
        { id: "p9", x: 760, y: 155, w: 200, h: 24, kind: "terrace" },
        { id: "p10", x: 1015, y: 145, w: 130, h: 24, kind: "wood" },
        { id: "p11", x: 1195, y: 135, w: 215, h: 26, kind: "terrace" }
      ],
      conveyors: [
        { id: "c1", x: 295, y: 625, w: 210, h: 24, dir: 1, speed: 110 },
        { id: "c2", x: 300, y: 335, w: 210, h: 24, dir: 1, speed: 120 },
        { id: "c3", x: 485, y: 175, w: 220, h: 24, dir: -1, speed: 120 }
      ],
      movingPlatforms: [
        { id: "m1", x: 960, y: 385, w: 110, h: 20, startX: 860, endX: 960, startY: 385, endY: 385, speed: 95, powered: false },
        { id: "m2", x: 55, y: 285, w: 110, h: 20, startX: 55, endX: 55, startY: 285, endY: 205, speed: 70, powered: true }
      ],
      gates: [
        { id: "g1", x: 1275, y: 395, w: 22, h: 100, label: "G1" },
        { id: "g2", x: 780, y: 265, w: 22, h: 100, label: "G2" },
        { id: "g3", x: 215, y: 90, w: 22, h: 100, label: "G3" },
        { id: "gfinal", x: 1225, y: 35, w: 24, h: 100, label: "SLUICE", requireAllSwitches: true }
      ],
      switches: [
        { id: "s1", x: 960, y: 555, order: 1, targets: ["g1"], label: "1" },
        { id: "s2", x: 1155, y: 415, order: 2, targets: ["g2", "m1"], label: "2" },
        { id: "s3", x: 600, y: 365, order: 3, targets: ["g3"], label: "3" },
        { id: "s4", x: 345, y: 190, order: 4, targets: ["gfinal"], label: "4" }
      ],
      hazards: [
        { id: "h1", kind: "spikes", x: 645, y: 581, w: 38, h: 14 },
        { id: "h2", kind: "spikes", x: 665, y: 351, w: 38, h: 14 },
        { id: "h3", kind: "orb", x: 800, y: 138, minX: 785, maxX: 935, speed: 105, dir: 1, radius: 13 }
      ]
    }
  ];

  // Persistent Campaign Progress
  const progress = (() => {
    const fallback = { unlocked: 1, completed: {} };
    try {
      const raw = localStorage.getItem("g1701_monsoon_progress");
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        unlocked: Math.min(4, Math.max(1, Number(parsed.unlocked) || 1)),
        completed: parsed.completed && typeof parsed.completed === "object" ? parsed.completed : {}
      };
    } catch (_) {
      return fallback;
    }
  })();

  function saveProgress() {
    try {
      localStorage.setItem("g1701_monsoon_progress", JSON.stringify(progress));
    } catch (_) {}
  }

  // Game State
  let gameMode = "title"; // title | levels | playing | paused | complete | gameover | victory
  let currentLevelIndex = 0;
  let totalCampaignPulses = 0;
  let lastTimestamp = 0;
  let elapsedLevelTime = 0;
  let globalAnimTime = 0;
  let lightningAlpha = 0;
  let lightningCooldown = 6;
  let toastTimeout = null;

  // Active Level Runtime State
  let level = null;
  let player = null;
  let camera = { x: 0, y: 0 };
  let totalActivations = 0;
  let nextRequiredOrder = 1;
  let waterY = 540;
  let waterRiseRate = 0;
  let rainDrops = [];
  let particles = [];
  let pulses = [];
  let conduitSignals = [];
  let backgroundTerraces = [];

  // Input Tracking
  const keys = new Set();
  let jumpBufferTimer = 0;

  function showScreen(name) {
    Object.entries(screens).forEach(([key, el]) => {
      el.classList.toggle("active", key === name);
    });
  }

  function showToast(text, variant = "info", duration = 2200) {
    gameToast.textContent = text;
    gameToast.className = "game-toast";
    if (variant === "warn") gameToast.classList.add("warn");
    if (variant === "danger") gameToast.classList.add("danger");
    if (toastTimeout) clearTimeout(toastTimeout);
    toastTimeout = setTimeout(() => {
      gameToast.classList.add("hidden");
    }, duration);
  }

  function cloneLevel(def) {
    return {
      ...def,
      platforms: def.platforms.map((p) => ({ ...p })),
      conveyors: def.conveyors.map((c) => ({ ...c, offset: 0, flash: 0 })),
      movingPlatforms: def.movingPlatforms.map((m) => ({
        ...m,
        dx: 0,
        dy: 0,
        t: 0,
        dir: 1
      })),
      gates: def.gates.map((g) => ({
        ...g,
        open: false,
        openAmount: 0
      })),
      switches: def.switches.map((s) => ({
        ...s,
        active: false,
        pulseAnim: 0,
        cooldown: 0
      })),
      hazards: def.hazards.map((h) => ({ ...h }))
    };
  }

  function initAtmosphere(worldW, worldH) {
    rainDrops = [];
    const dropCount = Math.floor((worldW / 960) * 125);
    for (let i = 0; i < dropCount; i++) {
      rainDrops.push({
        x: Math.random() * worldW,
        y: Math.random() * worldH,
        len: 12 + Math.random() * 14,
        speed: 480 + Math.random() * 240
      });
    }

    // Precompute decorative hillside paddy contours
    backgroundTerraces = [];
    const bands = 5;
    for (let b = 0; b < bands; b++) {
      const baseY = 175 + b * 82;
      const stalks = [];
      for (let sx = 12; sx < worldW; sx += 26 + (b % 2) * 8) {
        stalks.push({
          x: sx + (Math.random() - 0.5) * 8,
          h: 11 + Math.random() * 9,
          phase: Math.random() * Math.PI * 2
        });
      }
      backgroundTerraces.push({
        baseY,
        amp: 10 + b * 3,
        freq: 0.0055 + b * 0.0012,
        phase: b * 1.4,
        stalks
      });
    }
  }

  function loadLevel(index) {
    currentLevelIndex = index;
    level = cloneLevel(LEVEL_DEFS[index]);
    player = {
      x: level.spawn.x,
      y: level.spawn.y,
      w: 26,
      h: 38,
      vx: 0,
      vy: 0,
      facing: 1,
      grounded: false,
      coyoteTimer: 0,
      walkCycle: 0,
      squashX: 1,
      squashY: 1,
      standingConveyor: null,
      standingMoving: null
    };

    totalActivations = 0;
    nextRequiredOrder = 1;
    elapsedLevelTime = 0;
    waterY = level.waterStartY;
    waterRiseRate = level.waterRiseRate;
    particles = [];
    pulses = [];
    conduitSignals = [];
    jumpBufferTimer = 0;
    keys.clear();

    camera.x = Math.max(0, Math.min(level.width - VIEW_W, player.x - VIEW_W * 0.35));
    camera.y = Math.max(0, Math.min(level.height - VIEW_H, player.y - VIEW_H * 0.55));

    initAtmosphere(level.width, level.height);

    gameMode = "playing";
    showScreen(null);
    btnPause.disabled = false;
    btnRestart.disabled = false;
    updateHUD();
    updateTutorialBanner();

    if (level.waterRiseRate > 0) {
      showToast("Water Level Rising!", "warn", 2400);
    } else {
      showToast(`Level ${level.id}: ${level.name}`, "info", 1900);
    }
  }

  function renderLevelGrid() {
    levelGrid.innerHTML = "";
    LEVEL_DEFS.forEach((def, idx) => {
      const unlocked = def.id <= progress.unlocked;
      const done = Boolean(progress.completed[def.id]);
      const card = document.createElement("div");
      card.className = `level-card ${unlocked ? "unlocked" : "locked"}`;
      card.innerHTML = `
        <div class="level-card-top">
          <span class="level-num">Level ${def.id}</span>
          <span class="diff-badge ${def.diffClass}">${def.difficulty}</span>
        </div>
        <h3>${def.name}</h3>
        <p>${def.summary}</p>
        <div class="level-card-footer">
          <span class="level-state ${done ? "done" : ""}">
            ${done ? "✓ Completed (Replayable)" : unlocked ? "Unlocked" : "🔒 Locked"}
          </span>
          <button class="btn ${unlocked ? "btn-primary" : "btn-ghost"}" ${unlocked ? "" : "disabled"}>
            ${done ? "Replay" : unlocked ? "Play" : "Locked"}
          </button>
        </div>
      `;
      const playBtn = card.querySelector("button");
      if (unlocked) {
        playBtn.addEventListener("click", () => loadLevel(idx));
      }
      levelGrid.appendChild(card);
    });
  }

  function getNearestSwitch(maxDist = 78) {
    if (!level || !player) return null;
    const px = player.x + player.w / 2;
    const py = player.y + player.h / 2;
    let best = null;
    let bestDist = Infinity;
    for (const sw of level.switches) {
      const dx = px - sw.x;
      const dy = py - (sw.y - 22);
      const d = Math.hypot(dx, dy);
      if (d <= maxDist && d < bestDist) {
        best = sw;
        bestDist = d;
      }
    }
    return best;
  }

  function spawnPulseEffect(x, y, color = "#48e5d2") {
    pulses.push({ x, y, radius: 10, maxRadius: 95, alpha: 1, color });
    pulses.push({ x, y, radius: 4, maxRadius: 62, alpha: 0.9, color: "#ffffff" });
    for (let i = 0; i < 18; i++) {
      const angle = (Math.PI * 2 * i) / 18 + (Math.random() - 0.5) * 0.25;
      const speed = 75 + Math.random() * 145;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 20,
        life: 0.35 + Math.random() * 0.25,
        maxLife: 0.6,
        size: 2 + Math.random() * 2.5,
        color
      });
    }
  }

  function spawnConduitSignal(sw, targetId, color) {
    const gate = level.gates.find((g) => g.id === targetId);
    const mp = level.movingPlatforms.find((m) => m.id === targetId);
    const target = gate
      ? { x: gate.x + gate.w / 2, y: gate.y + gate.h / 2 }
      : mp
        ? { x: mp.x + mp.w / 2, y: mp.y + mp.h / 2 }
        : null;
    if (!target) return;
    conduitSignals.push({
      sx: sw.x,
      sy: sw.y - 22,
      tx: target.x,
      ty: target.y,
      t: 0,
      color
    });
  }

  function activateSolenoid(sw) {
    if (!sw || sw.cooldown > 0 || gameMode !== "playing") return;
    sw.cooldown = 0.32;

    // Sequential check for Levels 3 and 4 on unactivated switches
    if (level.requireOrder && !sw.active && sw.order !== nextRequiredOrder) {
      SoundFX.error();
      spawnPulseEffect(sw.x, sw.y - 22, "#ff6b6b");
      showToast(`Wrong Sequence! Activate Switch #${nextRequiredOrder} first`, "danger", 2100);
      return;
    }

    const wasActive = sw.active;
    totalActivations += 1;
    totalCampaignPulses += 1;
    sw.pulseAnim = 1;
    SoundFX.solenoid();

    let openedGate = false;
    let closedGate = false;

    if (level.allowToggleSwitch) {
      sw.active = !sw.active;
      for (const tid of sw.targets) {
        const gate = level.gates.find((g) => g.id === tid);
        if (gate) {
          gate.open = sw.active;
          if (gate.open) openedGate = true;
          else closedGate = true;
          spawnConduitSignal(sw, tid, sw.active ? "#57d98b" : "#f5b942");
        }
      }
    } else {
      if (!wasActive) {
        sw.active = true;
        if (level.requireOrder) {
          nextRequiredOrder += 1;
        }
        for (const tid of sw.targets) {
          const gate = level.gates.find((g) => g.id === tid);
          if (gate) {
            if (!gate.requireAllSwitches || level.switches.every((s) => s.active)) {
              gate.open = true;
              openedGate = true;
              spawnConduitSignal(sw, tid, "#57d98b");
            }
          }
          const mp = level.movingPlatforms.find((m) => m.id === tid);
          if (mp) {
            mp.powered = true;
            spawnConduitSignal(sw, tid, "#48e5d2");
          }
        }
        // Check if any requireAllSwitches gate just became unlocked
        for (const gate of level.gates) {
          if (gate.requireAllSwitches && !gate.open && level.switches.every((s) => s.active)) {
            gate.open = true;
            openedGate = true;
            spawnConduitSignal(sw, gate.id, "#57d98b");
          }
        }
        if (level.waterAccelPerSwitch > 0) {
          waterRiseRate += level.waterAccelPerSwitch;
        }
      }
    }

    spawnPulseEffect(sw.x, sw.y - 22, "#48e5d2");

    // Every 3rd solenoid activation reverses conveyor directions
    let reversedConveyors = false;
    if (totalActivations % 3 === 0 && level.conveyors.length > 0) {
      for (const conv of level.conveyors) {
        conv.dir *= -1;
        conv.flash = 1;
        spawnPulseEffect(conv.x + conv.w / 2, conv.y + conv.h / 2, "#f5b942");
      }
      reversedConveyors = true;
      SoundFX.reverse();
    } else if (openedGate) {
      SoundFX.gateOpen();
    }

    // Prioritize clear required HUD messages
    if (reversedConveyors) {
      showToast("Conveyors Reversed! (3rd Pulse)", "warn", 2300);
    } else if (openedGate) {
      showToast("Pin-Lock Opened!", "info", 1900);
    } else if (closedGate) {
      showToast("Pin-Lock Closed!", "warn", 1700);
    } else if (!wasActive && level.waterAccelPerSwitch > 0) {
      showToast("Water Level Rising!", "warn", 2000);
    } else {
      showToast("Solenoid Activated!", "info", 1600);
    }

    updateHUD();
    updateTutorialBanner();
  }

  function updateTutorialBanner() {
    if (!level || level.id !== 1 || gameMode !== "playing") {
      tutorialBanner.classList.add("hidden");
      return;
    }
    tutorialBanner.classList.remove("hidden");
    const s1 = level.switches[0];
    if (!s1.active) {
      tutorialBanner.innerHTML =
        "<strong>Tutorial:</strong> Use <b>A/D</b> or <b>←/→</b> to move, <b>W/Space/↑</b> to jump. Reach the glowing Solenoid Switch and press <b>E</b> (or click it) to unlock the gate!";
    } else {
      tutorialBanner.innerHTML =
        "<strong>Pin-Lock Opened!</strong> Jump onto the upper right terrace and enter the glowing <b>Sluice Exit</b>.";
    }
  }

  function updateHUD() {
    if (!level) {
      hudLevel.textContent = "—";
      hudPulses.textContent = "0";
      hudSwitches.textContent = "0 / 0";
      hudWaterFill.style.width = "0%";
      hudWaterText.textContent = "Calm";
      hudStatus.textContent = "Ready";
      hudStatus.className = "hud-value status-badge";
      hudCycleDots.forEach((d) => d.classList.remove("lit"));
      return;
    }

    hudLevel.textContent = `${level.id}/4 · ${level.name}`;
    hudPulses.textContent = String(totalActivations);

    const cycleMod = totalActivations % 3;
    const litCount = totalActivations > 0 && cycleMod === 0 ? 3 : cycleMod;
    hudCycleDots.forEach((dot, idx) => {
      dot.classList.toggle("lit", idx < litCount);
    });

    const activeCount = level.switches.filter((s) => s.active).length;
    hudSwitches.textContent = `${activeCount} / ${level.switches.length}`;

    const totalRange = level.height - (level.exit.y - 20);
    const currentDepth = Math.max(0, level.height - waterY);
    const pct = Math.min(100, Math.max(0, Math.round((currentDepth / totalRange) * 100)));
    hudWaterFill.style.width = `${pct}%`;

    const waterDist = waterY - (player.y + player.h);
    const dangerClose = waterDist < 95 && level.waterRiseRate > 0;
    hudWaterFill.classList.toggle("danger", dangerClose);

    if (level.waterRiseRate <= 0) {
      hudWaterText.textContent = "Calm";
    } else {
      hudWaterText.textContent = `${pct}% (+${waterRiseRate.toFixed(1)})`;
    }

    if (gameMode === "paused") {
      hudStatus.textContent = "Paused";
      hudStatus.className = "hud-value status-badge warn";
    } else if (gameMode === "gameover") {
      hudStatus.textContent = "Submerged";
      hudStatus.className = "hud-value status-badge danger";
    } else if (gameMode === "complete" || gameMode === "victory") {
      hudStatus.textContent = "Completed";
      hudStatus.className = "hud-value status-badge";
    } else if (dangerClose) {
      hudStatus.textContent = "Water Close!";
      hudStatus.className = "hud-value status-badge danger";
    } else if (getNearestSwitch(78)) {
      hudStatus.textContent = "Near Switch [E]";
      hudStatus.className = "hud-value status-badge warn";
    } else {
      hudStatus.textContent = "Active";
      hudStatus.className = "hud-value status-badge";
    }
  }

  function triggerGameOver(reason) {
    if (gameMode !== "playing") return;
    gameMode = "gameover";
    SoundFX.lose();
    gameoverReason.textContent = reason;
    tutorialBanner.classList.add("hidden");
    showScreen("gameover");
    updateHUD();
  }

  function triggerLevelComplete() {
    if (gameMode !== "playing") return;
    SoundFX.win();
    tutorialBanner.classList.add("hidden");

    progress.completed[level.id] = true;
    if (level.id >= progress.unlocked && level.id < LEVEL_DEFS.length) {
      progress.unlocked = level.id + 1;
    }
    saveProgress();

    showToast("Level Completed!", "info", 2200);

    if (level.id === LEVEL_DEFS.length) {
      gameMode = "victory";
      victoryPulses.textContent = String(totalActivations);
      victoryTime.textContent = `${elapsedLevelTime.toFixed(1)}s`;
      victoryTotalPulses.textContent = String(totalCampaignPulses);
      showScreen("victory");
    } else {
      gameMode = "complete";
      completeMessage.textContent = `Terrace ${level.id} (${level.name}) sluice unlocked! Level ${level.id + 1} is now ready.`;
      completePulses.textContent = String(totalActivations);
      completeTime.textContent = `${elapsedLevelTime.toFixed(1)}s`;
      showScreen("complete");
    }
    updateHUD();
  }

  function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  function getSolidRects() {
    const solids = [];
    for (const p of level.platforms) {
      solids.push({ x: p.x, y: p.y, w: p.w, h: p.h, type: "platform", ref: p });
    }
    for (const c of level.conveyors) {
      solids.push({ x: c.x, y: c.y, w: c.w, h: c.h, type: "conveyor", ref: c });
    }
    for (const m of level.movingPlatforms) {
      solids.push({ x: m.x, y: m.y, w: m.w, h: m.h, type: "moving", ref: m });
    }
    for (const g of level.gates) {
      if (g.openAmount < 0.85) {
        const currentH = g.h * (1 - g.openAmount);
        solids.push({ x: g.x, y: g.y, w: g.w, h: currentH, type: "gate", ref: g });
      }
    }
    return solids;
  }

  function updateLevel(dt) {
    elapsedLevelTime += dt;
    globalAnimTime += dt;

    // Monsoon lightning in harder levels
    if (level.id >= 3) {
      lightningCooldown -= dt;
      if (lightningCooldown <= 0) {
        lightningAlpha = 0.35;
        lightningCooldown = 7 + Math.random() * 9;
      }
      lightningAlpha = Math.max(0, lightningAlpha - dt * 1.4);
    } else {
      lightningAlpha = 0;
    }

    // Animate switches & gates
    for (const sw of level.switches) {
      if (sw.cooldown > 0) sw.cooldown = Math.max(0, sw.cooldown - dt);
      if (sw.pulseAnim > 0) sw.pulseAnim = Math.max(0, sw.pulseAnim - dt * 2.5);
    }
    for (const g of level.gates) {
      const target = g.open ? 1 : 0;
      g.openAmount += (target - g.openAmount) * Math.min(1, dt * 7.5);
    }

    // Update conveyors
    for (const c of level.conveyors) {
      c.offset = (c.offset + c.dir * c.speed * dt) % 24;
      if (c.flash > 0) c.flash = Math.max(0, c.flash - dt * 2.2);
    }

    // Update moving platforms & record frame delta
    for (const m of level.movingPlatforms) {
      m.dx = 0;
      m.dy = 0;
      if (!m.powered) continue;
      const prevX = m.x;
      const prevY = m.y;
      const dist = Math.hypot(m.endX - m.startX, m.endY - m.startY);
      if (dist > 0) {
        m.t += (m.speed / dist) * m.dir * dt;
        if (m.t >= 1) {
          m.t = 1;
          m.dir = -1;
        } else if (m.t <= 0) {
          m.t = 0;
          m.dir = 1;
        }
        // Smooth ease near endpoints
        const smooth = m.t * m.t * (3 - 2 * m.t);
        m.x = m.startX + (m.endX - m.startX) * smooth;
        m.y = m.startY + (m.endY - m.startY) * smooth;
        m.dx = m.x - prevX;
        m.dy = m.y - prevY;
      }
    }

    // Update oscillating hazards
    for (const h of level.hazards) {
      if (h.kind === "orb") {
        h.x += h.dir * h.speed * dt;
        if (h.x >= h.maxX) {
          h.x = h.maxX;
          h.dir = -1;
        } else if (h.x <= h.minX) {
          h.x = h.minX;
          h.dir = 1;
        }
      }
    }

    // Carry player on moving or conveyor platform
    if (player.grounded && player.standingMoving) {
      player.x += player.standingMoving.dx;
      player.y += player.standingMoving.dy;
    }
    if (player.grounded && player.standingConveyor) {
      player.x += player.standingConveyor.dir * player.standingConveyor.speed * dt;
    }

    // Player horizontal input
    const moveLeft = keys.has("ArrowLeft") || keys.has("KeyA");
    const moveRight = keys.has("ArrowRight") || keys.has("KeyD");
    const inputX = (moveRight ? 1 : 0) - (moveLeft ? 1 : 0);

    if (inputX !== 0) {
      player.facing = inputX;
      const accel = player.grounded ? PHYSICS.groundAccel : PHYSICS.airAccel;
      player.vx += inputX * accel * dt;
      if (Math.abs(player.vx) > PHYSICS.moveSpeed) {
        player.vx = inputX * PHYSICS.moveSpeed;
      }
    } else {
      const decel = player.grounded ? PHYSICS.groundDecel : PHYSICS.airDecel;
      if (Math.abs(player.vx) <= decel * dt) {
        player.vx = 0;
      } else {
        player.vx -= Math.sign(player.vx) * decel * dt;
      }
    }

    // Coyote & Jump Buffer
    if (player.grounded) {
      player.coyoteTimer = PHYSICS.coyoteTime;
    } else {
      player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
    }
    if (jumpBufferTimer > 0) {
      jumpBufferTimer = Math.max(0, jumpBufferTimer - dt);
    }

    if (jumpBufferTimer > 0 && player.coyoteTimer > 0) {
      player.vy = PHYSICS.jumpVelocity;
      player.grounded = false;
      player.coyoteTimer = 0;
      jumpBufferTimer = 0;
      player.squashX = 0.82;
      player.squashY = 1.18;
      SoundFX.jump();
    }

    // Gravity
    player.vy = Math.min(PHYSICS.maxFallSpeed, player.vy + PHYSICS.gravity * dt);

    const solids = getSolidRects();

    // Horizontal Move + Collision
    player.x += player.vx * dt;
    if (player.x < 4) {
      player.x = 4;
      player.vx = 0;
    } else if (player.x + player.w > level.width - 4) {
      player.x = level.width - 4 - player.w;
      player.vx = 0;
    }
    for (const s of solids) {
      if (rectsOverlap(player.x, player.y, player.w, player.h, s.x, s.y, s.w, s.h)) {
        if (player.vx > 0) {
          player.x = s.x - player.w;
        } else if (player.vx < 0) {
          player.x = s.x + s.w;
        }
        player.vx = 0;
      }
    }

    // Vertical Move + Collision
    const wasGrounded = player.grounded;
    player.grounded = false;
    player.standingConveyor = null;
    player.standingMoving = null;

    player.y += player.vy * dt;
    for (const s of solids) {
      if (rectsOverlap(player.x, player.y, player.w, player.h, s.x, s.y, s.w, s.h)) {
        if (player.vy >= 0) {
          player.y = s.y - player.h;
          if (!wasGrounded && player.vy > 220) {
            player.squashX = 1.22;
            player.squashY = 0.78;
          }
          player.vy = 0;
          player.grounded = true;
          if (s.type === "conveyor") player.standingConveyor = s.ref;
          if (s.type === "moving") player.standingMoving = s.ref;
        } else if (player.vy < 0) {
          player.y = s.y + s.h;
          player.vy = 0;
        }
      }
    }

    // Visual squash/stretch & walk cycle
    player.squashX += (1 - player.squashX) * Math.min(1, dt * 14);
    player.squashY += (1 - player.squashY) * Math.min(1, dt * 14);
    if (player.grounded && Math.abs(player.vx) > 15) {
      player.walkCycle += dt * (Math.abs(player.vx) * 0.055);
    }

    // Rising water
    if (waterRiseRate > 0) {
      waterY -= waterRiseRate * dt;
    }

    // Lose Conditions
    if (player.y + player.h > waterY + 6) {
      triggerGameOver(
        waterRiseRate > 0
          ? "The rising monsoon floodwater reached you!"
          : "You fell into the deep terrace sluice channel!"
      );
      return;
    }
    if (player.y > level.height + 60) {
      triggerGameOver("You fell outside the terrace boundary!");
      return;
    }

    for (const h of level.hazards) {
      if (h.kind === "spikes") {
        if (rectsOverlap(player.x + 3, player.y + 4, player.w - 6, player.h - 4, h.x + 3, h.y + 2, h.w - 6, h.h - 2)) {
          triggerGameOver("You struck a serrated sluice grate hazard!");
          return;
        }
      } else if (h.kind === "orb") {
        const cx = player.x + player.w / 2;
        const cy = player.y + player.h / 2;
        if (Math.hypot(cx - h.x, cy - h.y) < h.radius + 12) {
          triggerGameOver("You were shocked by a stray solenoid discharge orb!");
          return;
        }
      }
    }

    // Win Condition: all switches active + any final gate open + reach exit archway
    const allSwitchesActive = level.switches.every((s) => s.active);
    const ex = level.exit;
    if (
      allSwitchesActive &&
      rectsOverlap(player.x, player.y, player.w, player.h, ex.x - 24, ex.y - 68, 48, 68)
    ) {
      triggerLevelComplete();
      return;
    }

    // Smooth camera follow
    const targetCamX = Math.max(0, Math.min(level.width - VIEW_W, player.x + player.w / 2 - VIEW_W * 0.45));
    const targetCamY = Math.max(0, Math.min(level.height - VIEW_H, player.y + player.h / 2 - VIEW_H * 0.52));
    camera.x += (targetCamX - camera.x) * Math.min(1, dt * 7);
    camera.y += (targetCamY - camera.y) * Math.min(1, dt * 7);

    // Rain & VFX
    for (const d of rainDrops) {
      d.x -= d.speed * 0.22 * dt;
      d.y += d.speed * dt;
      if (d.y > waterY) {
        d.y = -20;
        d.x = Math.random() * (level.width + 120);
      }
      if (d.x < -30) d.x = level.width + 30;
    }

    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i];
      p.radius += 210 * dt;
      p.alpha = Math.max(0, 1 - p.radius / p.maxRadius);
      if (p.alpha <= 0) pulses.splice(i, 1);
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 320 * dt;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    for (let i = conduitSignals.length - 1; i >= 0; i--) {
      conduitSignals[i].t += dt * 2.4;
      if (conduitSignals[i].t >= 1) conduitSignals.splice(i, 1);
    }

    updateHUD();
  }

  // Rendering Helpers
  function drawBackground() {
    // Monsoon Sky Gradient
    const skyGrad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    skyGrad.addColorStop(0, "#0b2029");
    skyGrad.addColorStop(0.5, "#173c46");
    skyGrad.addColorStop(1, "#27585d");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    // Distant misty mountains (parallax)
    ctx.fillStyle = "rgba(15, 39, 46, 0.72)";
    ctx.beginPath();
    ctx.moveTo(0, VIEW_H);
    for (let x = 0; x <= VIEW_W; x += 60) {
      const h = 155 + Math.sin(x * 0.008 + 0.5) * 45 + Math.cos(x * 0.017) * 22;
      ctx.lineTo(x, h);
    }
    ctx.lineTo(VIEW_W, VIEW_H);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.translate(-camera.x * 0.45, -camera.y * 0.35);

    // Layered Green Hillside Paddy Terraces
    const terraceColors = ["#18443b", "#1d5243", "#226149", "#28724f", "#2e7f54"];
    backgroundTerraces.forEach((band, idx) => {
      ctx.fillStyle = terraceColors[idx % terraceColors.length];
      ctx.beginPath();
      ctx.moveTo(-40, level.height + 80);
      for (let x = -40; x <= level.width + 60; x += 32) {
        const y = band.baseY + Math.sin(x * band.freq + band.phase) * band.amp;
        ctx.lineTo(x, y);
      }
      ctx.lineTo(level.width + 60, level.height + 80);
      ctx.closePath();
      ctx.fill();

      // Shimmering paddy water rim along each terrace contour
      ctx.strokeStyle = "rgba(116, 224, 212, 0.2)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = -40; x <= level.width + 60; x += 32) {
        const y = band.baseY + Math.sin(x * band.freq + band.phase) * band.amp + 4;
        if (x === -40) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Swaying rice stalks
      ctx.strokeStyle = "rgba(128, 224, 146, 0.35)";
      ctx.lineWidth = 1.5;
      for (const s of band.stalks) {
        const base = band.baseY + Math.sin(s.x * band.freq + band.phase) * band.amp;
        const sway = Math.sin(globalAnimTime * 2.6 + s.phase) * 3.5;
        ctx.beginPath();
        ctx.moveTo(s.x, base + 2);
        ctx.quadraticCurveTo(s.x + sway * 0.5, base - s.h * 0.5, s.x + sway, base - s.h);
        ctx.stroke();
      }
    });

    ctx.restore();
  }

  function drawConduits() {
    for (const sw of level.switches) {
      for (const tid of sw.targets) {
        const gate = level.gates.find((g) => g.id === tid);
        const mp = level.movingPlatforms.find((m) => m.id === tid);
        const tx = gate ? gate.x + gate.w / 2 : mp ? mp.x + mp.w / 2 : null;
        const ty = gate ? gate.y + gate.h / 2 : mp ? mp.y + mp.h / 2 : null;
        if (tx === null) continue;

        ctx.save();
        ctx.strokeStyle = sw.active ? "rgba(72, 229, 210, 0.55)" : "rgba(198, 152, 74, 0.3)";
        ctx.lineWidth = 3;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.moveTo(sw.x, sw.y - 20);
        const midX = (sw.x + tx) / 2;
        ctx.lineTo(midX, sw.y - 20);
        ctx.lineTo(midX, ty);
        ctx.lineTo(tx, ty);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Active traveling pulse dots along conduits
    for (const sig of conduitSignals) {
      const midX = (sig.sx + sig.tx) / 2;
      let px, py;
      if (sig.t < 0.33) {
        const u = sig.t / 0.33;
        px = sig.sx + (midX - sig.sx) * u;
        py = sig.sy;
      } else if (sig.t < 0.66) {
        const u = (sig.t - 0.33) / 0.33;
        px = midX;
        py = sig.sy + (sig.ty - sig.sy) * u;
      } else {
        const u = (sig.t - 0.66) / 0.34;
        px = midX + (sig.tx - midX) * u;
        py = sig.ty;
      }
      ctx.fillStyle = sig.color;
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlatforms() {
    for (const p of level.platforms) {
      if (p.kind === "wood") {
        // Wooden bridge deck
        const grad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
        grad.addColorStop(0, "#8f5f38");
        grad.addColorStop(1, "#59381f");
        ctx.fillStyle = grad;
        ctx.fillRect(p.x, p.y, p.w, p.h);

        ctx.strokeStyle = "#3c2412";
        ctx.lineWidth = 2;
        ctx.strokeRect(p.x, p.y, p.w, p.h);

        // Wood plank seams
        ctx.strokeStyle = "rgba(44, 24, 10, 0.55)";
        ctx.lineWidth = 1.5;
        for (let sx = p.x + 22; sx < p.x + p.w - 8; sx += 24) {
          ctx.beginPath();
          ctx.moveTo(sx, p.y);
          ctx.lineTo(sx, p.y + p.h);
          ctx.stroke();
        }
      } else {
        // Stone / earthen terrace with mossy grass top
        const grad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.h);
        grad.addColorStop(0, "#4c6260");
        grad.addColorStop(0.25, "#384b4d");
        grad.addColorStop(1, "#223034");
        ctx.fillStyle = grad;
        ctx.fillRect(p.x, p.y, p.w, p.h);

        // Stone block detail lines
        ctx.strokeStyle = "rgba(18, 30, 34, 0.55)";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(p.x, p.y, p.w, p.h);

        // Lush terrace grass cap
        const grassGrad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + 8);
        grassGrad.addColorStop(0, "#67d678");
        grassGrad.addColorStop(1, "#2c8a4c");
        ctx.fillStyle = grassGrad;
        ctx.fillRect(p.x, p.y, p.w, 8);
      }
    }

    // Moving Platforms
    for (const m of level.movingPlatforms) {
      // Guide rail track
      ctx.save();
      ctx.strokeStyle = m.powered ? "rgba(72, 229, 210, 0.4)" : "rgba(255, 255, 255, 0.16)";
      ctx.lineWidth = 3;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(m.startX + m.w / 2, m.startY + m.h / 2);
      ctx.lineTo(m.endX + m.w / 2, m.endY + m.h / 2);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = m.powered ? "#296975" : "#3b474d";
      ctx.fillRect(m.x, m.y, m.w, m.h);
      ctx.strokeStyle = m.powered ? "#48e5d2" : "#708088";
      ctx.lineWidth = 2;
      ctx.strokeRect(m.x, m.y, m.w, m.h);

      // Indicator LEDs
      ctx.fillStyle = m.powered ? "#57d98b" : "#f5b942";
      ctx.beginPath();
      ctx.arc(m.x + 12, m.y + m.h / 2, 4, 0, Math.PI * 2);
      ctx.arc(m.x + m.w - 12, m.y + m.h / 2, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Conveyor Platforms
    for (const c of level.conveyors) {
      const baseColor = c.flash > 0 ? "#8a6d29" : "#283f4a";
      ctx.fillStyle = baseColor;
      ctx.fillRect(c.x, c.y, c.w, c.h);

      ctx.strokeStyle = c.dir > 0 ? "#48e5d2" : "#f5b942";
      ctx.lineWidth = 2;
      ctx.strokeRect(c.x, c.y, c.w, c.h);

      // Animated directional chevrons
      ctx.save();
      ctx.beginPath();
      ctx.rect(c.x + 4, c.y + 2, c.w - 8, c.h - 4);
      ctx.clip();

      ctx.strokeStyle = c.dir > 0 ? "#6df7e6" : "#ffd166";
      ctx.lineWidth = 2.2;
      const step = 24;
      const start = c.x - step + ((c.offset % step) + step) % step;
      for (let ax = start; ax < c.x + c.w + step; ax += step) {
        const cy = c.y + c.h / 2;
        ctx.beginPath();
        if (c.dir > 0) {
          ctx.moveTo(ax - 5, cy - 5);
          ctx.lineTo(ax + 3, cy);
          ctx.lineTo(ax - 5, cy + 5);
        } else {
          ctx.moveTo(ax + 5, cy - 5);
          ctx.lineTo(ax - 3, cy);
          ctx.lineTo(ax + 5, cy + 5);
        }
        ctx.stroke();
      }
      ctx.restore();

      // End Rollers
      [c.x + 8, c.x + c.w - 8].forEach((rx) => {
        ctx.fillStyle = "#c99a49";
        ctx.beginPath();
        ctx.arc(rx, c.y + c.h / 2, 6, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  }

  function drawGatesAndExit() {
    // Exit Sluice Archway
    const ex = level.exit;
    const unlocked = level.switches.every((s) => s.active);

    ctx.save();
    ctx.fillStyle = "#314347";
    ctx.fillRect(ex.x - 28, ex.y - 74, 56, 74);
    ctx.strokeStyle = unlocked ? "#57d98b" : "#788d91";
    ctx.lineWidth = 2.5;
    ctx.strokeRect(ex.x - 28, ex.y - 74, 56, 74);

    // Portal interior
    if (unlocked) {
      const pGrad = ctx.createRadialGradient(ex.x, ex.y - 34, 4, ex.x, ex.y - 34, 34);
      pGrad.addColorStop(0, "#d7fff5");
      pGrad.addColorStop(0.5, "#48e5d2");
      pGrad.addColorStop(1, "#125c57");
      ctx.fillStyle = pGrad;
    } else {
      ctx.fillStyle = "#142126";
    }
    ctx.fillRect(ex.x - 18, ex.y - 62, 36, 62);

    ctx.fillStyle = unlocked ? "#e9fff9" : "#98b0b3";
    ctx.font = "bold 10px Segoe UI, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(unlocked ? "EXIT" : "LOCKED", ex.x, ex.y - 80);
    ctx.restore();

    // Pin-Lock Gates
    for (const g of level.gates) {
      const currentH = g.h * (1 - g.openAmount);
      // Gate frame header
      ctx.fillStyle = "#4d5e63";
      ctx.fillRect(g.x - 3, g.y - 10, g.w + 6, 10);

      if (currentH > 2) {
        const gateGrad = ctx.createLinearGradient(g.x, g.y, g.x + g.w, g.y);
        gateGrad.addColorStop(0, "#75878c");
        gateGrad.addColorStop(0.5, "#9fb1b5");
        gateGrad.addColorStop(1, "#55666b");
        ctx.fillStyle = gateGrad;
        ctx.fillRect(g.x, g.y, g.w, currentH);

        // Pin-lock horizontal bolts
        ctx.fillStyle = g.open ? "#57d98b" : "#ff6b6b";
        for (let py = g.y + 14; py < g.y + currentH - 8; py += 22) {
          ctx.fillRect(g.x + 3, py, g.w - 6, 6);
        }
      }

      // Status Crystal
      ctx.fillStyle = g.open ? "#57d98b" : "#ff6b6b";
      ctx.beginPath();
      ctx.arc(g.x + g.w / 2, g.y - 5, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSwitches() {
    const nearest = getNearestSwitch(78);
    for (const sw of level.switches) {
      const cx = sw.x;
      const baseY = sw.y;

      // Pedestal
      ctx.fillStyle = "#3f4f54";
      ctx.fillRect(cx - 14, baseY - 12, 28, 12);
      // Copper solenoid coil cylinder
      ctx.fillStyle = "#b87333";
      ctx.fillRect(cx - 9, baseY - 30, 18, 18);
      ctx.strokeStyle = "#f2b263";
      ctx.lineWidth = 1.5;
      for (let cy = baseY - 27; cy <= baseY - 15; cy += 4) {
        ctx.beginPath();
        ctx.moveTo(cx - 9, cy);
        ctx.lineTo(cx + 9, cy);
        ctx.stroke();
      }

      // Magnetic Core Orb
      const glow = sw.active ? "#48e5d2" : "#f5b942";
      const orbRadius = 8 + sw.pulseAnim * 4;
      ctx.save();
      ctx.shadowColor = glow;
      ctx.shadowBlur = sw.active ? 16 : 9;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, baseY - 36, orbRadius, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Label badge (order number or S1/S2)
      ctx.fillStyle = "#081c24";
      ctx.font = "bold 10px Segoe UI, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(sw.label, cx, baseY - 36);
      ctx.textBaseline = "alphabetic";

      // Interactive [E] prompt when player is nearby
      if (nearest && nearest.id === sw.id && gameMode === "playing") {
        const bob = Math.sin(globalAnimTime * 6) * 2.5;
        ctx.fillStyle = "rgba(8, 24, 31, 0.92)";
        ctx.strokeStyle = "#48e5d2";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(cx - 32, baseY - 70 + bob, 64, 20, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#e8fffb";
        ctx.font = "bold 11px Segoe UI, sans-serif";
        ctx.fillText("[E] Pulse", cx, baseY - 56 + bob);
      }
    }
  }

  function drawHazards() {
    for (const h of level.hazards) {
      if (h.kind === "spikes") {
        ctx.fillStyle = "#d9534f";
        ctx.strokeStyle = "#ffadad";
        ctx.lineWidth = 1.2;
        const count = Math.max(2, Math.floor(h.w / 10));
        const sw = h.w / count;
        for (let i = 0; i < count; i++) {
          const sx = h.x + i * sw;
          ctx.beginPath();
          ctx.moveTo(sx, h.y + h.h);
          ctx.lineTo(sx + sw / 2, h.y);
          ctx.lineTo(sx + sw, h.y + h.h);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      } else if (h.kind === "orb") {
        ctx.save();
        ctx.shadowColor = "#ff6b6b";
        ctx.shadowBlur = 14;
        ctx.fillStyle = "#ff5c5c";
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#ffe3a3";
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  function drawPlayer() {
    const cx = player.x + player.w / 2;
    const bottomY = player.y + player.h;

    ctx.save();
    ctx.translate(cx, bottomY);
    ctx.scale(player.squashX, player.squashY);

    const swing = player.grounded && Math.abs(player.vx) > 15 ? Math.sin(player.walkCycle) * 5 : 0;

    // Legs
    ctx.strokeStyle = "#1b2e36";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-4, -12);
    ctx.lineTo(-4 - swing, 0);
    ctx.moveTo(4, -12);
    ctx.lineTo(4 + swing, 0);
    ctx.stroke();

    // Brass Solenoid Backpack
    const packX = player.facing > 0 ? -13 : 5;
    ctx.fillStyle = "#c98b3a";
    ctx.fillRect(packX, -28, 8, 15);
    ctx.fillStyle = "#48e5d2";
    ctx.fillRect(packX + 2, -25, 4, 4);

    // Tunic / Torso
    ctx.fillStyle = "#267c72";
    ctx.beginPath();
    ctx.roundRect(-9, -29, 18, 18, 4);
    ctx.fill();

    // Head
    ctx.fillStyle = "#f2cfb1";
    ctx.beginPath();
    ctx.arc(0, -33, 6.5, 0, Math.PI * 2);
    ctx.fill();

    // Eye
    ctx.fillStyle = "#12242b";
    ctx.beginPath();
    ctx.arc(player.facing * 3, -33.5, 1.4, 0, Math.PI * 2);
    ctx.fill();

    // Woven Bamboo Monsoon Hat
    ctx.fillStyle = "#d9b36c";
    ctx.strokeStyle = "#8a662b";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-16, -35);
    ctx.lineTo(0, -45);
    ctx.lineTo(16, -35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  function drawWater() {
    const startX = Math.floor(camera.x / 20) * 20 - 20;
    const endX = camera.x + VIEW_W + 40;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(startX, level.height + 60);
    for (let x = startX; x <= endX; x += 20) {
      const wave = Math.sin(x * 0.035 + globalAnimTime * 4) * 3.5 + Math.cos(x * 0.02 - globalAnimTime * 2.5) * 2;
      ctx.lineTo(x, waterY + wave);
    }
    ctx.lineTo(endX, level.height + 60);
    ctx.closePath();

    const wGrad = ctx.createLinearGradient(0, waterY, 0, level.height);
    wGrad.addColorStop(0, "rgba(43, 168, 212, 0.72)");
    wGrad.addColorStop(0.35, "rgba(21, 108, 148, 0.84)");
    wGrad.addColorStop(1, "rgba(8, 44, 66, 0.94)");
    ctx.fillStyle = wGrad;
    ctx.fill();

    // Foam surface line
    ctx.strokeStyle = "rgba(186, 244, 255, 0.85)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let x = startX; x <= endX; x += 20) {
      const wave = Math.sin(x * 0.035 + globalAnimTime * 4) * 3.5 + Math.cos(x * 0.02 - globalAnimTime * 2.5) * 2;
      if (x === startX) ctx.moveTo(x, waterY + wave);
      else ctx.lineTo(x, waterY + wave);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawWeatherAndVFX() {
    // Magnetic Pulses
    for (const p of pulses) {
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Electric Sparks
    for (const pt of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Monsoon Rain Streaks
    ctx.strokeStyle = "rgba(188, 232, 240, 0.34)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (const d of rainDrops) {
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(d.x - d.len * 0.22, d.y + d.len);
    }
    ctx.stroke();
  }

  function render() {
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);

    if (!level) {
      // Render atmospheric idle backdrop behind Title / Level Select screens
      const skyGrad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
      skyGrad.addColorStop(0, "#0b2029");
      skyGrad.addColorStop(1, "#214f55");
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      return;
    }

    drawBackground();

    ctx.save();
    ctx.translate(-camera.x, -camera.y);
    drawConduits();
    drawPlatforms();
    drawGatesAndExit();
    drawSwitches();
    drawHazards();
    drawPlayer();
    drawWater();
    drawWeatherAndVFX();
    ctx.restore();

    if (lightningAlpha > 0) {
      ctx.fillStyle = `rgba(220, 248, 255, ${lightningAlpha})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  function gameLoop(timestamp) {
    if (!lastTimestamp) lastTimestamp = timestamp;
    const rawDt = (timestamp - lastTimestamp) / 1000;
    lastTimestamp = timestamp;
    const dt = Math.min(0.033, Math.max(0, rawDt));

    if (gameMode === "playing") {
      updateLevel(dt);
    } else if (level) {
      globalAnimTime += dt;
    }

    render();
    requestAnimationFrame(gameLoop);
  }

  // Controls & UI Event Listeners
  window.addEventListener("keydown", (e) => {
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }

    if (e.code === "KeyR" && level && (gameMode === "playing" || gameMode === "paused" || gameMode === "gameover")) {
      loadLevel(currentLevelIndex);
      return;
    }

    if ((e.code === "KeyP" || e.code === "Escape") && (gameMode === "playing" || gameMode === "paused")) {
      togglePause();
      return;
    }

    if (gameMode !== "playing") return;

    if (!e.repeat && (e.code === "Space" || e.code === "KeyW" || e.code === "ArrowUp")) {
      jumpBufferTimer = PHYSICS.jumpBuffer;
    }

    if (!e.repeat && e.code === "KeyE") {
      const sw = getNearestSwitch(78);
      if (sw) {
        activateSolenoid(sw);
      } else {
        showToast("Move closer to a solenoid switch to activate it", "warn", 1400);
      }
    }

    keys.add(e.code);
  });

  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
  });

  window.addEventListener("blur", () => {
    keys.clear();
  });

  // Mouse Support on Canvas (click nearby switches)
  canvas.addEventListener("click", (e) => {
    if (gameMode !== "playing" || !level) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = VIEW_W / rect.width;
    const scaleY = VIEW_H / rect.height;
    const worldX = (e.clientX - rect.left) * scaleX + camera.x;
    const worldY = (e.clientY - rect.top) * scaleY + camera.y;

    for (const sw of level.switches) {
      const distToClick = Math.hypot(worldX - sw.x, worldY - (sw.y - 24));
      if (distToClick <= 38) {
        const px = player.x + player.w / 2;
        const py = player.y + player.h / 2;
        const distToPlayer = Math.hypot(px - sw.x, py - (sw.y - 22));
        if (distToPlayer <= 115) {
          activateSolenoid(sw);
        } else {
          showToast("Move closer to pulse this solenoid!", "warn", 1500);
        }
        return;
      }
    }
  });

  function togglePause() {
    if (gameMode === "playing") {
      gameMode = "paused";
      keys.clear();
      showScreen("pause");
      updateHUD();
    } else if (gameMode === "paused") {
      gameMode = "playing";
      showScreen(null);
      updateHUD();
    }
  }

  function openLevelSelect() {
    renderLevelGrid();
    gameMode = "levels";
    btnPause.disabled = true;
    btnRestart.disabled = true;
    showScreen("levels");
    tutorialBanner.classList.add("hidden");
  }

  // Button Bindings
  document.getElementById("btn-start").addEventListener("click", () => {
    totalCampaignPulses = 0;
    loadLevel(0);
  });
  document.getElementById("btn-open-levels").addEventListener("click", openLevelSelect);
  document.getElementById("btn-back-title").addEventListener("click", () => {
    gameMode = "title";
    btnPause.disabled = true;
    btnRestart.disabled = true;
    showScreen("title");
  });

  btnSound.addEventListener("click", () => SoundFX.toggle());
  btnPause.addEventListener("click", togglePause);
  btnRestart.addEventListener("click", () => {
    if (level) loadLevel(currentLevelIndex);
  });
  btnLevelsTop.addEventListener("click", openLevelSelect);

  document.getElementById("btn-resume").addEventListener("click", togglePause);
  document.getElementById("btn-pause-restart").addEventListener("click", () => loadLevel(currentLevelIndex));
  document.getElementById("btn-pause-levels").addEventListener("click", openLevelSelect);

  document.getElementById("btn-next-level").addEventListener("click", () => {
    if (currentLevelIndex + 1 < LEVEL_DEFS.length) {
      loadLevel(currentLevelIndex + 1);
    }
  });
  document.getElementById("btn-replay-level").addEventListener("click", () => loadLevel(currentLevelIndex));
  document.getElementById("btn-complete-levels").addEventListener("click", openLevelSelect);

  document.getElementById("btn-gameover-restart").addEventListener("click", () => loadLevel(currentLevelIndex));
  document.getElementById("btn-gameover-levels").addEventListener("click", openLevelSelect);

  document.getElementById("btn-play-again").addEventListener("click", () => {
    totalCampaignPulses = 0;
    loadLevel(0);
  });
  document.getElementById("btn-victory-levels").addEventListener("click", openLevelSelect);

  // Boot
  updateHUD();
  requestAnimationFrame(gameLoop);
})();
