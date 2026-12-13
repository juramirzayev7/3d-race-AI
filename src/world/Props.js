import * as THREE from 'three';
import { CONFIG, rand, pick } from '../core/Config.js';

const HALF_W = CONFIG.road.width / 2;
const START_Z = -60;

let glowTexture = null;
function getGlowTexture() {
  if (glowTexture) return glowTexture;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.35)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  glowTexture = new THREE.CanvasTexture(c);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
}

function makeBillboardTexture(title, subtitle, accent) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 236);
  ctx.fillStyle = accent;
  ctx.fillRect(10, 10, 492, 8);
  ctx.font = 'bold 86px Segoe UI, Arial';
  ctx.fillStyle = '#eaf6ff';
  ctx.textAlign = 'center';
  ctx.fillText(title, 256, 128);
  ctx.font = '600 32px Segoe UI, Arial';
  ctx.fillStyle = accent;
  ctx.fillText(subtitle, 256, 190);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class PropField {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.span = 620;

    // ---- Daraxtlar (instanced) ----
    this.treeCount = 96;
    this.treeData = [];
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 3.2, 7);
    trunkGeo.translate(0, 1.6, 0);
    const crownGeo = new THREE.ConeGeometry(2.1, 6.4, 8);
    crownGeo.translate(0, 6.2, 0);
    const trunkMat = new THREE.MeshStandardMaterial({ color: '#4b3928', roughness: 0.95 });
    this.crownMat = new THREE.MeshStandardMaterial({ color: '#2f5a36', roughness: 0.9 });
    this.trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, this.treeCount);
    this.crowns = new THREE.InstancedMesh(crownGeo, this.crownMat, this.treeCount);
    this.trunks.castShadow = true;
    this.crowns.castShadow = true;
    this.group.add(this.trunks, this.crowns);
    this.treeDummy = new THREE.Object3D();

    for (let i = 0; i < this.treeCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const data = {
        x: side * rand(HALF_W + 6, HALF_W + 42),
        z: START_Z - rand(0, this.span),
        scale: rand(0.75, 1.55),
        rot: rand(0, Math.PI * 2),
        side,
      };
      this.treeData.push(data);
    }
    this.updateTrees();

    // ---- Ko'cha chiroqlari ----
    this.lamps = [];
    const poleMat = new THREE.MeshStandardMaterial({ color: '#6a7480', metalness: 0.85, roughness: 0.4 });
    this.lampHeadMat = new THREE.MeshStandardMaterial({
      color: '#fff3d0',
      emissive: new THREE.Color('#ffd28a'),
      emissiveIntensity: 0.2,
      roughness: 0.3,
    });
    const glowGeo = new THREE.PlaneGeometry(16, 24);
    glowGeo.rotateX(-Math.PI / 2);
    this.lampGlowMat = new THREE.MeshBasicMaterial({
      color: '#ffcc88',
      map: getGlowTexture(),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    for (let i = 0; i < 16; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const lamp = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 8.2, 8), poleMat);
      pole.position.y = 4.1;
      pole.castShadow = true;
      lamp.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.13, 0.16), poleMat);
      arm.position.set(-side * 1.2, 8.1, 0);
      lamp.add(arm);
      const head = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.5), this.lampHeadMat);
      head.position.set(-side * 2.2, 8.0, 0);
      lamp.add(head);
      const glow = new THREE.Mesh(glowGeo, this.lampGlowMat);
      glow.position.set(-side * 2.4, 0.02, 0);
      lamp.add(glow);

      lamp.position.set(side * (HALF_W + 2.1), 0, START_Z - i * 42);
      lamp.userData.side = side;
      this.lamps.push(lamp);
      this.group.add(lamp);
    }

    // ---- Reklama taxtalari ----
    this.billboards = [];
    const ads = [
      ['NITRO', 'Shift tugmasi', '#28e0ff'],
      ['TEZ BO\'L', 'Cheksiz shosse', '#ffd166'],
      ['DRIFT', 'Yon siljish', '#ff2e88'],
      ['TANGA', 'Yig\' va tyuningla', '#7af7c8'],
    ];
    ads.forEach(([title, sub, color], i) => {
      const bb = new THREE.Group();
      const tex = makeBillboardTexture(title, sub, color);
      const panel = new THREE.Mesh(
        new THREE.PlaneGeometry(11, 5.5),
        new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.35, roughness: 0.6 })
      );
      panel.position.set(0, 7.5, 0);
      bb.add(panel);
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(11.6, 6.1, 0.3),
        new THREE.MeshStandardMaterial({ color: '#1d2734', metalness: 0.7, roughness: 0.4 })
      );
      frame.position.set(0, 7.5, -0.2);
      bb.add(frame);
      for (const px of [-4.2, 4.2]) {
        const leg = new THREE.Mesh(
          new THREE.BoxGeometry(0.34, 5.2, 0.34),
          new THREE.MeshStandardMaterial({ color: '#525c68', metalness: 0.8, roughness: 0.4 })
        );
        leg.position.set(px, 2.6, 0);
        bb.add(leg);
      }
      const side = i % 2 === 0 ? -1 : 1;
      bb.position.set(side * (HALF_W + 12), 0, START_Z - 90 - i * 150);
      bb.rotation.y = side === -1 ? 0.42 : -0.42;
      this.billboards.push(bb);
      this.group.add(bb);
    });

    // ---- Yo'l ustidagi portal ----
    this.gantries = [];
    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: '#3b4654', metalness: 0.8, roughness: 0.45 });
      for (const px of [-HALF_W - 1.6, HALF_W + 1.6]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.5, 9, 0.5), mat);
        leg.position.set(px, 4.5, 0);
        leg.castShadow = true;
        g.add(leg);
      }
      const beam = new THREE.Mesh(new THREE.BoxGeometry(CONFIG.road.width + 4, 0.55, 0.7), mat);
      beam.position.y = 8.9;
      g.add(beam);
      const signTex = makeBillboardTexture(i === 0 ? '1 KM' : i === 1 ? '5 KM' : '10 KM', 'KEYINGI CHIQISH', '#7af7c8');
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(6.4, 3.2),
        new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.4, side: THREE.DoubleSide })
      );
      sign.position.set(0, 7.1, 0.4);
      g.add(sign);
      g.position.z = START_Z - 160 - i * 300;
      this.gantries.push(g);
      this.group.add(g);
    }

    // ---- Tog' tizmalari (ufq chizig'i) ----
    this.ridge = new THREE.Group();
    const ridgeMat = new THREE.MeshStandardMaterial({ color: '#2a3340', roughness: 1, fog: true });
    for (let i = 0; i < 26; i++) {
      const h = rand(40, 130);
      const m = new THREE.Mesh(new THREE.ConeGeometry(rand(45, 95), h, 5), ridgeMat);
      m.position.set(rand(-520, 520), h / 2 - 6, -rand(300, 900));
      if (Math.abs(m.position.x) < 120) m.position.x += Math.sign(m.position.x || 1) * 140;
      this.ridge.add(m);
    }
    scene.add(this.ridge);

    // ---- Tungi neon yorug'lik ----
    this.neonLights = [];
    for (let i = 0; i < 2; i++) {
      const l = new THREE.PointLight(new THREE.Color(i === 0 ? '#ff2e88' : '#28e0ff'), 0, 60, 2);
      l.position.set(i === 0 ? -8 : 8, 6, -20);
      scene.add(l);
      this.neonLights.push(l);
    }
  }

  updateTrees() {
    const d = this.treeDummy;
    for (let i = 0; i < this.treeCount; i++) {
      const t = this.treeData[i];
      d.position.set(t.x, 0, t.z);
      d.rotation.set(0, t.rot, 0);
      d.scale.setScalar(t.scale);
      d.updateMatrix();
      this.trunks.setMatrixAt(i, d.matrix);
      this.crowns.setMatrixAt(i, d.matrix);
    }
    this.trunks.instanceMatrix.needsUpdate = true;
    this.crowns.instanceMatrix.needsUpdate = true;
  }

  setEnv(env) {
    this.crownMat.color.set(env.key === 'night' ? '#1a2b22' : env.key === 'sunset' ? '#41543a' : env.grassTint).multiplyScalar(1.1);
    this.lampGlowMat.opacity = env.lamps ? 0.5 : 0;
    this.lampGlowMat.color.set(env.key === 'night' ? '#ff8ad4' : '#ffcc88');
    this.lampHeadMat.emissive.set(env.key === 'night' ? '#ff7ac8' : '#ffd28a');
    this.lampHeadMat.emissiveIntensity = env.lamps ? 2.4 : 0.15;
    for (const l of this.neonLights) {
      l.intensity = env.key === 'night' ? 26 : env.key === 'sunset' ? 8 : 0;
    }
  }

  update(playerZ, dt) {
    // Daraxtlar aylanishi (recycle)
    let treesDirty = false;
    for (const t of this.treeData) {
      if (t.z > playerZ + 55) {
        t.z -= this.span;
        t.x = t.side * rand(HALF_W + 6, HALF_W + 42);
        t.scale = rand(0.75, 1.55);
        t.rot = rand(0, Math.PI * 2);
        treesDirty = true;
      } else if (t.z < playerZ - this.span - 60) {
        t.z += this.span;
        treesDirty = true;
      }
    }
    if (treesDirty) this.updateTrees();

    // Chiroqlar
    for (const lamp of this.lamps) {
      if (lamp.position.z > playerZ + 60) lamp.position.z -= 16 * 42;
      else if (lamp.position.z < playerZ - 16 * 42 - 60) lamp.position.z += 16 * 42;
    }

    // Reklama taxtalari
    for (const bb of this.billboards) {
      if (bb.position.z > playerZ + 70) bb.position.z -= 4 * 150;
      else if (bb.position.z < playerZ - 4 * 150 - 70) bb.position.z += 4 * 150;
    }

    // Portallar
    for (const g of this.gantries) {
      if (g.position.z > playerZ + 90) g.position.z -= 3 * 300;
      else if (g.position.z < playerZ - 3 * 300 - 90) g.position.z += 3 * 300;
    }

    // Tog'lar sekin ergashadi
    this.ridge.position.z = playerZ - 100;

    // Neon yorug'liklar
    this.neonLights[0].position.set(-9, 7, playerZ - 26);
    this.neonLights[1].position.set(9, 5, playerZ - 70);
  }
}
