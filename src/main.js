import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  createRiverWorld,
  riverCenterX,
  riverHalfWidth,
  RIVER_HALF_LEN,
} from './world.js';
import { createRiverAudio } from './audio.js';

const canvas = document.querySelector('#c');
const speedValEl = document.querySelector('#speedVal');
const distValEl = document.querySelector('#distVal');
const scoreValEl = document.querySelector('#scoreVal');
const toastEl = document.querySelector('#toast');
const compassArrowEl = document.querySelector('#compassArrow');
const targetDistEl = document.querySelector('#targetDist');
const minimapCanvas = document.querySelector('#minimap');
const minimapCtx = minimapCanvas.getContext('2d');
const btnCam = document.querySelector('#btnCam');

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
const camLabelEl = document.querySelector('#camLabel');
const btnWx = document.querySelector('#btnWx');
const wxLabelEl = document.querySelector('#wxLabel');
const btnSnd = document.querySelector('#btnSnd');
const sndLabelEl = document.querySelector('#sndLabel');
const loaderEl = document.querySelector('#loader');

const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) || window.innerWidth < 800;

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !isMobile,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(isMobile ? Math.min(window.devicePixelRatio || 1, 1.5) : Math.min(window.devicePixelRatio || 1, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const MIST_COLOR = new THREE.Color(0xb6d2cb);
scene.background = MIST_COLOR;
scene.fog = new THREE.FogExp2(MIST_COLOR.getHex(), 0.0115);

const camera = new THREE.PerspectiveCamera(58, 1, 0.15, 240);

// Subtle Bloom via EffectComposer on desktop/float-FBO capable GPUs; direct render on mobile for 60 FPS reliability
const canFloatFBO =
  renderer.capabilities.isWebGL2 &&
  (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
const useBloom = !isMobile && canFloatFBO;

let composer = null;
let bloomPass = null;
if (useBloom) {
  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.24, 0.45, 0.92);
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());
}

function syncSize() {
  const w = canvas.clientWidth || window.innerWidth;
  const h = canvas.clientHeight || window.innerHeight;
  if (w > 0 && h > 0) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    if (composer) {
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(w, h);
    }
  }
}
syncSize();
window.addEventListener('resize', syncSize);

// Environment map for realistic water & boat reflections
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.72;
pmrem.dispose();

// Cloudy Procedural Tropical Sky Dome with Sun Glow
const sunDir = new THREE.Vector3(0.45, 0.36, -0.82).normalize();
const skyGeo = new THREE.SphereGeometry(210, 24, 16);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  uniforms: {
    uTime: { value: 0 },
    uSunDir: { value: sunDir },
    uHorizonColor: { value: MIST_COLOR.clone() },
    uZenithColor: { value: new THREE.Color(0x3a82ab) },
    uCloudColor: { value: new THREE.Color(0xf7faf8) },
    uSunColor: { value: new THREE.Color(0xffe6b3) },
    uCloudCov: { value: 0.48 },
    uSunVis: { value: 1.0 },
  },
  vertexShader: `
    varying vec3 vWorldDir;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldDir = normalize(position);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: `
    uniform float uTime;
    uniform vec3 uSunDir;
    uniform vec3 uHorizonColor;
    uniform vec3 uZenithColor;
    uniform vec3 uCloudColor;
    uniform vec3 uSunColor;
    uniform float uCloudCov;
    uniform float uSunVis;
    varying vec3 vWorldDir;

    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
    }
    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }
    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      for (int i = 0; i < 4; i++) {
        v += a * noise(p);
        p *= 2.04;
        a *= 0.5;
      }
      return v;
    }

    void main() {
      vec3 dir = normalize(vWorldDir);
      float h = clamp(dir.y, 0.0, 1.0);
      vec3 col = mix(uHorizonColor, uZenithColor, pow(h, 0.52));

      // Procedural drifting clouds above horizon
      if (dir.y > 0.01) {
        vec2 cuv = dir.xz / (dir.y + 0.18) * 1.15 + vec2(uTime * 0.008, uTime * 0.004);
        float c = fbm(cuv);
        float cloudMask = smoothstep(1.0 - uCloudCov, 1.0 - uCloudCov + 0.35, c) * smoothstep(0.01, 0.22, dir.y);
        col = mix(col, uCloudColor, cloudMask * 0.72);
      }

      // Sun halo & disc
      float sunAmt = max(dot(dir, normalize(uSunDir)), 0.0);
      col += uSunColor * pow(sunAmt, 16.0) * 0.42 * uSunVis;
      col += uSunColor * pow(sunAmt, 200.0) * 1.35 * uSunVis;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
const skyDome = new THREE.Mesh(skyGeo, skyMat);
scene.add(skyDome);

// Morning Sunlight + Green-tinted HemisphereLight
const hemiLight = new THREE.HemisphereLight(0xcbe9f0, 0x264b22, 0.95);
scene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.5);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(isMobile ? 1024 : 2048, isMobile ? 1024 : 2048);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 110;
const dShadow = 32;
sunLight.shadow.camera.left = -dShadow;
sunLight.shadow.camera.right = dShadow;
sunLight.shadow.camera.top = dShadow;
sunLight.shadow.camera.bottom = -dShadow;
sunLight.shadow.bias = -0.0006;
scene.add(sunLight);
scene.add(sunLight.target);

