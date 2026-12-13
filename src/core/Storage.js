// localStorage asosidagi saqlash tizimi
const KEY = 'poyga3d_save_v1';

const DEFAULTS = {
  coins: 180,
  color: '#e63946',
  upgrades: { engine: 0, brakes: 0, nitro: 0, tires: 0 },
  sound: true,
  env: 'day',
  camera: 0,
  records: { endless: 0, time: 0, topSpeed: 0, coinsEarned: 0, runs: 0 },
};

const clone = (v) => JSON.parse(JSON.stringify(v));

function merge(base, patch) {
  const out = clone(base);
  if (!patch || typeof patch !== 'object') return out;
  for (const k of Object.keys(out)) {
    if (!(k in patch)) continue;
    if (out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) {
      out[k] = merge(out[k], patch[k]);
    } else if (typeof patch[k] === typeof out[k]) {
      out[k] = patch[k];
    } else if (typeof out[k] === 'number' && typeof patch[k] === 'number') {
      out[k] = patch[k];
    }
  }
  return out;
}

export class SaveData {
  constructor() {
    this.data = clone(DEFAULTS);
    this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) this.data = merge(DEFAULTS, JSON.parse(raw));
    } catch (err) {
      console.warn('Saqlash ma\'lumotini o\'qishda xato:', err);
      this.data = clone(DEFAULTS);
    }
    this.data.records = this.data.records || {};
  }

  save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch (err) {
      console.warn('Saqlashda xato:', err);
    }
  }

  get coins() {
    return this.data.coins;
  }

  addCoins(n) {
    this.data.coins = Math.max(0, Math.round(this.data.coins + n));
    if (n > 0) this.data.records.coinsEarned = (this.data.records.coinsEarned || 0) + n;
    this.save();
    return this.data.coins;
  }

  spend(n) {
    if (this.data.coins < n) return false;
    this.data.coins -= n;
    this.save();
    return true;
  }

  set(key, value) {
    this.data[key] = value;
    this.save();
  }

  setUpgrade(key, level) {
    this.data.upgrades[key] = level;
    this.save();
  }

  submitRun(modeKey, distance, topSpeed) {
    const recs = this.data.records;
    recs.runs = (recs.runs || 0) + 1;
    let isRecord = false;
    if (distance > (recs[modeKey] || 0)) {
      recs[modeKey] = Math.round(distance);
      isRecord = true;
    }
    if (topSpeed > (recs.topSpeed || 0)) recs.topSpeed = Math.round(topSpeed);
    this.save();
    return isRecord;
  }
}
