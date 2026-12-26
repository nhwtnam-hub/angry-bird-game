// Google Antigravity AI Co-Pilot (Grandmaster Physics-Aware Tactician, Fortress Architect & Shoutcaster)
// Connects to `server/antigravity_bridge.py` (Google Antigravity Python SDK) when running locally,
// and runs an exact OBB-collision ballistic & structural-collapse solver offline / on GitHub Pages.
window.AB = window.AB || {};

window.AB.Antigravity = (function () {
  const CFG = window.AB.CONFIG;
  const G = CFG.WORLD.GROUND_Y;

  const DEFAULT_BRIDGE_URL =
    window.location.port === '8787' ? window.location.origin : 'http://127.0.0.1:8787';

  let bridgeUrl = DEFAULT_BRIDGE_URL;
  let sdkConnected = false;
  let sdkStatusText = 'Local Grandmaster Engine (Offline / Không cần API key)';
  let lastPlan = null;
  let shoutcasterEnabled = true;

  // =========================================================================
  // BRIDGE HEALTH CHECK
  // =========================================================================
  async function checkBridgeHealth() {
    if (window.location.protocol === 'https:' && bridgeUrl.startsWith('http://')) {
      sdkConnected = false;
      sdkStatusText = 'Grandmaster Local Engine (GitHub Pages)';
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
          : `Bridge hoạt động · ${data.detail || 'Dùng Grandmaster Engine'}`;
        return { sdkConnected, sdkStatusText };
      }
    } catch (_) {}
    sdkConnected = false;
    sdkStatusText = 'Grandmaster Local Engine (Offline)';
    return { sdkConnected, sdkStatusText };
  }

  // =========================================================================
  // GEOMETRY & STRUCTURAL PHYSICS HELPERS
  // =========================================================================
  function distPointToSeg(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq < 0.0001) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  // Exact circle-vs-rotated-OBB collision check
  function circleHitsBlock(cx, cy, cr, bl) {
    if (bl.shape === 'circle' || bl.mat === 'boulder' || bl.mat === 'golden_egg') {
      const rr = (bl.radius || 22) + cr;
      const dx = cx - bl.x;
      const dy = cy - bl.y;
      return dx * dx + dy * dy <= rr * rr;
    }
    const dx = cx - bl.x;
    const dy = cy - bl.y;
    const cos = Math.cos(-(bl.angle || 0));
    const sin = Math.sin(-(bl.angle || 0));
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    const hw = bl.w * 0.5;
    const hh = bl.h * 0.5;
    const clampedX = Math.max(-hw, Math.min(hw, lx));
    const clampedY = Math.max(-hh, Math.min(hh, ly));
    const ddx = lx - clampedX;
    const ddy = ly - clampedY;
    return ddx * ddx + ddy * ddy <= cr * cr;
  }

  // Precompute structural collapse value of every block (load-bearing pillars carrying pigs/TNT score massive!)
  function computeStructuralValues(blocks, pigs) {
    const values = new Float32Array(blocks.length);
    for (let i = 0; i < blocks.length; i++) {
      const bl = blocks[i];
      if (bl.mat === 'tnt' || bl.mat === 'golden_egg') continue;
      let val = 18;
      const isPillar = bl.h > bl.w * 1.25;
      const isLower = bl.y > G - 180;
      if (isPillar) val += 36;
      if (isPillar && isLower) val += 42;

      // Count pigs and blocks supported above this block
      for (let p = 0; p < pigs.length; p++) {
        const pig = pigs[p];
        if (pig.y < bl.y + 10 && Math.abs(pig.x - bl.x) < 135) {
          val += pig.tier === 'king' ? 85 : pig.tier === 'medium' ? 52 : 42;
        }
      }
      for (let j = 0; j < blocks.length; j++) {
        if (i === j) continue;
        const other = blocks[j];
        if (other.y < bl.y - 10 && Math.abs(other.x - bl.x) < 120) {
          val += other.mat === 'tnt' ? 88 : 11;
        }
      }
      values[i] = val;
    }
    return values;
  }

  // Evaluate radial explosion damage value at (ex, ey) — includes chain-TNT!
  function evaluateBlastValue(ex, ey, radius, blocks, pigs, visitedTntSet = null) {
    let total = 0;
    const seenTnt = visitedTntSet || new Set();

    for (let i = 0; i < pigs.length; i++) {
      const p = pigs[i];
      const d = Math.hypot(p.x - ex, p.y - ey);
      if (d < radius) {
        const falloff = 1 - d / radius;
        const base = p.tier === 'king' ? 320 : p.tier === 'medium' ? 210 : 180;
        total += base * (0.45 + 0.85 * falloff);
      }
    }
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      const d = Math.hypot(b.x - ex, b.y - ey);
      if (d < radius) {
        const falloff = 1 - d / radius;
        if (b.mat === 'tnt' && !seenTnt.has(i)) {
          seenTnt.add(i);
          total += 220 + evaluateBlastValue(b.x, b.y, 215, blocks, pigs, seenTnt) * 0.85;
        } else if (b.mat === 'golden_egg') {
          total += 120;
        } else {
          total += 22 * falloff;
        }
      }
    }
    return total;
  }

  // Simulate vertical egg drop from (x, y) for White Matilda
  function simulateEggDrop(x, y, blocks, pigs, blastMult) {
    const eggR = 13;
    for (let ey = y + 18; ey < G - 4; ey += 12) {
      for (let i = 0; i < pigs.length; i++) {
        const p = pigs[i];
        if (Math.hypot(x - p.x, ey - p.y) <= p.radius + eggR) {
          return {
            hitX: x,
            hitY: ey,
            score: 140 + evaluateBlastValue(x, ey, 185 * blastMult, blocks, pigs),
            label: p.tier === 'king' ? 'Thả trứng nổ thẳng đầu Vua Heo' : 'Thả trứng nổ trực diện Heo',
          };
        }
      }
      for (let i = 0; i < blocks.length; i++) {
        const bl = blocks[i];
        if (circleHitsBlock(x, ey, eggR, bl)) {
          const bonus = bl.mat === 'tnt' ? 140 : 40;
          return {
            hitX: x,
            hitY: ey,
            score: bonus + evaluateBlastValue(x, ey, 185 * blastMult, blocks, pigs),
            label: bl.mat === 'tnt' ? 'Thả trứng kích nổ TNT' : 'Ném bom trứng phá nóc pháo đài',
          };
        }
      }
    }
    // Hit ground near fortress
    const groundBlast = evaluateBlastValue(x, G - 6, 185 * blastMult, blocks, pigs);
    if (groundBlast > 90) {
      return { hitX: x, hitY: G - 6, score: groundBlast, label: 'Thả trứng nổ sát chân pháo đài' };
    }
    return null;
  }

  // Score a single ray impact (used for main trajectory & Blue's 3-way split rays!)
  function scoreDirectHit(hitType, hitIdx, hitX, hitY, vx, vy, birdType, blocks, pigs, structVals, powerMult, blastMult) {
    const birdCfg = CFG.BIRDS[birdType] || CFG.BIRDS.red;
    const speed = Math.hypot(vx, vy);

    if (hitType === 'pig') {
      const p = pigs[hitIdx];
      const base = p.tier === 'king' ? 380 : p.tier === 'medium' ? 275 : 245;
      // Extra credit if Bomb explodes right on the pig!
      const blast = birdType === 'black' ? evaluateBlastValue(hitX, hitY, 235 * blastMult, blocks, pigs) * 0.9 : 0;
      return {
        score: base + 75 + blast, // +75 direct headshot crit bonus!
        label: p.tier === 'king' ? 'Bắn Chí Mạng Vua Heo' : 'Bắn Chí Mạng Heo Xanh',
      };
    }

    if (hitType === 'block') {
      const bl = blocks[hitIdx];
      if (bl.mat === 'tnt') {
        return {
          score: 260 + evaluateBlastValue(bl.x, bl.y, 215 * blastMult, blocks, pigs),
          label: 'Kích nổ trực tiếp Thùng TNT',
        };
      }
      if (bl.mat === 'golden_egg') {
        return { score: 170, label: 'Đập Trứng Vàng bí mật' };
      }

      const mult = (birdCfg.multipliers[bl.mat] || 1.0) * powerMult;
      const massRatio = birdType === 'terence' ? 1.85 : birdType === 'black' ? 1.4 : 1.0;
      const estDmg = Math.max(0, (speed - 1.5) * 10.5 * mult * massRatio);

      // Black Bomb LOVES lodging right against a stone wall near pigs/TNT and detonating!
      if (birdType === 'black') {
        const blastVal = evaluateBlastValue(hitX, hitY, 235 * blastMult, blocks, pigs);
        return {
          score: blastVal * 1.05 + structVals[hitIdx] * 0.65,
          label: `Kích nổ Chim Bom phá tường ${CFG.MATERIALS[bl.mat]?.label || ''}`,
        };
      }

      // Check whether this bird can actually shatter this block!
      const breakRatio = estDmg / Math.max(1, bl.hp);
      if (breakRatio < 0.42) {
        // Weak bounce off tough stone/wood -> strongly penalize so AI looks for a smarter path!
        return {
          score: -120 + structVals[hitIdx] * 0.12,
          label: `Đập tường ${CFG.MATERIALS[bl.mat]?.label || ''}`,
        };
      }

      // Clean smash! Compute structural collapse score + penetration bonus behind the broken block!
      let score = structVals[hitIdx] * Math.min(1.45, 0.72 + breakRatio * 0.45);
      // Species mastery synergy bonus
      if ((birdType === 'blue' && bl.mat === 'ice') || (birdType === 'yellow' && bl.mat === 'wood') || (birdType === 'terence' && bl.mat === 'stone')) {
        score += 75;
      }

      // Look 115px deeper along velocity vector for secondary hits right behind this wall!
      const nx = vx / Math.max(0.1, speed);
      const ny = vy / Math.max(0.1, speed);
      for (let d = 28; d <= 120; d += 22) {
        const px = hitX + nx * d;
        const py = hitY + ny * d;
        for (let p = 0; p < pigs.length; p++) {
          if (Math.hypot(px - pigs[p].x, py - pigs[p].y) < pigs[p].radius + 26) {
            score += pigs[p].tier === 'king' ? 190 : 140;
          }
        }
        for (let b = 0; b < blocks.length; b++) {
          if (b !== hitIdx && blocks[b].mat === 'tnt' && Math.hypot(px - blocks[b].x, py - blocks[b].y) < 42) {
            score += 240 + evaluateBlastValue(blocks[b].x, blocks[b].y, 215 * blastMult, blocks, pigs) * 0.75;
          }
        }
      }

      const matLabel = CFG.MATERIALS[bl.mat]?.label || bl.mat;
      return {
        score,
        label: bl.h > bl.w * 1.25 ? `Phá trụ ${matLabel} đánh sập tháp` : `Xuyên thủng lớp ${matLabel}`,
      };
    }

    return { score: -200, label: 'Trượt mục tiêu' };
  }

  // Full collision-aware physics trajectory simulator for one (birdType, angleDeg, powerPct)
  function evaluateCandidateShot(snap, birdType, angleDeg, powerPct, structVals, recordDots = false) {
    const sling = snap.sling || { x: 300, y: 660, maxPull: 128, launchPower: 0.215 };
    const dt = CFG.WORLD.FIXED_DT;
    const ay = (snap.gravityY || CFG.WORLD.GRAVITY_Y) * 0.001 * dt * dt;
    const frictionAir = 0.005;
    const birdCfg = CFG.BIRDS[birdType] || CFG.BIRDS.red;
    const r = birdCfg.radius;
    const blocks = snap.blocks || [];
    const pigs = snap.pigs || [];
    const balloons = snap.balloons || [];
    const chains = snap.chains || [];
    const bumpers = snap.bumpers || [];
    const fans = snap.fans || [];
    const wells = snap.gravityWells || [];
    const upg = snap.upgrades || {};
    const powerMult = 1 + (upg.power || 0) * CFG.UPGRADES.power.perLevelBonus;
    const blastMult = 1 + (upg.blast || 0) * CFG.UPGRADES.blast.perLevelBonus;

    const rad = (angleDeg * Math.PI) / 180;
    const pull = sling.maxPull * (powerPct / 100);
    let x = sling.x - Math.cos(rad) * pull;
    let y = Math.min(G - r - 6, sling.y + Math.sin(rad) * pull);
    let vx = (sling.x - x) * sling.launchPower;
    let vy = (sling.y - y) * sling.launchPower;

    const dots = recordDots ? [{ x, y }] : null;
    let bestScore = -999;
    let bestPlan = null;
    let bouncedOffSpring = false;

    // For Yellow Dash or Hal Boomerang we can also test an ability branch along this flight
    let bestEggResult = null;
    let bestDashResult = null;
    let dashEvaluated = false;

    for (let step = 1; step <= 235; step++) {
      vx *= 1 - frictionAir;
      vy = vy * (1 - frictionAir) + ay;

      // Wind fans
      for (let f = 0; f < fans.length; f++) {
        const fn = fans[f];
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

      // Space Gravity Wells
      for (let w = 0; w < wells.length; w++) {
        const gw = wells[w];
        const dx = gw.x - x;
        const dy = gw.y - y;
        const dist = Math.hypot(dx, dy);
        if (dist < gw.radius && dist > gw.coreRadius) {
          const pullAcc = gw.strength * (1 - dist / gw.radius) * (dt * dt) * 0.45;
          vx += (dx / dist) * pullAcc;
          vy += (dy / dist) * pullAcc;
        } else if (dist <= gw.coreRadius + r) {
          // Hit solid planet core!
          return bestPlan || { score: -250 };
        }
      }

      x += vx;
      y += vy;
      if (recordDots && step % 3 === 0) dots.push({ x, y });
      if (y > G - r || x > CFG.WORLD.WIDTH + 40 || x < 40) break;

      // 1. Check Spring Bumper bounce (lets AI discover insane trick bank shots!)
      if (!bouncedOffSpring && bumpers.length > 0) {
        let hitBp = null;
        for (let b = 0; b < bumpers.length; b++) {
          const bp = bumpers[b];
          if (circleHitsBlock(x, y, r, { x: bp.x, y: bp.y, w: bp.w, h: bp.h, angle: bp.angle })) {
            hitBp = bp;
            break;
          }
        }
        if (hitBp) {
          bouncedOffSpring = true;
          const nx = Math.sin(hitBp.angle || 0);
          const ny = -Math.cos(hitBp.angle || 0);
          const curSpd = Math.hypot(vx, vy);
          const launchSpd = Math.max(CFG.MATERIALS.bumper.bounceSpeed, curSpd * 1.15);
          vx = nx * launchSpd + vx * 0.28;
          vy = ny * launchSpd;
          y -= 10;
          continue;
        }
      }

      // 2. Check Balloon TNT Pop!
      for (let b = 0; b < balloons.length; b++) {
        const bl = balloons[b];
        if (Math.hypot(x - bl.x, y - bl.y) <= (bl.radius || 22) + r + 4) {
          // Evaluate TNT falling directly beneath the popped balloon!
          const dropBlast = evaluateBlastValue(bl.x, G - 50, 215 * blastMult, blocks, pigs);
          const sc = 285 + dropBlast * 0.8 + (bouncedOffSpring ? 60 : 0);
          if (sc > bestScore) {
            bestScore = sc;
            bestPlan = {
              score: sc,
              birdType,
              angleDeg,
              powerPct,
              targetLabel: 'Bắn nổ Bong bóng thả TNT',
              abilityMode: 'none',
              abilityDelayMs: 0,
              previewDots: dots,
            };
          }
          return bestPlan;
        }
      }

      // 3. Check Cuttable Chain slice!
      for (let c = 0; c < chains.length; c++) {
        const ch = chains[c];
        if (distPointToSeg(x, y, ch.anchorX, ch.anchorY, ch.endX, ch.endY) <= r + 7) {
          const dropBlast = evaluateBlastValue(ch.endX, G - 45, 195 * blastMult, blocks, pigs);
          const sc = 275 + dropBlast * 0.9;
          if (sc > bestScore) {
            bestScore = sc;
            bestPlan = {
              score: sc,
              birdType,
              angleDeg,
              powerPct,
              targetLabel: 'Cắt đứt dây xích thả đá lăn',
              abilityMode: 'none',
              abilityDelayMs: 0,
              previewDots: dots,
            };
          }
          return bestPlan;
        }
      }

      // 4. White Matilda aerial egg-drop evaluation while flying unobstructed over fortress!
      if (birdType === 'white' && x > 920 && step % 3 === 0) {
        const eggHit = simulateEggDrop(x, y, blocks, pigs, blastMult);
        if (eggHit && (!bestEggResult || eggHit.score > bestEggResult.score)) {
          bestEggResult = {
            ...eggHit,
            triggerX: x,
            triggerY: y,
            delayMs: Math.round(step * dt),
            dotsAtDrop: dots ? dots.slice() : null,
          };
        }
      }

      // 5. Yellow Chuck mid-air laser-dash evaluation when approaching fortress!
      if (birdType === 'yellow' && !dashEvaluated && x > 740 && x < 1120 && vy > -2 && vy < 7) {
        dashEvaluated = true;
        const spd = Math.hypot(vx, vy);
        const ang = Math.atan2(vy, vx);
        const dashSpd = Math.max(birdCfg.dashMinSpeed, spd * birdCfg.dashMultiplier);
        let dx = x;
        let dy = y;
        let dvx = Math.cos(ang) * dashSpd;
        let dvy = Math.sin(ang) * dashSpd;
        const dashDots = recordDots ? dots.slice() : null;
        for (let ds = 1; ds <= 65; ds++) {
          dvx *= 1 - frictionAir;
          dvy = dvy * (1 - frictionAir) + ay;
          dx += dvx;
          dy += dvy;
          if (dashDots && ds % 2 === 0) dashDots.push({ x: dx, y: dy });
          if (dy > G - r || dx > CFG.WORLD.WIDTH) break;
          let hitKind = null;
          let hitIdx = -1;
          for (let p = 0; p < pigs.length; p++) {
            if (Math.hypot(dx - pigs[p].x, dy - pigs[p].y) <= pigs[p].radius + r) {
              hitKind = 'pig';
              hitIdx = p;
              break;
            }
          }
          if (!hitKind) {
            for (let b = 0; b < blocks.length; b++) {
              if (circleHitsBlock(dx, dy, r, blocks[b])) {
                hitKind = 'block';
                hitIdx = b;
                break;
              }
            }
          }
          if (hitKind) {
            const res = scoreDirectHit(hitKind, hitIdx, dx, dy, dvx, dvy, 'yellow', blocks, pigs, structVals, powerMult, blastMult);
            if (!bestDashResult || res.score + 45 > bestDashResult.score) {
              bestDashResult = {
                score: res.score + 45,
                birdType: 'yellow',
                angleDeg,
                powerPct,
                targetLabel: `Tăng tốc Chim Vàng · ${res.label}`,
                abilityMode: 'x_reach',
                abilityTriggerX: Math.round(x),
                abilityDelayMs: Math.round(step * dt),
                previewDots: dashDots,
              };
            }
            break;
          }
        }
      }

      // 6. Check direct collision with Pigs first
      let hitPigIdx = -1;
      for (let p = 0; p < pigs.length; p++) {
        if (Math.hypot(x - pigs[p].x, y - pigs[p].y) <= pigs[p].radius + r) {
          hitPigIdx = p;
          break;
        }
      }
      if (hitPigIdx !== -1) {
        const res = scoreDirectHit('pig', hitPigIdx, x, y, vx, vy, birdType, blocks, pigs, structVals, powerMult, blastMult);
        const totalSc = res.score + (bouncedOffSpring ? 75 : 0);
        if (totalSc > bestScore) {
          bestScore = totalSc;
          bestPlan = {
            score: totalSc,
            birdType,
            angleDeg,
            powerPct,
            targetLabel: bouncedOffSpring ? `Bật lò xo · ${res.label}` : res.label,
            abilityMode: birdType === 'black' ? 'near_target' : birdType === 'blue' ? 'x_reach' : 'none',
            abilityTriggerX: birdType === 'blue' ? Math.max(sling.x + 180, Math.round(x - 165)) : 0,
            abilityTargetX: Math.round(x),
            abilityTargetY: Math.round(y),
            abilityDelayMs: birdType === 'black' ? Math.round(step * dt) : 0,
            previewDots: dots,
          };
        }
        break;
      }

      // 7. Check direct collision with Blocks (walls, pillars, TNT, Golden Egg)
      let hitBlockIdx = -1;
      for (let b = 0; b < blocks.length; b++) {
        if (circleHitsBlock(x, y, r, blocks[b])) {
          hitBlockIdx = b;
          break;
        }
      }
      if (hitBlockIdx !== -1) {
        const res = scoreDirectHit('block', hitBlockIdx, x, y, vx, vy, birdType, blocks, pigs, structVals, powerMult, blastMult);
        const bl = blocks[hitBlockIdx];
        // Blue Trio splits right before Ice / multi-block targets to shotgun-blast 3 paths!
        let extraBlue = 0;
        let abilityMode = 'none';
        let triggerX = 0;
        let delayMs = 0;
        if (birdType === 'blue' && (bl.mat === 'ice' || bl.mat === 'tnt')) {
          extraBlue = 70;
          abilityMode = 'x_reach';
          triggerX = Math.max(sling.x + 180, Math.round(x - 170));
        } else if (birdType === 'black') {
          abilityMode = 'near_target';
          delayMs = Math.round(step * dt) + 80;
        } else if (birdType === 'terence' && res.score > 80) {
          abilityMode = 'near_target';
          delayMs = Math.round(step * dt);
        }

        const totalSc = res.score + extraBlue + (bouncedOffSpring ? 55 : 0);
        if (totalSc > bestScore) {
          bestScore = totalSc;
          bestPlan = {
            score: totalSc,
            birdType,
            angleDeg,
            powerPct,
            targetLabel: bouncedOffSpring ? `Bật lò xo · ${res.label}` : res.label,
            abilityMode,
            abilityTriggerX: triggerX,
            abilityTargetX: Math.round(x),
            abilityTargetY: Math.round(y),
            abilityDelayMs: delayMs,
            previewDots: dots,
          };
        }
        break;
      }
    }

    // Compare aerial Matilda egg-drop vs direct impact
    if (bestEggResult && bestEggResult.score > bestScore) {
      let eggDots = bestEggResult.dotsAtDrop;
      if (eggDots) {
        for (let ey = bestEggResult.triggerY + 24; ey <= bestEggResult.hitY; ey += 26) {
          eggDots.push({ x: bestEggResult.triggerX, y: ey });
        }
      }
      bestScore = bestEggResult.score;
      bestPlan = {
        score: bestEggResult.score,
        birdType: 'white',
        angleDeg,
        powerPct,
        targetLabel: bestEggResult.label,
        abilityMode: 'x_reach',
        abilityTriggerX: Math.round(bestEggResult.triggerX),
        abilityDelayMs: bestEggResult.delayMs,
        previewDots: eggDots,
      };
    }

    // Compare Yellow Turbo Dash vs normal arc
    if (bestDashResult && bestDashResult.score > bestScore) {
      bestScore = bestDashResult.score;
      bestPlan = bestDashResult;
    }

    return bestPlan || { score: -999 };
  }

  // Grandmaster Multi-Bird Two-Pass Ballistic & Structural Optimizer
  function solveShotLocally(snap) {
    const blocks = snap.blocks || [];
    const pigs = snap.pigs || [];
    if (pigs.length === 0) {
      return {
        source: 'grandmaster-engine',
        thoughts: '• Không còn heo xanh trên chiến trường!',
        plan: {
          recommended_bird: snap.loadedBird || 'red',
          target_label: 'Hoàn tất',
          angle_deg: 38,
          power_pct: 80,
          ability_mode: 'none',
          ability_delay_ms: 0,
          recommended_spell: 'none',
          reasoning_vi: 'Mục tiêu đã được dọn sạch!',
        },
      };
    }

    const structVals = computeStructuralValues(blocks, pigs);

    // Evaluate BOTH the currently loaded bird AND every distinct bird waiting in the queue!
    const availableSpecies = [];
    if (snap.loadedBird) availableSpecies.push(snap.loadedBird);
    for (let i = 0; i < (snap.birdQueue || []).length; i++) {
      const sp = snap.birdQueue[i];
      if (!availableSpecies.includes(sp)) availableSpecies.push(sp);
    }

    let globalBest = null;

    // PASS 1: Coarse sweep across all available bird species (2.5° × 5% grid)
    for (let s = 0; s < availableSpecies.length; s++) {
      const birdType = availableSpecies[s];
      // Tiny preference (+12) for already-loaded bird if tied, otherwise happily swaps to better species!
      const loadedBonus = birdType === snap.loadedBird ? 12 : 0;

      for (let angleDeg = 10; angleDeg <= 72; angleDeg += 2.5) {
        for (let powerPct = 48; powerPct <= 100; powerPct += 5) {
          const res = evaluateCandidateShot(snap, birdType, angleDeg, powerPct, structVals, false);
          if (res.score + loadedBonus > (globalBest ? globalBest.rankScore : -9999)) {
            globalBest = { ...res, rankScore: res.score + loadedBonus };
          }
        }
      }
    }

    // PASS 2: Pinpoint fine-grid sniper refinement around the winning shot (±2.5° step 0.5°, ±4% step 1%)
    if (globalBest && globalBest.birdType) {
      const baseA = globalBest.angleDeg;
      const baseP = globalBest.powerPct;
      const bestBird = globalBest.birdType;
      const loadedBonus = bestBird === snap.loadedBird ? 12 : 0;

      for (let da = -2.5; da <= 2.5; da += 0.5) {
        const a = Math.max(8, Math.min(76, baseA + da));
        for (let dp = -4; dp <= 4; dp += 1) {
          const p = Math.max(42, Math.min(100, baseP + dp));
          const res = evaluateCandidateShot(snap, bestBird, a, p, structVals, false);
          if (res.score + loadedBonus > globalBest.rankScore) {
            globalBest = { ...res, rankScore: res.score + loadedBonus };
          }
        }
      }

      // Record exact preview trajectory dots for the winning refined shot
      const finalWithDots = evaluateCandidateShot(
        snap,
        globalBest.birdType,
        globalBest.angleDeg,
        globalBest.powerPct,
        structVals,
        true
      );
      if (finalWithDots && finalWithDots.previewDots) {
        globalBest.previewDots = finalWithDots.previewDots;
      }
    }

    if (!globalBest || globalBest.score < -500) {
      globalBest = {
        birdType: snap.loadedBird || 'red',
        angleDeg: 40,
        powerPct: 92,
        targetLabel: 'Công phá pháo đài',
        abilityMode: 'none',
        abilityDelayMs: 0,
        score: 0,
      };
    }

    const chosenName = CFG.BIRDS[globalBest.birdType]?.viName || globalBest.birdType;
    const swapped = globalBest.birdType !== snap.loadedBird;
    const thoughts = [
      `• [Phân tích kết cấu] Quét ${blocks.length} khối vật lý & ${pigs.length} heo (xác định trụ chịu lực, đường ngắm thông thoáng & bán kính nổ).`,
      swapped
        ? `• [Đổi chim thông minh] Chuyển sang ${chosenName} trong hàng đợi vì khắc hệ mục tiêu tốt hơn!`
        : `• [Chọn chim] Dùng ${chosenName} tối ưu sát thương cho cú bắn này.`,
      `• [Mô phỏng OBB 2 vòng] Khóa mục tiêu "${globalBest.targetLabel}" → Góc ${globalBest.angleDeg.toFixed(1)}°, Lực ${Math.round(globalBest.powerPct)}% (Điểm kỳ vọng: ${Math.round(globalBest.score)}).`,
    ].join('\n');

    return {
      source: 'grandmaster-engine',
      thoughts,
      plan: {
        recommended_bird: globalBest.birdType,
        target_label: globalBest.targetLabel,
        angle_deg: Number(globalBest.angleDeg.toFixed(1)),
        power_pct: Math.round(globalBest.powerPct),
        ability_mode: globalBest.abilityMode || 'none',
        ability_delay_ms: globalBest.abilityDelayMs || 0,
        ability_trigger_x: globalBest.abilityTriggerX || 0,
        ability_target_x: globalBest.abilityTargetX || 0,
        ability_target_y: globalBest.abilityTargetY || 0,
        preview_dots: globalBest.previewDots || null,
        recommended_spell: 'none',
        reasoning_vi: `${swapped ? `Đổi sang ${chosenName}, ` : ''}${globalBest.targetLabel} ở góc ${globalBest.angleDeg.toFixed(1)}° · lực ${Math.round(globalBest.powerPct)}%.`,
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
      source: 'grandmaster-engine',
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

    if (floors >= 3) {
      const f3H = 92;
      blocks.push(mkBlock(upperMat, centerX - 66, topY, 20, f3H));
      blocks.push(mkBlock(upperMat, centerX + 66, topY, 20, f3H));
      blocks.push(mkBlock(baseMat, centerX, topY + f3H, 166, 20));
      pigs.push(mkPig(spec.include_king_pig ? 'king' : 'medium', centerX, topY));
      topY += f3H + 20;
    }

    if (pigs.length === 0) pigs.push(mkPig('small', centerX, 0));

    if (spec.include_golden_egg) {
      blocks.push({ mat: 'golden_egg', shape: 'circle', x: centerX, y: G - topY - 16, radius: 16 });
    }
    banners.push({ x: centerX + 46, y: G - topY, color: isSpace ? '#6366F1' : '#DC2626' });

    if (spec.include_bumper) bumpers.push({ x: 950, y: G - 10, w: 84, h: 20, angle: -0.22 });
    if (spec.include_fan) fans.push({ x: 970, y: G - 18, dirX: 0.24, dirY: -0.97, range: 430, width: 114, force: 0.0052 });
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
  // LIVE SHOUTCASTER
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
      '😏 Ôi bắn hụt rồi! Đám heo xanh đang cười nhếch mép trêu kìa!',
      '🎯 Hơi lệch một chút xíu! Bấm "Phân tích góc" để AI tính chuẩn từng độ nhé!',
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
      // Always compute the physics-verified Grandmaster solution so even live LLM responses stay grounded!
      const localResult = solveShotLocally(snapshot);

      if (sdkConnected) {
        try {
          const enriched = { ...snapshot, physicsBestCandidate: localResult.plan };
          const res = await fetch(`${bridgeUrl}/api/tactician`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(enriched),
          });
          if (res.ok) {
            const data = await res.json();
            if (data.plan && data.plan.angle_deg) {
              // Keep exact physics preview dots & precision trigger fields merged cleanly
              data.plan = { ...localResult.plan, ...data.plan };
              lastPlan = data.plan;
              return data;
            }
          }
        } catch (_) {}
      }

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