// Create lush river valley world
const world = createRiverWorld(scene);

// Active Delivery Dock Beacon (glowing golden ring + light pillar)
let activeDockIdx = 1; // Start targeting Lantern Pier (-42) so it's right ahead!
let score = 0;
const beaconGroup = new THREE.Group();
const beaconRing = new THREE.Mesh(
  new THREE.RingGeometry(1.75, 2.45, 32),
  new THREE.MeshBasicMaterial({
    color: 0xffd166,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
);
beaconRing.rotation.x = -Math.PI / 2;
beaconRing.position.y = 0.07;
beaconGroup.add(beaconRing);

const beaconBeam = new THREE.Mesh(
  new THREE.CylinderGeometry(1.9, 1.9, 3.6, 24, 1, true),
  new THREE.MeshBasicMaterial({
    color: 0xffc145,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.16,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
);
beaconBeam.position.y = 1.8;
beaconGroup.add(beaconBeam);
scene.add(beaconGroup);

function updateBeaconPosition() {
  const t = world.dockTargets[activeDockIdx];
  if (t) beaconGroup.position.set(t.x, 0, t.z);
}
updateBeaconPosition();

// Bow Spray Droplets (when moving fast)
const SPRAY_COUNT = 36;
const sprayGeo = new THREE.SphereGeometry(0.055, 5, 4);
const sprayMat = new THREE.MeshBasicMaterial({
  color: 0xf0fcf9,
  transparent: true,
  opacity: 0.65,
});
const sprayInst = new THREE.InstancedMesh(sprayGeo, sprayMat, SPRAY_COUNT);
scene.add(sprayInst);
const sprayDrops = Array.from({ length: SPRAY_COUNT }, () => ({
  x: 0,
  y: -10,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  age: 9,
  maxAge: 0.45,
}));
let sprayCursor = 0;
let sprayAcc = 0;

// Boat State & Physics
const boatRoot = new THREE.Group();
boatRoot.position.set(riverCenterX(0), 0, 0);
scene.add(boatRoot);

const boatVisual = new THREE.Group();
boatRoot.add(boatVisual);

let boatLoaded = false;
new GLTFLoader().load('./models/boat.glb', (gltf) => {
  const model = gltf.scene;
  model.position.y = 0.16;
  model.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  boatVisual.add(model);

  // Dark weathered inner hull floor so river water never clips inside
  const innerFloor = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.04, 3.05),
    new THREE.MeshStandardMaterial({ color: 0x24160d, roughness: 0.88 })
  );
  innerFloor.position.set(0, 0.09, 0.18);
  innerFloor.receiveShadow = true;
  boatVisual.add(innerFloor);

  boatLoaded = true;
  loaderEl.classList.add('hidden');
});

// Fallback hide loader if slow
setTimeout(() => loaderEl.classList.add('hidden'), 3500);

// Water Wake / Ripple Particles behind stern
const WAKE_COUNT = 80;
const wakeGeo = new THREE.RingGeometry(0.18, 0.36, 12);
wakeGeo.rotateX(-Math.PI / 2);
const wakeMat = new THREE.MeshBasicMaterial({
  color: 0xe6faf5,
  transparent: true,
  opacity: 0.42,
  depthWrite: false,
});
const wakeInst = new THREE.InstancedMesh(wakeGeo, wakeMat, WAKE_COUNT);
wakeInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scene.add(wakeInst);

const wakeParticles = Array.from({ length: WAKE_COUNT }, () => ({
  x: 0,
  z: 0,
  age: 99,
  maxAge: 1.4,
  scale: 1,
}));
let wakeCursor = 0;
let wakeSpawnAcc = 0;
const wakeDummy = new THREE.Object3D();

// Controls (Keyboard + Touch)
const input = { left: false, right: false, fwd: false, rev: false };

function bindHoldButton(id, key) {
  const el = document.getElementById(id);
  const set = (val, e) => {
    if (e) e.preventDefault();
    input[key] = val;
    el.classList.toggle('active', val);
  };
  el.addEventListener('pointerdown', (e) => {
    el.setPointerCapture(e.pointerId);
    set(true, e);
  });
  el.addEventListener('pointerup', (e) => set(false, e));
  el.addEventListener('pointercancel', (e) => set(false, e));
}

bindHoldButton('btnLeft', 'left');
bindHoldButton('btnRight', 'right');
bindHoldButton('btnFwd', 'fwd');
bindHoldButton('btnRev', 'rev');

window.addEventListener('keydown', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') input.left = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') input.right = true;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') input.fwd = true;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') input.rev = true;
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') input.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') input.right = false;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') input.fwd = false;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') input.rev = false;
});

