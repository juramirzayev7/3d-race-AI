import { CAR_COLORS, UPGRADES, ENVIRONMENTS, upgradePrice, formatNumber } from '../core/Config.js';

export const COLOR_COST = 50;

export class Screens {
  constructor(game) {
    this.game = game;
    this.save = game.save;
    this.names = ['menu', 'garage', 'records', 'pause', 'over'];
    this.elements = {};
    for (const n of this.names) this.elements[n] = document.getElementById(`screen-${n}`);
    this.current = null;
    this.buildSwatches();
    this.buildEnvPause();
    this.bind();
  }

  get(name) {
    return this.elements[name];
  }

  show(name) {
    for (const n of this.names) {
      this.elements[n].classList.toggle('active', n === name);
    }
    this.current = name;
    if (name === 'menu') this.renderMenu();
    if (name === 'garage') this.renderGarage();
    if (name === 'records') this.renderRecords();
    if (name === 'pause') this.renderPause();
  }

  hideAll() {
    for (const n of this.names) this.elements[n].classList.remove('active');
    this.current = null;
  }

  buildSwatches() {
    const makeRow = (container, onClick) => {
      container.innerHTML = '';
      for (const c of CAR_COLORS) {
        const b = document.createElement('button');
        b.className = 'swatch';
        b.style.background = `linear-gradient(145deg, ${c.hex}, ${this.darken(c.hex, 0.55)})`;
        b.title = c.label;
        b.dataset.color = c.hex;
        b.addEventListener('click', () => onClick(c.hex));
        container.appendChild(b);
      }
    };
    this.menuSwatchEl = document.getElementById('menu-swatches');
    this.garageSwatchEl = document.getElementById('garage-swatches');
    makeRow(this.menuSwatchEl, (hex) => this.game.setCarColor(hex));
    makeRow(this.garageSwatchEl, (hex) => this.game.setCarColor(hex));
  }

  darken(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.round(((n >> 16) & 255) * f);
    const g = Math.round(((n >> 8) & 255) * f);
    const b = Math.round((n & 255) * f);
    return `rgb(${r},${g},${b})`;
  }

  buildEnvPause() {
    const box = document.getElementById('pause-env');
    box.innerHTML = '';
    for (const [key, env] of Object.entries(ENVIRONMENTS)) {
      const b = document.createElement('button');
      b.textContent = env.label;
      b.dataset.pauseEnv = key;
      b.addEventListener('click', () => this.game.setEnv(key));
      box.appendChild(b);
    }
  }

