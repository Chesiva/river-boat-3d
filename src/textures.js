import * as THREE from 'three';

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

export function createReedTuftTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  const blades = 15;
  for (let i = 0; i < blades; i++) {
    const t = i / (blades - 1);
    const bx = 56 + t * 144 + Math.sin(i * 3.1) * 8;
    const tipX = bx + (t - 0.5) * 95 + Math.cos(i * 2.3) * 18;
    const tipY = 18 + (Math.abs(t - 0.5) * 55) + (i % 3) * 14;
    const width = 9 + (i % 3) * 2.5;

    const grad = ctx.createLinearGradient(bx, 256, tipX, tipY);
    grad.addColorStop(0.0, '#1e3f18');
    grad.addColorStop(0.55, '#3b7324');
    grad.addColorStop(1.0, '#6aa838');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(bx - width * 0.5, 256);
    ctx.quadraticCurveTo(bx + (tipX - bx) * 0.35 - width * 0.25, 140, tipX, tipY);
    ctx.quadraticCurveTo(bx + (tipX - bx) * 0.35 + width * 0.35, 140, bx + width * 0.5, 256);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createFernTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Central stem
  ctx.strokeStyle = '#335d1e';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(128, 254);
  ctx.quadraticCurveTo(132, 130, 128, 18);
  ctx.stroke();

  // Pinnae leaflets
  const pairs = 14;
  for (let i = 0; i < pairs; i++) {
    const f = i / (pairs - 1);
    const y = 232 - f * 202;
    const span = Math.sin(Math.pow(1 - f * 0.85, 0.75) * Math.PI * 0.78) * 92 + 12;
    const leafW = 11 * (1 - f * 0.45);

    for (const side of [-1, 1]) {
      const grad = ctx.createLinearGradient(128, y, 128 + side * span, y - 16);
      grad.addColorStop(0, '#275219');
      grad.addColorStop(0.7, '#46822a');
      grad.addColorStop(1, '#6ba63b');
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(128, y);
      ctx.quadraticCurveTo(128 + side * span * 0.55, y - leafW, 128 + side * span, y - 14);
      ctx.quadraticCurveTo(128 + side * span * 0.5, y + leafW * 0.65, 128, y + 3);
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createPalmFrondTexture() {
  const c = makeCanvas(512, 256);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 512, 256);

  // Central arched rachis along X (0 -> 512)
  ctx.strokeStyle = '#4e6b27';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(6, 128);
  ctx.quadraticCurveTo(256, 118, 504, 128);
  ctx.stroke();

  const leaflets = 34;
  for (let i = 1; i < leaflets; i++) {
    const t = i / leaflets;
    const x = 18 + t * 476;
    const y = 128 - Math.sin(t * Math.PI) * 6;
    const len = Math.sin(t * Math.PI * 0.92) * 108 + 18;
    const tilt = 36 + t * 28;

    for (const side of [-1, 1]) {
      const grad = ctx.createLinearGradient(x, y, x + tilt, y + side * len);
      grad.addColorStop(0, '#2a5a1a');
      grad.addColorStop(0.65, '#468728');
      grad.addColorStop(1, '#68a334');
      ctx.fillStyle = grad;

      ctx.beginPath();
      ctx.moveTo(x - 3, y);
      ctx.quadraticCurveTo(x + tilt * 0.45 + 6, y + side * len * 0.55, x + tilt, y + side * len);
      ctx.quadraticCurveTo(x + tilt * 0.35 - 4, y + side * len * 0.5, x + 4, y);
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createCanopyLeafTexture() {
  const c = makeCanvas(256, 256);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 256);

  // Dense cluster of overlapping tropical leaves
  const count = 44;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.sin(i * 4.7) * 0.35;
    const r = 18 + ((i * 37) % 72);
    const cx = 128 + Math.cos(a) * r;
    const cy = 128 + Math.sin(a) * r;
    const len = 36 + (i % 4) * 9;
    const wid = 16 + (i % 3) * 4;
    const rot = a + Math.sin(i * 1.9) * 0.6;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);

    const shade = 0.75 + (i % 5) * 0.08;
    const g = Math.min(255, Math.round(118 * shade));
    const rCol = Math.min(255, Math.round(44 * shade));
    const bCol = Math.min(255, Math.round(28 * shade));
    ctx.fillStyle = `rgb(${rCol},${g},${bCol})`;

    ctx.beginPath();
    ctx.moveTo(-len * 0.5, 0);
    ctx.quadraticCurveTo(0, -wid, len * 0.5, 0);
    ctx.quadraticCurveTo(0, wid, -len * 0.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createBananaLeafTexture() {
  const c = makeCanvas(256, 512);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 256, 512);

  const grad = ctx.createLinearGradient(0, 512, 256, 0);
  grad.addColorStop(0, '#2e681c');
  grad.addColorStop(0.5, '#4c942a');
  grad.addColorStop(1, '#71b23a');
  ctx.fillStyle = grad;

  ctx.beginPath();
  ctx.moveTo(128, 505);
  ctx.bezierCurveTo(32, 420, 24, 150, 128, 12);
  ctx.bezierCurveTo(232, 150, 224, 420, 128, 505);
  ctx.closePath();
  ctx.fill();

  // Midrib
  ctx.strokeStyle = '#75a63e';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(128, 508);
  ctx.lineTo(128, 18);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function createWaterNormalTexture() {
  const size = 256;
  const c = makeCanvas(size, size);
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  const d = img.data;

  // Periodic multi-wave height field -> finite-difference normal map
  const h = new Float32Array(size * size);
  const tau = Math.PI * 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * tau;
      const v = (y / size) * tau;
      const val =
        Math.sin(u * 2 + v * 3) * 0.35 +
        Math.cos(u * 5 - v * 2) * 0.25 +
        Math.sin(u * 7 + v * 6) * 0.16 +
        Math.cos(u * 11 - v * 9) * 0.10 +
        Math.sin(u * 15 + v * 13) * 0.06;
      h[y * size + x] = val;
    }
  }

  const strength = 2.6;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (h[y * size + xp] - h[y * size + xm]) * strength;
      const dy = (h[yp * size + x] - h[ym * size + x]) * strength;
      const len = Math.hypot(dx, dy, 1.0);
      const nx = (-dx / len) * 0.5 + 0.5;
      const ny = (-dy / len) * 0.5 + 0.5;
      const nz = (1.0 / len) * 0.5 + 0.5;
      const idx = (y * size + x) * 4;
      d[idx] = Math.round(nx * 255);
      d[idx + 1] = Math.round(ny * 255);
      d[idx + 2] = Math.round(nz * 255);
      d[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 64);
  return tex;
}

export function createBarkTextures() {
  const size = 256;
  const cDiff = makeCanvas(size, size);
  const ctxD = cDiff.getContext('2d');
  const cNorm = makeCanvas(size, size);
  const ctxN = cNorm.getContext('2d');

  const imgD = ctxD.createImageData(size, size);
  const imgN = ctxN.createImageData(size, size);
  const h = new Float32Array(size * size);
  const tau = Math.PI * 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * tau;
      const v = (y / size) * tau;
      // Vertical bark furrows + fine grain + subtle moss blotches
      const ridge =
        Math.sin(u * 10 + Math.sin(v * 2) * 1.4) * 0.45 +
        Math.sin(u * 23 + Math.cos(v * 5) * 0.9) * 0.25 +
        Math.cos(u * 41 + v * 11) * 0.12;
      const moss = Math.sin(u * 3 + v * 4) * Math.cos(u * 2 - v * 3);
      h[y * size + x] = ridge;

      const idx = (y * size + x) * 4;
      const shade = 0.55 + ridge * 0.35;
      let r = 82 * shade;
      let g = 60 * shade;
      let b = 42 * shade;
      if (moss > 0.35) {
        const mAmt = (moss - 0.35) * 1.1;
        r = r * (1 - mAmt) + 46 * mAmt;
        g = g * (1 - mAmt) + 84 * mAmt;
        b = b * (1 - mAmt) + 34 * mAmt;
      }
      imgD.data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      imgD.data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      imgD.data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      imgD.data[idx + 3] = 255;
    }
  }
  ctxD.putImageData(imgD, 0, 0);

  const strength = 3.2;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (h[y * size + xp] - h[y * size + xm]) * strength;
      const dy = (h[yp * size + x] - h[ym * size + x]) * strength;
      const len = Math.hypot(dx, dy, 1.0);
      const idx = (y * size + x) * 4;
      imgN.data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      imgN.data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      imgN.data[idx + 2] = Math.round(((1.0 / len) * 0.5 + 0.5) * 255);
      imgN.data[idx + 3] = 255;
    }
  }
  ctxN.putImageData(imgN, 0, 0);

  const map = new THREE.CanvasTexture(cDiff);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 5);

  const normalMap = new THREE.CanvasTexture(cNorm);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(2, 5);

  return { map, normalMap };
}

