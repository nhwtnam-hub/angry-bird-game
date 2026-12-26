// HUD & Modal Controller (clean separation from physics/rendering)
window.AB = window.AB || {};

window.AB.UI = (function () {
  const CFG = window.AB.CONFIG;
  const Game = window.AB.Game;

  const STAR_SVG_PATH =
    'M12 2.25l2.92 5.92 6.53.95-4.72 4.6 1.11 6.51L12 17.15l-5.84 3.08 1.11-6.51-4.72-4.6 6.53-.95L12 2.25z';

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
    els.btnAiPanel = document.getElementById('btn-ai-panel');
    els.aiStatusDot = document.getElementById('ai-status-dot');
    els.aiDrawer = document.getElementById('ai-drawer');
    els.btnAiClose = document.getElementById('btn-ai-close');
    els.aiModeBadge = document.getElementById('ai-mode-badge');
    els.btnAiAnalyze = document.getElementById('btn-ai-analyze');
    els.btnAiFire = document.getElementById('btn-ai-fire');
    els.btnAiAutoplay = document.getElementById('btn-ai-autoplay');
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
    els.tabLevels = document.getElementById('tab-levels');
    els.tabShop = document.getElementById('tab-shop');
    els.totalStarsBadge = document.getElementById('total-stars-badge');
    els.goldenEggBadge = document.getElementById('golden-egg-badge');
    els.coinsBadge = document.getElementById('coins-badge');
    els.btnQuickPlay = document.getElementById('btn-quick-play');
    els.btnEndless = document.getElementById('btn-endless');
    els.btnOpenEditor = document.getElementById('btn-open-editor');
    els.btnUnlockAll = document.getElementById('btn-unlock-all');

    els.resultOverlay = document.getElementById('result-overlay');
    els.resultEyebrow = document.getElementById('result-eyebrow');
    els.resultTitle = document.getElementById('result-title');
    els.resultSub = document.getElementById('result-sub');
    els.resultRank = document.getElementById('result-rank');
    els.resultStars = document.getElementById('result-stars');
    els.resultChallenge = document.getElementById('result-challenge');
    els.resultScore = document.getElementById('result-score');
    els.resultBest = document.getElementById('result-best');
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

  function renderLevelList() {
    const progress = Game.getProgress();
    const levels = window.AB.LEVELS;
    const currentIdx = Game.getCurrentLevelIndex();
    const unlockedCount = progress.unlocked || 1;
    let totalEarned = 0;
    let totalEggsFound = 0;
    let totalEggsInGame = 0;

    els.levelList.innerHTML = '';
    els.btnUnlockAll.style.display = unlockedCount >= levels.length ? 'none' : 'inline-flex';

    for (let i = 0; i < levels.length; i++) {
      const lvl = levels[i];
      const stars = progress.stars[lvl.id] || 0;
      const best = progress.bestScores[lvl.id] || 0;
      const locked = lvl.id > unlockedCount;
      const challengeDone = Boolean(progress.challenges && progress.challenges[lvl.id]);
      const hasEgg = lvl.blocks.some((b) => b.mat === 'golden_egg');
      const eggFound = Boolean(progress.goldenEggs && progress.goldenEggs[lvl.id]);
      if (hasEgg) totalEggsInGame++;
      if (eggFound) totalEggsFound++;
      totalEarned += stars;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.disabled = locked;
      btn.className = `level-row ${i === currentIdx ? 'is-current' : ''} ${locked ? 'is-locked' : ''}`;
      const challengeHtml = lvl.challenge
        ? `<div class="challenge-chip ${challengeDone ? 'is-done' : ''}">${challengeDone ? '✓' : '○'} Thử thách: ${lvl.challenge.label}</div>`
        : '';
      const eggHtml = eggFound ? '<span class="egg-tag" title="Đã tìm thấy Trứng Vàng">🥚</span>' : '';

      btn.innerHTML = `
        <span class="level-num">${locked ? '🔒' : lvl.id}</span>
        <div>
          <div class="level-info-name">${lvl.name}${eggHtml}</div>
          <div class="level-info-sub">${lvl.subtitle}</div>
          ${challengeHtml}
        </div>
        <span class="level-best">${best > 0 ? best.toLocaleString('en-US') : '—'}</span>
        <span class="stars-inline" aria-label="${stars}/3 sao">${renderStarIcons(stars, 3)}</span>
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

    els.totalStarsBadge.textContent = `${totalEarned} / ${levels.length * 3} ★`;
    if (els.goldenEggBadge) {
      els.goldenEggBadge.textContent = `🥚 ${totalEggsFound}/${totalEggsInGame}`;
    }
    if (els.coinsBadge) {
      els.coinsBadge.textContent = `🪙 ${(progress.coins || 0).toLocaleString('en-US')}`;
    }
    if (els.btnEndless && progress.bestEndlessWave > 0) {
      els.btnEndless.textContent = `⚡ Tháp Vô Tận (Kỷ lục: Tầng ${progress.bestEndlessWave})`;
    }
  }

  function renderUpgradeShop() {
    if (!els.upgradeList) return;
    const progress = Game.getProgress();
    const coins = progress.coins || 0;
    const upgrades = progress.upgrades || {};
    if (els.coinsBadge) els.coinsBadge.textContent = `🪙 ${coins.toLocaleString('en-US')}`;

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
        <button class="btn ${canAfford ? 'btn-primary' : ''}" type="button" ${isMax || !canAfford ? 'disabled' : ''}>
          ${isMax ? 'Tối đa' : `🪙 ${cost}`}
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

  function switchMenuTab(tab) {
    const isShop = tab === 'shop';
    els.tabLevels.classList.toggle('is-active', !isShop);
    els.tabShop.classList.toggle('is-active', isShop);
    els.levelList.classList.toggle('hidden', isShop);
    els.upgradeList.classList.toggle('hidden', !isShop);
    if (isShop) renderUpgradeShop();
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

  function openMenu() {
    els.resultOverlay.classList.add('hidden');
    switchMenuTab('levels');
    els.menuOverlay.classList.remove('hidden');
    Game.setMenuOpen(true);
  }

  function hideAllModals() {
    els.menuOverlay.classList.add('hidden');
    els.resultOverlay.classList.add('hidden');
  }

  function toggleMenu() {
    if (els.menuOverlay.classList.contains('hidden')) {
      openMenu();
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
      els.btnAiAutoplay.textContent = aiAutoplayActive
        ? '⏹ Dừng AI Tự Chơi'
        : '🤖 AI Tự Chơi Cả Màn (Auto-Play)';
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
    els.aiCommentary.textContent = `🎙️ ${text}`;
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
    els.aiThoughts.textContent = '🤖 Antigravity Agent đang quét chiến trường & mô phỏng đạn đạo…';
    try {
      const result = await AG.analyzeBattlefield(snap);
      const plan = result.plan;
      els.aiThoughts.textContent =
        (result.thoughts ? `${result.thoughts}\n\n` : '') +
        `💡 ${plan.reasoning_vi || ''}`;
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
    els.aiThoughts.textContent = `🏗️ Antigravity Architect Agent đang dựng bản vẽ: "${prompt}"…`;
    try {
      const res = await AG.generateFortressLevel(prompt);
      els.aiThoughts.textContent =
        (res.thoughts ? `${res.thoughts}\n\n` : '') +
        `✅ Đã dựng màn "${res.levelDef.name}" (${res.levelDef.blocks.length} khối, ${res.levelDef.pigs.length} heo).`;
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
    }, 2100);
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

    // Real-time 3-star progress pips!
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

    // Destructometer fill
    if (els.destructFill) {
      const pct = Math.round((data.destructRatio || 0) * 100);
      els.destructFill.style.width = `${pct}%`;
    }

    // Live Combo badge
    if (els.comboBadge) {
      if (data.comboCount >= 3) {
        els.comboBadge.classList.remove('hidden');
        els.comboBadge.textContent = `COMBO ×${data.comboCount}`;
      } else {
        els.comboBadge.classList.add('hidden');
      }
    }

    // Boss King Pig HP bar (flashes fiery red when Boss enters Rage Phase!)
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

    // Power-Up dock counts & armed state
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

  function showVictory(info) {
    els.menuOverlay.classList.add('hidden');
    els.resultEyebrow.textContent = info.isCustom
      ? 'Sandbox · Hoàn thành'
      : info.isEndless
      ? `Tháp Vô Tận · Vượt Tầng ${info.endlessWave}`
      : `Màn ${info.level.id} · Hoàn thành`;
    els.resultTitle.textContent = info.level.name;
    const coinMsg = info.earnedCoins ? ` · Nhận +${info.earnedCoins} 🪙` : '';
    els.resultSub.textContent =
      (info.unusedBirds > 0
        ? `Thưởng +${(info.unusedBirds * CFG.SCORE.UNUSED_BIRD_BONUS).toLocaleString('en-US')} điểm từ ${info.unusedBirds} chim chưa dùng`
        : 'Tất cả heo xanh đã bị hạ gục') + coinMsg;

    if (els.resultRank && info.styleRank) {
      els.resultRank.textContent = info.styleRank;
      els.resultRank.classList.remove('hidden', 'rank-sp');
      if (info.styleRank === 'S+') els.resultRank.classList.add('rank-sp');
    }

    els.resultStars.style.display = 'flex';
    els.resultStars.innerHTML = renderStarIcons(info.stars, 3, 'result-star');

    if (info.challenge) {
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

    els.btnResultNext.style.display = 'inline-flex';
    els.btnResultNext.textContent = info.isCustom
      ? 'Sửa lại màn'
      : info.isEndless
      ? `Lên Tầng ${info.endlessWave + 1} ▶`
      : (info.hasNext ? 'Màn tiếp theo' : 'Chơi lại từ đầu');
    els.btnResultNext.dataset.mode = info.isCustom ? 'edit' : 'next';
    els.resultOverlay.classList.remove('hidden');
  }

  function showDefeat(info) {
    els.menuOverlay.classList.add('hidden');
    if (els.resultRank) els.resultRank.classList.add('hidden');
    els.resultEyebrow.textContent = info.isCustom ? 'Sandbox · Thất bại' : `Màn ${info.level.id} · Thất bại`;
    els.resultTitle.textContent = 'Còn heo sống sót';
    els.resultSub.textContent = `Vẫn còn ${info.pigsLeft} heo xanh trên sân. Thử góc bắn khác hoặc tận dụng kỹ năng đặc biệt!`;

    els.resultStars.style.display = 'none';
    els.resultChallenge.classList.add('hidden');
    els.resultScore.textContent = info.score.toLocaleString('en-US');
    const best = info.isCustom ? 0 : (Game.getProgress().bestScores[info.level.id] || 0);
    els.resultBest.textContent = best.toLocaleString('en-US');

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

    els.btnResultLevels.addEventListener('click', openMenu);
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
    refreshAIStatus();
    openMenu();
  });
})();
