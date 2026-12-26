# Feel & Audio Tuning — Angry Birds v2.0

## Expressive Register
**Character / Playful-Tactile:** Pronounced squash-and-stretch on impacts, reactive bird/pig expressions (panic shiver, queue cheer jumps on pig pop, cheeky musical defeat bounce), and clean kinetic trails without obscuring targets.

## Camera Kick Tiers (`CONFIG.SHAKE_TIERS`, Additive / Zero-Drift)

| Tier | Amplitude | Duration | Rotation | Priority | Trigger |
|---|---:|---:|---:|---:|---|
| `light` | 4.5 px | 140 ms | 0.004 rad | 1 | Slingshot snap, single block break |
| `heavy` | 9.5 px | 220 ms | 0.0085 rad | 2 | Pig pop, Boss Rage, Golden Egg |
| `explosion` | 16.5 px | 360 ms | 0.015 rad | 3 | TNT crate, Bomb bird, Hot Chili |
| `seismic` | 22.0 px | 500 ms | 0.022 rad | 4 | Mighty Eagle strike |

- **Stacking Cap:** Hard-clamped to `22 px` / `0.022 rad`; temporary additive offset never mutates base `cam.x / cam.y`, returning to exact `(0, 0, 0)`.
- **Reduced Motion:** Disables camera shake, rotational kick, and blinding flashes while retaining crisp hit rings and coalesced score feedback.
- **Hitstop Buffering:** Space / tap ability triggers during `hitstopMs > 0` are buffered and fire immediately on the first post-hitstop frame.

## Audio Bus Contract (`js/audio.js`)
- **Fidelity:** Era-inspired Web Audio procedural synth (`layered-adaptive` BGM).
- **Arbitration:** `MAX_VOICES_PER_TICK = 5`, `REPEAT_COOLDOWN_MS = 48ms`, priority `CONTROL > EXPLOSION > PIG > BLOCK > AMBIENT`, automatic BGM ducking during explosions and jingles.
- **Host Visibility:** Single `visibilitychange` listener suspends `AudioContext`, stops continuous stretch/flight loops, and suppresses hidden emissions; cleanly restores active BGM on tab return.