  bind() {
    document.getElementById('overlay').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (btn) {
        this.game.audio.init();
        this.game.audio.ui();
        this.handleAction(btn.dataset.action);
        return;
      }
      const envBtn = e.target.closest('[data-env]');
      if (envBtn) {
        this.game.setEnv(envBtn.dataset.env);
        this.game.audio.init();
        this.game.audio.ui();
      }
    });

    document.getElementById('menu-sound').addEventListener('click', (e) => {
      e.stopPropagation();
      this.game.audio.init();
      this.game.toggleSound();
    });
    document.getElementById('pause-sound').addEventListener('click', (e) => {
      e.stopPropagation();
      this.game.audio.init();
      this.game.toggleSound();
    });
  }

  handleAction(action) {
    switch (action) {
      case 'start-endless':
        this.game.startMode('endless');
        break;
      case 'start-time':
        this.game.startMode('time');
        break;
      case 'garage':
        this.show('garage');
        break;
      case 'records':
        this.show('records');
        break;
      case 'back-menu':
        this.show('menu');
        break;
      case 'resume':
        this.game.resume();
        break;
      case 'restart':
        this.game.restart();
        break;
      case 'quit':
        this.game.quitToMenu();
        break;
      case 'camera':
        this.game.cycleCamera();
        this.renderPause();
        break;
      default:
        break;
    }
  }

  renderMenu() {
    const d = this.save.data;
    document.getElementById('menu-coins').textContent = formatNumber(d.coins);
    const best = Math.max(d.records.endless || 0, d.records.time || 0);
    document.getElementById('menu-best').textContent = `${formatNumber(best)} m`;

    for (const b of document.querySelectorAll('#env-grid .env-tile')) {
      b.classList.toggle('active', b.dataset.env === d.env);
    }
    for (const s of this.menuSwatchEl.querySelectorAll('.swatch')) {
      s.classList.toggle('active', s.dataset.color.toLowerCase() === d.color.toLowerCase());
    }
    this.updateSoundButtons();
  }

  renderGarage() {
    const d = this.save.data;
    document.getElementById('garage-coins').textContent = formatNumber(d.coins);
    for (const s of this.garageSwatchEl.querySelectorAll('.swatch')) {
      s.classList.toggle('active', s.dataset.color.toLowerCase() === d.color.toLowerCase());
    }

    const list = document.getElementById('upgrade-list');
    list.innerHTML = '';
    for (const upg of UPGRADES) {
      const level = d.upgrades[upg.key] || 0;
      const maxed = level >= upg.max;
      const price = upgradePrice(upg, level);
      const row = document.createElement('div');
      row.className = 'upgrade';
      row.innerHTML = `
        <div class="upgrade-main">
          <div class="upgrade-title">
            <span>${upg.label}</span>
            <span>${level}/${upg.max} · ${upg.effect(level)}</span>
          </div>
          <div class="pips">${Array.from({ length: upg.max }, (_, i) => `<span class="pip ${i < level ? 'on' : ''}"></span>`).join('')}</div>
        </div>
      `;
      const btn = document.createElement('button');
      btn.className = 'buy-btn' + (maxed ? ' max' : '');
      btn.textContent = maxed ? 'Maksimal' : `${formatNumber(price)} tanga`;
      btn.disabled = maxed || d.coins < price;
      if (!maxed) btn.addEventListener('click', () => this.game.buyUpgrade(upg.key));
      row.appendChild(btn);
      list.appendChild(row);
    }

    const note = document.getElementById('garage-note');
    note.textContent = `Rangni o'zgartirish ${COLOR_COST} tanga. Yangilanishlar darhol saqlanadi.`;
  }

  renderRecords() {
    const r = this.save.data.records;
    const rows = [
      ['Cheksiz shosse rekordi', `${formatNumber(r.endless || 0)} m`],
      ['Vaqtga qarshi rekordi', `${formatNumber(r.time || 0)} m`],
      ['Eng yuqori tezlik', `${formatNumber(r.topSpeed || 0)} km/soat`],
      ['Jami yugurishlar', formatNumber(r.runs || 0)],
      ['Yig\'ilgan tangalar', formatNumber(r.coinsEarned || 0)],
      ['Hisobdagi tanga', formatNumber(this.save.data.coins)],
    ];
    const list = document.getElementById('record-list');
    list.innerHTML = rows
      .map(([k, v], i) => `<div class="record-row ${i === 0 ? 'gold' : ''}"><span>${k}</span><strong class="mono">${v}</strong></div>`)
      .join('');
  }

  renderPause() {
    for (const b of document.querySelectorAll('#pause-env button')) {
      b.classList.toggle('active', b.dataset.pauseEnv === this.save.data.env);
    }
    document.getElementById('pause-cam-btn').textContent = `Kamera: ${this.game.cameraLabel()}`;
    this.updateSoundButtons();
  }

  renderOver(data) {
    document.getElementById('over-kicker').textContent = data.modeLabel;
    document.getElementById('over-title').textContent = data.record ? 'Yangi rekord!' : 'Yaxshi harakat!';
    document.getElementById('over-dist').textContent = `${formatNumber(data.distance)} m`;
    document.getElementById('over-coins').textContent = formatNumber(data.coins);
    document.getElementById('over-speed').textContent = `${formatNumber(data.topSpeed)} km/soat`;
    document.getElementById('over-record').textContent = `${formatNumber(data.recordValue)} m`;
    document.getElementById('over-new').classList.toggle('hidden', !data.record);
    this.show('over');
  }

  updateSoundButtons() {
    const on = !this.game.audio.muted;
    const menuBtn = document.getElementById('menu-sound');
    menuBtn.classList.toggle('off', !on);
    menuBtn.nextElementSibling.textContent = on ? 'Ovoz yoqilgan' : 'Ovoz o\'chirilgan';
    document.getElementById('pause-sound').textContent = `Ovoz: ${on ? 'Yoqilgan' : "O'chirilgan"}`;
  }

  updateEnvSelection() {
    const env = this.save.data.env;
    for (const b of document.querySelectorAll('#env-grid .env-tile')) {
      b.classList.toggle('active', b.dataset.env === env);
    }
    for (const b of document.querySelectorAll('#pause-env button')) {
      b.classList.toggle('active', b.dataset.pauseEnv === env);
    }
  }

  refreshColors() {
    const c = this.save.data.color.toLowerCase();
    for (const row of [this.menuSwatchEl, this.garageSwatchEl]) {
      for (const s of row.querySelectorAll('.swatch')) {
        s.classList.toggle('active', s.dataset.color.toLowerCase() === c);
      }
    }
  }
}
