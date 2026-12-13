import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { CONFIG, clamp, damp, lerp } from '../core/Config.js';
import { createSportsCar, setBrakeLights, setHeadlights, setNeon, setCarColor } from '../entities/CarModel.js';

const CFG = CONFIG.car;

// Arkada uslubidagi mashina fizikasi: cannon-es tanasi + qo'lda boshqariladigan kuchlar
export class Vehicle {
  constructor(world, scene, saveData) {
    this.world = world;
    this.scene = scene;
    this.save = saveData;

    this.yaw = 0;
    this.steer = 0;
    this.wheelSpin = 0;
    this.nitro = 1;
    this.nitroActive = false;
    this.drifting = false;
    this.slip = 0;
    this.health = 100;
    this.airborne = false;
    this.airTime = 0;
    this.landImpact = 0;
    this.boosting = 0;
    this.speedKmh = 0;
    this.prevSpeed = 0;
    this.hitCooldown = 0;
    this.maxSpeedReached = 0;

    this.material = new CANNON.Material('car');
    this.body = new CANNON.Body({
      mass: CFG.mass,
      shape: new CANNON.Box(new CANNON.Vec3(CFG.halfWidth, CFG.halfHeight, CFG.halfLength)),
      position: new CANNON.Vec3(0, CFG.halfHeight, 0),
      material: this.material,
      linearDamping: 0.02,
      angularDamping: 1,
      allowSleep: false,
    });
    this.body.fixedRotation = true;
    this.body.updateMassProperties();
    this.body.collisionResponse = true;
    world.addBody(this.body);

    this.mesh = createSportsCar({ color: saveData.data.color, neon: true, detail: true, withLights: true });
    scene.add(this.mesh);

    this.forward = new THREE.Vector3(0, 0, -1);
    this.applyUpgrades();
  }

  applyUpgrades() {
    const up = this.save.data.upgrades;
    this.maxSpeed = CFG.maxSpeedBase + up.engine * 2.6;
    this.engineAccel = CFG.engineBase + up.engine * 1.15;
    this.brakeForce = CFG.brakeBase + up.brakes * 3.4;
    this.gripBase = CFG.gripRoad * (1 + up.tires * 0.06);
    this.nitroCapacity = 0.78 + up.nitro * 0.055;
    this.nitroDrain = 1 / (4.0 + up.nitro * 0.85);
    this.nitroRegen = 1 / (18 - up.nitro * 1.2);
  }

  setColor(hex) {
    setCarColor(this.mesh, hex);
  }

  reset(x = 0, z = 0) {
    this.body.position.set(x, CFG.halfHeight + 0.02, z);
    this.body.velocity.set(0, 0, 0);
    this.body.angularVelocity.set(0, 0, 0);
    this.yaw = 0;
    this.steer = 0;
    this.nitro = 1;
    this.health = 100;
    this.drifting = false;
    this.airborne = false;
    this.slip = 0;
    this.boosting = 0;
    this.hitCooldown = 0;
    this.maxSpeedReached = 0;
    this.syncMesh(0, true);
  }

  get position() {
    return this.mesh.position;
  }

  get forwardSpeed() {
    const v = this.body.velocity;
    return v.x * this.forward.x + v.z * this.forward.z;
  }

