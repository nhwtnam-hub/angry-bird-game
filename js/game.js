// Core Angry Birds Physics, FSM, Controls, Camera & Level Progression Engine
window.AB = window.AB || {};

window.AB.Game = (function () {
  const Matter = window.Matter;
  const { Engine, World, Bodies, Body, Constraint, Events } = Matter;
  const CFG = window.AB.CONFIG;
  const STATE = CFG.STATE;
  const WORLD = CFG.WORLD;
  const SLING = CFG.SLINGSHOT;
  const Audio = window.AB.Audio;
  const Particles = window.AB.Particles;
  const Renderer = window.AB.Renderer;
  const STORAGE_KEY = 'ab_progress_v1';
  const SETTINGS_KEY = 'ab_settings_v2';

  let canvas = null;
  let ctx = null;
  let viewW = 1280;
  let viewH = 720;
  let dpr = 1;
  let debugPaused = false;

  // User accessibility & quality preferences (respects OS prefers-reduced-motion by default)
  function loadSettings() {
    const osReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
      if (saved) {
        return {
          reducedMotion: typeof saved.reducedMotion === 'boolean' ? saved.reducedMotion : Boolean(osReduced),
          lowQuality: Boolean(saved.lowQuality),
        };
      }
    } catch (_) {}
    return { reducedMotion: Boolean(osReduced), lowQuality: false };
  }

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch (_) {}
  }

  const settings = loadSettings();
  if (Particles && Particles.setLowQuality) Particles.setLowQuality(settings.lowQuality);

  // Matter.js engine
  let engine = null;
  let world = null;

  // Entity tables & body->entity map for O(1) collision lookups
  let entityMap = new Map();
  let blocks = [];
  let pigs = [];
  let bumpers = [];
  let chains = [];
  let balloons = [];
  let banners = [];
  let fans = [];
  let gravityWells = [];
  let ducks = [];
  let shrapnel = [];
  let activeBirds = [];
  let eggs = [];
  let entityIdSeq = 1;

  // Mighty Eagle cinematic dive state
  const eagle = {
    active: false,
    progress: 0,
    x: -300,
    y: -150,
    angle: 0.2,
    targetX: 1350,
    struck: false,
    skyDim: 0,
    flashAlpha: 0,
  };

  // Level & FSM state
  let currentLevelIdx = 0;
  let activeLevelDef = null;
  let endlessWave = 0;
  let endlessTotalScore = 0;
  let trickShotsCount = 0;
  let gameState = STATE.MENU;
  let score = 0;
  let birdsFiredCount = 0;
  let tntExplodedCount = 0;
  let totalTntCount = 0;
  let chainCutCount = 0;
  let destructProgress = 0;
  let destructTarget = CFG.SCORE.DESTRUCTOMETER_TARGET;
  let comboCount = 0;
  let comboTimerMs = 0;
  let powerupCharges = {};
  let laserSightActive = false;
  let frostFlashAlpha = 0;
  let levelGravityY = WORLD.GRAVITY_Y;
  let levelElapsedMs = 0;
  let flightElapsedMs = 0;
  let postImpactMs = 0;
  let settleFrames = 0;
  let birdQueue = [];
  let loadedBird = null;
  let pendingDestroys = [];
  let pendingExplosions = [];

  // Slingshot & elastic spring state
  const sling = {
    isDragging: false,
    isInCancelZone: false,
    pouchX: SLING.X,
    pouchY: SLING.Y,
    pouchVx: 0,
    pouchVy: 0,
    birdX: SLING.X,
    birdY: SLING.Y,
    birdAngle: 0,
    tension: 0,
    jitterX: 0,
    jitterY: 0,
    pointerId: null,
  };

  // Trajectory trails
  let aimDots = [];
  let aiAimDots = [];
  let lastTrailDots = [];
  let currentTrailDots = [];
  let lastTrailSamplePos = null;

  // Antigravity AI auto-shot animation & physics-synced mid-air ability state
  const aiShot = {
    active: false,
    elapsedMs: 0,
    durationMs: 480,
    targetPx: SLING.X,
    targetPy: SLING.Y,
    abilityMode: 'none', // 'none' | 'time' | 'x_reach' | 'near_target'
    abilityDelayMs: 0,
    abilityTriggerX: 0,
    abilityTargetX: 0,
    abilityTargetY: 0,
    flightAbilityArmed: false,
    flightElapsedMs: 0,
  };

  // Camera state
  const cam = {
    x: 820,
    y: 520,
    targetX: 820,
    targetY: 520,
    zoom: CFG.CAMERA.DEFAULT_ZOOM,
    targetZoom: CFG.CAMERA.DEFAULT_ZOOM,
    manualPan: false,
    overviewMode: false,
    isPanning: false,
    panPointerId: null,
    panLastX: 0,
    panLastY: 0,
    introElapsedMs: 0,
  };

  // Juice state (tiered directional camera kick, hitstop input buffering, cheer & run telemetry)
  let hitstopMs = 0;
  let bufferedAbility = false;
  let slowMoMs = 0;
  let slowMoAlpha = 0;
  let slowMoUsedThisShot = false;
  let pigTauntTimer = 0;
  let birdCheerTimer = 0;
  let defeatNoteTimer = 0;
  let afterimageAccMs = 0;
  let pigsAtShotStart = 0;
  let usedMightyEagleThisRun = false;
  let currentTheme = 'morning';
  let timeSec = 0;
  let accumulator = 0;
  let lastRafTime = 0;

  // Additive camera kick overlay (NEVER mutates base cam.x/cam.y -> guarantees zero drift!)
  const camKick = {
    active: false,
    amp: 0,
    rotAmp: 0,
    durMs: 0,
    elapsedMs: 0,
    dirX: 1,
    dirY: 0,
    freq: 30,
    priority: 0,
    offsetX: 0,
    offsetY: 0,
    offsetRot: 0,
  };

  // Per-run gameplay telemetry (for Victory summary, missions & balance probing)
  let runStats = {
    shotsFired: 0,
    blocksDestroyed: 0,
    pigsPopped: 0,
    maxCombo: 0,
    crits: 0,
    tntExploded: 0,
    usedMightyEagle: false,
  };

  // UI hooks callback
  let uiCallbacks = {};

  // Persistence helpers
  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        parsed.bestScores = parsed.bestScores || {};
        parsed.stars = parsed.stars || {};
        parsed.eagleMedals = parsed.eagleMedals || {};
        parsed.challenges = parsed.challenges || {};
        parsed.goldenEggs = parsed.goldenEggs || {};
        parsed.unlocked = parsed.unlocked || 1;
        if (typeof parsed.coins !== 'number') parsed.coins = 100;
        parsed.upgrades = parsed.upgrades || { sling: 0, power: 0, blast: 0, charge: 0 };
        parsed.missions = parsed.missions || { progress: {}, claimed: {} };
        parsed.missions.progress = parsed.missions.progress || {};
        parsed.missions.claimed = parsed.missions.claimed || {};
        parsed.bestEndlessWave = parsed.bestEndlessWave || 0;
        parsed.bestEndlessScore = parsed.bestEndlessScore || 0;
        return parsed;
      }
    } catch (_) {}
    return {
      bestScores: {},
      stars: {},
      eagleMedals: {},
      challenges: {},
      goldenEggs: {},
      unlocked: 1,
      coins: 100,
      upgrades: { sling: 0, power: 0, blast: 0, charge: 0 },
      missions: { progress: {}, claimed: {} },
      bestEndlessWave: 0,
      bestEndlessScore: 0,
    };
  }

  function getUpgradeMult(id) {
    const cfg = CFG.UPGRADES[id];
    const lv = (progress.upgrades && progress.upgrades[id]) || 0;
    return 1 + lv * (cfg ? cfg.perLevelBonus : 0);
  }

  function saveProgress(progress) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch (_) {}
  }

  let progress = loadProgress();

  // Coordinate conversions
  function screenToWorld(sx, sy) {
    return {
      x: (sx - viewW / 2) / cam.zoom + cam.x,
      y: (sy - viewH / 2) / cam.zoom + cam.y,
    };
  }

  function clampCameraTargets() {
    const minZoom = Math.min(CFG.CAMERA.MIN_ZOOM, viewW / (WORLD.WIDTH * 0.92));
    cam.targetZoom = Math.max(minZoom, Math.min(CFG.CAMERA.MAX_ZOOM, cam.targetZoom));
    const halfW = viewW / (2 * cam.targetZoom);
    const halfH = viewH / (2 * cam.targetZoom);

    const minX = Math.min(WORLD.WIDTH / 2, Math.max(-60, halfW - 60));
    const maxX = Math.max(WORLD.WIDTH / 2, WORLD.WIDTH - halfW + 80);
    cam.targetX = Math.max(minX, Math.min(maxX, cam.targetX));

    // Keep ground nicely framed in lower portion of viewport
    const idealY = WORLD.GROUND_Y + 95 - halfH;
    const minY = Math.min(idealY, 240);
    const maxY = Math.max(idealY, WORLD.GROUND_Y + 95 - halfH);
    cam.targetY = Math.max(minY, Math.min(maxY, idealY));
  }

  function focusOnSlingshot() {
    cam.overviewMode = false;
    cam.manualPan = false;
    const fitZoom = Math.max(0.66, Math.min(0.95, viewW / 1450));
    cam.targetZoom = fitZoom;
    cam.targetX = Math.max(SLING.X + 340, viewW / (2 * fitZoom) - 60);
    clampCameraTargets();
  }

  function focusOnOverview() {
    cam.overviewMode = true;
    cam.manualPan = true;
    const lvl = activeLevelDef || window.AB.LEVELS[currentLevelIdx];
    const spanX = (lvl.focusX + 360) - (SLING.X - 240);
    const z = Math.max(CFG.CAMERA.MIN_ZOOM, Math.min(0.86, (viewW * 0.94) / spanX));
    cam.targetZoom = z;
    cam.targetX = (SLING.X - 100 + lvl.focusX + 220) * 0.5;
    clampCameraTargets();
  }

  // Tiered directional camera kick with priority arbitration, stacking cap & Reduced Motion gate
  function addCameraKick(tierName = 'light', dx = 0, dy = 0) {
    if (settings.reducedMotion) return;
    const tiers = CFG.SHAKE_TIERS || {};
    const profile = tiers[tierName] || tiers.light || { amp: 4.5, durMs: 140, rot: 0.004, freq: 38, priority: 1 };
    const remRatio = camKick.active && camKick.durMs > 0 ? Math.max(0, 1 - camKick.elapsedMs / camKick.durMs) : 0;
    const curEffective = camKick.amp * remRatio;

    if (camKick.active && profile.priority < camKick.priority && curEffective > profile.amp * 0.65) {
      // Lower-priority impulse adds a strictly capped subtle boost without stealing priority
      camKick.amp = Math.min(CFG.JUICE.SHAKE_MAX, curEffective + profile.amp * 0.25);
      return;
    }

    const len = Math.hypot(dx, dy);
    const nx = len > 0.01 ? dx / len : (Math.random() < 0.5 ? 1 : -1);
    const ny = len > 0.01 ? dy / len : (Math.random() - 0.5) * 0.6;

    camKick.active = true;
    camKick.amp = Math.min(CFG.JUICE.SHAKE_MAX, Math.max(profile.amp, curEffective + profile.amp * 0.35));
    camKick.rotAmp = Math.min(CFG.JUICE.SHAKE_ROT_MAX || 0.022, profile.rot);
    camKick.durMs = profile.durMs;
    camKick.elapsedMs = 0;
    camKick.dirX = nx;
    camKick.dirY = ny;
    camKick.freq = profile.freq;
    camKick.priority = profile.priority;
  }

  function addShake(amount, dx = 0, dy = 0) {
    if (amount >= 20) addCameraKick('seismic', dx, dy);
    else if (amount >= 14) addCameraKick('explosion', dx, dy);
    else if (amount >= 7) addCameraKick('heavy', dx, dy);
    else addCameraKick('light', dx, dy);
  }

  function stepCameraKick(dtMs) {
    if (settings.reducedMotion || !camKick.active) {
      camKick.active = false;
      camKick.offsetX = 0;
      camKick.offsetY = 0;
      camKick.offsetRot = 0;
      return;
    }
    camKick.elapsedMs += dtMs;
    if (camKick.elapsedMs >= camKick.durMs) {
      camKick.active = false;
      camKick.amp = 0;
      camKick.priority = 0;
      camKick.offsetX = 0;
      camKick.offsetY = 0;
      camKick.offsetRot = 0;
      return;
    }
    const t = camKick.elapsedMs / camKick.durMs;
    const decay = Math.pow(1 - t, 1.85);
    const osc = Math.cos(t * camKick.freq);
    const perp = Math.sin(t * camKick.freq * 1.37) * 0.42;
    const mag = camKick.amp * decay;
    camKick.offsetX = (camKick.dirX * osc - camKick.dirY * perp) * mag;
    camKick.offsetY = (camKick.dirY * osc + camKick.dirX * perp) * mag;
    camKick.offsetRot = Math.sin(t * camKick.freq * 0.85) * camKick.rotAmp * decay;
  }

  function addHitstop(ms) {
    hitstopMs = Math.max(hitstopMs, settings.reducedMotion ? Math.min(24, ms * 0.5) : ms);
  }

  function recordMissionProgress(metric, amount, isPeak = false) {
    const missions = CFG.MISSIONS || [];
    if (!progress.missions) progress.missions = { progress: {}, claimed: {} };
    let newlyReady = false;
    for (let i = 0; i < missions.length; i++) {
      const m = missions[i];
      if (m.metric !== metric || progress.missions.claimed[m.id]) continue;
      const prev = progress.missions.progress[m.id] || 0;
      const next = isPeak ? Math.max(prev, amount) : prev + amount;
      progress.missions.progress[m.id] = Math.min(m.target, next);
      if (prev < m.target && next >= m.target) newlyReady = true;
    }
    if (newlyReady) {
      saveProgress(progress);
      emitEventBanner('Hoàn thành Nhiệm Vụ! Mở Cài Đặt / Menu để nhận Xu', 'gold');
    }
  }

  function getUnclaimedMissionCount() {
    const missions = CFG.MISSIONS || [];
    const mp = (progress.missions && progress.missions.progress) || {};
    const mc = (progress.missions && progress.missions.claimed) || {};
    let count = 0;
    for (let i = 0; i < missions.length; i++) {
      const m = missions[i];
      if (!mc[m.id] && (mp[m.id] || 0) >= m.target) count++;
    }
    return count;
  }

  function claimMission(id) {
    const missions = CFG.MISSIONS || [];
    const m = missions.find((x) => x.id === id);
    if (!m || !progress.missions) return false;
    if (progress.missions.claimed[id]) return false;
    if ((progress.missions.progress[id] || 0) < m.target) return false;
    progress.missions.claimed[id] = true;
    progress.coins = (progress.coins || 0) + m.reward;
    saveProgress(progress);
    Audio.unlock();
    Audio.playMissionClaim();
    emitEventBanner(`Nhận +${m.reward} Xu từ nhiệm vụ "${m.label}"`, 'gold');
    notifyHUD();
    return true;
  }

  function resetMissionsIfAllClaimed() {
    const missions = CFG.MISSIONS || [];
    if (!progress.missions) return false;
    const allDone = missions.every((m) => Boolean(progress.missions.claimed[m.id]));
    if (!allDone) return false;
    progress.missions = { progress: {}, claimed: {} };
    saveProgress(progress);
    notifyHUD();
    return true;
  }

  function emitEventBanner(text, tone = 'gold') {
    if (uiCallbacks.onEventBanner) uiCallbacks.onEventBanner(text, tone);
  }

  function emitGameEvent(type, details = {}) {
    if (uiCallbacks.onGameEvent) {
      uiCallbacks.onGameEvent({
        type,
        levelName: activeLevelDef ? activeLevelDef.name : '',
        score,
        combo: comboCount,
        pigsLeft: pigs.filter((p) => !p.dead).length,
        ...details,
      });
    }
  }

  function addDestructionCharge(points, worldX, worldY) {
    if (points <= 0 || gameState === STATE.VICTORY || gameState === STATE.DEFEAT) return;
    destructProgress += points * getUpgradeMult('charge');
    if (destructProgress >= destructTarget) {
      destructProgress -= destructTarget;
      destructTarget = Math.round(destructTarget * CFG.SCORE.DESTRUCTOMETER_STEP_MULT);
      // Reward +1 bonus bird right into the queue!
      const bonusPool = ['red', 'yellow', 'blue', 'black', 'green'];
      const bonusType = bonusPool[Math.floor(Math.random() * bonusPool.length)];
      birdQueue.push(bonusType);
      Audio.playBonusBird();
      const fx = worldX !== undefined ? worldX : SLING.X;
      const fy = worldY !== undefined ? worldY - 36 : SLING.Y - 40;
      Particles.spawnGoldenBurst(fx, fy, 18);
      Particles.spawnFloatingText(fx, fy, '+1 CHIM THƯỞNG!', '#FACC15', 1.25);
      emitEventBanner('ĐẦY THANH HỦY DIỆT · +1 CHIM THƯỞNG!', 'gold');
    }
  }

  function registerComboBreak(worldX, worldY) {
    comboCount++;
    comboTimerMs = CFG.SCORE.COMBO_WINDOW_MS;
    if (comboCount > runStats.maxCombo) {
      runStats.maxCombo = comboCount;
      recordMissionProgress('maxCombo', comboCount, true);
    }
    if (comboCount >= 3) {
      Audio.playCombo(comboCount);
      if (comboCount % 3 === 0 && worldX !== undefined) {
        Particles.spawnFloatingText(worldX, worldY - 38, `COMBO ×${comboCount}!`, '#FB923C', 1.02);
      }
      if (comboCount === 5 || comboCount === 10 || comboCount === 15) {
        emitEventBanner(`SIÊU COMBO ×${comboCount}!`, 'fire');
        emitGameEvent('combo', { combo: comboCount });
      }
    }
  }

  function addScore(points, worldX, worldY, color = '#FFFFFF', scale = 1, countDestruction = false) {
    if (points <= 0) return;
    const comboMult = comboCount >= 3 ? Math.min(2.2, 1 + (comboCount - 2) * 0.15) : 1;
    const powerMult = countDestruction ? getUpgradeMult('power') : 1;
    const finalPts = countDestruction ? Math.round(points * comboMult * powerMult) : points;
    score += finalPts;
    if (countDestruction) addDestructionCharge(finalPts, worldX, worldY);
    if (worldX !== undefined && worldY !== undefined) {
      Particles.spawnFloatingText(worldX, worldY, `+${finalPts.toLocaleString('en-US')}`, color, scale, finalPts);
    }
    notifyHUD();
  }

  function notifyHUD() {
    if (uiCallbacks.onHUDUpdate) {
      const lvl = activeLevelDef || window.AB.LEVELS[currentLevelIdx];
      const alivePigs = pigs.filter((p) => !p.dead).length;
      const birdsLeft = birdQueue.length + (loadedBird ? 1 : 0);
      const isEditor = window.AB.Editor && window.AB.Editor.isActive();
      const edPigsCount = isEditor ? window.AB.Editor.getOverlayState().blueprint.pigs.length : alivePigs;
      const kingPig = !isEditor ? pigs.find((p) => !p.dead && p.tier === 'king') : null;
      uiCallbacks.onHUDUpdate({
        levelIndex: currentLevelIdx,
        level: lvl,
        isCustom: Boolean(lvl.isCustom),
        isEndless: Boolean(lvl.isEndless),
        endlessWave: lvl.isEndless ? endlessWave : 0,
        isEditor,
        score,
        bestScore: lvl.isCustom ? 0 : (lvl.isEndless ? Math.max(progress.bestEndlessScore || 0, endlessTotalScore + score) : (progress.bestScores[lvl.id] || 0)),
        coins: progress.coins || 0,
        pigsLeft: edPigsCount,
        totalPigs: isEditor ? edPigsCount : lvl.pigs.length,
        birdsLeft,
        currentBirdType: loadedBird ? loadedBird.type : (activeBirds[0] && !activeBirds[0].dead ? activeBirds[0].type : null),
        currentBirdGiant: Boolean(loadedBird && loadedBird.isGiant),
        state: gameState,
        muted: Audio.isMuted(),
        musicEnabled: Audio.isMusicEnabled(),
        overviewMode: cam.overviewMode,
        destructRatio: Math.min(1, destructProgress / Math.max(1, destructTarget)),
        starThresholds: lvl.stars || [15000, 30000, 45000],
        comboCount: comboTimerMs > 0 ? comboCount : 0,
        powerupCharges: { ...powerupCharges },
        laserSightActive,
        bossPig: kingPig ? { hp: Math.max(0, kingPig.hp), maxHp: kingPig.maxHp, raging: Boolean(kingPig.raging), name: 'Vua Heo' } : null,
        settings: { ...settings },
        unclaimedMissions: getUnclaimedMissionCount(),
      });
    }
  }

  // Exact trajectory preview matching Matter.js 0.20.0 discrete Verlet step + wind fans + gravity wells!
  function computeAimDots(startX, startY, vx, vy) {
    const dots = [];
    const frictionAir = 0.005;
    const dt = WORLD.FIXED_DT;
    const ay = levelGravityY * 0.001 * dt * dt;

    let x = startX;
    let y = startY;
    let curVx = vx;
    let curVy = vy;

    const totalDots = laserSightActive ? CFG.POWERUPS.laser.dots : SLING.TRAJECTORY_DOTS;
    const stepsPerDot = Math.round(SLING.TRAJECTORY_STEP);

    for (let d = 0; d < totalDots; d++) {
      for (let s = 0; s < stepsPerDot; s++) {
        curVx = curVx * (1 - frictionAir);
        curVy = curVy * (1 - frictionAir) + ay;

        // Predict wind fan push
        for (let f = 0; f < fans.length; f++) {
          const fn = fans[f];
          const rx = x - fn.x;
          const ry = y - fn.y;
          const along = rx * fn.dirX + ry * fn.dirY;
          const perp = Math.abs(-rx * fn.dirY + ry * fn.dirX);
          if (along >= 0 && along <= fn.range && perp <= fn.width * 0.5) {
            const atten = 1 - (along / fn.range) * 0.45;
            const accel = fn.force * atten * (dt * dt) * 0.25;
            curVx += fn.dirX * accel;
            curVy += fn.dirY * accel;
          }
        }

        // Predict space gravity well curve
        for (let g = 0; g < gravityWells.length; g++) {
          const gw = gravityWells[g];
          const dx = gw.x - x;
          const dy = gw.y - y;
          const dist = Math.hypot(dx, dy);
          if (dist < gw.radius && dist > gw.coreRadius) {
            const pull = gw.strength * (1 - dist / gw.radius) * (dt * dt) * 0.45;
            curVx += (dx / dist) * pull;
            curVy += (dy / dist) * pull;
          }
        }

        x += curVx;
        y += curVy;
      }
      if (y > WORLD.GROUND_Y - 4 || x > WORLD.WIDTH + 100) break;
      dots.push({ x, y });
    }
    return dots;
  }

  // =========================================================================
  // LEVEL INITIALIZATION
  // =========================================================================
  function loadLevel(index, skipIntro = false, customLevelDef = null) {
    if (window.AB.Editor) window.AB.Editor.setActive(false);
    Audio.stopStretchLoop();
    Audio.stopFlightLoop();
    let lvl;
    if (customLevelDef) {
      lvl = customLevelDef;
      activeLevelDef = lvl;
    } else {
      currentLevelIdx = Math.max(0, Math.min(window.AB.LEVELS.length - 1, index));
      lvl = window.AB.LEVELS[currentLevelIdx];
      activeLevelDef = lvl;
    }

    // Tear down previous Matter engine cleanly
    if (engine) {
      Events.off(engine);
      World.clear(engine.world, false);
      Engine.clear(engine);
    }

    engine = Engine.create({
      positionIterations: 8,
      velocityIterations: 6,
      constraintIterations: 2,
    });
    levelGravityY = lvl.gravityY !== undefined ? lvl.gravityY : WORLD.GRAVITY_Y;
    engine.gravity.y = levelGravityY;
    engine.gravity.scale = 0.001;
    world = engine.world;

    entityMap.clear();
    blocks = [];
    pigs = [];
    bumpers = [];
    chains = [];
    balloons = [];
    banners = [];
    fans = [];
    gravityWells = [];
    ducks = [];
    shrapnel = [];
    activeBirds = [];
    eggs = [];
    pendingDestroys = [];
    pendingExplosions = [];
    eagle.active = false;
    eagle.skyDim = 0;
    eagle.flashAlpha = 0;
    Particles.clear();

    score = 0;
    trickShotsCount = 0;
    birdsFiredCount = 0;
    tntExplodedCount = 0;
    totalTntCount = lvl.blocks.filter((b) => b.mat === 'tnt').length;
    chainCutCount = 0;
    destructProgress = 0;
    destructTarget = CFG.SCORE.DESTRUCTOMETER_TARGET;
    comboCount = 0;
    comboTimerMs = 0;
    laserSightActive = false;
    frostFlashAlpha = 0;
    powerupCharges = {};
    for (const key in CFG.POWERUPS) {
      powerupCharges[key] = CFG.POWERUPS[key].usesPerLevel;
    }
    levelElapsedMs = 0;
    flightElapsedMs = 0;
    postImpactMs = 0;
    settleFrames = 0;
    hitstopMs = 0;
    bufferedAbility = false;
    slowMoMs = 0;
    slowMoAlpha = 0;
    slowMoUsedThisShot = false;
    pigTauntTimer = 0;
    birdCheerTimer = 0;
    defeatNoteTimer = 0;
    afterimageAccMs = 0;
    usedMightyEagleThisRun = false;
    runStats = {
      shotsFired: 0,
      blocksDestroyed: 0,
      pigsPopped: 0,
      maxCombo: 0,
      crits: 0,
      tntExploded: 0,
      usedMightyEagle: false,
    };
    currentTheme = lvl.theme || 'morning';
    Audio.setMusicTheme(currentTheme);
    Audio.setIntensity(0);
    camKick.active = false;
    camKick.amp = 0;
    camKick.offsetX = 0;
    camKick.offsetY = 0;
    camKick.offsetRot = 0;

    aimDots = [];
    aiAimDots = [];
    aiShot.active = false;
    aiShot.flightAbilityArmed = false;
    lastTrailDots = [];
    currentTrailDots = [];
    lastTrailSamplePos = null;

    // Ground & World Boundaries
    const ground = Bodies.rectangle(
      WORLD.WIDTH / 2,
      WORLD.GROUND_Y + WORLD.GROUND_HEIGHT / 2,
      WORLD.WIDTH + 1600,
      WORLD.GROUND_HEIGHT,
      {
        isStatic: true,
        friction: 0.92,
        restitution: 0.1,
        label: 'ground',
      }
    );
    const rightWall = Bodies.rectangle(
      WORLD.WIDTH + WORLD.WALL_THICKNESS / 2 + 120,
      WORLD.HEIGHT / 2,
      WORLD.WALL_THICKNESS,
      WORLD.HEIGHT * 3,
      { isStatic: true, label: 'wall' }
    );
    World.add(world, [ground, rightWall]);

    // Helper to spawn a rectangular block or circular boulder
    function spawnBlockDef(bDef) {
      const matCfg = CFG.MATERIALS[bDef.mat];
      const isCircle = bDef.shape === 'circle' || bDef.mat === 'boulder';
      const body = isCircle
        ? Bodies.circle(bDef.x, bDef.y, bDef.radius || 24, {
            density: matCfg.density,
            friction: matCfg.friction,
            restitution: matCfg.restitution,
            frictionAir: 0.005,
            label: 'block',
          })
        : Bodies.rectangle(bDef.x, bDef.y, bDef.w, bDef.h, {
            angle: bDef.angle || 0,
            density: matCfg.density,
            friction: matCfg.friction,
            frictionStatic: 0.85,
            restitution: matCfg.restitution,
            frictionAir: 0.008,
            label: 'block',
          });
      const ent = {
        id: entityIdSeq++,
        kind: 'block',
        material: bDef.mat,
        shape: isCircle ? 'circle' : 'rect',
        body,
        w: bDef.w || (bDef.radius || 24) * 2,
        h: bDef.h || (bDef.radius || 24) * 2,
        radius: bDef.radius || 24,
        hp: matCfg.hp,
        maxHp: matCfg.hp,
        tntFuseMs: 0,
        tntBeepAcc: 0,
        dead: false,
        flashTimer: 0,
      };
      entityMap.set(body.id, ent);
      blocks.push(ent);
      World.add(world, body);
      return ent;
    }

    // Build level blocks & rolling boulders
    for (let i = 0; i < lvl.blocks.length; i++) {
      spawnBlockDef(lvl.blocks[i]);
    }

    // Build static spring bumpers
    if (lvl.bumpers) {
      for (let i = 0; i < lvl.bumpers.length; i++) {
        const bpDef = lvl.bumpers[i];
        const body = Bodies.rectangle(bpDef.x, bpDef.y, bpDef.w, bpDef.h, {
          isStatic: true,
          angle: bpDef.angle || 0,
          restitution: CFG.MATERIALS.bumper.restitution,
          friction: 0.1,
          label: 'bumper',
        });
        const bpEnt = {
          id: entityIdSeq++,
          kind: 'bumper',
          body,
          w: bpDef.w,
          h: bpDef.h,
          angle: bpDef.angle || 0,
          compress: 0,
        };
        entityMap.set(body.id, bpEnt);
        bumpers.push(bpEnt);
        World.add(world, body);
      }
    }

    // Build cuttable overhead chains with hanging payloads
    if (lvl.chains) {
      for (let i = 0; i < lvl.chains.length; i++) {
        const chDef = lvl.chains[i];
        const payloadEnt = spawnBlockDef(chDef.payload);
        const constraint = Constraint.create({
          pointA: { x: chDef.anchorX, y: chDef.anchorY },
          bodyB: payloadEnt.body,
          length: chDef.ropeLen,
          stiffness: 0.92,
          damping: 0.08,
        });
        World.add(world, constraint);
        chains.push({
          anchorX: chDef.anchorX,
          anchorY: chDef.anchorY,
          constraint,
          payload: payloadEnt,
          severed: false,
        });
      }
    }

    // Build floating Helium Balloons holding hovering TNT crates!
    if (lvl.balloons) {
      for (let i = 0; i < lvl.balloons.length; i++) {
        const blDef = lvl.balloons[i];
        const payloadEnt = spawnBlockDef(blDef.payload);
        const constraint = Constraint.create({
          pointA: { x: blDef.x, y: blDef.y },
          bodyB: payloadEnt.body,
          length: blDef.ropeLen,
          stiffness: 0.75,
          damping: 0.12,
        });
        World.add(world, constraint);
        balloons.push({
          x: blDef.x,
          y: blDef.y,
          baseY: blDef.y,
          color: blDef.color || '#EF4444',
          radius: CFG.MATERIALS.balloon.radius,
          constraint,
          payload: payloadEnt,
          popped: false,
          phase: i * 1.7,
        });
      }
    }

    // Decorative fluttering banners attached to supporting fortress blocks (fall & tumble if tower collapses!)
    if (lvl.banners) {
      for (let i = 0; i < lvl.banners.length; i++) {
        const bDef = lvl.banners[i];
        let hostBlock = null;
        let bestDist = 110;
        for (let j = 0; j < blocks.length; j++) {
          const bl = blocks[j];
          const topY = bl.body.position.y - (bl.shape === 'circle' ? bl.radius : bl.h * 0.5);
          const d = Math.hypot(bl.body.position.x - bDef.x, topY - bDef.y);
          if (d < bestDist) {
            bestDist = d;
            hostBlock = bl;
          }
        }
        banners.push({
          ...bDef,
          hostBlock,
          offsetX: hostBlock ? bDef.x - hostBlock.body.position.x : 0,
          offsetY: hostBlock ? bDef.y - hostBlock.body.position.y : 0,
          angle: 0,
          detached: false,
          vx: 0,
          vy: 0,
          vAngle: 0,
          alpha: 1,
        });
      }
    }

    // Build directional Wind Fans
    if (lvl.fans) {
      for (let i = 0; i < lvl.fans.length; i++) {
        fans.push({ ...lvl.fans[i] });
      }
    }

    // Build Space Gravity Wells (with solid floating planetoid core!)
    if (lvl.gravityWells) {
      for (let i = 0; i < lvl.gravityWells.length; i++) {
        const gw = lvl.gravityWells[i];
        const coreBody = Bodies.circle(gw.x, gw.y, gw.coreRadius, {
          isStatic: true,
          restitution: 0.45,
          friction: 0.4,
          label: 'planet_core',
        });
        World.add(world, coreBody);
        gravityWells.push({ ...gw, coreBody });
      }
    }

    // Build level pigs
    for (let i = 0; i < lvl.pigs.length; i++) {
      const pDef = lvl.pigs[i];
      const pigCfg = CFG.PIGS[pDef.tier];
      const body = Bodies.circle(pDef.x, pDef.y, pigCfg.radius, {
        density: pigCfg.density,
        friction: pigCfg.friction,
        restitution: pigCfg.restitution,
        frictionAir: 0.01,
        label: 'pig',
      });
      const ent = {
        id: entityIdSeq++,
        kind: 'pig',
        tier: pDef.tier,
        body,
        radius: pigCfg.radius,
        hp: pigCfg.hp,
        maxHp: pigCfg.hp,
        chiliFuseMs: 0,
        raging: false,
        dead: false,
        flashTimer: 0,
        squash: 0,
      };
      entityMap.set(body.id, ent);
      pigs.push(ent);
      World.add(world, body);
    }

    // Setup bird queue & load first bird into slingshot
    birdQueue = lvl.birds.slice();
    loadedBird = null;
    loadNextBirdIntoSlingshot();

    // Register physics collision events
    Events.on(engine, 'collisionStart', handleCollisionStart);

    // Camera intro pan showing fortress first, then smoothly gliding to slingshot
    if (skipIntro) {
      gameState = STATE.AIMING;
      focusOnSlingshot();
      cam.x = cam.targetX;
      cam.y = cam.targetY;
      cam.zoom = cam.targetZoom;
    } else {
      gameState = STATE.INTRO_PAN;
      cam.introElapsedMs = 0;
      cam.overviewMode = false;
      cam.manualPan = false;
      const introZoom = Math.max(0.68, Math.min(0.92, viewW / 1420));
      cam.zoom = introZoom;
      cam.targetZoom = introZoom;
      cam.x = lvl.focusX;
      cam.targetX = lvl.focusX;
      clampCameraTargets();
      cam.y = cam.targetY;
    }

    if (uiCallbacks.onStateChange) uiCallbacks.onStateChange(gameState);
    notifyHUD();
  }

  function loadNextBirdIntoSlingshot() {
    sling.isDragging = false;
    sling.isInCancelZone = false;
    sling.pointerId = null;
    sling.pouchX = SLING.X;
    sling.pouchY = SLING.Y;
    sling.pouchVx = 0;
    sling.pouchVy = 0;
    sling.tension = 0;
    sling.jitterX = 0;
    sling.jitterY = 0;
    aimDots = [];
    slowMoMs = 0;
    slowMoUsedThisShot = false;

    if (birdQueue.length === 0) {
      loadedBird = null;
      return false;
    }
    const type = birdQueue.shift();
    loadedBird = { type };
    sling.birdX = SLING.X;
    sling.birdY = SLING.Y;
    sling.birdAngle = 0;
    return true;
  }

  // =========================================================================
  // LAUNCH & SPECIAL BIRD ABILITIES
  // =========================================================================
  function swapBirdFromQueue(queueIndex) {
    if (gameState !== STATE.AIMING || !loadedBird || sling.isDragging) return;
    if (queueIndex < 0 || queueIndex >= birdQueue.length) return;
    const chosenType = birdQueue[queueIndex];
    birdQueue[queueIndex] = loadedBird.type;
    loadedBird.type = chosenType;
    Audio.playSwapBird();
    Particles.spawnFeathers(SLING.X, SLING.Y, CFG.BIRDS[chosenType].color, 5);
    notifyHUD();
  }

  function cycleBirdQueue() {
    if (gameState !== STATE.AIMING || !loadedBird || sling.isDragging || birdQueue.length === 0) return;
    // Rotate queue so Q cycles through every waiting bird (and immediately switches to a different species when available)
    const startType = loadedBird.type;
    let rotated = false;
    for (let step = 0; step < birdQueue.length; step++) {
      birdQueue.push(loadedBird.type);
      loadedBird.type = birdQueue.shift();
      rotated = true;
      if (loadedBird.type !== startType) break;
    }
    if (rotated) {
      Audio.playSwapBird();
      Particles.spawnFeathers(SLING.X, SLING.Y, CFG.BIRDS[loadedBird.type].color, 5);
      notifyHUD();
    }
  }

  function cancelSlingshotDrag() {
    if (!sling.isDragging) return;
    if (sling.pointerId !== null) {
      try { canvas.releasePointerCapture(sling.pointerId); } catch (_) {}
    }
    sling.isDragging = false;
    sling.isInCancelZone = false;
    sling.pointerId = null;
    sling.jitterX = 0;
    sling.jitterY = 0;
    aimDots = [];
    Audio.stopStretchLoop();
    Audio.playCancelShot();
  }

  function launchLoadedBird() {
    if (!loadedBird) return;
    const dx = SLING.X - sling.pouchX;
    const dy = SLING.Y - sling.pouchY;
    const pullDist = Math.hypot(dx, dy);

    if (pullDist < SLING.MIN_PULL) {
      // Snap back gently without firing
      cancelSlingshotDrag();
      return;
    }

    const type = loadedBird.type;
    const isGiant = Boolean(loadedBird.isGiant);
    const cfg = CFG.BIRDS[type];
    const radius = isGiant ? Math.round(cfg.radius * CFG.POWERUPS.giant.scale) : cfg.radius;
    const density = isGiant ? cfg.density * CFG.POWERUPS.giant.densityMult : cfg.density;
    const slingPower = SLING.LAUNCH_POWER * getUpgradeMult('sling');
    const vx = dx * slingPower;
    const vy = dy * slingPower;

    const body = Bodies.circle(sling.birdX, sling.birdY, radius, {
      density,
      friction: cfg.friction,
      restitution: cfg.restitution,
      frictionAir: 0.005,
      label: 'bird',
    });
    Body.setVelocity(body, { x: vx, y: vy });

    const birdEnt = {
      id: entityIdSeq++,
      kind: 'bird',
      type,
      isGiant,
      body,
      radius,
      dead: false,
      hasImpacted: false,
      bouncedOffSpring: false,
      abilityUsed: false,
      fuseTimer: 0,
      boomerangTimerMs: 0,
      squash: 0.18,
    };

    entityMap.set(body.id, birdEnt);
    activeBirds.push(birdEnt);
    World.add(world, body);
    laserSightActive = false;

    // Save previous flight trail and start new one
    if (currentTrailDots.length > 0) {
      lastTrailDots = currentTrailDots.slice();
    }
    currentTrailDots = [{ x: sling.birdX, y: sling.birdY }];
    lastTrailSamplePos = { x: sling.birdX, y: sling.birdY };

    // Release slingshot band with spring snap-back
    sling.pouchVx = dx * 0.42;
    sling.pouchVy = dy * 0.42;
    sling.isDragging = false;
    sling.isInCancelZone = false;
    sling.jitterX = 0;
    sling.jitterY = 0;
    sling.pointerId = null;
    aimDots = [];
    aiAimDots = [];
    loadedBird = null;
    slowMoUsedThisShot = false;

    flightElapsedMs = 0;
    postImpactMs = 0;
    settleFrames = 0;
    birdsFiredCount++;
    runStats.shotsFired++;
    pigsAtShotStart = pigs.filter((p) => !p.dead).length;
    cam.overviewMode = false;
    cam.manualPan = false;
    gameState = STATE.FLYING;

    Audio.stopStretchLoop();
    Audio.playLaunch(type);
    Audio.startFlightLoop(type);
    addCameraKick('light', -dx, -dy);
    Particles.spawnFeathers(SLING.X, SLING.Y, cfg.color, 5);
    notifyHUD();
  }

  function triggerActiveBirdAbility() {
    if (gameState !== STATE.FLYING && gameState !== STATE.SETTLING) return;
    const mainBird = activeBirds[0];
    if (!mainBird || mainBird.dead || mainBird.abilityUsed) return;

    // Bomb bird can explode even after impact; other birds require mid-air activation
    if (mainBird.type !== 'black' && mainBird.hasImpacted) return;

    const cfg = CFG.BIRDS[mainBird.type];
    const b = mainBird.body;
    mainBird.abilityUsed = true;

    switch (cfg.ability) {
      case 'split': {
        // Blue bird splits into 3 mini birds!
        const vx = b.velocity.x;
        const vy = b.velocity.y;
        const spd = Math.hypot(vx, vy) * cfg.splitSpeedBoost;
        const baseAng = Math.atan2(vy, vx);

        Body.setVelocity(b, { x: Math.cos(baseAng) * spd, y: Math.sin(baseAng) * spd });
        for (const offset of [-cfg.splitSpreadRad, cfg.splitSpreadRad]) {
          const ang = baseAng + offset;
          const cloneBody = Bodies.circle(
            b.position.x,
            b.position.y + Math.sign(offset) * 14,
            cfg.radius,
            {
              density: cfg.density,
              friction: cfg.friction,
              restitution: cfg.restitution,
              frictionAir: 0.005,
              label: 'bird',
            }
          );
          Body.setVelocity(cloneBody, {
            x: Math.cos(ang) * spd,
            y: Math.sin(ang) * spd,
          });
          const cloneEnt = {
            id: entityIdSeq++,
            kind: 'bird',
            type: 'blue',
            body: cloneBody,
            radius: cfg.radius,
            dead: false,
            hasImpacted: false,
            abilityUsed: true,
            fuseTimer: 0,
            squash: 0.16,
          };
          entityMap.set(cloneBody.id, cloneEnt);
          activeBirds.push(cloneEnt);
          World.add(world, cloneBody);
        }
        Audio.playAbility('blue');
        Particles.spawnRing(b.position.x, b.position.y, 8, 56, '#7CCBFF', 0.28);
        Particles.spawnFeathers(b.position.x, b.position.y, cfg.color, 9);
        addShake(4);
        break;
      }

      case 'dash': {
        // Yellow bird turbo dash along velocity vector!
        const vx = b.velocity.x;
        const vy = b.velocity.y;
        const curSpd = Math.hypot(vx, vy);
        const ang = curSpd > 0.5 ? Math.atan2(vy, vx) : 0;
        const newSpd = Math.max(cfg.dashMinSpeed, curSpd * cfg.dashMultiplier);
        Body.setVelocity(b, {
          x: Math.cos(ang) * newSpd,
          y: Math.sin(ang) * newSpd,
        });
        mainBird.squash = 0.28;
        Audio.playAbility('yellow');
        Particles.spawnRing(b.position.x, b.position.y, 10, 68, '#FFE066', 0.25);
        Particles.spawnFeathers(b.position.x, b.position.y, cfg.color, 10);
        Particles.spawnSparks(b.position.x, b.position.y, '#FFF3B0', 10);
        addShake(5.5);
        break;
      }

      case 'explode': {
        // Black bomb bird instant massive blast!
        mainBird.fuseTimer = 0;
        queueExplosion(
          b.position.x,
          b.position.y,
          cfg.explosionRadius,
          cfg.explosionForce,
          cfg.explosionDamage,
          mainBird
        );
        break;
      }

      case 'egg': {
        // White Matilda drops explosive egg straight down and shoots upward!
        const eggBody = Bodies.circle(b.position.x, b.position.y + 18, 13, {
          density: 0.005,
          friction: 0.2,
          restitution: 0.1,
          frictionAir: 0.002,
          label: 'egg',
        });
        Body.setVelocity(eggBody, { x: b.velocity.x * 0.15, y: cfg.eggDropSpeed });
        const eggEnt = {
          id: entityIdSeq++,
          kind: 'egg',
          body: eggBody,
          dead: false,
        };
        entityMap.set(eggBody.id, eggEnt);
        eggs.push(eggEnt);
        World.add(world, eggBody);

        // Recoil Matilda up and forward
        Body.setVelocity(b, {
          x: Math.max(cfg.recoilVx, b.velocity.x * 1.15),
          y: cfg.recoilVy,
        });
        Body.setAngularVelocity(b, -0.18);
        Audio.playAbility('white');
        Particles.spawnRing(b.position.x, b.position.y + 10, 8, 52, '#FFFFFF', 0.24);
        Particles.spawnFeathers(b.position.x, b.position.y, '#FFFFFF', 10);
        addShake(4);
        break;
      }

      case 'boomerang': {
        // Hal spins wildly and accelerates backward like a boomerang!
        mainBird.boomerangTimerMs = cfg.boomerangDurationMs;
        Body.setAngularVelocity(b, -0.45);
        Audio.playAbility('green');
        Particles.spawnRing(b.position.x, b.position.y, 12, 74, '#4ADE80', 0.3);
        Particles.spawnFeathers(b.position.x, b.position.y, cfg.color, 9);
        addShake(4.5);
        break;
      }

      case 'heavy_slam': {
        // Terence heavy slam shockwave
        Body.setVelocity(b, { x: b.velocity.x * 1.15, y: Math.max(b.velocity.y + 8, 13) });
        Audio.playAbility('terence');
        Particles.spawnRing(b.position.x, b.position.y, 16, 115, '#DC2626', 0.32);
        applyRadialImpulse(b.position.x, b.position.y, 150, 0.09, 36, mainBird);
        addShake(9);
        break;
      }

      case 'warcry':
      default: {
        // Red bird short battle-cry shock nudge
        Audio.playAbility('red');
        Particles.spawnRing(b.position.x, b.position.y, 12, 92, '#FF6B6B', 0.28);
        Particles.spawnFeathers(b.position.x, b.position.y, cfg.color, 6);
        applyRadialImpulse(b.position.x, b.position.y, 130, 0.055, 22, mainBird);
        mainBird.squash = 0.2;
        break;
      }
    }
  }

  // =========================================================================
  // COLLISIONS, DAMAGE & EXPLOSIONS
  // =========================================================================
  function handleCollisionStart(event) {
    const pairs = event.pairs;
    for (let i = 0; i < pairs.length; i++) {
      const pair = pairs[i];
      const bodyA = pair.bodyA;
      const bodyB = pair.bodyB;
      const entA = entityMap.get(bodyA.id);
      const entB = entityMap.get(bodyB.id);

      // Spring bumper pad launch!
      if (entA && entA.kind === 'bumper' && !bodyB.isStatic) {
        triggerBumperBounce(entA, bodyB, entB);
        continue;
      }
      if (entB && entB.kind === 'bumper' && !bodyA.isStatic) {
        triggerBumperBounce(entB, bodyA, entA);
        continue;
      }

      // Explosive egg detonates immediately on touching anything except its parent bird
      if (entA && entA.kind === 'egg' && (!entB || entB.kind !== 'bird')) {
        detonateEgg(entA);
        continue;
      }
      if (entB && entB.kind === 'egg' && (!entA || entA.kind !== 'bird')) {
        detonateEgg(entB);
        continue;
      }

      // Mark bird impact (triggers Bomb fuse and settling clock)
      if (entA && entA.kind === 'bird') onBirdImpact(entA, bodyA, bodyB);
      if (entB && entB.kind === 'bird') onBirdImpact(entB, bodyB, bodyA);

      // Grace period right after loading level so towers settle cleanly with zero damage
      if (levelElapsedMs < WORLD.SPAWN_GRACE_MS) continue;

      const relVx = bodyA.velocity.x - bodyB.velocity.x;
      const relVy = bodyA.velocity.y - bodyB.velocity.y;
      const relSpeed = Math.hypot(relVx, relVy);
      if (relSpeed < 1.35) continue;

      // Ground impact dust puff when heavy objects or fast birds slam into the grass
      if (bodyA.label === 'ground' && relSpeed > 3.6 && bodyB.mass > 1.8) {
        const intensity = Math.min(1, (relSpeed * Math.min(3, bodyB.mass * 0.16)) / 14);
        Particles.spawnGroundDust(bodyB.position.x, intensity);
        if (relSpeed > 5.5) Audio.playGroundThud(intensity);
      } else if (bodyB.label === 'ground' && relSpeed > 3.6 && bodyA.mass > 1.8) {
        const intensity = Math.min(1, (relSpeed * Math.min(3, bodyA.mass * 0.16)) / 14);
        Particles.spawnGroundDust(bodyA.position.x, intensity);
        if (relSpeed > 5.5) Audio.playGroundThud(intensity);
      }

      // Snap out of slow-mo on dramatic impact with TNT or pig
      if (slowMoMs > 0 && ((entA && (entA.material === 'tnt' || entA.kind === 'pig')) || (entB && (entB.material === 'tnt' || entB.kind === 'pig')))) {
        slowMoMs = 0;
      }

      // Apply impact damage to both entities
      if (entA && (entA.kind === 'block' || entA.kind === 'pig')) {
        applyImpactDamage(entA, entB, bodyB, relSpeed);
      }
      if (entB && (entB.kind === 'block' || entB.kind === 'pig')) {
        applyImpactDamage(entB, entA, bodyA, relSpeed);
      }
    }
  }

  function triggerBumperBounce(bumperEnt, targetBody, targetEnt) {
    // Launch along the spring pad's upward surface normal
    const nx = Math.sin(bumperEnt.angle);
    const ny = -Math.cos(bumperEnt.angle);
    const curSpd = Math.hypot(targetBody.velocity.x, targetBody.velocity.y);
    const launchSpd = Math.max(CFG.MATERIALS.bumper.bounceSpeed, curSpd * 1.15);
    Body.setVelocity(targetBody, {
      x: nx * launchSpd + targetBody.velocity.x * 0.28,
      y: ny * launchSpd,
    });
    bumperEnt.compress = 1;
    if (targetEnt && targetEnt.kind === 'bird') {
      targetEnt.squash = 0.25;
      // Bouncing off a spring keeps bird airborne so ability still works & enables Trick-Shot bonus!
      targetEnt.hasImpacted = false;
      targetEnt.bouncedOffSpring = true;
    }
    Audio.playSpring();
    Particles.spawnSparks(bumperEnt.body.position.x, bumperEnt.body.position.y - 8, '#FDE047', 8);
    Particles.spawnRing(bumperEnt.body.position.x, bumperEnt.body.position.y, 10, 44, '#FBBF24', 0.22);
    addShake(4);
  }

  function distPointToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 0.0001) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function checkChainCuts() {
    if (chains.length === 0) return;
    for (let i = 0; i < chains.length; i++) {
      const ch = chains[i];
      if (ch.severed || !ch.payload || ch.payload.dead) continue;
      const bx = ch.payload.body.position.x;
      const by = ch.payload.body.position.y;
      let hit = null;
      for (let j = 0; j < activeBirds.length; j++) {
        const c = activeBirds[j];
        if (c.dead) continue;
        if (Math.hypot(c.body.velocity.x, c.body.velocity.y) < 4.5) continue;
        if (distPointToSegment(c.body.position.x, c.body.position.y, ch.anchorX, ch.anchorY, bx, by) < (c.radius || 10) + 7) {
          hit = c;
          break;
        }
      }
      if (!hit) {
        for (let j = 0; j < shrapnel.length; j++) {
          const c = shrapnel[j];
          if (c.dead) continue;
          if (Math.hypot(c.body.velocity.x, c.body.velocity.y) < 4.5) continue;
          if (distPointToSegment(c.body.position.x, c.body.position.y, ch.anchorX, ch.anchorY, bx, by) < 14) {
            hit = c;
            break;
          }
        }
      }
      if (hit) {
        ch.severed = true;
        chainCutCount++;
        World.remove(world, ch.constraint);
        Audio.playChainSnap();
        Particles.spawnSparks(hit.body.position.x, hit.body.position.y, '#E5E7EB', 9);
        Particles.spawnFloatingText(ch.anchorX, (ch.anchorY + by) * 0.5, 'CẮT ĐỨT!', '#FDE047', 0.9);
        addScore(300, undefined, undefined, '#FFFFFF', 1, true);
      }
    }
  }

  function checkBalloonPops() {
    if (balloons.length === 0) return;
    for (let i = 0; i < balloons.length; i++) {
      const bl = balloons[i];
      if (bl.popped) continue;
      bl.y = bl.baseY + Math.sin(timeSec * 2.4 + bl.phase) * 7;
      bl.constraint.pointA.y = bl.y;

      let poppedBy = null;
      for (let j = 0; j < activeBirds.length && !poppedBy; j++) {
        const p = activeBirds[j];
        if (!p.dead && Math.hypot(p.body.position.x - bl.x, p.body.position.y - bl.y) < bl.radius + (p.radius || 14) + 6) poppedBy = p;
      }
      for (let j = 0; j < shrapnel.length && !poppedBy; j++) {
        const p = shrapnel[j];
        if (!p.dead && Math.hypot(p.body.position.x - bl.x, p.body.position.y - bl.y) < bl.radius + 14) poppedBy = p;
      }
      for (let j = 0; j < ducks.length && !poppedBy; j++) {
        const p = ducks[j];
        if (!p.dead && Math.hypot(p.body.position.x - bl.x, p.body.position.y - bl.y) < bl.radius + 20) poppedBy = p;
      }

      if (poppedBy) {
        bl.popped = true;
        World.remove(world, bl.constraint);
        Audio.playBalloonPop();
        Particles.spawnRing(bl.x, bl.y, 6, 44, bl.color, 0.25);
        Particles.spawnSparks(bl.x, bl.y, bl.color, 10);
        Particles.spawnComicBurst(bl.x, bl.y, 'POP!', '#FEF08A', 0.85);
        addScore(CFG.MATERIALS.balloon.score, bl.x, bl.y - 12, '#FFFFFF', 0.9, true);
      }
    }
  }

  function spawnExplosionShrapnel(x, y) {
    for (let i = 0; i < 4; i++) {
      const ang = -Math.PI * 0.15 - (i / 3) * Math.PI * 0.7 + (Math.random() - 0.5) * 0.25;
      const spd = 14 + Math.random() * 6;
      const body = Bodies.circle(x + Math.cos(ang) * 26, y + Math.sin(ang) * 26, 6, {
        density: 0.004,
        restitution: 0.35,
        frictionAir: 0.008,
        label: 'shrapnel',
      });
      Body.setVelocity(body, { x: Math.cos(ang) * spd, y: Math.sin(ang) * spd });
      const shEnt = {
        id: entityIdSeq++,
        kind: 'shrapnel',
        body,
        radius: 6,
        lifeMs: 1150,
        dead: false,
      };
      entityMap.set(body.id, shEnt);
      shrapnel.push(shEnt);
      World.add(world, body);
    }
  }

  function onBirdImpact(birdEnt, birdBody, otherBody) {
    const relSpeed = Math.hypot(
      birdBody.velocity.x - otherBody.velocity.x,
      birdBody.velocity.y - otherBody.velocity.y
    );
    if (!birdEnt.hasImpacted && relSpeed > 2.2) {
      birdEnt.hasImpacted = true;
      if (activeBirds[0] === birdEnt) Audio.stopFlightLoop();
      birdEnt.squash = Math.min(0.28, relSpeed * 0.02);
      const cfg = CFG.BIRDS[birdEnt.type];
      Particles.spawnFeathers(birdBody.position.x, birdBody.position.y, cfg.color, 6);

      // Bomb bird automatically starts its short fuse on first hard impact
      if (birdEnt.type === 'black' && !birdEnt.abilityUsed && birdEnt.fuseTimer <= 0) {
        birdEnt.fuseTimer = cfg.autoFuseMs;
      }
    }
  }

  function applyImpactDamage(target, hitter, hitterBody, relSpeed) {
    if (target.dead) return;

    let threshold = 2.0;
    if (target.kind === 'block') {
      threshold = CFG.MATERIALS[target.material].damageThreshold;
    } else if (target.kind === 'pig') {
      threshold = CFG.PIGS[target.tier].damageThreshold;
    }

    if (relSpeed < threshold) return;

    // Mass ratio makes heavy stone crushing pigs or birds hitting wood feel authentic
    const hitterMass = hitterBody.isStatic ? Math.max(target.body.mass * 1.4, 5) : hitterBody.mass;
    const massFactor = Math.min(2.6, Math.max(0.55, Math.sqrt(hitterMass / Math.max(0.5, target.body.mass))));

    // Direct Pig Headshot Critical Strike & Spring-Bounce Trick-Shot bonuses!
    let speciesMult = 1.0;
    if (hitter && hitter.kind === 'bird') {
      const m = CFG.BIRDS[hitter.type].multipliers;
      speciesMult = target.kind === 'pig' ? m.pig : (m[target.material] || 1.0);
      if (hitter.isGiant) speciesMult *= 1.65;
      speciesMult *= getUpgradeMult('power');

      if (target.kind === 'pig' && !hitter.critAwarded && relSpeed > 6.5) {
        hitter.critAwarded = true;
        runStats.crits++;
        recordMissionProgress('tntAndCrits', 1);
        if (hitter.bouncedOffSpring) {
          trickShotsCount++;
          Audio.playCriticalHit();
          Particles.spawnComicBurst(target.body.position.x, target.body.position.y - 26, 'BẬT LÒ XO!', '#FBBF24', 1.05);
          addScore(CFG.SCORE.TRICK_BOUNCE_BONUS, target.body.position.x, target.body.position.y - 46, '#FDE047', 1.1, true);
          emitEventBanner('BẬT LÒ XO TRÚNG ĐÍCH · +1,500!', 'gold');
          speciesMult *= 1.35;
        } else if (!hitter.hasImpacted) {
          trickShotsCount++;
          Audio.playCriticalHit();
          Particles.spawnComicBurst(target.body.position.x, target.body.position.y - 24, 'CHÍ MẠNG!', '#FB7185', 1.05);
          addScore(CFG.SCORE.CRIT_HEADSHOT_BONUS, target.body.position.x, target.body.position.y - 44, '#FACC15', 1.1, true);
          speciesMult *= 1.45;
        }
      }
    } else if (hitter && hitter.kind === 'duck') {
      speciesMult = 1.75;
    } else if (hitter && hitter.kind === 'shrapnel') {
      speciesMult = 1.6;
    }

    const rawDamage = (relSpeed - threshold * 0.72) * 9.8 * massFactor * speciesMult;
    if (rawDamage < 4) return;

    damageEntity(target, rawDamage, relSpeed);
  }

  function damageEntity(ent, amount, impactSpeed = 6) {
    if (ent.dead) return;
    ent.hp -= amount;
    ent.flashTimer = 0.14;
    if (ent.kind === 'pig') ent.squash = 0.22;

    const pos = ent.body.position;

    if (ent.hp <= 0) {
      ent.dead = true;
      pendingDestroys.push(ent);
    } else {
      // King Pig enters dramatic RAGE PHASE below 50% HP!
      if (ent.kind === 'pig' && ent.tier === 'king' && !ent.raging && ent.hp <= ent.maxHp * 0.5) {
        ent.raging = true;
        Audio.playBossRage();
        Audio.setIntensity(2);
        Particles.spawnRing(pos.x, pos.y, 20, 145, '#EF4444', 0.45);
        Particles.spawnComicBurst(pos.x, pos.y - 36, 'NỔI GIẬN!', '#FCA5A5', 1.0);
        emitEventBanner('VUA HEO NỔI GIẬN! HẠ GỤC NGAY!', 'fire');
        emitGameEvent('boss_rage');
        addCameraKick('heavy', 0, -1);
        notifyHUD();
      }

      // Light/medium bump on TNT arms its flashing beep-beep countdown fuse!
      if (ent.kind === 'block' && ent.material === 'tnt' && ent.tntFuseMs <= 0) {
        const tntCfg = CFG.MATERIALS.tnt;
        if (amount >= tntCfg.primeDamageThreshold) {
          ent.tntFuseMs = tntCfg.primeFuseMs;
          ent.tntBeepAcc = 0;
          Audio.playTntBeep(0);
          Particles.spawnSparks(pos.x, pos.y - 16, '#FF6B35', 5);
        }
      }

      // Partial hit feedback
      const intensity = Math.min(1, impactSpeed / 16);
      if (ent.kind === 'pig') {
        Audio.playPigHit();
        if (amount > 16) Particles.spawnSparks(pos.x, pos.y, '#C4F08B', 4);
      } else {
        Audio.playImpact(ent.material, intensity);
        if (amount > 18) {
          Particles.spawnDebris(pos.x, pos.y, ent.material, 4, 0.6);
          addScore(Math.round(amount * CFG.SCORE.DAMAGE_SCORE_FACTOR));
        }
      }
      if (impactSpeed > 11) {
        addShake(Math.min(8, impactSpeed * 0.45));
        if (impactSpeed > 13.5 && Math.random() < 0.45) {
          const words = ['BAM!', 'SMASH!', 'CRACK!', 'POW!'];
          Particles.spawnComicBurst(pos.x, pos.y - 14, words[Math.floor(Math.random() * words.length)], '#FDE047', 0.82);
        }
      }
    }
  }

  function detonateEgg(eggEnt) {
    if (eggEnt.dead) return;
    eggEnt.dead = true;
    const cfg = CFG.BIRDS.white;
    const pos = eggEnt.body.position;
    queueExplosion(
      pos.x,
      pos.y,
      cfg.eggExplosionRadius,
      cfg.eggExplosionForce,
      cfg.eggExplosionDamage,
      eggEnt
    );
  }

  function queueExplosion(x, y, radius, force, damage, sourceEnt) {
    pendingExplosions.push({ x, y, radius, force, damage, sourceEnt });
  }

  function applyRadialImpulse(x, y, radius, maxForce, maxDamage, sourceEnt) {
    // Zero-allocation traversal over blocks, pigs, and activeBirds
    const groups = [blocks, pigs, activeBirds];
    for (let g = 0; g < groups.length; g++) {
      const list = groups[g];
      for (let i = 0; i < list.length; i++) {
        const ent = list[i];
        if (ent.dead || ent === sourceEnt) continue;
        const pos = ent.body.position;
        const dx = pos.x - x;
        const dy = pos.y - y;
        const dist = Math.hypot(dx, dy);
        if (dist >= radius || dist < 0.001) continue;

        const falloff = Math.pow(1 - dist / radius, 1.15);
        const nx = dx / dist;
        const ny = dy / dist;

        const f = maxForce * falloff * Math.min(4.2, Math.max(1.2, ent.body.mass * 0.55));
        Body.applyForce(ent.body, pos, {
          x: nx * f,
          y: (ny - 0.32) * f,
        });

        if (ent.kind === 'block' || ent.kind === 'pig') {
          damageEntity(ent, maxDamage * falloff, 16 * falloff);
        }
      }
    }
  }

  function processPendingQueue() {
    // 1. Destroy dead entities safely outside collision callback
    while (pendingDestroys.length > 0) {
      const ent = pendingDestroys.shift();
      const pos = { x: ent.body.position.x, y: ent.body.position.y };

      entityMap.delete(ent.body.id);
      World.remove(world, ent.body);

      if (ent.kind === 'pig') {
        const cfg = CFG.PIGS[ent.tier];
        runStats.pigsPopped++;
        birdCheerTimer = 1.15;
        recordMissionProgress('pigsPopped', 1);
        Audio.playPigPop();
        Particles.spawnPigPop(pos.x, pos.y, cfg.radius);
        registerComboBreak(pos.x, pos.y);
        addScore(cfg.score, pos.x, pos.y - 12, '#A7F36E', 1.12, true);
        addCameraKick('heavy', ent.body.velocity.x || 1, ent.body.velocity.y || -0.3);
        addHitstop(CFG.JUICE.HITSTOP_HEAVY_MS);
      } else if (ent.kind === 'block') {
        const matCfg = CFG.MATERIALS[ent.material];
        runStats.blocksDestroyed++;
        recordMissionProgress('blocksBroken', 1);
        if (ent.material === 'golden_egg') {
          Audio.playGoldenEgg();
          Particles.spawnGoldenBurst(pos.x, pos.y, 28);
          registerComboBreak(pos.x, pos.y);
          addScore(matCfg.score, pos.x, pos.y - 16, '#FACC15', 1.3, true);
          Particles.spawnFloatingText(pos.x, pos.y - 44, 'TRỨNG VÀNG!', '#FEF08A', 1.05);
          emitEventBanner('TÌM THẤY TRỨNG VÀNG · +15,000!', 'gold');
          if (activeLevelDef && !activeLevelDef.isCustom) {
            progress.goldenEggs[activeLevelDef.id] = true;
            saveProgress(progress);
          }
          addCameraKick('heavy', 0, -1);
        } else if (ent.material === 'tnt') {
          tntExplodedCount++;
          runStats.tntExploded++;
          recordMissionProgress('tntAndCrits', 1);
          registerComboBreak(pos.x, pos.y);
          queueExplosion(
            pos.x,
            pos.y,
            matCfg.explosionRadius,
            matCfg.explosionForce,
            matCfg.explosionDamage,
            ent
          );
          addScore(matCfg.score, pos.x, pos.y - 16, '#FFD166', 1.15, true);
        } else {
          Audio.playBreak(ent.material);
          Particles.spawnDebris(pos.x, pos.y, ent.material, 12, 1.0);
          registerComboBreak(pos.x, pos.y);
          addScore(matCfg.score, pos.x, pos.y - 8, '#FFF8DC', 0.88, true);
          addCameraKick('light', ent.body.velocity.x, ent.body.velocity.y);
        }
      }
    }

    // 2. Process queued explosions (supports TNT chain reactions!)
    while (pendingExplosions.length > 0) {
      const ex = pendingExplosions.shift();
      if (ex.sourceEnt && ex.sourceEnt.body) {
        ex.sourceEnt.dead = true;
        entityMap.delete(ex.sourceEnt.body.id);
        World.remove(world, ex.sourceEnt.body);
      }
      Audio.playExplosion();
      if (ex.sourceEnt && ex.sourceEnt.kind === 'bird') Audio.stopFlightLoop();
      slowMoMs = 0;
      const blastMult = getUpgradeMult('blast');
      const effRadius = ex.radius * blastMult;
      Particles.spawnExplosion(ex.x, ex.y, effRadius);
      Particles.spawnScorch(ex.x, effRadius);
      Particles.spawnComicBurst(ex.x, ex.y - 22, 'KABOOM!', '#FACC15', 1.15);
      addCameraKick('explosion', (ex.x - cam.x) * 0.01, -0.5);
      addHitstop(CFG.JUICE.HITSTOP_EXPLOSION_MS);
      applyRadialImpulse(ex.x, ex.y, effRadius, ex.force * blastMult, ex.damage * getUpgradeMult('power'), ex.sourceEnt);
      spawnExplosionShrapnel(ex.x, ex.y);
    }

    // If explosions killed more entities, flush them immediately
    if (pendingDestroys.length > 0) {
      processPendingQueue();
    }
  }

  // =========================================================================
  // PHYSICS & FSM TICK
  // =========================================================================
  function isWorldSettled() {
    const vThresh = CFG.JUICE.SETTLE_VELOCITY_THRESHOLD;
    const aThresh = CFG.JUICE.SETTLE_ANGULAR_THRESHOLD;

    for (let i = 0; i < activeBirds.length; i++) {
      const b = activeBirds[i];
      if (b.dead) continue;
      if (b.fuseTimer > 0) return false;
      const v = Math.hypot(b.body.velocity.x, b.body.velocity.y);
      if (v > vThresh * 1.4) return false;
    }
    for (let i = 0; i < eggs.length; i++) {
      if (!eggs[i].dead) return false;
    }
    for (let i = 0; i < pigs.length; i++) {
      const p = pigs[i];
      if (p.dead) continue;
      if (p.chiliFuseMs > 0) return false;
      if (Math.hypot(p.body.velocity.x, p.body.velocity.y) > vThresh) return false;
    }
    for (let i = 0; i < ducks.length; i++) {
      if (!ducks[i].dead) return false;
    }
    for (let i = 0; i < blocks.length; i++) {
      const bl = blocks[i];
      if (bl.dead) continue;
      if (bl.tntFuseMs > 0) return false;
      if (
        Math.hypot(bl.body.velocity.x, bl.body.velocity.y) > vThresh ||
        Math.abs(bl.body.angularVelocity) > aThresh
      ) {
        return false;
      }
    }
    for (let i = 0; i < shrapnel.length; i++) {
      if (!shrapnel[i].dead) return false;
    }
    if (eagle.active) return false;
    return true;
  }

  function clearSpentBirds() {
    for (let i = 0; i < activeBirds.length; i++) {
      const b = activeBirds[i];
      if (!b.dead) {
        const pos = b.body.position;
        Particles.spawnFeathers(pos.x, pos.y, CFG.BIRDS[b.type].color, 5);
        b.dead = true;
        entityMap.delete(b.body.id);
        World.remove(world, b.body);
      }
    }
    activeBirds = [];
    for (let i = 0; i < eggs.length; i++) {
      const e = eggs[i];
      if (!e.dead) {
        e.dead = true;
        entityMap.delete(e.body.id);
        World.remove(world, e.body);
      }
    }
    eggs = [];
  }

  function checkRoundEndOrNextBird() {
    const alivePigs = pigs.filter((p) => !p.dead).length;
    if (alivePigs === 0) {
      enterVictory();
      return;
    }

    clearSpentBirds();

    // If the player missed every pig on this shot, surviving pigs chuckle & taunt!
    if (alivePigs >= pigsAtShotStart && alivePigs > 0) {
      pigTauntTimer = 1.65;
      Audio.playPigHit();
      emitGameEvent('miss');
    }

    if (loadNextBirdIntoSlingshot()) {
      gameState = STATE.AIMING;
      focusOnSlingshot();
      if (uiCallbacks.onStateChange) uiCallbacks.onStateChange(gameState);
      notifyHUD();
    } else {
      enterDefeat();
    }
  }

  function evaluateChallenge(lvl) {
    if (!lvl || !lvl.challenge) return false;
    const ch = lvl.challenge;
    if (ch.type === 'max_birds') return birdsFiredCount <= ch.max;
    if (ch.type === 'all_tnt') return totalTntCount > 0 && tntExplodedCount >= totalTntCount;
    if (ch.type === 'cut_chain') return chainCutCount > 0;
    return false;
  }

  function enterVictory() {
    if (gameState === STATE.VICTORY) return;
    gameState = STATE.VICTORY;
    Audio.setIntensity(0);

    // Award 10,000 bonus per unused bird (skill runs only; Eagle clears earn Eagle Feather medal!)
    const unusedCount = birdQueue.length + (loadedBird ? 1 : 0);
    if (!usedMightyEagleThisRun) {
      for (let i = 0; i < unusedCount; i++) {
        const bx = SLING.X - i * 46;
        const by = WORLD.GROUND_Y - 58;
        addScore(CFG.SCORE.UNUSED_BIRD_BONUS, bx, by, '#FFE066', 1.18);
      }
    }

    // 1-Shot Clear bonus (skill runs only)!
    const oneShotClear = !usedMightyEagleThisRun && birdsFiredCount <= 1;
    if (oneShotClear) {
      trickShotsCount++;
      addScore(CFG.SCORE.ONE_SHOT_CLEAR_BONUS, SLING.X + 200, WORLD.GROUND_Y - 140, '#FACC15', 1.25);
    }

    const lvl = activeLevelDef || window.AB.LEVELS[currentLevelIdx];
    const eagleCleared = usedMightyEagleThisRun && !lvl.isEndless && !lvl.isCustom;
    let earnedStars = 0;
    if (!eagleCleared) {
      earnedStars = 1;
      if (score >= lvl.stars[2]) earnedStars = 3;
      else if (score >= lvl.stars[1]) earnedStars = 2;
    }

    const challengeMet = !eagleCleared && evaluateChallenge(lvl);

    // Style Rank calculation (S+, S, A, B, or EAGLE for Mighty Eagle clears!)
    let styleRank = eagleCleared ? 'EAGLE' : 'B';
    if (!eagleCleared) {
      if (earnedStars === 3 && (oneShotClear || challengeMet || trickShotsCount >= 2)) styleRank = 'S+';
      else if (earnedStars === 3) styleRank = 'S';
      else if (earnedStars === 2) styleRank = 'A';
    }

    // Earn Gold Coins purely from play!
    const earnedCoins = Math.max(
      20,
      Math.round((score / 1000) * CFG.SCORE.COINS_PER_1000_SCORE) +
        (eagleCleared ? 30 : earnedStars * CFG.SCORE.COINS_PER_STAR) +
        (challengeMet ? 40 : 0) +
        (lvl.isEndless ? endlessWave * 15 : 0)
    );
    progress.coins = (progress.coins || 0) + earnedCoins;

    let isNewBest = false;
    let bestScoreVal = score;

    if (lvl.isEndless) {
      endlessTotalScore += score;
      bestScoreVal = Math.max(progress.bestEndlessScore || 0, endlessTotalScore);
      if (endlessTotalScore > (progress.bestEndlessScore || 0)) {
        progress.bestEndlessScore = endlessTotalScore;
        isNewBest = true;
      }
      if (endlessWave > (progress.bestEndlessWave || 0)) {
        progress.bestEndlessWave = endlessWave;
      }
      saveProgress(progress);
    } else if (!lvl.isCustom) {
      const prevBest = progress.bestScores[lvl.id] || 0;
      if (!eagleCleared) {
        isNewBest = score > prevBest;
        if (isNewBest) progress.bestScores[lvl.id] = score;
        progress.stars[lvl.id] = Math.max(progress.stars[lvl.id] || 0, earnedStars);
        if (challengeMet) progress.challenges[lvl.id] = true;
      } else {
        progress.eagleMedals = progress.eagleMedals || {};
        progress.eagleMedals[lvl.id] = true;
      }
      bestScoreVal = progress.bestScores[lvl.id] || score;
      progress.unlocked = Math.max(progress.unlocked || 1, Math.min(window.AB.LEVELS.length, lvl.id + 1));
      saveProgress(progress);
    } else {
      saveProgress(progress);
    }

    // Festive victory confetti burst!
    Particles.spawnGoldenBurst(SLING.X + 180, WORLD.GROUND_Y - 220, 32);
    Particles.spawnGoldenBurst((activeLevelDef ? activeLevelDef.focusX : 1300), WORLD.GROUND_Y - 260, 34);

    Audio.playVictory();
    for (let s = 0; s < earnedStars; s++) {
      setTimeout(() => Audio.playStar(s), 360 + s * 220);
    }

    notifyHUD();
    if (uiCallbacks.onVictory) {
      uiCallbacks.onVictory({
        level: lvl,
        isCustom: Boolean(lvl.isCustom),
        isEndless: Boolean(lvl.isEndless),
        endlessWave,
        endlessTotalScore,
        score,
        bestScore: bestScoreVal,
        isNewBest,
        stars: earnedStars,
        eagleCleared,
        styleRank,
        earnedCoins,
        totalCoins: progress.coins,
        unusedBirds: unusedCount,
        runStats: { ...runStats },
        challenge: lvl.challenge || null,
        challengeMet,
        hasNext: Boolean(lvl.isEndless) || (!lvl.isCustom && currentLevelIdx < window.AB.LEVELS.length - 1),
      });
    }
  }

  function enterDefeat() {
    if (gameState === STATE.DEFEAT) return;
    gameState = STATE.DEFEAT;
    Audio.setIntensity(0);
    pigTauntTimer = 8.0;
    defeatNoteTimer = 0.25;
    // Distinct Defeat visual vocabulary: surviving pigs celebrate with cheeky music notes!
    for (let i = 0; i < pigs.length; i++) {
      if (!pigs[i].dead) Particles.spawnMusicNote(pigs[i].body.position.x, pigs[i].body.position.y - pigs[i].radius);
    }
    Audio.playDefeat();
    notifyHUD();
    if (uiCallbacks.onDefeat) {
      const lvl = activeLevelDef || window.AB.LEVELS[currentLevelIdx];
      uiCallbacks.onDefeat({
        level: lvl,
        isCustom: Boolean(lvl.isCustom),
        score,
        pigsLeft: pigs.filter((p) => !p.dead).length,
        runStats: { ...runStats },
      });
    }
  }

  function checkDramaticSlowMo() {
    if (slowMoUsedThisShot || slowMoMs > 0 || gameState !== STATE.FLYING) return;
    let alivePigCount = 0;
    for (let i = 0; i < pigs.length; i++) if (!pigs[i].dead) alivePigCount++;
    if (alivePigCount === 0) return;

    const triggerDist = CFG.JUICE.SLOWMO_TRIGGER_DIST;
    const minSpeed = CFG.JUICE.SLOWMO_MIN_SPEED;
    const projGroups = [activeBirds, eggs];

    for (let g = 0; g < projGroups.length; g++) {
      const list = projGroups[g];
      for (let i = 0; i < list.length; i++) {
        const proj = list[i];
        if (proj.dead) continue;
        const pos = proj.body.position;
        const vx = proj.body.velocity.x;
        const vy = proj.body.velocity.y;
        const speed = Math.hypot(vx, vy);
        if (speed < minSpeed) continue;

        for (let j = 0; j < blocks.length; j++) {
          const bl = blocks[j];
          if (bl.dead || bl.material !== 'tnt') continue;
          const dx = bl.body.position.x - pos.x;
          const dy = bl.body.position.y - pos.y;
          if (Math.hypot(dx, dy) < triggerDist && dx * vx + dy * vy > 0) {
            slowMoMs = CFG.JUICE.SLOWMO_DURATION_MS;
            slowMoUsedThisShot = true;
            Audio.playSlowMo();
            return;
          }
        }

        for (let j = 0; j < pigs.length; j++) {
          const p = pigs[j];
          if (p.dead || (p.tier !== 'king' && alivePigCount > 1)) continue;
          const dx = p.body.position.x - pos.x;
          const dy = p.body.position.y - pos.y;
          if (Math.hypot(dx, dy) < triggerDist && dx * vx + dy * vy > 0) {
            slowMoMs = CFG.JUICE.SLOWMO_DURATION_MS;
            slowMoUsedThisShot = true;
            Audio.playSlowMo();
            return;
          }
        }
      }
    }
  }

  // =========================================================================
  // POWER-UPS & SPELLS (ANGRY BIRDS 2 / FRIENDS / CLASSIC)
  // =========================================================================
  function activatePowerUp(id) {
    if (gameState === STATE.MENU || gameState === STATE.VICTORY || gameState === STATE.DEFEAT) return false;
    if (window.AB.Editor && window.AB.Editor.isActive()) return false;
    if (!powerupCharges[id] || powerupCharges[id] <= 0) return false;

    Audio.unlock();

    if (id === 'duck_rain') {
      powerupCharges[id]--;
      const cfg = CFG.POWERUPS.duck_rain;
      const lvl = activeLevelDef || window.AB.LEVELS[currentLevelIdx];
      const cx = lvl.focusX || 1340;
      for (let i = 0; i < cfg.duckCount; i++) {
        setTimeout(() => {
          if (gameState === STATE.MENU || gameState === STATE.VICTORY || gameState === STATE.DEFEAT) return;
          const dx = cx + (Math.random() - 0.5) * 440;
          const dy = 20 - Math.random() * 80;
          const body = Bodies.circle(dx, dy, 17, {
            density: 0.0046,
            restitution: 0.62,
            friction: 0.3,
            frictionAir: 0.004,
            label: 'duck',
          });
          Body.setVelocity(body, { x: (Math.random() - 0.5) * 4, y: 11 + Math.random() * 5 });
          Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.25);
          const duckEnt = { id: entityIdSeq++, kind: 'duck', body, radius: 17, lifeMs: 4200, dead: false };
          entityMap.set(body.id, duckEnt);
          ducks.push(duckEnt);
          World.add(world, body);
          Audio.playDuckQuack();
        }, i * 115);
      }
      Particles.spawnFloatingText(cx, 200, 'MƯA VỊT VÀNG!', '#FACC15', 1.3);
      if (gameState === STATE.AIMING && !sling.isDragging) {
        cam.targetX = cx;
        clampCameraTargets();
      }
      notifyHUD();
      return true;
    }

    if (id === 'frost') {
      powerupCharges[id]--;
      Audio.playFrostWave();
      frostFlashAlpha = 1;
      const iceCfg = CFG.MATERIALS.ice;
      let converted = 0;
      for (let i = 0; i < blocks.length; i++) {
        const bl = blocks[i];
        if (bl.dead || bl.material === 'ice' || bl.material === 'tnt' || bl.material === 'golden_egg') continue;
        bl.material = 'ice';
        bl.hp = Math.min(bl.hp, iceCfg.hp);
        bl.maxHp = iceCfg.hp;
        bl.frosted = true;
        bl.flashTimer = 0.25;
        converted++;
        if (converted <= 14) Particles.spawnFrostBurst(bl.body.position.x, bl.body.position.y, 6);
      }
      const lvl = activeLevelDef || window.AB.LEVELS[currentLevelIdx];
      Particles.spawnFloatingText(lvl.focusX || 1340, 240, 'ĐÓNG BĂNG TOÀN BỘ!', '#7DD3FC', 1.25);
      addShake(6);
      notifyHUD();
      return true;
    }

    if (id === 'chili') {
      const candidates = pigs.filter((p) => !p.dead && p.chiliFuseMs <= 0);
      if (candidates.length === 0) return false;
      powerupCharges[id]--;
      // Prefer non-king pigs first if available so boss battles stay dramatic
      const normals = candidates.filter((p) => p.tier !== 'king');
      const pool = normals.length > 0 ? normals : candidates;
      const target = pool[Math.floor(Math.random() * pool.length)];
      target.chiliFuseMs = 760;
      Audio.playChiliIgnite();
      Particles.spawnFloatingText(target.body.position.x, target.body.position.y - 36, 'ỚT CAY SIÊU NỔ!', '#FB7185', 1.15);
      Particles.spawnSparks(target.body.position.x, target.body.position.y, '#FF6B35', 14);
      notifyHUD();
      return true;
    }

    if (id === 'laser') {
      if (laserSightActive) return false;
      powerupCharges[id]--;
      laserSightActive = true;
      Audio.playPowerUp();
      Particles.spawnRing(SLING.X, SLING.Y, 10, 64, '#EF4444', 0.3);
      Particles.spawnFloatingText(SLING.X, SLING.Y - 46, 'TIA LASER NGẮM!', '#F87171', 1.1);
      notifyHUD();
      return true;
    }

    if (id === 'giant') {
      if (!loadedBird || loadedBird.isGiant) return false;
      powerupCharges[id]--;
      loadedBird.isGiant = true;
      Audio.playPowerUp();
      Particles.spawnGoldenBurst(SLING.X, SLING.Y, 18);
      Particles.spawnFloatingText(SLING.X, SLING.Y - 52, 'KHỔNG LỒ HÓA!', '#FACC15', 1.2);
      addShake(5);
      notifyHUD();
      return true;
    }

    if (id === 'mighty_eagle') {
      if (eagle.active) return false;
      powerupCharges[id]--;
      usedMightyEagleThisRun = true;
      runStats.usedMightyEagle = true;
      const lvl = activeLevelDef || window.AB.LEVELS[currentLevelIdx];
      eagle.active = true;
      eagle.progress = 0;
      eagle.struck = false;
      eagle.targetX = lvl.focusX || 1350;
      eagle.x = -340;
      eagle.y = -140;
      eagle.skyDim = 0.05;
      eagle.flashAlpha = 0;
      Audio.playEagleScreech();
      emitEventBanner('ĐẠI BÀNG HUYỀN THOẠI XUẤT KÍCH!', 'fire');
      emitGameEvent('mighty_eagle');
      focusOnOverview();
      notifyHUD();
      return true;
    }

    return false;
  }

  function stepMightyEagle(dtMs) {
    if (!eagle.active) {
      if (eagle.skyDim > 0) eagle.skyDim = Math.max(0, eagle.skyDim - dtMs / 500);
      if (eagle.flashAlpha > 0) eagle.flashAlpha = Math.max(0, eagle.flashAlpha - dtMs / 360);
      return;
    }
    eagle.progress += dtMs / 1380;
    const t = Math.min(1, eagle.progress);
    eagle.skyDim = t < 0.72 ? Math.min(0.62, t * 2.2) : Math.max(0, (1 - t) * 2.2);
    if (eagle.flashAlpha > 0) eagle.flashAlpha = Math.max(0, eagle.flashAlpha - dtMs / 320);

    // Sweeping parabolic V-dive through the entire fortress!
    const startX = -320;
    const endX = WORLD.WIDTH + 380;
    const prevX = eagle.x;
    const prevY = eagle.y;
    eagle.x = startX + (endX - startX) * t;
    const diveDepth = Math.sin(t * Math.PI);
    eagle.y = -110 + diveDepth * (WORLD.GROUND_Y - 125);
    eagle.angle = Math.atan2(eagle.y - prevY, eagle.x - prevX);

    if (Math.random() < 0.75) {
      Particles.spawnFeathers(eagle.x - 40, eagle.y, '#FFFFFF', 2);
      Particles.spawnSparks(eagle.x - 20, eagle.y, '#FDE047', 1);
    }

    // Colossal seismic strike right as the Eagle sweeps through the fortress!
    if (!eagle.struck && eagle.x >= eagle.targetX - 80) {
      eagle.struck = true;
      eagle.flashAlpha = settings.reducedMotion ? 0 : 0.85;
      Audio.playEagleCrash();
      addCameraKick('seismic', 1, 0.35);
      addHitstop(80);
      Particles.spawnExplosion(eagle.targetX, WORLD.GROUND_Y - 130, 320);
      Particles.spawnScorch(eagle.targetX - 100, 220);
      Particles.spawnScorch(eagle.targetX + 90, 220);
      Particles.spawnFeathers(eagle.targetX, WORLD.GROUND_Y - 160, '#FFFFFF', 24);
      Particles.spawnFeathers(eagle.targetX, WORLD.GROUND_Y - 160, '#FACC15', 14);
      Particles.spawnComicBurst(eagle.targetX, WORLD.GROUND_Y - 220, 'SAN PHẲNG!', '#FACC15', 1.45);
      applyRadialImpulse(eagle.targetX, WORLD.GROUND_Y - 140, 560, 0.36, 360, null);
      for (let i = 0; i < balloons.length; i++) {
        if (!balloons[i].popped) {
          balloons[i].popped = true;
          World.remove(world, balloons[i].constraint);
        }
      }
      processPendingQueue();
    }

    if (eagle.progress >= 1) {
      eagle.active = false;
    }
  }

  function applyEnvironmentalForces() {
    if (fans.length === 0 && gravityWells.length === 0) return;
    const groups = [activeBirds, ducks, eggs, blocks, pigs];

    for (let gIdx = 0; gIdx < groups.length; gIdx++) {
      const list = groups[gIdx];
      const isProjectile = gIdx <= 2;
      for (let i = 0; i < list.length; i++) {
        const ent = list[i];
        if (ent.dead || ent.body.isStatic) continue;
        const pos = ent.body.position;

        for (let f = 0; f < fans.length; f++) {
          const fn = fans[f];
          const rx = pos.x - fn.x;
          const ry = pos.y - fn.y;
          const along = rx * fn.dirX + ry * fn.dirY;
          const perp = Math.abs(-rx * fn.dirY + ry * fn.dirX);
          if (along >= 0 && along <= fn.range && perp <= fn.width * 0.5) {
            const atten = 1 - (along / fn.range) * 0.45;
            const mag = fn.force * atten * ent.body.mass * (isProjectile ? 1.15 : 0.45);
            Body.applyForce(ent.body, pos, { x: fn.dirX * mag, y: fn.dirY * mag });
          }
        }

        for (let w = 0; w < gravityWells.length; w++) {
          const gw = gravityWells[w];
          const dx = gw.x - pos.x;
          const dy = gw.y - pos.y;
          const dist = Math.hypot(dx, dy);
          if (dist < gw.radius && dist > gw.coreRadius) {
            const falloff = 1 - dist / gw.radius;
            const mag = gw.strength * falloff * ent.body.mass * (isProjectile ? 1.1 : 0.35);
            Body.applyForce(ent.body, pos, { x: (dx / dist) * mag, y: (dy / dist) * mag });
          }
        }
      }
    }
  }

  function hasHighSpeedBody() {
    for (let i = 0; i < activeBirds.length; i++) {
      const b = activeBirds[i];
      if (!b.dead && Math.hypot(b.body.velocity.x, b.body.velocity.y) > 14) return true;
    }
    return false;
  }

  function stepFixed(dtMs) {
    // Dramatic slow-mo scales physics time smoothly while keeping real-time countdown crisp
    let simDtMs = dtMs;
    if (slowMoMs > 0) {
      slowMoMs = Math.max(0, slowMoMs - dtMs);
      simDtMs = dtMs * CFG.JUICE.SLOWMO_SCALE;
      slowMoAlpha = Math.min(1, slowMoAlpha + 0.18);
    } else if (slowMoAlpha > 0) {
      slowMoAlpha = Math.max(0, slowMoAlpha - 0.12);
    }

    const dtSec = simDtMs / 1000;
    timeSec += dtMs / 1000;
    if (pigTauntTimer > 0) pigTauntTimer = Math.max(0, pigTauntTimer - dtMs / 1000);
    if (birdCheerTimer > 0) birdCheerTimer = Math.max(0, birdCheerTimer - dtMs / 1000);
    if (frostFlashAlpha > 0) frostFlashAlpha = Math.max(0, frostFlashAlpha - dtMs / 550);
    if (comboTimerMs > 0) {
      comboTimerMs -= dtMs;
      if (comboTimerMs <= 0) {
        comboCount = 0;
        notifyHUD();
      }
    }

    // Update adaptive BGM intensity smoothly from live gameplay state
    const kingRaging = pigs.some((p) => !p.dead && p.tier === 'king' && p.raging);
    Audio.setIntensity(kingRaging ? 2 : comboCount >= 4 ? 1 : 0);

    // Distinct Defeat celebration: surviving pigs float cheeky musical notes
    if (gameState === STATE.DEFEAT) {
      defeatNoteTimer -= dtMs / 1000;
      if (defeatNoteTimer <= 0) {
        defeatNoteTimer = 0.9;
        for (let i = 0; i < pigs.length; i++) {
          if (!pigs[i].dead && Math.random() < 0.55) {
            Particles.spawnMusicNote(pigs[i].body.position.x, pigs[i].body.position.y - pigs[i].radius);
          }
        }
      }
    }

    // Update particles even during hitstop so impacts feel crisp & juicy
    Particles.update(dtSec);

    // Step tiered directional camera kick cleanly back to exact zero
    stepCameraKick(dtMs);

    // Smooth Antigravity AI auto-draw & launch animation
    if (aiShot.active) {
      if (gameState !== STATE.AIMING || !loadedBird) {
        aiShot.active = false;
      } else {
        aiShot.elapsedMs += dtMs;
        const t = Math.min(1, aiShot.elapsedMs / aiShot.durationMs);
        const ease = 1 - Math.pow(1 - t, 3);
        const px = SLING.X + (aiShot.targetPx - SLING.X) * ease;
        const py = SLING.Y + (aiShot.targetPy - SLING.Y) * ease;
        sling.isDragging = true;
        updateSlingPull(px, py);
        if (t >= 1) {
          aiShot.active = false;
          const shouldArm = aiShot.abilityMode !== 'none';
          launchLoadedBird();
          aiShot.flightAbilityArmed = shouldArm;
          aiShot.flightElapsedMs = 0;
        }
      }
    }

    // Physics-frame-accurate mid-air ability trigger for AI shots (immune to slow-mo/lag!)
    if (aiShot.flightAbilityArmed) {
      const lead = activeBirds[0];
      if (!lead || lead.dead || lead.abilityUsed || (lead.type !== 'black' && lead.hasImpacted)) {
        aiShot.flightAbilityArmed = false;
      } else {
        aiShot.flightElapsedMs += simDtMs;
        const bx = lead.body.position.x;
        const by = lead.body.position.y;
        let fireNow = false;
        if (aiShot.abilityMode === 'x_reach' && bx >= aiShot.abilityTriggerX) {
          fireNow = true;
        } else if (aiShot.abilityMode === 'near_target') {
          const d = Math.hypot(bx - aiShot.abilityTargetX, by - aiShot.abilityTargetY);
          if (d <= 68 || aiShot.flightElapsedMs >= aiShot.abilityDelayMs) fireNow = true;
        } else if (aiShot.abilityMode === 'time' && aiShot.flightElapsedMs >= aiShot.abilityDelayMs) {
          fireNow = true;
        }
        if (fireNow) {
          aiShot.flightAbilityArmed = false;
          triggerActiveBirdAbility();
        }
      }
    }

    // Slingshot band spring return when not dragging, or subtle full-draw jitter + continuous stretch audio
    if (!sling.isDragging) {
      const dx = SLING.X - sling.pouchX;
      const dy = SLING.Y - sling.pouchY;
      sling.pouchVx = (sling.pouchVx + dx * SLING.ELASTIC_SNAP_STIFFNESS) * SLING.ELASTIC_SNAP_DAMPING;
      sling.pouchVy = (sling.pouchVy + dy * SLING.ELASTIC_SNAP_STIFFNESS) * SLING.ELASTIC_SNAP_DAMPING;
      sling.pouchX += sling.pouchVx;
      sling.pouchY += sling.pouchVy;
      sling.tension = Math.min(1, Math.hypot(dx, dy) / SLING.MAX_PULL);
      sling.jitterX = 0;
      sling.jitterY = 0;
      if (loadedBird) {
        sling.birdX = sling.pouchX;
        sling.birdY = sling.pouchY;
        sling.birdAngle = 0;
      }
    } else {
      Audio.updateStretchLoop(sling.tension, 0);
      if (sling.tension > SLING.MAX_TENSION_JITTER_THRESHOLD) {
        const excess = (sling.tension - SLING.MAX_TENSION_JITTER_THRESHOLD) / (1 - SLING.MAX_TENSION_JITTER_THRESHOLD);
        const amp = SLING.MAX_TENSION_JITTER_PX * (0.35 + excess * 0.65);
        sling.jitterX = (Math.random() * 2 - 1) * amp;
        sling.jitterY = (Math.random() * 2 - 1) * amp;
      } else {
        sling.jitterX = 0;
        sling.jitterY = 0;
      }
    }

    // Hitstop freezes physics briefly on massive collisions/explosions — buffered player inputs execute immediately on exit!
    if (hitstopMs > 0) {
      hitstopMs = Math.max(0, hitstopMs - dtMs);
      return;
    }
    if (bufferedAbility) {
      bufferedAbility = false;
      triggerActiveBirdAbility();
    }

    if (gameState === STATE.MENU || (window.AB.Editor && window.AB.Editor.isActive())) {
      // Still allow smooth camera interpolation while editing
      cam.x += (cam.targetX - cam.x) * CFG.CAMERA.FOLLOW_LERP;
      cam.y += (cam.targetY - cam.y) * CFG.CAMERA.FOLLOW_LERP;
      cam.zoom += (cam.targetZoom - cam.zoom) * CFG.CAMERA.ZOOM_LERP;
      return;
    }

    // Check dramatic slow-mo triggers before stepping
    checkDramaticSlowMo();

    // Step Mighty Eagle dive spectacle
    stepMightyEagle(dtMs);

    // Adaptive physics sub-stepping prevents high-speed Chuck/Hal/Terence tunneling!
    levelElapsedMs += simDtMs;
    const subSteps = hasHighSpeedBody() ? 2 : 1;
    const subDt = simDtMs / subSteps;
    for (let s = 0; s < subSteps; s++) {
      applyEnvironmentalForces();
      Engine.update(engine, subDt);
      checkChainCuts();
      checkBalloonPops();
      processPendingQueue();
    }

    // Update falling Golden Ducks lifetime
    for (let i = 0; i < ducks.length; i++) {
      const dk = ducks[i];
      if (dk.dead) continue;
      dk.lifeMs -= simDtMs;
      if (dk.lifeMs <= 0 || dk.body.position.y > WORLD.HEIGHT + 120) {
        dk.dead = true;
        Particles.spawnFeathers(dk.body.position.x, dk.body.position.y, '#FACC15', 4);
        entityMap.delete(dk.body.id);
        World.remove(world, dk.body);
      }
    }

    // Check if an off-turn spell (Duck Rain / Chili) cleared the last pig!
    if (gameState === STATE.AIMING && pigs.length > 0 && pigs.every((p) => p.dead)) {
      enterVictory();
      return;
    }

    // Update visual timers (flash, squash, TNT countdown fuse, bumpers, banners, shrapnel, Bomb fuse)
    for (let i = 0; i < bumpers.length; i++) {
      if (bumpers[i].compress > 0.01) bumpers[i].compress *= 0.84;
      else bumpers[i].compress = 0;
    }

    // Keep banners physically anchored to their host roof block — detach & tumble if broken/toppled!
    for (let i = 0; i < banners.length; i++) {
      const bn = banners[i];
      if (bn.alpha <= 0) continue;
      if (!bn.detached) {
        const hb = bn.hostBlock;
        if (!hb || hb.dead || Math.abs(hb.body.angle) > 0.55) {
          bn.detached = true;
          bn.vx = (Math.random() - 0.5) * 4;
          bn.vy = -2.5;
          bn.vAngle = (Math.random() < 0.5 ? -1 : 1) * 0.14;
        } else {
          const cos = Math.cos(hb.body.angle);
          const sin = Math.sin(hb.body.angle);
          bn.x = hb.body.position.x + bn.offsetX * cos - bn.offsetY * sin;
          bn.y = hb.body.position.y + bn.offsetX * sin + bn.offsetY * cos;
          bn.angle = hb.body.angle;
        }
      } else {
        const sc = dtSec * 60;
        bn.vy += 0.32 * sc;
        bn.x += bn.vx * sc;
        bn.y += bn.vy * sc;
        bn.angle += bn.vAngle * sc;
        bn.alpha = Math.max(0, bn.alpha - dtSec * 1.15);
      }
    }

    for (let i = 0; i < shrapnel.length; i++) {
      const sh = shrapnel[i];
      if (sh.dead) continue;
      sh.lifeMs -= simDtMs;
      if (Math.random() < 0.5) {
        Particles.spawnSparks(sh.body.position.x, sh.body.position.y, '#FFB703', 1);
      }
      if (sh.lifeMs <= 0) {
        sh.dead = true;
        entityMap.delete(sh.body.id);
        World.remove(world, sh.body);
      }
    }

    for (let i = 0; i < blocks.length; i++) {
      const bl = blocks[i];
      if (bl.dead) continue;
      if (bl.flashTimer > 0) bl.flashTimer = Math.max(0, bl.flashTimer - dtSec);
      if (bl.tntFuseMs > 0) {
        bl.tntFuseMs -= simDtMs;
        bl.tntBeepAcc += simDtMs;
        const urgency = 1 - Math.max(0, bl.tntFuseMs / CFG.MATERIALS.tnt.primeFuseMs);
        const beepInterval = 260 - urgency * 150;
        if (bl.tntBeepAcc >= beepInterval) {
          bl.tntBeepAcc = 0;
          Audio.playTntBeep(urgency);
          Particles.spawnSparks(bl.body.position.x, bl.body.position.y - 20, '#FF6B35', 2);
        }
        if (bl.tntFuseMs <= 0) {
          bl.dead = true;
          pendingDestroys.push(bl);
        }
      }
    }
    for (let i = 0; i < pigs.length; i++) {
      const p = pigs[i];
      if (p.dead) continue;
      if (p.flashTimer > 0) p.flashTimer = Math.max(0, p.flashTimer - dtSec);
      if (Math.abs(p.squash) > 0.004) p.squash *= CFG.JUICE.SQUASH_DECAY;
      else p.squash = 0;
      // Hot Chili ignited pig countdown!
      if (p.chiliFuseMs > 0) {
        p.chiliFuseMs -= simDtMs;
        if (Math.random() < 0.6) {
          Particles.spawnSparks(p.body.position.x, p.body.position.y - p.radius, '#FF6B35', 2);
        }
        if (p.chiliFuseMs <= 0) {
          const chCfg = CFG.POWERUPS.chili;
          queueExplosion(
            p.body.position.x,
            p.body.position.y,
            chCfg.explosionRadius,
            chCfg.explosionForce,
            chCfg.explosionDamage,
            p
          );
          if (p.tier === 'king') {
            // Spicy explosion deals massive chunk to Boss King Pig instead of instakilling if healthy
            p.chiliFuseMs = 0;
            damageEntity(p, 95, 16);
          } else {
            p.dead = true;
            pendingDestroys.push(p);
          }
          continue;
        }
      }
      // Pig fell out of bounds
      if (p.body.position.x > WORLD.WIDTH + 160 || p.body.position.x < -220 || p.body.position.y > WORLD.HEIGHT + 120) {
        damageEntity(p, 999, 10);
      }
    }

    for (let i = 0; i < activeBirds.length; i++) {
      const b = activeBirds[i];
      if (b.dead) continue;
      if (Math.abs(b.squash) > 0.004) b.squash *= CFG.JUICE.SQUASH_DECAY;
      else b.squash = 0;

      // Orient bird along velocity while soaring pre-impact
      if (!b.hasImpacted && b.boomerangTimerMs <= 0) {
        const vx = b.body.velocity.x;
        const vy = b.body.velocity.y;
        if (Math.hypot(vx, vy) > 1.5) {
          Body.setAngle(b.body, Math.atan2(vy, vx));
        }
      }

      // Hal Boomerang reverse thrust!
      if (b.boomerangTimerMs > 0) {
        b.boomerangTimerMs -= simDtMs;
        const revAccel = CFG.BIRDS.green.boomerangReverseAccel * (simDtMs / WORLD.FIXED_DT);
        Body.setVelocity(b.body, {
          x: b.body.velocity.x - revAccel,
          y: b.body.velocity.y - 0.14,
        });
        if (Math.random() < 0.55) {
          Particles.spawnSparks(b.body.position.x, b.body.position.y, '#4ADE80', 1);
        }
      }

      // Bomb bird ticking fuse
      if (b.fuseTimer > 0) {
        b.fuseTimer -= dtMs;
        if (Math.random() < 0.4) {
          Particles.spawnSparks(b.body.position.x + 8, b.body.position.y - b.radius - 6, '#FF9F1C', 1);
        }
        if (b.fuseTimer <= 0 && !b.abilityUsed) {
          b.abilityUsed = true;
          const cfg = CFG.BIRDS.black;
          queueExplosion(
            b.body.position.x,
            b.body.position.y,
            cfg.explosionRadius,
            cfg.explosionForce,
            cfg.explosionDamage,
            b
          );
        }
      }

      // Off-screen bird cleanup
      if (b.body.position.x > WORLD.WIDTH + 220 || b.body.position.x < -260 || b.body.position.y > WORLD.HEIGHT + 150) {
        b.dead = true;
        entityMap.delete(b.body.id);
        World.remove(world, b.body);
      }
    }
    processPendingQueue();

    // Sample trail dots, render-only high-speed afterimages, and airborne wind/whoosh audio
    const leadBird = activeBirds[0];
    if (leadBird && !leadBird.dead && !leadBird.hasImpacted) {
      const pos = leadBird.body.position;
      const spd = Math.hypot(leadBird.body.velocity.x, leadBird.body.velocity.y);
      const isDashing = leadBird.type === 'yellow' && leadBird.abilityUsed;
      const highSpeedTrail =
        isDashing ||
        leadBird.boomerangTimerMs > 0 ||
        (leadBird.bouncedOffSpring && spd > 12) ||
        ((leadBird.isGiant || leadBird.type === 'terence') && spd > 14);
      if (highSpeedTrail && !settings.reducedMotion) {
        afterimageAccMs += simDtMs;
        if (afterimageAccMs >= 36) {
          afterimageAccMs = 0;
          Particles.spawnAfterimage(
            pos.x,
            pos.y,
            leadBird.body.angle,
            leadBird.radius,
            CFG.BIRDS[leadBird.type].color,
            leadBird.type
          );
        }
      }
      Audio.updateFlightLoop(spd, leadBird.body.velocity.y, isDashing);
      if (!lastTrailSamplePos || Math.hypot(pos.x - lastTrailSamplePos.x, pos.y - lastTrailSamplePos.y) > 26) {
        currentTrailDots.push({ x: pos.x, y: pos.y });
        lastTrailSamplePos = { x: pos.x, y: pos.y };
        if (currentTrailDots.length > 75) currentTrailDots.shift();
      }
    } else {
      Audio.stopFlightLoop();
    }

    // FSM progression
    if (gameState === STATE.INTRO_PAN) {
      cam.introElapsedMs += dtMs;
      if (cam.introElapsedMs > CFG.CAMERA.INTRO_HOLD_MS) {
        const panProgress = Math.min(1, (cam.introElapsedMs - CFG.CAMERA.INTRO_HOLD_MS) / CFG.CAMERA.INTRO_PAN_MS);
        const ease = panProgress < 0.5
          ? 4 * panProgress * panProgress * panProgress
          : 1 - Math.pow(-2 * panProgress + 2, 3) / 2;
        const lvl = activeLevelDef || window.AB.LEVELS[currentLevelIdx];
        const destZoom = Math.max(0.66, Math.min(0.95, viewW / 1450));
        const destX = Math.max(SLING.X + 340, viewW / (2 * destZoom) - 60);
        cam.targetX = lvl.focusX + (destX - lvl.focusX) * ease;
        cam.targetZoom = destZoom;
        clampCameraTargets();

        if (panProgress >= 1) {
          gameState = STATE.AIMING;
          focusOnSlingshot();
          if (uiCallbacks.onStateChange) uiCallbacks.onStateChange(gameState);
          notifyHUD();
        }
      }
    } else if (gameState === STATE.FLYING || gameState === STATE.SETTLING) {
      flightElapsedMs += dtMs;
      const anyActiveBird = activeBirds.some((b) => !b.dead);
      const anyImpacted = activeBirds.some((b) => b.hasImpacted || b.dead);
      const alivePigs = pigs.filter((p) => !p.dead).length;

      if (anyImpacted || !anyActiveBird) {
        if (gameState === STATE.FLYING) {
          gameState = STATE.SETTLING;
          notifyHUD();
        }
        postImpactMs += dtMs;
      }

      // Smoothly follow active bird (with slight cinematic zoom-in during slow-mo)
      if (!cam.manualPan) {
        const slowZoomBonus = slowMoAlpha * 0.08;
        if (leadBird && !leadBird.dead && !leadBird.hasImpacted) {
          cam.targetX = leadBird.body.position.x + leadBird.body.velocity.x * CFG.CAMERA.LEAD_FACTOR;
          cam.targetZoom = Math.max(0.66, Math.min(0.95, viewW / 1550 + slowZoomBonus));
        } else {
          const lvl = activeLevelDef || window.AB.LEVELS[currentLevelIdx];
          cam.targetX = lvl.focusX;
          cam.targetZoom = Math.max(0.66, Math.min(0.95, viewW / 1500 + slowZoomBonus));
        }
        clampCameraTargets();
      }

      // Settle detection
      if (isWorldSettled()) {
        settleFrames++;
      } else {
        settleFrames = Math.max(0, settleFrames - 2);
      }

      const settledEnough =
        settleFrames >= CFG.JUICE.SETTLE_REQUIRED_FRAMES ||
        (alivePigs === 0 && settleFrames >= 24) ||
        postImpactMs >= CFG.JUICE.POST_IMPACT_TIMEOUT_MS ||
        flightElapsedMs >= CFG.JUICE.MAX_FLIGHT_MS;

      if (settledEnough) {
        checkRoundEndOrNextBird();
      }
    }

    // Anticipation Aim-Zoom: smoothly pulls back & peeks right while drawing the slingshot!
    if (gameState === STATE.AIMING && !cam.manualPan && !cam.overviewMode) {
      const baseZoom = Math.max(0.66, Math.min(0.95, viewW / 1450));
      const baseX = Math.max(SLING.X + 340, viewW / (2 * baseZoom) - 60);
      if (sling.isDragging && sling.tension > 0.22) {
        const t = Math.min(1, (sling.tension - 0.22) / 0.78);
        cam.targetZoom = Math.max(CFG.CAMERA.MIN_ZOOM, baseZoom - t * CFG.CAMERA.AIM_ZOOM_OUT);
        cam.targetX = baseX + t * CFG.CAMERA.AIM_PEEK_X;
      } else {
        cam.targetZoom = baseZoom;
        cam.targetX = baseX;
      }
      clampCameraTargets();
    }

    // Smoothly interpolate camera
    cam.x += (cam.targetX - cam.x) * CFG.CAMERA.FOLLOW_LERP;
    cam.y += (cam.targetY - cam.y) * CFG.CAMERA.FOLLOW_LERP;
    cam.zoom += (cam.targetZoom - cam.zoom) * CFG.CAMERA.ZOOM_LERP;
  }

  // =========================================================================
  // INPUT HANDLING (POINTER + WHEEL + KEYBOARD)
  // =========================================================================
  function getCanvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  function handlePointerDown(e) {
    // Sandbox Editor click handling
    if (window.AB.Editor && window.AB.Editor.isActive()) {
      Audio.unlock();
      const pt = getCanvasPos(e);
      const wpt = screenToWorld(pt.x, pt.y);
      if (e.button === 1) {
        cam.isPanning = true;
        cam.manualPan = true;
        cam.panPointerId = e.pointerId;
        cam.panLastX = pt.x;
        canvas.setPointerCapture(e.pointerId);
        return;
      }
      if (window.AB.Editor.handleClick(wpt.x, wpt.y, e.button === 2)) {
        Audio.playClick();
        notifyHUD();
      }
      return;
    }

    if (gameState === STATE.MENU || gameState === STATE.VICTORY || gameState === STATE.DEFEAT) return;
    Audio.unlock();

    // Clicking skips intro pan immediately!
    if (gameState === STATE.INTRO_PAN) {
      gameState = STATE.AIMING;
      focusOnSlingshot();
      notifyHUD();
      return;
    }

    const pt = getCanvasPos(e);
    const wpt = screenToWorld(pt.x, pt.y);

    // If bird is flying, tap/click anywhere triggers (or buffers during hitstop!) its special ability
    if (gameState === STATE.FLYING || gameState === STATE.SETTLING) {
      const mainBird = activeBirds[0];
      if (mainBird && !mainBird.dead && !mainBird.abilityUsed) {
        if (mainBird.type === 'black' || !mainBird.hasImpacted) {
          if (hitstopMs > 0) bufferedAbility = true;
          else triggerActiveBirdAbility();
          return;
        }
      }
    }

    // Right-click while dragging cancels the shot cleanly
    if (e.button === 2 && sling.isDragging) {
      cancelSlingshotDrag();
      return;
    }
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    // Check if grabbing the bird in the slingshot
    if (gameState === STATE.AIMING && loadedBird) {
      const distToSling = Math.hypot(wpt.x - SLING.X, wpt.y - SLING.Y);
      if (distToSling <= 88) {
        sling.isDragging = true;
        sling.pointerId = e.pointerId;
        canvas.setPointerCapture(e.pointerId);
        cam.manualPan = false;
        cam.overviewMode = false;
        Audio.startStretchLoop();
        updateSlingPull(wpt.x, wpt.y);
        return;
      }
    }

    // Check if clicking a waiting bird in the queue to swap it into the slingshot!
    if (gameState === STATE.AIMING && loadedBird && birdQueue.length > 0) {
      for (let i = 0; i < birdQueue.length; i++) {
        const r = CFG.BIRDS[birdQueue[i]].radius;
        const qx = SLING.X - 68 - i * 46;
        const qy = WORLD.GROUND_Y - r - 1;
        if (Math.hypot(wpt.x - qx, wpt.y - qy) <= r + 14) {
          swapBirdFromQueue(i);
          return;
        }
      }
    }

    // Otherwise, drag sky to pan the camera smoothly
    cam.isPanning = true;
    cam.manualPan = true;
    cam.panPointerId = e.pointerId;
    cam.panLastX = pt.x;
    cam.panLastY = pt.y;
    canvas.setPointerCapture(e.pointerId);
  }

  function handlePointerMove(e) {
    const pt = getCanvasPos(e);

    if (window.AB.Editor && window.AB.Editor.isActive()) {
      window.AB.Editor.setHoverWorld(screenToWorld(pt.x, pt.y));
    }

    if (sling.isDragging && e.pointerId === sling.pointerId) {
      const wpt = screenToWorld(pt.x, pt.y);
      updateSlingPull(wpt.x, wpt.y);
      return;
    }

    if (cam.isPanning && e.pointerId === cam.panPointerId) {
      const dx = pt.x - cam.panLastX;
      cam.panLastX = pt.x;
      cam.panLastY = pt.y;
      cam.targetX -= dx / cam.zoom;
      clampCameraTargets();
    }
  }

  function handlePointerUp(e) {
    if (sling.isDragging && e.pointerId === sling.pointerId) {
      try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
      launchLoadedBird();
      return;
    }

    if (cam.isPanning && e.pointerId === cam.panPointerId) {
      try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
      cam.isPanning = false;
      cam.panPointerId = null;
    }
  }

  function updateSlingPull(wx, wy) {
    let dx = wx - SLING.X;
    let dy = wy - SLING.Y;
    let dist = Math.hypot(dx, dy);

    if (dist > SLING.MAX_PULL) {
      dx = (dx / dist) * SLING.MAX_PULL;
      dy = (dy / dist) * SLING.MAX_PULL;
      dist = SLING.MAX_PULL;
    }

    // Keep bird above ground level while pulling down
    const maxY = WORLD.GROUND_Y - (loadedBird ? CFG.BIRDS[loadedBird.type].radius + 6 : 26);
    const px = SLING.X + dx;
    const py = Math.min(maxY, SLING.Y + dy);

    const prevTension = sling.tension;
    sling.pouchX = px;
    sling.pouchY = py;
    sling.birdX = px;
    sling.birdY = py;
    sling.tension = Math.min(1, Math.hypot(px - SLING.X, py - SLING.Y) / SLING.MAX_PULL);
    sling.birdAngle = Math.atan2(SLING.Y - py, SLING.X - px);

    const pullDelta = sling.tension - prevTension;
    Audio.updateStretchLoop(sling.tension, pullDelta);
    if (Math.abs(pullDelta) > 0.055) {
      Audio.playStretch(sling.tension);
    }

    // Recompute predicted launch arc & cancel zone feedback
    const pullDist = Math.hypot(SLING.X - px, SLING.Y - py);
    sling.isInCancelZone = pullDist < SLING.MIN_PULL;
    if (!sling.isInCancelZone) {
      const slingPower = SLING.LAUNCH_POWER * getUpgradeMult('sling');
      const vx = (SLING.X - px) * slingPower;
      const vy = (SLING.Y - py) * slingPower;
      aimDots = computeAimDots(px, py, vx, vy);
    } else {
      aimDots = [];
    }
  }

  function handleWheel(e) {
    if (gameState === STATE.MENU || (window.AB.Editor && window.AB.Editor.isActive())) {
      // Still allow smooth camera interpolation while editing
      cam.x += (cam.targetX - cam.x) * CFG.CAMERA.FOLLOW_LERP;
      cam.y += (cam.targetY - cam.y) * CFG.CAMERA.FOLLOW_LERP;
      cam.zoom += (cam.targetZoom - cam.zoom) * CFG.CAMERA.ZOOM_LERP;
      return;
    }
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.92 : 1.09;
    cam.targetZoom *= factor;
    cam.manualPan = true;
    clampCameraTargets();
  }

  function handleKeyDown(e) {
    if (e.repeat) return;
    if (e.code === 'Space') {
      if (gameState === STATE.INTRO_PAN) {
        e.preventDefault();
        gameState = STATE.AIMING;
        focusOnSlingshot();
        notifyHUD();
      } else if (gameState === STATE.FLYING || gameState === STATE.SETTLING) {
        e.preventDefault();
        const mainBird = activeBirds[0];
        if (mainBird && !mainBird.dead && !mainBird.abilityUsed && (mainBird.type === 'black' || !mainBird.hasImpacted)) {
          if (hitstopMs > 0) bufferedAbility = true;
          else triggerActiveBirdAbility();
        } else if (gameState === STATE.SETTLING && postImpactMs > 900) {
          // Fast-forward settle when player presses Space
          checkRoundEndOrNextBird();
        }
      }
    } else if (e.code === 'Digit1') {
      activatePowerUp('duck_rain');
    } else if (e.code === 'Digit2') {
      activatePowerUp('frost');
    } else if (e.code === 'Digit3') {
      activatePowerUp('chili');
    } else if (e.code === 'Digit4') {
      activatePowerUp('laser');
    } else if (e.code === 'Digit5') {
      activatePowerUp('giant');
    } else if (e.code === 'Digit6') {
      activatePowerUp('mighty_eagle');
    } else if (e.code === 'KeyQ' && gameState === STATE.AIMING) {
      cycleBirdQueue();
    } else if (e.code === 'KeyR' && gameState !== STATE.MENU) {
      loadLevel(currentLevelIdx, true);
    } else if (e.code === 'KeyM') {
      Audio.toggleMute();
      notifyHUD();
    } else if (e.code === 'Tab' && gameState !== STATE.MENU) {
      e.preventDefault();
      if (cam.overviewMode) focusOnSlingshot();
      else focusOnOverview();
      notifyHUD();
    } else if (e.code === 'Escape') {
      if (sling.isDragging) {
        cancelSlingshotDrag();
      } else if (uiCallbacks.onToggleLevelMenu) {
        uiCallbacks.onToggleLevelMenu();
      }
    }
  }

  // =========================================================================
  // MAIN LOOP & RESIZE
  // =========================================================================
  function resize() {
    if (!canvas) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    viewW = Math.max(320, rect.width);
    viewH = Math.max(240, rect.height);
    dpr = settings.lowQuality ? 1 : Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    clampCameraTargets();
  }

  function loop(now) {
    if (!lastRafTime) lastRafTime = now;
    const rawDt = Math.min(WORLD.MAX_FRAME_DT, now - lastRafTime);
    lastRafTime = now;

    if (!debugPaused) {
      accumulator += rawDt;
      while (accumulator >= WORLD.FIXED_DT) {
        stepFixed(WORLD.FIXED_DT);
        accumulator -= WORLD.FIXED_DT;
      }
    }

    const shakeX = settings.reducedMotion ? 0 : camKick.offsetX;
    const shakeY = settings.reducedMotion ? 0 : camKick.offsetY;
    const shakeRot = settings.reducedMotion ? 0 : camKick.offsetRot;

    Renderer.render(ctx, viewW, viewH, {
      cam,
      shakeX,
      shakeY,
      shakeRot,
      timeSec,
      theme: (window.AB.Editor && window.AB.Editor.isActive()) ? window.AB.Editor.getTheme() : currentTheme,
      gameState,
      reducedMotion: settings.reducedMotion,
      lowQuality: settings.lowQuality,
      pigTauntTimer,
      birdCheerTimer,
      editorState: window.AB.Editor ? window.AB.Editor.getOverlayState() : null,
      blocks,
      pigs,
      bumpers,
      chains,
      balloons,
      banners,
      fans,
      gravityWells,
      ducks,
      eagle,
      shrapnel,
      activeBirds,
      eggs,
      loadedBird,
      birdQueue,
      sling,
      slingLevel: (progress.upgrades && progress.upgrades.sling) || 0,
      aimDots,
      aiAimDots,
      laserSightActive,
      frostFlashAlpha: settings.reducedMotion ? 0 : frostFlashAlpha,
      lastTrailDots,
      currentTrailDots,
      slowMoAlpha: settings.reducedMotion ? 0 : slowMoAlpha,
    });

    requestAnimationFrame(loop);
  }

  return {
    init(canvasEl, callbacks = {}) {
      canvas = canvasEl;
      ctx = canvas.getContext('2d');
      uiCallbacks = callbacks;

      resize();
      window.addEventListener('resize', resize);
      canvas.addEventListener('pointerdown', handlePointerDown);
      canvas.addEventListener('contextmenu', (e) => e.preventDefault());
      canvas.addEventListener('pointermove', handlePointerMove);
      canvas.addEventListener('pointerup', handlePointerUp);
      canvas.addEventListener('pointercancel', handlePointerUp);
      canvas.addEventListener('wheel', handleWheel, { passive: false });
      window.addEventListener('keydown', handleKeyDown);

      // Load Level 1 in background behind menu so the canvas is alive right away
      loadLevel(0, true);
      gameState = STATE.MENU;
      focusOnOverview();
      cam.x = cam.targetX;
      cam.y = cam.targetY;
      cam.zoom = cam.targetZoom;

      requestAnimationFrame(loop);
    },

    startLevel(idx, skipIntro = false) {
      Audio.unlock();
      Audio.playClick();
      loadLevel(idx, skipIntro);
    },

    restartLevel() {
      Audio.unlock();
      Audio.playClick();
      if (activeLevelDef && activeLevelDef.isCustom && window.AB.Editor) {
        loadLevel(0, true, window.AB.Editor.buildPlayableLevel());
      } else if (activeLevelDef && activeLevelDef.isEndless && window.AB.Endless) {
        endlessWave = 1;
        endlessTotalScore = 0;
        loadLevel(0, true, window.AB.Endless.generateWave(1));
      } else {
        loadLevel(currentLevelIdx, true);
      }
    },

    startEndless() {
      Audio.unlock();
      Audio.playClick();
      if (!window.AB.Endless) return;
      endlessWave = 1;
      endlessTotalScore = 0;
      loadLevel(0, false, window.AB.Endless.generateWave(1));
    },

    buyUpgrade(id) {
      const cfg = CFG.UPGRADES[id];
      if (!cfg) return false;
      progress.upgrades = progress.upgrades || { sling: 0, power: 0, blast: 0, charge: 0 };
      const curLv = progress.upgrades[id] || 0;
      if (curLv >= cfg.maxLevel) return false;
      const cost = cfg.costs[curLv];
      if ((progress.coins || 0) < cost) return false;
      progress.coins -= cost;
      progress.upgrades[id] = curLv + 1;
      saveProgress(progress);
      Audio.unlock();
      Audio.playUpgradeBuy();
      notifyHUD();
      return true;
    },

    skipSettle() {
      if (gameState === STATE.SETTLING) {
        Audio.playClick();
        checkRoundEndOrNextBird();
      }
    },

    openEditor() {
      Audio.unlock();
      Audio.stopStretchLoop();
      Audio.stopFlightLoop();
      Audio.playClick();
      if (!window.AB.Editor) return;
      activeLevelDef = window.AB.Editor.buildPlayableLevel();
      currentTheme = window.AB.Editor.getTheme();
      window.AB.Editor.setActive(true);
      gameState = STATE.AIMING;
      focusOnOverview();
      notifyHUD();
    },

    playtestCustomLevel() {
      Audio.unlock();
      Audio.playClick();
      if (!window.AB.Editor) return;
      const customLvl = window.AB.Editor.buildPlayableLevel();
      loadLevel(0, true, customLvl);
    },

    unlockAllLevels() {
      Audio.playClick();
      progress.unlocked = window.AB.LEVELS.length;
      saveProgress(progress);
      notifyHUD();
    },

    activatePowerUp,

    // =========================================================================
    // GOOGLE ANTIGRAVITY AI AGENT BRIDGE API
    // =========================================================================
    getBattlefieldSnapshot() {
      const lvl = activeLevelDef || window.AB.LEVELS[currentLevelIdx];
      return {
        state: gameState,
        levelId: lvl.id,
        levelName: lvl.name,
        theme: currentTheme,
        gravityY: levelGravityY,
        loadedBird: loadedBird ? loadedBird.type : null,
        birdQueue: birdQueue.slice(),
        sling: {
          x: SLING.X,
          y: SLING.Y,
          maxPull: SLING.MAX_PULL,
          launchPower: SLING.LAUNCH_POWER * getUpgradeMult('sling'),
        },
        pigs: pigs
          .filter((p) => !p.dead)
          .map((p) => ({
            tier: p.tier,
            radius: p.radius,
            x: Math.round(p.body.position.x),
            y: Math.round(p.body.position.y),
            hp: Math.round(p.hp),
            maxHp: p.maxHp,
          })),
        blocks: blocks
          .filter((b) => !b.dead)
          .map((b) => ({
            mat: b.material,
            shape: b.shape || 'rect',
            x: Math.round(b.body.position.x),
            y: Math.round(b.body.position.y),
            w: Math.round(b.w),
            h: Math.round(b.h),
            radius: Math.round(b.radius || 24),
            angle: Number(b.body.angle.toFixed(3)),
            hp: Math.round(b.hp),
            maxHp: b.maxHp,
          })),
        tnt: blocks
          .filter((b) => !b.dead && b.material === 'tnt')
          .map((b) => ({
            x: Math.round(b.body.position.x),
            y: Math.round(b.body.position.y),
          })),
        goldenEggs: blocks
          .filter((b) => !b.dead && b.material === 'golden_egg')
          .map((b) => ({
            x: Math.round(b.body.position.x),
            y: Math.round(b.body.position.y),
          })),
        balloons: balloons
          .filter((b) => !b.popped)
          .map((b) => ({ x: Math.round(b.x), y: Math.round(b.y), radius: b.radius })),
        bumpers: bumpers.map((bp) => ({
          x: Math.round(bp.body.position.x),
          y: Math.round(bp.body.position.y),
          w: bp.w,
          h: bp.h,
          angle: bp.angle || 0,
        })),
        chains: chains
          .filter((c) => !c.severed && c.payload && !c.payload.dead)
          .map((c) => ({
            anchorX: Math.round(c.anchorX),
            anchorY: Math.round(c.anchorY),
            endX: Math.round(c.payload.body.position.x),
            endY: Math.round(c.payload.body.position.y),
            x: Math.round((c.anchorX + c.payload.body.position.x) * 0.5),
            y: Math.round((c.anchorY + c.payload.body.position.y) * 0.5),
          })),
        fans: fans.map((f) => ({ x: f.x, y: f.y, dirX: f.dirX, dirY: f.dirY, range: f.range, width: f.width, force: f.force })),
        gravityWells: gravityWells.map((g) => ({ x: g.x, y: g.y, radius: g.radius, coreRadius: g.coreRadius, strength: g.strength })),
        availableSpells: Object.keys(powerupCharges).filter((k) => powerupCharges[k] > 0),
        upgrades: { ...(progress.upgrades || {}) },
      };
    },

    selectBirdType(birdType) {
      if (gameState !== STATE.AIMING || !loadedBird || sling.isDragging) return false;
      if (loadedBird.type === birdType) return true;
      const idx = birdQueue.indexOf(birdType);
      if (idx === -1) return false;
      swapBirdFromQueue(idx);
      return true;
    },

    previewAIShot(angleDeg, powerPct, customDots = null) {
      if (!loadedBird) {
        aiAimDots = [];
        return;
      }
      if (Array.isArray(customDots) && customDots.length > 0) {
        aiAimDots = customDots;
        return;
      }
      const rad = (angleDeg * Math.PI) / 180;
      const pull = SLING.MAX_PULL * Math.max(0.25, Math.min(1, powerPct / 100));
      const px = SLING.X - Math.cos(rad) * pull;
      const py = Math.min(WORLD.GROUND_Y - 26, SLING.Y + Math.sin(rad) * pull);
      const slingPower = SLING.LAUNCH_POWER * getUpgradeMult('sling');
      aiAimDots = computeAimDots(px, py, (SLING.X - px) * slingPower, (SLING.Y - py) * slingPower);
    },

    clearAIPreview() {
      aiAimDots = [];
    },

    executeAIShot(plan) {
      if (!plan || gameState === STATE.MENU || gameState === STATE.VICTORY || gameState === STATE.DEFEAT) return false;
      if (gameState === STATE.INTRO_PAN) {
        gameState = STATE.AIMING;
        focusOnSlingshot();
      }
      if (gameState !== STATE.AIMING || !loadedBird || aiShot.active) return false;

      Audio.unlock();

      // Smart tactical bird swap if the AI chose a better species in the queue!
      if (plan.recommended_bird && plan.recommended_bird !== loadedBird.type) {
        const idx = birdQueue.indexOf(plan.recommended_bird);
        if (idx !== -1) swapBirdFromQueue(idx);
      }

      // Optionally activate recommended buff spell if requested
      if (plan.recommended_spell && plan.recommended_spell !== 'none' && powerupCharges[plan.recommended_spell] > 0) {
        if (plan.recommended_spell === 'frost' || plan.recommended_spell === 'giant' || plan.recommended_spell === 'laser') {
          activatePowerUp(plan.recommended_spell);
        }
      }

      const angleDeg = Math.max(6, Math.min(78, Number(plan.angle_deg) || 40));
      const powerPct = Math.max(35, Math.min(100, Number(plan.power_pct) || 85));
      const rad = (angleDeg * Math.PI) / 180;
      const pull = SLING.MAX_PULL * (powerPct / 100);

      aiShot.targetPx = SLING.X - Math.cos(rad) * pull;
      aiShot.targetPy = Math.min(WORLD.GROUND_Y - 26, SLING.Y + Math.sin(rad) * pull);
      aiShot.elapsedMs = 0;
      aiShot.abilityMode = plan.ability_mode || (plan.ability_delay_ms > 80 ? 'time' : 'none');
      aiShot.abilityDelayMs = Math.max(0, Number(plan.ability_delay_ms) || 0);
      aiShot.abilityTriggerX = Number(plan.ability_trigger_x) || 0;
      aiShot.abilityTargetX = Number(plan.ability_target_x) || 0;
      aiShot.abilityTargetY = Number(plan.ability_target_y) || 0;
      aiShot.flightAbilityArmed = false;
      aiShot.active = true;
      cam.overviewMode = false;
      cam.manualPan = false;
      Audio.startStretchLoop();
      return true;
    },

    startCustomBlueprint(levelDef) {
      Audio.unlock();
      Audio.playClick();
      loadLevel(0, false, levelDef);
    },

    nextLevel() {
      Audio.unlock();
      Audio.playClick();
      if (activeLevelDef && activeLevelDef.isEndless && window.AB.Endless) {
        endlessWave++;
        loadLevel(0, false, window.AB.Endless.generateWave(endlessWave));
        return;
      }
      if (currentLevelIdx < window.AB.LEVELS.length - 1) {
        loadLevel(currentLevelIdx + 1, false);
      } else {
        loadLevel(0, false);
      }
    },

    toggleOverview() {
      Audio.playClick();
      if (cam.overviewMode) focusOnSlingshot();
      else focusOnOverview();
      notifyHUD();
    },

    toggleMute() {
      Audio.toggleMute();
      notifyHUD();
    },

    toggleMusic() {
      Audio.toggleMusic();
      notifyHUD();
    },

    setMenuOpen(isOpen) {
      if (isOpen) {
        Audio.stopStretchLoop();
        Audio.stopFlightLoop();
        gameState = STATE.MENU;
      } else if (gameState === STATE.MENU) {
        gameState = loadedBird ? STATE.AIMING : STATE.SETTLING;
      }
      notifyHUD();
    },

    getSettings() {
      return { ...settings };
    },

    setReducedMotion(val) {
      settings.reducedMotion = Boolean(val);
      if (settings.reducedMotion) {
        camKick.active = false;
        camKick.offsetX = 0;
        camKick.offsetY = 0;
        camKick.offsetRot = 0;
      }
      saveSettings();
      notifyHUD();
    },

    setLowQuality(val) {
      settings.lowQuality = Boolean(val);
      if (Particles && Particles.setLowQuality) Particles.setLowQuality(settings.lowQuality);
      saveSettings();
      resize();
      notifyHUD();
    },

    getMissions() {
      const list = CFG.MISSIONS || [];
      const mp = (progress.missions && progress.missions.progress) || {};
      const mc = (progress.missions && progress.missions.claimed) || {};
      return list.map((m) => ({
        ...m,
        current: Math.min(m.target, mp[m.id] || 0),
        claimed: Boolean(mc[m.id]),
        ready: !mc[m.id] && (mp[m.id] || 0) >= m.target,
      }));
    },

    claimMission,
    resetMissionsIfAllClaimed,

    getProgress() {
      return progress;
    },

    getCurrentLevelIndex() {
      return currentLevelIdx;
    },

    // Maintained Machine-Readable Debug & Mechanic Probe Handle (probing-web-game-mechanics)
    _debug: {
      getState() {
        const lvl = activeLevelDef || window.AB.LEVELS[currentLevelIdx];
        return {
          gameState,
          levelId: lvl ? lvl.id : 0,
          levelName: lvl ? lvl.name : '',
          score,
          birdsLeft: birdQueue.length + (loadedBird ? 1 : 0),
          pigsLeft: pigs.filter((p) => !p.dead).length,
          blocksLeft: blocks.filter((b) => !b.dead).length,
          hitstopMs,
          bufferedAbility,
          usedMightyEagleThisRun,
          cam: { x: Number(cam.x.toFixed(2)), y: Number(cam.y.toFixed(2)), zoom: Number(cam.zoom.toFixed(3)) },
          camKick: {
            active: camKick.active,
            amp: Number(camKick.amp.toFixed(2)),
            offsetX: Number(camKick.offsetX.toFixed(3)),
            offsetY: Number(camKick.offsetY.toFixed(3)),
            offsetRot: Number(camKick.offsetRot.toFixed(4)),
            priority: camKick.priority,
          },
          settings: { ...settings },
          runStats: { ...runStats },
          activePopups: Particles.getActivePopups ? Particles.getActivePopups() : [],
          activeParticles: Particles.getActiveParticleCount ? Particles.getActiveParticleCount() : 0,
          audio: Audio.getStats ? Audio.getStats() : null,
        };
      },
      visualContract() {
        const topHud = document.querySelector('.hud-top');
        const botHud = document.querySelector('.hud-bottom');
        const banner = document.getElementById('event-banner');
        const boss = document.getElementById('boss-bar');
        const combo = document.getElementById('combo-badge');
        const rectOf = (el) => {
          if (!el || el.classList.contains('hidden') || getComputedStyle(el).display === 'none') return null;
          const r = el.getBoundingClientRect();
          return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
        };
        return {
          ...CFG.VISUAL_CONTRACT,
          viewport: { w: viewW, h: viewH, dpr },
          hudRects: {
            top: rectOf(topHud),
            bottom: rectOf(botHud),
            banner: rectOf(banner),
            boss: rectOf(boss),
            combo: rectOf(combo),
          },
        };
      },
      setPaused(flag) {
        debugPaused = Boolean(flag);
      },
      step(frames = 1) {
        for (let i = 0; i < frames; i++) stepFixed(WORLD.FIXED_DT);
      },
      triggerKick(tier, dx = 1, dy = 0) {
        addCameraKick(tier, dx, dy);
      },
      triggerHitstop(ms = 60) {
        addHitstop(ms);
      },
      bufferAbilityNow() {
        bufferedAbility = true;
      },
      spawnTestPopups(count = 6, x = 1280, y = 420, value = 500) {
        for (let i = 0; i < count; i++) {
          Particles.spawnFloatingText(x + (i % 3) * 14, y - Math.floor(i / 3) * 10, `+${value}`, '#FFF8DC', 0.9, value);
        }
        return Particles.getActivePopups();
      },
      setAudioHidden(flag) {
        if (Audio.setHostHiddenForTest) Audio.setHostHiddenForTest(flag);
      },
      emitBanner(text, tone = 'fire') {
        emitEventBanner(text, tone);
      },
      forceVictory(withEagle = false) {
        usedMightyEagleThisRun = Boolean(withEagle);
        runStats.usedMightyEagle = Boolean(withEagle);
        for (let i = 0; i < pigs.length; i++) pigs[i].dead = true;
        enterVictory();
      },
      forceDefeat() {
        birdQueue = [];
        loadedBird = null;
        enterDefeat();
      },
    },
  };
})();

window.AB.Debug = window.AB.Game._debug;
