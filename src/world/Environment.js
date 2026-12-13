import * as THREE from 'three';
import { ENVIRONMENTS, clamp, damp } from '../core/Config.js';

const SKY_VERT = /* glsl */ `
  varying vec3 vPos;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vPos = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform vec3 topColor;
  uniform vec3 bottomColor;
  uniform vec3 sunColor;
  uniform vec3 sunDir;
  uniform float sunStrength;
  varying vec3 vPos;
  void main() {
    vec3 dir = normalize(vPos);
    float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
    float t = smoothstep(0.5, 0.63, h);
    vec3 col = mix(bottomColor, topColor, t);
    float sd = max(dot(dir, normalize(sunDir)), 0.0);
    col += sunColor * pow(sd, 26.0) * sunStrength * 0.45;
    col += sunColor * pow(sd, 5.0) * sunStrength * 0.06;
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function makeStars() {
  const count = 1400;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const u = Math.random() * Math.PI * 2;
    const v = Math.random() * 0.62 + 0.02;
    const r = 900;
    const y = v;
    const xz = Math.sqrt(1 - y * y);
    positions[i * 3] = Math.cos(u) * xz * r;
    positions[i * 3 + 1] = y * r;
    positions[i * 3 + 2] = Math.sin(u) * xz * r;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 1.7,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    fog: false,
  });
  return new THREE.Points(geo, mat);
}

function makeRain() {
  const count = 1400;
  const positions = new Float32Array(count * 2 * 3);
  const seeds = [];
  for (let i = 0; i < count; i++) {
    const x = (Math.random() - 0.5) * 70;
    const y = Math.random() * 34;
    const z = (Math.random() - 0.5) * 90;
    seeds.push({ x, y, z, speed: 26 + Math.random() * 22 });
    positions.set([x, y, z, x, y - 0.9, z], i * 6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({ color: 0xbfe6ff, transparent: true, opacity: 0.36, fog: true });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.userData.seeds = seeds;
  lines.visible = false;
  return lines;
}

export class Environment {
  constructor(scene, renderer) {
    this.scene = scene;
    this.renderer = renderer;
    this.current = ENVIRONMENTS.day;
    this.timeOfDay = 1;

    scene.fog = new THREE.Fog(this.current.fog, this.current.fogNear, this.current.fogFar);
    scene.background = new THREE.Color(this.current.fog);

    // Sky dome
    this.skyGroup = new THREE.Group();
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        topColor: { value: new THREE.Color(this.current.skyTop) },
        bottomColor: { value: new THREE.Color(this.current.skyBottom) },
        sunColor: { value: new THREE.Color(this.current.sunColor) },
        sunDir: { value: new THREE.Vector3(0.4, 0.6, -0.5) },
        sunStrength: { value: 1 },
      },
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 20), this.skyMat);
    sky.frustumCulled = false;
    this.skyGroup.add(sky);

    // Quyosh diski
    this.sunSprite = new THREE.Mesh(
      new THREE.CircleGeometry(34, 32),
      new THREE.MeshBasicMaterial({ color: this.current.sunColor, transparent: true, opacity: 0.9, fog: false, depthWrite: false })
    );
    this.sunSprite.position.set(0, 0, -760);
    this.skyGroup.add(this.sunSprite);

    this.stars = makeStars();
    this.skyGroup.add(this.stars);
    scene.add(this.skyGroup);

    // Yorug'lik
    this.hemi = new THREE.HemisphereLight(this.current.hemiSky, this.current.hemiGround, this.current.hemiIntensity);
    scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(this.current.sunColor, this.current.sunIntensity);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const cam = this.sun.shadow.camera;
    cam.left = -70;
    cam.right = 70;
    cam.top = 70;
    cam.bottom = -70;
    cam.near = 1;
    cam.far = 400;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    scene.add(this.sun);
    scene.add(this.sun.target);

    // Yomg'ir
    this.rain = makeRain();
    scene.add(this.rain);

    this.sunOffset = new THREE.Vector3();
    this.applyEnv('day', true);
  }

  applyEnv(key, immediate = false) {
    const env = ENVIRONMENTS[key] || ENVIRONMENTS.day;
    this.current = env;
    this.timeOfDay = env.stars > 0.5 ? 0 : env.key === 'sunset' ? 0.35 : env.key === 'rain' ? 0.7 : 1;

    this.scene.fog.color.set(env.fog);
    this.scene.fog.near = env.fogNear;
    this.scene.fog.far = env.fogFar;
    this.scene.background.set(env.fog);

    this.skyMat.uniforms.topColor.value.set(env.skyTop);
    this.skyMat.uniforms.bottomColor.value.set(env.skyBottom);
    this.skyMat.uniforms.sunColor.value.set(env.sunColor);
    this.skyMat.uniforms.sunStrength.value = env.key === 'night' ? 0.35 : 1;

    this.hemi.color.set(env.hemiSky);
    this.hemi.groundColor.set(env.hemiGround);
    this.hemi.intensity = env.hemiIntensity;

    this.sun.color.set(env.sunColor);
    this.sun.intensity = env.sunIntensity;
    this.sunOffset.set(env.sunPos[0], env.sunPos[1], env.sunPos[2]);

    const dir = new THREE.Vector3(env.sunPos[0], env.sunPos[1], env.sunPos[2]).normalize();
    this.skyMat.uniforms.sunDir.value.copy(dir);
    this.sunSprite.position.copy(dir).multiplyScalar(760);
    this.sunSprite.material.color.set(env.sunColor);
    this.sunSprite.material.opacity = env.key === 'night' ? 0.45 : 0.95;
    this.sunSprite.scale.setScalar(env.key === 'sunset' ? 1.5 : env.key === 'night' ? 0.55 : 0.9);

    this.stars.material.opacity = env.stars;
    this.rain.visible = env.rain;
    this.rain.material.opacity = env.rain ? 0.36 : 0;
    this.renderer.toneMappingExposure = env.exposure;
    return env;
  }

  update(dt, cameraPos, playerPos, speed) {
    this.skyGroup.position.copy(cameraPos);
    this.stars.rotation.y += dt * 0.006;

    // Quyosh nuri o'yinchi atrofida harakatlanadi (soya sifati uchun)
    this.sun.position.set(
      playerPos.x + this.sunOffset.x,
      this.sunOffset.y,
      playerPos.z + this.sunOffset.z
    );
    this.sun.target.position.set(playerPos.x, 0, playerPos.z);

    this.sunSprite.rotation.z += dt * 0.05;

    if (this.rain.visible) {
      const pos = this.rain.geometry.attributes.position;
      const arr = pos.array;
      const seeds = this.rain.userData.seeds;
      const fall = 1 + Math.min(speed / 60, 1.6);
      for (let i = 0; i < seeds.length; i++) {
        const s = seeds[i];
        s.y -= s.speed * dt * fall;
        s.z += 6 * dt;
        if (s.y < -1) {
          s.y = 32 + Math.random() * 6;
          s.x = (Math.random() - 0.5) * 70;
          s.z = (Math.random() - 0.5) * 90;
        }
        const i6 = i * 6;
        const wx = cameraPos.x + s.x;
        const wy = s.y;
        const wz = cameraPos.z + s.z;
        arr[i6] = wx;
        arr[i6 + 1] = wy;
        arr[i6 + 2] = wz;
        arr[i6 + 3] = wx + 0.02;
        arr[i6 + 4] = wy - 0.85;
        arr[i6 + 5] = wz + 0.06;
      }
      pos.needsUpdate = true;
    }
  }
}
