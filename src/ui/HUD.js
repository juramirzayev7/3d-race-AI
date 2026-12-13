import { CONFIG, clamp, formatNumber } from '../core/Config.js';

const ARC_LEN = 251.33;

export class HUD {
  constructor() {
    this.root = document.getElementById('hud');
    this.el = {
      mode: document.getElementById('hud-mode'),
      timerLabel: document.getElementById('hud-timer-label'),
      timer: document.getElementById('hud-timer'),
      timerChip: document.querySelector('.timer-chip'),
      coins: document.getElementById('hud-coins'),
      speed: document.getElementById('hud-speed'),
      needle: document.getElementById('speedo-needle'),
      fill: document.getElementById('speedo-fill'),
      nitro: document.getElementById('hud-nitro'),
      nitroVal: document.getElementById('hud-nitro-val'),
      health: document.getElementById('hud-health'),
      healthVal: document.getElementById('hud-health-val'),
      badges: document.getElementById('hud-badges'),
      cam: document.getElementById('hud-cam'),
      dist: document.getElementById('hud-dist'),
      best: document.getElementById('hud-best'),
      toast: document.getElementById('hud-toast'),
      flash: document.getElementById('hud-flash'),
      minimap: document.getElementById('minimap'),
    };
    this.ctx = this.el.minimap ? this.el.minimap.getContext('2d') : null;
    this.toastTimer = 0;
    this.flashTimer = 0;
    this.buildTicks();
    this.lastBadges = '';
  }

  buildTicks() {
    const g = document.getElementById('speedo-ticks');
    if (!g) return;
    const ns = 'http://www.w3.org/2000/svg';
    for (let i = 0; i <= 10; i++) {
      const a = Math.PI * (1 - i / 10);
      const x1 = 100 + Math.cos(a) * 68;
      const y1 = 105 - Math.sin(a) * 68;
      const x2 = 100 + Math.cos(a) * 78;
      const y2 = 105 - Math.sin(a) * 78;
      const line = document.createElementNS(ns, 'line');
      line.setAttribute('x1', x1.toFixed(1));
      line.setAttribute('y1', y1.toFixed(1));
      line.setAttribute('x2', x2.toFixed(1));
      line.setAttribute('y2', y2.toFixed(1));
      if (i % 5 === 0) line.setAttribute('stroke-width', '2.4');
      g.appendChild(line);
    }
  }

  show() {
    this.root.classList.remove('hidden');
  }

  hide() {
    this.root.classList.add('hidden');
  }

  setMode(modeKey) {
    const m = CONFIG.modes[modeKey];
    this.el.mode.textContent = m ? m.label : '';
    this.el.timerLabel.textContent = modeKey === 'time' ? 'VAQT' : 'MASOFA';
  }

  setBest(value) {
    this.el.best.textContent = `Rekord: ${formatNumber(value)} m`;
  }

  setCamera(label) {
    this.el.cam.textContent = label;
  }

  toast(text, duration = 1.6) {
    this.el.toast.textContent = text;
    this.el.toast.classList.add('show');
    this.toastTimer = duration;
  }

  flash() {
    this.el.flash.classList.add('on');
    this.flashTimer = 0.12;
  }

