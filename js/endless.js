// Procedural Endless Tower Rush Generator (100% flush, stable architecture)
window.AB = window.AB || {};

window.AB.Endless = (function () {
  const G = window.AB.CONFIG.WORLD.GROUND_Y;
  const THEMES = ['morning', 'sunset', 'night', 'space'];
  const BIRD_POOL = ['red', 'yellow', 'blue', 'black', 'white', 'green', 'terence'];

  function block(mat, cx, bottomOffset, w, h) {
    return { mat, x: cx, y: G - bottomOffset - h / 2, w, h, angle: 0 };
  }

  function pig(tier, cx, bottomOffset) {
    const r = window.AB.CONFIG.PIGS[tier].radius;
    return { tier, x: cx, y: G - bottomOffset - r };
  }

  function randPick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function generateWave(waveNum) {
    const theme = THEMES[(waveNum - 1) % THEMES.length];
    const isBossWave = waveNum % 3 === 0;
    const isSpace = theme === 'space';

    const blocks = [];
    const pigs = [];
    const bumpers = [];
    const fans = [];
    const balloons = [];
    const banners = [];
    const gravityWells = [];

    // Scale bay count and tower height cleanly with wave number
    const bayCount = waveNum === 1 ? 2 : Math.min(3, 2 + (waveNum % 2));
    const bayW = 136;
    const startX = 1220;
    const baseMat = waveNum >= 3 ? 'stone' : 'wood';
    const midMat = isSpace ? 'ice' : (waveNum % 2 === 0 ? 'ice' : 'wood');

    // Ground Floor — flush pillars & continuous timber/stone lintel (zero seesaw!)
    const pillarH = 118;
    for (let i = 0; i <= bayCount; i++) {
      blocks.push(block(baseMat, startX + i * bayW, 0, 24, pillarH));
    }
    const totalSpan = bayCount * bayW + 30;
    const centerX = startX + (bayCount * bayW) / 2;
    blocks.push(block(baseMat, centerX, pillarH, totalSpan, 22));

    // Place TNT & pigs safely inside ground bays
    const tntBay = Math.floor(Math.random() * bayCount);
    for (let b = 0; b < bayCount; b++) {
      const bx = startX + b * bayW + bayW / 2;
      if (b === tntBay) {
        blocks.push(block('tnt', bx, 0, 48, 48));
      } else {
        pigs.push(pig(waveNum >= 4 && b === 0 ? 'medium' : 'small', bx, 0));
      }
    }

    // Second Floor
    const f2Base = pillarH + 22;
    const f2H = 104;
    const f2Left = centerX - 102;
    const f2Right = centerX + 102;
    blocks.push(block(midMat, f2Left, f2Base, 22, f2H));
    blocks.push(block(midMat, f2Right, f2Base, 22, f2H));
    blocks.push(block('wood', centerX, f2Base + f2H, 238, 20));

    if (isBossWave) {
      pigs.push(pig('king', centerX, f2Base));
    } else {
      pigs.push(pig('medium', centerX, f2Base));
    }

    // Optional Third Floor Watchtower (from Wave 2+)
    const f3Base = f2Base + f2H + 20;
    if (waveNum >= 2) {
      blocks.push(block('ice', centerX - 58, f3Base, 18, 86));
      blocks.push(block('ice', centerX + 58, f3Base, 18, 86));
      blocks.push(block('wood', centerX, f3Base + 86, 148, 18));
      pigs.push(pig('small', centerX, f3Base));

      // Secret golden egg every even wave
      if (waveNum % 2 === 0) {
        blocks.push({ mat: 'golden_egg', shape: 'circle', x: centerX, y: G - (f3Base + 104) - 16, radius: 16 });
      }
      banners.push({ x: centerX, y: G - (f3Base + 104), color: isBossWave ? '#EAB308' : '#DC2626' });
    } else {
      banners.push({ x: centerX, y: G - f3Base, color: '#EA580C' });
    }

    // Dynamic environmental spice per wave!
    if (waveNum % 2 === 1) {
      bumpers.push({ x: 960, y: G - 10, w: 82, h: 20, angle: -0.22 });
    } else if (!isSpace) {
      fans.push({ x: 970, y: G - 18, dirX: 0.22, dirY: -0.975, range: 400, width: 112, force: 0.005 });
    }

    if (waveNum >= 2) {
      const bx = startX + bayCount * bayW + 105;
      const by = G - 350;
      balloons.push({
        x: bx,
        y: by,
        ropeLen: 74,
        color: randPick(['#EF4444', '#F59E0B', '#EC4899', '#3B82F6']),
        payload: { mat: 'tnt', x: bx, y: by + 74, w: 48, h: 48, angle: 0 },
      });
    }

    if (isSpace) {
      gravityWells.push({ x: 1030, y: 390, radius: 205, coreRadius: 34, strength: 0.0044 });
    }

    // Assemble a fun, varied 5-bird squad for the wave
    const birds = [];
    const guaranteed = isBossWave ? ['terence', 'black', 'green'] : ['yellow', 'blue'];
    for (let i = 0; i < guaranteed.length; i++) birds.push(guaranteed[i]);
    while (birds.length < 5) {
      birds.push(randPick(BIRD_POOL));
    }

    return {
      id: `endless_${waveNum}`,
      isEndless: true,
      waveNum,
      name: isBossWave ? `Tháp Vô Tận · Tầng ${waveNum} (Boss)` : `Tháp Vô Tận · Tầng ${waveNum}`,
      subtitle: isBossWave ? 'Vua Heo xuất trận! Đánh sập để nhận thưởng xu lớn!' : 'Chế độ sinh tồn liên hoàn — càng lên cao càng kịch tính!',
      theme,
      gravityY: isSpace ? 0.58 : undefined,
      birds,
      stars: [18000, 32000, 48000],
      focusX: centerX,
      blocks,
      pigs,
      bumpers,
      fans,
      balloons,
      banners,
      gravityWells,
      chains: [],
    };
  }

  return { generateWave };
})();
