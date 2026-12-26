// HUD, Settings Popover, Missions & Modal Controller (clean separation from physics/rendering)
window.AB = window.AB || {};

window.AB.UI = (function () {
  const CFG = window.AB.CONFIG;
  const Game = window.AB.Game;
  const Audio = window.AB.Audio;

  const STAR_SVG_PATH =
    'M12 2.25l2.92 5.92 6.53.95-4.72 4.6 1.11 6.51L12 17.15l-5.84 3.08 1.11-6.51-4.72-4.6 6.53-.95L12 2.25z';

  const LOCK_SVG =
    '<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="#FFFDF5" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="3" fill="#4B5563" stroke="#1F2937"/><path d="M8 11V7a4 4 0 0 1 8 0v4" stroke="#E5E7EB" stroke-width="2.6"/></svg>';

  const EGG_MINI_SVG =
    '<svg width="13" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5C8 2.5 5.5 8.5 5.5 14a6.5 6.5 0 0 0 13 0C18.5 8.5 16 2.5 12 2.5z" fill="#FACC15" stroke="#451A03" stroke-width="2.4"/></svg>';

  const COIN_SVG =
    '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" fill="#FACC15" stroke="#451A03" stroke-width="2.2"/><text x="12" y="16" text-anchor="middle" font-size="11" font-weight="800" fill="#451A03">$</text></svg>';

  const els = {};

  function cacheElements() {
    els.canvas = document.getElementById('game-canvas');
    els.btnLevels = document.getElementById('btn-levels');
    els.hudLevelTag = document.getElementById('hud-level-tag');
    els.hudLevelName = document.getElementById('hud-level-name');
    els.btnRestart = document.getElementById('btn-restart');
    els.btnOverview = document.getElementById('btn-overview');
    els.btnMute = document.getElementById('btn-mute');
    els.btnMusic = document.getElementById('btn-music');
    els.btnSettings = document.getElementById('btn-settings');
    els.settingsBadgeDot = document.getElementById('settings-badge-dot');
    els.settingsPopover = document.getElementById('settings-popover');
    els.btnSettingsClose = document.getElementById('btn-settings-close');
    els.rngSfxVol = document.getElementById('rng-sfx-vol');
    els.valSfxVol = document.getElementById('val-sfx-vol');
    els.rngBgmVol = document.getElementById('rng-bgm-vol');
    els.valBgmVol = document.getElementById('val-bgm-vol');
    els.chkReducedMotion = document.getElementById('chk-reduced-motion');
    els.chkLowQuality = document.getElementById('chk-low-quality');
    els.btnOpenMissionsQuick = document.getElementById('btn-open-missions-quick');
    els.btnMissionsQuickLabel = document.getElementById('btn-missions-quick-label');

    els.btnAiPanel = document.getElementById('btn-ai-panel');
    els.aiStatusDot = document.getElementById('ai-status-dot');
    els.aiDrawer = document.getElementById('ai-drawer');
    els.btnAiClose = document.getElementById('btn-ai-close');
    els.aiModeBadge = document.getElementById('ai-mode-badge');
    els.btnAiAnalyze = document.getElementById('btn-ai-analyze');
    els.btnAiFire = document.getElementById('btn-ai-fire');
    els.btnAiAutoplay = document.getElementById('btn-ai-autoplay');
    els.aiAutoplayText = document.getElementById('ai-autoplay-text');
    els.aiPlanMetrics = document.getElementById('ai-plan-metrics');
    els.aiThoughts = document.getElementById('ai-thoughts');
    els.aiPromptInput = document.getElementById('ai-prompt-input');
    els.btnAiGenerate = document.getElementById('btn-ai-generate');
    els.aiPresetChips = Array.from(document.querySelectorAll('.ai-chip'));
    els.chkAiShoutcast = document.getElementById('chk-ai-shoutcast');
    els.aiCommentary = document.getElementById('ai-commentary');
    els.btnFastNext = document.getElementById('btn-fast-next');
    els.btnBackEditor = document.getElementById('btn-back-editor');
    els.iconSoundOn = document.getElementById('icon-sound-on');
    els.iconSoundOff = document.getElementById('icon-sound-off');

    els.hudScore = document.getElementById('hud-score');
    els.hudBest = document.getElementById('hud-best');
    els.hudLiveStars = Array.from(document.querySelectorAll('#hud-live-stars .ls-star'));
    els.eventBanner = document.getElementById('event-banner');
    els.hudPigs = document.getElementById('hud-pigs');
    els.hudBirds = document.getElementById('hud-birds');

    els.hudCenter = document.getElementById('hud-center');
    els.destructFill = document.getElementById('destruct-fill');
    els.comboBadge = document.getElementById('combo-badge');
    els.bossBar = document.getElementById('boss-bar');
    els.bossFill = document.getElementById('boss-fill');
    els.bossHpText = document.getElementById('boss-hp-text');

    els.powerupDock = document.getElementById('powerup-dock');
    els.puButtons = Array.from(document.querySelectorAll('.pu-btn'));

    els.hudBottom = document.querySelector('.hud-bottom');
    els.birdTip = document.getElementById('bird-tip');
    els.birdSwatch = document.getElementById('bird-swatch');
    els.birdTipName = document.getElementById('bird-tip-name');
    els.birdTipDesc = document.getElementById('bird-tip-desc');

    els.editorBar = document.getElementById('editor-bar');
    els.editorTools = document.getElementById('editor-tools');
    els.editorTheme = document.getElementById('editor-theme');
    els.btnEditorTemplate = document.getElementById('btn-editor-template');
    els.btnEditorClear = document.getElementById('btn-editor-clear');
    els.btnEditorPlay = document.getElementById('btn-editor-play');

    els.menuOverlay = document.getElementById('menu-overlay');
    els.levelList = document.getElementById('level-list');
    els.upgradeList = document.getElementById('upgrade-list');
    els.missionList = document.getElementById('mission-list');
    els.tabLevels = document.getElementById('tab-levels');
    els.tabShop = document.getElementById('tab-shop');
    els.tabMissions = document.getElementById('tab-missions');
    els.tabMissionsCount = document.getElementById('tab-missions-count');
    els.totalStarsBadge = document.getElementById('total-stars-badge');
    els.eggsVal = document.getElementById('eggs-val');
    els.coinsVal = document.getElementById('coins-val');
    els.btnQuickPlay = document.getElementById('btn-quick-play');
    els.btnEndless = document.getElementById('btn-endless');
    els.btnEndlessLabel = document.getElementById('btn-endless-label');
    els.btnOpenEditor = document.getElementById('btn-open-editor');
    els.btnUnlockAll = document.getElementById('btn-unlock-all');

    els.resultOverlay = document.getElementById('result-overlay');
    els.resultEyebrow = document.getElementById('result-eyebrow');
    els.resultTitle = document.getElementById('result-title');
    els.resultSub = document.getElementById('result-sub');
    els.resultRank = document.getElementById('result-rank');
    els.resultStars = document.getElementById('result-stars');
    els.resultEagleMedal = document.getElementById('result-eagle-medal');
    els.resultChallenge = document.getElementById('result-challenge');
    els.resultScore = document.getElementById('result-score');
    els.resultBest = document.getElementById('result-best');
    els.telShots = document.getElementById('tel-shots');
    els.telCombo = document.getElementById('tel-combo');
    els.telBlocks = document.getElementById('tel-blocks');
    els.telCrits = document.getElementById('tel-crits');
    els.btnResultLevels = document.getElementById('btn-result-levels');
    els.btnResultReplay = document.getElementById('btn-result-replay');
    els.btnResultNext = document.getElementById('btn-result-next');
  }

  function renderStarIcons(earned, total = 3, cls = 'star-svg') {
    let html = '';
    for (let i = 0; i < total; i++) {
      html += `<svg class="${cls} ${i < earned ? 'earned' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${STAR_SVG_PATH}"/></svg>`;
    }
    return html;
  }

  function refreshMenuBadges() {
    const progress = Game.getProgress();
    const levels = window.AB.LEVELS;
    let totalEarned = 0;
    let totalEggsFound = 0;
    let totalEggsInGame = 0;
    for (let i = 0; i < levels.length; i++) {
      const lvl = levels[i];
      totalEarned += progress.stars[lvl.id] || 0;
      if (lvl.blocks.some((b) => b.mat === 'golden_egg')) totalEggsInGame++;
      if (progress.goldenEggs && progress.goldenEggs[lvl.id]) totalEggsFound++;
    }
    els.totalStarsBadge.textContent = `${totalEarned} / ${levels.length * 3} ★`;
    if (els.eggsVal) els.eggsVal.textContent = `${totalEggsFound}/${totalEggsInGame}`;
    if (els.coinsVal) els.coinsVal.textContent = (progress.coins || 0).toLocaleString('en-US');

    const readyCount = Game.getMissions().filter((m) => m.ready).length;
    if (els.tabMissionsCount) {
      els.tabMissionsCount.textContent = `${readyCount}`;
      els.tabMissionsCount.classList.toggle('hidden', readyCount <= 0);
    }
  }

  function renderLevelList() {
    const progress = Game.getProgress();
    const levels = window.AB.LEVELS;
    const currentIdx = Game.getCurrentLevelIndex();
    const unlockedCount = progress.unlocked || 1;

    els.levelList.innerHTML = '';
    els.btnUnlockAll.style.display = unlockedCount >= levels.length ? 'none' : 'inline-flex';
    if (els.tabLevels) els.tabLevels.textContent = `Màn chơi (${levels.length})`;

    for (let i = 0; i < levels.length; i++) {
      const lvl = levels[i];
      const stars = progress.stars[lvl.id] || 0;
      const best = progress.bestScores[lvl.id] || 0;
      const locked = lvl.id > unlockedCount;
      const challengeDone = Boolean(progress.challenges && progress.challenges[lvl.id]);
      const eggFound = Boolean(progress.goldenEggs && progress.goldenEggs[lvl.id]);
      const hasEagle = Boolean(progress.eagleMedals && progress.eagleMedals[lvl.id]);
      const hasBoss = lvl.pigs.some((p) => p.tier === 'king');
      const themeCls = `theme-${lvl.theme || 'morning'}`;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = locked;
      btn.className = `level-card ${themeCls} ${i === currentIdx ? 'is-current' : ''} ${locked ? 'is-locked' : ''}`;
      btn.title = `${lvl.name}${best > 0 ? ` · Kỷ lục: ${best.toLocaleString('en-US')}` : ''}${lvl.challenge ? ` · Thử thách: ${lvl.challenge.label}` : ''}`;

      const leftTag = hasBoss
        ? '<span class="lc-mini-tag tag-boss">BOSS</span>'
        : hasEagle
        ? '<span class="lc-mini-tag">EG</span>'
        : '<span></span>';
      const rightTag = eggFound
        ? `<span class="lc-mini-tag" title="Đã tìm Trứng Vàng">${EGG_MINI_SVG}</span>`
        : challengeDone
        ? '<span class="lc-mini-tag tag-challenge" title="Đã đạt thử thách">✓</span>'
        : '<span></span>';

      btn.innerHTML = `
        <div class="lc-top-badges">${leftTag}${rightTag}</div>
        <div class="lc-number">${locked ? LOCK_SVG : lvl.id}</div>
        <div class="lc-name">${lvl.name}</div>
        <div class="lc-stars" aria-label="${stars}/3 sao">${renderStarIcons(stars, 3)}</div>
      `;
      if (!locked) {
        btn.addEventListener('click', () => {
          hideAllModals();
          els.editorBar.classList.add('hidden');
          Game.startLevel(i, false);
        });
      }
      els.levelList.appendChild(btn);
    }

    refreshMenuBadges();
    if (els.btnEndlessLabel && progress.bestEndlessWave > 0) {
      els.btnEndlessLabel.textContent = `Tháp Vô Tận (Tầng ${progress.bestEndlessWave})`;
    }
  }

  function renderUpgradeShop() {
    if (!els.upgradeList) return;
    const progress = Game.getProgress();
    const coins = progress.coins || 0;
    const upgrades = progress.upgrades || {};
    refreshMenuBadges();

    els.upgradeList.innerHTML = '';
    const keys = Object.keys(CFG.UPGRADES);
    for (let i = 0; i < keys.length; i++) {
      const cfg = CFG.UPGRADES[keys[i]];
      const curLv = upgrades[cfg.id] || 0;
      const isMax = curLv >= cfg.maxLevel;
      const cost = isMax ? 0 : cfg.costs[curLv];
      const canAfford = !isMax && coins >= cost;

      let pipsHtml = '<span class="upgrade-pips">';
      for (let p = 0; p < cfg.maxLevel; p++) {
        pipsHtml += `<span class="upgrade-pip ${p < curLv ? 'filled' : ''}"></span>`;
      }
      pipsHtml += '</span>';

      const row = document.createElement('div');
      row.className = 'upgrade-row';
      row.innerHTML = `
        <div>
          <div class="level-info-name">${cfg.name}${pipsHtml}</div>
          <div class="level-info-sub">${cfg.desc}</div>
        </div>
        <button class="btn ${canAfford ? 'btn-green' : 'btn-cream'}" type="button" ${isMax || !canAfford ? 'disabled' : ''}>
          ${isMax ? 'Tối đa' : `${COIN_SVG}<span>${cost}</span>`}
        </button>
      `;
      const buyBtn = row.querySelector('button');
      if (buyBtn && !isMax) {
        buyBtn.addEventListener('click', () => {
          if (Game.buyUpgrade(cfg.id)) renderUpgradeShop();
        });
      }
      els.upgradeList.appendChild(row);
    }
  }

  function renderMissionsList() {
    if (!els.missionList) return;
    const missions = Game.getMissions();
    refreshMenuBadges();
    els.missionList.innerHTML = '';

    for (let i = 0; i < missions.length; i++) {
      const m = missions[i];
      const pct = Math.min(100, Math.round((m.current / Math.max(1, m.target)) * 100));
      const row = document.createElement('div');
      row.className = 'upgrade-row';
      row.innerHTML = `
        <div>
          <div class="level-info-name">${m.label}</div>
          <div class="level-info-sub">Tiến độ: ${m.current}/${m.target} · Thưởng +${m.reward} Xu</div>
          <div class="mission-progress-track">
            <div class="mission-progress-fill ${m.claimed || m.ready ? 'is-done' : ''}" style="width: ${pct}%;"></div>
          </div>
        </div>
        <button class="btn ${m.ready ? 'btn-green' : 'btn-cream'}" type="button" ${m.ready ? '' : 'disabled'}>
          ${m.claimed ? 'Đã nhận' : m.ready ? `Nhận +${m.reward}` : `${pct}%`}
        </button>
      `;
      const btn = row.querySelector('button');
      if (btn && m.ready) {
        btn.addEventListener('click', () => {
          if (Game.claimMission(m.id)) renderMissionsList();
        });
      }
      els.missionList.appendChild(row);
    }

    if (missions.every((m) => m.claimed)) {
      const resetWrap = document.createElement('div');
      resetWrap.style.marginTop = '6px';
      const resetBtn = document.createElement('button');
      resetBtn.type = 'button';
      resetBtn.className = 'btn btn-epic-mode';
      resetBtn.style.width = '100%';
      resetBtn.textContent = 'Làm mới bộ 4 nhiệm vụ tiếp theo';
      resetBtn.addEventListener('click', () => {
        Game.resetMissionsIfAllClaimed();
        renderMissionsList();
      });
      resetWrap.appendChild(resetBtn);
      els.missionList.appendChild(resetWrap);
    }
  }

  function switchMenuTab(tab) {
    els.tabLevels.classList.toggle('is-active', tab === 'levels');
    els.tabShop.classList.toggle('is-active', tab === 'shop');
    if (els.tabMissions) els.tabMissions.classList.toggle('is-active', tab === 'missions');

    els.levelList.classList.toggle('hidden', tab !== 'levels');
    els.upgradeList.classList.toggle('hidden', tab !== 'shop');
    if (els.missionList) els.missionList.classList.toggle('hidden', tab !== 'missions');

    if (tab === 'shop') renderUpgradeShop();
    else if (tab === 'missions') renderMissionsList();
    else renderLevelList();
  }

  function renderEditorToolbar() {
    const Editor = window.AB.Editor;
    if (!Editor) return;
    const activeId = Editor.getSelectedToolId();
    els.editorTools.innerHTML = '';
    for (let i = 0; i < Editor.TOOLS.length; i++) {
      const tool = Editor.TOOLS[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tool-btn ${tool.id === activeId ? 'is-selected' : ''}`;
      btn.textContent = tool.label;
      btn.addEventListener('click', () => {
        Editor.setSelectedToolId(tool.id);
        renderEditorToolbar();
      });
      els.editorTools.appendChild(btn);
    }
    els.editorTheme.value = Editor.getTheme();
  }

  function syncSettingsUI() {
    const st = Game.getSettings();
    const sfxPct = Math.round(Audio.getSfxVolume() * 100);
    const bgmPct = Math.round(Audio.getBgmVolume() * 100);
    if (els.rngSfxVol) els.rngSfxVol.value = String(sfxPct);
    if (els.valSfxVol) els.valSfxVol.textContent = `${sfxPct}%`;
    if (els.rngBgmVol) els.rngBgmVol.value = String(bgmPct);
    if (els.valBgmVol) els.valBgmVol.textContent = `${bgmPct}%`;
    if (els.chkReducedMotion) els.chkReducedMotion.checked = Boolean(st.reducedMotion);
    if (els.chkLowQuality) els.chkLowQuality.checked = Boolean(st.lowQuality);
    document.body.classList.toggle('reduced-motion', Boolean(st.reducedMotion));
  }

  function toggleSettingsPopover(forceState) {
    if (!els.settingsPopover) return;
    const open = forceState !== undefined ? forceState : els.settingsPopover.classList.contains('hidden');
    els.settingsPopover.classList.toggle('hidden', !open);
    if (els.btnSettings) {
      els.btnSettings.classList.toggle('is-active', open);
      els.btnSettings.setAttribute('aria-expanded', open ? 'true' : 'false');
    }
    if (open) syncSettingsUI();
  }

  function openMenu(initialTab = 'levels') {
    toggleSettingsPopover(false);
    els.resultOverlay.classList.add('hidden');
    switchMenuTab(initialTab);
    els.menuOverlay.classList.remove('hidden');
    Game.setMenuOpen(true);
  }

  function hideAllModals() {
    els.menuOverlay.classList.add('hidden');
    els.resultOverlay.classList.add('hidden');
  }

  function toggleMenu() {
    if (els.menuOverlay.classList.contains('hidden')) {
      openMenu('levels');
    } else {
      hideAllModals();
      Game.setMenuOpen(false);
    }
  }

  let displayedScore = 0;
  let targetScore = 0;
  let scoreRaf = null;
  let bannerTimeout = null;
  let commentaryTimeout = null;
  let aiAutoplayActive = false;
  let aiAutoplayBusy = false;

  function setAIAutoplay(enabled) {
    aiAutoplayActive = Boolean(enabled);
    if (els.btnAiAutoplay) {
      els.btnAiAutoplay.classList.toggle('is-active', aiAutoplayActive);
    }
    if (els.aiAutoplayText) {
      els.aiAutoplayText.textContent = aiAutoplayActive
        ? 'Dừng AI Tự Chơi'
        : 'AI Tự Chơi Cả Màn (Auto-Play)';
    }
    if (aiAutoplayActive) maybeTriggerAutoplayTurn();
  }

  function maybeTriggerAutoplayTurn() {
    if (!aiAutoplayActive || aiAutoplayBusy) return;
    const snap = Game.getBattlefieldSnapshot();
    if (snap.state === CFG.STATE.VICTORY || snap.state === CFG.STATE.DEFEAT || snap.state === CFG.STATE.MENU) {
      setAIAutoplay(false);
      return;
    }
    if (snap.state === CFG.STATE.AIMING && snap.loadedBird) {
      aiAutoplayBusy = true;
      setTimeout(async () => {
        try {
          if (aiAutoplayActive) await runAIAnalysis(true);
        } finally {
          aiAutoplayBusy = false;
        }
      }, 360);
    }
  }

  function showCommentary(text) {
    if (!els.aiCommentary || !text) return;
    els.aiCommentary.textContent = `AI Live: ${text}`;
    els.aiCommentary.classList.remove('hidden');
    if (commentaryTimeout) clearTimeout(commentaryTimeout);
    commentaryTimeout = setTimeout(() => {
      els.aiCommentary.classList.add('hidden');
    }, 3400);
  }

  async function refreshAIStatus() {
    if (!window.AB.Antigravity || !els.aiModeBadge) return;
    const status = await window.AB.Antigravity.checkBridgeHealth();
    els.aiModeBadge.textContent = status.sdkStatusText;
    if (els.aiStatusDot) els.aiStatusDot.classList.toggle('is-sdk', status.sdkConnected);
  }

  function toggleAIDrawer(forceState) {
    if (!els.aiDrawer) return;
    const shouldOpen = forceState !== undefined ? forceState : els.aiDrawer.classList.contains('hidden');
    els.aiDrawer.classList.toggle('hidden', !shouldOpen);
    if (els.btnAiPanel) els.btnAiPanel.classList.toggle('is-active', shouldOpen);
    if (shouldOpen) refreshAIStatus();
    else Game.clearAIPreview();
  }

  async function runAIAnalysis(autoFire = false) {
    const AG = window.AB.Antigravity;
    if (!AG) return;
    const snap = Game.getBattlefieldSnapshot();
    if (!snap.loadedBird) {
      els.aiThoughts.textContent = 'Đang chờ nạp chim lên ná để phân tích…';
      return;
    }
    els.btnAiAnalyze.disabled = true;
    els.btnAiFire.disabled = true;
    els.aiThoughts.textContent = 'Antigravity Agent đang quét chiến trường & mô phỏng đạn đạo…';
    try {
      const result = await AG.analyzeBattlefield(snap);
      const plan = result.plan;
      els.aiThoughts.textContent =
        (result.thoughts ? `${result.thoughts}\n\n` : '') +
        `Chiến thuật: ${plan.reasoning_vi || ''}`;
      const chosenBirdName =
        plan.recommended_bird && CFG.BIRDS[plan.recommended_bird]
          ? CFG.BIRDS[plan.recommended_bird].viName
          : '';
      els.aiPlanMetrics.textContent = `${chosenBirdName ? `${chosenBirdName} · ` : ''}${plan.target_label} · ${Math.round(plan.angle_deg)}° · ${Math.round(plan.power_pct)}%`;
      els.aiPlanMetrics.classList.remove('hidden');
      if (plan.recommended_bird && plan.recommended_bird !== snap.loadedBird) {
        Game.selectBirdType(plan.recommended_bird);
      }
      Game.previewAIShot(plan.angle_deg, plan.power_pct, plan.preview_dots || null);

      if (autoFire) {
        Game.executeAIShot(plan);
      }
    } finally {
      els.btnAiAnalyze.disabled = false;
      els.btnAiFire.disabled = false;
    }
  }

  async function runAIArchitect() {
    const AG = window.AB.Antigravity;
    if (!AG) return;
    const prompt = els.aiPromptInput.value.trim() || 'Lâu đài băng 3 tầng có Vua Heo và 2 thùng TNT';
    els.btnAiGenerate.disabled = true;
    els.btnAiGenerate.textContent = 'Đang thiết kế…';
    els.aiThoughts.textContent = `Antigravity Architect Agent đang dựng bản vẽ: "${prompt}"…`;
    try {
      const res = await AG.generateFortressLevel(prompt);
      els.aiThoughts.textContent =
        (res.thoughts ? `${res.thoughts}\n\n` : '') +
        `Hoàn tất màn "${res.levelDef.name}" (${res.levelDef.blocks.length} khối, ${res.levelDef.pigs.length} heo).`;
      hideAllModals();
      Game.startCustomBlueprint(res.levelDef);
    } finally {
      els.btnAiGenerate.disabled = false;
      els.btnAiGenerate.textContent = 'Tạo & Chơi Màn AI';
    }
  }

  function showEventBanner(text, tone = 'gold') {
    if (!els.eventBanner) return;
    els.eventBanner.textContent = text;
    els.eventBanner.classList.remove('hidden', 'tone-fire');
    if (tone === 'fire') els.eventBanner.classList.add('tone-fire');
    if (bannerTimeout) clearTimeout(bannerTimeout);
    bannerTimeout = setTimeout(() => {
      els.eventBanner.classList.add('hidden');
    }, 2200);
  }

  function animateScoreRoll() {
    if (Math.abs(targetScore - displayedScore) <= 12) {
      displayedScore = targetScore;
      els.hudScore.textContent = displayedScore.toLocaleString('en-US');
      scoreRaf = null;
      return;
    }
    displayedScore += Math.round((targetScore - displayedScore) * 0.24);
    els.hudScore.textContent = displayedScore.toLocaleString('en-US');
    scoreRaf = requestAnimationFrame(animateScoreRoll);
  }

  function updateHUD(data) {
    const totalLevels = window.AB.LEVELS.length;
    els.hudLevelTag.textContent = data.isCustom
      ? 'Sandbox'
      : data.level && data.level.isAI
      ? 'AI Map'
      : data.isEndless
      ? `Tầng ${data.endlessWave}`
      : `Màn ${data.level.id}/${totalLevels}`;
    els.hudLevelName.textContent = data.level.name;

    targetScore = data.score;
    if (targetScore === 0 || targetScore < displayedScore) {
      displayedScore = targetScore;
      els.hudScore.textContent = displayedScore.toLocaleString('en-US');
    } else if (!scoreRaf) {
      scoreRaf = requestAnimationFrame(animateScoreRoll);
    }

    els.hudBest.textContent = Math.max(data.bestScore, data.score).toLocaleString('en-US');
    els.hudPigs.textContent = `${data.pigsLeft}/${data.totalPigs}`;
    els.hudBirds.textContent = `${data.birdsLeft}`;

    if (els.hudLiveStars && data.starThresholds) {
      for (let i = 0; i < els.hudLiveStars.length; i++) {
        els.hudLiveStars[i].classList.toggle('earned', data.score >= data.starThresholds[i]);
      }
    }

    els.btnOverview.classList.toggle('is-active', Boolean(data.overviewMode));
    els.iconSoundOn.style.display = data.muted ? 'none' : 'block';
    els.iconSoundOff.style.display = data.muted ? 'block' : 'none';
    if (els.btnMusic) {
      els.btnMusic.classList.toggle('is-active', Boolean(data.musicEnabled && !data.muted));
    }

    if (els.settingsBadgeDot) {
      els.settingsBadgeDot.classList.toggle('hidden', !(data.unclaimedMissions > 0));
    }
    if (els.btnMissionsQuickLabel) {
      els.btnMissionsQuickLabel.textContent =
        data.unclaimedMissions > 0
          ? `Nhận thưởng ${data.unclaimedMissions} Nhiệm Vụ!`
          : 'Xem Nhiệm Vụ Thưởng Xu';
    }
    if (data.settings) {
      document.body.classList.toggle('reduced-motion', Boolean(data.settings.reducedMotion));
    }

    els.btnFastNext.style.display = data.state === CFG.STATE.SETTLING && !data.isEditor ? 'inline-flex' : 'none';
    els.btnBackEditor.style.display = data.isCustom && !data.isEditor ? 'inline-flex' : 'none';

    if (data.isEditor) {
      els.editorBar.classList.remove('hidden');
      els.hudBottom.style.display = 'none';
      els.hudCenter.style.display = 'none';
    } else {
      els.editorBar.classList.add('hidden');
      els.hudBottom.style.display = 'flex';
      els.hudCenter.style.display = 'flex';
    }

    if (els.destructFill) {
      const pct = Math.round((data.destructRatio || 0) * 100);
      els.destructFill.style.width = `${pct}%`;
    }

    if (els.comboBadge) {
      if (data.comboCount >= 3) {
        els.comboBadge.classList.remove('hidden');
        els.comboBadge.textContent = `COMBO ×${data.comboCount}`;
      } else {
        els.comboBadge.classList.add('hidden');
      }
    }

    if (els.bossBar) {
      if (data.bossPig && !data.isEditor) {
        const hpPct = Math.max(0, Math.round((data.bossPig.hp / data.bossPig.maxHp) * 100));
        els.bossBar.classList.remove('hidden');
        els.bossBar.classList.toggle('is-raging', Boolean(data.bossPig.raging));
        els.bossFill.style.width = `${hpPct}%`;
        els.bossHpText.textContent = `${hpPct}%`;
      } else {
        els.bossBar.classList.add('hidden');
      }
    }

    if (data.powerupCharges && els.puButtons) {
      for (let i = 0; i < els.puButtons.length; i++) {
        const btn = els.puButtons[i];
        const id = btn.dataset.pu;
        const count = data.powerupCharges[id] || 0;
        const countEl = btn.querySelector(`[data-pu-count="${id}"]`);
        if (countEl) countEl.textContent = `${count}`;
        const isArmed =
          (id === 'laser' && data.laserSightActive) ||
          (id === 'giant' && data.currentBirdGiant);
        btn.classList.toggle('is-armed', isArmed);
        btn.disabled = count <= 0 || data.isEditor;
      }
    }

    if (data.state === CFG.STATE.AIMING && aiAutoplayActive) {
      maybeTriggerAutoplayTurn();
    } else if (data.state === CFG.STATE.VICTORY || data.state === CFG.STATE.DEFEAT || data.state === CFG.STATE.MENU) {
      if (aiAutoplayActive) setAIAutoplay(false);
    }

    if (data.currentBirdType && CFG.BIRDS[data.currentBirdType]) {
      const b = CFG.BIRDS[data.currentBirdType];
      els.birdSwatch.style.backgroundColor = b.color;
      els.birdTipName.textContent = b.viName;
      els.birdTipDesc.textContent = b.abilityDesc;
      els.birdTip.style.visibility = 'visible';
    } else {
      els.birdTip.style.visibility = 'hidden';
    }
  }

  function renderRunTelemetry(stats) {
    if (!stats) return;
    if (els.telShots) els.telShots.textContent = `${stats.shotsFired || 0}`;
    if (els.telCombo) els.telCombo.textContent = `×${stats.maxCombo || 0}`;
    if (els.telBlocks) els.telBlocks.textContent = `${stats.blocksDestroyed || 0}`;
    if (els.telCrits) els.telCrits.textContent = `${stats.crits || 0}`;
  }

  function showVictory(info) {
    toggleSettingsPopover(false);
    els.menuOverlay.classList.add('hidden');
    els.resultEyebrow.textContent = info.isCustom
      ? 'Sandbox · Hoàn thành'
      : info.isEndless
      ? `Tháp Vô Tận · Vượt Tầng ${info.endlessWave}`
      : `Màn ${info.level.id} · Hoàn thành`;
    els.resultTitle.textContent = info.level.name;
    const coinMsg = info.earnedCoins ? ` · Nhận +${info.earnedCoins} Xu` : '';
    els.resultSub.textContent = info.eagleCleared
      ? `Đại Bàng Huyền Thoại đã san phẳng pháo đài!${coinMsg}`
      : (info.unusedBirds > 0
          ? `Thưởng +${(info.unusedBirds * CFG.SCORE.UNUSED_BIRD_BONUS).toLocaleString('en-US')} điểm từ ${info.unusedBirds} chim chưa dùng`
          : 'Tất cả heo xanh đã bị hạ gục') + coinMsg;

    if (els.resultRank && info.styleRank) {
      els.resultRank.textContent = info.styleRank === 'EAGLE' ? 'EG' : info.styleRank;
      els.resultRank.classList.remove('hidden', 'rank-sp');
      if (info.styleRank === 'S+') els.resultRank.classList.add('rank-sp');
    }

    if (info.eagleCleared) {
      els.resultStars.style.display = 'none';
      if (els.resultEagleMedal) els.resultEagleMedal.classList.remove('hidden');
    } else {
      if (els.resultEagleMedal) els.resultEagleMedal.classList.add('hidden');
      els.resultStars.style.display = 'flex';
      els.resultStars.innerHTML = renderStarIcons(info.stars, 3, 'result-star');
    }

    if (info.challenge && !info.eagleCleared) {
      els.resultChallenge.classList.remove('hidden');
      els.resultChallenge.classList.toggle('is-done', Boolean(info.challengeMet));
      els.resultChallenge.textContent = info.challengeMet
        ? `✓ Hoàn thành thử thách: ${info.challenge.label}`
        : `○ Thử thách chưa đạt: ${info.challenge.label}`;
    } else {
      els.resultChallenge.classList.add('hidden');
    }

    els.resultScore.innerHTML = `${info.score.toLocaleString('en-US')}${info.isNewBest ? '<span class="badge-new">Kỷ lục</span>' : ''}`;
    els.resultBest.textContent = info.bestScore.toLocaleString('en-US');
    renderRunTelemetry(info.runStats);

    els.btnResultNext.style.display = 'inline-flex';
    els.btnResultNext.textContent = info.isCustom
      ? 'Sửa lại màn'
      : info.isEndless
      ? `Lên Tầng ${info.endlessWave + 1}`
      : (info.hasNext ? 'Màn tiếp theo' : 'Chơi lại từ đầu');
    els.btnResultNext.dataset.mode = info.isCustom ? 'edit' : 'next';
    els.resultOverlay.classList.remove('hidden');
  }

  function showDefeat(info) {
    toggleSettingsPopover(false);
    els.menuOverlay.classList.add('hidden');
    if (els.resultRank) els.resultRank.classList.add('hidden');
    if (els.resultEagleMedal) els.resultEagleMedal.classList.add('hidden');
    els.resultEyebrow.textContent = info.isCustom ? 'Sandbox · Thất bại' : `Màn ${info.level.id} · Thất bại`;
    els.resultTitle.textContent = 'Còn heo sống sót';
    els.resultSub.textContent = `Vẫn còn ${info.pigsLeft} heo xanh đang ăn mừng trên sân. Thử góc bắn khác hoặc đổi chim bằng phím Q!`;

    els.resultStars.style.display = 'none';
    els.resultChallenge.classList.add('hidden');
    els.resultScore.textContent = info.score.toLocaleString('en-US');
    const best = info.isCustom ? 0 : (Game.getProgress().bestScores[info.level.id] || 0);
    els.resultBest.textContent = best.toLocaleString('en-US');
    renderRunTelemetry(info.runStats);

    els.btnResultNext.style.display = info.isCustom ? 'inline-flex' : 'none';
    els.btnResultNext.textContent = 'Sửa lại màn';
    els.btnResultNext.dataset.mode = 'edit';
    els.resultOverlay.classList.remove('hidden');
  }

  function bindEvents() {
    els.btnLevels.addEventListener('click', toggleMenu);
    els.btnRestart.addEventListener('click', () => {
      hideAllModals();
      Game.restartLevel();
    });
    els.btnOverview.addEventListener('click', () => Game.toggleOverview());
    els.btnMute.addEventListener('click', () => Game.toggleMute());
    if (els.btnMusic) els.btnMusic.addEventListener('click', () => Game.toggleMusic());

    // Settings popover events
    if (els.btnSettings) els.btnSettings.addEventListener('click', () => toggleSettingsPopover());
    if (els.btnSettingsClose) els.btnSettingsClose.addEventListener('click', () => toggleSettingsPopover(false));
    if (els.rngSfxVol) {
      els.rngSfxVol.addEventListener('input', (e) => {
        const val = Number(e.target.value);
        Audio.setSfxVolume(val / 100);
        if (els.valSfxVol) els.valSfxVol.textContent = `${val}%`;
      });
    }
    if (els.rngBgmVol) {
      els.rngBgmVol.addEventListener('input', (e) => {
        const val = Number(e.target.value);
        Audio.setBgmVolume(val / 100);
        if (els.valBgmVol) els.valBgmVol.textContent = `${val}%`;
      });
    }
    if (els.chkReducedMotion) {
      els.chkReducedMotion.addEventListener('change', (e) => {
        Game.setReducedMotion(e.target.checked);
        syncSettingsUI();
      });
    }
    if (els.chkLowQuality) {
      els.chkLowQuality.addEventListener('change', (e) => {
        Game.setLowQuality(e.target.checked);
        syncSettingsUI();
      });
    }
    if (els.btnOpenMissionsQuick) {
      els.btnOpenMissionsQuick.addEventListener('click', () => {
        toggleSettingsPopover(false);
        openMenu('missions');
      });
    }

    if (els.btnAiPanel) els.btnAiPanel.addEventListener('click', () => toggleAIDrawer());
    if (els.btnAiClose) els.btnAiClose.addEventListener('click', () => toggleAIDrawer(false));
    if (els.btnAiAnalyze) els.btnAiAnalyze.addEventListener('click', () => runAIAnalysis(false));
    if (els.btnAiFire) els.btnAiFire.addEventListener('click', () => runAIAnalysis(true));
    if (els.btnAiAutoplay) els.btnAiAutoplay.addEventListener('click', () => setAIAutoplay(!aiAutoplayActive));
    if (els.btnAiGenerate) els.btnAiGenerate.addEventListener('click', () => runAIArchitect());
    for (let i = 0; i < els.aiPresetChips.length; i++) {
      const chip = els.aiPresetChips[i];
      chip.addEventListener('click', () => {
        els.aiPromptInput.value = chip.dataset.aiPreset || '';
        runAIArchitect();
      });
    }
    if (els.chkAiShoutcast) {
      els.chkAiShoutcast.addEventListener('change', (e) => {
        if (window.AB.Antigravity) window.AB.Antigravity.setShoutcasterEnabled(e.target.checked);
      });
    }
    window.addEventListener('keydown', (e) => {
      if (e.code === 'KeyA' && document.activeElement !== els.aiPromptInput) {
        toggleAIDrawer();
      }
    });
    els.btnFastNext.addEventListener('click', () => Game.skipSettle());
    els.btnBackEditor.addEventListener('click', () => {
      hideAllModals();
      renderEditorToolbar();
      Game.openEditor();
    });

    els.btnQuickPlay.addEventListener('click', () => {
      hideAllModals();
      const idx = Math.min(Game.getCurrentLevelIndex(), (Game.getProgress().unlocked || 1) - 1);
      Game.startLevel(Math.max(0, idx), false);
    });

    if (els.btnEndless) {
      els.btnEndless.addEventListener('click', () => {
        hideAllModals();
        Game.startEndless();
      });
    }

    if (els.tabLevels) els.tabLevels.addEventListener('click', () => switchMenuTab('levels'));
    if (els.tabShop) els.tabShop.addEventListener('click', () => switchMenuTab('shop'));
    if (els.tabMissions) els.tabMissions.addEventListener('click', () => switchMenuTab('missions'));

    els.btnOpenEditor.addEventListener('click', () => {
      hideAllModals();
      renderEditorToolbar();
      Game.openEditor();
    });

    els.btnUnlockAll.addEventListener('click', () => {
      Game.unlockAllLevels();
      renderLevelList();
    });

    els.editorTheme.addEventListener('change', (e) => {
      if (window.AB.Editor) window.AB.Editor.setTheme(e.target.value);
    });
    els.btnEditorTemplate.addEventListener('click', () => {
      if (window.AB.Editor) window.AB.Editor.resetTemplate();
    });
    els.btnEditorClear.addEventListener('click', () => {
      if (window.AB.Editor) window.AB.Editor.clearAll();
    });
    els.btnEditorPlay.addEventListener('click', () => {
      Game.playtestCustomLevel();
    });

    for (let i = 0; i < els.puButtons.length; i++) {
      const btn = els.puButtons[i];
      btn.addEventListener('click', () => {
        Game.activatePowerUp(btn.dataset.pu);
      });
    }

    els.btnResultLevels.addEventListener('click', () => openMenu('levels'));
    els.btnResultReplay.addEventListener('click', () => {
      hideAllModals();
      Game.restartLevel();
    });
    els.btnResultNext.addEventListener('click', () => {
      hideAllModals();
      if (els.btnResultNext.dataset.mode === 'edit') {
        renderEditorToolbar();
        Game.openEditor();
      } else {
        Game.nextLevel();
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    cacheElements();
    bindEvents();
    Game.init(els.canvas, {
      onHUDUpdate: updateHUD,
      onVictory: showVictory,
      onDefeat: showDefeat,
      onEventBanner: showEventBanner,
      onGameEvent: async (ev) => {
        if (!window.AB.Antigravity) return;
        const line = await window.AB.Antigravity.getCommentary(ev);
        if (line) showCommentary(line);
      },
      onToggleLevelMenu: toggleMenu,
    });
    syncSettingsUI();
    refreshAIStatus();
    openMenu('levels');
  });
})();