  update(dt, state) {
    const { speed, distance, coins, nitro, health, badges, timeLeft, cameraLabel } = state;

    const kmh = Math.round(speed);
    this.el.speed.textContent = kmh;
    const ratio = clamp(speed / 320, 0, 1);
    this.el.fill.style.strokeDashoffset = (ARC_LEN * (1 - ratio)).toFixed(1);
    this.el.needle.style.transform = `rotate(${(-90 + ratio * 180).toFixed(1)}deg)`;

    this.el.coins.textContent = formatNumber(coins);
    this.el.nitro.style.width = `${Math.round(clamp(nitro, 0, 1) * 100)}%`;
    this.el.nitroVal.textContent = `${Math.round(clamp(nitro, 0, 1) * 100)}%`;
    this.el.health.style.width = `${Math.round(health)}%`;
    this.el.healthVal.textContent = `${Math.round(health)}%`;
    this.el.health.classList.toggle('low', health < 35);

    if (timeLeft !== null && timeLeft !== undefined) {
      const t = Math.max(0, Math.ceil(timeLeft));
      const mm = Math.floor(t / 60);
      const ss = t % 60;
      this.el.timer.textContent = `${mm}:${String(ss).padStart(2, '0')}`;
      this.el.timerChip.classList.toggle('warn', t <= 10);
    } else {
      this.el.timer.textContent = `${formatNumber(distance)} m`;
      this.el.timerChip.classList.remove('warn');
    }

    this.el.dist.textContent = `${formatNumber(distance)} m`;
    if (cameraLabel) this.el.cam.textContent = cameraLabel;

    const badgeHtml = badges
      .map((b) => `<span class="badge ${b.cls || ''}">${b.label}</span>`)
      .join('');
    if (badgeHtml !== this.lastBadges) {
      this.el.badges.innerHTML = badgeHtml;
      this.lastBadges = badgeHtml;
    }

    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.el.toast.classList.remove('show');
    }
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      if (this.flashTimer <= 0) this.el.flash.classList.remove('on');
    }
  }

  drawMinimap(cars, pickups, carX, distance) {
    const ctx = this.ctx;
    if (!ctx) return;
    const W = 132;
    const H = 196;
    const range = 260;
    const playerY = H - 34;
    ctx.clearRect(0, 0, W, H);

    // fon
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, 'rgba(10,24,40,0.9)');
    bg.addColorStop(1, 'rgba(3,8,16,0.95)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const roadLeft = 20;
    const roadRight = W - 20;
    ctx.fillStyle = 'rgba(70,90,110,0.5)';
    ctx.fillRect(roadLeft, 0, roadRight - roadLeft, H);
    ctx.strokeStyle = 'rgba(120,180,220,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(roadLeft, 0);
    ctx.lineTo(roadLeft, H);
    ctx.moveTo(roadRight, 0);
    ctx.lineTo(roadRight, H);
    ctx.stroke();

    // qator chiziqlari
    ctx.strokeStyle = 'rgba(130,180,220,0.18)';
    ctx.setLineDash([5, 7]);
    for (let i = 1; i < 4; i++) {
      const x = roadLeft + ((roadRight - roadLeft) / 4) * i;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // masofa belgilari
    ctx.fillStyle = 'rgba(140,170,200,0.5)';
    ctx.font = '8px Segoe UI, Arial';
    for (let i = 1; i <= 3; i++) {
      const y = playerY - (i / 3) * (playerY - 16);
      ctx.fillRect(roadLeft, y, roadRight - roadLeft, 1);
      ctx.fillText(`${Math.round((range / 3) * i)}m`, 2, y + 2);
    }

    const mapX = (x) => W / 2 + (x / CONFIG.road.half) * ((roadRight - roadLeft) / 2 - 4);
    const mapY = (dz) => playerY - (dz / range) * (playerY - 14);

    // trafik
    for (const c of cars) {
      const y = mapY(c.dz);
      if (y < 4 || y > H) continue;
      ctx.fillStyle = c.changing ? '#ffc53d' : 'rgba(255,86,110,0.92)';
      ctx.fillRect(mapX(c.x) - 5, y - 8, 10, 14);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(mapX(c.x) - 5, y - 8, 10, 2);
    }

    // yig'iladigan narsalar
    for (const p of pickups) {
      const y = mapY(p.dz);
      if (y < 4 || y > H) continue;
      ctx.fillStyle = p.type === 'nitro' ? '#4fe6ff' : p.type === 'magnet' ? '#ff5fae' : '#ffab3d';
      ctx.beginPath();
      ctx.arc(mapX(p.x), y, p.type === 'ramp' ? 3.5 : 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // o'yinchi
    const px = mapX(carX);
    ctx.save();
    ctx.translate(px, playerY);
    ctx.fillStyle = '#7af7c8';
    ctx.shadowColor = 'rgba(122,247,200,0.9)';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    void distance;
  }
}
