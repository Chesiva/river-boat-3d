import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  createReedTuftTexture,
  createFernTexture,
  createPalmFrondTexture,
  createCanopyLeafTexture,
  createBananaLeafTexture,
  createWaterNormalTexture,
  createBarkTextures,
  createForestFloorTextures,
} from './textures.js';

export const RIVER_HALF_LEN = 220;

export function riverCenterX(z) {
  return 15.0 * Math.sin(z * 0.018) + 6.0 * Math.sin(z * 0.043);
}

export function riverHalfWidth(z) {
  return 10.5 + 1.8 * Math.sin(z * 0.031);
}

export function terrainHeightAt(x, z) {
  const cx = riverCenterX(z);
  const hw = riverHalfWidth(z);
  const d = Math.abs(x - cx);

  if (d < hw * 0.72) {
    return -1.8;
  }
  if (d < hw) {
    const t = (d - hw * 0.72) / (hw * 0.28);
    return -1.8 + t * t * 1.8;
  }

  const bankDist = d - hw;
  const hillNoise =
    Math.sin(x * 0.08 + z * 0.06) * 1.4 +
    Math.cos(x * 0.14 - z * 0.11) * 0.8 +
    Math.sin(x * 0.27 + z * 0.22) * 0.35;

  // Smooth rise from shoreline into enclosing lush valley hills
  const slope = Math.min(18.0, Math.pow(bankDist, 0.82) * 0.58);
  return Math.max(0.02, slope + Math.max(0, hillNoise) * Math.min(1.0, bankDist * 0.15));
}

function seeded(i, k) {
  const v = Math.sin(i * 19.31 + k * 73.17) * 43758.5453;
  return v - Math.floor(v);
}

function makeCrossedCardGeo(width, height, yOffset = 0) {
  const g1 = new THREE.PlaneGeometry(width, height);
  g1.translate(0, height * 0.5 + yOffset, 0);
  const g2 = g1.clone();
  g2.rotateY(Math.PI * 0.5);
  const g3 = g1.clone();
  g3.rotateY(Math.PI * 0.25);
  return mergeGeometries([g1, g2, g3]);
}

function injectWindSway(mat, timeUniform, strength = 0.16, heightScale = 1.0) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>\nuniform float uTime;`
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       float swayPhase = instanceMatrix[3][0] * 0.35 + instanceMatrix[3][2] * 0.29;
       float swayAmt = clamp(position.y / ${heightScale.toFixed(2)}, 0.0, 1.0);
       transformed.x += sin(uTime * 1.9 + swayPhase) * ${strength.toFixed(3)} * swayAmt * swayAmt;
       transformed.z += cos(uTime * 1.4 + swayPhase * 1.3) * ${(strength * 0.7).toFixed(3)} * swayAmt * swayAmt;`
    );
  };
}

