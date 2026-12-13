import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// Mashina modeli -90 gradus burilgan holda quriladi: old qism -Z tomonda.
const WHEEL_R = 0.37;
const WHEEL_W = 0.32;

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.4, ...opts });
}

function addBox(parent, geo, material, x, y, z, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

let neonTexture = null;
function getNeonTexture() {
  if (neonTexture) return neonTexture;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.45, 'rgba(255,255,255,0.4)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  neonTexture = new THREE.CanvasTexture(c);
  neonTexture.colorSpace = THREE.SRGBColorSpace;
  return neonTexture;
}

function makeWheel(detail = true) {
  const group = new THREE.Group();

  const tireGeo = new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, WHEEL_W, 20, 1);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, mat('#14161a', { metalness: 0.1, roughness: 0.92 }));
  tire.castShadow = true;
  group.add(tire);

  const rimGeo = new THREE.CylinderGeometry(WHEEL_R * 0.62, WHEEL_R * 0.62, WHEEL_W * 1.04, 16, 1);
  rimGeo.rotateZ(Math.PI / 2);
  const rim = new THREE.Mesh(rimGeo, mat('#c9d4e2', { metalness: 0.95, roughness: 0.18 }));
  group.add(rim);

  if (detail) {
    const spokeGeo = new THREE.BoxGeometry(WHEEL_W * 1.06, 0.045, WHEEL_R * 1.05);
    const spokeMat = mat('#8e9aab', { metalness: 1, roughness: 0.25 });
    for (let i = 0; i < 5; i++) {
      const spoke = new THREE.Mesh(spokeGeo, spokeMat);
      spoke.rotation.x = (i / 5) * Math.PI * 2;
      group.add(spoke);
    }
  }
  return group;
}

