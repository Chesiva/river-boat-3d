import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  createRiverWorld,
  riverCenterX,
  riverHalfWidth,
  RIVER_HALF_LEN,
} from './world.js';

const canvas = document.querySelector('#c');
const speedValEl = document.querySelector('#speedVal');
const btnCam = document.querySelector('#btnCam');
const camLabelEl = document.querySelector('#camLabel');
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

function syncSize() {
  const w = canvas.clientWidth || window.innerWidth;
  const h = canvas.clientHeight || window.innerHeight;
  if (w > 0 && h > 0) {
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
}
syncSize();
window.addEventListener('resize', syncSize);

// Environment map for realistic water & boat reflections
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.72;
pmrem.dispose();

// Misty Tropical Sky Dome
const sunDir = new THREE.Vector3(0.48, 0.36, -0.79).normalize();
const skyGeo = new THREE.SphereGeometry(210, 24, 16);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  depthWrite: false,
  fog: false,
  uniforms: {
    uSunDir: { value: sunDir },
    uMistColor: { value: MIST_COLOR },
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
    uniform vec3 uSunDir;
    uniform vec3 uMistColor;
    varying vec3 vWorldDir;
    void main() {
      float h = clamp(vWorldDir.y, 0.0, 1.0);
      vec3 zenith = vec3(0.24, 0.54, 0.72);
      vec3 horizon = uMistColor;
      vec3 col = mix(horizon, zenith, pow(h, 0.55));
      float sunAmt = max(dot(normalize(vWorldDir), uSunDir), 0.0);
      col += vec3(1.0, 0.88, 0.65) * pow(sunAmt, 24.0) * 0.45;
      col += vec3(1.0, 0.96, 0.88) * pow(sunAmt, 220.0) * 1.2;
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

// Boat State & Physics
const boatRoot = new THREE.Group();
boatRoot.position.set(riverCenterX(0), 0, 0);
scene.add(boatRoot);

const boatVisual = new THREE.Group();
boatRoot.add(boatVisual);

let boatLoaded = false;
new GLTFLoader().load('./models/boat.glb', (gltf) => {
  const model = gltf.scene;
  model.position.y = 0.14;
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
  innerFloor.position.set(0, 0.08, 0.18);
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
const camTargetPos = new THREE.Vector3();
const camLookAtPos = new THREE.Vector3();

const timer = new THREE.Timer();
let prevTime = 0;

function animate() {
  timer.update();
  const elapsed = timer.getElapsed();
  const dt = Math.min(0.05, Math.max(0.001, elapsed - prevTime));
  prevTime = elapsed;

  // Animate water & foliage wind (multi-directional layers driven by uTime)
  world.timeUniform.value = elapsed;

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

  // Update wake particles behind stern
  wakeSpawnAcc += Math.abs(speed) * dt;
  if (wakeSpawnAcc > 0.28 && Math.abs(speed) > 0.8) {
    wakeSpawnAcc = 0;
    const p = wakeParticles[wakeCursor];
    wakeCursor = (wakeCursor + 1) % WAKE_COUNT;
    const sternDist = 2.25;
    p.x = boatRoot.position.x + Math.sin(heading) * sternDist + (Math.random() - 0.5) * 0.35;
    p.z = boatRoot.position.z + Math.cos(heading) * sternDist + (Math.random() - 0.5) * 0.35;
    p.age = 0;
    p.scale = 0.5 + Math.abs(speed) * 0.06;
  }

  for (let i = 0; i < WAKE_COUNT; i++) {
    const p = wakeParticles[i];
    if (p.age < p.maxAge) {
      p.age += dt;
      const t = p.age / p.maxAge;
      const s = p.scale * (1.0 + t * 2.6) * (1.0 - t * 0.35);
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

  // Update HUD speed
  speedValEl.textContent = Math.round(Math.abs(speed) * 3.6).toString();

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

  renderer.render(scene, camera);
}

renderer.setAnimationLoop(animate);