// 3D Falling Rain Streaks & Rain Ripple Rings (active in Tropical Rain mode)
const RAIN_COUNT = isMobile ? 450 : 800;
const rainPos = new Float32Array(RAIN_COUNT * 6);
const rainDrops = Array.from({ length: RAIN_COUNT }, () => ({
  x: (Math.random() - 0.5) * 34,
  y: Math.random() * 14,
  z: (Math.random() - 0.5) * 34,
  speed: 15 + Math.random() * 6,
}));
const rainGeo = new THREE.BufferGeometry();
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rainMat = new THREE.LineBasicMaterial({
  color: 0xcbe4e6,
  transparent: true,
  opacity: 0.36,
});
const rainLines = new THREE.LineSegments(rainGeo, rainMat);
rainLines.visible = false;
scene.add(rainLines);

const RIPPLE_COUNT = 45;
const rippleGeo = new THREE.RingGeometry(0.12, 0.24, 12);
rippleGeo.rotateX(-Math.PI / 2);
const rippleMat = new THREE.MeshBasicMaterial({
  color: 0xd8f0ec,
  transparent: true,
  opacity: 0.32,
  depthWrite: false,
});
const rippleInst = new THREE.InstancedMesh(rippleGeo, rippleMat, RIPPLE_COUNT);
rippleInst.visible = false;
scene.add(rippleInst);
const rainRipples = Array.from({ length: RIPPLE_COUNT }, () => ({
  x: 0,
  z: 0,
  age: Math.random() * 0.7,
  maxAge: 0.65,
}));