export function createForestFloorTextures() {
  const size = 256;
  const cDiff = makeCanvas(size, size);
  const ctxD = cDiff.getContext('2d');
  const cNorm = makeCanvas(size, size);
  const ctxN = cNorm.getContext('2d');

  const imgD = ctxD.createImageData(size, size);
  const imgN = ctxN.createImageData(size, size);
  const h = new Float32Array(size * size);
  const tau = Math.PI * 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x / size) * tau;
      const v = (y / size) * tau;
      const n =
        Math.sin(u * 4 + v * 3) * 0.35 +
        Math.cos(u * 9 - v * 7) * 0.25 +
        Math.sin(u * 17 + v * 15) * 0.18 +
        Math.cos(u * 29 - v * 23) * 0.12;
      h[y * size + x] = n;

      const idx = (y * size + x) * 4;
      const vTone = 0.78 + n * 0.28;
      // Neutral-warm mossy/leaf-litter multiplier so vertex colors drive the macro biome gradient
      imgD.data[idx] = Math.max(0, Math.min(255, Math.round(205 * vTone)));
      imgD.data[idx + 1] = Math.max(0, Math.min(255, Math.round(220 * vTone)));
      imgD.data[idx + 2] = Math.max(0, Math.min(255, Math.round(185 * vTone)));
      imgD.data[idx + 3] = 255;
    }
  }
  ctxD.putImageData(imgD, 0, 0);

  const strength = 2.4;
  for (let y = 0; y < size; y++) {
    const ym = (y - 1 + size) % size;
    const yp = (y + 1) % size;
    for (let x = 0; x < size; x++) {
      const xm = (x - 1 + size) % size;
      const xp = (x + 1) % size;
      const dx = (h[y * size + xp] - h[y * size + xm]) * strength;
      const dy = (h[yp * size + x] - h[ym * size + x]) * strength;
      const len = Math.hypot(dx, dy, 1.0);
      const idx = (y * size + x) * 4;
      imgN.data[idx] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      imgN.data[idx + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      imgN.data[idx + 2] = Math.round(((1.0 / len) * 0.5 + 0.5) * 255);
      imgN.data[idx + 3] = 255;
    }
  }
  ctxN.putImageData(imgN, 0, 0);

  const map = new THREE.CanvasTexture(cDiff);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(28, 80);

  const normalMap = new THREE.CanvasTexture(cNorm);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(28, 80);

  return { map, normalMap };
}

export function createLotusPadTexture() {
  const c = makeCanvas(128, 128);
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 128, 128);

  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 58);
  grad.addColorStop(0, '#4f8c2f');
  grad.addColorStop(0.7, '#2f6b22');
  grad.addColorStop(1, '#1f4a16');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(64, 64);
  // Classic notched lily pad circle
  ctx.arc(64, 64, 56, 0.22, Math.PI * 2 - 0.22);
  ctx.closePath();
  ctx.fill();

  // Subtle radial veins
  ctx.strokeStyle = 'rgba(130, 195, 85, 0.35)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 12; i++) {
    const a = 0.4 + (i / 11) * (Math.PI * 2 - 0.8);
    ctx.beginPath();
    ctx.moveTo(64, 64);
    ctx.lineTo(64 + Math.cos(a) * 52, 64 + Math.sin(a) * 52);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGlowSpriteTexture() {
  const c = makeCanvas(64, 64);
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0.0, 'rgba(255, 240, 170, 1.0)');
  grad.addColorStop(0.35, 'rgba(255, 195, 80, 0.65)');
  grad.addColorStop(1.0, 'rgba(255, 160, 40, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
