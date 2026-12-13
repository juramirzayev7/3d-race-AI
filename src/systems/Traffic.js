import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { CONFIG, rand, randInt, pick, clamp, damp } from '../core/Config.js';
import { createTrafficCar, setSignals } from '../entities/CarModel.js';

const TC = CONFIG.traffic;
const LANES = CONFIG.road.lanes;
const COLORS = ['#8b97a6', '#b8c2cc', '#3c4a5c', '#9c3b3b', '#3f6b58', '#5d5f8a', '#c9ccd2', '#2f3a46'];

export class Traffic {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.cars = [];
    this.time = 0;

    for (let i = 0; i < TC.count; i++) {
      const group = createTrafficCar({ color: pick(COLORS) });
      scene.add(group);

      const body = new CANNON.Body({
        mass: 0,
        type: CANNON.Body.KINEMATIC,
        shape: new CANNON.Box(new CANNON.Vec3(0.9, 0.55, 2.0)),
        position: new CANNON.Vec3(0, 0.55, 0),
      });
      body.isTraffic = true;
      world.addBody(body);

      this.cars.push({
        group,
        body,
        lane: 0,
        x: 0,
        z: 0,
        speed: 20,
        targetSpeed: 20,
        signal: 0,
        blinkTimer: 0,
        blinkOn: false,
        changeTimer: rand(4, 12),
        changing: false,
        targetX: 0,
        wheelSpin: 0,
        yaw: 0,
      });
    }
  }

  reset(playerZ) {
    const used = [];
    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      const lane = i % LANES.length;
      let z = playerZ - 130 - i * 42 - rand(0, 24);
      // Bir xil qatorda ustma-ust tushmaslik
      let tries = 0;
      while (used.some((u) => u.lane === lane && Math.abs(u.z - z) < 26) && tries++ < 8) {
        z -= 22;
      }
      used.push({ lane, z });
      const speed = rand(TC.minSpeed, TC.maxSpeed) * (1 - (i % 3) * 0.06);
      car.lane = lane;
      car.x = LANES[lane];
      car.z = z;
      car.targetX = car.x;
      car.speed = speed;
      car.targetSpeed = speed;
      car.cruise = speed;
      car.changing = false;
      car.signal = 0;
      car.blinkOn = false;
      car.changeTimer = rand(3, 10);
      car.yaw = 0;
      car.body.position.set(car.x, 0.55, car.z);
      car.body.velocity.set(0, 0, -car.speed);
      car.group.position.set(car.x, 0, car.z);
      car.group.rotation.y = 0;
      car.group.visible = true;
    }
  }

  laneFree(lane, z, ignoreIndex) {
    for (let i = 0; i < this.cars.length; i++) {
      if (i === ignoreIndex) continue;
      const c = this.cars[i];
      if (c.lane === lane && Math.abs(c.z - z) < 22) return false;
    }
    return true;
  }

  respawn(car, playerZ) {
    const lane = randInt(0, LANES.length - 1);
    const z = playerZ - rand(TC.spawnAhead, TC.spawnFar);
    car.lane = lane;
    car.x = LANES[lane];
    car.targetX = car.x;
    car.z = z;
    car.speed = rand(TC.minSpeed, TC.maxSpeed);
    car.targetSpeed = car.speed;
    car.cruise = car.speed;
    car.changing = false;
    setSignals(car.group, 0, false);
    car.signal = 0;
    car.blinkOn = false;
    car.changeTimer = rand(4, 11);
    car.yaw = 0;
    car.body.position.set(car.x, 0.55, car.z);
    car.body.velocity.set(0, 0, -car.speed);
    car.group.position.set(car.x, 0, car.z);
    car.group.rotation.y = 0;
    car.group.visible = true;
  }

  update(dt, playerZ, playerX) {
    this.time += dt;

    for (let i = 0; i < this.cars.length; i++) {
      const car = this.cars[i];
      car.z -= car.speed * dt;

      // Orqada qolgan → oldinga qayta tug'iladi
      if (car.z > playerZ + TC.despawnBehind) {
        this.respawn(car, playerZ);
        continue;
      }

      // Oldindagi mashinaga yaqinlashsa sekinlashadi
      let blockSpeed = Infinity;
      for (const other of this.cars) {
        if (other === car || other.lane !== car.lane) continue;
        const gap = car.z - other.z;
        if (gap > 0 && gap < 20) {
          blockSpeed = Math.min(blockSpeed, other.speed - 4);
        }
      }
      if (blockSpeed < Infinity) car.targetSpeed = clamp(blockSpeed, 8, car.speed);
      else car.targetSpeed = car.cruise;

      car.changeTimer -= dt;
      if (!car.changing && car.changeTimer <= 0) {
        car.changeTimer = rand(5, 13);
        if (car.signal === 0 && Math.random() < 0.62) {
          const dir = Math.random() < 0.5 ? -1 : 1;
          const newLane = car.lane + dir;
          if (newLane >= 0 && newLane < LANES.length && this.laneFree(newLane, car.z, i)) {
            car.changing = true;
            car.signal = dir;
            car.targetX = LANES[newLane];
            car.targetLane = newLane;
          }
        }
      }

      // Burilish chirog'i miltillashi
      if (car.signal !== 0) {
        car.blinkTimer -= dt;
        if (car.blinkTimer <= 0) {
          car.blinkTimer = 0.34;
          car.blinkOn = !car.blinkOn;
          setSignals(car.group, car.signal, car.blinkOn);
        }
      }

      if (car.changing) {
        const prevX = car.x;
        car.x = damp(car.x, car.targetX, 2.4, dt);
        if (Math.abs(car.x - car.targetX) < 0.12) {
          car.x = car.targetX;
          car.lane = car.targetLane;
          car.changing = false;
          car.signal = 0;
          car.blinkOn = false;
          setSignals(car.group, 0, false);
        }
        car.yaw = clamp((car.x - prevX) / Math.max(dt, 0.001) * 0.035, -0.22, 0.22);
      } else {
        car.yaw = damp(car.yaw, 0, 5, dt);
      }

      // Oldinda o'yinchi bo'lsa sekinroq
      if (Math.abs(playerX - car.x) < 1.9) {
        const gap = car.z - playerZ;
        if (gap > 0 && gap < 12) car.targetSpeed = Math.min(car.targetSpeed, 12);
      }

      car.speed = damp(car.speed, car.targetSpeed, 1.4, dt);

      // Fizika tanasi
      car.body.position.x = car.x;
      car.body.velocity.set(0, 0, -car.speed);

      // G'ildiraklar
      car.wheelSpin -= (car.speed / 0.36) * dt;
      if (car.group.userData.wheels) {
        for (const w of car.group.userData.wheels) w.wheel.rotation.x = car.wheelSpin;
      }
    }
  }

  syncMeshes() {
    for (const car of this.cars) {
      car.group.position.set(car.body.position.x, 0, car.body.position.z);
      car.group.rotation.y = car.yaw;
    }
  }

  getMinimapCars(playerZ, range = 300) {
    const out = [];
    for (const car of this.cars) {
      const dz = playerZ - car.z;
      if (dz > -12 && dz < range) out.push({ x: car.x, dz, changing: car.changing });
    }
    return out;
  }
}