// Weather / Time-of-Day Moods (Morning Mist / Golden Sunset / Tropical Rain)
const WX_MOODS = [
  {
    label: 'WX: Morning',
    sunDir: new THREE.Vector3(0.45, 0.36, -0.82).normalize(),
    sunColor: 0xfff1d6,
    sunIntensity: 2.5,
    hemiSky: 0xcbe9f0,
    hemiGround: 0x264b22,
    hemiIntensity: 0.95,
    mist: 0xb6d2cb,
    zenith: 0x3a82ab,
    cloud: 0xf7faf8,
    sunGlow: 0xffe6b3,
    cloudCov: 0.48,
    sunVis: 1.0,
    fogDensity: 0.0115,
    bloom: 0.24,
    rain: false,
  },
  {
    label: 'WX: Sunset',
    sunDir: new THREE.Vector3(0.18, 0.14, -0.97).normalize(),
    sunColor: 0xff944d,
    sunIntensity: 2.8,
    hemiSky: 0xffb38a,
    hemiGround: 0x2b2418,
    hemiIntensity: 0.85,
    mist: 0xd99b82,
    zenith: 0x2f355c,
    cloud: 0xffbaa0,
    sunGlow: 0xff8c42,
    cloudCov: 0.56,
    sunVis: 1.25,
    fogDensity: 0.011,
    bloom: 0.32,
    rain: false,
  },
  {
    label: 'WX: Rain',
    sunDir: new THREE.Vector3(0.25, 0.65, -0.71).normalize(),
    sunColor: 0xb8cfd1,
    sunIntensity: 0.95,
    hemiSky: 0x7e9699,
    hemiGround: 0x1d331d,
    hemiIntensity: 0.8,
    mist: 0x748987,
    zenith: 0x394b4f,
    cloud: 0x5c6e70,
    sunGlow: 0x9eb5b5,
    cloudCov: 0.85,
    sunVis: 0.15,
    fogDensity: 0.0165,
    bloom: 0.16,
    rain: true,
  },
];
let wxMode = 0;

function applyWeatherMood(idx) {
  const m = WX_MOODS[idx];
  wxLabelEl.textContent = m.label;
  sunDir.copy(m.sunDir);
  sunLight.color.setHex(m.sunColor);
  sunLight.intensity = m.sunIntensity;
  hemiLight.color.setHex(m.hemiSky);
  hemiLight.groundColor.setHex(m.hemiGround);
  hemiLight.intensity = m.hemiIntensity;

  MIST_COLOR.setHex(m.mist);
  scene.background = MIST_COLOR;
  scene.fog.color.copy(MIST_COLOR);
  scene.fog.density = m.fogDensity;

  skyMat.uniforms.uSunDir.value.copy(sunDir);
  skyMat.uniforms.uHorizonColor.value.copy(MIST_COLOR);
  skyMat.uniforms.uZenithColor.value.setHex(m.zenith);
  skyMat.uniforms.uCloudColor.value.setHex(m.cloud);
  skyMat.uniforms.uSunColor.value.setHex(m.sunGlow);
  skyMat.uniforms.uCloudCov.value = m.cloudCov;
  skyMat.uniforms.uSunVis.value = m.sunVis;

  if (bloomPass) bloomPass.strength = m.bloom;
  rainLines.visible = m.rain;
  rippleInst.visible = m.rain;
}

btnWx.addEventListener('click', () => {
  wxMode = (wxMode + 1) % WX_MOODS.length;
  applyWeatherMood(wxMode);
});

// Procedural Web Audio
const audio = createRiverAudio();
btnSnd.addEventListener('click', () => {
  const on = audio.toggle();
  sndLabelEl.textContent = on ? 'SND: On' : 'SND: Off';
});

// Camera Modes: 0 = Chase, 1 = First-Person, 2 = Free Orbit
const CAM_MODES = ['Chase Cam', 'First-Person', 'Free Orbit'];
let camMode = 0;
const orbitControls = new OrbitControls(camera, canvas);
orbitControls.enableDamping = true;
orbitControls.enabled = false;
orbitControls.maxPolarAngle = Math.PI * 0.48;
orbitControls.minDistance = 3;
orbitControls.maxDistance = 35;

