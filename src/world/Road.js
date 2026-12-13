import * as THREE from 'three';
import { CONFIG } from '../core/Config.js';

const R = CONFIG.road;
const TILE = R.tileLength;
const LENGTH = R.visualLength;
const HALF_W = R.width / 2;

function noise(ctx, w, h, amount, alpha) {
  for (let i = 0; i < amount; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const s = Math.random() * 2 + 0.5;
    const g = Math.random() * 255;
    ctx.fillStyle = `rgba(${g},${g},${g},${alpha})`;
    ctx.fillRect(x, y, s, s);
  }
}

function makeAsphaltTexture() {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');

  ctx.fillStyle = '#5a5d64';
  ctx.fillRect(0, 0, w, h);
  // asfalt donalari
  noise(ctx, w, h, 9000, 0.09);

  // chekka chiziqlar
  const pxPerM = w / R.width;
  ctx.fillStyle = 'rgba(235,238,244,0.82)';
  ctx.fillRect(0.45 * pxPerM, 0, 0.16 * pxPerM, h);
  ctx.fillRect(w - 0.61 * pxPerM, 0, 0.16 * pxPerM, h);

  // qator bo'linmalari (shtrixli)
  const boundaries = [-3.6, 0, 3.6];
  const dashLen = h * 0.34;
  for (const bx of boundaries) {
    const x = w / 2 + bx * pxPerM;
    ctx.fillStyle = 'rgba(240,242,246,0.72)';
    ctx.fillRect(x - 2, 0, 4, dashLen);
    ctx.fillRect(x - 2, h * 0.5, 4, dashLen);
  }

  // yorug'lik iflosligi
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, 'rgba(0,0,0,0.16)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.04)');
  grad.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, LENGTH / TILE);
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGrassTexture() {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#e6e6e2';
  ctx.fillRect(0, 0, size, size);
  noise(ctx, size, size, 2600, 0.14);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(40, 300);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class Road {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    // Yer
    const grassTex = makeGrassTexture();
    this.grassMat = new THREE.MeshStandardMaterial({ map: grassTex, color: '#ffffff', roughness: 1, metalness: 0 });
    const grass = new THREE.Mesh(new THREE.PlaneGeometry(700, LENGTH + 400), this.grassMat);
    grass.rotation.x = -Math.PI / 2;
    grass.position.y = -0.06;
    grass.receiveShadow = true;
    this.group.add(grass);

    // Asfalt
    this.asphaltTex = makeAsphaltTexture();
    this.roadMat = new THREE.MeshStandardMaterial({
      map: this.asphaltTex,
      color: '#ffffff',
      roughness: 0.82,
      metalness: 0.08,
    });
    const road = new THREE.Mesh(new THREE.PlaneGeometry(R.width, LENGTH), this.roadMat);
    road.rotation.x = -Math.PI / 2;
    road.position.y = 0.001;
    road.receiveShadow = true;
    this.group.add(road);
    this.roadMesh = road;

    // Yo'l chetlari (tuproq)
    const shoulderMat = new THREE.MeshStandardMaterial({ color: '#565a5f', roughness: 1 });
    for (const side of [-1, 1]) {
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, LENGTH), shoulderMat);
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(side * (HALF_W + 1.2), 0.002, 0);
      sh.receiveShadow = true;
      this.group.add(sh);
    }

    // To'siq (guardrail)
    const railMat = new THREE.MeshStandardMaterial({ color: '#9aa4b0', metalness: 0.9, roughness: 0.34 });
    const postMat = new THREE.MeshStandardMaterial({ color: '#5a6168', metalness: 0.7, roughness: 0.5 });
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.34, LENGTH), railMat);
      rail.position.set(side * (HALF_W + 0.45), 0.7, 0);
      rail.castShadow = true;
      this.group.add(rail);

      const railLow = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, LENGTH), railMat);
      railLow.position.set(side * (HALF_W + 0.45), 0.42, 0);
      this.group.add(railLow);

      const postCount = Math.floor(LENGTH / 6);
      const postGeo = new THREE.BoxGeometry(0.1, 0.9, 0.1);
      const posts = new THREE.InstancedMesh(postGeo, postMat, postCount);
      const m = new THREE.Matrix4();
      for (let i = 0; i < postCount; i++) {
        m.makeTranslation(side * (HALF_W + 0.45), 0.42, -LENGTH / 2 + i * 6);
        posts.setMatrixAt(i, m);
      }
      posts.castShadow = false;
      this.group.add(posts);

      // Ko'zni qamashtiruvchi reflektorlar
      const reflGeo = new THREE.BoxGeometry(0.06, 0.08, 0.16);
      const reflMat = new THREE.MeshStandardMaterial({
        color: '#ffd27a',
        emissive: new THREE.Color('#ffb347'),
        emissiveIntensity: 1.6,
        roughness: 0.4,
      });
      const reflCount = Math.floor(LENGTH / 12);
      const refl = new THREE.InstancedMesh(reflGeo, reflMat, reflCount);
      for (let i = 0; i < reflCount; i++) {
        m.makeTranslation(side * (HALF_W + 0.4), 0.76, -LENGTH / 2 + i * 12);
        refl.setMatrixAt(i, m);
      }
      this.group.add(refl);
      if (side === -1) this.reflectorMat = reflMat;
    }
  }

  setEnv(env) {
    this.roadMat.color.set(env.roadTint);
    this.grassMat.color.set(env.grassTint);
    if (this.reflectorMat) this.reflectorMat.emissiveIntensity = 0.4 + env.neon * 2.2;
  }

  update(playerZ) {
    const anchor = Math.round((playerZ - 400) / 16) * 16;
    this.group.position.z = anchor;
  }
}