export function createSportsCar(options = {}) {
  const {
    color = '#e63946',
    accent = '#0df2ff',
    neon = true,
    detail = true,
    withLights = true,
  } = options;

  const root = new THREE.Group();
  const chassis = new THREE.Group();
  root.add(chassis);

  const paint = mat(color, { metalness: 0.78, roughness: 0.24 });
  const paintDark = mat(new THREE.Color(color).multiplyScalar(0.55), { metalness: 0.8, roughness: 0.3 });
  const carbon = mat('#12151b', { metalness: 0.4, roughness: 0.55 });
  const glass = mat('#0a1422', { metalness: 0.95, roughness: 0.06, transparent: true, opacity: 0.9 });
  const chrome = mat('#dfe8f3', { metalness: 1, roughness: 0.12 });
  const black = mat('#0b0d11', { metalness: 0.2, roughness: 0.85 });

  // Pastki qism / kuzov
  addBox(chassis, new RoundedBoxGeometry(1.76, 0.4, 3.9, 3, 0.12), paint, 0, 0.56, 0);
  addBox(chassis, new RoundedBoxGeometry(1.86, 0.2, 3.86, 3, 0.08), carbon, 0, 0.34, 0.02);
  addBox(chassis, new THREE.BoxGeometry(1.78, 0.07, 0.5), carbon, 0, 0.29, -1.92);
  addBox(chassis, new THREE.BoxGeometry(1.8, 0.08, 0.34), carbon, 0, 0.27, 1.9);
  addBox(chassis, new THREE.BoxGeometry(0.16, 0.11, 2.5), paintDark, -0.93, 0.33, 0);
  addBox(chassis, new THREE.BoxGeometry(0.16, 0.11, 2.5), paintDark, 0.93, 0.33, 0);

  // Kapot va old qism
  addBox(chassis, new RoundedBoxGeometry(1.62, 0.16, 1.35, 3, 0.06), paint, 0, 0.79, -1.2, -0.05);
  addBox(chassis, new THREE.BoxGeometry(1.4, 0.04, 0.26), black, 0, 0.87, -1.72, -0.05);
  addBox(chassis, new THREE.BoxGeometry(1.3, 0.16, 0.1), black, 0, 0.59, -1.99);

  // Idish va tom
  addBox(chassis, new RoundedBoxGeometry(1.5, 0.46, 1.75, 3, 0.16), glass, 0, 1.0, 0.22);
  addBox(chassis, new RoundedBoxGeometry(1.46, 0.12, 1.1, 3, 0.07), paint, 0, 1.23, 0.3);
  addBox(chassis, new RoundedBoxGeometry(1.44, 0.1, 0.5, 3, 0.06), paint, 0, 1.16, 1.02, 0.22);
  addBox(chassis, new THREE.BoxGeometry(1.4, 0.42, 0.07), glass, 0, 1.0, -0.68, -0.62);

  // Spoyler
  if (detail) {
    addBox(chassis, new RoundedBoxGeometry(1.66, 0.07, 0.4, 2, 0.035), carbon, 0, 1.06, 1.9);
    addBox(chassis, new THREE.BoxGeometry(0.08, 0.26, 0.16), carbon, -0.6, 0.9, 1.92);
    addBox(chassis, new THREE.BoxGeometry(0.08, 0.26, 0.16), carbon, 0.6, 0.9, 1.92);
    addBox(chassis, new THREE.BoxGeometry(1.72, 0.05, 0.09), carbon, 0, 1.1, 2.08);
    // yon oynalar
    addBox(chassis, new THREE.BoxGeometry(0.04, 0.28, 1.1), glass, -0.76, 1.02, 0.3);
    addBox(chassis, new THREE.BoxGeometry(0.04, 0.28, 1.1), glass, 0.76, 1.02, 0.3);
    // yonilg'i qopqog'i va eshik chizig'i
    addBox(chassis, new THREE.BoxGeometry(0.03, 0.2, 0.34), paintDark, -0.89, 0.62, 0.95);
    addBox(chassis, new THREE.BoxGeometry(0.02, 0.34, 1.5), paintDark, -0.9, 0.66, 0.1);
    addBox(chassis, new THREE.BoxGeometry(0.02, 0.34, 1.5), paintDark, 0.9, 0.66, 0.1);
    // orqa chiroqlar paneli
    addBox(chassis, new THREE.BoxGeometry(1.5, 0.18, 0.06), black, 0, 0.72, 2.03);
    addBox(chassis, new THREE.BoxGeometry(0.1, 0.12, 0.1), chrome, 0, 0.66, 2.06);
  }

  // Old faralar
  const headMat = new THREE.MeshStandardMaterial({
    color: '#fffbe8',
    emissive: new THREE.Color('#fff4c2'),
    emissiveIntensity: 2.4,
    metalness: 0.2,
    roughness: 0.1,
  });
  addBox(chassis, new THREE.BoxGeometry(0.44, 0.1, 0.06), headMat, -0.55, 0.73, -2.0);
  addBox(chassis, new THREE.BoxGeometry(0.44, 0.1, 0.06), headMat, 0.55, 0.73, -2.0);

  // Orqa faralar
  const tailMat = new THREE.MeshStandardMaterial({
    color: '#5c0010',
    emissive: new THREE.Color('#ff1836'),
    emissiveIntensity: 1.5,
    metalness: 0.3,
    roughness: 0.35,
  });
  const tailL = addBox(chassis, new THREE.BoxGeometry(0.52, 0.11, 0.04), tailMat, -0.45, 0.74, 2.07);
  const tailR = addBox(chassis, new THREE.BoxGeometry(0.52, 0.11, 0.04), tailMat, 0.45, 0.74, 2.07);
  const tailCenter = addBox(chassis, new THREE.BoxGeometry(0.5, 0.04, 0.03), tailMat, 0, 0.86, 2.07);

  // Burilish chiroqlari
  const signalMatL = new THREE.MeshStandardMaterial({ color: '#4a3000', emissive: new THREE.Color('#ffab00'), emissiveIntensity: 0.1 });
  const signalMatR = signalMatL.clone();
  const signalBoxes = [
    addBox(chassis, new THREE.BoxGeometry(0.2, 0.08, 0.04), signalMatL, -0.7, 0.62, -1.99),
    addBox(chassis, new THREE.BoxGeometry(0.2, 0.08, 0.04), signalMatL, -0.7, 0.66, 2.05),
    addBox(chassis, new THREE.BoxGeometry(0.2, 0.08, 0.04), signalMatR, 0.7, 0.62, -1.99),
    addBox(chassis, new THREE.BoxGeometry(0.2, 0.08, 0.04), signalMatR, 0.7, 0.66, 2.05),
  ];

  // Egzoz quvurlari
  addBox(chassis, new THREE.CylinderGeometry(0.065, 0.075, 0.24, 10), chrome, -0.5, 0.31, 1.99, Math.PI / 2);
  addBox(chassis, new THREE.CylinderGeometry(0.065, 0.075, 0.24, 10), chrome, 0.5, 0.31, 1.99, Math.PI / 2);

  // Neon taglik yorug'ligi
  let neonPlane = null;
  if (neon) {
    const glowMat = new THREE.MeshBasicMaterial({
      color: accent,
      map: getNeonTexture(),
      transparent: true,
      opacity: 0.5,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const glowGeo = new THREE.PlaneGeometry(4.2, 6.4);
    glowGeo.rotateX(-Math.PI / 2);
    neonPlane = new THREE.Mesh(glowGeo, glowMat);
    neonPlane.position.y = 0.035;
    root.add(neonPlane);
    const neonLight = new THREE.PointLight(new THREE.Color(accent), 3, 8, 2);
    neonLight.position.set(0, 0.3, 0);
    root.add(neonLight);
    root.userData.neonLight = neonLight;
  }

  // G'ildiraklar
  const wheels = [];
  const wheelPos = [
    [-0.86, WHEEL_R, -1.32, true],
    [0.86, WHEEL_R, -1.32, true],
    [-0.86, WHEEL_R, 1.4, false],
    [0.86, WHEEL_R, 1.4, false],
  ];
  for (const [x, y, z, front] of wheelPos) {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const wheel = makeWheel(detail);
    pivot.add(wheel);
    root.add(pivot);
    wheels.push({ pivot, wheel, front });
  }

  // Old yorug'lik (faqat o'yinchi mashinasi uchun)
  let headlight = null;
  if (withLights) {
    headlight = new THREE.SpotLight(0xfff0c8, 0, 85, Math.PI / 4.6, 0.55, 1.05);
    headlight.position.set(0, 0.7, -1.6);
    headlight.target.position.set(0, 0.1, -32);
    root.add(headlight);
    root.add(headlight.target);
  }

  root.userData = {
    ...root.userData,
    chassis,
    wheels,
    paint,
    paintDark,
    headMat,
    tailMat,
    tailL,
    tailR,
    tailCenter,
    signalMatL,
    signalMatR,
    neonPlane,
    headlight,
    brake: false,
  };

  root.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });

  return root;
}

