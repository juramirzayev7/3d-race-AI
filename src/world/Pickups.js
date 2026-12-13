import * as THREE from 'three';
import { CONFIG, rand, randInt, clamp } from '../core/Config.js';

const LANES = CONFIG.road.lanes;

function coinGeoMat() {
  const geo = new THREE.TorusGeometry(0.34, 0.115, 8, 20);
  const mat = new THREE.MeshStandardMaterial({
    color: '#ffca3a',
    emissive: new THREE.Color('#b57c00'),
    emissiveIntensity: 0.85,
    metalness: 1,
    roughness: 0.22,
  });
  return { geo, mat };
}

function makeBoostTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(8,26,38,0.92)';
  ctx.fillRect(0, 0, 128, 256);
  ctx.strokeStyle = '#28e0ff';
  ctx.lineWidth = 6;
  ctx.strokeRect(4, 4, 120, 248);
  ctx.strokeStyle = '#7af7c8';
  ctx.lineWidth = 12;
  for (let i = 0; i < 3; i++) {
    const y = 52 + i * 70;
    ctx.beginPath();
    ctx.moveTo(24, y + 34);
    ctx.lineTo(64, y);
    ctx.lineTo(104, y + 34);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Pickups {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.items = [];
    this.frontier = 0;
    this.events = [];
    this.time = 0;

    this.geos = {
      coin: coinGeoMat(),
      nitro: new THREE.IcosahedronGeometry(0.46, 0),
      magnet: new THREE.OctahedronGeometry(0.46, 0),
      boost: new THREE.PlaneGeometry(3.2, 7),
    };

    this.mats = {
      nitro: new THREE.MeshStandardMaterial({ color: '#9ff6ff', emissive: new THREE.Color('#22c9ff'), emissiveIntensity: 2.2, metalness: 0.6, roughness: 0.2 }),
      magnet: new THREE.MeshStandardMaterial({ color: '#ffc4e4', emissive: new THREE.Color('#ff2e88'), emissiveIntensity: 1.9, metalness: 0.7, roughness: 0.25 }),
      boost: new THREE.MeshBasicMaterial({ map: makeBoostTexture(), transparent: true, opacity: 0.95, depthWrite: false }),
      ramp: new THREE.MeshStandardMaterial({ color: '#3b4655', metalness: 0.8, roughness: 0.35 }),
      rampGlow: new THREE.MeshStandardMaterial({ color: '#ffb347', emissive: new THREE.Color('#ff8a00'), emissiveIntensity: 2.4, roughness: 0.4 }),
    };

    this.maxCounts = { coin: 90, nitro: 8, magnet: 3, boost: 6, ramp: 5 };
    this.counts = { coin: 0, nitro: 0, magnet: 0, boost: 0, ramp: 0 };
  }

  buildMesh(type) {
    if (type === 'coin') {
      const m = new THREE.Mesh(this.geos.coin.geo, this.geos.coin.mat);
      m.castShadow = false;
      return m;
    }
    if (type === 'nitro' || type === 'magnet') {
      const g = new THREE.Group();
      const core = new THREE.Mesh(this.geos[type], this.mats[type]);
      g.add(core);
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.72, 0.045, 6, 24),
        new THREE.MeshBasicMaterial({ color: type === 'nitro' ? '#7af7c8' : '#ff8ac4', transparent: true, opacity: 0.8 })
      );
      ring.rotation.x = Math.PI / 2;
      g.add(ring);
      g.userData.core = core;
      g.userData.ring = ring;
      return g;
    }
    if (type === 'boost') {
      const m = new THREE.Mesh(this.geos.boost, this.mats.boost);
      m.rotation.x = -Math.PI / 2;
      return m;
    }
    if (type === 'ramp') {
      const g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.28, 7), this.mats.ramp);
      base.rotation.x = 0.19;
      base.position.y = 0.6;
      base.castShadow = true;
      base.receiveShadow = true;
      g.add(base);
      for (const side of [-1, 1]) {
        const strip = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.1, 6.9), this.mats.rampGlow);
        strip.rotation.x = 0.19;
        strip.position.set(side * 1.62, 0.78, 0);
        g.add(strip);
      }
      return g;
    }
    return new THREE.Group();
  }

  addItem(type, x, z) {
    if (this.counts[type] >= this.maxCounts[type]) return null;
    let item = this.items.find((it) => it.type === type && !it.active);
    if (!item) {
      const mesh = this.buildMesh(type);
      this.group.add(mesh);
      item = { type, mesh, x: 0, z: 0, active: false, phase: Math.random() * 10, collected: false };
      this.items.push(item);
      this.counts[type]++;
    }
    item.x = x;
    item.z = z;
    item.active = true;
    item.collected = false;
    item.mesh.visible = true;
    item.mesh.position.set(x, this.baseY(type), z);
    return item;
  }

  baseY(type) {
    if (type === 'coin') return 1.05;
    if (type === 'nitro' || type === 'magnet') return 1.25;
    if (type === 'ramp') return 0;
    return 0.05;
  }

  generateAt(z) {
    const r = Math.random();
    if (r < 0.42) {
      // tanga yo'lagi
      const lane = LANES[randInt(0, LANES.length - 1)];
      const count = randInt(4, 7);
      for (let i = 0; i < count; i++) this.addItem('coin', lane, z - i * 3.4);
    } else if (r < 0.55) {
      const lane = LANES[randInt(0, LANES.length - 1)];
      this.addItem('nitro', lane, z);
    } else if (r < 0.6) {
      this.addItem('magnet', LANES[randInt(0, LANES.length - 1)], z);
    } else if (r < 0.76) {
      this.addItem('boost', LANES[randInt(0, LANES.length - 1)], z);
    } else if (r < 0.84) {
      this.addItem('ramp', LANES[randInt(0, LANES.length - 1)], z);
    }
  }

  reset(playerZ) {
    for (const it of this.items) {
      it.active = false;
      it.mesh.visible = false;
    }
    this.frontier = playerZ - 120;
    this.events.length = 0;
  }

  update(dt, carPos, playerZ, magnetActive) {
    this.time += dt;
    // Yangi obyektlar
    const limit = playerZ - 900;
    let guard = 0;
    while (this.frontier > limit && guard++ < 60) {
      this.generateAt(this.frontier);
      this.frontier -= rand(24, 44);
    }

    const events = this.events;
    events.length = 0;
    this.mats.boost.map.offset.y = -this.time * 1.2;

    for (const it of this.items) {
      if (!it.active) continue;

      // Orqada qolganlar
      if (it.z > playerZ + 30) {
        it.active = false;
        it.mesh.visible = false;
        continue;
      }

      const m = it.mesh;
      const t = this.time + it.phase;

      if (it.type === 'coin') {
        m.rotation.y = t * 3.2;
        m.position.y = 1.05 + Math.sin(t * 2.4) * 0.1;
      } else if (it.type === 'nitro' || it.type === 'magnet') {
        m.rotation.y = t * 1.6;
        m.position.y = 1.25 + Math.sin(t * 2) * 0.12;
        if (m.userData.ring) m.userData.ring.rotation.z = t * 2.2;
      }

      // Magnit tortishi
      if (magnetActive && (it.type === 'coin' || it.type === 'nitro')) {
        const dx = carPos.x - m.position.x;
        const dz = carPos.z - m.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 16 && dist > 0.2) {
          const pull = (1 - dist / 16) * 26 * dt;
          m.position.x += dx * pull;
          m.position.z += dz * pull;
          m.position.y += (carPos.y + 0.8 - m.position.y) * pull * 0.7;
        }
      }

      // Yig'ish
      const dx = Math.abs(carPos.x - m.position.x);
      const dz = Math.abs(carPos.z - m.position.z);
      if (it.type === 'coin' || it.type === 'nitro' || it.type === 'magnet') {
        const grab = it.type === 'coin' ? 1.6 : 2.2;
        if (dx < grab && dz < grab * 1.4) {
          it.active = false;
          it.mesh.visible = false;
          events.push({ type: it.type, x: m.position.x, z: m.position.z });
          if (it.type === 'coin') this.addCoinsNear(it.z);
        }
      } else if (it.type === 'boost') {
        if (dx < 1.9 && dz < 3.8) {
          it.active = false;
          it.mesh.visible = false;
          events.push({ type: 'boost', x: m.position.x, z: m.position.z });
        }
      } else if (it.type === 'ramp') {
        if (dx < 2.3 && dz < 2.6) {
          it.active = false;
          it.mesh.visible = false;
          events.push({ type: 'ramp', x: m.position.x, z: m.position.z });
        }
      }
    }

    return events;
  }

  // Magnit yoqilganda tangalar tezroq qayta tug'ilishi uchun kichik yordamchi
  addCoinsNear(z) {
    if (Math.random() < 0.22) {
      const lane = LANES[randInt(0, LANES.length - 1)];
      this.addItem('coin', lane, z - 6);
    }
  }

  // Minimapa uchun oldindagi obyektlar
  getNearbyAhead(playerZ, range = 300) {
    const out = [];
    for (const it of this.items) {
      if (!it.active) continue;
      const dz = playerZ - it.z;
      if (dz > -10 && dz < range && (it.type === 'nitro' || it.type === 'magnet' || it.type === 'ramp')) {
        out.push({ type: it.type, x: it.mesh.position.x, dz });
      }
    }
    return out;
  }
}
