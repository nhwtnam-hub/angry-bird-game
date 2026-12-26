// Google Antigravity AI Co-Pilot, Fortress Architect & Live Shoutcaster
// Seamlessly connects to `server/antigravity_bridge.py` (Google Antigravity Python SDK)
// when running locally, and falls back to an exact local physics & blueprint engine offline / on GitHub Pages.
window.AB = window.AB || {};

window.AB.Antigravity = (function () {
  const CFG = window.AB.CONFIG;
  const G = CFG.WORLD.GROUND_Y;

  const DEFAULT_BRIDGE_URL =
    window.location.port === '8787' ? window.location.origin : 'http://127.0.0.1:8787';

  let bridgeUrl = DEFAULT_BRIDGE_URL;
  let sdkConnected = false;
  let sdkStatusText = 'Chế độ Local Engine (chạy server/antigravity_bridge.py để dùng Gemini SDK)';
  let lastPlan = null;
  let shoutcasterEnabled = true;

  // =========================================================================
  // BRIDGE HEALTH CHECK
  // =========================================================================
  async function checkBridgeHealth() {
    // Avoid noisy mixed-content errors on HTTPS (e.g., GitHub Pages)
    if (window.location.protocol === 'https:' && bridgeUrl.startsWith('http://')) {
      sdkConnected = false;
      sdkStatusText = 'Chế độ Local Engine (GitHub Pages)';
      return { sdkConnected, sdkStatusText };
    }
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 900);
      const res = await fetch(`${bridgeUrl}/api/health`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        sdkConnected = Boolean(data.sdkReady);
        sdkStatusText = data.sdkReady
          ? 'Đã kết nối Google Antigravity SDK'
          : `Bridge hoạt động · ${data.detail || 'Dùng Local Engine'}`;
        return { sdkConnected, sdkStatusText };
      }
    } catch (_) {}
    sdkConnected = false;
    sdkStatusText = 'Local Engine (Offline / Không cần API key)';
    return { sdkConnected, sdkStatusText };
  }

  // =========================================================================
  // LOCAL EXACT BALLISTIC SOLVER (FALLBACK + FAST PREVIEW)
  // =========================================================================
  function solveShotLocally(snap) {
    const sling = snap.sling || { x: 300, y: 660, maxPull: 128, launchPower: 0.215 };
    const dt = CFG.WORLD.FIXED_DT;
    const ay = (snap.gravityY || CFG.WORLD.GRAVITY_Y) * 0.001 * dt * dt;
    const frictionAir = 0.005;

    // 1. Prioritize high-value targets (TNT > Balloon > Chain > King Pig > Golden Egg > Pigs)
    const targets = [];
    for (let i = 0; i < (snap.tnt || []).length; i++) {
      targets.push({ ...snap.tnt[i], priority: 100, label: 'Thùng TNT nổ dây chuyền' });
    }
    for (let i = 0; i < (snap.balloons || []).length; i++) {
      targets.push({ ...snap.balloons[i], priority: 95, label: 'Bong bóng treo TNT' });
    }
    for (let i = 0; i < (snap.chains || []).length; i++) {
      targets.push({ ...snap.chains[i], priority: 92, label: 'Dây xích đá lăn' });
    }
    for (let i = 0; i < (snap.pigs || []).length; i++) {
      const p = snap.pigs[i];
      const prio = p.tier === 'king' ? 90 : p.tier === 'medium' ? 74 : 64;
      const lbl = p.tier === 'king' ? 'Boss Vua Heo' : p.tier === 'medium' ? 'Heo Lính' : 'Heo Xanh';
      targets.push({ x: p.x, y: p.y, priority: prio, label: lbl });
    }
    for (let i = 0; i < (snap.goldenEggs || []).length; i++) {
      targets.push({ ...snap.goldenEggs[i], priority: 78, label: 'Trứng Vàng bí mật' });
    }

    if (targets.length === 0) {
      return {
        source: 'local-engine',
        thoughts: '[inspect_battlefield_summary] Không còn mục tiêu sống trên chiến trường.',
        plan: {
          target_label: 'Pháo đài',
          angle_deg: 38,
          power_pct: 86,
          ability_delay_ms: 0,
          recommended_spell: 'none',
          reasoning_vi: 'Mục tiêu đã được dọn sạch!',
        },
      };
    }

    targets.sort((a, b) => b.priority - a.priority);
    const bird = snap.loadedBird || 'red';
    let bestOverall = null;

    // Simulate top 3 targets to pick the cleanest high-value hit
    const topTargets = targets.slice(0, 3);
    for (let tIdx = 0; tIdx < topTargets.length; tIdx++) {
      const tgt = topTargets[tIdx];
      // White Matilda aims slightly above the target to drop her explosive egg!
      const aimY = bird === 'white' ? Math.max(180, tgt.y - 165) : tgt.y;

      for (let angleDeg = 14; angleDeg <= 72; angleDeg += 2) {
        const rad = (angleDeg * Math.PI) / 180;
        for (let powerPct = 52; powerPct <= 100; powerPct += 3) {
          const pull = sling.maxPull * (powerPct / 100);
          let x = sling.x - Math.cos(rad) * pull;
          let y = Math.min(G - 26, sling.y + Math.sin(rad) * pull);
          let vx = (sling.x - x) * sling.launchPower;
          let vy = (sling.y - y) * sling.launchPower;

          let minD = Infinity;
          let hitStep = 0;
          for (let step = 1; step <= 215; step++) {
            vx *= 1 - frictionAir;
            vy = vy * (1 - frictionAir) + ay;

            for (let f = 0; f < (snap.fans || []).length; f++) {
              const fn = snap.fans[f];
              const rx = x - fn.x;
              const ry = y - fn.y;
              const along = rx * fn.dirX + ry * fn.dirY;
              const perp = Math.abs(-rx * fn.dirY + ry * fn.dirX);
              if (along >= 0 && along <= fn.range && perp <= fn.width * 0.5) {
                const atten = 1 - (along / fn.range) * 0.45;
                const acc = fn.force * atten * (dt * dt) * 0.25;
                vx += fn.dirX * acc;
                vy += fn.dirY * acc;
              }
            }

            for (let w = 0; w < (snap.gravityWells || []).length; w++) {
              const gw = snap.gravityWells[w];
              const dx = gw.x - x;
              const dy = gw.y - y;
              const dist = Math.hypot(dx, dy);
              if (dist < gw.radius && dist > gw.coreRadius) {
                const pullAcc = gw.strength * (1 - dist / gw.radius) * (dt * dt) * 0.45;
                vx += (dx / dist) * pullAcc;
                vy += (dy / dist) * pullAcc;
              }
            }

            x += vx;
            y += vy;
            const d = Math.hypot(x - tgt.x, y - aimY);
            if (d < minD) {
              minD = d;
              hitStep = step;
            }
            if (y > G - 4 || x > CFG.WORLD.WIDTH + 60) break;
          }

          const scoreVal = tgt.priority * 2.2 - minD * 1.4 - Math.abs(angleDeg - 42) * 0.15;
          if (!bestOverall || scoreVal > bestOverall.scoreVal) {
            bestOverall = {
              scoreVal,
              target: tgt,
              angleDeg,
              powerPct,
              flightMs: Math.round(hitStep * dt),
              missPx: Math.round(minD),
            };
          }
        }
      }
    }

    // Optimal mid-air ability timing per species
    let abilityDelayMs = 0;
    if (bird === 'blue') abilityDelayMs = Math.round(bestOverall.flightMs * 0.62);
    else if (bird === 'yellow') abilityDelayMs = Math.round(bestOverall.flightMs * 0.52);
    else if (bird === 'white') abilityDelayMs = Math.round(bestOverall.flightMs * 0.94);
    else if (bird === 'black') abilityDelayMs = Math.round(bestOverall.flightMs * 0.96);
    else if (bird === 'green') abilityDelayMs = Math.round(bestOverall.flightMs * 0.88);
    else if (bird === 'terence') abilityDelayMs = Math.round(bestOverall.flightMs * 0.72);

    const birdName = CFG.BIRDS[bird] ? CFG.BIRDS[bird].viName : 'Chim';
    const thoughts = [
      `• [Tool: inspect_battlefield_summary] Phát hiện ${snap.pigs.length} heo, ${snap.tnt.length} TNT, ${snap.balloons.length} bong bóng. Trọng lực g=${(snap.gravityY || 1.05).toFixed(2)}.`,
      `• [Tool: simulate_ballistic_candidates] Khóa mục tiêu "${bestOverall.target.label}" tại (${bestOverall.target.x}, ${bestOverall.target.y}) → góc ${bestOverall.angleDeg}°, lực ${bestOverall.powerPct}% (sai số ~${bestOverall.missPx}px).`,
      abilityDelayMs > 0
        ? `• [Tactics] Lên lịch kích hoạt kỹ năng ${birdName} sau ${abilityDelayMs}ms bay.`
        : `• [Tactics] Bắn thẳng bằng ${birdName} tối ưu động lượng va chạm.`,
    ].join('\n');

    return {
      source: 'local-engine',
      thoughts,
      plan: {
        target_label: bestOverall.target.label,
        angle_deg: bestOverall.angleDeg,
        power_pct: bestOverall.powerPct,
        ability_delay_ms: abilityDelayMs,
        recommended_spell: 'none',
        reasoning_vi: `Ngắm ${bestOverall.angleDeg}° với lực ${bestOverall.powerPct}% thẳng vào ${bestOverall.target.label} bằng ${birdName}${abilityDelayMs > 0 ? ` và kích kỹ năng sau ${(abilityDelayMs / 1000).toFixed(2)}s` : ''}.`,
      },
    };
  }

  // =========================================================================
  // STRUCTURED FORTRESS ARCHITECT (SPEC -> 100% STABLE PLAYABLE LEVEL)
  // =========================================================================
  function parsePromptToSpecLocally(prompt) {
    const p = (prompt || '').toLowerCase();
    const theme =
      /vũ trụ|không gian|space|hành tinh|sao/.test(p)
        ? 'space'
        : /đêm|trăng|tối|cực quang|night/.test(p)
        ? 'night'
        : /hoàng hôn|chiều|lửa|bão|sunset/.test(p)
        ? 'sunset'
        : 'morning';

    const base_material =
      /băng|tuyết|kính|ice/.test(p)
        ? 'ice'
        : /đá|kiên cố|thành|lâu đài|stone/.test(p)
        ? 'stone'
        : 'wood';
    const upper_material = /băng|kính|ice/.test(p) ? 'ice' : /đá|stone/.test(p) ? 'wood' : 'ice';
    const floors = /3 tầng|ba tầng|cao|tháp|lâu đài/.test(p) ? 3 : /1 tầng|một tầng/.test(p) ? 1 : 2;
    const bays = /rộng|lớn|3 gian|đại|lâu đài|thành/.test(p) ? 3 : 2;
    const tnt_count = /nhiều tnt|3 tnt|bom|nổ tung/.test(p) ? 2 : /không tnt/.test(p) ? 0 : 1;
    const include_king_pig = /vua|boss|hoàng đế|lâu đài|thành/.test(p) || floors >= 3;
    const include_balloon_tnt = /bong bóng|bay|treo|balloon/.test(p);
    const include_bumper = /lò xo|bật|nảy|spring/.test(p);
    const include_fan = /quạt|gió|bão|phong|fan/.test(p);
    const include_chain_boulder = /xích|đá lăn|treo đá|chain/.test(p);
    const include_golden_egg = !/không trứng/.test(p);

    const birds = [];
    if (base_material === 'ice' || upper_material === 'ice') birds.push('blue');
    if (base_material === 'wood') birds.push('yellow');
    if (base_material === 'stone' || include_king_pig) birds.push('black', 'terence');
    if (include_fan || include_balloon_tnt) birds.push('green');
    if (birds.length < 5) {
      for (const b of ['yellow', 'blue', 'white', 'red', 'black']) {
        if (birds.length < 5 && !birds.includes(b)) birds.push(b);
      }
    }

    const titleMap = {
      space: 'Trạm Pháo Đài Vũ Trụ AI',
      night: 'Thành Cổ Ánh Trăng AI',
      sunset: 'Pháo Đài Hoàng Hôn AI',
      morning: 'Lâu Đài Thảo Nguyên AI',
    };

    return {
      source: 'local-engine',
      thoughts: `• [Architect Schema] Phân tích yêu cầu "${prompt}" → theme=${theme}, ${bays} gian × ${floors} tầng, vật liệu ${base_material}/${upper_material}, TNT=${tnt_count}, Boss=${include_king_pig}.`,
      spec: {
        name: titleMap[theme],
        subtitle: `AI Kiến trúc sư tạo từ: "${prompt.slice(0, 48)}${prompt.length > 48 ? '…' : ''}"`,
        theme,
        bays,
        floors,
        base_material,
        upper_material,
        include_king_pig,
        tnt_count,
        include_balloon_tnt,
        include_bumper,
        include_fan,
        include_chain_boulder,
        include_golden_egg,
        birds: birds.slice(0, 5),
      },
    };
  }

  function buildLevelFromSpec(spec) {
    const bays = Math.max(1, Math.min(3, Number(spec.bays) || 2));
    const floors = Math.max(1, Math.min(3, Number(spec.floors) || 2));
    const baseMat = ['wood', 'ice', 'stone'].includes(spec.base_material) ? spec.base_material : 'wood';
    const upperMat = ['wood', 'ice', 'stone'].includes(spec.upper_material) ? spec.upper_material : 'ice';
    const theme = ['morning', 'sunset', 'night', 'space'].includes(spec.theme) ? spec.theme : 'morning';
    const isSpace = theme === 'space';

    const blocks = [];
    const pigs = [];
    const bumpers = [];
    const fans = [];
    const balloons = [];
    const chains = [];
    const banners = [];
    const gravityWells = [];

    const mkBlock = (mat, cx, bottomOffset, w, h) => ({ mat, x: cx, y: G - bottomOffset - h / 2, w, h, angle: 0 });
    const mkPig = (tier, cx, bottomOffset) => ({ tier, x: cx, y: G - bottomOffset - CFG.PIGS[tier].radius });

    const bayW = 138;
    const startX = 1210;
    const centerX = startX + (bays * bayW) / 2;
    let tntLeft = Math.max(0, Math.min(3, Number(spec.tnt_count) || 0));

    // Floor 1 — Continuous lintel across all pillars (guaranteed 100% stable!)
    const f1H = 120;
    for (let i = 0; i <= bays; i++) {
      blocks.push(mkBlock(baseMat, startX + i * bayW, 0, 24, f1H));
    }
    blocks.push(mkBlock(baseMat, centerX, f1H, bays * bayW + 30, 22));

    for (let b = 0; b < bays; b++) {
      const bx = startX + b * bayW + bayW / 2;
      if (tntLeft > 0 && (b === 0 || b === bays - 1)) {
        blocks.push(mkBlock('tnt', bx, 0, 48, 48));
        tntLeft--;
      } else {
        pigs.push(mkPig(b === 1 ? 'medium' : 'small', bx, 0));
      }
    }

    let topY = f1H + 22;

    // Floor 2
    if (floors >= 2) {
      const f2H = 104;
      const halfSpan = bays >= 3 ? 132 : 96;
      blocks.push(mkBlock(upperMat, centerX - halfSpan, topY, 22, f2H));
      blocks.push(mkBlock(upperMat, centerX + halfSpan, topY, 22, f2H));
      blocks.push(mkBlock('wood', centerX, topY + f2H, halfSpan * 2 + 34, 20));
      if (spec.include_king_pig && floors === 2) {
        pigs.push(mkPig('king', centerX, topY));
      } else {
        pigs.push(mkPig('medium', centerX - 36, topY));
        if (tntLeft > 0) {
          blocks.push(mkBlock('tnt', centerX + 42, topY, 48, 48));
          tntLeft--;
        } else {
          pigs.push(mkPig('small', centerX + 42, topY));
        }
      }
      topY += f2H + 20;
    }

    // Floor 3 (Throne Watchtower)
    if (floors >= 3) {
      const f3H = 92;
      blocks.push(mkBlock(upperMat, centerX - 66, topY, 20, f3H));
      blocks.push(mkBlock(upperMat, centerX + 66, topY, 20, f3H));
      blocks.push(mkBlock(baseMat, centerX, topY + f3H, 166, 20));
      pigs.push(mkPig(spec.include_king_pig ? 'king' : 'medium', centerX, topY));
      topY += f3H + 20;
    }

    // Ensure at least 1 pig
    if (pigs.length === 0) pigs.push(mkPig('small', centerX, 0));

    // Secret Golden Egg + Royal Banner on roof!
    if (spec.include_golden_egg) {
      blocks.push({ mat: 'golden_egg', shape: 'circle', x: centerX, y: G - topY - 16, radius: 16 });
    }
    banners.push({ x: centerX + 46, y: G - topY, color: isSpace ? '#6366F1' : '#DC2626' });

    // Optional environmental props
    if (spec.include_bumper) {
      bumpers.push({ x: 950, y: G - 10, w: 84, h: 20, angle: -0.22 });
    }
    if (spec.include_fan) {
      fans.push({ x: 970, y: G - 18, dirX: 0.24, dirY: -0.97, range: 430, width: 114, force: 0.0052 });
    }
    if (spec.include_balloon_tnt) {
      const bx = startX + bays * bayW + 105;
      const by = G - 355;
      balloons.push({
        x: bx,
        y: by,
        ropeLen: 74,
        color: '#EF4444',
        payload: { mat: 'tnt', x: bx, y: by + 74, w: 48, h: 48, angle: 0 },
      });
    }
    if (spec.include_chain_boulder) {
      const ax = startX - 90;
      const ay = G - 410;
      chains.push({
        anchorX: ax,
        anchorY: ay,
        ropeLen: 105,
        payload: { mat: 'boulder', shape: 'circle', x: ax, y: ay + 105, radius: 25 },
      });
    }
    if (isSpace) {
      gravityWells.push({ x: 1030, y: 390, radius: 210, coreRadius: 36, strength: 0.0044 });
    }

    const birds = Array.isArray(spec.birds) && spec.birds.length >= 3
      ? spec.birds.filter((b) => Boolean(CFG.BIRDS[b])).slice(0, 6)
      : ['yellow', 'blue', 'black', 'green', 'terence'];

    return {
      id: 'ai_custom',
      isCustom: false,
      isAI: true,
      name: spec.name || 'Pháo Đài Antigravity AI',
      subtitle: spec.subtitle || 'Thiết kế bởi Google Antigravity Architect Agent',
      theme,
      gravityY: isSpace ? 0.58 : undefined,
      birds,
      stars: [22000, 38000, 56000],
      focusX: centerX,
      blocks,
      pigs,
      bumpers,
      fans,
      balloons,
      chains,
      banners,
      gravityWells,
    };
  }

  // =========================================================================
  // LIVE SHOUTCASTER (SDK OR INSTANT LOCAL QUIPS)
  // =========================================================================
  const LOCAL_LINES = {
    combo: [
      '🔥 CHUỖI COMBO HỦY DIỆT! Công trình heo xanh đang tan thành mây khói!',
      '⚡ Quá mãn nhãn! Gạch đá văng tứ tung không kịp trở tay!',
      '💥 Hiệu ứng domino đỉnh cao! Heo xanh hết đường chạy!',
    ],
    boss_rage: [
      '👑 CẢNH BÁO! Vua Heo nổi giận đỏ rực rồi — dứt điểm ngay thôi!',
      '😤 Vương miện rung bần bật! Vua Heo chỉ còn chưa tới nửa bình máu!',
    ],
    mighty_eagle: [
      '🦅 TRỜI ĐẤT TỐI SẦM! Đại Bàng Huyền Thoại đang lao xuống san phẳng tất cả!',
      '🌪️ Không còn gì để cứu! Một cú lao của Đại Bàng là sạch bóng quân thù!',
    ],
    miss: [
      '😏 Ôi bắn hụt rồi! Đám heo xanh đang cười nhếch mép trêu kìa — thử hỏi AI Chiến Thuật xem!',
      '🎯 Hơi lệch một chút xíu! Bấm "Phân tích bắn" để AI tính góc chuẩn từng độ nhé!',
    ],
    victory: [
      '🏆 CHIẾN THẮNG TUYỆT ĐỐI! Biệt đội chim làm chủ hoàn toàn bầu trời!',
    ],
  };

  function pickLocalLine(type) {
    const arr = LOCAL_LINES[type];
    if (!arr || arr.length === 0) return '';
    return arr[Math.floor(Math.random() * arr.length)];
  }

  return {
    checkBridgeHealth,

    isSDKConnected() {
      return sdkConnected;
    },

    getStatusText() {
      return sdkStatusText;
    },

    getLastPlan() {
      return lastPlan;
    },

    setShoutcasterEnabled(val) {
      shoutcasterEnabled = Boolean(val);
    },

    isShoutcasterEnabled() {
      return shoutcasterEnabled;
    },

    async analyzeBattlefield(snapshot) {
      if (sdkConnected) {
        try {
          const res = await fetch(`${bridgeUrl}/api/tactician`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(snapshot),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.plan && data.plan.angle_deg) {
              lastPlan = data.plan;
              return data;
            }
          }
        } catch (_) {}
      }
      const localResult = solveShotLocally(snapshot);
      lastPlan = localResult.plan;
      return localResult;
    },

    async generateFortressLevel(promptText) {
      const cleanPrompt = (promptText || '').trim() || 'Lâu đài đá băng 3 tầng có Vua Heo và 2 thùng TNT';
      if (sdkConnected) {
        try {
          const res = await fetch(`${bridgeUrl}/api/architect`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ prompt: cleanPrompt }),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.spec && data.spec.name) {
              return {
                source: 'antigravity-sdk',
                thoughts: data.thoughts || 'Google Antigravity SDK đã hoàn tất bản thiết kế chuẩn Pydantic schema.',
                spec: data.spec,
                levelDef: buildLevelFromSpec(data.spec),
              };
            }
          }
        } catch (_) {}
      }
      const localRes = parsePromptToSpecLocally(cleanPrompt);
      return {
        ...localRes,
        levelDef: buildLevelFromSpec(localRes.spec),
      };
    },

    async getCommentary(eventPayload) {
      if (!shoutcasterEnabled) return null;
      if (sdkConnected) {
        try {
          const res = await fetch(`${bridgeUrl}/api/commentary`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(eventPayload),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.line) return data.line;
          }
        } catch (_) {}
      }
      return pickLocalLine(eventPayload.type);
    },
  };
})();