// Trafik mashinalari uchun soddaroq model
export function createTrafficCar(options = {}) {
  const { color = '#8a97a8' } = options;
  const root = new THREE.Group();
  const paint = mat(color, { metalness: 0.6, roughness: 0.35 });
  const glass = mat('#0b1520', { metalness: 0.9, roughness: 0.1 });

  addBox(root, new RoundedBoxGeometry(1.78, 0.62, 4.0, 2, 0.14), paint, 0, 0.62, 0);
  addBox(root, new RoundedBoxGeometry(1.56, 0.5, 1.9, 2, 0.14), glass, 0, 1.1, 0.15);
  addBox(root, new RoundedBoxGeometry(1.6, 0.1, 1.5, 2, 0.05), paint, 0, 1.37, 0.2);
  addBox(root, new THREE.BoxGeometry(1.8, 0.18, 0.2), mat('#15181d'), 0, 0.4, -1.95);
  addBox(root, new THREE.BoxGeometry(1.8, 0.18, 0.2), mat('#15181d'), 0, 0.4, 1.95);

  const headMat = new THREE.MeshStandardMaterial({ color: '#fffbe8', emissive: new THREE.Color('#fff4c2'), emissiveIntensity: 2 });
  const tailMat = new THREE.MeshStandardMaterial({ color: '#5c0010', emissive: new THREE.Color('#ff1836'), emissiveIntensity: 1.4 });
  addBox(root, new THREE.BoxGeometry(0.4, 0.14, 0.05), headMat, -0.55, 0.75, -2.01);
  addBox(root, new THREE.BoxGeometry(0.4, 0.14, 0.05), headMat, 0.55, 0.75, -2.01);
  addBox(root, new THREE.BoxGeometry(0.5, 0.14, 0.05), tailMat, -0.45, 0.76, 2.01);
  addBox(root, new THREE.BoxGeometry(0.5, 0.14, 0.05), tailMat, 0.45, 0.76, 2.01);

  const signalMatL = new THREE.MeshStandardMaterial({ color: '#4a3000', emissive: new THREE.Color('#ffab00'), emissiveIntensity: 0.1 });
  const signalMatR = signalMatL.clone();
  addBox(root, new THREE.BoxGeometry(0.18, 0.1, 0.05), signalMatL, -0.72, 0.62, -2.0);
  addBox(root, new THREE.BoxGeometry(0.18, 0.1, 0.05), signalMatL, -0.72, 0.66, 2.0);
  addBox(root, new THREE.BoxGeometry(0.18, 0.1, 0.05), signalMatR, 0.72, 0.62, -2.0);
  addBox(root, new THREE.BoxGeometry(0.18, 0.1, 0.05), signalMatR, 0.72, 0.66, 2.0);

  const wheels = [];
  for (const [x, z, front] of [[-0.84, -1.3, true], [0.84, -1.3, true], [-0.84, 1.34, false], [0.84, 1.34, false]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.36, z);
    const tire = new THREE.Mesh(
      new THREE.CylinderGeometry(0.36, 0.36, 0.28, 14),
      mat('#14161a', { metalness: 0.1, roughness: 0.9 })
    );
    tire.geometry.rotateZ(Math.PI / 2);
    tire.castShadow = true;
    pivot.add(tire);
    root.add(pivot);
    wheels.push({ pivot, wheel: tire, front });
  }

  root.userData = { paint, tailMat, headMat, signalMatL, signalMatR, wheels };
  return root;
}

