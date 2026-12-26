// Hand-crafted 2D Canvas renderer for Angry Birds
window.AB = window.AB || {};

window.AB.Renderer = (function () {
  const CFG = window.AB.CONFIG;
  const PAL = CFG.PALETTE;
  const WORLD = CFG.WORLD;
  const SLING = CFG.SLINGSHOT;

  // Deterministic cloud & scenery layouts so nothing flickers
  const clouds = [
    { x: 180, y: 150, scale: 1.05, speed: 6 },
    { x: 640, y: 110, scale: 0.85, speed: 4.5 },
    { x: 1120, y: 165, scale: 1.2, speed: 5.5 },
    { x: 1660, y: 120, scale: 0.95, speed: 4 },
    { x: 2050, y: 180, scale: 0.8, speed: 6.5 },
  ];

  const grassTufts = [];
  for (let x = -300; x < WORLD.WIDTH + 500; x += 48) {
    const h = 7 + ((x * 37) & 7);
    grassTufts.push({ x, h, lean: ((x * 13) % 5) - 2 });
  }

  const pebbles = [];
  for (let x = -250; x < WORLD.WIDTH + 450; x += 72) {
    pebbles.push({
      x: x + ((x * 19) % 28),
      y: WORLD.GROUND_Y + 34 + ((x * 29) % 52),
      rx: 6 + ((x * 11) % 8),
      ry: 3.5 + ((x * 7) % 4),
    });
  }

  // Subtle background ambient stars (night theme), flying bird flock, and drifting leaves/fireflies
  const skyStars = [];
  for (let i = 0; i < 42; i++) {
    skyStars.push({
      x: ((i * 197 + 43) % 1000) / 1000,
      y: ((i * 131 + 19) % 480) / 1000,
      r: 1 + (i % 3) * 0.55,
      phase: i * 1.37,
    });
  }

  const ambientFlock = [
    { x: 120, y: 125, speed: 24, phase: 0, size: 6.5 },
    { x: 148, y: 138, speed: 24, phase: 0.7, size: 5.5 },
    { x: 174, y: 122, speed: 24, phase: 1.4, size: 5.8 },
    { x: 1080, y: 185, speed: 19, phase: 2.1, size: 5.0 },
    { x: 1106, y: 196, speed: 19, phase: 2.9, size: 4.6 },
  ];

  const ambientMotes = [];
  for (let i = 0; i < 18; i++) {
    ambientMotes.push({
      x: (i * 157 + 60) % (WORLD.WIDTH + 200),
      y: 260 + ((i * 93) % 490),
      speedX: 12 + (i % 5) * 4,
      speedY: 9 + (i % 4) * 3,
      phase: i * 1.13,
      size: 3.5 + (i % 3) * 1.4,
      colorIdx: i,
    });
  }

  function roundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  // Cached gradients & viewport culling bounds (Pass 1 Performance Optimization)
  let cachedSkyKey = '';
  let cachedSkyGrad = null;
  let cachedSoilGrad = null;
  let cullLeft = -400;
  let cullRight = WORLD.WIDTH + 400;

  function drawSkyAndParallax(ctx, viewW, viewH, cam, timeSec, themeName) {
    const theme = CFG.THEMES[themeName] || CFG.THEMES.morning;

    // 1. Cached Storybook sky gradient (avoids creating linear gradients 60x/sec)
    const skyKey = `${themeName}_${Math.round(viewH)}`;
    if (skyKey !== cachedSkyKey || !cachedSkyGrad) {
      cachedSkyKey = skyKey;
      cachedSkyGrad = ctx.createLinearGradient(0, 0, 0, viewH);
      cachedSkyGrad.addColorStop(0, theme.skyTop);
      cachedSkyGrad.addColorStop(0.58, theme.skyMid);
      cachedSkyGrad.addColorStop(1, theme.skyHorizon);
    }
    ctx.fillStyle = cachedSkyGrad;
    ctx.fillRect(0, 0, viewW, viewH);

    // Space cosmic nebula glow clouds & periodic shooting stars!
    if (theme.celestialType === 'planet') {
      ctx.save();
      const neb1 = ctx.createRadialGradient(viewW * 0.25, viewH * 0.32, 20, viewW * 0.25, viewH * 0.32, viewW * 0.34);
      neb1.addColorStop(0, 'rgba(139, 92, 246, 0.22)');
      neb1.addColorStop(0.5, 'rgba(56, 189, 248, 0.1)');
      neb1.addColorStop(1, 'rgba(11, 16, 38, 0)');
      ctx.fillStyle = neb1;
      ctx.fillRect(0, 0, viewW, viewH);

      const neb2 = ctx.createRadialGradient(viewW * 0.7, viewH * 0.55, 20, viewW * 0.7, viewH * 0.55, viewW * 0.32);
      neb2.addColorStop(0, 'rgba(236, 72, 153, 0.14)');
      neb2.addColorStop(0.55, 'rgba(99, 102, 241, 0.08)');
      neb2.addColorStop(1, 'rgba(11, 16, 38, 0)');
      ctx.fillStyle = neb2;
      ctx.fillRect(0, 0, viewW, viewH);

      // Periodic graceful shooting star streak across cosmic sky
      const meteorCycle = timeSec % 4.5;
      if (meteorCycle < 0.75) {
        const mp = meteorCycle / 0.75;
        const mx = viewW * (0.18 + mp * 0.42);
        const my = viewH * (0.1 + mp * 0.24);
        const mGrad = ctx.createLinearGradient(mx, my, mx - 90, my - 46);
        mGrad.addColorStop(0, `rgba(255, 255, 255, ${(1 - mp) * 0.9})`);
        mGrad.addColorStop(1, 'rgba(147, 197, 253, 0)');
        ctx.strokeStyle = mGrad;
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx - 90, my - 46);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Night Aurora Borealis ribbons
    if (theme.celestialType === 'moon') {
      ctx.save();
      for (let r = 0; r < 2; r++) {
        ctx.beginPath();
        const baseY = viewH * (0.2 + r * 0.09);
        ctx.moveTo(0, baseY);
        for (let sx = 0; sx <= viewW; sx += 48) {
          const wy = baseY + Math.sin(sx * 0.005 + timeSec * (0.6 + r * 0.2) + r * 2) * 26;
          ctx.lineTo(sx, wy);
        }
        ctx.lineTo(viewW, baseY + 65);
        ctx.lineTo(0, baseY + 65);
        ctx.closePath();
        const aGrad = ctx.createLinearGradient(0, baseY - 20, 0, baseY + 65);
        aGrad.addColorStop(0, 'rgba(52, 211, 153, 0)');
        aGrad.addColorStop(0.45, r === 0 ? 'rgba(52, 211, 153, 0.14)' : 'rgba(56, 189, 248, 0.11)');
        aGrad.addColorStop(1, 'rgba(52, 211, 153, 0)');
        ctx.fillStyle = aGrad;
        ctx.fill();
      }
      ctx.restore();
    }

    // Night & Space twinkling stars
    if (theme.celestialType === 'moon' || theme.celestialType === 'planet') {
      ctx.save();
      const isSpace = theme.celestialType === 'planet';
      for (let i = 0; i < skyStars.length; i++) {
        const st = skyStars[i];
        const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(timeSec * 2.1 + st.phase));
        ctx.globalAlpha = tw * (isSpace ? 0.95 : 0.85);
        ctx.fillStyle = isSpace && i % 4 === 0 ? '#93C5FD' : isSpace && i % 5 === 0 ? '#FDE68A' : '#F8FAFC';
        ctx.beginPath();
        ctx.arc(st.x * viewW, st.y * viewH * (isSpace ? 1.55 : 1), st.r * (isSpace ? 1.25 : 1), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Sun, Crescent Moon, or Ringed Cosmic Planet in upper-right sky
    const celX = viewW * 0.82 - cam.x * 0.03;
    const celY = viewH * theme.celestialYRatio;

    // Gentle rotating sunlit god-rays for morning & sunset themes!
    if (theme.celestialType === 'sun') {
      ctx.save();
      ctx.translate(celX, celY);
      ctx.rotate(timeSec * 0.035);
      for (let r = 0; r < 8; r++) {
        ctx.rotate(Math.PI / 4);
        const rayGrad = ctx.createLinearGradient(0, 0, 340, 0);
        rayGrad.addColorStop(0, 'rgba(255, 248, 220, 0.18)');
        rayGrad.addColorStop(1, 'rgba(255, 248, 220, 0)');
        ctx.fillStyle = rayGrad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(340, -28);
        ctx.lineTo(340, 28);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    const halo = ctx.createRadialGradient(celX, celY, 16, celX, celY, 144);
    halo.addColorStop(0, theme.celestialType === 'moon' ? 'rgba(241, 245, 249, 0.34)' : theme.celestialCore);
    halo.addColorStop(0.32, theme.celestialHalo);
    halo.addColorStop(1, 'rgba(255, 243, 196, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(celX, celY, 144, 0, Math.PI * 2);
    ctx.fill();

    if (theme.celestialType === 'moon') {
      // True geometric glowing crescent moon (no opaque dark cover circle!)
      ctx.save();
      ctx.translate(celX, celY);
      ctx.rotate(-0.32);
      const r = 27;
      const moonGrad = ctx.createLinearGradient(-r, -r, r, r);
      moonGrad.addColorStop(0, '#FFFDF2');
      moonGrad.addColorStop(0.65, '#F1F5F9');
      moonGrad.addColorStop(1, '#CBD5E1');
      ctx.fillStyle = moonGrad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0.25 * Math.PI, 1.75 * Math.PI, false);
      ctx.quadraticCurveTo(-r * 0.25, 0, Math.cos(0.25 * Math.PI) * r, Math.sin(0.25 * Math.PI) * r);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (theme.celestialType === 'planet') {
      // Stylized ringed gas planet (Angry Birds Space aesthetic!)
      ctx.save();
      ctx.translate(celX, celY);
      ctx.rotate(-0.24);
      // Back ring half
      ctx.strokeStyle = 'rgba(199, 210, 254, 0.55)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.ellipse(0, 0, 56, 14, 0, Math.PI, Math.PI * 2);
      ctx.stroke();

      // Planet sphere
      const pGrad = ctx.createRadialGradient(-10, -10, 4, 0, 0, 30);
      pGrad.addColorStop(0, '#FDE68A');
      pGrad.addColorStop(0.6, '#818CF8');
      pGrad.addColorStop(1, '#312E81');
      ctx.fillStyle = pGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.fill();

      // Front ring half
      ctx.strokeStyle = 'rgba(224, 231, 255, 0.8)';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 56, 14, 0, 0, Math.PI);
      ctx.stroke();
      ctx.restore();
    }

    // 2. Soft drifting clouds (0.14x parallax)
    const span = WORLD.WIDTH + 600;
    for (let i = 0; i < clouds.length; i++) {
      const c = clouds[i];
      const cx = (((c.x + timeSec * c.speed - cam.x * 0.14) % span) + span) % span - 200;
      const cy = c.y * (viewH / 860);
      drawCloud(ctx, cx, cy, c.scale * (0.75 + cam.zoom * 0.25), theme);
    }

    // 2.5 Distant ambient bird flock gliding across sky (skip in Space!)
    if (theme.celestialType !== 'planet') {
      ctx.save();
      ctx.strokeStyle = theme.celestialType === 'moon' ? 'rgba(226, 232, 240, 0.45)' : 'rgba(42, 58, 72, 0.42)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      const flockSpan = viewW + 400;
      for (let i = 0; i < ambientFlock.length; i++) {
        const fb = ambientFlock[i];
        const fx = (((fb.x + timeSec * fb.speed - cam.x * 0.12) % flockSpan) + flockSpan) % flockSpan - 160;
        const fy = fb.y * (viewH / 860) + Math.sin(timeSec * 1.8 + fb.phase) * 5;
        const flap = Math.sin(timeSec * 7.5 + fb.phase) * fb.size * 0.55;
        ctx.beginPath();
        ctx.moveTo(fx - fb.size, fy - flap);
        ctx.quadraticCurveTo(fx - fb.size * 0.45, fy - fb.size * 0.4, fx, fy);
        ctx.quadraticCurveTo(fx + fb.size * 0.45, fy - fb.size * 0.4, fx + fb.size, fy - flap);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 3. Distant alpine snow-capped mountain range + layered parallax hills + storybook silhouettes!
    const groundScreenY = (WORLD.GROUND_Y - cam.y) * cam.zoom + viewH / 2;
    drawMountainRange(ctx, viewW, viewH, groundScreenY + 8, cam.x * 0.09, cam.zoom, themeName);
    drawHillLayer(ctx, viewW, viewH, groundScreenY + 12, cam.x * 0.18, 125 * cam.zoom, 0.0024, theme.hillFar, 0.7);
    drawHillLayer(ctx, viewW, viewH, groundScreenY + 20, cam.x * 0.36, 86 * cam.zoom, 0.0038, theme.hillMid, 2.2);
    if (theme.celestialType !== 'planet') {
      drawScenerySilhouettes(ctx, viewW, groundScreenY + 20, cam.x * 0.36, cam.zoom, theme.hillMid, timeSec);
    }
    drawHillLayer(ctx, viewW, viewH, groundScreenY + 26, cam.x * 0.58, 48 * cam.zoom, 0.0052, theme.hillNear, 4.1);
  }

  function drawMountainRange(ctx, viewW, viewH, baseY, offset, zoom, themeName) {
    // Organic painted storybook alpine ridge (curved silhouettes + sunlit/shaded facets, zero stiff triangles!)
    const peaks = [
      { x: 110, w: 360, h: 195 },
      { x: 430, w: 430, h: 255 },
      { x: 800, w: 390, h: 205 },
      { x: 1160, w: 460, h: 270 },
      { x: 1550, w: 410, h: 225 },
      { x: 1910, w: 440, h: 245 },
    ];
    const litColor =
      themeName === 'space'
        ? '#2B3569'
        : themeName === 'night'
        ? '#314961'
        : themeName === 'sunset'
        ? '#A67B84'
        : '#9CC6CA';
    const shadeColor =
      themeName === 'space'
        ? '#1C234B'
        : themeName === 'night'
        ? '#223549'
        : themeName === 'sunset'
        ? '#7D5C6B'
        : '#7CA8B0';
    const snowColor =
      themeName === 'space'
        ? 'rgba(199, 210, 254, 0.28)'
        : themeName === 'night'
        ? 'rgba(226, 232, 240, 0.34)'
        : themeName === 'sunset'
        ? 'rgba(255, 236, 206, 0.52)'
        : 'rgba(255, 255, 255, 0.72)';

    ctx.save();
    for (let i = 0; i < peaks.length; i++) {
      const pk = peaks[i];
      const cx = pk.x - offset;
      const hw = pk.w * 0.5 * zoom;
      const h = pk.h * zoom;
      if (cx + hw < -60 || cx - hw > viewW + 60) continue;

      // Full organic curved peak silhouette (shaded right side base)
      ctx.fillStyle = shadeColor;
      ctx.beginPath();
      ctx.moveTo(cx - hw, baseY);
      ctx.quadraticCurveTo(cx - hw * 0.42, baseY - h * 0.52, cx - hw * 0.06, baseY - h * 0.96);
      ctx.quadraticCurveTo(cx, baseY - h * 1.02, cx + hw * 0.08, baseY - h * 0.94);
      ctx.quadraticCurveTo(cx + hw * 0.45, baseY - h * 0.46, cx + hw, baseY);
      ctx.closePath();
      ctx.fill();

      // Sunlit left slope ridge
      ctx.fillStyle = litColor;
      ctx.beginPath();
      ctx.moveTo(cx - hw, baseY);
      ctx.quadraticCurveTo(cx - hw * 0.42, baseY - h * 0.52, cx - hw * 0.06, baseY - h * 0.96);
      ctx.quadraticCurveTo(cx + hw * 0.02, baseY - h * 1.0, cx + hw * 0.03, baseY - h * 0.95);
      ctx.quadraticCurveTo(cx - hw * 0.08, baseY - h * 0.46, cx + hw * 0.06, baseY);
      ctx.closePath();
      ctx.fill();

      // Soft curved snowcap draping smoothly over crest
      ctx.fillStyle = snowColor;
      ctx.beginPath();
      ctx.moveTo(cx - hw * 0.06, baseY - h * 0.96);
      ctx.quadraticCurveTo(cx, baseY - h * 1.02, cx + hw * 0.08, baseY - h * 0.94);
      ctx.quadraticCurveTo(cx + hw * 0.2, baseY - h * 0.78, cx + hw * 0.28, baseY - h * 0.68);
      ctx.quadraticCurveTo(cx + hw * 0.14, baseY - h * 0.62, cx + hw * 0.04, baseY - h * 0.7);
      ctx.quadraticCurveTo(cx - hw * 0.08, baseY - h * 0.6, cx - hw * 0.26, baseY - h * 0.68);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function drawScenerySilhouettes(ctx, viewW, baseY, offset, zoom, color, timeSec) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    const spots = [280, 620, 980, 1480, 1860];
    for (let i = 0; i < spots.length; i++) {
      const sx = spots[i] - offset;
      if (sx < -120 || sx > viewW + 120) continue;
      const wx = spots[i];
      const h =
        Math.sin(wx * 0.0038 + 2.2) * 86 * zoom * 0.6 +
        Math.sin(wx * 0.0038 * 2.13 + 2.2 * 1.7) * 86 * zoom * 0.25 +
        86 * zoom * 0.75;
      const sy = baseY - h + 6;
      const sc = zoom * 0.85;
      if (i === 2) {
        // Charming slowly turning hillside windmill silhouette!
        ctx.save();
        ctx.translate(sx, sy);
        ctx.scale(sc, sc);
        ctx.beginPath();
        ctx.moveTo(-14, 12);
        ctx.lineTo(-8, -42);
        ctx.lineTo(8, -42);
        ctx.lineTo(14, 12);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, -42, 9, Math.PI, 0);
        ctx.fill();
        // Turning blades
        ctx.translate(0, -40);
        ctx.rotate(timeSec * 0.55);
        ctx.lineWidth = 3.5;
        for (let b = 0; b < 4; b++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, -34);
          ctx.stroke();
          ctx.fillRect(2, -32, 7, 22);
        }
        ctx.restore();
      } else {
        // Rounded stylized tree silhouette
        ctx.save();
        ctx.translate(sx, sy);
        ctx.scale(sc, sc);
        ctx.fillRect(-3, -18, 6, 26);
        ctx.beginPath();
        ctx.arc(0, -26, 17, 0, Math.PI * 2);
        ctx.arc(-11, -18, 12, 0, Math.PI * 2);
        ctx.arc(11, -19, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawCloud(ctx, x, y, s, theme) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = theme.cloudShade;
    ctx.beginPath();
    ctx.arc(-28, 8, 22, 0, Math.PI * 2);
    ctx.arc(4, 2, 28, 0, Math.PI * 2);
    ctx.arc(36, 9, 20, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = theme.cloudMain;
    ctx.beginPath();
    ctx.arc(-26, 2, 21, 0, Math.PI * 2);
    ctx.arc(4, -5, 28, 0, Math.PI * 2);
    ctx.arc(34, 4, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawAmbientMotes(ctx, timeSec, themeName) {
    const theme = CFG.THEMES[themeName] || CFG.THEMES.morning;
    const colors = theme.ambientColors;
    const spanX = WORLD.WIDTH + 300;
    const spanY = WORLD.GROUND_Y - 220;

    ctx.save();
    for (let i = 0; i < ambientMotes.length; i++) {
      const m = ambientMotes[i];
      if (theme.ambientKind === 'firefly' || theme.ambientKind === 'star_dust') {
        const mx = m.x + Math.sin(timeSec * 0.8 + m.phase) * 42;
        const my = WORLD.GROUND_Y - 35 - ((m.y * (theme.ambientKind === 'star_dust' ? 0.85 : 0.45)) % 360) + Math.cos(timeSec * 1.1 + m.phase) * 18;
        const glow = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(timeSec * 3.2 + m.phase * 2));
        ctx.globalAlpha = glow * 0.85;
        ctx.fillStyle = colors[m.colorIdx % colors.length];
        ctx.beginPath();
        ctx.arc(mx, my, m.size * 0.55, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Gentle drifting breeze leaves
        const mx = (((m.x + timeSec * m.speedX) % spanX) + spanX) % spanX - 100;
        const my = 200 + ((((m.y - 200) + timeSec * m.speedY) % spanY) + spanY) % spanY;
        const rot = timeSec * 1.6 + m.phase;
        ctx.save();
        ctx.globalAlpha = 0.65;
        ctx.translate(mx + Math.sin(timeSec * 2 + m.phase) * 16, my);
        ctx.rotate(rot);
        ctx.fillStyle = colors[m.colorIdx % colors.length];
        ctx.beginPath();
        ctx.ellipse(0, 0, m.size * 1.25, m.size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawHillLayer(ctx, viewW, viewH, baseY, offset, amp, freq, color, phase) {
    ctx.beginPath();
    ctx.moveTo(0, viewH + 40);
    const step = 36;
    for (let sx = 0; sx <= viewW + step; sx += step) {
      const wx = sx + offset;
      const h =
        Math.sin(wx * freq + phase) * amp * 0.6 +
        Math.sin(wx * freq * 2.13 + phase * 1.7) * amp * 0.25 +
        amp * 0.75;
      ctx.lineTo(sx, baseY - h);
    }
    ctx.lineTo(viewW + 40, viewH + 40);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawGround(ctx, themeName) {
    const theme = CFG.THEMES[themeName] || CFG.THEMES.morning;
    const xStart = -600;
    const totalW = WORLD.WIDTH + 1400;
    const gy = WORLD.GROUND_Y;

    // Deep soil (cached gradient + frustum-culled pebbles & grass tufts!)
    if (!cachedSoilGrad) {
      cachedSoilGrad = ctx.createLinearGradient(0, gy, 0, gy + 260);
      cachedSoilGrad.addColorStop(0, PAL.soilTop);
      cachedSoilGrad.addColorStop(1, PAL.soilDeep);
    }
    ctx.fillStyle = cachedSoilGrad;
    ctx.fillRect(xStart, gy + 16, totalW, 380);

    // Subtle pebbles in soil (frustum-culled)
    ctx.fillStyle = 'rgba(66, 38, 19, 0.35)';
    for (let i = 0; i < pebbles.length; i++) {
      const pb = pebbles[i];
      if (pb.x < cullLeft || pb.x > cullRight) continue;
      ctx.beginPath();
      ctx.ellipse(pb.x, pb.y, pb.rx, pb.ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Grass strip shadow edge
    ctx.fillStyle = theme.grassEdge;
    ctx.fillRect(xStart, gy + 10, totalW, 14);

    // Vibrant grass top cap
    ctx.fillStyle = theme.grassTop;
    ctx.fillRect(xStart, gy - 2, totalW, 15);

    // Top highlight line
    ctx.fillStyle = theme.grassHighlight;
    ctx.fillRect(xStart, gy - 2, totalW, 4);

    // Little grass blades & occasional colorful wildflowers (frustum-culled)
    ctx.strokeStyle = theme.grassTop;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < grassTufts.length; i++) {
      const g = grassTufts[i];
      if (g.x < cullLeft || g.x > cullRight) continue;
      ctx.moveTo(g.x, gy);
      ctx.lineTo(g.x + g.lean, gy - g.h);
      ctx.moveTo(g.x + 6, gy);
      ctx.lineTo(g.x + 8 - g.lean * 0.5, gy - g.h * 0.78);
    }
    ctx.stroke();

    if (themeName !== 'space') {
      const flowerColors = ['#FEF08A', '#FB7185', '#FFFFFF', '#FDE047'];
      for (let i = 0; i < grassTufts.length; i += 4) {
        const g = grassTufts[i];
        if (g.x < cullLeft || g.x > cullRight) continue;
        if (Math.abs(g.x - SLING.X) < 75) continue;
        ctx.fillStyle = flowerColors[i % flowerColors.length];
        ctx.beginPath();
        ctx.arc(g.x + 3, gy - g.h - 2, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Charming rustic fence behind slingshot mound
    if (themeName !== 'space') {
      ctx.save();
      ctx.fillStyle = 'rgba(107, 66, 27, 0.55)';
      for (let fx = SLING.X - 240; fx <= SLING.X - 80; fx += 44) {
        ctx.fillRect(fx, gy - 32, 7, 32);
      }
      ctx.fillRect(SLING.X - 248, gy - 24, 182, 5);
      ctx.fillRect(SLING.X - 248, gy - 12, 182, 5);
      ctx.restore();
    }

    // Subtle wooden distance marker near slingshot mound
    drawSlingshotMound(ctx, theme);
  }

  function drawSlingshotMound(ctx, theme) {
    ctx.save();
    ctx.fillStyle = theme.grassEdge;
    ctx.beginPath();
    ctx.ellipse(SLING.X, WORLD.GROUND_Y + 3, 62, 11, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawSlingshotBack(ctx, pouchX, pouchY, tension) {
    const sx = SLING.X;
    const sy = SLING.Y;
    const baseY = SLING.BASE_Y;

    // Back wooden fork prong (darker, slightly right)
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Stem shadow
    ctx.strokeStyle = PAL.slingWoodDark;
    ctx.lineWidth = 17;
    ctx.beginPath();
    ctx.moveTo(sx + 1, baseY - 2);
    ctx.lineTo(sx + 2, sy + 52);
    ctx.lineTo(sx + 22, sy - 6);
    ctx.stroke();

    ctx.strokeStyle = PAL.slingWood;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(sx + 1, baseY - 2);
    ctx.lineTo(sx + 2, sy + 52);
    ctx.lineTo(sx + 22, sy - 6);
    ctx.stroke();

    // Back elastic strap
    const bdx = sx - pouchX;
    const bdy = sy - pouchY;
    const bDist = Math.hypot(bdx, bdy);
    const bAng = bDist > 2 ? Math.atan2(bdy, bdx) : 0;
    const bEndX = pouchX - Math.cos(bAng) * 14;
    const bEndY = pouchY - Math.sin(bAng) * 14;

    const bandWidth = Math.max(4.5, 9 - tension * 4.2);
    ctx.strokeStyle = '#2B180D';
    ctx.lineWidth = bandWidth + 2;
    ctx.beginPath();
    ctx.moveTo(sx + 20, sy - 4);
    ctx.lineTo(bEndX, bEndY);
    ctx.stroke();

    ctx.strokeStyle = '#4E2E1A';
    ctx.lineWidth = bandWidth;
    ctx.beginPath();
    ctx.moveTo(sx + 20, sy - 4);
    ctx.lineTo(bEndX, bEndY);
    ctx.stroke();

    ctx.restore();
  }

  function drawSlingshotFront(ctx, pouchX, pouchY, tension, hasBirdInPouch, slingLevel = 0) {
    const sx = SLING.X;
    const sy = SLING.Y;
    const isGold = slingLevel >= 3;
    const isTrim = slingLevel >= 1;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Leather pouch cradles the back of the bird (never covers its face)
    const dx = sx - pouchX;
    const dy = sy - pouchY;
    const dist = Math.hypot(dx, dy);
    const ang = dist > 2 ? Math.atan2(dy, dx) : 0;
    const backOffset = hasBirdInPouch ? 18 : 0;
    const strapEndX = pouchX - Math.cos(ang) * backOffset;
    const strapEndY = pouchY - Math.sin(ang) * backOffset;

    ctx.save();
    ctx.translate(strapEndX, strapEndY);
    ctx.rotate(ang);
    ctx.fillStyle = isGold ? '#D97706' : PAL.slingPouch;
    ctx.strokeStyle = isGold ? '#78350F' : '#2B180D';
    ctx.lineWidth = 2;
    const pw = hasBirdInPouch ? 14 : 12;
    const ph = hasBirdInPouch ? 24 : 18;
    roundedRectPath(ctx, -pw * 0.5, -ph / 2, pw, ph, 5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Front elastic strap (golden glow when upgraded to Lv.3 King Sling!)
    const bandWidth = Math.max(4.5, 9.2 - tension * 4.2);
    ctx.strokeStyle = isGold ? '#78350F' : '#2B180D';
    ctx.lineWidth = bandWidth + 2;
    ctx.beginPath();
    ctx.moveTo(sx - 20, sy - 2);
    ctx.lineTo(strapEndX, strapEndY);
    ctx.stroke();

    ctx.strokeStyle = isGold
      ? '#FACC15'
      : tension > SLING.MAX_TENSION_JITTER_THRESHOLD
      ? '#7D331E'
      : '#5E3921';
    ctx.lineWidth = bandWidth;
    ctx.beginPath();
    ctx.moveTo(sx - 20, sy - 2);
    ctx.lineTo(strapEndX, strapEndY);
    ctx.stroke();

    // Front wooden fork prong (evolves into gleaming King Sling gold at Lv.3!)
    ctx.strokeStyle = isGold ? '#92400E' : PAL.slingWoodDark;
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(sx - 1, sy + 54);
    ctx.lineTo(sx - 21, sy - 4);
    ctx.stroke();

    ctx.strokeStyle = isGold ? '#F59E0B' : '#8F5A34';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(sx - 1, sy + 54);
    ctx.lineTo(sx - 21, sy - 4);
    ctx.stroke();

    // Upgraded metal/gold reinforcement bands on the fork stem
    ctx.strokeStyle = isGold ? '#FEF08A' : isTrim ? '#94A3B8' : '#4B2B15';
    ctx.lineWidth = isTrim ? 3.5 : 2.5;
    ctx.beginPath();
    ctx.moveTo(sx - 7, sy + 58);
    ctx.lineTo(sx + 7, sy + 58);
    ctx.moveTo(sx - 6, sy + 69);
    ctx.lineTo(sx + 6, sy + 69);
    ctx.stroke();

    ctx.restore();
  }

  function drawTrajectoryDots(ctx, dots, alphaScale = 1, isPast = false, isLaser = false) {
    if (!dots || dots.length === 0) return;
    ctx.save();
    if (isLaser && dots.length > 1) {
      // Crisp glowing ruby-red targeting laser line
      ctx.beginPath();
      ctx.moveTo(dots[0].x, dots[0].y);
      for (let i = 1; i < dots.length; i++) ctx.lineTo(dots[i].x, dots[i].y);
      ctx.strokeStyle = 'rgba(239, 68, 68, 0.35)';
      ctx.lineWidth = 4;
      ctx.setLineDash([7, 7]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    for (let i = 0; i < dots.length; i++) {
      const d = dots[i];
      const frac = i / dots.length;
      const r = isPast ? (i % 2 === 0 ? 4.2 : 2.6) : isLaser ? 4.4 - frac * 1.4 : 5.4 - frac * 2.4;
      const alpha = isPast ? 0.36 * (1 - frac * 0.4) : isLaser ? (1 - frac * 0.45) * alphaScale : (1 - frac * 0.72) * alphaScale;
      ctx.globalAlpha = Math.max(0.08, alpha);
      ctx.beginPath();
      ctx.arc(d.x, d.y, Math.max(1.8, r), 0, Math.PI * 2);
      ctx.fillStyle = isLaser ? '#EF4444' : '#FFFFFF';
      ctx.fill();
      if (!isPast) {
        ctx.strokeStyle = isLaser ? '#FEE2E2' : 'rgba(24, 24, 27, 0.45)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }
    if (isLaser && dots.length > 0) {
      // Target reticle on final predicted point
      const last = dots[dots.length - 1];
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(last.x, last.y, 11, 0, Math.PI * 2);
      ctx.moveTo(last.x - 16, last.y);
      ctx.lineTo(last.x + 16, last.y);
      ctx.moveTo(last.x, last.y - 16);
      ctx.lineTo(last.x, last.y + 16);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCometTrail(ctx, dots, birdType) {
    if (!dots || dots.length < 3) return;
    const cfg = CFG.BIRDS[birdType] || CFG.BIRDS.red;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const tailLen = Math.min(dots.length, 14);
    const startIdx = dots.length - tailLen;
    for (let i = startIdx + 1; i < dots.length; i++) {
      const t = (i - startIdx) / tailLen;
      ctx.strokeStyle = cfg.color;
      ctx.globalAlpha = t * 0.36;
      ctx.lineWidth = 2 + t * 11;
      ctx.beginPath();
      ctx.moveTo(dots[i - 1].x, dots[i - 1].y);
      ctx.lineTo(dots[i].x, dots[i].y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawContactShadows(ctx, blocks, pigs) {
    ctx.save();
    ctx.fillStyle = 'rgba(17, 24, 39, 0.22)';
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (b.dead) continue;
      const distToGround = WORLD.GROUND_Y - (b.body.position.y + (b.shape === 'circle' ? b.radius : b.h * 0.5));
      if (distToGround > 55 || distToGround < -20) continue;
      const factor = Math.max(0.2, 1 - Math.max(0, distToGround) / 55);
      const rx = (b.shape === 'circle' ? b.radius : b.w * 0.52) * factor;
      ctx.beginPath();
      ctx.ellipse(b.body.position.x, WORLD.GROUND_Y + 2, rx, 4.5 * factor, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < pigs.length; i++) {
      const p = pigs[i];
      if (p.dead) continue;
      const distToGround = WORLD.GROUND_Y - (p.body.position.y + p.radius);
      if (distToGround > 55 || distToGround < -20) continue;
      const factor = Math.max(0.2, 1 - Math.max(0, distToGround) / 55);
      ctx.beginPath();
      ctx.ellipse(p.body.position.x, WORLD.GROUND_Y + 2, p.radius * 0.9 * factor, 4.5 * factor, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBlock(ctx, ent, timeSec) {
    const body = ent.body;
    const matCfg = CFG.MATERIALS[ent.material];
    const hpRatio = Math.max(0, ent.hp / ent.maxHp);

    ctx.save();
    ctx.translate(body.position.x, body.position.y);

    if (ent.material === 'tnt' && ent.tntFuseMs > 0) {
      const jit = 2.4;
      ctx.translate((Math.random() * 2 - 1) * jit, (Math.random() * 2 - 1) * jit);
    }

    ctx.rotate(body.angle);

    if (ent.material === 'golden_egg') {
      drawGoldenEgg(ctx, ent.radius || 16, timeSec);
      ctx.restore();
      return;
    }

    if (ent.shape === 'circle' || ent.material === 'boulder') {
      drawBoulder(ctx, ent.radius, matCfg, hpRatio);
      if (ent.flashTimer > 0) {
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.6, ent.flashTimer * 4)})`;
        ctx.beginPath();
        ctx.arc(0, 0, ent.radius, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      return;
    }

    const w = ent.w;
    const h = ent.h;

    if (ent.material === 'tnt') {
      drawTNTBlock(ctx, w, h, ent, timeSec);
    } else if (ent.material === 'ice') {
      drawIceBlock(ctx, w, h, matCfg, hpRatio);
    } else if (ent.material === 'stone') {
      drawStoneBlock(ctx, w, h, matCfg, hpRatio);
    } else {
      drawWoodBlock(ctx, w, h, matCfg, hpRatio);
    }

    // Crisp hit-flash feedback
    if (ent.flashTimer > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.65, ent.flashTimer * 4)})`;
      roundedRectPath(ctx, -w / 2, -h / 2, w, h, 3);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawGoldenEgg(ctx, r, timeSec) {
    // Glowing golden aura
    const pulse = 0.75 + 0.25 * Math.sin(timeSec * 5);
    const halo = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.9);
    halo.addColorStop(0, `rgba(250, 204, 21, ${0.42 * pulse})`);
    halo.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Metallic gold egg silhouette
    const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.12, 0, 0, r * 1.15);
    grad.addColorStop(0, '#FEF9C3');
    grad.addColorStop(0.45, '#FACC15');
    grad.addColorStop(1, '#A16207');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#713F12';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.84, r * 1.06, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Specular star glint
    const glintX = -r * 0.26;
    const glintY = -r * 0.36;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(glintX, glintY, r * 0.18, r * 0.32, -0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawWindFan(ctx, fn, timeSec) {
    const ang = Math.atan2(fn.dirY, fn.dirX);
    ctx.save();
    ctx.translate(fn.x, fn.y);
    ctx.rotate(ang);

    // Animated flowing wind stream ribbons
    ctx.save();
    for (let i = 0; i < 6; i++) {
      const laneY = ((i / 5) - 0.5) * (fn.width * 0.8);
      const travel = ((timeSec * 290 + i * 73) % fn.range);
      const alpha = Math.sin((travel / fn.range) * Math.PI) * 0.48;
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(travel, laneY);
      ctx.lineTo(Math.min(fn.range, travel + 46), laneY + Math.sin(timeSec * 8 + i) * 3);
      ctx.stroke();
    }
    ctx.restore();

    // Brushed metal turbine housing
    roundedRectPath(ctx, -16, -30, 26, 60, 6);
    ctx.fillStyle = '#475569';
    ctx.fill();
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Spinning front fan blades
    const bladeScale = Math.cos(timeSec * 26);
    ctx.fillStyle = '#E2E8F0';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(11, 0, 5, Math.max(4, Math.abs(bladeScale) * 24), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.arc(12, 0, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawGravityWell(ctx, gw, timeSec) {
    ctx.save();
    ctx.translate(gw.x, gw.y);

    // Outer translucent gravitational field aura
    const fieldGrad = ctx.createRadialGradient(0, 0, gw.coreRadius, 0, 0, gw.radius);
    fieldGrad.addColorStop(0, 'rgba(99, 102, 241, 0.34)');
    fieldGrad.addColorStop(0.65, 'rgba(56, 189, 248, 0.14)');
    fieldGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = fieldGrad;
    ctx.beginPath();
    ctx.arc(0, 0, gw.radius, 0, Math.PI * 2);
    ctx.fill();

    // Slowly rotating orbital rings
    ctx.save();
    ctx.rotate(timeSec * 0.45);
    ctx.strokeStyle = 'rgba(165, 180, 252, 0.48)';
    ctx.lineWidth = 2;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, gw.radius * 0.96, 0, Math.PI * 2);
    ctx.stroke();
    ctx.rotate(-timeSec * 0.9);
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
    ctx.beginPath();
    ctx.arc(0, 0, gw.radius * 0.62, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Solid cratered planetoid core
    const r = gw.coreRadius;
    const cGrad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.15, 0, 0, r);
    cGrad.addColorStop(0, '#A5B4FC');
    cGrad.addColorStop(0.6, '#4F46E5');
    cGrad.addColorStop(1, '#1E1B4B');
    ctx.fillStyle = cGrad;
    ctx.strokeStyle = '#C7D2FE';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Moon craters
    ctx.fillStyle = 'rgba(30, 27, 75, 0.42)';
    ctx.beginPath();
    ctx.arc(-r * 0.32, -r * 0.15, r * 0.22, 0, Math.PI * 2);
    ctx.arc(r * 0.28, r * 0.24, r * 0.16, 0, Math.PI * 2);
    ctx.arc(r * 0.16, -r * 0.38, r * 0.12, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawGoldenDuck(ctx, dk) {
    const b = dk.body;
    const r = dk.radius || 17;
    ctx.save();
    ctx.translate(b.position.x, b.position.y);
    ctx.rotate(b.angle);

    // Classic glossy golden rubber duck!
    ctx.fillStyle = '#FACC15';
    ctx.strokeStyle = '#854D0E';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Little wing
    ctx.fillStyle = '#EAB308';
    ctx.beginPath();
    ctx.ellipse(-r * 0.22, r * 0.2, r * 0.48, r * 0.28, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cute orange duck bill
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.ellipse(r * 0.85, r * 0.05, r * 0.42, r * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cheerful eye + specular highlight
    ctx.fillStyle = '#18181B';
    ctx.beginPath();
    ctx.arc(r * 0.34, -r * 0.26, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(r * 0.38, -r * 0.3, 1.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawBoulder(ctx, r, cfg, hpRatio) {
    const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.15, 0, 0, r);
    grad.addColorStop(0, cfg.fillLight);
    grad.addColorStop(0.65, cfg.fill);
    grad.addColorStop(1, cfg.fillDark);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = cfg.stroke;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Stone dimples & facets so rolling rotation is clearly readable
    ctx.fillStyle = 'rgba(45, 52, 60, 0.35)';
    ctx.beginPath();
    ctx.arc(-r * 0.32, -r * 0.18, r * 0.18, 0, Math.PI * 2);
    ctx.arc(r * 0.28, r * 0.24, r * 0.14, 0, Math.PI * 2);
    ctx.arc(r * 0.18, -r * 0.36, r * 0.1, 0, Math.PI * 2);
    ctx.fill();

    if (hpRatio < 0.7) {
      ctx.strokeStyle = '#2B3036';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, -r * 0.2);
      ctx.lineTo(0, 0);
      ctx.lineTo(r * 0.45, r * 0.3);
      ctx.stroke();
    }
  }

  function drawBumper(ctx, bp) {
    const comp = bp.compress || 0;
    const w = bp.w;
    const h = bp.h;
    const cfg = CFG.MATERIALS.bumper;

    ctx.save();
    ctx.translate(bp.body.position.x, bp.body.position.y);
    ctx.rotate(bp.angle);

    // Metallic coiled springs underneath top pad
    const coilOffset = comp * 6;
    ctx.strokeStyle = '#4B5563';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const sx of [-w * 0.28, w * 0.28]) {
      ctx.moveTo(sx - 6, h / 2);
      ctx.lineTo(sx + 6, h / 2 - 4 + coilOffset * 0.3);
      ctx.lineTo(sx - 6, -h / 2 + 5 + coilOffset);
      ctx.lineTo(sx + 6, -h / 2 + 2 + coilOffset);
    }
    ctx.stroke();

    // Base iron plate
    ctx.fillStyle = '#374151';
    roundedRectPath(ctx, -w * 0.44, h / 2 - 5, w * 0.88, 6, 2);
    ctx.fill();

    // Bouncy amber top pad
    ctx.translate(0, coilOffset);
    roundedRectPath(ctx, -w / 2, -h / 2, w, h * 0.62, 5);
    ctx.fillStyle = comp > 0.2 ? '#FBBF24' : cfg.fill;
    ctx.fill();
    ctx.strokeStyle = cfg.stroke;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Upward chevron indicator
    ctx.strokeStyle = '#FFFBEB';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-7, -h * 0.14);
    ctx.lineTo(0, -h * 0.34);
    ctx.lineTo(7, -h * 0.14);
    ctx.stroke();

    ctx.restore();
  }

  function drawChain(ctx, ch) {
    // Overhead steel ceiling anchor bracket
    ctx.save();
    ctx.fillStyle = '#4B5563';
    ctx.strokeStyle = '#1F2937';
    ctx.lineWidth = 2;
    roundedRectPath(ctx, ch.anchorX - 18, ch.anchorY - 10, 36, 14, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#9CA3AF';
    ctx.beginPath();
    ctx.arc(ch.anchorX, ch.anchorY + 2, 4, 0, Math.PI * 2);
    ctx.fill();

    if (!ch.severed && ch.payload && !ch.payload.dead) {
      const px = ch.payload.body.position.x;
      const py = ch.payload.body.position.y;
      const dx = px - ch.anchorX;
      const dy = py - ch.anchorY;
      const len = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      const links = Math.max(3, Math.floor(len / 14));

      ctx.translate(ch.anchorX, ch.anchorY);
      ctx.rotate(ang);
      for (let i = 0; i < links; i++) {
        const lx = (i + 0.5) * (len / links);
        ctx.strokeStyle = i % 2 === 0 ? '#374151' : '#6B7280';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(lx, 0, 7, 3.8, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawShrapnel(ctx, sh) {
    const b = sh.body;
    ctx.save();
    ctx.translate(b.position.x, b.position.y);
    ctx.rotate(b.angle);
    ctx.fillStyle = '#FF6B35';
    ctx.strokeStyle = '#7C2D12';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#FFF3B0';
    ctx.beginPath();
    ctx.arc(-1.5, -1.5, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawWoodBlock(ctx, w, h, cfg, hpRatio) {
    roundedRectPath(ctx, -w / 2, -h / 2, w, h, 4);
    ctx.fillStyle = cfg.fill;
    ctx.fill();

    // Crisp cartoon top/left highlight bevel & rich lower shadow
    ctx.fillStyle = cfg.fillLight;
    ctx.fillRect(-w / 2 + 2.5, -h / 2 + 2.5, w - 5, Math.min(5, h * 0.26));
    ctx.fillStyle = cfg.fillDark;
    ctx.fillRect(-w / 2 + 2.5, h / 2 - Math.min(5, h * 0.26) - 1.5, w - 5, Math.min(5, h * 0.26));

    // Hand-drawn wood grain lines + knot detail along longer axis
    ctx.strokeStyle = 'rgba(92, 50, 16, 0.42)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    if (w >= h) {
      const lines = Math.max(1, Math.floor(h / 9));
      for (let i = 1; i <= lines; i++) {
        const y = -h / 2 + (h * i) / (lines + 1);
        ctx.moveTo(-w / 2 + 6, y);
        ctx.lineTo(w / 2 - 6, y);
      }
    } else {
      const lines = Math.max(1, Math.floor(w / 9));
      for (let i = 1; i <= lines; i++) {
        const x = -w / 2 + (w * i) / (lines + 1);
        ctx.moveTo(x, -h / 2 + 6);
        ctx.lineTo(x, h / 2 - 6);
      }
    }
    ctx.stroke();

    // Little dark wood-plank nail heads near ends (handcrafted timber feel!)
    if (w >= 40 || h >= 40) {
      ctx.fillStyle = '#4A270E';
      const nx = Math.max(0, w / 2 - 7);
      const ny = Math.max(0, h / 2 - 7);
      ctx.beginPath();
      if (w >= h) {
        ctx.arc(-nx, 0, 1.8, 0, Math.PI * 2);
        ctx.arc(nx, 0, 1.8, 0, Math.PI * 2);
      } else {
        ctx.arc(0, -ny, 1.8, 0, Math.PI * 2);
        ctx.arc(0, ny, 1.8, 0, Math.PI * 2);
      }
      ctx.fill();
    }

    // Thick cartoon ink outer stroke
    roundedRectPath(ctx, -w / 2, -h / 2, w, h, 4);
    ctx.strokeStyle = '#3F210A';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    drawCracks(ctx, w, h, hpRatio, '#3B1D08');
  }

  function drawIceBlock(ctx, w, h, cfg, hpRatio) {
    roundedRectPath(ctx, -w / 2, -h / 2, w, h, 3);
    ctx.fillStyle = 'rgba(168, 230, 247, 0.82)';
    ctx.fill();

    // Specular diagonal sheen clipped inside block
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.52)';
    ctx.beginPath();
    ctx.moveTo(-w / 2 - 6, h / 2);
    ctx.lineTo(-w / 2 + w * 0.36, -h / 2);
    ctx.lineTo(-w / 2 + w * 0.56, -h / 2);
    ctx.lineTo(-w / 2 + w * 0.14, h / 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    roundedRectPath(ctx, -w / 2, -h / 2, w, h, 3);
    ctx.strokeStyle = cfg.stroke;
    ctx.lineWidth = 2;
    ctx.stroke();

    drawCracks(ctx, w, h, hpRatio, '#FFFFFF');
  }

  function drawStoneBlock(ctx, w, h, cfg, hpRatio) {
    roundedRectPath(ctx, -w / 2, -h / 2, w, h, 3);
    ctx.fillStyle = cfg.fill;
    ctx.fill();

    // Chiseled edge shading + forged steel corner bolts
    ctx.fillStyle = cfg.fillLight;
    ctx.fillRect(-w / 2 + 2, -h / 2 + 2, w - 4, 4);
    ctx.fillStyle = cfg.fillDark;
    ctx.fillRect(-w / 2 + 2, h / 2 - 6, w - 4, 4);

    // Subtle forged corner rivets on sturdy stone masonry
    ctx.fillStyle = 'rgba(40, 46, 54, 0.55)';
    const rx = Math.max(4, w / 2 - 6);
    const ry = Math.max(4, h / 2 - 6);
    ctx.beginPath();
    ctx.arc(-rx, -ry, 2, 0, Math.PI * 2);
    ctx.arc(rx, -ry, 2, 0, Math.PI * 2);
    ctx.arc(-rx, ry, 2, 0, Math.PI * 2);
    ctx.arc(rx, ry, 2, 0, Math.PI * 2);
    ctx.fill();

    // Subtle stone flecks
    ctx.fillStyle = 'rgba(55, 62, 70, 0.35)';
    ctx.fillRect(-w * 0.25, -h * 0.15, 3, 3);
    ctx.fillRect(w * 0.18, h * 0.12, 3, 3);
    ctx.fillRect(w * 0.05, -h * 0.22, 2.5, 2.5);

    roundedRectPath(ctx, -w / 2, -h / 2, w, h, 3);
    ctx.strokeStyle = cfg.stroke;
    ctx.lineWidth = 2.2;
    ctx.stroke();

    drawCracks(ctx, w, h, hpRatio, '#2E3338');
  }

  function drawTNTBlock(ctx, w, h, ent, timeSec) {
    const isPrimed = ent.tntFuseMs > 0;
    const blinkOn = isPrimed && Math.sin(timeSec * 36) > 0;

    // Extent-agreement blast radius warning ring when TNT fuse is primed!
    if (isPrimed) {
      const blastR = (CFG.MATERIALS.tnt && CFG.MATERIALS.tnt.explosionRadius) || 215;
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 28);
      ctx.save();
      ctx.strokeStyle = `rgba(220, 38, 38, ${(0.28 + pulse * 0.34).toFixed(2)})`;
      ctx.fillStyle = `rgba(239, 68, 68, ${(0.04 + pulse * 0.04).toFixed(2)})`;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([10, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, blastR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Timber crate frame
    roundedRectPath(ctx, -w / 2, -h / 2, w, h, 4);
    ctx.fillStyle = blinkOn ? '#FDE68A' : '#C67B43';
    ctx.fill();
    ctx.strokeStyle = blinkOn ? '#DC2626' : '#5E1B16';
    ctx.lineWidth = isPrimed ? 3 : 2.4;
    ctx.stroke();

    // Red center explosive band
    const bandH = h * 0.48;
    ctx.fillStyle = blinkOn ? '#EF4444' : (isPrimed || ent.hp < ent.maxHp * 0.85 ? '#DC2626' : '#D1493E');
    ctx.fillRect(-w / 2 + 2, -bandH / 2, w - 4, bandH);

    // Corner rivets
    ctx.fillStyle = '#5E1B16';
    const inset = 6;
    ctx.fillRect(-w / 2 + inset, -h / 2 + inset, 3, 3);
    ctx.fillRect(w / 2 - inset - 3, -h / 2 + inset, 3, 3);
    ctx.fillRect(-w / 2 + inset, h / 2 - inset - 3, 3, 3);
    ctx.fillRect(w / 2 - inset - 3, h / 2 - inset - 3, 3, 3);

    // Bold TNT stencil label
    ctx.fillStyle = '#FFF8EC';
    ctx.font = '800 14px "JetBrains Mono", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TNT', 0, 1);
  }

  function drawCracks(ctx, w, h, hpRatio, color) {
    if (hpRatio >= 0.72) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    // Stage 1 crack
    ctx.moveTo(-w * 0.16, -h * 0.45);
    ctx.lineTo(-w * 0.04, -h * 0.1);
    ctx.lineTo(w * 0.12, h * 0.05);
    if (hpRatio < 0.42) {
      // Stage 2 deep fracture
      ctx.lineTo(w * 0.04, h * 0.45);
      ctx.moveTo(-w * 0.04, -h * 0.1);
      ctx.lineTo(-w * 0.32, h * 0.18);
      ctx.moveTo(w * 0.12, h * 0.05);
      ctx.lineTo(w * 0.36, -h * 0.16);
    }
    ctx.stroke();
  }

  function drawPig(ctx, ent, timeSec, dangerPos, pigTauntTimer) {
    const body = ent.body;
    const cfg = CFG.PIGS[ent.tier];
    const r = cfg.radius;
    const hpRatio = Math.max(0, ent.hp / ent.maxHp);

    // Check if danger (active flying bird / primed TNT) is close to make the pig panic & tremble!
    let scared = false;
    let lookAngle = Math.PI;
    if (dangerPos) {
      const dx = dangerPos.x - body.position.x;
      const dy = dangerPos.y - body.position.y;
      const dist = Math.hypot(dx, dy);
      lookAngle = Math.atan2(dy, dx);
      if (dist < 260) scared = true;
    }

    const isTaunting = !scared && pigTauntTimer > 0;
    const yawnCycle = (timeSec * 0.55 + ent.id * 2.3) % 7.5;
    const isYawning = !scared && !isTaunting && hpRatio > 0.7 && yawnCycle > 6.6;
    const blink = !scared && !isYawning && Math.sin(timeSec * 2.1 + ent.id * 1.9) > 0.965;

    const sx = 1 + (ent.squash || 0) + (isTaunting ? Math.sin(timeSec * 18) * 0.04 : 0);
    const sy = 1 - (ent.squash || 0) * 0.75 - (isTaunting ? Math.sin(timeSec * 18) * 0.04 : 0);

    ctx.save();
    let tx = body.position.x;
    let ty = body.position.y;
    if (scared) {
      // Visible terrified shiver
      tx += Math.sin(timeSec * 58 + ent.id) * 1.6;
      ty += Math.cos(timeSec * 52 + ent.id) * 1.2;
    } else if (isTaunting) {
      ty -= Math.abs(Math.sin(timeSec * 12 + ent.id)) * 3.5;
    }
    ctx.translate(tx, ty);
    ctx.rotate(body.angle);
    ctx.scale(sx, sy);

    // Boss Rage Aura when Vua Heo drops below 50% HP!
    if (ent.raging) {
      const rAura = ctx.createRadialGradient(0, 0, r * 0.7, 0, 0, r * 1.75);
      rAura.addColorStop(0, `rgba(239, 68, 68, ${0.42 + 0.15 * Math.sin(timeSec * 16)})`);
      rAura.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = rAura;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.75, 0, Math.PI * 2);
      ctx.fill();
    }

    // Ears
    ctx.fillStyle = '#73B838';
    ctx.strokeStyle = '#386316';
    ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * r * 0.68, -r * 0.72, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#4E8720';
      ctx.beginPath();
      ctx.arc(side * r * 0.68, -r * 0.72, r * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#73B838';
    }

    // Main round pig body (glows fiery crimson-orange if hit by Hot Chili spell!)
    const isChili = ent.chiliFuseMs > 0;
    const bodyGrad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.12, 0, 0, r);
    if (isChili) {
      bodyGrad.addColorStop(0, '#FDE047');
      bodyGrad.addColorStop(0.55, '#EF4444');
      bodyGrad.addColorStop(1, '#991B1B');
    } else {
      bodyGrad.addColorStop(0, '#9BE04D');
      bodyGrad.addColorStop(0.75, '#73B838');
      bodyGrad.addColorStop(1, '#589624');
    }
    ctx.beginPath();
    ctx.arc(0, 0, isChili ? r * (1.06 + Math.sin(timeSec * 36) * 0.06) : r, 0, Math.PI * 2);
    ctx.fillStyle = bodyGrad;
    ctx.fill();
    ctx.strokeStyle = isChili ? '#7F1D1D' : '#386316';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Eyes
    const eyeY = -r * 0.12;
    const eyeOffsetX = r * 0.44;
    const eyeR = scared ? r * 0.26 : r * 0.22;
    const pupilDx = Math.cos(lookAngle - body.angle) * (eyeR * 0.28);
    const pupilDy = Math.sin(lookAngle - body.angle) * (eyeR * 0.28);

    for (const side of [-1, 1]) {
      const ex = side * eyeOffsetX;
      // Bruised ring if heavily damaged
      if (hpRatio < 0.5 && side === 1) {
        ctx.fillStyle = 'rgba(72, 46, 110, 0.55)';
        ctx.beginPath();
        ctx.arc(ex, eyeY, eyeR * 1.38, 0, Math.PI * 2);
        ctx.fill();
      }

      if (blink || isYawning) {
        ctx.strokeStyle = '#2B4C11';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ex - eyeR * 0.7, eyeY);
        ctx.lineTo(ex + eyeR * 0.7, eyeY);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#386316';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(ex, eyeY, eyeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Pupil
        ctx.fillStyle = '#18181B';
        ctx.beginPath();
        ctx.arc(ex + pupilDx, eyeY + pupilDy, eyeR * (scared ? 0.32 : 0.45), 0, Math.PI * 2);
        ctx.fill();

        // Smug taunting lowered brow
        if (isTaunting) {
          ctx.strokeStyle = '#2D4D12';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(ex - eyeR * 0.8, eyeY - eyeR * 0.7);
          ctx.lineTo(ex + eyeR * 0.8, eyeY - eyeR * 0.95);
          ctx.stroke();
        }
      }
    }

    // Animated sweat drop when terrified!
    if (scared) {
      const dropY = -r * 0.56 + ((timeSec * 24) % 10);
      ctx.fillStyle = '#7DD3FC';
      ctx.strokeStyle = '#0284C7';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(r * 0.78, dropY - 5);
      ctx.quadraticCurveTo(r * 0.94, dropY + 2, r * 0.78, dropY + 5);
      ctx.quadraticCurveTo(r * 0.62, dropY + 2, r * 0.78, dropY - 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Snout
    ctx.fillStyle = '#AEE85E';
    ctx.strokeStyle = '#386316';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.1, r * 0.37, r * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Nostrils
    ctx.fillStyle = '#25420C';
    ctx.beginPath();
    ctx.ellipse(-r * 0.13, r * 0.09, r * 0.075, r * 0.105, -0.2, 0, Math.PI * 2);
    ctx.ellipse(r * 0.13, r * 0.09, r * 0.075, r * 0.105, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Mouth (panicked O, sleepy yawn, smug taunt grin, or injured grimace)
    ctx.strokeStyle = '#2D4D12';
    ctx.lineWidth = 1.8;
    if (scared || isYawning) {
      ctx.fillStyle = '#3B1C22';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.54, r * (isYawning ? 0.2 : 0.16), r * (isYawning ? 0.24 : 0.19), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (isTaunting) {
      // Cheeky wide open laugh / smirk
      ctx.fillStyle = '#3B1C22';
      ctx.beginPath();
      ctx.arc(0, r * 0.44, r * 0.26, 0.1, Math.PI - 0.1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-r * 0.14, r * 0.45, r * 0.28, r * 0.08);
    } else if (hpRatio < 0.55) {
      ctx.beginPath();
      ctx.arc(0, r * 0.65, r * 0.18, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(0, r * 0.42, r * 0.2, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }

    // Band-aid when injured
    if (hpRatio < 0.72) {
      ctx.save();
      ctx.translate(-r * 0.32, -r * 0.56);
      ctx.rotate(-0.35);
      ctx.fillStyle = '#F3D5B5';
      ctx.strokeStyle = '#A67C52';
      ctx.lineWidth = 1.2;
      roundedRectPath(ctx, -9, -3.5, 18, 7, 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Soldier helmet (medium pig)
    if (cfg.hasHelmet) {
      ctx.fillStyle = '#5F6F52';
      ctx.strokeStyle = '#2E3826';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -r * 0.18, r * 0.98, Math.PI * 1.05, Math.PI * 1.95);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Helmet shine
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, -r * 0.2, r * 0.78, Math.PI * 1.2, Math.PI * 1.55);
      ctx.stroke();
    }

    // Golden Crown (King Pig)
    if (cfg.hasCrown) {
      ctx.save();
      ctx.translate(0, -r * 0.92);
      ctx.fillStyle = '#F5B82E';
      ctx.strokeStyle = '#8C5E08';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.48, 4);
      ctx.lineTo(-r * 0.56, -r * 0.42);
      ctx.lineTo(-r * 0.2, -r * 0.14);
      ctx.lineTo(0, -r * 0.52);
      ctx.lineTo(r * 0.2, -r * 0.14);
      ctx.lineTo(r * 0.56, -r * 0.42);
      ctx.lineTo(r * 0.48, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Crown jewels
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.arc(0, -r * 0.14, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2563EB';
      ctx.beginPath();
      ctx.arc(-r * 0.32, -r * 0.08, 2.8, 0, Math.PI * 2);
      ctx.arc(r * 0.32, -r * 0.08, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Hit flash
    if (ent.flashTimer > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.65, ent.flashTimer * 4)})`;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Compact world-space micro HP bar ONLY for injured armored/boss pigs (zero clutter when healthy!)
    if ((ent.tier === 'medium' || ent.tier === 'king') && hpRatio > 0 && hpRatio < 0.99) {
      const barW = ent.tier === 'king' ? 54 : 38;
      const barH = 5;
      const barX = body.position.x - barW / 2;
      const barY = body.position.y - r - (ent.tier === 'king' ? 30 : 18);
      ctx.save();
      ctx.fillStyle = 'rgba(17, 24, 39, 0.72)';
      roundedRectPath(ctx, barX - 1, barY - 1, barW + 2, barH + 2, 3);
      ctx.fill();
      ctx.fillStyle = hpRatio < 0.4 ? '#EF4444' : hpRatio < 0.7 ? '#F59E0B' : '#22C55E';
      roundedRectPath(ctx, barX, barY, Math.max(2, barW * hpRatio), barH, 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawBird(ctx, x, y, angle, type, opts = {}) {
    const cfg = CFG.BIRDS[type] || CFG.BIRDS.red;
    const isGiant = Boolean(opts.isGiant);
    const r = opts.radius || (isGiant ? Math.round(cfg.radius * CFG.POWERUPS.giant.scale) : cfg.radius);
    const isFlying = Boolean(opts.isFlying);
    const abilityUsed = Boolean(opts.abilityUsed);
    const fuseRatio = opts.fuseRatio || 0;
    const timeSec = opts.timeSec || 0;
    const squash = opts.squash || 0;

    ctx.save();
    ctx.translate(x, y);

    // Subtle golden power aura when super-sized with Power Potion!
    if (isGiant) {
      const aura = ctx.createRadialGradient(0, 0, r * 0.7, 0, 0, r * 1.65);
      aura.addColorStop(0, 'rgba(250, 204, 21, 0.45)');
      aura.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.65, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.rotate(angle);
    ctx.scale(1 + squash, 1 - squash * 0.72);

    // High-velocity aerodynamic speed lines when soaring fast!
    if (opts.speed && opts.speed > 15 && isFlying) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 1.15, -r * 0.72);
      ctx.lineTo(-r * 2.45, -r * 0.72);
      ctx.moveTo(-r * 1.05, r * 0.68);
      ctx.lineTo(-r * 2.3, r * 0.68);
      ctx.moveTo(-r * 1.35, 0);
      ctx.lineTo(-r * 2.8, 0);
      ctx.stroke();
      ctx.restore();
    }

    // Tail feathers
    ctx.fillStyle = '#1E2025';
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, -r * 0.1);
    ctx.lineTo(-r * 1.42, -r * 0.42);
    ctx.lineTo(-r * 1.32, -r * 0.06);
    ctx.lineTo(-r * 1.48, r * 0.12);
    ctx.lineTo(-r * 0.85, r * 0.24);
    ctx.closePath();
    ctx.fill();

    // Main body silhouette per bird species
    if (type === 'yellow') {
      // Aerodynamic triangular Chuck
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.18);
      ctx.quadraticCurveTo(r * 0.95, -r * 0.2, r * 1.05, r * 0.72);
      ctx.quadraticCurveTo(0, r * 1.08, -r * 1.05, r * 0.72);
      ctx.quadraticCurveTo(-r * 0.95, -r * 0.2, 0, -r * 1.18);
      ctx.closePath();
      ctx.fillStyle = cfg.color;
      ctx.fill();
      ctx.strokeStyle = '#9C730C';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Cream belly
      ctx.fillStyle = cfg.belly;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.65, r * 0.66, r * 0.28, 0, Math.PI, Math.PI * 2);
      ctx.fill();

      // Top black crest tufts
      ctx.fillStyle = '#22242B';
      ctx.beginPath();
      ctx.moveTo(-2, -r * 1.08);
      ctx.lineTo(-9, -r * 1.45);
      ctx.lineTo(2, -r * 1.15);
      ctx.lineTo(10, -r * 1.42);
      ctx.lineTo(5, -r * 1.06);
      ctx.closePath();
      ctx.fill();
    } else if (type === 'white') {
      // Egg-shaped Matilda
      const rx = abilityUsed ? r * 0.74 : r * 0.92;
      const ry = abilityUsed ? r * 0.88 : r * 1.12;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = cfg.color;
      ctx.fill();
      ctx.strokeStyle = '#B8AFA0';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Belly shade
      ctx.fillStyle = cfg.belly;
      ctx.beginPath();
      ctx.ellipse(0, ry * 0.42, rx * 0.72, ry * 0.44, 0, 0, Math.PI);
      ctx.fill();

      // Sweeping dark crest
      ctx.fillStyle = '#2A2C34';
      ctx.beginPath();
      ctx.ellipse(-4, -ry * 1.02, 5, 10, -0.5, 0, Math.PI * 2);
      ctx.ellipse(5, -ry * 1.06, 4, 8, -0.25, 0, Math.PI * 2);
      ctx.fill();

      // Rosy cheeks
      ctx.fillStyle = 'rgba(232, 122, 122, 0.45)';
      ctx.beginPath();
      ctx.arc(rx * 0.52, r * 0.16, r * 0.18, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Round birds: Red, Blue, Black
      const bodyColor =
        type === 'black' && fuseRatio > 0 && Math.sin(timeSec * 28) > 0
          ? '#B8332A'
          : cfg.color;

      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fillStyle = bodyColor;
      ctx.fill();
      // Subtle top-left rim sheen for crisp figure-ground readability across all 4 skies
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r - 2.2, Math.PI * 1.08, Math.PI * 1.62);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.strokeStyle = type === 'black' ? '#121317' : 'rgba(24, 24, 27, 0.58)';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Soft belly patch
      ctx.fillStyle = cfg.belly;
      ctx.beginPath();
      ctx.ellipse(r * 0.06, r * 0.56, r * 0.62, r * 0.36, 0, 0, Math.PI * 2);
      ctx.fill();

      // Crest or Fuse
      if (type === 'black') {
        // Bomb bird fuse + sizzling spark
        ctx.strokeStyle = '#8C6D46';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.94);
        ctx.quadraticCurveTo(r * 0.18, -r * 1.45, r * 0.45, -r * 1.4);
        ctx.stroke();

        // Spark tip
        const sparkR = fuseRatio > 0 ? 6 + Math.sin(timeSec * 36) * 2.5 : 3.5;
        ctx.fillStyle = '#FF6B35';
        ctx.beginPath();
        ctx.arc(r * 0.45, -r * 1.4, sparkR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFF3B0';
        ctx.beginPath();
        ctx.arc(r * 0.45, -r * 1.4, sparkR * 0.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Red / Blue top head feathers
        ctx.fillStyle = cfg.color;
        ctx.beginPath();
        ctx.ellipse(-r * 0.14, -r * 1.05, r * 0.22, r * 0.42, -0.45, 0, Math.PI * 2);
        ctx.ellipse(r * 0.14, -r * 0.96, r * 0.16, r * 0.3, -0.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Eyes (positioned slightly right-facing)
    const eyeY = type === 'yellow' ? r * 0.05 : -r * 0.08;
    const eyeR = r * 0.25;
    for (const ex of [r * 0.04, r * 0.46]) {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#18181B';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ex, eyeY, eyeR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#18181B';
      ctx.beginPath();
      ctx.arc(ex + eyeR * 0.22, eyeY, eyeR * 0.44, 0, Math.PI * 2);
      ctx.fill();
    }

    // Iconic angled angry eyebrows
    ctx.strokeStyle = type === 'yellow' ? '#9C2A1A' : type === 'black' ? '#B9382C' : '#18181B';
    ctx.lineWidth = Math.max(3, r * 0.17);
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(-r * 0.22, eyeY - eyeR * 1.25);
    ctx.lineTo(r * 0.28, eyeY - eyeR * 0.55);
    ctx.lineTo(r * 0.74, eyeY - eyeR * 1.2);
    ctx.stroke();

    // Beak (Hal Boomerang gets his signature huge curved emerald-toucan beak!)
    const beakX = r * 0.34;
    const beakY = eyeY + r * 0.26;
    ctx.fillStyle = cfg.beak;
    ctx.strokeStyle = '#7A4205';
    ctx.lineWidth = 1.5;

    if (type === 'green') {
      // Iconic huge curved Hal Boomerang toucan beak!
      ctx.beginPath();
      ctx.moveTo(beakX - r * 0.14, beakY - r * 0.32);
      ctx.quadraticCurveTo(beakX + r * 1.15, beakY - r * 0.48, beakX + r * 1.38, beakY + r * 0.12);
      ctx.quadraticCurveTo(beakX + r * 0.65, beakY + r * 0.08, beakX - r * 0.14, beakY + r * 0.06);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(beakX - r * 0.12, beakY + r * 0.08);
      ctx.quadraticCurveTo(beakX + r * 0.52, beakY + r * 0.28, beakX + r * 0.92, beakY + r * 0.12);
      ctx.lineTo(beakX - r * 0.12, beakY + r * 0.32);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Upper beak
      ctx.beginPath();
      ctx.moveTo(beakX - r * 0.16, beakY);
      ctx.lineTo(beakX + r * 0.56, beakY + (isFlying ? -r * 0.06 : r * 0.04));
      ctx.lineTo(beakX - r * 0.1, beakY - r * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Lower beak
      ctx.beginPath();
      ctx.moveTo(beakX - r * 0.14, beakY + (isFlying ? r * 0.08 : 0));
      ctx.lineTo(beakX + r * 0.4, beakY + (isFlying ? r * 0.28 : r * 0.12));
      ctx.lineTo(beakX - r * 0.1, beakY + r * 0.26);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawEgg(ctx, eggEnt) {
    const b = eggEnt.body;
    ctx.save();
    ctx.translate(b.position.x, b.position.y);
    ctx.rotate(b.angle);
    ctx.fillStyle = '#FFFDF5';
    ctx.strokeStyle = '#C9B99B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Subtle specular highlight
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.ellipse(-4, -5, 3, 5, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawWaitingQueue(ctx, queue, timeSec, birdCheerTimer = 0) {
    const cheering = birdCheerTimer > 0;
    for (let i = 0; i < queue.length; i++) {
      const birdType = queue[i];
      const r = CFG.BIRDS[birdType].radius;
      const baseX = SLING.X - 68 - i * 46;
      let hopY = 0;
      let squash = 0;
      if (cheering) {
        // Excited synchronized victory hops when a pig pops!
        const chU = Math.abs(Math.sin(timeSec * 14 + i * 0.7));
        hopY = -chU * 20;
        squash = chU > 0.65 ? -0.1 : 0.08;
      } else {
        // Gentle playful occasional idle hop
        const hopPhase = (timeSec * 2.2 + i * 1.45) % 4.2;
        if (hopPhase < 0.42) {
          const u = hopPhase / 0.42;
          hopY = -Math.sin(u * Math.PI) * 16;
          squash = Math.sin(u * Math.PI) * -0.08;
        } else if (hopPhase < 0.55) {
          squash = 0.08;
        }
      }
      drawBird(ctx, baseX, WORLD.GROUND_Y - r - 1 + hopY, 0, birdType, {
        timeSec,
        squash,
      });
    }
  }

  function drawPowerArc(ctx, sling) {
    if (!sling.isDragging || sling.isInCancelZone) return;
    const pct = Math.round(sling.tension * 100);
    const dx = SLING.X - sling.pouchX;
    const dy = SLING.Y - sling.pouchY;
    const ang = Math.atan2(dy, dx);
    const arcColor =
      sling.tension > 0.85 ? '#EF4444' : sling.tension > 0.55 ? '#F59E0B' : '#22C55E';

    ctx.save();
    ctx.translate(SLING.X, SLING.Y);
    // Faint track arc
    ctx.beginPath();
    ctx.arc(0, 0, 56, ang - 0.58, ang + 0.58);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Active filled power gauge arc
    const span = 1.16 * sling.tension;
    ctx.beginPath();
    ctx.arc(0, 0, 56, ang - span * 0.5, ang + span * 0.5);
    ctx.strokeStyle = arcColor;
    ctx.lineWidth = 6;
    ctx.stroke();

    // Crisp percentage label near fork base
    ctx.font = '800 12px "JetBrains Mono", sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(17, 24, 39, 0.8)';
    ctx.strokeText(`${pct}%`, 0, -48);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(`${pct}%`, 0, -48);
    ctx.restore();
  }

  function drawBanner(ctx, bn, timeSec) {
    if (bn.alpha !== undefined && bn.alpha <= 0.01) return;
    ctx.save();
    if (bn.alpha !== undefined && bn.alpha < 1) ctx.globalAlpha = bn.alpha;
    ctx.translate(bn.x, bn.y);
    if (bn.angle) ctx.rotate(bn.angle);
    // Wooden flagpole
    ctx.strokeStyle = '#4A260E';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 2);
    ctx.lineTo(0, -64);
    ctx.stroke();

    // Gold finial ball
    ctx.fillStyle = '#FACC15';
    ctx.strokeStyle = '#713F12';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -66, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sinusoidal waving royal pennant flag
    const w1 = Math.sin(timeSec * 5.2 + bn.x) * 5;
    const w2 = Math.sin(timeSec * 5.2 + bn.x - 1.3) * 8;
    ctx.fillStyle = bn.color;
    ctx.strokeStyle = '#2B1609';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(2, -62);
    ctx.quadraticCurveTo(22, -62 + w1, 46, -53 + w2);
    ctx.quadraticCurveTo(24, -40 + w1, 2, -38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Mini gold stripe emblem
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(16, -50 + w1 * 0.5, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBalloon(ctx, bl) {
    if (bl.popped) return;
    ctx.save();
    // Crisp string down to payload
    if (bl.payload && !bl.payload.dead) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.82)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(bl.x, bl.y + bl.radius);
      ctx.lineTo(bl.payload.body.position.x, bl.payload.body.position.y);
      ctx.stroke();
    }

    // Balloon body
    ctx.translate(bl.x, bl.y);
    const r = bl.radius;
    const bGrad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r * 1.15);
    bGrad.addColorStop(0, '#FFFFFF');
    bGrad.addColorStop(0.28, bl.color);
    bGrad.addColorStop(1, '#7F1D1D');
    ctx.fillStyle = bGrad;
    ctx.strokeStyle = 'rgba(24, 24, 27, 0.5)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.92, r * 1.08, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tie knot
    ctx.fillStyle = bl.color;
    ctx.beginPath();
    ctx.moveTo(-4, r * 1.06);
    ctx.lineTo(4, r * 1.06);
    ctx.lineTo(0, r * 1.24);
    ctx.closePath();
    ctx.fill();

    // Glossy specular shine
    ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.34, -r * 0.36, r * 0.18, r * 0.32, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawMightyEagle(ctx, eagle, timeSec) {
    if (!eagle || !eagle.active) return;
    ctx.save();
    ctx.translate(eagle.x, eagle.y);
    ctx.rotate(eagle.angle);

    const flap = Math.sin(timeSec * 16) * 28;

    // Supersonic wind cone behind colossal diving eagle
    const coneGrad = ctx.createLinearGradient(-280, 0, 90, 0);
    coneGrad.addColorStop(0, 'rgba(255, 255, 255, 0)');
    coneGrad.addColorStop(1, 'rgba(254, 240, 138, 0.36)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(110, 0);
    ctx.lineTo(-280, -140);
    ctx.lineTo(-280, 140);
    ctx.closePath();
    ctx.fill();

    // Giant majestic upper & lower wings
    ctx.fillStyle = '#3B2314';
    ctx.strokeStyle = '#18181B';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(35, -18);
    ctx.quadraticCurveTo(-55, -175 + flap, -195, -155 + flap * 1.4);
    ctx.quadraticCurveTo(-120, -45, -75, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(25, 18);
    ctx.quadraticCurveTo(-60, 165 - flap, -185, 145 - flap * 1.3);
    ctx.quadraticCurveTo(-110, 45, -75, 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Broad muscular eagle torso
    ctx.fillStyle = '#4A2C1A';
    ctx.beginPath();
    ctx.ellipse(-18, 0, 92, 46, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Iconic snow-white eagle head & ruffled neck feathers
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.arc(62, -4, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Curved golden hooked raptor beak!
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(92, -16);
    ctx.quadraticCurveTo(148, -14, 154, 18);
    ctx.quadraticCurveTo(124, 6, 92, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Fierce eagle eye & golden brow
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(76, -12, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#18181B';
    ctx.beginPath();
    ctx.arc(79, -12, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#18181B';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(58, -24);
    ctx.lineTo(94, -15);
    ctx.stroke();

    ctx.restore();
  }

  function drawCancelZone(ctx, isActive) {
    ctx.save();
    ctx.translate(SLING.X, SLING.Y);
    ctx.beginPath();
    ctx.arc(0, 0, SLING.MIN_PULL + 6, 0, Math.PI * 2);
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = isActive ? 'rgba(220, 38, 38, 0.85)' : 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = isActive ? 2.4 : 1.6;
    ctx.stroke();
    ctx.setLineDash([]);

    if (isActive) {
      ctx.fillStyle = 'rgba(220, 38, 38, 0.14)';
      ctx.fill();
      ctx.font = '700 12px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = 'rgba(24, 24, 27, 0.72)';
      ctx.lineWidth = 3;
      ctx.strokeText('Thả để hủy', 0, -SLING.MIN_PULL - 18);
      ctx.fillText('Thả để hủy', 0, -SLING.MIN_PULL - 18);
    }
    ctx.restore();
  }

  function drawOffscreenBirdPointer(ctx, viewW, viewH, cam, activeBirds) {
    if (!activeBirds || activeBirds.length === 0) return;
    const b = activeBirds[0];
    if (b.dead) return;
    const sx = (b.body.position.x - cam.x) * cam.zoom + viewW / 2;
    const sy = (b.body.position.y - cam.y) * cam.zoom + viewH / 2;
    if (sy >= 12) return; // Bird is already visible inside viewport!

    const px = Math.max(46, Math.min(viewW - 46, sx));
    const py = 62;
    const altMeters = Math.max(1, Math.round((-sy) / 28));
    const cfg = CFG.BIRDS[b.type] || CFG.BIRDS.red;

    ctx.save();
    ctx.translate(px, py);
    // Upward pointer chevron
    ctx.fillStyle = cfg.color;
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(10, 0);
    ctx.lineTo(-10, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Compact badge pill
    roundedRectPath(ctx, -28, 2, 56, 20, 6);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    ctx.fill();
    ctx.strokeStyle = cfg.color;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = '#111827';
    ctx.font = '800 11px "JetBrains Mono", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`↑ ${altMeters}m`, 0, 12);
    ctx.restore();
  }

  function drawEditorOverlay(ctx, ed, timeSec) {
    // Subtle build-zone divider & faint alignment grid
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(ed.minBuildX, 120);
    ctx.lineTo(ed.minBuildX, WORLD.GROUND_Y);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = ed.minBuildX; x <= ed.maxBuildX; x += 48) {
      ctx.moveTo(x, 160);
      ctx.lineTo(x, WORLD.GROUND_Y);
    }
    for (let y = WORLD.GROUND_Y; y >= 160; y -= 48) {
      ctx.moveTo(ed.minBuildX, y);
      ctx.lineTo(ed.maxBuildX, y);
    }
    ctx.stroke();

    // Label build zone
    ctx.font = '700 12px "JetBrains Mono", sans-serif';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillText('VÙNG XÂY PHÁO ĐÀI · Chuột trái: Đặt · Chuột phải: Xóa', ed.minBuildX + 12, 148);

    // Draw blueprint items cleanly
    const bp = ed.blueprint;
    for (let i = 0; i < bp.bumpers.length; i++) {
      const b = bp.bumpers[i];
      drawBumper(ctx, { body: { position: { x: b.x, y: b.y } }, w: b.w, h: b.h, angle: b.angle || 0, compress: 0 });
    }
    for (let i = 0; i < bp.blocks.length; i++) {
      const b = bp.blocks[i];
      const matCfg = CFG.MATERIALS[b.mat] || CFG.MATERIALS.wood;
      drawBlock(
        ctx,
        {
          body: { position: { x: b.x, y: b.y }, angle: b.angle || 0 },
          material: b.mat,
          shape: b.shape || (b.mat === 'boulder' ? 'circle' : 'rect'),
          w: b.w || (b.radius || 24) * 2,
          h: b.h || (b.radius || 24) * 2,
          radius: b.radius || 24,
          hp: matCfg.hp,
          maxHp: matCfg.hp,
          tntFuseMs: 0,
          flashTimer: 0,
        },
        timeSec
      );
    }
    for (let i = 0; i < bp.pigs.length; i++) {
      const p = bp.pigs[i];
      const cfg = CFG.PIGS[p.tier];
      drawPig(
        ctx,
        {
          id: i + 1,
          tier: p.tier,
          body: { position: { x: p.x, y: p.y }, angle: 0 },
          hp: cfg.hp,
          maxHp: cfg.hp,
          flashTimer: 0,
          squash: 0,
        },
        timeSec,
        null,
        0
      );
    }

    // Translucent snapped placement ghost
    if (ed.ghost) {
      const g = ed.ghost;
      ctx.save();
      ctx.globalAlpha = 0.55;
      if (g.kind === 'pig') {
        const cfg = CFG.PIGS[g.tier];
        drawPig(
          ctx,
          { id: 99, tier: g.tier, body: { position: { x: g.x, y: g.y }, angle: 0 }, hp: cfg.hp, maxHp: cfg.hp, flashTimer: 0, squash: 0 },
          timeSec,
          null,
          0
        );
      } else if (g.kind === 'bumper') {
        drawBumper(ctx, { body: { position: { x: g.x, y: g.y } }, w: g.w, h: g.h, angle: g.angle || 0, compress: 0 });
      } else if (g.kind === 'block') {
        const matCfg = CFG.MATERIALS[g.mat] || CFG.MATERIALS.wood;
        drawBlock(
          ctx,
          {
            body: { position: { x: g.x, y: g.y }, angle: 0 },
            material: g.mat,
            shape: g.shape || (g.mat === 'boulder' ? 'circle' : 'rect'),
            w: g.w || (g.radius || 24) * 2,
            h: g.h || (g.radius || 24) * 2,
            radius: g.radius || 24,
            hp: matCfg.hp,
            maxHp: matCfg.hp,
            tntFuseMs: 0,
            flashTimer: 0,
          },
          timeSec
        );
      }
      ctx.restore();
    } else if (ed.isErase && ed.hoverWorld) {
      ctx.strokeStyle = '#DC2626';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(ed.hoverWorld.x, ed.hoverWorld.y, 18, 0, Math.PI * 2);
      ctx.moveTo(ed.hoverWorld.x - 8, ed.hoverWorld.y - 8);
      ctx.lineTo(ed.hoverWorld.x + 8, ed.hoverWorld.y + 8);
      ctx.moveTo(ed.hoverWorld.x + 8, ed.hoverWorld.y - 8);
      ctx.lineTo(ed.hoverWorld.x - 8, ed.hoverWorld.y + 8);
      ctx.stroke();
    }

    ctx.restore();
  }

  return {
    render(ctx, viewW, viewH, state) {
      const {
        cam,
        shakeX,
        shakeY,
        shakeRot,
        timeSec,
        theme,
        gameState,
        reducedMotion,
        lowQuality,
        pigTauntTimer,
        birdCheerTimer,
        editorState,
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
        slingLevel,
        aimDots,
        aiAimDots,
        laserSightActive,
        frostFlashAlpha,
        lastTrailDots,
        currentTrailDots,
        slowMoAlpha,
      } = state;

      // Compute world-space frustum culling window for 60FPS butter-smooth rendering
      const halfWorldW = viewW / (2 * Math.max(0.3, cam.zoom));
      cullLeft = cam.x - halfWorldW - 140;
      cullRight = cam.x + halfWorldW + 140;

      // Screen-space sky, sun/moon/planet, mountains, birds flock & parallax layers
      drawSkyAndParallax(ctx, viewW, viewH, cam, timeSec, theme);

      // Dramatic darkening sky when Mighty Eagle swoops in!
      if (eagle && eagle.skyDim > 0.01) {
        ctx.fillStyle = `rgba(15, 23, 42, ${eagle.skyDim.toFixed(2)})`;
        ctx.fillRect(0, 0, viewW, viewH);
      }

      // World-space transform (additive temporary camera kick + rotation, zero drift!)
      ctx.save();
      ctx.translate(viewW / 2 + shakeX, viewH / 2 + shakeY);
      if (shakeRot && !reducedMotion) ctx.rotate(shakeRot);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-cam.x, -cam.y);

      // Ground + contact shadows + persistent settled debris & scorch craters + drifting ambient motes
      drawGround(ctx, theme);
      if (!editorState) drawContactShadows(ctx, blocks, pigs);
      window.AB.Particles.renderGroundDebris(ctx);
      if (!lowQuality) drawAmbientMotes(ctx, timeSec, theme);

      // Decorative fluttering fortress banners
      if (!editorState && banners) {
        for (let i = 0; i < banners.length; i++) drawBanner(ctx, banners[i], timeSec);
      }

      // Space Gravity Wells & Wind Fans (environmental fields)
      if (!editorState && gravityWells) {
        for (let i = 0; i < gravityWells.length; i++) drawGravityWell(ctx, gravityWells[i], timeSec);
      }
      if (!editorState && fans) {
        for (let i = 0; i < fans.length; i++) drawWindFan(ctx, fans[i], timeSec);
      }

      // Previous shot faint trail, luminous comet tail & current flight trail
      drawTrajectoryDots(ctx, lastTrailDots, 0.4, true, false);
      if (activeBirds.length > 0 && !activeBirds[0].dead && !activeBirds[0].hasImpacted) {
        drawCometTrail(ctx, currentTrailDots, activeBirds[0].type);
      }
      drawTrajectoryDots(ctx, currentTrailDots, 0.85, false, false);

      // Antigravity AI suggested ballistic ghost trajectory (crisp cyan dotted arc)
      if (!sling.isDragging && aiAimDots && aiAimDots.length > 0) {
        ctx.save();
        for (let i = 0; i < aiAimDots.length; i++) {
          const d = aiAimDots[i];
          const frac = i / aiAimDots.length;
          ctx.globalAlpha = Math.max(0.16, 0.85 - frac * 0.55);
          ctx.fillStyle = '#06B6D4';
          ctx.beginPath();
          ctx.arc(d.x, d.y, 4.2 - frac * 1.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#ECFEFF';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
        ctx.restore();
      }

      // Live aiming trajectory arc, power gauge & cancel zone
      if (sling.isDragging) {
        drawCancelZone(ctx, sling.isInCancelZone);
        drawPowerArc(ctx, sling);
        if (aimDots.length > 0) {
          drawTrajectoryDots(ctx, aimDots, 0.95, false, Boolean(laserSightActive));
        }
      }

      // Waiting birds behind slingshot (cheer excitedly when a pig pops!)
      drawWaitingQueue(ctx, birdQueue, timeSec, birdCheerTimer || 0);

      // Compute subtle full-draw hand tension jitter
      const jitterX = sling.jitterX || 0;
      const jitterY = sling.jitterY || 0;

      // Slingshot BACK fork + back band
      drawSlingshotBack(ctx, sling.pouchX + jitterX, sling.pouchY + jitterY, sling.tension);

      // Bird currently seated in the slingshot pouch
      if (loadedBird) {
        drawBird(ctx, sling.birdX + jitterX, sling.birdY + jitterY, sling.birdAngle, loadedBird.type, {
          timeSec,
          isGiant: Boolean(loadedBird.isGiant),
          squash: sling.tension * 0.08,
        });
      }

      // Slingshot FRONT pouch + front band + front fork (evolves with King Sling upgrades!)
      drawSlingshotFront(ctx, sling.pouchX + jitterX, sling.pouchY + jitterY, sling.tension, Boolean(loadedBird), slingLevel || 0);

      // If in Sandbox Editor mode, render static blueprint & placement ghost instead of live physics bodies
      if (editorState) {
        drawEditorOverlay(ctx, editorState, timeSec);
        ctx.restore();
        return;
      }

      // Overhead cuttable chains & floating helium balloons
      if (chains) {
        for (let i = 0; i < chains.length; i++) drawChain(ctx, chains[i]);
      }
      if (balloons) {
        for (let i = 0; i < balloons.length; i++) drawBalloon(ctx, balloons[i]);
      }

      // Spring bumpers
      if (bumpers) {
        for (let i = 0; i < bumpers.length; i++) drawBumper(ctx, bumpers[i]);
      }

      // Blocks & boulders (frustum-culled!)
      for (let i = 0; i < blocks.length; i++) {
        const bl = blocks[i];
        if (bl.dead) continue;
        const bx = bl.body.position.x;
        if (bx < cullLeft - 80 || bx > cullRight + 80) continue;
        drawBlock(ctx, bl, timeSec);
      }

      // Explosion hot shrapnel pellets
      if (shrapnel) {
        for (let i = 0; i < shrapnel.length; i++) {
          if (!shrapnel[i].dead) drawShrapnel(ctx, shrapnel[i]);
        }
      }

      // Danger point for pig panic expressions (flying bird OR primed TNT!)
      let dangerPos = null;
      if (activeBirds.length > 0) {
        const b = activeBirds[0].body;
        const speed = Math.hypot(b.velocity.x, b.velocity.y);
        if (speed > 3.5) dangerPos = b.position;
      }
      if (!dangerPos) {
        for (let i = 0; i < blocks.length; i++) {
          if (!blocks[i].dead && blocks[i].material === 'tnt' && blocks[i].tntFuseMs > 0) {
            dangerPos = blocks[i].body.position;
            break;
          }
        }
      }

      // Pigs (celebrate smugly on Defeat!)
      const effectiveTaunt = gameState === CFG.STATE.DEFEAT ? 1 : (pigTauntTimer || 0);
      for (let i = 0; i < pigs.length; i++) {
        if (!pigs[i].dead) drawPig(ctx, pigs[i], timeSec, dangerPos, effectiveTaunt);
      }

      // Dropped explosive eggs & Golden Duck Rain!
      for (let i = 0; i < eggs.length; i++) {
        if (!eggs[i].dead) drawEgg(ctx, eggs[i]);
      }
      if (ducks) {
        for (let i = 0; i < ducks.length; i++) {
          if (!ducks[i].dead) drawGoldenDuck(ctx, ducks[i]);
        }
      }

      // Render-only high-speed bird afterimages right behind active birds
      if (window.AB.Particles.renderAfterimages) {
        window.AB.Particles.renderAfterimages(ctx);
      }

      // Flying birds
      for (let i = 0; i < activeBirds.length; i++) {
        const b = activeBirds[i];
        if (b.dead) continue;
        const spd = Math.hypot(b.body.velocity.x, b.body.velocity.y);
        drawBird(ctx, b.body.position.x, b.body.position.y, b.body.angle, b.type, {
          radius: b.radius,
          isGiant: Boolean(b.isGiant),
          isFlying: !b.hasImpacted,
          speed: spd,
          abilityUsed: b.abilityUsed,
          fuseRatio: b.fuseTimer > 0 ? 1 : 0,
          timeSec,
          squash: b.squash || 0,
        });
      }

      // Colossal diving Mighty Eagle (rendered above fortress for maximum epic presence!)
      drawMightyEagle(ctx, eagle, timeSec);

      // Pooled particles, comic starbursts & floating score popups
      window.AB.Particles.render(ctx);

      ctx.restore();

      // High-altitude offscreen bird tracking arrow (never lose high-arc shots!)
      if (!editorState) drawOffscreenBirdPointer(ctx, viewW, viewH, cam, activeBirds);

      // Subtle peripheral edge framing foliage (keeps playfield center crystal-clear!)
      if (!lowQuality && theme !== 'space') {
        ctx.save();
        const edgeCol = theme === 'night' ? 'rgba(15, 32, 26, 0.32)' : 'rgba(38, 72, 28, 0.24)';
        ctx.fillStyle = edgeCol;
        ctx.beginPath();
        ctx.arc(-8, viewH + 8, 52, Math.PI * 1.5, Math.PI * 2);
        ctx.arc(36, viewH + 14, 34, Math.PI, Math.PI * 2);
        ctx.arc(viewW + 8, viewH + 8, 52, Math.PI, Math.PI * 1.5);
        ctx.arc(viewW - 36, viewH + 14, 34, Math.PI, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Mighty Eagle blinding seismic impact flash (suppressed under Reduced Motion)
      if (!reducedMotion && eagle && eagle.flashAlpha > 0.01) {
        ctx.fillStyle = `rgba(255, 251, 235, ${eagle.flashAlpha.toFixed(2)})`;
        ctx.fillRect(0, 0, viewW, viewH);
      }

      // Blizzard Frost spell brief crystal shimmer overlay (suppressed under Reduced Motion)
      if (!reducedMotion && frostFlashAlpha > 0.01) {
        ctx.fillStyle = `rgba(186, 230, 253, ${(0.34 * frostFlashAlpha).toFixed(2)})`;
        ctx.fillRect(0, 0, viewW, viewH);
      }

      // Subtle cinematic vignette during dramatic slow-motion
      if (slowMoAlpha > 0.01) {
        const vig = ctx.createRadialGradient(
          viewW / 2,
          viewH / 2,
          Math.min(viewW, viewH) * 0.28,
          viewW / 2,
          viewH / 2,
          Math.max(viewW, viewH) * 0.72
        );
        vig.addColorStop(0, 'rgba(17, 24, 39, 0)');
        vig.addColorStop(1, `rgba(17, 24, 39, ${0.26 * slowMoAlpha})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, viewW, viewH);
      }
    },
  };
})();
