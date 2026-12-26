// Sandbox Level Editor controller (Single Responsibility module)
window.AB = window.AB || {};

window.AB.Editor = (function () {
  const CFG = window.AB.CONFIG;
  const G = CFG.WORLD.GROUND_Y;
  const STORAGE_KEY = 'ab_custom_level_v1';
  const MIN_BUILD_X = 740;
  const MAX_BUILD_X = 1920;
  const GRID_SNAP = 8;

  const TOOLS = [
    { id: 'wood_v', label: 'Trụ Gỗ', kind: 'block', mat: 'wood', w: 22, h: 104 },
    { id: 'wood_h', label: 'Xà Gỗ', kind: 'block', mat: 'wood', w: 136, h: 22 },
    { id: 'ice_v', label: 'Trụ Băng', kind: 'block', mat: 'ice', w: 20, h: 96 },
    { id: 'stone_v', label: 'Trụ Đá', kind: 'block', mat: 'stone', w: 26, h: 112 },
    { id: 'boulder', label: 'Đá Lăn', kind: 'block', mat: 'boulder', shape: 'circle', radius: 24 },
    { id: 'tnt', label: 'TNT', kind: 'block', mat: 'tnt', w: 48, h: 48 },
    { id: 'egg', label: 'Trứng Vàng', kind: 'block', mat: 'golden_egg', shape: 'circle', radius: 16 },
    { id: 'bumper', label: 'Lò Xo', kind: 'bumper', w: 80, h: 20, angle: -0.22 },
    { id: 'pig_s', label: 'Heo Nhỏ', kind: 'pig', tier: 'small', radius: 20 },
    { id: 'pig_m', label: 'Heo Lính', kind: 'pig', tier: 'medium', radius: 26 },
    { id: 'pig_k', label: 'Vua Heo', kind: 'pig', tier: 'king', radius: 34 },
    { id: 'erase', label: 'Xóa', kind: 'erase' },
  ];

  let active = false;
  let selectedToolId = 'wood_v';
  let hoverWorld = null;
  let blueprint = loadSavedBlueprint();

  function createStarterBlueprint() {
    return {
      theme: 'morning',
      blocks: [
        { mat: 'stone', x: 1180, y: G - 56, w: 26, h: 112 },
        { mat: 'stone', x: 1320, y: G - 56, w: 26, h: 112 },
        { mat: 'wood', x: 1250, y: G - 123, w: 168, h: 22 },
        { mat: 'wood', x: 1200, y: G - 186, w: 22, h: 104 },
        { mat: 'wood', x: 1300, y: G - 186, w: 22, h: 104 },
        { mat: 'wood', x: 1250, y: G - 249, w: 136, h: 22 },
        { mat: 'tnt', x: 1110, y: G - 24, w: 48, h: 48 },
      ],
      bumpers: [],
      pigs: [
        { tier: 'small', x: 1250, y: G - 20 },
        { tier: 'king', x: 1250, y: G - 134 - 34 },
      ],
    };
  }

  function loadSavedBlueprint() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.blocks) && Array.isArray(parsed.pigs)) {
          return {
            theme: parsed.theme || 'morning',
            blocks: parsed.blocks,
            bumpers: Array.isArray(parsed.bumpers) ? parsed.bumpers : [],
            pigs: parsed.pigs,
          };
        }
      }
    } catch (_) {}
    return createStarterBlueprint();
  }

  function saveBlueprint() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(blueprint));
    } catch (_) {}
  }

  function snap(v) {
    return Math.round(v / GRID_SNAP) * GRID_SNAP;
  }

  function getSelectedTool() {
    return TOOLS.find((t) => t.id === selectedToolId) || TOOLS[0];
  }

  function clampPlacement(wx, wy, tool) {
    const x = Math.max(MIN_BUILD_X, Math.min(MAX_BUILD_X, snap(wx)));
    const halfH = tool.radius || (tool.h ? tool.h / 2 : 24);
    const maxY = G - halfH;
    const y = Math.min(maxY, Math.max(160, snap(wy)));
    return { x, y };
  }

  function eraseAt(wx, wy) {
    // Check pigs first
    for (let i = blueprint.pigs.length - 1; i >= 0; i--) {
      const p = blueprint.pigs[i];
      const r = CFG.PIGS[p.tier].radius;
      if (Math.hypot(wx - p.x, wy - p.y) <= r + 10) {
        blueprint.pigs.splice(i, 1);
        saveBlueprint();
        return true;
      }
    }
    // Check bumpers
    for (let i = blueprint.bumpers.length - 1; i >= 0; i--) {
      const bp = blueprint.bumpers[i];
      if (Math.abs(wx - bp.x) <= bp.w / 2 + 10 && Math.abs(wy - bp.y) <= bp.h / 2 + 12) {
        blueprint.bumpers.splice(i, 1);
        saveBlueprint();
        return true;
      }
    }
    // Check blocks
    for (let i = blueprint.blocks.length - 1; i >= 0; i--) {
      const b = blueprint.blocks[i];
      const hw = b.radius || b.w / 2;
      const hh = b.radius || b.h / 2;
      if (Math.abs(wx - b.x) <= hw + 8 && Math.abs(wy - b.y) <= hh + 8) {
        blueprint.blocks.splice(i, 1);
        saveBlueprint();
        return true;
      }
    }
    return false;
  }

  function placeAt(wx, wy) {
    const tool = getSelectedTool();
    if (tool.kind === 'erase') {
      return eraseAt(wx, wy);
    }
    const pos = clampPlacement(wx, wy, tool);
    if (tool.kind === 'block') {
      const item =
        tool.shape === 'circle'
          ? { mat: tool.mat, shape: 'circle', x: pos.x, y: pos.y, radius: tool.radius }
          : { mat: tool.mat, x: pos.x, y: pos.y, w: tool.w, h: tool.h, angle: 0 };
      blueprint.blocks.push(item);
    } else if (tool.kind === 'bumper') {
      blueprint.bumpers.push({ x: pos.x, y: pos.y, w: tool.w, h: tool.h, angle: tool.angle || 0 });
    } else if (tool.kind === 'pig') {
      blueprint.pigs.push({ tier: tool.tier, x: pos.x, y: pos.y });
    }
    saveBlueprint();
    return true;
  }

  function buildPlayableLevel() {
    // Ensure at least 1 pig exists so custom level is always playable
    const pigsCopy =
      blueprint.pigs.length > 0
        ? blueprint.pigs.map((p) => ({ ...p }))
        : [{ tier: 'small', x: 1250, y: G - 20 }];
    return {
      id: 'custom',
      isCustom: true,
      name: 'Màn Tự Tạo (Sandbox)',
      subtitle: 'Công trình do bạn thiết kế',
      theme: blueprint.theme || 'morning',
      gravityY: blueprint.theme === 'space' ? 0.58 : undefined,
      birds: ['red', 'yellow', 'blue', 'green', 'black', 'terence'],
      stars: [15000, 30000, 45000],
      focusX: 1260,
      blocks: blueprint.blocks.map((b) => ({ ...b })),
      bumpers: blueprint.bumpers.map((bp) => ({ ...bp })),
      chains: [],
      pigs: pigsCopy,
    };
  }

  return {
    TOOLS,
    MIN_BUILD_X,
    MAX_BUILD_X,

    isActive() {
      return active;
    },

    setActive(val) {
      active = Boolean(val);
      if (!active) hoverWorld = null;
    },

    getSelectedToolId() {
      return selectedToolId;
    },

    setSelectedToolId(id) {
      selectedToolId = id;
    },

    getTheme() {
      return blueprint.theme || 'morning';
    },

    setTheme(theme) {
      blueprint.theme = theme;
      saveBlueprint();
    },

    setHoverWorld(pt) {
      hoverWorld = pt;
    },

    getOverlayState() {
      if (!active) return null;
      const tool = getSelectedTool();
      let ghost = null;
      if (hoverWorld && tool.kind !== 'erase') {
        const pos = clampPlacement(hoverWorld.x, hoverWorld.y, tool);
        ghost = { ...tool, x: pos.x, y: pos.y };
      }
      return {
        minBuildX: MIN_BUILD_X,
        maxBuildX: MAX_BUILD_X,
        blueprint,
        ghost,
        isErase: tool.kind === 'erase',
        hoverWorld,
      };
    },

    handleClick(wx, wy, isRightClick) {
      if (!active) return false;
      if (isRightClick) return eraseAt(wx, wy);
      return placeAt(wx, wy);
    },

    clearAll() {
      blueprint.blocks = [];
      blueprint.bumpers = [];
      blueprint.pigs = [];
      saveBlueprint();
    },

    resetTemplate() {
      blueprint = createStarterBlueprint();
      saveBlueprint();
    },

    buildPlayableLevel,
  };
})();