export function setCarColor(car, hex) {
  if (car.userData.paint) car.userData.paint.color.set(hex);
  if (car.userData.paintDark) car.userData.paintDark.color.set(new THREE.Color(hex).multiplyScalar(0.55));
}

export function setBrakeLights(car, on) {
  const d = car.userData;
  if (!d || !d.tailMat) return;
  const target = on ? 4.5 : 1.5;
  d.tailMat.emissiveIntensity = target;
}

export function setSignals(car, dir, on) {
  const d = car.userData;
  if (!d) return;
  if (d.signalMatL) d.signalMatL.emissiveIntensity = dir === -1 && on ? 3 : 0.1;
  if (d.signalMatR) d.signalMatR.emissiveIntensity = dir === 1 && on ? 3 : 0.1;
}

export function setHeadlights(car, intensity) {
  const d = car.userData;
  if (!d) return;
  if (d.headlight) d.headlight.intensity = intensity;
  if (d.headMat) d.headMat.emissiveIntensity = 1.4 + intensity * 0.03;
}

export function setNeon(car, intensity) {
  const d = car.userData;
  if (!d || !d.neonPlane) return;
  d.neonPlane.material.opacity = 0.12 + intensity * 0.5;
  if (d.neonLight) d.neonLight.intensity = intensity * 4;
}
