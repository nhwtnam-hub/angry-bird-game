// Hand-crafted Angry Birds levels with exact ground-up structural stacking
// Coordinates use y relative to GROUND_Y (bottom-up offsets via helper functions)
window.AB = window.AB || {};

(function () {
  const G = window.AB.CONFIG.WORLD.GROUND_Y;

  // Helper: create a block whose bottom rests at `groundOffset` above ground
  function block(mat, cx, bottomOffset, w, h, angle = 0) {
    return {
      mat,
      x: cx,
      y: G - bottomOffset - h / 2,
      w,
      h,
      angle,
    };
  }

  // Helper: create a pig whose bottom rests at `bottomOffset` above ground
  function pig(tier, cx, bottomOffset) {
    const r = window.AB.CONFIG.PIGS[tier].radius;
    return {
      tier,
      x: cx,
      y: G - bottomOffset - r,
    };
  }

  // Helper: create a TNT crate (48x48)
  function tnt(cx, bottomOffset) {
    return block('tnt', cx, bottomOffset, 48, 48);
  }

  // Helper: create a rolling heavy stone boulder
  function boulder(cx, bottomOffset, radius = 26) {
    return {
      mat: 'boulder',
      shape: 'circle',
      x: cx,
      y: G - bottomOffset - radius,
      radius,
    };
  }

  // Helper: create a static coiled spring pad (angle in radians; 0 = flat upward)
  function bumper(cx, bottomOffset, w = 78, h = 20, angle = 0) {
    return {
      x: cx,
      y: G - bottomOffset - h / 2,
      w,
      h,
      angle,
    };
  }

  // Helper: create a hidden collectible Golden Egg
  function goldenEgg(cx, bottomOffset) {
    return {
      mat: 'golden_egg',
      shape: 'circle',
      x: cx,
      y: G - bottomOffset - 16,
      radius: 16,
    };
  }

  // Helper: create a directional Wind Fan updraft/gust zone
  function fan(cx, bottomOffset, dirX = 0, dirY = -1, range = 360, width = 105, force = 0.0046) {
    const len = Math.hypot(dirX, dirY) || 1;
    return {
      x: cx,
      y: G - bottomOffset - 18,
      dirX: dirX / len,
      dirY: dirY / len,
      range,
      width,
      force,
    };
  }

  // Helper: create a circular Space Gravity Well (Angry Birds Space style!)
  function gravityWell(cx, y, radius = 210, coreRadius = 38, strength = 0.0052) {
    return { x: cx, y, radius, coreRadius, strength };
  }

  // Helper: create a floating helium balloon tethered to a hanging TNT crate!
  function balloonTnt(cx, balloonBottomOffset, ropeLen = 84, color = '#EF4444') {
    const by = G - balloonBottomOffset;
    return {
      x: cx,
      y: by,
      ropeLen,
      color,
      payload: { mat: 'tnt', x: cx, y: by + ropeLen, w: 48, h: 48, angle: 0 },
    };
  }

  // Helper: create a fluttering decorative castle banner flag
  function banner(cx, bottomOffset, color = '#DC2626') {
    return { x: cx, y: G - bottomOffset, color };
  }

  // Helper: create a cuttable chain hanging a boulder or block from an overhead iron anchor
  function hangingBoulder(anchorX, anchorBottomOffset, ropeLen, radius = 25) {
    const anchorY = G - anchorBottomOffset;
    return {
      anchorX,
      anchorY,
      ropeLen,
      payload: {
        mat: 'boulder',
        shape: 'circle',
        x: anchorX,
        y: anchorY + ropeLen,
        radius,
      },
    };
  }

  window.AB.LEVELS = [
    // =========================================================================
    // LEVEL 1: First Outpost (Classic Wood Tower)
    // =========================================================================
    {
      id: 1,
      name: 'Đồi Cỏ Đầu Tiên',
      subtitle: 'Làm quen lực kéo và điểm yếu kết cấu gỗ',
      theme: 'morning',
      challenge: { type: 'max_birds', max: 1, label: 'Thắng chỉ với tối đa 1 chim' },
      birds: ['red', 'red', 'red'],
      stars: [14000, 24000, 32000],
      focusX: 1280,
      blocks: [
        // Left & right foundation stone plinths
        block('stone', 1170, 0, 56, 26),
        block('stone', 1370, 0, 56, 26),

        // Ground floor wood pillars
        block('wood', 1170, 26, 22, 110),
        block('wood', 1370, 26, 22, 110),
        // First lintel beam
        block('wood', 1270, 136, 246, 22),

        // Second floor ice & wood frame
        block('ice', 1205, 158, 20, 92),
        block('ice', 1335, 158, 20, 92),
        block('wood', 1270, 250, 176, 20),

        // Roof cap
        block('wood', 1230, 270, 18, 60),
        block('wood', 1310, 270, 18, 60),
        block('wood', 1270, 330, 116, 18),

        // Guard crate on the left
        block('wood', 1055, 0, 44, 44),
        block('ice', 1055, 44, 38, 38),
      ],
      pigs: [
        pig('small', 1270, 0),
        pig('small', 1270, 158),
      ],
    },

    // =========================================================================
    // LEVEL 2: Glass Greenhouse (Ice & Blue Split Showcase)
    // =========================================================================
    {
      id: 2,
      name: 'Nhà Kính Băng Giá',
      subtitle: 'Nhấn giữa không trung để Chim Xanh tách làm 3, xuyên tan lớp băng',
      theme: 'morning',
      challenge: { type: 'max_birds', max: 2, label: 'Thắng với tối đa 2 chim' },
      birds: ['blue', 'blue', 'red'],
      stars: [20000, 30000, 38000],
      focusX: 1320,
      blocks: [
        // Front ice wall shield
        block('ice', 1110, 0, 20, 110),
        block('ice', 1110, 110, 20, 90),

        // Left & right greenhouse bays (continuous ice beam across 3 pillars)
        block('wood', 1185, 0, 20, 100),
        block('ice', 1315, 0, 20, 100),
        block('wood', 1445, 0, 20, 100),
        block('ice', 1315, 100, 290, 20),

        // Upper glass pavilion
        block('ice', 1215, 120, 18, 94),
        block('ice', 1315, 120, 18, 94),
        block('ice', 1415, 120, 18, 94),
        block('wood', 1315, 214, 232, 18),

        // Top skylight tower
        block('ice', 1275, 232, 18, 80),
        block('ice', 1355, 232, 18, 80),
        block('ice', 1315, 312, 116, 18),
        goldenEgg(1315, 330),
      ],
      pigs: [
        pig('small', 1250, 0),
        pig('small', 1385, 0),
        pig('medium', 1315, 232),
      ],
    },

    // =========================================================================
    // LEVEL 3: Timber Fortress (Yellow Dash Showcase)
    // =========================================================================
    {
      id: 3,
      name: 'Pháo Đài Gỗ Sồi',
      subtitle: 'Dùng Chim Vàng tăng tốc phá toang trụ gỗ chịu lực',
      theme: 'sunset',
      challenge: { type: 'max_birds', max: 2, label: 'Thắng với tối đa 2 chim' },
      birds: ['yellow', 'yellow', 'red', 'blue'],
      stars: [26000, 38000, 48000],
      focusX: 1360,
      blocks: [
        // Outer wooden barricade
        block('wood', 1100, 0, 24, 116),
        block('wood', 1160, 0, 24, 116),
        block('wood', 1130, 116, 98, 22),
        block('wood', 1130, 138, 22, 82),

        // Main timber keep — floor 1 (continuous timber lintel over 3 pillars for rock-solid stability)
        block('wood', 1250, 0, 24, 120),
        block('wood', 1370, 0, 24, 120),
        block('wood', 1490, 0, 24, 120),
        block('wood', 1370, 120, 272, 22),

        // Floor 2
        block('wood', 1270, 142, 22, 106),
        block('wood', 1470, 142, 22, 106),
        block('wood', 1370, 248, 232, 22),

        // Watchtower floor 3
        block('ice', 1315, 270, 20, 86),
        block('ice', 1425, 270, 20, 86),
        block('wood', 1370, 356, 146, 20),
      ],
      bumpers: [
        // Angled spring pad in front of barricade for slick trick shots!
        bumper(940, 0, 84, 20, -0.22),
      ],
      balloons: [
        balloonTnt(1595, 360, 74, '#EF4444'),
      ],
      banners: [
        banner(1370, 376, '#EA580C'),
      ],
      pigs: [
        pig('small', 1310, 0),
        pig('small', 1430, 0),
        pig('medium', 1370, 142),
        pig('small', 1370, 270),
      ],
    },

    // =========================================================================
    // LEVEL 4: Stone & TNT Bastion (Bomb Bird + Chain Reaction)
    // =========================================================================
    {
      id: 4,
      name: 'Kho Đá & Thuốc Nổ',
      subtitle: 'Chim Bom đập nát tường đá và kích hoạt phản ứng dây chuyền TNT',
      theme: 'sunset',
      challenge: { type: 'all_tnt', label: 'Kích nổ toàn bộ thùng TNT' },
      birds: ['black', 'yellow', 'black', 'red'],
      stars: [28000, 42000, 52000],
      focusX: 1380,
      blocks: [
        // Heavy stone outer wall
        block('stone', 1150, 0, 30, 120),
        block('stone', 1150, 120, 30, 96),
        block('stone', 1150, 216, 46, 22),

        // Left & right bunker chambers (continuous stone-reinforced lintel)
        block('stone', 1240, 0, 26, 118),
        block('stone', 1365, 0, 26, 118),
        block('stone', 1490, 0, 26, 118),
        block('stone', 1365, 118, 286, 24),
        tnt(1302, 0),

        // Upper stone bridge + TNT
        block('wood', 1255, 142, 22, 100),
        block('stone', 1475, 142, 24, 100),
        block('stone', 1365, 242, 256, 24),
        tnt(1425, 142),

        // Top turret
        block('wood', 1315, 266, 20, 78),
        block('wood', 1415, 266, 20, 78),
        block('wood', 1365, 344, 138, 20),

        // Heavy rolling boulder perched atop the stone bastion!
        boulder(1150, 238, 24),
        goldenEgg(1365, 364),
      ],
      balloons: [
        balloonTnt(1615, 340, 76, '#F59E0B'),
      ],
      banners: [
        banner(1150, 238, '#B91C1C'),
      ],
      pigs: [
        pig('medium', 1430, 0),
        pig('small', 1340, 142),
        pig('medium', 1365, 266),
        pig('small', 1575, 0),
      ],
    },

    // =========================================================================
    // LEVEL 5: Twin Towers & Sunken Vault (White Matilda Egg Drop Showcase)
    // =========================================================================
    {
      id: 5,
      name: 'Tháp Đôi Hầm Sâu',
      subtitle: 'Bay cao qua tháp đôi và nhấn thả trứng nổ bằng Chim Trắng',
      theme: 'night',
      challenge: { type: 'cut_chain', label: 'Cắt đứt dây xích đá lăn' },
      birds: ['white', 'white', 'blue', 'black'],
      stars: [30000, 44000, 56000],
      focusX: 1390,
      blocks: [
        // Left tall guard tower
        block('stone', 1140, 0, 26, 120),
        block('stone', 1240, 0, 26, 120),
        block('wood', 1190, 120, 134, 22),
        block('wood', 1145, 142, 22, 110),
        block('wood', 1235, 142, 22, 110),
        block('wood', 1190, 252, 124, 20),
        block('ice', 1155, 272, 18, 84),
        block('ice', 1225, 272, 18, 84),
        block('wood', 1190, 356, 104, 18),

        // Center sunken courtyard (protected from low flat shots!)
        tnt(1365, 0),
        block('ice', 1300, 0, 18, 70),
        block('ice', 1430, 0, 18, 70),
        block('ice', 1365, 70, 156, 18),

        // Right tall guard tower
        block('stone', 1490, 0, 26, 120),
        block('stone', 1590, 0, 26, 120),
        block('wood', 1540, 120, 134, 22),
        block('wood', 1495, 142, 22, 110),
        block('wood', 1585, 142, 22, 110),
        block('wood', 1540, 252, 124, 20),
        block('ice', 1505, 272, 18, 84),
        block('ice', 1575, 272, 18, 84),
        block('wood', 1540, 356, 104, 18),
      ],
      chains: [
        // Cuttable hanging boulder poised directly above the sunken TNT courtyard!
        hangingBoulder(1365, 450, 115, 26),
      ],
      pigs: [
        pig('small', 1190, 0),
        pig('small', 1190, 142),
        pig('medium', 1365, 88),
        pig('small', 1540, 0),
        pig('small', 1540, 142),
      ],
    },

    // =========================================================================
    // LEVEL 6: King Pig's Citadel (Grand Finale — Full Squad!)
    // =========================================================================
    {
      id: 6,
      name: 'Thành Trì Vua Heo',
      subtitle: 'Huy động toàn bộ biệt đội đánh sập cung điện của Vua Heo',
      theme: 'night',
      challenge: { type: 'max_birds', max: 3, label: 'Hạ Vua Heo trong tối đa 3 chim' },
      birds: ['yellow', 'blue', 'white', 'black', 'red'],
      stars: [38000, 56000, 72000],
      focusX: 1430,
      blocks: [
        // Forward gatehouse
        block('stone', 1070, 0, 26, 108),
        block('wood', 1170, 0, 24, 108),
        block('wood', 1120, 108, 136, 22),
        block('ice', 1085, 130, 18, 84),
        block('ice', 1155, 130, 18, 84),
        block('wood', 1120, 214, 108, 18),

        // Main Citadel — Ground Floor (3 bays, flush non-overlapping masonry)
        block('stone', 1245, 0, 26, 124),
        block('stone', 1385, 0, 26, 124),
        block('stone', 1525, 0, 26, 124),
        block('stone', 1665, 0, 26, 124),
        block('stone', 1309, 124, 148, 24),
        block('stone', 1455, 124, 136, 24),
        block('stone', 1601, 124, 148, 24),

        // TNT nestled inside left & right ground bays
        tnt(1315, 0),
        tnt(1595, 0),

        // Main Citadel — Second Floor (Throne Room)
        block('wood', 1280, 148, 24, 120),
        block('wood', 1455, 148, 24, 120),
        block('wood', 1630, 148, 24, 120),
        block('wood', 1361, 268, 184, 22),
        block('wood', 1549, 268, 184, 22),

        // Upper Crystal Conservatory (King Pig's Throne!)
        block('ice', 1360, 290, 20, 104),
        block('ice', 1550, 290, 20, 104),
        block('wood', 1455, 394, 224, 22),

        // Crown spire
        block('wood', 1405, 416, 20, 74),
        block('wood', 1505, 416, 20, 74),
        block('stone', 1455, 490, 134, 20),
        boulder(1455, 510, 22),
        goldenEgg(1120, 232),
      ],
      bumpers: [
        bumper(930, 0, 82, 20, -0.25),
      ],
      chains: [
        hangingBoulder(1755, 420, 110, 24),
      ],
      balloons: [
        balloonTnt(1205, 420, 76, '#EC4899'),
      ],
      banners: [
        banner(1120, 232, '#DC2626'),
        banner(1455, 510, '#EAB308'),
      ],
      pigs: [
        pig('small', 1120, 0),
        pig('medium', 1455, 0),
        pig('small', 1365, 148),
        pig('small', 1545, 148),
        pig('king', 1455, 290),
      ],
    },

    // =========================================================================
    // LEVEL 7: Windmill Gusts (Hal Boomerang + Terence + Wind Fans!)
    // =========================================================================
    {
      id: 7,
      name: 'Pháo Đài Cuồng Phong',
      subtitle: 'Tận dụng Quạt Gió bay qua tường đá, rồi quay ngược Chim Boomerang đánh úp!',
      theme: 'sunset',
      challenge: { type: 'max_birds', max: 2, label: 'Đánh sập pháo đài chỉ với tối đa 2 chim' },
      birds: ['green', 'terence', 'green', 'yellow', 'black'],
      stars: [36000, 52000, 68000],
      focusX: 1380,
      fans: [
        fan(965, 0, 0.25, -1, 440, 118, 0.0052),
      ],
      banners: [
        banner(1170, 294, '#D97706'),
      ],
      blocks: [
        // Thick frontal stone shield (hard from the front, wide open from behind!)
        block('stone', 1170, 0, 34, 136),
        block('stone', 1170, 136, 34, 136),
        block('stone', 1170, 272, 52, 22),

        // Rear wooden chambers — super vulnerable to Hal Boomerang hooking from the right!
        block('wood', 1300, 0, 22, 120),
        block('wood', 1430, 0, 22, 120),
        block('wood', 1560, 0, 22, 120),
        block('wood', 1430, 120, 294, 22),
        tnt(1365, 0),

        // Second floor glass & timber gallery
        block('ice', 1320, 142, 20, 100),
        block('ice', 1430, 142, 20, 100),
        block('ice', 1540, 142, 20, 100),
        block('wood', 1430, 242, 256, 20),
        tnt(1495, 142),

        // Upper lookout
        block('wood', 1380, 262, 20, 82),
        block('wood', 1480, 262, 20, 82),
        block('wood', 1430, 344, 136, 18),
        goldenEgg(1430, 362),
      ],
      pigs: [
        pig('medium', 1495, 0),
        pig('small', 1375, 142),
        pig('small', 1430, 262),
        pig('medium', 1645, 0),
      ],
    },

    // =========================================================================
    // LEVEL 8: Cosmic Citadel (Angry Birds Space Low-G + Gravity Well + Boss!)
    // =========================================================================
    {
      id: 8,
      name: 'Trạm Vũ Trụ Heo Vua',
      subtitle: 'Trọng lực thấp ngoài không gian — mượn lực hút hành tinh để hạ Vua Heo!',
      theme: 'space',
      gravityY: 0.58,
      challenge: { type: 'all_tnt', label: 'Kích nổ cả 2 lõi năng lượng TNT ngoài vũ trụ' },
      birds: ['terence', 'green', 'blue', 'black', 'white'],
      stars: [42000, 62000, 80000],
      focusX: 1410,
      gravityWells: [
        gravityWell(1040, 390, 215, 36, 0.0044),
      ],
      bumpers: [
        bumper(940, 0, 86, 20, -0.2),
      ],
      blocks: [
        // Outer crystal shield
        block('ice', 1175, 0, 22, 118),
        block('ice', 1175, 118, 22, 104),

        // Cosmic Base — Ground Floor
        block('stone', 1270, 0, 26, 126),
        block('stone', 1410, 0, 26, 126),
        block('stone', 1550, 0, 26, 126),
        block('stone', 1690, 0, 26, 126),
        block('stone', 1334, 126, 148, 24),
        block('stone', 1480, 126, 136, 24),
        block('stone', 1626, 126, 148, 24),
        tnt(1340, 0),
        tnt(1620, 0),

        // Second Floor Command Deck
        block('wood', 1310, 150, 24, 116),
        block('wood', 1480, 150, 24, 116),
        block('wood', 1650, 150, 24, 116),
        block('wood', 1480, 266, 376, 22),

        // King Pig's Space Dome
        block('ice', 1390, 288, 20, 108),
        block('ice', 1570, 288, 20, 108),
        block('stone', 1480, 396, 224, 22),
        goldenEgg(1480, 418),
      ],
      pigs: [
        pig('medium', 1480, 0),
        pig('small', 1395, 150),
        pig('small', 1565, 150),
        pig('king', 1480, 288),
        pig('small', 1765, 0),
      ],
    },

    // =========================================================================
    // LEVEL 9: Crystal Cavern (Ice Bridges + Double Spring Trick-Shot + Chain Trap!)
    // =========================================================================
    {
      id: 9,
      name: 'Hầm Mỏ Pha Lê',
      subtitle: 'Tận dụng 2 bệ lò xo bật nảy và cắt dây xích phá sập hầm mỏ băng',
      theme: 'night',
      challenge: { type: 'cut_chain', label: 'Cắt đứt dây xích đá lăn giữa hầm băng' },
      birds: ['blue', 'green', 'yellow', 'black', 'terence'],
      stars: [40000, 58000, 74000],
      focusX: 1410,
      bumpers: [
        bumper(890, 0, 82, 20, -0.24),
        bumper(1055, 0, 76, 20, -0.18),
      ],
      chains: [
        hangingBoulder(1455, 430, 115, 26),
      ],
      balloons: [
        balloonTnt(1760, 355, 76, '#3B82F6'),
      ],
      banners: [
        banner(1305, 258, '#0EA5E9'),
      ],
      blocks: [
        // Front crystal barrier
        block('ice', 1155, 0, 22, 118),
        block('ice', 1155, 118, 22, 102),

        // Left crystal cavern tower (flush masonry)
        block('stone', 1245, 0, 24, 120),
        block('stone', 1365, 0, 24, 120),
        block('ice', 1305, 120, 148, 22),
        block('ice', 1255, 142, 20, 96),
        block('ice', 1355, 142, 20, 96),
        block('wood', 1305, 238, 128, 20),
        tnt(1305, 142),
        boulder(1305, 258, 22),

        // Center crystal plinth directly below hanging boulder
        block('ice', 1455, 0, 118, 20),

        // Right crystal vault
        block('stone', 1545, 0, 26, 120),
        block('stone', 1685, 0, 26, 120),
        block('stone', 1615, 120, 170, 24),
        block('ice', 1560, 144, 20, 96),
        block('ice', 1670, 144, 20, 96),
        block('ice', 1615, 240, 138, 20),
        goldenEgg(1615, 260),
      ],
      pigs: [
        pig('small', 1305, 0),
        pig('medium', 1455, 20),
        pig('medium', 1615, 0),
        pig('small', 1615, 144),
        pig('small', 1760, 0),
      ],
    },

    // =========================================================================
    // LEVEL 10: Golden Sky Fortress (Grand Finale — Full 7-Bird Squad + All Mechanics!)
    // =========================================================================
    {
      id: 10,
      name: 'Đế Chế Hoàng Kim',
      subtitle: 'Đại chiến tổng lực — huy động đủ 7 chiến binh đánh sập kinh thành Vua Heo!',
      theme: 'morning',
      challenge: { type: 'max_birds', max: 4, label: 'Chinh phục kinh thành trong tối đa 4 chim' },
      birds: ['terence', 'yellow', 'blue', 'white', 'green', 'black', 'red'],
      stars: [52000, 74000, 96000],
      focusX: 1450,
      fans: [
        fan(920, 0, 0.22, -1, 440, 112, 0.005),
      ],
      bumpers: [
        bumper(1035, 0, 78, 20, -0.22),
      ],
      chains: [
        hangingBoulder(1258, 430, 110, 24),
      ],
      balloons: [
        balloonTnt(1805, 370, 74, '#F59E0B'),
      ],
      banners: [
        banner(1185, 236, '#DC2626'),
        banner(1415, 422, '#EAB308'),
        banner(1605, 422, '#EAB308'),
      ],
      blocks: [
        // Forward watchtower
        block('wood', 1145, 0, 22, 114),
        block('wood', 1225, 0, 22, 114),
        block('wood', 1185, 114, 108, 20),
        block('ice', 1145, 134, 18, 84),
        block('ice', 1225, 134, 18, 84),
        block('ice', 1185, 218, 104, 18),
        tnt(1185, 134),

        // Grand Imperial Citadel — Ground Floor (3 flush stone bays)
        block('stone', 1300, 0, 26, 124),
        block('stone', 1440, 0, 26, 124),
        block('stone', 1580, 0, 26, 124),
        block('stone', 1720, 0, 26, 124),
        block('stone', 1364, 124, 148, 24),
        block('stone', 1510, 124, 136, 24),
        block('stone', 1656, 124, 148, 24),
        tnt(1370, 0),
        tnt(1650, 0),

        // Second Floor — Royal Guard Hall
        block('wood', 1340, 148, 24, 118),
        block('wood', 1510, 148, 24, 118),
        block('wood', 1680, 148, 24, 118),
        block('wood', 1423, 266, 170, 22),
        block('wood', 1597, 266, 170, 22),

        // Third Floor — Crystal Throne Spire
        block('ice', 1415, 288, 20, 112),
        block('ice', 1605, 288, 20, 112),
        block('stone', 1510, 400, 226, 22),
        goldenEgg(1510, 422),
      ],
      pigs: [
        pig('small', 1185, 0),
        pig('medium', 1510, 0),
        pig('medium', 1425, 148),
        pig('medium', 1595, 148),
        pig('king', 1510, 288),
      ],
    },
  ];
})();