export function createRiverWorld(scene) {
  const timeUniform = { value: 0 };
  const rockColliders = [];

  // 1. Sculpted Lush Valley Terrain following winding river
  const nx = 100;
  const nz = 180;
  const halfSpanX = 68;
  const totalLenZ = RIVER_HALF_LEN * 2;
  const posArr = new Float32Array((nx + 1) * (nz + 1) * 3);
  const uvArr = new Float32Array((nx + 1) * (nz + 1) * 2);
  const colArr = new Float32Array((nx + 1) * (nz + 1) * 3);
  const indices = [];

  const cSilt = new THREE.Color(0x16221b);
  const cMud = new THREE.Color(0x232d1c);
  const cLoam = new THREE.Color(0x284b1d);
  const cHill = new THREE.Color(0x1f4719);
  const tmpC = new THREE.Color();

  let ptr = 0;
  for (let iz = 0; iz <= nz; iz++) {
    const z = -RIVER_HALF_LEN + (iz / nz) * totalLenZ;
    const cx = riverCenterX(z);
    for (let ix = 0; ix <= nx; ix++) {
      // Concentrate vertices near the shoreline for crisp bank sculpting
      const u = (ix / nx) * 2 - 1;
      const xOff = Math.sign(u) * Math.pow(Math.abs(u), 1.35) * halfSpanX;
      const x = cx + xOff;
      const y = terrainHeightAt(x, z);

      posArr[ptr * 3] = x;
      posArr[ptr * 3 + 1] = y;
      posArr[ptr * 3 + 2] = z;
      uvArr[ptr * 2] = ix / nx;
      uvArr[ptr * 2 + 1] = iz / nz;

      if (y < 0.05) {
        tmpC.copy(cSilt);
      } else if (y < 0.65) {
        tmpC.copy(cMud).lerp(cLoam, (y - 0.05) / 0.6);
      } else if (y < 2.6) {
        tmpC.copy(cLoam).lerp(cHill, (y - 0.65) / 1.95);
      } else {
        tmpC.copy(cHill);
      }
      colArr[ptr * 3] = tmpC.r;
      colArr[ptr * 3 + 1] = tmpC.g;
      colArr[ptr * 3 + 2] = tmpC.b;
      ptr++;
    }
  }

  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const a = iz * (nx + 1) + ix;
      const b = a + 1;
      const c = a + (nx + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const terrainGeo = new THREE.BufferGeometry();
  terrainGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  terrainGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  terrainGeo.setIndex(indices);
  terrainGeo.computeVertexNormals();

  const floorTex = createForestFloorTextures();
  const terrainMat = new THREE.MeshStandardMaterial({
    map: floorTex.map,
    normalMap: floorTex.normalMap,
    normalScale: new THREE.Vector2(0.9, 0.9),
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // 2. Reflective Animated River Water
  const wNx = 24;
  const wNz = 200;
  const waterGeo = new THREE.PlaneGeometry(34, totalLenZ, wNx, wNz);
  waterGeo.rotateX(-Math.PI / 2);
  const wPos = waterGeo.attributes.position;
  for (let i = 0; i < wPos.count; i++) {
    const z = wPos.getZ(i);
    wPos.setX(i, wPos.getX(i) + riverCenterX(z));
  }
  waterGeo.computeVertexNormals();

  const waterNorm = createWaterNormalTexture();
  waterNorm.repeat.set(1, 1);
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x0a4944,
    roughness: 0.16,
    metalness: 0.14,
    envMapIntensity: 1.25,
    normalMap: waterNorm,
    normalScale: new THREE.Vector2(0.38, 0.38),
  });

  waterMat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <common>',
      `#include <common>\nuniform float uTime;\nvarying vec2 vWaterWorldXZ;`
    );
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vWaterWorldXZ = position.xz;
       transformed.y += sin(transformed.x * 0.42 + uTime * 1.7) * 0.03 + cos(transformed.z * 0.33 - uTime * 1.3) * 0.03;`
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>\nuniform float uTime;\nvarying vec2 vWaterWorldXZ;`
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#ifdef USE_NORMALMAP_TANGENTSPACE
         vec2 wUv1 = vWaterWorldXZ * 0.11 + vec2(uTime * 0.021, uTime * 0.047);
         vec2 wUv2 = vec2(
           vWaterWorldXZ.x * 0.17 - vWaterWorldXZ.y * 0.09,
           vWaterWorldXZ.x * 0.09 + vWaterWorldXZ.y * 0.17
         ) + vec2(-uTime * 0.029, uTime * 0.031);
         vec3 mapN1 = texture2D( normalMap, wUv1 ).xyz * 2.0 - 1.0;
         vec3 mapN2 = texture2D( normalMap, wUv2 ).xyz * 2.0 - 1.0;
         vec3 mapN = normalize(vec3((mapN1.xy + mapN2.xy) * 0.55 * normalScale, 1.0));
         normal = normalize( tbn * mapN );
       #endif`
    );
  };

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.receiveShadow = true;
  scene.add(waterMesh);

  // 3. Dense Layered Foliage (Alpha-Cutout InstancedMeshes)
  const dummy = new THREE.Object3D();
  const tmpCol = new THREE.Color();

  // 3a. 1,650 Riverside Reeds & Grass Tufts
  const reedTex = createReedTuftTexture();
  const reedMat = new THREE.MeshStandardMaterial({
    map: reedTex,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.78,
  });
  injectWindSway(reedMat, timeUniform, 0.18, 1.3);

  const reedGeo = makeCrossedCardGeo(1.15, 1.25);
  const REED_COUNT = 1650;
  const reedInst = new THREE.InstancedMesh(reedGeo, reedMat, REED_COUNT);
  for (let i = 0; i < REED_COUNT; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = -RIVER_HALF_LEN + 8 + seeded(i, 1) * (totalLenZ - 16);
    const cx = riverCenterX(z);
    const hw = riverHalfWidth(z);
    const x = cx + side * (hw - 0.35 + seeded(i, 2) * 3.2);
    const y = Math.max(-0.08, terrainHeightAt(x, z) - 0.05);

    dummy.position.set(x, y, z);
    dummy.rotation.set((seeded(i, 3) - 0.5) * 0.12, seeded(i, 4) * Math.PI * 2, (seeded(i, 5) - 0.5) * 0.12);
    const sc = 0.7 + seeded(i, 6) * 0.85;
    dummy.scale.set(sc, sc * (0.85 + seeded(i, 7) * 0.4), sc);
    dummy.updateMatrix();
    reedInst.setMatrixAt(i, dummy.matrix);
    reedInst.setColorAt(i, tmpCol.setHSL(0.24 + seeded(i, 8) * 0.06, 0.45, 0.72 + seeded(i, 9) * 0.28));
  }
  reedInst.instanceColor.needsUpdate = true;
  scene.add(reedInst);

  // 3b. 1,400 Lush Ferns scattered from banks higher up the slopes
  const fernTex = createFernTexture();
  const fernMat = new THREE.MeshStandardMaterial({
    map: fernTex,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.75,
  });
  injectWindSway(fernMat, timeUniform, 0.14, 1.1);

  const fernGeo = makeCrossedCardGeo(1.45, 1.15);
  const FERN_COUNT = 1400;
  const fernInst = new THREE.InstancedMesh(fernGeo, fernMat, FERN_COUNT);
  for (let i = 0; i < FERN_COUNT; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = -RIVER_HALF_LEN + 8 + seeded(i, 11) * (totalLenZ - 16);
    const cx = riverCenterX(z);
    const hw = riverHalfWidth(z);
    const x = cx + side * (hw + 0.6 + Math.pow(seeded(i, 12), 1.15) * 26.0);
    const y = terrainHeightAt(x, z) - 0.08;

    dummy.position.set(x, y, z);
    dummy.rotation.set(0, seeded(i, 13) * Math.PI * 2, 0);
    const sc = 0.8 + seeded(i, 14) * 0.95;
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    fernInst.setMatrixAt(i, dummy.matrix);
    fernInst.setColorAt(i, tmpCol.setHSL(0.26 + seeded(i, 15) * 0.05, 0.48, 0.62 + seeded(i, 16) * 0.28));
  }
  fernInst.instanceColor.needsUpdate = true;
  scene.add(fernInst);

  // 3c. 160 Banana Plants along lower banks
  const banTex = createBananaLeafTexture();
  const banMat = new THREE.MeshStandardMaterial({
    map: banTex,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.62,
  });
  injectWindSway(banMat, timeUniform, 0.12, 2.5);

  const banParts = [];
  for (let l = 0; l < 6; l++) {
    const lg = new THREE.PlaneGeometry(0.95, 2.1, 1, 3);
    lg.translate(0, 1.05, 0);
    const pos = lg.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const py = pos.getY(k);
      pos.setZ(k, -Math.pow(py / 2.1, 1.8) * 0.65);
    }
    lg.computeVertexNormals();
    lg.rotateX(-0.55 - (l % 2) * 0.22);
    lg.rotateY((l / 6) * Math.PI * 2);
    lg.translate(0, 0.5, 0);
    banParts.push(lg);
  }
  const banGeo = mergeGeometries(banParts);
  const BAN_COUNT = 160;
  const banInst = new THREE.InstancedMesh(banGeo, banMat, BAN_COUNT);
  for (let i = 0; i < BAN_COUNT; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = -RIVER_HALF_LEN + 12 + seeded(i, 21) * (totalLenZ - 24);
    const cx = riverCenterX(z);
    const hw = riverHalfWidth(z);
    const x = cx + side * (hw + 1.4 + seeded(i, 22) * 5.0);
    const y = terrainHeightAt(x, z) - 0.08;

    dummy.position.set(x, y, z);
    dummy.rotation.set(0, seeded(i, 23) * Math.PI * 2, 0);
    dummy.scale.setScalar(0.8 + seeded(i, 24) * 0.55);
    dummy.updateMatrix();
    banInst.setMatrixAt(i, dummy.matrix);
    banInst.setColorAt(i, tmpCol.setHSL(0.24 + seeded(i, 25) * 0.04, 0.45, 0.72 + seeded(i, 26) * 0.24));
  }
  banInst.instanceColor.needsUpdate = true;
  scene.add(banInst);

  // 3d. 220 Arched Coconut Palms lining the riverbanks
  const palmTex = createPalmFrondTexture();
  const palmLeafMat = new THREE.MeshStandardMaterial({
    map: palmTex,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.68,
  });
  injectWindSway(palmLeafMat, timeUniform, 0.22, 10.5);

  const barkTex = createBarkTextures();
  const trunkMat = new THREE.MeshStandardMaterial({
    map: barkTex.map,
    normalMap: barkTex.normalMap,
    normalScale: new THREE.Vector2(1.2, 1.2),
    roughness: 0.94,
  });
  // Curved palm trunk
  const trunkSegs = 6;
  const trunkGeo = new THREE.CylinderGeometry(0.11, 0.22, 9.5, 7, trunkSegs);
  trunkGeo.translate(0, 4.75, 0);
  const tPos = trunkGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const py = tPos.getY(i);
    tPos.setX(i, tPos.getX(i) + Math.pow(py / 9.5, 1.7) * 1.6);
  }
  trunkGeo.computeVertexNormals();

  // 9-frond arched crown
  const frondGeos = [];
  for (let f = 0; f < 9; f++) {
    const fg = new THREE.PlaneGeometry(3.4, 1.5, 5, 1);
    fg.translate(1.7, 0, 0);
    const fp = fg.attributes.position;
    for (let k = 0; k < fp.count; k++) {
      const px = fp.getX(k);
      fp.setY(k, fp.getY(k) - Math.pow(px / 3.4, 1.8) * 1.15);
    }
    fg.computeVertexNormals();
    fg.rotateZ(0.28 - (f % 3) * 0.16);
    fg.rotateY((f / 9) * Math.PI * 2);
    fg.translate(1.6, 9.4, 0);
    frondGeos.push(fg);
  }
  const crownGeo = mergeGeometries(frondGeos);

  const PALM_COUNT = 220;
  const palmTrunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, PALM_COUNT);
  const palmCrownInst = new THREE.InstancedMesh(crownGeo, palmLeafMat, PALM_COUNT);
  palmTrunkInst.castShadow = true;

  for (let i = 0; i < PALM_COUNT; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = -RIVER_HALF_LEN + 10 + seeded(i, 31) * (totalLenZ - 20);
    const cx = riverCenterX(z);
    const hw = riverHalfWidth(z);
    const x = cx + side * (hw + 1.8 + seeded(i, 32) * 12.0);
    const y = terrainHeightAt(x, z) - 0.15;

    // Lean slightly toward the river!
    const leanAngle = side > 0 ? Math.PI + (seeded(i, 33) - 0.5) * 0.7 : (seeded(i, 33) - 0.5) * 0.7;
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, leanAngle, 0);
    dummy.scale.setScalar(0.75 + seeded(i, 34) * 0.5);
    dummy.updateMatrix();
    palmTrunkInst.setMatrixAt(i, dummy.matrix);
    palmCrownInst.setMatrixAt(i, dummy.matrix);
    palmCrownInst.setColorAt(i, tmpCol.setHSL(0.23 + seeded(i, 35) * 0.05, 0.42, 0.68 + seeded(i, 36) * 0.25));
  }
  palmCrownInst.instanceColor.needsUpdate = true;
  scene.add(palmTrunkInst, palmCrownInst);

  // 3e. 380 Dense Tropical Forest Canopy Trees covering the valley hills
  const canopyTex = createCanopyLeafTexture();
  const canopyMat = new THREE.MeshStandardMaterial({
    map: canopyTex,
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    roughness: 0.82,
  });
  injectWindSway(canopyMat, timeUniform, 0.09, 10.0);

  const treeTrunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 6.5, 6);
  treeTrunkGeo.translate(0, 3.25, 0);

  // Multi-layered crossed bough cards for lush, non-blocky volumetric canopy
  const boughParts = [];
  const offsets = [
    [0, 6.8, 0, 5.4],
    [-1.4, 5.8, 0.9, 4.2],
    [1.4, 6.0, -0.8, 4.3],
    [0.2, 7.8, -0.4, 4.0],
  ];
  for (const [ox, oy, oz, sz] of offsets) {
    const c1 = new THREE.PlaneGeometry(sz, sz);
    c1.translate(ox, oy, oz);
    const c2 = new THREE.PlaneGeometry(sz, sz);
    c2.rotateY(Math.PI * 0.5);
    c2.translate(ox, oy, oz);
    const c3 = new THREE.PlaneGeometry(sz, sz);
    c3.rotateX(Math.PI * 0.35);
    c3.translate(ox, oy, oz);
    boughParts.push(c1, c2, c3);
  }
  const treeCanopyGeo = mergeGeometries(boughParts);

  const TREE_COUNT = 380;
  const treeTrunkInst = new THREE.InstancedMesh(treeTrunkGeo, trunkMat, TREE_COUNT);
  const treeCanopyInst = new THREE.InstancedMesh(treeCanopyGeo, canopyMat, TREE_COUNT);
  treeTrunkInst.castShadow = true;
  treeCanopyInst.castShadow = true;

  for (let i = 0; i < TREE_COUNT; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = -RIVER_HALF_LEN + 6 + seeded(i, 41) * (totalLenZ - 12);
    const cx = riverCenterX(z);
    const hw = riverHalfWidth(z);
    const x = cx + side * (hw + 6.5 + seeded(i, 42) * 44.0);
    const y = terrainHeightAt(x, z) - 0.25;

    dummy.position.set(x, y, z);
    dummy.rotation.set(0, seeded(i, 43) * Math.PI * 2, 0);
    const sc = 0.8 + seeded(i, 44) * 0.85;
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    treeTrunkInst.setMatrixAt(i, dummy.matrix);
    treeCanopyInst.setMatrixAt(i, dummy.matrix);
    treeCanopyInst.setColorAt(i, tmpCol.setHSL(0.24 + seeded(i, 45) * 0.08, 0.44, 0.58 + seeded(i, 46) * 0.34));
  }
  treeCanopyInst.instanceColor.needsUpdate = true;
  scene.add(treeTrunkInst, treeCanopyInst);

  // 3f. 700 Dense Low Forest Bushes covering mid & upper slopes
  const bushGeo = makeCrossedCardGeo(2.8, 2.2, -0.15);
  const BUSH_COUNT = 700;
  const bushInst = new THREE.InstancedMesh(bushGeo, canopyMat, BUSH_COUNT);
  for (let i = 0; i < BUSH_COUNT; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const z = -RIVER_HALF_LEN + 6 + seeded(i, 61) * (totalLenZ - 12);
    const cx = riverCenterX(z);
    const hw = riverHalfWidth(z);
    const x = cx + side * (hw + 2.2 + seeded(i, 62) * 30.0);
    const y = terrainHeightAt(x, z) - 0.15;

    dummy.position.set(x, y, z);
    dummy.rotation.set(0, seeded(i, 63) * Math.PI * 2, 0);
    const sc = 0.75 + seeded(i, 64) * 0.95;
    dummy.scale.set(sc, sc * 0.85, sc);
    dummy.updateMatrix();
    bushInst.setMatrixAt(i, dummy.matrix);
    bushInst.setColorAt(i, tmpCol.setHSL(0.25 + seeded(i, 65) * 0.07, 0.46, 0.55 + seeded(i, 66) * 0.3));
  }
  bushInst.instanceColor.needsUpdate = true;
  scene.add(bushInst);

  // 4. Mossy Riverbank Boulders (public/models/river_rock.glb as InstancedMesh)
  new GLTFLoader().load('./models/river_rock.glb', (gltf) => {
    let rockGeo = null;
    let rockMat = null;
    gltf.scene.traverse((child) => {
      if (child.isMesh && !rockGeo) {
        rockGeo = child.geometry;
        rockMat = child.material;
      }
    });
    if (!rockGeo || !rockMat) return;

    const ROCK_COUNT = 90;
    const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, ROCK_COUNT);
    rockInst.castShadow = true;
    rockInst.receiveShadow = true;

    for (let i = 0; i < ROCK_COUNT; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const z = -RIVER_HALF_LEN + 10 + seeded(i, 51) * (totalLenZ - 20);
      const cx = riverCenterX(z);
      const hw = riverHalfWidth(z);
      const x = cx + side * (hw - 0.55 + seeded(i, 52) * 2.2);
      const sc = 0.55 + seeded(i, 53) * 0.9;
      // Partially submerged along the water edge
      const y = -0.22 + seeded(i, 54) * 0.25;

      dummy.position.set(x, y, z);
      dummy.rotation.set((seeded(i, 55) - 0.5) * 0.2, seeded(i, 56) * Math.PI * 2, (seeded(i, 57) - 0.5) * 0.2);
      dummy.scale.set(sc, sc * (0.75 + seeded(i, 58) * 0.4), sc);
      dummy.updateMatrix();
      rockInst.setMatrixAt(i, dummy.matrix);

      rockColliders.push({ x, z, r: 1.05 * sc });
    }
    scene.add(rockInst);
  });

  return {
    timeUniform,
    waterNorm,
    rockColliders,
  };
}
