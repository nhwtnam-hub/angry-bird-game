// Procedural Web Audio API synthesizer with Event Bus, Voice Arbitration, Adaptive BGM, Ducking & Host Visibility Policy
window.AB = window.AB || {};

window.AB.Audio = (function () {
  const CFG = window.AB.CONFIG.AUDIO || {
    MAX_VOICES_PER_TICK: 5,
    REPEAT_COOLDOWN_MS: 48,
    DEFAULT_SFX_VOL: 0.85,
    DEFAULT_BGM_VOL: 0.65,
    DUCK_FACTOR: 0.3,
    DUCK_RELEASE_SEC: 0.45,
    PRIORITY: { CONTROL: 4, EXPLOSION: 3, PIG: 2, BLOCK: 1, AMBIENT: 0 },
  };
  const AUDIO_SETTINGS_KEY = 'ab_audio_settings_v2';

  let ctx = null;
  let masterOut = null;
  let sfxBus = null;
  let bgmBus = null;
  let bgmDuckBus = null;
  let noiseBuffer = null;

  // Persisted audio settings
  let muted = false;
  let musicEnabled = true;
  let sfxVolume = CFG.DEFAULT_SFX_VOL;
  let bgmVolume = CFG.DEFAULT_BGM_VOL;
  let userUnlocked = false;
  let pageHidden = typeof document !== 'undefined' ? Boolean(document.hidden) : false;

  try {
    const saved = JSON.parse(localStorage.getItem(AUDIO_SETTINGS_KEY) || 'null');
    if (saved) {
      if (typeof saved.muted === 'boolean') muted = saved.muted;
      if (typeof saved.musicEnabled === 'boolean') musicEnabled = saved.musicEnabled;
      if (typeof saved.sfxVolume === 'number') sfxVolume = Math.max(0, Math.min(1, saved.sfxVolume));
      if (typeof saved.bgmVolume === 'number') bgmVolume = Math.max(0, Math.min(1, saved.bgmVolume));
    }
  } catch (_) {}

  function persistAudioSettings() {
    try {
      localStorage.setItem(
        AUDIO_SETTINGS_KEY,
        JSON.stringify({ muted, musicEnabled, sfxVolume, bgmVolume })
      );
    } catch (_) {}
  }

  // Adaptive BGM scheduler state
  let musicTimer = null;
  let musicStep = 0;
  let musicTheme = 'morning';
  let intensityLevel = 0; // 0 = calm, 1 = high combo/action, 2 = Boss Rage

  // Event-bus arbitration & per-tick voice budget state
  let tickWindowStart = 0;
  let tickVoiceCount = 0;
  const lastEventTime = Object.create(null);
  let lastStretchTime = 0;
  let lastCreakTime = 0;

  // Telemetry counters for deterministic probing
  const stats = {
    eventsEmitted: 0,
    eventsSuppressedHidden: 0,
    voicesDroppedBudget: 0,
    voicesDroppedCooldown: 0,
    visibilitySuspends: 0,
    visibilityResumes: 0,
    lastEvent: null,
  };

  // Continuous loop node handles (cleaned up cleanly on stop/mute/blur/hidden)
  let stretchNodes = null;
  let flightNodes = null;

  // Era-inspired thematic procedural soundtrack patterns (Hz)
  const MUSIC_TRACKS = {
    morning: {
      tempoMs: 255,
      wave: 'triangle',
      bassWave: 'sine',
      melody: [523.25, 0, 659.25, 587.33, 659.25, 783.99, 659.25, 0, 587.33, 659.25, 523.25, 440, 493.88, 0, 392, 0],
      bass: [130.81, 0, 196, 0, 146.83, 0, 196, 0, 164.81, 0, 220, 0, 146.83, 0, 196, 0],
      ornament: [0, 783.99, 0, 0, 0, 1046.5, 0, 0, 0, 880, 0, 0, 0, 783.99, 0, 587.33],
    },
    sunset: {
      tempoMs: 270,
      wave: 'triangle',
      bassWave: 'sine',
      melody: [440, 0, 523.25, 587.33, 659.25, 0, 587.33, 523.25, 493.88, 523.25, 440, 392, 329.63, 0, 440, 0],
      bass: [110, 0, 164.81, 0, 130.81, 0, 196, 0, 123.47, 0, 164.81, 0, 110, 0, 146.83, 0],
      ornament: [0, 659.25, 0, 0, 0, 783.99, 0, 0, 0, 659.25, 0, 0, 0, 587.33, 0, 0],
    },
    night: {
      tempoMs: 305,
      wave: 'sine',
      bassWave: 'triangle',
      melody: [392, 466.16, 587.33, 0, 523.25, 466.16, 392, 0, 349.23, 440, 523.25, 0, 466.16, 392, 349.23, 0],
      bass: [98, 0, 146.83, 0, 116.54, 0, 146.83, 0, 87.31, 0, 130.81, 0, 98, 0, 146.83, 0],
      ornament: [0, 0, 0, 783.99, 0, 0, 0, 698.46, 0, 0, 0, 659.25, 0, 0, 0, 587.33],
    },
    space: {
      tempoMs: 225,
      wave: 'sine',
      bassWave: 'triangle',
      melody: [523.25, 659.25, 783.99, 987.77, 783.99, 659.25, 587.33, 739.99, 880, 1174.66, 880, 739.99, 659.25, 783.99, 987.77, 0],
      bass: [130.81, 0, 0, 130.81, 146.83, 0, 0, 146.83, 110, 0, 0, 110, 123.47, 0, 146.83, 0],
      ornament: [0, 0, 1046.5, 0, 0, 0, 1174.66, 0, 0, 0, 1318.5, 0, 0, 0, 1479.98, 0],
    },
  };

  function getEffectiveTempoMs(tr) {
    const mult = intensityLevel >= 2 ? 0.84 : intensityLevel === 1 ? 0.91 : 1.0;
    return Math.round(tr.tempoMs * mult);
  }

  function applyBusGains() {
    if (!ctx || !sfxBus || !bgmBus) return;
    const now = ctx.currentTime;
    const effSfx = muted ? 0.0001 : Math.max(0.0001, sfxVolume);
    const effBgm = muted || !musicEnabled ? 0.0001 : Math.max(0.0001, bgmVolume);
    sfxBus.gain.setTargetAtTime(effSfx, now, 0.025);
    bgmBus.gain.setTargetAtTime(effBgm, now, 0.04);
  }

  function duckBGM(durationSec = CFG.DUCK_RELEASE_SEC, factor = CFG.DUCK_FACTOR) {
    if (!ctx || !bgmDuckBus) return;
    const now = ctx.currentTime;
    bgmDuckBus.gain.cancelScheduledValues(now);
    bgmDuckBus.gain.setValueAtTime(bgmDuckBus.gain.value, now);
    bgmDuckBus.gain.linearRampToValueAtTime(Math.max(0.08, factor), now + 0.025);
    bgmDuckBus.gain.setTargetAtTime(1.0, now + durationSec * 0.45, durationSec * 0.35);
  }

  function ensureContext() {
    if (muted || pageHidden) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      // Studio Master Compressor prevents harsh clipping during massive chain explosions
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-16, ctx.currentTime);
      comp.knee.setValueAtTime(18, ctx.currentTime);
      comp.ratio.setValueAtTime(6, ctx.currentTime);
      comp.attack.setValueAtTime(0.004, ctx.currentTime);
      comp.release.setValueAtTime(0.16, ctx.currentTime);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.92, ctx.currentTime);
      comp.connect(masterGain);
      masterGain.connect(ctx.destination);
      masterOut = comp;

      sfxBus = ctx.createGain();
      sfxBus.gain.setValueAtTime(sfxVolume, ctx.currentTime);
      sfxBus.connect(masterOut);

      bgmDuckBus = ctx.createGain();
      bgmDuckBus.gain.setValueAtTime(1.0, ctx.currentTime);
      bgmDuckBus.connect(masterOut);

      bgmBus = ctx.createGain();
      bgmBus.gain.setValueAtTime(musicEnabled ? bgmVolume : 0.0001, ctx.currentTime);
      bgmBus.connect(bgmDuckBus);
    }
    if (ctx.state === 'suspended' && !pageHidden) {
      ctx.resume().catch(() => {});
    }
    if (!noiseBuffer && ctx) {
      const length = Math.floor(ctx.sampleRate * 1.2);
      noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    return ctx;
  }

  // Event-bus gate: enforces hidden suppression, per-event cooldown, and per-tick priority voice cap
  function arbitrateEvent(eventKey, priority = CFG.PRIORITY.BLOCK, cooldownMs = 0) {
    stats.eventsEmitted++;
    stats.lastEvent = eventKey;
    if (pageHidden) {
      stats.eventsSuppressedHidden++;
      return false;
    }
    if (muted || sfxVolume <= 0.001) return false;

    const now = performance.now();
    if (now - tickWindowStart >= 22) {
      tickWindowStart = now;
      tickVoiceCount = 0;
    }

    if (cooldownMs > 0) {
      const prev = lastEventTime[eventKey] || 0;
      if (now - prev < cooldownMs) {
        stats.voicesDroppedCooldown++;
        return false;
      }
    }

    // Priority arbitration: Control & Explosion events can burst up to +2 voices over normal cap
    const effectiveCap =
      priority >= CFG.PRIORITY.CONTROL
        ? CFG.MAX_VOICES_PER_TICK + 3
        : priority >= CFG.PRIORITY.EXPLOSION
        ? CFG.MAX_VOICES_PER_TICK + 2
        : CFG.MAX_VOICES_PER_TICK;

    if (tickVoiceCount >= effectiveCap) {
      stats.voicesDroppedBudget++;
      return false;
    }

    tickVoiceCount++;
    lastEventTime[eventKey] = now;
    return true;
  }

  function vary(base, spread = 0.1) {
    return base * (1 + (Math.random() * 2 - 1) * spread);
  }

  function playTone(freqStart, freqEnd, duration, type = 'sine', gainVal = 0.16, delay = 0, bus = 'sfx') {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + Math.min(0.015, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(bus === 'bgm' ? bgmBus : sfxBus || masterOut || c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playNoise(duration, filterType, filterFreq, gainVal = 0.18, q = 1.2, delay = 0, bus = 'sfx') {
    const c = ensureContext();
    if (!c || !noiseBuffer) return;
    const now = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;

    const filter = c.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(q, now);

    const gain = c.createGain();
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(bus === 'bgm' ? bgmBus : sfxBus || masterOut || c.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  function tickMusic() {
    if (muted || !musicEnabled || pageHidden || !ctx || ctx.state !== 'running') return;
    const tr = MUSIC_TRACKS[musicTheme] || MUSIC_TRACKS.morning;
    const idx = musicStep % tr.melody.length;
    musicStep++;
    const mFreq = tr.melody[idx];
    const bFreq = tr.bass[idx];
    const oFreq = tr.ornament ? tr.ornament[idx] : 0;
    const stepMs = getEffectiveTempoMs(tr);
    const dur = (stepMs / 1000) * 0.85;

    if (mFreq > 0) playTone(mFreq, mFreq * 1.002, dur, tr.wave, 0.042, 0, 'bgm');
    if (bFreq > 0) playTone(bFreq, bFreq, dur * 1.15, tr.bassWave, 0.054, 0, 'bgm');

    // Adaptive layer: crisp harmonic chime & light retro pulse hi-hat at intensity >= 1!
    if (intensityLevel >= 1 && oFreq > 0) {
      playTone(oFreq, oFreq * 1.003, dur * 0.65, 'triangle', 0.024, 0, 'bgm');
    }
    if (intensityLevel >= 1 && idx % 2 === 1) {
      playNoise(0.028, 'highpass', 5800, intensityLevel >= 2 ? 0.026 : 0.015, 1.4, 0, 'bgm');
    }
    if (intensityLevel >= 2 && idx % 4 === 0) {
      playTone(84, 42, 0.08, 'sine', 0.055, 0, 'bgm');
    }
  }

  function startMusicLoop() {
    if (musicTimer) clearInterval(musicTimer);
    musicTimer = null;
    if (!musicEnabled || muted || pageHidden || !userUnlocked) return;
    const tr = MUSIC_TRACKS[musicTheme] || MUSIC_TRACKS.morning;
    musicTimer = setInterval(tickMusic, getEffectiveTempoMs(tr));
  }

  function stopMusicLoop() {
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  function stopStretchInternal() {
    if (!stretchNodes) return;
    const nodes = stretchNodes;
    stretchNodes = null;
    try {
      const now = ctx ? ctx.currentTime : 0;
      nodes.masterGain.gain.cancelScheduledValues(now);
      nodes.masterGain.gain.setTargetAtTime(0.0001, now, 0.02);
      setTimeout(() => {
        try {
          nodes.osc1.stop();
          nodes.osc2.stop();
          nodes.noiseSrc.stop();
          nodes.masterGain.disconnect();
        } catch (_) {}
      }, 90);
    } catch (_) {}
  }

  function stopFlightInternal() {
    if (!flightNodes) return;
    const nodes = flightNodes;
    flightNodes = null;
    try {
      const now = ctx ? ctx.currentTime : 0;
      nodes.masterGain.gain.cancelScheduledValues(now);
      nodes.masterGain.gain.setTargetAtTime(0.0001, now, 0.025);
      setTimeout(() => {
        try {
          nodes.noiseSrc.stop();
          nodes.whistleOsc.stop();
          nodes.masterGain.disconnect();
        } catch (_) {}
      }, 110);
    } catch (_) {}
  }

  // Host visibility handler (bound ONCE at host boundary!)
  function handleVisibilityChange(forceHidden) {
    const hidden = typeof forceHidden === 'boolean'
      ? forceHidden
      : (typeof document !== 'undefined' && Boolean(document.hidden));
    pageHidden = hidden;
    if (hidden) {
      stats.visibilitySuspends++;
      stopStretchInternal();
      stopFlightInternal();
      stopMusicLoop();
      if (ctx && ctx.state === 'running') {
        ctx.suspend().catch(() => {});
      }
    } else {
      stats.visibilityResumes++;
      if (!muted && userUnlocked) {
        if (ctx && ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        if (musicEnabled) startMusicLoop();
      }
    }
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => handleVisibilityChange());
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('blur', () => {
      stopStretchInternal();
      stopFlightInternal();
    });
  }

  return {
    unlock() {
      userUnlocked = true;
      ensureContext();
      applyBusGains();
      if (musicEnabled && !muted && !pageHidden && !musicTimer) startMusicLoop();
    },

    setMuted(val) {
      muted = Boolean(val);
      persistAudioSettings();
      applyBusGains();
      if (muted) {
        stopStretchInternal();
        stopFlightInternal();
        stopMusicLoop();
      } else if (musicEnabled && !pageHidden && userUnlocked) {
        startMusicLoop();
      }
    },

    isMuted() {
      return muted;
    },

    toggleMute() {
      this.setMuted(!muted);
      return muted;
    },

    isMusicEnabled() {
      return musicEnabled;
    },

    toggleMusic() {
      musicEnabled = !musicEnabled;
      persistAudioSettings();
      applyBusGains();
      if (musicEnabled && !muted && !pageHidden) {
        userUnlocked = true;
        ensureContext();
        startMusicLoop();
      } else {
        stopMusicLoop();
      }
      return musicEnabled;
    },

    setSfxVolume(v) {
      sfxVolume = Math.max(0, Math.min(1, Number(v)));
      persistAudioSettings();
      applyBusGains();
    },

    getSfxVolume() {
      return sfxVolume;
    },

    setBgmVolume(v) {
      bgmVolume = Math.max(0, Math.min(1, Number(v)));
      persistAudioSettings();
      applyBusGains();
    },

    getBgmVolume() {
      return bgmVolume;
    },

    setIntensity(level) {
      const next = Math.max(0, Math.min(2, Math.round(level || 0)));
      if (next === intensityLevel) return;
      intensityLevel = next;
      if (musicEnabled && !muted && !pageHidden && musicTimer) {
        startMusicLoop();
      }
    },

    setMusicTheme(theme) {
      if (musicTheme === theme && musicTimer) return;
      musicTheme = theme || 'morning';
      if (musicEnabled && !muted && !pageHidden && ctx) {
        startMusicLoop();
      }
    },

    // Deterministic hook for host-visibility testing
    setHostHiddenForTest(isHidden) {
      handleVisibilityChange(Boolean(isHidden));
    },

    getStats() {
      return {
        ...stats,
        muted,
        musicEnabled,
        sfxVolume,
        bgmVolume,
        pageHidden,
        intensityLevel,
        contextState: ctx ? ctx.state : 'uninitialized',
        musicRunning: Boolean(musicTimer),
      };
    },

    // =========================================================================
    // CONTINUOUS SLINGSHOT RUBBER STRETCH SOUND
    // =========================================================================
    startStretchLoop() {
      const c = ensureContext();
      if (!c || !noiseBuffer) return;
      stopStretchInternal();

      const now = c.currentTime;
      const masterGain = c.createGain();
      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.connect(sfxBus || masterOut || c.destination);

      const rubberFilter = c.createBiquadFilter();
      rubberFilter.type = 'bandpass';
      rubberFilter.frequency.setValueAtTime(220, now);
      rubberFilter.Q.setValueAtTime(3.2, now);
      rubberFilter.connect(masterGain);

      const osc1 = c.createOscillator();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(78, now);
      const osc1Gain = c.createGain();
      osc1Gain.gain.setValueAtTime(0.42, now);
      osc1.connect(osc1Gain);
      osc1Gain.connect(rubberFilter);

      const osc2 = c.createOscillator();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(118, now);
      const osc2Gain = c.createGain();
      osc2Gain.gain.setValueAtTime(0.55, now);
      osc2.connect(osc2Gain);
      osc2Gain.connect(rubberFilter);

      const noiseSrc = c.createBufferSource();
      noiseSrc.buffer = noiseBuffer;
      noiseSrc.loop = true;
      const noiseFilter = c.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.setValueAtTime(680, now);
      noiseFilter.Q.setValueAtTime(4.0, now);
      const noiseGain = c.createGain();
      noiseGain.gain.setValueAtTime(0.24, now);
      noiseSrc.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(masterGain);

      osc1.start(now);
      osc2.start(now);
      noiseSrc.start(now);

      stretchNodes = {
        masterGain,
        rubberFilter,
        osc1,
        osc2,
        noiseSrc,
        noiseFilter,
        lastTension: 0,
      };
    },

    updateStretchLoop(tension, pullDelta = 0) {
      if (muted || pageHidden) return;
      if (!stretchNodes) {
        if (tension > 0.05) this.startStretchLoop();
        else return;
      }
      if (!stretchNodes || !ctx) return;

      const now = ctx.currentTime;
      const t = Math.max(0, Math.min(1, tension));
      const motion = Math.min(1, Math.abs(pullDelta) * 18);

      const baseFreq = 72 + t * 145;
      stretchNodes.osc1.frequency.setTargetAtTime(baseFreq, now, 0.03);
      stretchNodes.osc2.frequency.setTargetAtTime(baseFreq * 1.52, now, 0.03);
      stretchNodes.rubberFilter.frequency.setTargetAtTime(180 + t * 540, now, 0.03);
      stretchNodes.noiseFilter.frequency.setTargetAtTime(520 + t * 920, now, 0.03);

      const holdHum = t > 0.65 ? (t - 0.65) * 0.14 : 0.015 * t;
      const targetGain = Math.min(0.22, motion * (0.09 + t * 0.13) + holdHum);
      stretchNodes.masterGain.gain.setTargetAtTime(Math.max(0.0001, targetGain), now, 0.035);

      if (t > 0.86) {
        const msNow = performance.now();
        if (msNow - lastCreakTime > 210) {
          lastCreakTime = msNow;
          playTone(vary(165 + t * 95, 0.08), vary(130 + t * 60, 0.08), 0.055, 'sawtooth', 0.055);
          playNoise(0.045, 'bandpass', vary(1180, 0.12), 0.055, 4.5);
        }
      }
    },

    stopStretchLoop() {
      stopStretchInternal();
    },

    // =========================================================================
    // CONTINUOUS AIRBORNE FLIGHT WHOOSH / DOPPLER WIND SOUND
    // =========================================================================
    startFlightLoop(birdType) {
      const c = ensureContext();
      if (!c || !noiseBuffer) return;
      stopFlightInternal();

      const now = c.currentTime;
      const masterGain = c.createGain();
      masterGain.gain.setValueAtTime(0.0001, now);
      masterGain.connect(sfxBus || masterOut || c.destination);

      const noiseSrc = c.createBufferSource();
      noiseSrc.buffer = noiseBuffer;
      noiseSrc.loop = true;

      const windFilter = c.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.setValueAtTime(650, now);
      windFilter.Q.setValueAtTime(2.4, now);

      const windGain = c.createGain();
      windGain.gain.setValueAtTime(0.78, now);
      noiseSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(masterGain);

      const whistleOsc = c.createOscillator();
      whistleOsc.type = 'sine';
      const pitchOffset = birdType === 'blue' ? 1.25 : birdType === 'black' ? 0.78 : 1.0;
      whistleOsc.frequency.setValueAtTime(520 * pitchOffset, now);

      const whistleGain = c.createGain();
      whistleGain.gain.setValueAtTime(0.16, now);
      whistleOsc.connect(whistleGain);
      whistleGain.connect(masterGain);

      noiseSrc.start(now);
      whistleOsc.start(now);

      flightNodes = {
        masterGain,
        noiseSrc,
        windFilter,
        whistleOsc,
        whistleGain,
        pitchOffset,
      };
    },

    updateFlightLoop(speed, vy = 0, isDashing = false) {
      if (muted || pageHidden || !flightNodes || !ctx) return;
      const now = ctx.currentTime;
      const spdNorm = Math.min(1.5, Math.max(0, speed / 20));
      const boost = isDashing ? 1.45 : 1.0;

      const windFreq = (340 + spdNorm * 980) * boost;
      flightNodes.windFilter.frequency.setTargetAtTime(Math.min(3400, windFreq), now, 0.04);

      const diveShift = Math.max(-180, Math.min(160, -vy * 9.5));
      const whistleFreq = Math.max(190, (440 + spdNorm * 240 + diveShift) * flightNodes.pitchOffset * (isDashing ? 1.3 : 1));
      flightNodes.whistleOsc.frequency.setTargetAtTime(whistleFreq, now, 0.045);

      const targetVol = Math.min(0.24, (0.025 + spdNorm * 0.13) * boost);
      flightNodes.masterGain.gain.setTargetAtTime(Math.max(0.0001, targetVol), now, 0.04);
    },

    stopFlightLoop() {
      stopFlightInternal();
    },

    // =========================================================================
    // EVENT-ARBITRATED SFX & JINGLES
    // =========================================================================
    playStretch(tension) {
      const now = performance.now();
      const cooldown = tension > 0.85 ? 65 : 85;
      if (now - lastStretchTime < cooldown) return;
      if (!arbitrateEvent('control:stretch', CFG.PRIORITY.CONTROL, 50)) return;
      lastStretchTime = now;
      const base = 95 + tension * 210;
      const gain = 0.04 + tension * 0.055;
      playTone(vary(base, 0.05), vary(base * 1.18, 0.05), 0.065, 'triangle', gain);
    },

    playCancelShot() {
      if (!arbitrateEvent('control:cancel', CFG.PRIORITY.CONTROL, 40)) return;
      playTone(vary(210, 0.06), vary(125, 0.06), 0.1, 'triangle', 0.09);
    },

    playSlowMo() {
      if (!arbitrateEvent('fx:slowmo', CFG.PRIORITY.EXPLOSION, 180)) return;
      duckBGM(0.35, 0.45);
      playTone(220, 68, 0.28, 'sine', 0.14);
      playNoise(0.24, 'lowpass', 320, 0.08, 1.0);
    },

    playGroundThud(intensity = 0.5) {
      if (!arbitrateEvent('world:thud', CFG.PRIORITY.AMBIENT, 65)) return;
      const vol = Math.min(0.2, 0.04 + intensity * 0.14);
      playTone(vary(92, 0.12), vary(42, 0.1), 0.11, 'sine', vol);
      playNoise(0.09, 'lowpass', vary(280, 0.15), vol * 0.65, 0.9);
    },

    playLaunch(birdType) {
      if (!arbitrateEvent('control:launch', CFG.PRIORITY.CONTROL, 0)) return;
      playTone(vary(145, 0.08), vary(340, 0.08), 0.14, 'triangle', 0.17);
      playNoise(0.11, 'bandpass', 720, 0.09, 1.5);

      switch (birdType) {
        case 'blue':
          playTone(vary(780), vary(1240), 0.11, 'sine', 0.12, 0.04);
          playTone(vary(960), vary(1450), 0.09, 'sine', 0.09, 0.12);
          break;
        case 'yellow':
          playTone(vary(420), vary(920), 0.16, 'sawtooth', 0.09, 0.04);
          break;
        case 'black':
          playTone(vary(210), vary(120), 0.22, 'sawtooth', 0.12, 0.03);
          break;
        case 'white':
          playTone(vary(620), vary(880), 0.14, 'triangle', 0.12, 0.04);
          playTone(vary(880), vary(540), 0.12, 'triangle', 0.1, 0.15);
          break;
        case 'green':
          playTone(vary(460), vary(920), 0.12, 'triangle', 0.14, 0.03);
          playTone(vary(920), vary(560), 0.11, 'sine', 0.11, 0.12);
          break;
        case 'terence':
          playTone(vary(135, 0.06), vary(74, 0.06), 0.28, 'sawtooth', 0.18, 0.02);
          playTone(vary(95, 0.05), vary(55, 0.05), 0.24, 'triangle', 0.16, 0.06);
          break;
        default:
          playTone(vary(520), vary(880), 0.1, 'triangle', 0.14, 0.03);
          playTone(vary(820), vary(460), 0.13, 'triangle', 0.12, 0.11);
      }
    },

    playAbility(birdType) {
      if (!arbitrateEvent('control:ability', CFG.PRIORITY.CONTROL, 0)) return;
      switch (birdType) {
        case 'blue':
          playTone(vary(680), vary(1380), 0.12, 'sine', 0.15);
          playTone(vary(900), vary(1620), 0.11, 'sine', 0.12, 0.05);
          break;
        case 'yellow':
          playNoise(0.22, 'highpass', 1100, 0.16, 1.0);
          playTone(vary(360), vary(1120), 0.2, 'sawtooth', 0.12);
          break;
        case 'white':
          playTone(vary(760), vary(320), 0.14, 'triangle', 0.14);
          playTone(vary(500), vary(980), 0.15, 'sine', 0.12, 0.06);
          break;
        case 'red':
          playTone(vary(420), vary(740), 0.12, 'sawtooth', 0.12);
          playTone(vary(740), vary(290), 0.15, 'sawtooth', 0.1, 0.08);
          break;
        case 'green':
          playTone(vary(320), vary(860), 0.18, 'triangle', 0.14);
          playTone(vary(860), vary(380), 0.18, 'triangle', 0.12, 0.16);
          playNoise(0.28, 'bandpass', 920, 0.12, 2.5);
          break;
        case 'terence':
          playTone(120, 48, 0.24, 'sawtooth', 0.18);
          playNoise(0.18, 'lowpass', 320, 0.16, 1.0);
          break;
        default:
          break;
      }
    },

    playImpact(material, intensity = 0.5) {
      if (!arbitrateEvent(`block:impact:${material}`, CFG.PRIORITY.BLOCK, CFG.REPEAT_COOLDOWN_MS)) return;
      const vol = Math.min(0.24, 0.045 + intensity * 0.18);
      if (material === 'wood' || material === 'tnt') {
        playTone(vary(165, 0.14), vary(72, 0.12), 0.09, 'triangle', vol);
        playNoise(0.06, 'bandpass', vary(520, 0.18), vol * 0.65, 2.2);
      } else if (material === 'ice') {
        playTone(vary(1450, 0.15), vary(2250, 0.12), 0.075, 'sine', vol * 0.8);
        playNoise(0.07, 'highpass', vary(2600, 0.15), vol * 0.5, 1.5);
      } else if (material === 'stone') {
        playTone(vary(110, 0.12), vary(48, 0.1), 0.12, 'square', vol * 0.55);
        playNoise(0.08, 'lowpass', vary(420, 0.15), vol * 0.85, 1.1);
      } else {
        playTone(vary(130, 0.15), vary(65, 0.12), 0.08, 'sine', vol * 0.7);
      }
    },

    playBreak(material) {
      if (!arbitrateEvent(`block:break:${material}`, CFG.PRIORITY.BLOCK, 42)) return;
      if (material === 'wood') {
        playNoise(0.16, 'bandpass', vary(640, 0.15), 0.2, 1.8);
        playTone(vary(220, 0.12), vary(75, 0.12), 0.13, 'sawtooth', 0.11);
      } else if (material === 'ice') {
        playNoise(0.18, 'highpass', vary(3100, 0.12), 0.17, 1.4);
        playTone(vary(1800, 0.14), vary(2900, 0.14), 0.09, 'sine', 0.11);
        playTone(vary(2400, 0.14), vary(1400, 0.14), 0.1, 'sine', 0.09, 0.03);
      } else if (material === 'stone') {
        playNoise(0.22, 'lowpass', vary(380, 0.12), 0.24, 1.0);
        playTone(vary(96, 0.1), vary(38, 0.1), 0.18, 'triangle', 0.16);
      }
    },

    playPigHit() {
      if (!arbitrateEvent('pig:hit', CFG.PRIORITY.PIG, 70)) return;
      playTone(vary(340, 0.12), vary(230, 0.12), 0.11, 'sawtooth', 0.095);
    },

    playPigPop() {
      if (!arbitrateEvent('pig:pop', CFG.PRIORITY.PIG, 35)) return;
      playTone(vary(290, 0.1), vary(660, 0.1), 0.08, 'sine', 0.16);
      playNoise(0.09, 'bandpass', vary(900, 0.12), 0.15, 2.0, 0.04);
      playTone(vary(520, 0.1), vary(880, 0.1), 0.07, 'triangle', 0.11, 0.05);
    },

    playExplosion() {
      if (!arbitrateEvent('fx:explosion', CFG.PRIORITY.EXPLOSION, 55)) return;
      duckBGM(0.55, 0.24);
      playNoise(0.55, 'lowpass', 460, 0.34, 0.8);
      playNoise(0.28, 'bandpass', 1200, 0.2, 0.9);
      playTone(vary(115, 0.08), 28, 0.42, 'sawtooth', 0.24);
      playTone(vary(74, 0.08), 24, 0.48, 'sine', 0.26);
    },

    playStar(index) {
      if (!arbitrateEvent(`jingle:star:${index}`, CFG.PRIORITY.CONTROL, 0)) return;
      const notes = [523.25, 659.25, 783.99];
      const f = notes[Math.min(index, notes.length - 1)];
      playTone(f, f * 1.01, 0.26, 'triangle', 0.16);
      playTone(f * 2, f * 2.01, 0.18, 'sine', 0.08, 0.02);
    },

    playVictory() {
      if (!arbitrateEvent('jingle:victory', CFG.PRIORITY.CONTROL, 0)) return;
      duckBGM(1.1, 0.2);
      const melody = [523.25, 659.25, 783.99, 1046.5];
      melody.forEach((f, i) => {
        playTone(f, f * 1.005, 0.22, 'triangle', 0.14, i * 0.11);
      });
    },

    playDefeat() {
      if (!arbitrateEvent('jingle:defeat', CFG.PRIORITY.CONTROL, 0)) return;
      duckBGM(1.0, 0.2);
      // Distinct playful cheeky pig snicker cadence (never confused with explosion or victory)
      const snicker = [415, 370, 440, 311, 277];
      snicker.forEach((f, i) => {
        playTone(f, f * 0.88, 0.14, 'sawtooth', 0.085, i * 0.12);
      });
    },

    playClick() {
      if (!arbitrateEvent('ui:click', CFG.PRIORITY.CONTROL, 35)) return;
      playTone(vary(640, 0.05), vary(520, 0.05), 0.045, 'triangle', 0.08);
    },

    playTntBeep(urgency = 0) {
      if (!arbitrateEvent('hazard:tnt_beep', CFG.PRIORITY.EXPLOSION, 70)) return;
      const f = 780 + urgency * 480;
      playTone(f, f * 1.04, 0.055, 'square', 0.085);
    },

    playSpring() {
      if (!arbitrateEvent('world:spring', CFG.PRIORITY.PIG, 55)) return;
      playTone(vary(190, 0.08), vary(620, 0.08), 0.18, 'triangle', 0.18);
      playTone(vary(320, 0.08), vary(880, 0.08), 0.14, 'sine', 0.12, 0.04);
    },

    playChainSnap() {
      if (!arbitrateEvent('world:chain_snap', CFG.PRIORITY.PIG, 60)) return;
      playTone(vary(1100, 0.1), vary(420, 0.1), 0.11, 'sawtooth', 0.13);
      playNoise(0.08, 'highpass', 1800, 0.14, 2.0);
    },

    playSwapBird() {
      if (!arbitrateEvent('control:swap', CFG.PRIORITY.CONTROL, 40)) return;
      playTone(vary(420, 0.06), vary(660, 0.06), 0.09, 'sine', 0.11);
    },

    playDuckQuack() {
      if (!arbitrateEvent('spell:duck', CFG.PRIORITY.PIG, 70)) return;
      playTone(vary(620, 0.14), vary(430, 0.14), 0.095, 'sawtooth', 0.09);
      playTone(vary(480, 0.14), vary(720, 0.12), 0.06, 'triangle', 0.07, 0.04);
    },

    playFrostWave() {
      if (!arbitrateEvent('spell:frost', CFG.PRIORITY.EXPLOSION, 120)) return;
      duckBGM(0.5, 0.35);
      playNoise(0.45, 'highpass', 2400, 0.18, 1.4);
      const chimes = [1318.5, 1567.9, 1975.5, 2349.3];
      chimes.forEach((f, i) => playTone(f, f * 1.04, 0.22, 'sine', 0.11, i * 0.065));
    },

    playChiliIgnite() {
      if (!arbitrateEvent('spell:chili', CFG.PRIORITY.EXPLOSION, 120)) return;
      playNoise(0.35, 'bandpass', 880, 0.16, 1.2);
      playTone(320, 980, 0.42, 'sawtooth', 0.12);
    },

    playPowerUp() {
      if (!arbitrateEvent('spell:powerup', CFG.PRIORITY.CONTROL, 60)) return;
      playTone(440, 660, 0.11, 'triangle', 0.14);
      playTone(660, 987, 0.16, 'triangle', 0.15, 0.08);
    },

    playBonusBird() {
      if (!arbitrateEvent('jingle:bonus_bird', CFG.PRIORITY.CONTROL, 0)) return;
      duckBGM(0.6, 0.3);
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((f, i) => playTone(f, f * 1.01, 0.18, 'triangle', 0.15, i * 0.07));
    },

    playGoldenEgg() {
      if (!arbitrateEvent('jingle:golden_egg', CFG.PRIORITY.CONTROL, 0)) return;
      duckBGM(0.55, 0.35);
      const notes = [880, 1108.7, 1318.5, 1760];
      notes.forEach((f, i) => playTone(f, f * 1.01, 0.24, 'sine', 0.15, i * 0.065));
    },

    playCombo(level) {
      if (!arbitrateEvent('reward:combo', CFG.PRIORITY.PIG, 90)) return;
      const base = 480 + Math.min(level, 6) * 95;
      playTone(base, base * 1.25, 0.12, 'triangle', 0.11);
    },

    playEagleScreech() {
      if (!arbitrateEvent('spell:eagle_call', CFG.PRIORITY.CONTROL, 0)) return;
      duckBGM(1.2, 0.18);
      playTone(2150, 1320, 0.46, 'sawtooth', 0.16);
      playTone(2220, 1380, 0.44, 'triangle', 0.14, 0.02);
      playTone(1780, 980, 0.36, 'sawtooth', 0.12, 0.24);
      playNoise(0.7, 'bandpass', 620, 0.22, 1.1, 0.25);
    },

    playEagleCrash() {
      if (!arbitrateEvent('spell:eagle_crash', CFG.PRIORITY.CONTROL, 0)) return;
      duckBGM(0.95, 0.15);
      playNoise(0.85, 'lowpass', 380, 0.4, 0.7);
      playTone(95, 22, 0.65, 'sawtooth', 0.28);
      playTone(62, 20, 0.75, 'sine', 0.3);
    },

    playBalloonPop() {
      if (!arbitrateEvent('world:balloon_pop', CFG.PRIORITY.PIG, 45)) return;
      playNoise(0.055, 'highpass', 1900, 0.22, 1.0);
      playTone(vary(680, 0.1), 220, 0.06, 'sine', 0.15);
    },

    playBossRage() {
      if (!arbitrateEvent('boss:rage', CFG.PRIORITY.CONTROL, 0)) return;
      duckBGM(0.7, 0.28);
      playTone(180, 92, 0.45, 'sawtooth', 0.18);
      playTone(270, 140, 0.42, 'square', 0.1, 0.06);
      playNoise(0.32, 'lowpass', 420, 0.16, 1.1);
    },

    playCriticalHit() {
      if (!arbitrateEvent('reward:crit', CFG.PRIORITY.PIG, 60)) return;
      playTone(880, 1560, 0.13, 'triangle', 0.18);
      playTone(1174, 2093, 0.15, 'sine', 0.14, 0.04);
    },

    playUpgradeBuy() {
      if (!arbitrateEvent('ui:upgrade_buy', CFG.PRIORITY.CONTROL, 0)) return;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => playTone(f, f * 1.01, 0.16, 'triangle', 0.14, i * 0.055));
    },

    playMissionClaim() {
      if (!arbitrateEvent('ui:mission_claim', CFG.PRIORITY.CONTROL, 0)) return;
      const notes = [659.25, 783.99, 987.77, 1318.5];
      notes.forEach((f, i) => playTone(f, f * 1.01, 0.18, 'triangle', 0.14, i * 0.06));
    },
  };
})();
