import * as THREE from 'three';
import { clamp, damp } from '../core/Config.js';

export const CAMERA_MODES = [
  { id: 0, label: 'Orqa', short: 'Orqa' },
  { id: 1, label: 'Kapot usti', short: 'Kapot' },
  { id: 2, label: 'Kinematik', short: 'Kino' },
];

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.mode = 0;
    this.time = 0;
    this.shake = 0;
    this.lookAt = new THREE.Vector3();
    this.desiredLook = new THREE.Vector3();
    this.tmp = new THREE.Vector3();
    this.smoothPos = new THREE.Vector3(0, 6, 14);
    this.fovCurrent = 62;
    this.lastSteer = 0;
  }

  next() {
    this.mode = (this.mode + 1) % CAMERA_MODES.length;
    return CAMERA_MODES[this.mode];
  }

  setMode(mode) {
    this.mode = mode % CAMERA_MODES.length;
    return CAMERA_MODES[this.mode];
  }

  addShake(amount) {
    this.shake = Math.min(1.4, this.shake + amount);
  }

  reset(vehicle) {
    this.time = 0;
    this.shake = 0;
    this.update(0.016, vehicle, 0, true);
  }

  update(dt, vehicle, speedKmh, snap = false) {
    this.time += dt;
    const carPos = vehicle.position;
    const yaw = vehicle.yaw;
    const forward = vehicle.forward;
    const speedFactor = clamp(speedKmh / 260, 0, 1);
    const right = this.tmp.set(Math.cos(yaw), 0, -Math.sin(yaw));
    const rX = right.x;
    const rZ = right.z;

    let targetPos = new THREE.Vector3();
    let look = new THREE.Vector3();

    if (this.mode === 0) {
      // Orqa kamera
      const dist = 8.4 + speedFactor * 2.2;
      const height = 3.55 + speedFactor * 0.55;
      targetPos.set(
        carPos.x - forward.x * dist - rX * vehicle.steer * 0.5,
        height + (vehicle.airborne ? 0.3 : 0),
        carPos.z - forward.z * dist - rZ * vehicle.steer * 0.5
      );
      look.set(
        carPos.x + forward.x * 11,
        1.15 + speedFactor * 0.4,
        carPos.z + forward.z * 11
      );
    } else if (this.mode === 1) {
      // Kapot usti
      targetPos.set(
        carPos.x + forward.x * 0.9 + rX * 0.001,
        carPos.y + 1.24,
        carPos.z + forward.z * 0.9
      );
      look.set(
        carPos.x + forward.x * 40,
        carPos.y + 1.05,
        carPos.z + forward.z * 40
      );
    } else {
      // Kinematik: orbit + balandlik o'zgarishi
      const angle = this.time * 0.45 + 0.6;
      const swing = Math.sin(this.time * 0.31);
      const radius = 9.5 + swing * 2.6 + speedFactor * 2;
      const height = 2.0 + swing * 1.8 + speedFactor * 2.4;
      targetPos.set(
        carPos.x + Math.sin(angle) * radius,
        Math.max(1.4, height),
        carPos.z + Math.cos(angle) * radius
      );
      look.set(carPos.x + forward.x * 2.2, carPos.y + 0.8, carPos.z + forward.z * 2.2);
    }

    if (snap) {
      this.smoothPos.copy(targetPos);
      this.lookAt.copy(look);
    } else {
      const lambda = this.mode === 1 ? 40 : this.mode === 2 ? 3.4 : 13;
      this.smoothPos.x = damp(this.smoothPos.x, targetPos.x, lambda, dt);
      this.smoothPos.y = damp(this.smoothPos.y, targetPos.y, lambda, dt);
      this.smoothPos.z = damp(this.smoothPos.z, targetPos.z, lambda, dt);
      this.lookAt.x = damp(this.lookAt.x, look.x, 14, dt);
      this.lookAt.y = damp(this.lookAt.y, look.y, 14, dt);
      this.lookAt.z = damp(this.lookAt.z, look.z, 14, dt);
    }

    // Silkinish
    if (this.shake > 0.001) {
      const s = this.shake * 0.42;
      const t = performance.now() * 0.05;
      this.camera.position.set(
        this.smoothPos.x + Math.sin(t * 1.7) * s,
        this.smoothPos.y + Math.sin(t * 2.3) * s * 0.8,
        this.smoothPos.z + Math.cos(t * 1.9) * s
      );
      this.shake = Math.max(0, this.shake - dt * 2.2);
    } else {
      this.camera.position.copy(this.smoothPos);
    }

    this.camera.lookAt(this.lookAt);

    // Tezlikka qarab ko'rish maydoni
    const fovTarget = this.mode === 1 ? 74 + speedFactor * 16 : 60 + speedFactor * 12 + vehicle.boosting * 5;
    this.fovCurrent = damp(this.fovCurrent, fovTarget, 3, dt || 0.016);
    if (Math.abs(this.camera.fov - this.fovCurrent) > 0.05) {
      this.camera.fov = this.fovCurrent;
      this.camera.updateProjectionMatrix();
    }
  }
}
