// Pre-allocated Object Pool for particles, shockwaves, and floating score popups
window.AB = window.AB || {};

window.AB.Particles = (function () {
  const CFG = window.AB.CONFIG;
  const GROUND_Y = CFG.WORLD.GROUND_Y;

  const pool = [];
  for (let i = 0; i < CFG.JUICE.PARTICLE_POOL_SIZE; i++) {
    pool.push({
      active: false,
      kind: 'shard', // shard | feather | smoke | spark | ring
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 6,
      sizeEnd: 6,
      angle: 0,
      vAngle: 0,
      color: '#fff',
      stroke: null,
      life: 0,
      maxLife: 1,
      gravity: 0.25,
      drag: 0.985,
      swayPhase: 0,
      aspect: 1,
    });
  }

  const textPool = [];
  for (let i = 0; i < CFG.JUICE.FLOATING_TEXT_POOL_SIZE; i++) {
    textPool.push({
      active: false,
      x: 0,
      y: 0,
      vy: -1.4,
      text: '',
      color: '#FFFFFF',
      stroke: '#18181B',
      scale: 1,
      life: 0,
      maxLife: 1.0,
    });
  }

  // Persistent ground debris pool (shards that settle on the grass after destruction)
  const groundDebrisPool = [];
  for (let i = 0; i < CFG.JUICE.GROUND_DEBRIS_POOL_SIZE; i++) {
    groundDebrisPool.push({
      active: false,
      x: 0,
      y: 0,
      w: 8,
      h: 4,
      angle: 0,
      color: '#C68642',
      stroke: '#6B421B',
      alpha: 0.9,
    });
  }

  // Persistent ground scorch craters left by explosions
  const scorchPool = [];
  for (let i = 0; i < 16; i++) {
    scorchPool.push({ active: false, x: 0, rx: 40, alpha: 0.55 });
  }

  // Comic jagged starburst callouts (BAM!, SMASH!, KABOOM!)
  const comicPool = [];
  for (let i = 0; i < 12; i++) {
    comicPool.push({ active: false, x: 0, y: 0, text: 'BAM!', color: '#FACC15', life: 0, maxLife: 0.42, scale: 1 });
  }

  let nextParticleIdx = 0;
  let nextTextIdx = 0;
  let nextDebrisIdx = 0;
  let nextScorchIdx = 0;
  let nextComicIdx = 0;

  function settleGroundDebris(p) {
    const d = groundDebrisPool[nextDebrisIdx];
    nextDebrisIdx = (nextDebrisIdx + 1) % groundDebrisPool.length;
    d.active = true;
    d.x = p.x;
    d.y = GROUND_Y - 1 + rand(-2, 4);
    d.w = Math.min(18, Math.max(4, p.size * p.aspect * 0.72));
    d.h = Math.min(8, Math.max(2.5, p.size * 0.45));
    d.angle = rand(-0.22, 0.22);
    d.color = p.color;
    d.stroke = p.stroke;
    d.alpha = rand(0.75, 0.95);
  }

  function acquireParticle() {
    const len = pool.length;
    for (let i = 0; i < len; i++) {
      const idx = (nextParticleIdx + i) % len;
      if (!pool[idx].active) {
        nextParticleIdx = (idx + 1) % len;
        return pool[idx];
      }
    }
    const p = pool[nextParticleIdx];
    nextParticleIdx = (nextParticleIdx + 1) % len;
    return p;
  }

  function acquireText() {
    const len = textPool.length;
    for (let i = 0; i < len; i++) {
      const idx = (nextTextIdx + i) % len;
      if (!textPool[idx].active) {
        nextTextIdx = (idx + 1) % len;
        return textPool[idx];
      }
    }
    const t = textPool[nextTextIdx];
    nextTextIdx = (nextTextIdx + 1) % len;
    return t;
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }

  return {
    clear() {
      for (let i = 0; i < pool.length; i++) pool[i].active = false;
      for (let i = 0; i < textPool.length; i++) textPool[i].active = false;
      for (let i = 0; i < groundDebrisPool.length; i++) groundDebrisPool[i].active = false;
      for (let i = 0; i < scorchPool.length; i++) scorchPool[i].active = false;
      for (let i = 0; i < comicPool.length; i++) comicPool[i].active = false;
    },

    spawnScorch(x, radius = 64) {
      const s = scorchPool[nextScorchIdx];
      nextScorchIdx = (nextScorchIdx + 1) % scorchPool.length;
      s.active = true;
      s.x = x;
      s.rx = Math.max(26, Math.min(115, radius * 0.44));
      s.alpha = rand(0.45, 0.65);
    },

    spawnComicBurst(x, y, text = 'BAM!', color = '#FACC15', scale = 1) {
      const c = comicPool[nextComicIdx];
      nextComicIdx = (nextComicIdx + 1) % comicPool.length;
      c.active = true;
      c.x = x;
      c.y = y;
      c.text = text;
      c.color = color;
      c.scale = scale;
      c.life = 0;
      c.maxLife = 0.44;
    },

    spawnGroundDust(x, intensity = 0.6) {
      const count = Math.max(4, Math.min(12, Math.round(5 + intensity * 7)));
      for (let i = 0; i < count; i++) {
        const p = acquireParticle();
        const dir = i % 2 === 0 ? 1 : -1;
        p.active = true;
        p.kind = 'smoke';
        p.x = x + rand(-18, 18);
        p.y = GROUND_Y - rand(2, 8);
        p.vx = dir * rand(0.8, 3.6) * (0.6 + intensity * 0.7);
        p.vy = -rand(0.5, 2.2) * (0.6 + intensity * 0.6);
        p.size = rand(6, 12) * (0.7 + intensity * 0.4);
        p.sizeEnd = rand(16, 28) * (0.7 + intensity * 0.4);
        p.color = pick(['#D9C5A7', '#C9B18F', '#E6DBC8', '#B89B74']);
        p.stroke = null;
        p.life = 0;
        p.maxLife = rand(0.38, 0.68);
        p.gravity = -0.015;
        p.drag = 0.92;
      }
    },

    spawnDebris(x, y, material, count = 12, speedScale = 1) {
      const matCfg = CFG.MATERIALS[material] || CFG.MATERIALS.wood;
      const colors = matCfg.particleColors;
      for (let i = 0; i < count; i++) {
        const p = acquireParticle();
        const ang = rand(0, Math.PI * 2);
        const spd = rand(2.2, 8.5) * speedScale;
        p.active = true;
        p.kind = 'shard';
        p.x = x + rand(-12, 12);
        p.y = y + rand(-12, 12);
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd - rand(1.2, 3.8);
        p.size = rand(5, 13) * (material === 'stone' ? 1.15 : 1);
        p.sizeEnd = p.size * 0.7;
        p.aspect = material === 'wood' ? rand(1.8, 3.4) : rand(0.9, 1.7);
        p.angle = rand(0, Math.PI * 2);
        p.vAngle = rand(-0.26, 0.26);
        p.color = pick(colors);
        p.stroke = matCfg.stroke;
        p.life = 0;
        p.maxLife = rand(0.55, 1.05);
        p.gravity = material === 'ice' ? 0.24 : 0.32;
        p.drag = 0.985;
      }
    },

    spawnFeathers(x, y, color, count = 8) {
      for (let i = 0; i < count; i++) {
        const p = acquireParticle();
        const ang = rand(0, Math.PI * 2);
        const spd = rand(1.4, 5.2);
        p.active = true;
        p.kind = 'feather';
        p.x = x + rand(-8, 8);
        p.y = y + rand(-8, 8);
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd - rand(1.5, 3.0);
        p.size = rand(8, 13);
        p.sizeEnd = p.size;
        p.aspect = 2.2;
        p.angle = rand(0, Math.PI * 2);
        p.vAngle = rand(-0.12, 0.12);
        p.color = color;
        p.stroke = null;
        p.life = 0;
        p.maxLife = rand(0.85, 1.45);
        p.gravity = 0.045;
        p.drag = 0.955;
        p.swayPhase = rand(0, Math.PI * 2);
      }
    },

    spawnPigPop(x, y, radius = 22) {
      // Soft comic puff cloud + shock ring
      this.spawnRing(x, y, radius * 0.8, radius * 2.5, 'rgba(255, 255, 255, 0.85)', 0.32);
      const puffCount = 10;
      for (let i = 0; i < puffCount; i++) {
        const p = acquireParticle();
        const ang = (i / puffCount) * Math.PI * 2 + rand(-0.2, 0.2);
        const spd = rand(1.2, 4.2);
        p.active = true;
        p.kind = 'smoke';
        p.x = x + Math.cos(ang) * rand(2, 8);
        p.y = y + Math.sin(ang) * rand(2, 8);
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd - 0.8;
        p.size = rand(10, 18);
        p.sizeEnd = rand(22, 34);
        p.color = i % 3 === 0 ? '#D9F2B4' : '#FFFFFF';
        p.stroke = null;
        p.life = 0;
        p.maxLife = rand(0.45, 0.72);
        p.gravity = -0.025;
        p.drag = 0.92;
      }
    },

    spawnExplosion(x, y, radius = 200) {
      this.spawnRing(x, y, 18, radius * 1.15, '#FF9F1C', 0.38);
      this.spawnRing(x, y, 10, radius * 0.78, '#FFF3B0', 0.24);

      // Fire & dark smoke billows
      for (let i = 0; i < 24; i++) {
        const p = acquireParticle();
        const ang = rand(0, Math.PI * 2);
        const spd = rand(2.2, 11.5);
        const isFire = i < 14;
        p.active = true;
        p.kind = 'smoke';
        p.x = x + rand(-14, 14);
        p.y = y + rand(-14, 14);
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd - rand(0.5, 2.5);
        p.size = isFire ? rand(16, 30) : rand(14, 24);
        p.sizeEnd = isFire ? rand(4, 10) : rand(38, 56);
        p.color = isFire
          ? pick(['#FFF3B0', '#FFB703', '#FB8500', '#E63946'])
          : pick(['#4A4E57', '#6C757D', '#2B2D42']);
        p.stroke = null;
        p.life = 0;
        p.maxLife = isFire ? rand(0.32, 0.58) : rand(0.55, 1.05);
        p.gravity = isFire ? -0.05 : -0.04;
        p.drag = 0.91;
      }

      // Bright flying sparks
      for (let i = 0; i < 22; i++) {
        const p = acquireParticle();
        const ang = rand(0, Math.PI * 2);
        const spd = rand(6.5, 16.5);
        p.active = true;
        p.kind = 'spark';
        p.x = x;
        p.y = y;
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd - rand(1, 4);
        p.size = rand(3, 6);
        p.sizeEnd = 1;
        p.color = pick(['#FFF3B0', '#FFD166', '#FF6B35']);
        p.stroke = null;
        p.life = 0;
        p.maxLife = rand(0.35, 0.72);
        p.gravity = 0.28;
        p.drag = 0.96;
      }
    },

    spawnRing(x, y, startRadius, endRadius, color = '#FFFFFF', maxLife = 0.35) {
      const p = acquireParticle();
      p.active = true;
      p.kind = 'ring';
      p.x = x;
      p.y = y;
      p.vx = 0;
      p.vy = 0;
      p.size = startRadius;
      p.sizeEnd = endRadius;
      p.color = color;
      p.stroke = null;
      p.life = 0;
      p.maxLife = maxLife;
      p.gravity = 0;
      p.drag = 1;
    },

    spawnSparks(x, y, color = '#FFE066', count = 6) {
      for (let i = 0; i < count; i++) {
        const p = acquireParticle();
        const ang = rand(0, Math.PI * 2);
        const spd = rand(2, 6.5);
        p.active = true;
        p.kind = 'spark';
        p.x = x;
        p.y = y;
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd;
        p.size = rand(2.5, 4.5);
        p.sizeEnd = 0.8;
        p.color = color;
        p.stroke = null;
        p.life = 0;
        p.maxLife = rand(0.22, 0.42);
        p.gravity = 0.14;
        p.drag = 0.94;
      }
    },

    spawnFrostBurst(x, y, count = 14) {
      this.spawnRing(x, y, 12, 86, '#BAE6FD', 0.34);
      for (let i = 0; i < count; i++) {
        const p = acquireParticle();
        const ang = rand(0, Math.PI * 2);
        const spd = rand(1.5, 6.2);
        p.active = true;
        p.kind = 'shard';
        p.x = x + rand(-18, 18);
        p.y = y + rand(-18, 18);
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd - 1.2;
        p.size = rand(4, 8);
        p.sizeEnd = 1.5;
        p.aspect = 1.2;
        p.angle = rand(0, Math.PI * 2);
        p.vAngle = rand(-0.2, 0.2);
        p.color = pick(['#E0F2FE', '#7DD3FC', '#38BDF8', '#FFFFFF']);
        p.stroke = '#0284C7';
        p.life = 0;
        p.maxLife = rand(0.45, 0.85);
        p.gravity = 0.08;
        p.drag = 0.94;
      }
    },

    spawnGoldenBurst(x, y, count = 26) {
      this.spawnRing(x, y, 10, 120, '#FACC15', 0.42);
      for (let i = 0; i < count; i++) {
        const p = acquireParticle();
        const ang = rand(0, Math.PI * 2);
        const spd = rand(3.5, 11.5);
        p.active = true;
        p.kind = 'shard';
        p.x = x;
        p.y = y;
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd - rand(1.5, 4.5);
        p.size = rand(5, 10);
        p.sizeEnd = 2;
        p.aspect = rand(1.2, 2.2);
        p.angle = rand(0, Math.PI * 2);
        p.vAngle = rand(-0.3, 0.3);
        p.color = pick(['#FACC15', '#FEF08A', '#F59E0B', '#FFFFFF', '#FB7185', '#38BDF8']);
        p.stroke = null;
        p.life = 0;
        p.maxLife = rand(0.75, 1.35);
        p.gravity = 0.14;
        p.drag = 0.96;
      }
    },

    spawnFloatingText(x, y, text, color = '#FFFFFF', scale = 1) {
      const t = acquireText();
      t.active = true;
      t.x = x;
      t.y = y;
      t.vy = -1.65;
      t.text = text;
      t.color = color;
      t.stroke = '#18181B';
      t.scale = scale;
      t.life = 0;
      t.maxLife = 1.05;
    },

    update(dtSec) {
      const stepScale = dtSec * 60;
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        if (!p.active) continue;
        p.life += dtSec;
        if (p.life >= p.maxLife) {
          p.active = false;
          continue;
        }
        if (p.kind === 'ring') continue;

        p.vx *= Math.pow(p.drag, stepScale);
        p.vy = p.vy * Math.pow(p.drag, stepScale) + p.gravity * stepScale;

        if (p.kind === 'feather') {
          p.swayPhase += dtSec * 6.5;
          p.x += (p.vx + Math.sin(p.swayPhase) * 0.9) * stepScale;
          p.y += p.vy * stepScale;
          p.angle += p.vAngle * stepScale;
        } else {
          p.x += p.vx * stepScale;
          p.y += p.vy * stepScale;
          p.angle += p.vAngle * stepScale;
        }

        // Bounce shards off ground and settle small chips permanently on the grass
        if (p.kind === 'shard' && p.y > GROUND_Y - 3) {
          p.y = GROUND_Y - 3;
          if (Math.abs(p.vy) < 1.35 && Math.abs(p.vx) < 1.8) {
            if (Math.random() < 0.58) settleGroundDebris(p);
            p.active = false;
            continue;
          }
          p.vy = -Math.abs(p.vy) * 0.34;
          p.vx *= 0.68;
          p.vAngle *= 0.6;
        }
      }

      for (let i = 0; i < textPool.length; i++) {
        const t = textPool[i];
        if (!t.active) continue;
        t.life += dtSec;
        if (t.life >= t.maxLife) {
          t.active = false;
          continue;
        }
        t.y += t.vy * stepScale;
        t.vy *= Math.pow(0.96, stepScale);
      }

      for (let i = 0; i < comicPool.length; i++) {
        const c = comicPool[i];
        if (!c.active) continue;
        c.life += dtSec;
        if (c.life >= c.maxLife) c.active = false;
      }
    },

    renderGroundDebris(ctx) {
      // Render charred ground blast craters beneath debris
      for (let i = 0; i < scorchPool.length; i++) {
        const s = scorchPool[i];
        if (!s.active) continue;
        ctx.save();
        ctx.globalAlpha = s.alpha;
        const g = ctx.createRadialGradient(s.x, GROUND_Y + 2, 4, s.x, GROUND_Y + 2, s.rx);
        g.addColorStop(0, '#18181B');
        g.addColorStop(0.65, 'rgba(24, 24, 27, 0.55)');
        g.addColorStop(1, 'rgba(24, 24, 27, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(s.x, GROUND_Y + 3, s.rx, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      for (let i = 0; i < groundDebrisPool.length; i++) {
        const d = groundDebrisPool[i];
        if (!d.active) continue;
        ctx.save();
        ctx.globalAlpha = d.alpha;
        ctx.translate(d.x, d.y);
        ctx.rotate(d.angle);
        ctx.fillStyle = d.color;
        ctx.fillRect(-d.w / 2, -d.h / 2, d.w, d.h);
        if (d.stroke) {
          ctx.strokeStyle = d.stroke;
          ctx.lineWidth = 0.8;
          ctx.strokeRect(-d.w / 2, -d.h / 2, d.w, d.h);
        }
        ctx.restore();
      }
    },

    render(ctx) {
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        if (!p.active) continue;
        const progress = p.life / p.maxLife;
        const alpha = progress < 0.7 ? 1 : 1 - (progress - 0.7) / 0.3;
        const curSize = p.size + (p.sizeEnd - p.size) * progress;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));

        if (p.kind === 'ring') {
          const easeOut = 1 - Math.pow(1 - progress, 3);
          const r = p.size + (p.sizeEnd - p.size) * easeOut;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1.5, (1 - progress) * 8);
          ctx.stroke();
        } else if (p.kind === 'smoke') {
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(1, curSize), 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();
        } else if (p.kind === 'spark') {
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 1.8, p.y - p.vy * 1.8);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1.5, curSize);
          ctx.lineCap = 'round';
          ctx.stroke();
        } else if (p.kind === 'feather') {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.beginPath();
          ctx.ellipse(0, 0, curSize * 0.7, curSize * 0.28, 0, 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.fill();
        } else {
          // shard
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          const w = curSize * p.aspect;
          const h = curSize * 0.65;
          ctx.fillStyle = p.color;
          ctx.fillRect(-w / 2, -h / 2, w, h);
          if (p.stroke) {
            ctx.strokeStyle = p.stroke;
            ctx.lineWidth = 1;
            ctx.strokeRect(-w / 2, -h / 2, w, h);
          }
        }
        ctx.restore();
      }

      // Render comic starburst impact badges (BAM! / SMASH! / KABOOM!)
      for (let i = 0; i < comicPool.length; i++) {
        const c = comicPool[i];
        if (!c.active) continue;
        const pr = c.life / c.maxLife;
        const sc = c.scale * (pr < 0.25 ? 0.4 + (pr / 0.25) * 0.78 : 1.18 - (pr - 0.25) * 0.25);
        const alpha = pr < 0.65 ? 1 : 1 - (pr - 0.65) / 0.35;
        ctx.save();
        ctx.globalAlpha = Math.max(0, alpha);
        ctx.translate(c.x, c.y);
        ctx.scale(sc, sc);
        // Jagged 10-point comic burst polygon
        ctx.beginPath();
        const spikes = 10;
        for (let k = 0; k < spikes * 2; k++) {
          const rad = k % 2 === 0 ? 44 : 26;
          const a = (k / (spikes * 2)) * Math.PI * 2;
          const px = Math.cos(a) * rad * 1.15;
          const py = Math.sin(a) * rad * 0.72;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fillStyle = c.color;
        ctx.fill();
        ctx.strokeStyle = '#18181B';
        ctx.lineWidth = 2.6;
        ctx.stroke();

        ctx.font = '900 16px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#18181B';
        ctx.fillText(c.text, 0, 1);
        ctx.restore();
      }

      // Render floating score popups on top
      for (let i = 0; i < textPool.length; i++) {
        const t = textPool[i];
        if (!t.active) continue;
        const progress = t.life / t.maxLife;
        // EaseOutBack pop-in during first 18% of lifetime
        let popScale = 1;
        if (progress < 0.18) {
          const u = progress / 0.18;
          const c1 = 1.70158;
          const c3 = c1 + 1;
          popScale = 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
        }
        const alpha = progress < 0.65 ? 1 : 1 - (progress - 0.65) / 0.35;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.translate(t.x, t.y);
        ctx.scale(t.scale * popScale, t.scale * popScale);
        ctx.font = '800 24px "JetBrains Mono", "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 5;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = t.stroke;
        ctx.strokeText(t.text, 0, 0);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, 0, 0);
        ctx.restore();
      }
    },
  };
})();
