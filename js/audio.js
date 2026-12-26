// Procedural Web Audio API synthesizer with natural pitch variation (no external MP3 dependencies)
window.AB = window.AB || {};

window.AB.Audio = (function () {
  let ctx = null;
  let masterOut = null;
  let muted = false;
  let musicEnabled = true;
  let musicTimer = null;
  let musicStep = 0;
  let musicTheme = 'morning';
  let noiseBuffer = null;
  let lastStretchTime = 0;
  let lastCreakTime = 0;

  // Continuous loop node handles (cleaned up cleanly on stop/mute/blur)
  let stretchNodes = null;
  let flightNodes = null;

  // Cheerful, thematic procedural soundtrack patterns (Hz)
  const MUSIC_TRACKS = {
    morning: {
      tempoMs: 255,
      wave: 'triangle',
      bassWave: 'sine',
      melody: [523.25, 0, 659.25, 587.33, 659.25, 783.99, 659.25, 0, 587.33, 659.25, 523.25, 440, 493.88, 0, 392, 0],
      bass: [130.81, 0, 196, 0, 146.83, 0, 196, 0, 164.81, 0, 220, 0, 146.83, 0, 196, 0],
    },
    sunset: {
      tempoMs: 270,
      wave: 'triangle',
      bassWave: 'sine',
      melody: [440, 0, 523.25, 587.33, 659.25, 0, 587.33, 523.25, 493.88, 523.25, 440, 392, 329.63, 0, 440, 0],
      bass: [110, 0, 164.81, 0, 130.81, 0, 196, 0, 123.47, 0, 164.81, 0, 110, 0, 146.83, 0],
    },
    night: {
      tempoMs: 310,
      wave: 'sine',
      bassWave: 'triangle',
      melody: [392, 466.16, 587.33, 0, 523.25, 466.16, 392, 0, 349.23, 440, 523.25, 0, 466.16, 392, 349.23, 0],
      bass: [98, 0, 146.83, 0, 116.54, 0, 146.83, 0, 87.31, 0, 130.81, 0, 98, 0, 146.83, 0],
    },
    space: {
      tempoMs: 220,
      wave: 'sine',
      bassWave: 'triangle',
      melody: [523.25, 659.25, 783.99, 987.77, 783.99, 659.25, 587.33, 739.99, 880, 1174.66, 880, 739.99, 659.25, 783.99, 987.77, 0],
      bass: [130.81, 0, 0, 130.81, 146.83, 0, 0, 146.83, 110, 0, 0, 110, 123.47, 0, 146.83, 0],
    },
  };

  function tickMusic() {
    if (muted || !musicEnabled || !ctx || ctx.state !== 'running') return;
    const tr = MUSIC_TRACKS[musicTheme] || MUSIC_TRACKS.morning;
    const idx = musicStep % tr.melody.length;
    musicStep++;
    const mFreq = tr.melody[idx];
    const bFreq = tr.bass[idx];
    const dur = (tr.tempoMs / 1000) * 0.85;
    if (mFreq > 0) playTone(mFreq, mFreq * 1.002, dur, tr.wave, 0.028);
    if (bFreq > 0) playTone(bFreq, bFreq, dur * 1.15, tr.bassWave, 0.036);
  }

  function startMusicLoop() {
    if (musicTimer) clearInterval(musicTimer);
    if (!musicEnabled || muted) return;
    const tr = MUSIC_TRACKS[musicTheme] || MUSIC_TRACKS.morning;
    musicTimer = setInterval(tickMusic, tr.tempoMs);
  }

  function stopMusicLoop() {
    if (musicTimer) {
      clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  function ensureContext() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      // Studio Master Compressor prevents harsh clipping during massive chain explosions!
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-16, ctx.currentTime);
      comp.knee.setValueAtTime(18, ctx.currentTime);
      comp.ratio.setValueAtTime(6, ctx.currentTime);
      comp.attack.setValueAtTime(0.004, ctx.currentTime);
      comp.release.setValueAtTime(0.16, ctx.currentTime);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.92, ctx.currentTime);
      comp.connect(gain);
      gain.connect(ctx.destination);
      masterOut = comp;
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    if (!noiseBuffer && ctx) {
      const length = ctx.sampleRate * 1.2;
      noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
    }
    return ctx;
  }

  // Randomize pitch smoothly to avoid repetitive robotic sound
  function vary(base, spread = 0.1) {
    return base * (1 + (Math.random() * 2 - 1) * spread);
  }

  function playTone(freqStart, freqEnd, duration, type = 'sine', gainVal = 0.16, delay = 0) {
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
    gain.connect(masterOut || c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playNoise(duration, filterType, filterFreq, gainVal = 0.18, q = 1.2, delay = 0) {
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
    gain.connect(masterOut || c.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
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

  if (typeof window !== 'undefined') {
    window.addEventListener('blur', () => {
      stopStretchInternal();
      stopFlightInternal();
    });
  }

  return {
    unlock() {
      ensureContext();
      if (musicEnabled && !muted && !musicTimer) startMusicLoop();
    },

    setMuted(val) {
      muted = Boolean(val);
      if (muted) {
        stopStretchInternal();
        stopFlightInternal();
        stopMusicLoop();
      } else if (musicEnabled) {
        startMusicLoop();
      }
    },

    isMuted() {
      return muted;
    },

    toggleMute() {
      muted = !muted;
      if (muted) {
        stopStretchInternal();
        stopFlightInternal();
        stopMusicLoop();
      } else if (musicEnabled) {
        startMusicLoop();
      }
      return muted;
    },

    isMusicEnabled() {
      return musicEnabled;
    },

    toggleMusic() {
      musicEnabled = !musicEnabled;
      if (musicEnabled && !muted) {
        ensureContext();
        startMusicLoop();
      } else {
        stopMusicLoop();
      }
      return musicEnabled;
    },

    setMusicTheme(theme) {
      if (musicTheme === theme && musicTimer) return;
      musicTheme = theme || 'morning';
      if (musicEnabled && !muted && ctx) {
        startMusicLoop();
      }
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
      masterGain.connect(masterOut || c.destination);

      // Warm rubber groan oscillators (detuned sawtooth + triangle through resonant filter)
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

      // Subtle leather/elastic friction noise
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
      if (muted) return;
      if (!stretchNodes) {
        if (tension > 0.05) this.startStretchLoop();
        else return;
      }
      if (!stretchNodes || !ctx) return;

      const now = ctx.currentTime;
      const t = Math.max(0, Math.min(1, tension));
      const motion = Math.min(1, Math.abs(pullDelta) * 18);

      // Pitch climbs naturally as elastic stretches tighter
      const baseFreq = 72 + t * 145;
      stretchNodes.osc1.frequency.setTargetAtTime(baseFreq, now, 0.03);
      stretchNodes.osc2.frequency.setTargetAtTime(baseFreq * 1.52, now, 0.03);
      stretchNodes.rubberFilter.frequency.setTargetAtTime(180 + t * 540, now, 0.03);
      stretchNodes.noiseFilter.frequency.setTargetAtTime(520 + t * 920, now, 0.03);

      // Loudest while actively stretching, settles into a subtle taut hum when held near max draw
      const holdHum = t > 0.65 ? (t - 0.65) * 0.14 : 0.015 * t;
      const targetGain = Math.min(0.22, motion * (0.09 + t * 0.13) + holdHum);
      stretchNodes.masterGain.gain.setTargetAtTime(Math.max(0.0001, targetGain), now, 0.035);

      // Crisp wooden/rubber creak ticks when held near maximum tension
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
      masterGain.connect(masterOut || c.destination);

      // Sweeping air-rush wind band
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

      // Soft aerodynamic whistle (subtle diving Doppler pitch!)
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
      if (muted || !flightNodes || !ctx) return;
      const now = ctx.currentTime;
      const spdNorm = Math.min(1.5, Math.max(0, speed / 20));
      const boost = isDashing ? 1.45 : 1.0;

      // Wind rushes louder & brighter at higher velocity
      const windFreq = (340 + spdNorm * 980) * boost;
      flightNodes.windFilter.frequency.setTargetAtTime(Math.min(3400, windFreq), now, 0.04);

      // Whistle rises slightly on launch ascent, dips gracefully on apex, and whistles downward while diving!
      const diveShift = Math.max(-180, Math.min(160, -vy * 9.5));
      const whistleFreq = Math.max(190, (440 + spdNorm * 240 + diveShift) * flightNodes.pitchOffset * (isDashing ? 1.3 : 1));
      flightNodes.whistleOsc.frequency.setTargetAtTime(whistleFreq, now, 0.045);

      const targetVol = Math.min(0.24, (0.025 + spdNorm * 0.13) * boost);
      flightNodes.masterGain.gain.setTargetAtTime(Math.max(0.0001, targetVol), now, 0.04);
    },

    stopFlightLoop() {
      stopFlightInternal();
    },

    playStretch(tension) {
      const now = performance.now();
      const cooldown = tension > 0.85 ? 65 : 85;
      if (now - lastStretchTime < cooldown) return;
      lastStretchTime = now;
      const base = 95 + tension * 210;
      const gain = 0.04 + tension * 0.055;
      playTone(vary(base, 0.05), vary(base * 1.18, 0.05), 0.065, 'triangle', gain);
    },

    playCancelShot() {
      playTone(vary(210, 0.06), vary(125, 0.06), 0.1, 'triangle', 0.09);
    },

    playSlowMo() {
      playTone(220, 68, 0.28, 'sine', 0.14);
      playNoise(0.24, 'lowpass', 320, 0.08, 1.0);
    },

    playGroundThud(intensity = 0.5) {
      const vol = Math.min(0.2, 0.04 + intensity * 0.14);
      playTone(vary(92, 0.12), vary(42, 0.1), 0.11, 'sine', vol);
      playNoise(0.09, 'lowpass', vary(280, 0.15), vol * 0.65, 0.9);
    },

    playLaunch(birdType) {
      // Elastic twang
      playTone(vary(145, 0.08), vary(340, 0.08), 0.14, 'triangle', 0.17);
      playNoise(0.11, 'bandpass', 720, 0.09, 1.5);

      // Character-specific battle chirp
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
        default: // red
          playTone(vary(520), vary(880), 0.1, 'triangle', 0.14, 0.03);
          playTone(vary(820), vary(460), 0.13, 'triangle', 0.12, 0.11);
      }
    },

    playAbility(birdType) {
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
          // Boomerang spinning whoosh
          playTone(vary(320), vary(860), 0.18, 'triangle', 0.14);
          playTone(vary(860), vary(380), 0.18, 'triangle', 0.12, 0.16);
          playNoise(0.28, 'bandpass', 920, 0.12, 2.5);
          break;
        case 'terence':
          // Heavy ground-slam grumble
          playTone(120, 48, 0.24, 'sawtooth', 0.18);
          playNoise(0.18, 'lowpass', 320, 0.16, 1.0);
          break;
        default:
          break;
      }
    },

    playImpact(material, intensity = 0.5) {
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
      playTone(vary(340, 0.12), vary(230, 0.12), 0.11, 'sawtooth', 0.095);
    },

    playPigPop() {
      playTone(vary(290, 0.1), vary(660, 0.1), 0.08, 'sine', 0.16);
      playNoise(0.09, 'bandpass', vary(900, 0.12), 0.15, 2.0, 0.04);
      playTone(vary(520, 0.1), vary(880, 0.1), 0.07, 'triangle', 0.11, 0.05);
    },

    playExplosion() {
      playNoise(0.55, 'lowpass', 460, 0.34, 0.8);
      playNoise(0.28, 'bandpass', 1200, 0.2, 0.9);
      playTone(vary(115, 0.08), 28, 0.42, 'sawtooth', 0.24);
      playTone(vary(74, 0.08), 24, 0.48, 'sine', 0.26);
    },

    playStar(index) {
      const notes = [523.25, 659.25, 783.99];
      const f = notes[Math.min(index, notes.length - 1)];
      playTone(f, f * 1.01, 0.26, 'triangle', 0.16);
      playTone(f * 2, f * 2.01, 0.18, 'sine', 0.08, 0.02);
    },

    playVictory() {
      const melody = [523.25, 659.25, 783.99, 1046.5];
      melody.forEach((f, i) => {
        playTone(f, f * 1.005, 0.22, 'triangle', 0.14, i * 0.11);
      });
    },

    playDefeat() {
      // Playful pig snicker descending notes
      const notes = [360, 320, 280, 220];
      notes.forEach((f, i) => {
        playTone(f, f * 0.92, 0.18, 'sawtooth', 0.08, i * 0.13);
      });
    },

    playClick() {
      playTone(vary(640, 0.05), vary(520, 0.05), 0.045, 'triangle', 0.08);
    },

    playTntBeep(urgency = 0) {
      const f = 780 + urgency * 480;
      playTone(f, f * 1.04, 0.055, 'square', 0.085);
    },

    playSpring() {
      playTone(vary(190, 0.08), vary(620, 0.08), 0.18, 'triangle', 0.18);
      playTone(vary(320, 0.08), vary(880, 0.08), 0.14, 'sine', 0.12, 0.04);
    },

    playChainSnap() {
      playTone(vary(1100, 0.1), vary(420, 0.1), 0.11, 'sawtooth', 0.13);
      playNoise(0.08, 'highpass', 1800, 0.14, 2.0);
    },

    playSwapBird() {
      playTone(vary(420, 0.06), vary(660, 0.06), 0.09, 'sine', 0.11);
    },

    playDuckQuack() {
      playTone(vary(620, 0.14), vary(430, 0.14), 0.095, 'sawtooth', 0.09);
      playTone(vary(480, 0.14), vary(720, 0.12), 0.06, 'triangle', 0.07, 0.04);
    },

    playFrostWave() {
      playNoise(0.45, 'highpass', 2400, 0.18, 1.4);
      const chimes = [1318.5, 1567.9, 1975.5, 2349.3];
      chimes.forEach((f, i) => playTone(f, f * 1.04, 0.22, 'sine', 0.11, i * 0.065));
    },

    playChiliIgnite() {
      playNoise(0.35, 'bandpass', 880, 0.16, 1.2);
      playTone(320, 980, 0.42, 'sawtooth', 0.12);
    },

    playPowerUp() {
      playTone(440, 660, 0.11, 'triangle', 0.14);
      playTone(660, 987, 0.16, 'triangle', 0.15, 0.08);
    },

    playBonusBird() {
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((f, i) => playTone(f, f * 1.01, 0.18, 'triangle', 0.15, i * 0.07));
    },

    playGoldenEgg() {
      const notes = [880, 1108.7, 1318.5, 1760];
      notes.forEach((f, i) => playTone(f, f * 1.01, 0.24, 'sine', 0.15, i * 0.065));
    },

    playCombo(level) {
      const base = 480 + Math.min(level, 6) * 95;
      playTone(base, base * 1.25, 0.12, 'triangle', 0.11);
    },

    playEagleScreech() {
      // Iconic piercing hawk/eagle battle cry + swooping wind boom!
      playTone(2150, 1320, 0.46, 'sawtooth', 0.16);
      playTone(2220, 1380, 0.44, 'triangle', 0.14, 0.02);
      playTone(1780, 980, 0.36, 'sawtooth', 0.12, 0.24);
      playNoise(0.7, 'bandpass', 620, 0.22, 1.1, 0.25);
    },

    playEagleCrash() {
      // Seismic earthquake roar when Mighty Eagle slams the fortress!
      playNoise(0.85, 'lowpass', 380, 0.4, 0.7);
      playTone(95, 22, 0.65, 'sawtooth', 0.28);
      playTone(62, 20, 0.75, 'sine', 0.3);
    },

    playBalloonPop() {
      playNoise(0.055, 'highpass', 1900, 0.22, 1.0);
      playTone(vary(680, 0.1), 220, 0.06, 'sine', 0.15);
    },

    playBossRage() {
      playTone(180, 92, 0.45, 'sawtooth', 0.18);
      playTone(270, 140, 0.42, 'square', 0.1, 0.06);
      playNoise(0.32, 'lowpass', 420, 0.16, 1.1);
    },

    playCriticalHit() {
      playTone(880, 1560, 0.13, 'triangle', 0.18);
      playTone(1174, 2093, 0.15, 'sine', 0.14, 0.04);
    },

    playUpgradeBuy() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => playTone(f, f * 1.01, 0.16, 'triangle', 0.14, i * 0.055));
    },
  };
})();