btnCam.addEventListener('click', () => {
  camMode = (camMode + 1) % CAM_MODES.length;
  camLabelEl.textContent = CAM_MODES[camMode];
  orbitControls.enabled = camMode === 2;
  if (camMode === 2) {
    orbitControls.target.copy(boatRoot.position).add(new THREE.Vector3(0, 0.6, 0));
  }
});

// Boat kinematics
let speed = 0; // m/s
let heading = 0; // radians, 0 faces -Z
let bankAngle = 0;
let distanceTraveled = 0;
let toastTimer = null;
const camTargetPos = new THREE.Vector3();
const camLookAtPos = new THREE.Vector3();

function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
}

const timer = new THREE.Timer();
let prevTime = 0;

function animate() {
  timer.update();
  const elapsed = timer.getElapsed();
  const dt = Math.min(0.05, Math.max(0.001, elapsed - prevTime));
  prevTime = elapsed;

  // Animate water, clouds & foliage wind (multi-directional layers driven by uTime)
  world.timeUniform.value = elapsed;
  skyMat.uniforms.uTime.value = elapsed;

  // Boat physics
  const accel = 7.5;
  const revAccel = 4.5;
  const maxFwd = 11.5; // ~41 km/h
  const maxRev = -3.8;

  if (input.fwd) speed += accel * dt;
  else if (input.rev) speed -= revAccel * dt;
  else speed *= Math.exp(-1.4 * dt);

  speed = THREE.MathUtils.clamp(speed, maxRev, maxFwd);

  const steerInput = (input.left ? 1 : 0) - (input.right ? 1 : 0);
  const turnFactor = THREE.MathUtils.clamp(Math.abs(speed) / 3.5, 0.28, 1.0);
  const turnDir = speed >= -0.2 ? 1 : -1;
  heading += steerInput * 1.45 * turnFactor * turnDir * dt;

  // Move along heading (-Z at heading 0)
  const vx = -Math.sin(heading) * speed;
  const vz = -Math.cos(heading) * speed;
  boatRoot.position.x += vx * dt;
  boatRoot.position.z += vz * dt;
  boatRoot.rotation.y = heading;

  // Smooth riverbank collision
  const z = THREE.MathUtils.clamp(boatRoot.position.z, -RIVER_HALF_LEN + 22, RIVER_HALF_LEN - 22);
  if (z !== boatRoot.position.z) {
    boatRoot.position.z = z;
    speed *= 0.5;
  }
  const cx = riverCenterX(boatRoot.position.z);
  const maxOff = riverHalfWidth(boatRoot.position.z) - 1.85;
  const dx = boatRoot.position.x - cx;
  if (Math.abs(dx) > maxOff) {
    boatRoot.position.x = cx + Math.sign(dx) * maxOff;
    speed *= 0.82;
  }

  // Gentle rock collisions
  for (const rc of world.rockColliders) {
    const rx = boatRoot.position.x - rc.x;
    const rz = boatRoot.position.z - rc.z;
    const minDist = rc.r + 1.05;
    const distSq = rx * rx + rz * rz;
    if (distSq < minDist * minDist && distSq > 0.0001) {
      const dist = Math.sqrt(distSq);
      const nx = rx / dist;
      const nz = rz / dist;
      boatRoot.position.x = rc.x + nx * minDist;
      boatRoot.position.z = rc.z + nz * minDist;
      speed *= 0.72;
    }
  }

  // Wave bobbing & turning bank
  const targetBank = -steerInput * 0.14 * Math.min(1, Math.abs(speed) / 6.0);
  bankAngle = THREE.MathUtils.lerp(bankAngle, targetBank, 1 - Math.exp(-7 * dt));
  const waveY = Math.sin(elapsed * 2.1 + boatRoot.position.z * 0.25) * 0.045;
  const wavePitch = Math.sin(elapsed * 1.7) * 0.025 + Math.max(0, speed) * 0.004;
  const waveRoll = Math.cos(elapsed * 1.9) * 0.028 + bankAngle;

  boatVisual.position.y = waveY;
  boatVisual.rotation.x = wavePitch;
  boatVisual.rotation.z = waveRoll;

  // Update V-shaped white foam wake behind stern + bow spray droplets
  wakeSpawnAcc += Math.abs(speed) * dt;
  if (wakeSpawnAcc > 0.18 && Math.abs(speed) > 0.7) {
    wakeSpawnAcc = 0;
    const sternDist = 2.2;
    const fwdX = -Math.sin(heading);
    const fwdZ = -Math.cos(heading);
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);

    for (const side of [-1, 1]) {
      const p = wakeParticles[wakeCursor];
      wakeCursor = (wakeCursor + 1) % WAKE_COUNT;
      p.x = boatRoot.position.x - fwdX * sternDist + rightX * side * 0.45;
      p.z = boatRoot.position.z - fwdZ * sternDist + rightZ * side * 0.45;
      p.vx = rightX * side * (0.65 + Math.abs(speed) * 0.08);
      p.vz = rightZ * side * (0.65 + Math.abs(speed) * 0.08);
      p.age = 0;
      p.scale = 0.42 + Math.abs(speed) * 0.045;
    }
  }

  for (let i = 0; i < WAKE_COUNT; i++) {
    const p = wakeParticles[i];
    if (p.age < p.maxAge) {
      p.age += dt;
      p.x += (p.vx || 0) * dt;
      p.z += (p.vz || 0) * dt;
      const t = p.age / p.maxAge;
      const s = p.scale * (1.0 + t * 2.4) * (1.0 - t * 0.35);
      wakeDummy.position.set(p.x, 0.04, p.z);
      wakeDummy.scale.set(s, 1, s);
    } else {
      wakeDummy.position.set(0, -20, 0);
      wakeDummy.scale.set(0.001, 0.001, 0.001);
    }
    wakeDummy.updateMatrix();
    wakeInst.setMatrixAt(i, wakeDummy.matrix);
  }
  wakeInst.instanceMatrix.needsUpdate = true;

  // Bow spray droplets when moving fast
  sprayAcc += Math.max(0, speed) * dt;
  if (sprayAcc > 0.25 && speed > 5.0) {
    sprayAcc = 0;
    const fwdX = -Math.sin(heading);
    const fwdZ = -Math.cos(heading);
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);
    for (const side of [-1, 1]) {
      const d = sprayDrops[sprayCursor];
      sprayCursor = (sprayCursor + 1) % SPRAY_COUNT;
      d.x = boatRoot.position.x + fwdX * 2.05 + rightX * side * 0.25;
      d.y = 0.16;
      d.z = boatRoot.position.z + fwdZ * 2.05 + rightZ * side * 0.25;
      d.vx = rightX * side * (1.2 + Math.random() * 0.8) + fwdX * speed * 0.3;
      d.vy = 1.6 + Math.random() * 1.1;
      d.vz = rightZ * side * (1.2 + Math.random() * 0.8) + fwdZ * speed * 0.3;
      d.age = 0;
    }
  }
  for (let i = 0; i < SPRAY_COUNT; i++) {
    const d = sprayDrops[i];
    if (d.age < d.maxAge) {
      d.age += dt;
      d.vy -= 7.5 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      wakeDummy.position.set(d.x, Math.max(0.02, d.y), d.z);
      wakeDummy.scale.setScalar(1.0 - d.age / d.maxAge);
    } else {
      wakeDummy.position.set(0, -20, 0);
      wakeDummy.scale.setScalar(0.001);
    }
    wakeDummy.updateMatrix();
    sprayInst.setMatrixAt(i, wakeDummy.matrix);
  }
  sprayInst.instanceMatrix.needsUpdate = true;

  // Update Rain streaks & water ripples when Tropical Rain is active
  const rainActive = WX_MOODS[wxMode].rain;
  if (rainActive) {
    const bx = boatRoot.position.x;
    const bz = boatRoot.position.z;
    const posAttr = rainGeo.attributes.position;
    for (let i = 0; i < RAIN_COUNT; i++) {
      const d = rainDrops[i];
      d.y -= d.speed * dt;
      if (d.y < 0) {
        d.y = 12 + Math.random() * 4;
        d.x = (Math.random() - 0.5) * 34;
        d.z = (Math.random() - 0.5) * 34;
      }
      const rx = bx + d.x;
      const rz = bz + d.z;
      const idx = i * 6;
      rainPos[idx] = rx;
      rainPos[idx + 1] = d.y;
      rainPos[idx + 2] = rz;
      rainPos[idx + 3] = rx - 0.08;
      rainPos[idx + 4] = d.y - 0.55;
      rainPos[idx + 5] = rz - 0.08;
    }
    posAttr.needsUpdate = true;

    for (let i = 0; i < RIPPLE_COUNT; i++) {
      const r = rainRipples[i];
      r.age += dt;
      if (r.age >= r.maxAge) {
        r.age = 0;
        r.x = bx + (Math.random() - 0.5) * 20;
        r.z = bz + (Math.random() - 0.5) * 24;
      }
      const s = 0.5 + (r.age / r.maxAge) * 2.5;
      wakeDummy.position.set(r.x, 0.045, r.z);
      wakeDummy.scale.set(s, 1, s);
      wakeDummy.updateMatrix();
      rippleInst.setMatrixAt(i, wakeDummy.matrix);
    }
    rippleInst.instanceMatrix.needsUpdate = true;
  }

  audio.update(Math.abs(speed), rainActive);
  world.updateLivingWorld(elapsed, wxMode !== 0);

  // Update HUD speed & distance
  distanceTraveled += Math.abs(speed) * dt;
  speedValEl.textContent = Math.round(Math.abs(speed) * 3.6).toString();
  distValEl.textContent = `${Math.floor(distanceTraveled)} m`;

  // Delivery Loop: pulse golden beacon, check arrival, update compass & mini-map
  const targetDock = world.dockTargets[activeDockIdx];
  if (targetDock) {
    const pulse = 1.0 + Math.sin(elapsed * 4.0) * 0.1;
    beaconRing.scale.setScalar(pulse);
    beaconBeam.material.opacity = 0.14 + Math.sin(elapsed * 3.0) * 0.05;

    const dxDock = targetDock.x - boatRoot.position.x;
    const dzDock = targetDock.z - boatRoot.position.z;
    const distToDock = Math.hypot(dxDock, dzDock);
    targetDistEl.textContent = `${Math.round(distToDock)} m`;

    // Compass arrow angle relative to boat heading (-Z at heading 0)
    const worldAngle = Math.atan2(-dxDock, -dzDock);
    const relAngle = worldAngle - heading;
    compassArrowEl.style.transform = `rotate(${-relAngle}rad)`;

    if (distToDock < 3.6 && Math.abs(speed) < 3.6) {
      score += 100;
      scoreValEl.textContent = `★ ${score}`;
      showToast(`Delivery Complete at ${targetDock.label}! +100`);
      audio.playDeliveryChime();
      activeDockIdx = (activeDockIdx + 1) % world.dockTargets.length;
      updateBeaconPosition();
    }
  }

  // Draw Minimalist 2D River Mini-Map
  const mw = minimapCanvas.width;
  const mh = minimapCanvas.height;
  minimapCtx.clearRect(0, 0, mw, mh);
  const mapX = (wx) => mw * 0.5 + wx * 1.15;
  const mapY = (wz) => ((wz + RIVER_HALF_LEN) / (RIVER_HALF_LEN * 2)) * mh;

  // River channel ribbon
  minimapCtx.strokeStyle = 'rgba(45, 212, 191, 0.45)';
  minimapCtx.lineWidth = 10;
  minimapCtx.lineCap = 'round';
  minimapCtx.beginPath();
  for (let wz = -RIVER_HALF_LEN; wz <= RIVER_HALF_LEN; wz += 12) {
    const px = mapX(riverCenterX(wz));
    const py = mapY(wz);
    if (wz === -RIVER_HALF_LEN) minimapCtx.moveTo(px, py);
    else minimapCtx.lineTo(px, py);
  }
  minimapCtx.stroke();

  // Bridges
  minimapCtx.strokeStyle = 'rgba(217, 179, 130, 0.85)';
  minimapCtx.lineWidth = 2.5;
  for (const br of world.bridgePositions) {
    const bx = mapX(br.x);
    const by = mapY(br.z);
    minimapCtx.beginPath();
    minimapCtx.moveTo(bx - 7, by);
    minimapCtx.lineTo(bx + 7, by);
    minimapCtx.stroke();
  }

  // Active Target Dock (pulsing gold dot)
  if (targetDock) {
    const tx = mapX(targetDock.x);
    const ty = mapY(targetDock.z);
    minimapCtx.fillStyle = '#fbbf24';
    minimapCtx.beginPath();
    minimapCtx.arc(tx, ty, 3.8 + Math.sin(elapsed * 5) * 1.0, 0, Math.PI * 2);
    minimapCtx.fill();
  }

  // Boat position & heading arrow
  const bmx = mapX(boatRoot.position.x);
  const bmy = mapY(boatRoot.position.z);
  minimapCtx.save();
  minimapCtx.translate(bmx, bmy);
  minimapCtx.rotate(-heading);
  minimapCtx.fillStyle = '#ffffff';
  minimapCtx.beginPath();
  minimapCtx.moveTo(0, -5);
  minimapCtx.lineTo(3.5, 4);
  minimapCtx.lineTo(-3.5, 4);
  minimapCtx.closePath();
  minimapCtx.fill();
  minimapCtx.restore();

  // Landmark pass toast notification
  for (const lm of world.landmarks) {
    const dz = Math.abs(boatRoot.position.z - lm.z);
    if (dz < 5.5 && !lm.triggered) {
      lm.triggered = true;
      showToast(`Passing ${lm.label}`);
    } else if (dz > 18.0 && lm.triggered) {
      lm.triggered = false;
    }
  }

  // Keep sky dome & sun shadow frustum centered on boat
  skyDome.position.copy(boatRoot.position);
  sunLight.position.copy(boatRoot.position).addScaledVector(sunDir, 45);
  sunLight.target.position.copy(boatRoot.position);
  sunLight.target.updateMatrixWorld();

  // Camera update
  if (camMode === 0) {
    // Cinematic eye-level Chase Cam looking forward down the misty river
    const backDist = 6.2;
    const height = 1.85;
    camTargetPos.set(
      boatRoot.position.x + Math.sin(heading) * backDist,
      height,
      boatRoot.position.z + Math.cos(heading) * backDist
    );
    camera.position.lerp(camTargetPos, 1 - Math.exp(-6.5 * dt));
    camLookAtPos.set(
      boatRoot.position.x - Math.sin(heading) * 15.0,
      1.65,
      boatRoot.position.z - Math.cos(heading) * 15.0
    );
    camera.lookAt(camLookAtPos);
  } else if (camMode === 1) {
    // First-Person sitting in boat
    camera.position.set(
      boatRoot.position.x + Math.sin(heading) * 0.45,
      1.15 + waveY,
      boatRoot.position.z + Math.cos(heading) * 0.45
    );
    camLookAtPos.set(
      boatRoot.position.x - Math.sin(heading) * 12.0,
      1.0 + wavePitch * 4.0,
      boatRoot.position.z - Math.cos(heading) * 12.0
    );
    camera.lookAt(camLookAtPos);
  } else {
    // Free Orbit
    orbitControls.update();
  }

  if (composer) {
    composer.render();
  } else {
    renderer.render(scene, camera);
  }
}

renderer.setAnimationLoop(animate);
