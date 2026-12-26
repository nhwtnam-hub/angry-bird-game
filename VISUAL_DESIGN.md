# Visual Design Direction — Angry Birds (Pháo Đài Heo Xanh)

> **Visual Phrase:** Handcrafted cartoon arcade physics on painted storybook skies — chunky carved-timber frames, glossy 3D enamel buttons, sky-floating outlined scores, and saturated characters with bold ink silhouettes.
> **Concept-Derived Tags:** `storybook-cartoon`, `carved-timber-enamel`, `tactile-arcade`

## Palette Roles (Synced with `window.AB.CONFIG.VISUAL_CONTRACT`)

| Gameplay Role | Primary Hex | Usage |
|---|---|---|
| Protagonist (Birds) | `#D62828` (plus species primaries) | High saturation, thick cartoon ink outline, top-left rim sheen |
| Primary Target (Pigs) | `#73B838` / `#9BE04D` | Bright lime round bodies, reactive panic/taunt faces, micro HP bar when injured |
| Primary Hazard (TNT / Rage) | `#D1493E` / `#EF4444` | Primed crates pulse and draw an exact-radius dashed blast warning ring |
| Primary Reward (Stars / Eggs / Coins) | `#FACC15` / `#FFD426` | Golden glow halos, radial confetti bursts, gold upgrade trim on slingshot |
| Handcrafted Game UI | `#8A4D22` carved oak / `#FFF6DF` parchment / `#2EA822` glossy emerald / `#2C1609` ink | 3D beveled arcade buttons with press-down depth, 5×2 sky-painted level grid, illustrated multicolor spell icons |

## Composition & Readability Rules

- **Clear Center Playfield:** Ambient hills, snow-capped peaks, and corner foliage framing live on the periphery; no heavy visual noise behind tower silhouettes.
- **Non-Overlapping Notice Stack:** Destructometer, Boss HP Bar, Combo Badge, and Event Banner occupy a single vertical flexbox column (`#hud-center`) so coinciding notices never overlap.
- **Popup Coalescing & Safe Bounds:** Rapid chain score popups within `82px` / `0.34s` fold into one growing running total and clamp inside world Y `118..740` (never drifting under top/bottom HUD).
- **Runtime Contract:** Read live palette roles and HUD rects via `window.AB.Debug.visualContract()`.
