import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import { CONFIG, UPGRADES, clamp, upgradePrice, formatNumber } from './core/Config.js';
import { SaveData } from './core/Storage.js';
import { Input } from './core/Input.js';
import { Environment } from './world/Environment.js';
import { Road } from './world/Road.js';
import { PropField } from './world/Props.js';
import { Pickups } from './world/Pickups.js';
import { Vehicle } from './physics/Vehicle.js';
import { Traffic } from './systems/Traffic.js';
import { Particles } from './systems/Particles.js';
import { AudioSystem } from './systems/Audio.js';
import { CameraRig, CAMERA_MODES } from './systems/CameraRig.js';
import { HUD } from './ui/HUD.js';
import { Screens, COLOR_COST } from './ui/Screens.js';
import { TouchControls } from './ui/TouchControls.js';

const MODE_DURATION = CONFIG.modes.time.duration;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = 'menu';
    this.mode = 'endless';
    this.distance = 0;
    this.runCoins = 0;
    this.timeLeft = MODE_DURATION;
    this.magnetTime = 0;
    this.stateTimer = 0;
    this.lastFrameCoins = 0;
    this.minimapTick = 0;
    this.envKey = 'day';
    this.wheelPositions = { rear: [new THREE.Vector3(), new THREE.Vector3()] };
    this.tmpV = new THREE.Vector3();

    this.save = new SaveData();
    this.input = new Input();
    this.audio = new AudioSystem(this.save);

    // ---- Renderer ----
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.2, 1600);
    this.camera.position.set(0, 6, 14);

    // ---- Physics ----
    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, CONFIG.world.gravity, 0) });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = false;
    // Ishqalanishni fizika dvigateli emas, mashina modeli boshqaradi
    this.world.defaultContactMaterial.friction = 0;
    this.world.defaultContactMaterial.restitution = 0.16;
    this.world.solver.iterations = 8;

    const ground = new CANNON.Body({ mass: 0, shape: new CANNON.Plane() });
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(ground);
    this.groundBody = ground;

    // Chegara devorlari
    this.walls = [];
    for (const side of [-1, 1]) {
      const wall = new CANNON.Body({
        mass: 0,
        shape: new CANNON.Box(new CANNON.Vec3(0.4, 2.2, 220)),
      });
      wall.position.set(side * (CONFIG.road.half + 0.55), 1.4, -180);
      this.world.addBody(wall);
      this.walls.push(wall);
    }

    // ---- World ----
    this.env = new Environment(this.scene, this.renderer);
    this.road = new Road(this.scene);
    this.props = new PropField(this.scene);
    this.pickups = new Pickups(this.scene);
    this.traffic = new Traffic(this.scene, this.world);
    this.particles = new Particles(this.scene);
    this.vehicle = new Vehicle(this.world, this.scene, this.save);

    this.cameraRig = new CameraRig(this.camera);
    this.hud = new HUD();
    this.screens = new Screens(this);
    this.touchControls = new TouchControls(this);

    this.vehicle.body.addEventListener('collide', (e) => this.onCollide(e));

    this.envKey = this.save.data.env;
    this.applyEnvironment(this.envKey, true);
    this.cameraRig.setMode(2);
    this.resetRun();
    this.screens.show('menu');
    this.hud.hide();

    this.lastTime = performance.now();
    this.physicsAccumulator = 0;
    this.running = true;

    window.addEventListener('resize', () => this.onResize());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.pause();
    });

    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);

    // Debug
    window.__poyga = this;
  }

  // ================= Run boshqaruvi =================
  resetRun() {
    this.vehicle.reset(1.8, 0);
    this.traffic.reset(0);
    this.pickups.reset(0);
    this.particles.reset();
    this.distance = 0;
    this.runCoins = 0;
    this.timeLeft = MODE_DURATION;
    this.magnetTime = 0;
    this.stateTimer = 0;
    this.physicsAccumulator = 0;
    this.road.update(0);
    this.props.update(0, 0.016);
    this.refreshWallPositions();
    this.cameraRig.reset(this.vehicle);
    this.hud.setBest(this.save.data.records[this.mode] || 0);
  }

  startMode(modeKey) {
    this.audio.init();
    this.mode = modeKey;
    this.state = 'playing';
    this.resetRun();
    this.cameraRig.setMode(this.save.data.camera || 0);
    this.hud.setMode(modeKey);
    this.hud.setBest(this.save.data.records[modeKey] || 0);
    this.hud.show();
    this.screens.hideAll();
    this.hud.toast(modeKey === 'time' ? '90 soniya — eng uzoq masofa!' : 'Nitro va tramplinlardan foydalaning!', 2.4);
    this.audio.resume();
  }

  restart() {
    const m = this.mode;
    this.startMode(m);
  }

  resume() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.lastTime = performance.now();
    this.screens.hideAll();
    this.hud.show();
    this.audio.resume();
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    if (this.touchControls) this.touchControls.releaseAll();
    this.input.reset();
    this.screens.renderPause();
    this.screens.show('pause');
  }

  endRun(reason) {
    if (this.state !== 'playing') return;
    this.state = 'over';
    this.hud.hide();
    const distance = Math.max(0, this.distance);
    const topSpeed = this.vehicle.maxSpeedReached;
    const record = this.save.submitRun(this.mode, distance, topSpeed);
    if (this.runCoins > 0) this.save.addCoins(this.runCoins);
    this.audio.gameOver();
    this.screens.renderOver({
      modeLabel: CONFIG.modes[this.mode].label,
      distance,
      coins: this.runCoins,
      topSpeed,
      record,
      recordValue: this.save.data.records[this.mode] || 0,
      reason,
    });
  }

  quitToMenu() {
    if (this.state === 'playing' && this.runCoins > 0) {
      this.save.addCoins(this.runCoins);
      this.runCoins = 0;
    }
    this.state = 'menu';
    if (this.touchControls) this.touchControls.releaseAll();
    this.hud.hide();
    this.resetRun();
    this.cameraRig.setMode(2);
    this.screens.show('menu');
    this.input.reset();
    this.lastTime = performance.now();
  }

  // ================= Sozlamalar =================
  setEnv(key) {
    this.envKey = key;
    this.save.set('env', key);
    this.applyEnvironment(key);
    this.screens.updateEnvSelection();
  }

  applyEnvironment(key, immediate) {
    const env = this.env.applyEnv(key, immediate);
    this.road.setEnv(env);
    this.props.setEnv(env);
    this.vehicle.updateLights(env, this.env.timeOfDay);
  }

  setCarColor(hex) {
    if (hex.toLowerCase() === this.save.data.color.toLowerCase()) return;
    if (this.save.data.coins < COLOR_COST) {
      this.showNote(`Rang uchun ${COLOR_COST} tanga kerak.`);
      return;
    }
    this.save.spend(COLOR_COST);
    this.save.set('color', hex);
    this.vehicle.setColor(hex);
    this.screens.refreshColors();
    this.screens.renderGarage();
    this.screens.renderMenu();
    this.showNote('Yangi rang tanlandi.');
    this.audio.pickup();
  }

  buyUpgrade(key) {
    const upg = UPGRADES.find((u) => u.key === key);
    if (!upg) return;
    const level = this.save.data.upgrades[key] || 0;
    if (level >= upg.max) return;
    const price = upgradePrice(upg, level);
    if (!this.save.spend(price)) return;
    this.save.setUpgrade(key, level + 1);
    this.vehicle.applyUpgrades();
    this.screens.renderGarage();
    this.screens.renderMenu();
    this.audio.pickup();
    const note = document.getElementById('garage-note');
    if (note) note.textContent = `${upg.label} yaxshilandi: ${level + 1}/${upg.max} (${upg.effect(level + 1)}).`;
  }

  showNote(text) {
    const el = document.getElementById('menu-note');
    if (!el) return;
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(this.noteTimer);
    this.noteTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }

  toggleSound() {
    const on = this.audio.toggle();
    this.screens.updateSoundButtons();
    return on;
  }

  cycleCamera() {
    const mode = this.cameraRig.next();
    this.save.set('camera', mode.id);
    this.hud.setCamera(mode.short);
    this.hud.toast(`Kamera: ${mode.label}`, 1.2);
    return mode;
  }

  cameraLabel() {
    return CAMERA_MODES[this.cameraRig.mode].label;
  }

  // ================= Hodisalar =================
  onCollide(e) {
    if (this.state !== 'playing') return;
    if (!e.body || !e.body.isTraffic) return;
    const impact = Math.abs(e.contact ? e.contact.getImpactVelocityAlongNormal() : 10);
    if (impact < 3) return;
    this.registerCrash(impact);
  }

  registerCrash(impact) {
    if (this.vehicle.hitCooldown > 0) return;
    const dmg = clamp(impact * 1.5, 4, 26);
    this.vehicle.damage(dmg);
    this.audio.crash(clamp(impact / 16, 0.4, 1.3));
    this.cameraRig.addShake(clamp(impact / 30, 0.2, 1));
    this.hud.flash();
    this.hud.toast(`To'qnashuv! -${Math.round(dmg)}%`, 1.2);
    const p = this.vehicle.position;
    this.particles.burst(p.x, p.y + 0.7, p.z, 14, {
      color: new THREE.Color('#ffb15c'),
      size: 0.3,
      life: 0.45,
      gravity: -2,
      spread: 3.5,
      drag: 0.6,
    });
    if (this.mode === 'time') {
      this.timeLeft = Math.max(0, this.timeLeft - 3);
    }
    if (this.vehicle.health <= 0) {
      this.endRun('destroyed');
    }
  }

  handlePickupEvents(events) {
    const v = this.vehicle;
    for (const ev of events) {
      if (ev.type === 'coin') {
        this.runCoins += 1;
        this.audio.coin();
        this.particles.burst(ev.x, 1.0, ev.z, 4, {
          color: new THREE.Color('#ffd166'),
          size: 0.24,
          life: 0.35,
          gravity: -1,
          spread: 1.2,
        });
      } else if (ev.type === 'nitro') {
        v.nitro = Math.min(v.nitroCapacity, v.nitro + 0.42);
        this.audio.nitroPickup();
        this.hud.toast('NITRO +42%', 1.2);
      } else if (ev.type === 'magnet') {
        this.magnetTime = 9;
        this.audio.pickup();
        this.hud.toast('MAGNIT: tangalar tortiladi', 1.6);
      } else if (ev.type === 'boost') {
        v.boost(1.32, 7);
        this.audio.ramp();
        this.cameraRig.addShake(0.25);
        this.hud.toast('TURBO ZONA', 1.1);
      } else if (ev.type === 'ramp') {
        const power = 8.5 + Math.abs(v.forwardSpeed) * 0.24;
        if (v.jump(Math.min(15, power))) {
          this.audio.ramp();
          this.particles.burst(ev.x, 0.3, ev.z, 10, {
            color: new THREE.Color('#d9e2ea'),
            size: 0.5,
            life: 0.6,
            gravity: 1.2,
            spread: 2.2,
          });
          this.hud.toast('SAKROV!', 1);
        }
      }
    }
  }

  // ================= Fizika va oqim =================
  refreshWallPositions() {
    const z = this.vehicle.body.position.z - 180;
    for (const w of this.walls) {
      w.position.z = z;
      w.aabbNeedsUpdate = true;
    }
  }

  stepPhysics(dt) {
    this.physicsAccumulator += dt;
    const fixed = 1 / 60;
    let steps = 0;
    while (this.physicsAccumulator >= fixed && steps < 4) {
      this.world.step(fixed);
      this.physicsAccumulator -= fixed;
      steps++;
    }
    if (steps === 4) this.physicsAccumulator = 0;
  }

  updateWorld(dt) {
    const playing = this.state === 'playing';
    this.input.sync();
    const input = playing ? this.input.active : this.idleInput;

    this.vehicle.update(dt, input, this.env.current);
    this.vehicle.setBrakeState(playing && input.back && this.vehicle.forwardSpeed > 1);
    this.traffic.update(dt, this.vehicle.body.position.z, this.vehicle.body.position.x);

    this.stepPhysics(dt);
    this.vehicle.syncMesh(dt);
    this.traffic.syncMeshes();
    this.refreshWallPositions();

    const playerZ = this.vehicle.body.position.z;
    const playerX = this.vehicle.body.position.x;
    const carPos = this.vehicle.position;

    // G'ildirak pozitsiyalari (zarrachalar uchun)
    let wi = 0;
    for (const w of this.vehicle.mesh.userData.wheels) {
      if (!w.front && wi < 2) {
        w.pivot.getWorldPosition(this.wheelPositions.rear[wi]);
        wi++;
      }
    }

    this.particles.emitFromCar(dt, this.vehicle, this.wheelPositions);
    this.particles.update(dt);

    // Magnit
    if (this.magnetTime > 0) this.magnetTime = Math.max(0, this.magnetTime - dt);

    const events = this.pickups.update(dt, carPos, playerZ, this.magnetTime > 0);
    if (playing && events.length) this.handlePickupEvents(events);

    // Atrof-muhit
    this.env.update(dt, this.camera.position, this.vehicle.position, this.vehicle.speedKmh);
    this.road.update(playerZ);
    this.props.update(playerZ, dt);

    // Kamera
    if (this.state === 'menu') {
      this.gotoCinematic(dt);
    } else {
      this.cameraRig.update(dt, this.vehicle, this.vehicle.speedKmh);
    }

    if (playing) this.updateGameState(dt, playerZ);
    this.updateHud(dt);
  }

  gotoCinematic(dt) {
    if (this.cameraRig.mode !== 2) this.cameraRig.setMode(2);
    this.cameraRig.update(dt, this.vehicle, 0);
  }

  updateGameState(dt, playerZ) {
    this.distance = Math.max(0, -playerZ);

    if (this.mode === 'time') {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) {
        this.timeLeft = 0;
        this.endRun('time');
        return;
      }
    }

    if (this.vehicle.health <= 0) {
      this.endRun('destroyed');
      return;
    }

    // Devorga ishqalanish
    if (Math.abs(this.vehicle.body.position.x) > CONFIG.road.half - 0.8 && Math.abs(this.vehicle.forwardSpeed) > 20) {
      this.vehicle.health = Math.max(0, this.vehicle.health - dt * 9);
      this.cameraRig.addShake(dt * 0.9);
      if (Math.random() < 0.6) {
        const p = this.vehicle.position;
        this.particles.spawn(p.x, 0.5, p.z, {
          color: new THREE.Color('#ffb15c'),
          size: 0.2,
          life: 0.3,
          gravity: -1,
          velocity: { x: -Math.sign(p.x) * 4, y: 1, z: 2 },
        });
      }
    }

    // Qo'lga kiritish tugmalari
    if (this.input.wasPressed('camera')) this.cycleCamera();
    if (this.input.wasPressed('pause')) this.pause();
    if (this.input.wasPressed('mute')) this.toggleSound();
  }

  updateHud(dt) {
    if (this.state !== 'playing') {
      if (this.state === 'paused' && this.input.wasPressed('pause')) this.resume();
      return;
    }
    const badges = [];
    if (this.magnetTime > 0) badges.push({ label: `MAGNIT ${Math.ceil(this.magnetTime)}s`, cls: 'magnet' });
    if (this.vehicle.nitroActive) badges.push({ label: 'NITRO', cls: 'nitro' });
    if (this.vehicle.airborne) badges.push({ label: 'SAKROV', cls: '' });

    this.hud.update(dt, {
      speed: this.vehicle.speedKmh,
      distance: this.distance,
      coins: this.runCoins,
      nitro: this.vehicle.nitro / this.vehicle.nitroCapacity,
      health: this.vehicle.health,
      badges,
      timeLeft: this.mode === 'time' ? this.timeLeft : null,
      cameraLabel: CAMERA_MODES[this.cameraRig.mode].short,
    });

    this.minimapTick += dt;
    if (this.minimapTick > 0.05) {
      this.minimapTick = 0;
      this.hud.drawMinimap(
        this.traffic.getMinimapCars(this.vehicle.body.position.z, 280),
        this.pickups.getNearbyAhead(this.vehicle.body.position.z, 280),
        this.vehicle.body.position.x,
        this.distance
      );
    }
  }

  // ================= Asosiy sikl =================
  loop() {
    requestAnimationFrame(this.loop);
    if (!this.running) return;

    const now = performance.now();
    let dt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (dt > 0.06) dt = 0.06;
    if (dt < 0) dt = 0;

    if (this.state !== 'paused') {
      this.updateWorld(dt);
      this.audio.update(dt, {
        speed: this.vehicle.speedKmh,
        throttle: this.state === 'playing' && this.input.active.forward,
        drift: this.vehicle.drifting,
        slip: this.vehicle.slip,
        nitro: this.vehicle.nitroActive,
      });
    } else {
      this.audio.update(dt, { speed: 0, throttle: false, drift: false, slip: 0, nitro: false });
    }

    // Tugmalar holati (pauza/menyu)
    if (this.state === 'paused') {
      if (this.input.wasPressed('pause') || this.input.wasPressed('confirm')) this.resume();
      if (this.input.wasPressed('restart')) this.restart();
    }
    if (this.state === 'over') {
      if (this.input.wasPressed('restart')) this.restart();
    }
    if (this.state === 'menu') {
      if (this.input.wasPressed('confirm')) this.startMode('endless');
    }
    this.input.endFrame();

    this.renderer.render(this.scene, this.camera);
  }

  onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  }
}

Game.prototype.idleInput = {
  forward: false,
  back: false,
  left: false,
  right: false,
  handbrake: false,
  nitro: false,
  axis() {
    return 0;
  },
};

void formatNumber;