  // Fizika qadamidan oldin chaqiriladi
  update(dt, input, env) {
    const v = this.body.velocity;
    const f = this.forward;
    const throttle = input.forward;
    const braking = input.back;
    const handbrake = input.handbrake;
    const steerInput = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const envGrip = env && env.grip ? env.grip : 1;

    this.steer = damp(this.steer, steerInput, 10, dt);

    let fs = v.x * f.x + v.z * f.z;
    this.prevSpeed = fs;

    // Nitro
    const wantNitro = input.nitro && this.nitro > 0.02 && throttle;
    this.nitroActive = wantNitro;
    if (wantNitro) {
      this.nitro = Math.max(0, this.nitro - this.nitroDrain * dt);
    } else {
      this.nitro = Math.min(this.nitroCapacity, this.nitro + this.nitroRegen * dt);
    }
    this.boosting = damp(this.boosting, wantNitro ? 1 : 0, 6, dt);

    // Gaz
    const maxSpeed = this.maxSpeed * (this.nitroActive ? 1.3 : 1);
    if (throttle && fs < maxSpeed) {
      const accel = this.engineAccel * (this.nitroActive ? 2.25 : 1) * (1 - clamp(fs / maxSpeed, 0, 1) * 0.82);
      v.x += f.x * accel * dt;
      v.z += f.z * accel * dt;
    }

    // Tormoz / orqaga
    if (braking) {
      if (fs > 0.6) {
        const b = this.brakeForce * (this.airborne ? 0.15 : 1);
        v.x -= f.x * Math.min(b * dt, Math.abs(fs) * 0.5);
        v.z -= f.z * Math.min(b * dt, Math.abs(fs) * 0.5);
      } else if (fs > -CFG.reverseMax) {
        v.x -= f.x * this.engineAccel * 0.45 * dt;
        v.z -= f.z * this.engineAccel * 0.45 * dt;
      }
    }

    // Havo qarshiligi va g'ildirak ishqalanishi
    const drag = 0.00072 * fs * Math.abs(fs) + (throttle ? 0.18 : 0.6) + Math.abs(fs) * 0.004;
    if (Math.abs(fs) > 0.05) {
      v.x -= f.x * drag * dt * Math.sign(fs);
      v.z -= f.z * drag * dt * Math.sign(fs);
    }

    // Yon tomon ushlashi (drift modeli)
    const fs2 = v.x * f.x + v.z * f.z;
    const latX = v.x - f.x * fs2;
    const latZ = v.z - f.z * fs2;
    this.slip = Math.hypot(latX, latZ);
    const gripFactor = handbrake ? 0.22 : 1;
    const grip = (this.airborne ? 0.4 : this.gripBase * gripFactor) * envGrip;
    const k = Math.exp(-grip * dt);
    v.x = f.x * fs2 + latX * k;
    v.z = f.z * fs2 + latZ * k;

    this.drifting = this.slip > 3.2 && Math.abs(fs2) > 8 && !this.airborne;

    // Rul boshqaruvi
    const speedAbs = Math.abs(fs2);
    const speedFactor = clamp(speedAbs / 6.5, 0, 1);
    const highSpeedDamp = 1 - 0.52 * clamp((speedAbs - 26) / 55, 0, 1);
    const airControl = this.airborne ? 0.3 : 1;
    const dir = fs2 < -0.5 ? -1 : 1;
    const turnRate = 1.75 + (handbrake ? 0.75 : 0) - this.boosting * 0.15;
    this.yaw -= this.steer * turnRate * dt * speedFactor * highSpeedDamp * airControl * dir;

    const maxYaw = 0.6;
    if (this.yaw > Math.PI) this.yaw -= Math.PI * 2;
    if (this.yaw < -Math.PI) this.yaw += Math.PI * 2;

    // Tezlikni cheklash
    const speedNow = Math.hypot(v.x, v.z);
    const hardCap = maxSpeed * 1.04 + 2;
    if (speedNow > hardCap) {
      const s = hardCap / speedNow;
      v.x *= s;
      v.z *= s;
    }

    // Yon tomonga siljishni cheklash (devorlar bilan to'qnashuvni yumshatish)
    this.forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));

    this.speedKmh = Math.hypot(v.x, v.z) * 3.6;
    if (this.speedKmh > this.maxSpeedReached) this.maxSpeedReached = this.speedKmh;

    if (this.hitCooldown > 0) this.hitCooldown -= dt;
    if (this.boosting > 0.1) {
      v.x += this.forward.x * 2.4 * this.boosting * dt;
      v.z += this.forward.z * 2.4 * this.boosting * dt;
    }

    this.wheelSpin += (this.forwardSpeed / 0.37) * dt;
  }

  jump(power = 10) {
    if (this.body.position.y > 0.62) return false;
    this.body.velocity.y = Math.max(this.body.velocity.y, power);
    this.airborne = true;
    this.airTime = 0;
    return true;
  }

  boost(mult = 1.45, extra = 6) {
    const v = this.body.velocity;
    const speed = Math.hypot(v.x, v.z);
    const target = Math.max(speed * mult, speed + extra);
    const s = speed > 0.1 ? target / speed : 0;
    if (s > 1) {
      v.x *= s;
      v.z *= s;
    } else {
      v.x += this.forward.x * extra;
      v.z += this.forward.z * extra;
    }
    this.boosting = 1;
  }

  damage(amount) {
    if (this.hitCooldown > 0.35) return 0;
    this.hitCooldown = 0.9;
    this.health = clamp(this.health - amount, 0, 100);
    return amount;
  }

  // Fizika qadamidan keyin vizual sinxronizatsiya
  syncMesh(dt, snap = false) {
    const p = this.body.position;
    const v = this.body.velocity;
    const targetY = p.y - CFG.halfHeight;

    if (snap) {
      this.mesh.position.set(p.x, Math.max(0, targetY), p.z);
    } else {
      this.mesh.position.x = p.x;
      this.mesh.position.z = p.z;
      this.mesh.position.y = Math.max(0, targetY) + (this.airborne ? 0 : Math.sin(performance.now() * 0.012) * 0.008);
    }

    const wasAir = this.airborne;
    this.airborne = p.y > CFG.halfHeight + 0.16;
    if (this.airborne) {
      this.airTime += dt;
    } else if (wasAir && dt > 0) {
      this.landImpact = Math.min(1, Math.abs(v.y) / 12);
      this.airTime = 0;
    }

    this.mesh.rotation.y = this.yaw;

    const pitchTarget = this.airborne
      ? clamp(v.y * 0.028, -0.22, 0.26)
      : clamp(-this.steer * Math.abs(this.forwardSpeed) * 0.0009, -0.035, 0.035);
    this.mesh.rotation.x = damp(this.mesh.rotation.x, pitchTarget, 6, dt || 0.016);
    const rollTarget = this.airborne ? 0 : -this.steer * clamp(Math.abs(this.forwardSpeed) / 40, 0, 1) * 0.055;
    this.mesh.rotation.z = damp(this.mesh.rotation.z, rollTarget, 7, dt || 0.016);

    // G'ildiraklar
    const ud = this.mesh.userData;
    if (ud.wheels) {
      for (const w of ud.wheels) {
        w.wheel.rotation.x = -this.wheelSpin;
        if (w.front) w.pivot.rotation.y = -this.steer * 0.42;
      }
    }

  }

  setBrakeState(on) {
    setBrakeLights(this.mesh, on);
  }

  updateLights(env, timeOfDayFactor) {
    const night = clamp(1 - timeOfDayFactor, 0, 1);
    setHeadlights(this.mesh, 4 + night * 95);
    setNeon(this.mesh, lerp(0.3, 1, env.neon));
  }
}
