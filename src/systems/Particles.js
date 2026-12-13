import * as THREE from 'three';
import { rand } from '../core/Config.js';

const MAX = 520;
const MARK_POOL = 160;

const VERT = /* glsl */ `
  attribute float aSize;
  attribute float aLife;
  attribute vec3 aColor;
  varying float vLife;
  varying vec3 vColor;
  void main() {
    vLife = aLife;
    vColor = aColor;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = aSize * (260.0 / max(1.0, -mv.z));
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */ `
  varying float vLife;
  varying vec3 vColor;
  void main() {
    vec2 d = gl_PointCoord - vec2(0.5);
    float r = length(d);
    if (r > 0.5) discard;
    float a = smoothstep(0.5, 0.08, r) * clamp(vLife, 0.0, 1.0);
    gl_FragColor = vec4(vColor, a * 0.62);
  }
`;

export class Particles {
  constructor(scene) {
    this.scene = scene;
    this.cursor = 0;

    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(MAX * 3);
    this.col = new Float32Array(MAX * 3);
    this.size = new Float32Array(MAX);
    this.life = new Float32Array(MAX);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    geo.setAttribute('aLife', new THREE.BufferAttribute(this.life, 1));

    this.mat = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
    });

    this.points = new THREE.Points(geo, this.mat);
    this.points.frustumCulled = false;
    scene.add(this.points);

    this.vel = new Float32Array(MAX * 3);
    this.maxLife = new Float32Array(MAX);
    this.grav = new Float32Array(MAX);
    this.drag = new Float32Array(MAX);
    this.grow = new Float32Array(MAX);
    this.baseSize = new Float32Array(MAX);

    for (let i = 0; i < MAX; i++) {
      this.life[i] = 0;
      this.pos[i * 3 + 1] = -999;
    }

    // Drift izlari
    this.marks = [];
    this.markIndex = 0;
    const markGeo = new THREE.PlaneGeometry(0.34, 1.1);
    markGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < MARK_POOL; i++) {
      const m = new THREE.Mesh(
        markGeo,
        new THREE.MeshBasicMaterial({ color: 0x0b0b0d, transparent: true, opacity: 0, depthWrite: false })
      );
      m.visible = false;
      m.position.y = 0.012;
      scene.add(m);
      this.marks.push({ mesh: m, ttl: 0 });
    }

    this.markTimer = 0;
    this.time = 0;
  }

  spawn(x, y, z, opts = {}) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % MAX;
    const c = opts.color || new THREE.Color('#b9c4d0');
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    const v = opts.velocity || { x: 0, y: 1, z: 0 };
    this.vel[i * 3] = v.x + rand(-0.6, 0.6);
    this.vel[i * 3 + 1] = v.y + rand(-0.3, 0.5);
    this.vel[i * 3 + 2] = v.z + rand(-0.6, 0.6);
    this.col[i * 3] = c.r;
    this.col[i * 3 + 1] = c.g;
    this.col[i * 3 + 2] = c.b;
    const life = opts.life || 0.9;
    this.maxLife[i] = life;
    this.life[i] = 1;
    this.baseSize[i] = opts.size || 0.5;
    this.size[i] = this.baseSize[i];
    this.grav[i] = opts.gravity !== undefined ? opts.gravity : 0.6;
    this.drag[i] = opts.drag !== undefined ? opts.drag : 1.6;
    this.grow[i] = opts.grow !== undefined ? opts.grow : 1.4;
  }

  burst(x, y, z, count, opts = {}) {
    for (let i = 0; i < count; i++) {
      const spread = opts.spread || 1.4;
      this.spawn(x + rand(-0.4, 0.4), y + rand(0, 0.4), z + rand(-0.4, 0.4), {
        ...opts,
        velocity: {
          x: rand(-spread, spread),
          y: rand(0.4, spread * 1.2),
          z: rand(-spread, spread),
        },
      });
    }
  }

  driftMark(x, z, yaw, strength = 1) {
    const mark = this.marks[this.markIndex];
    this.markIndex = (this.markIndex + 1) % MARK_POOL;
    mark.mesh.position.set(x, 0.014, z);
    mark.mesh.rotation.y = yaw;
    mark.mesh.material.opacity = 0.42 * strength;
    mark.mesh.visible = true;
    mark.ttl = 3.2;
  }

  update(dt) {
    this.time += dt;
    const geo = this.points.geometry;
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) continue;
      const l = this.life[i] - dt / this.maxLife[i];
      this.life[i] = Math.max(0, l);
      if (l <= 0) {
        this.pos[i * 3 + 1] = -999;
        continue;
      }
      this.vel[i * 3] *= 1 - this.drag[i] * dt;
      this.vel[i * 3 + 1] += this.grav[i] * dt;
      this.vel[i * 3 + 2] *= 1 - this.drag[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt;
      this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt;
      this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      this.size[i] = this.baseSize[i] * (1 + (1 - l) * this.grow[i]);
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.aLife.needsUpdate = true;
    geo.attributes.aSize.needsUpdate = true;
    geo.attributes.aColor.needsUpdate = true;

    for (const m of this.marks) {
      if (m.ttl <= 0) continue;
      m.ttl -= dt;
      if (m.ttl <= 0) {
        m.mesh.visible = false;
      } else {
        m.mesh.material.opacity = Math.min(0.42, m.ttl * 0.2) * (m.mesh.material.opacity > 0.42 ? 1 : 1);
        m.mesh.material.opacity = Math.max(0, Math.min(0.42, m.ttl * 0.16));
      }
    }
  }

  // Mashina harakati asosida zarrachalar
  emitFromCar(dt, vehicle, wheelPositions) {
    const speed = Math.abs(vehicle.forwardSpeed);
    const night = vehicle.mesh.parent;
    this.markTimer -= dt;

    if (vehicle.drifting && speed > 6) {
      if (this.markTimer <= 0) {
        this.markTimer = 0.03;
        for (const w of wheelPositions.rear) {
          this.driftMark(w.x, w.z, vehicle.yaw, Math.min(1, vehicle.slip / 10));
          if (Math.random() < 0.65) {
            this.spawn(w.x, 0.18, w.z, {
              color: new THREE.Color('#cfd6de'),
              velocity: { x: rand(-1, 1), y: rand(0.4, 1.4), z: rand(-0.5, 1.5) },
              size: 0.55,
              life: 0.75,
              gravity: 0.9,
              grow: 2.2,
            });
          }
        }
      }
    }

    if (vehicle.boosting > 0.35) {
      const back = vehicle.forward.clone().multiplyScalar(2.15);
      for (const ex of [-0.5, 0.5]) {
        const right = new THREE.Vector3(Math.cos(vehicle.yaw), 0, -Math.sin(vehicle.yaw));
        const px = vehicle.position.x + back.x + right.x * ex;
        const pz = vehicle.position.z + back.z + right.z * ex;
        if (Math.random() < 0.85) {
          this.spawn(px, 0.42, pz, {
            color: new THREE.Color(Math.random() < 0.5 ? '#7fe3ff' : '#ffd166'),
            velocity: { x: -vehicle.forward.x * 5, y: rand(0.2, 1.2), z: -vehicle.forward.z * 5 },
            size: 0.34,
            life: 0.32,
            gravity: -0.2,
            grow: 1.6,
          });
        }
      }
    }

    // Chang / tutun (yuqori tezlikda)
    if (speed > 20 && Math.random() < 0.4) {
      const w = pickWheel(wheelPositions.rear);
      this.spawn(w.x, 0.16, w.z + 0.5, {
        color: new THREE.Color('#9aa6b4'),
        velocity: { x: rand(-0.4, 0.4), y: rand(0.2, 0.7), z: rand(1, 3) },
        size: 0.28,
        life: 0.5,
        gravity: 0.5,
        grow: 2,
      });
    }
    return night;
  }

  reset() {
    for (let i = 0; i < MAX; i++) {
      this.life[i] = 0;
      this.pos[i * 3 + 1] = -999;
    }
    for (const m of this.marks) {
      m.ttl = 0;
      m.mesh.visible = false;
    }
  }
}

function pickWheel(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}
