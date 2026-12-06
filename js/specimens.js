// Procedural 3D specimens that live inside each glass capsule.
// Every builder returns a THREE.Group roughly fitting inside a unit sphere (radius ~0.85),
// centred on the origin, so it can be scaled into a capsule of any size.
import * as THREE from 'three';

/* ------------------------------------------------------------------ helpers */

const rand = mulberry32(7);
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tube with a variable (and optionally elliptical) cross-section along a curve.
// radiusFn(t) -> radius, shapeFn(t, angle) -> [scaleNormal, scaleBinormal]
function variableTube(curve, { segments = 120, radial = 24, radiusFn, squash = [1, 1], colorFn, upHint } = {}) {
  const frames = curve.computeFrenetFrames(segments, false);
  if (upHint) {
    // Re-orient frames so the binormal tracks a fixed up vector (avoids twisting).
    for (let i = 0; i <= segments; i++) {
      const T = frames.tangents[i];
      const N = new THREE.Vector3().crossVectors(upHint, T).normalize();
      if (N.lengthSq() < 1e-6) continue;
      const B = new THREE.Vector3().crossVectors(T, N).normalize();
      frames.normals[i].copy(N); frames.binormals[i].copy(B);
    }
  }
  const pos = [], nor = [], col = [], uv = [], idx = [];
  const P = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, P);
    const r = radiusFn(t);
    const N = frames.normals[i], B = frames.binormals[i];
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const cs = Math.cos(a), sn = Math.sin(a);
      const sx = typeof squash === 'function' ? squash(t)[0] : squash[0];
      const sy = typeof squash === 'function' ? squash(t)[1] : squash[1];
      n.set(0, 0, 0).addScaledVector(N, cs * sx).addScaledVector(B, sn * sy);
      const v = P.clone().addScaledVector(n, r);
      pos.push(v.x, v.y, v.z);
      const nn = new THREE.Vector3().addScaledVector(N, cs / sx).addScaledVector(B, sn / sy).normalize();
      nor.push(nn.x, nn.y, nn.z);
      uv.push(t, j / radial);
      if (colorFn) { colorFn(t, a, v, c); col.push(c.r, c.g, c.b); }
    }
  }
  for (let i = 0; i < segments; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * (radial + 1) + j, b = a + radial + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);   // counter-clockwise seen from outside (front faces face out)
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (colorFn) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

function capsuleBetween(a, b, r, mat, seg = 10) {
  const len = a.distanceTo(b);
  const g = new THREE.CapsuleGeometry(r, Math.max(0.0001, len), 6, seg);
  const m = new THREE.Mesh(g, mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return m;
}

function smoothstep(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

// Paint a texture on a canvas. color=true marks it sRGB (for colour maps); false for bump/roughness data.
function canvasTexture(w, h, draw, { color = true, repeat = false } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Scatter soft dots (scales, granules, pores) — the basis of most skin bump maps here.
function dots(x, w, h, n, rMin, rMax, colorFn) {
  for (let i = 0; i < n; i++) {
    const px = rand() * w, py = rand() * h, r = rMin + rand() * (rMax - rMin);
    const g = x.createRadialGradient(px, py, 0, px, py, r);
    const c = colorFn(i);
    g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, Math.PI * 2); x.fill();
  }
}

// ---- organic noise: periodic value noise + fBm + cellular (Worley), for natural skin/bark/scale maps
function hash2(x, y, s) {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 982451653)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// px/py: lattice period (so maps wrap seamlessly around tubes); 0 = no wrap
function vnoise(x, y, s = 0, px = 0, py = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const wx = (k) => (px ? ((k % px) + px) % px : k), wy = (k) => (py ? ((k % py) + py) % py : k);
  const a = hash2(wx(xi), wy(yi), s), b = hash2(wx(xi + 1), wy(yi), s), c = hash2(wx(xi), wy(yi + 1), s), d = hash2(wx(xi + 1), wy(yi + 1), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, { oct = 4, s = 0, px = 0, py = 0 } = {}) {
  let f = 0, amp = 0.5, fr = 1, norm = 0;
  for (let i = 0; i < oct; i++) { f += amp * vnoise(x * fr, y * fr, s + i * 17, px * fr, py * fr); norm += amp; fr *= 2; amp *= 0.5; }
  return f / norm;
}
// distance to nearest / second-nearest jittered cell point (cells of size 1), wrapping by period
function worley(x, y, s = 0, px = 0, py = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  let f1 = 9, f2 = 9;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xi + i, cy = yi + j;
    const hx = px ? ((cx % px) + px) % px : cx, hy = py ? ((cy % py) + py) % py : cy;
    const dx = cx + hash2(hx, hy, s) - x, dy = cy + hash2(hx, hy, s + 5) - y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
  }
  return [f1, f2];
}
// Per-pixel painter: fn(u, v, out) fills out=[r,g,b] in 0..255. Optional after(ctx) draws on top.
function pixelTexture(w, h, fn, { color = true, after } = {}) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const x = cv.getContext('2d');
  const img = x.createImageData(w, h), d = img.data, out = [0, 0, 0];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    fn(i / w, j / h, out);
    const k = (j * w + i) * 4;
    d[k] = out[0]; d[k + 1] = out[1]; d[k + 2] = out[2]; d[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  if (after) after(x, w, h);
  const t = new THREE.CanvasTexture(cv);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
const mix = (a, b, t) => a + (b - a) * t;
const mix3 = (out, A, B, t) => { out[0] = mix(A[0], B[0], t); out[1] = mix(A[1], B[1], t); out[2] = mix(A[2], B[2], t); return out; };

// A point on the surface of a variableTube-style body (same frame convention, fixed up vector).
function surfacePoint(curve, t, a, radiusFn, squash, up) {
  const P = curve.getPointAt(t), T = curve.getTangentAt(t);
  const N = new THREE.Vector3().crossVectors(up, T).normalize();
  const B = new THREE.Vector3().crossVectors(T, N).normalize();
  const [sx, sy] = typeof squash === 'function' ? squash(t) : squash;
  const r = radiusFn(t);
  const dir = new THREE.Vector3().addScaledVector(N, Math.cos(a) * sx).addScaledVector(B, Math.sin(a) * sy);
  return { p: P.addScaledVector(dir, r), n: dir.normalize(), T, N, B, r };
}

// Tapered limb through a list of points.
function limb(points, r0, r1, mat, seg = 24) {
  const c = new THREE.CatmullRomCurve3(points);
  const g = variableTube(c, { segments: seg, radial: 12, radiusFn: (t) => THREE.MathUtils.lerp(r0, r1, t) * (t < 0.04 ? 0.6 + t * 10 : 1) * (t > 0.97 ? 0.75 : 1) });
  return new THREE.Mesh(g, mat);
}

/* ------------------------------------------------------------------ 01 GECKO (Tokay, Gekko gecko) */

function geckoSkinTextures() {
  // u = along the body (tail tip -> snout), v = around (0.25 = back, 0.75 = belly)
  const W = 1024, H = 256, PX = 160, PY = 40;            // granule lattice (wraps around the body)
  // Tokay spots: soft-edged rust blobs in loose transverse rows, plus small pale tubercle spots
  const spots = [], pale = [];
  for (let row = 0; row < 26; row++) {
    const u = 0.47 + row * 0.019;
    for (let k = 0; k < 7; k++) spots.push([u + (rand() - 0.5) * 0.012, 0.05 + k * 0.065 + (rand() - 0.5) * 0.03, 0.006 + rand() * 0.006]);
  }
  for (let i = 0; i < 70; i++) spots.push([0.1 + rand() * 0.36, rand() * 0.5, 0.004 + rand() * 0.005]); // tail
  for (let i = 0; i < 320; i++) pale.push([0.1 + rand() * 0.86, rand() * 0.52, 0.0025 + rand() * 0.0025]);
  const spotField = (u, v, list) => {
    let m = 0;
    for (const [su, sv, r] of list) {
      const du = (u - su) * 2.0, dv = Math.min(Math.abs(v - sv), 1 - Math.abs(v - sv)) * 0.4;   // aspect ~ body proportions
      const d = Math.sqrt(du * du + dv * dv) / r;
      if (d < 1.6) m = Math.max(m, 1 - smoothstep(0.55, 1.25, d));
    }
    return m;
  };
  const BASE = [100, 114, 134], DARK = [52, 62, 80], BELLY = [206, 202, 188], RUST = [172, 90, 52], PALE = [182, 194, 208];
  const c = [0, 0, 0];
  const map = pixelTexture(W, H, (u, v, out) => {
    const n = fbm(u * 24, v * 6, { oct: 4, s: 3, px: 24, py: 6 });
    const back = 1 - smoothstep(0.05, 0.42, Math.min(Math.abs(v - 0.25), 1 - Math.abs(v - 0.25)) * 1.0);
    const belly = 1 - smoothstep(0.1, 0.2, Math.abs(v - 0.75));
    mix3(out, BASE, DARK, back * 0.35 + (n - 0.5) * 0.6);
    // tail rings
    if (u < 0.44) mix3(out, out, Math.sin(u * 140) > 0.2 ? PALE : DARK, 0.28 * smoothstep(0.02, 0.1, u));
    const sp = spotField(u, v, spots) * (0.75 + 0.5 * fbm(u * 90, v * 30, { oct: 2, s: 9 }));
    mix3(out, out, RUST, Math.min(1, sp) * (1 - belly));
    mix3(out, out, PALE, spotField(u, v, pale) * 0.8 * (1 - belly));
    mix3(out, out, BELLY, belly * (0.85 + 0.15 * n));
    // granule shading: each tiny scale slightly lighter in the middle
    const [f1] = worley(u * PX, v * PY, 11, PX, PY);
    const k = 1.06 - f1 * 0.22;
    out[0] *= k; out[1] *= k; out[2] *= k;
  });
  const bump = pixelTexture(W, H, (u, v, out) => {
    const [f1, f2] = worley(u * PX, v * PY, 11, PX, PY);
    let h = 1 - smoothstep(0, 0.7, f1);                       // domed granules
    h *= smoothstep(0.0, 0.12, f2 - f1);                       // dark grooves between them
    h = h * 0.75 + spotField(u, v, pale) * 0.6;                // raised tubercles
    const g = Math.max(0, Math.min(255, 70 + h * 170));
    out[0] = out[1] = out[2] = g;
  }, { color: false });
  map.flipY = bump.flipY = false;   // rows map straight to v, so the belly (v 0.75) lands underneath
  map.needsUpdate = bump.needsUpdate = true;
  return { map, bump };
}

function padTexture() {
  // lamellae: fine transverse plates on the underside of each toe pad
  return pixelTexture(64, 128, (u, v, out) => {
    const l = 0.5 + 0.5 * Math.sin(v * 70);
    const n = fbm(u * 6, v * 12, { oct: 3, s: 21 });
    out[0] = 112 - l * 40 + n * 16; out[1] = 120 - l * 40 + n * 16; out[2] = 132 - l * 40 + n * 16;
  });
}
function limbTexture() {
  const PX = 48, PY = 12;
  return pixelTexture(256, 64, (u, v, out) => {
    const n = fbm(u * 8, v * 4, { oct: 4, s: 31, px: 8, py: 4 });
    const [f1] = worley(u * PX, v * PY, 7, PX, PY);
    const k = 1.05 - f1 * 0.25;
    out[0] = (88 + n * 36) * k; out[1] = (102 + n * 36) * k; out[2] = (124 + n * 36) * k;
    if (fbm(u * 18, v * 9, { oct: 2, s: 41, px: 18, py: 9 }) > 0.66) { out[0] = 186 * k; out[1] = 100 * k; out[2] = 58 * k; }
  });
}

function buildGecko() {
  const g = new THREE.Group();
  const up = new THREE.Vector3(0, 0, 1);
  // spine: tail tip (t=0) -> snout (t=1), lying on a branch in the XY plane
  const spine = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.06, -0.86, 0.06), new THREE.Vector3(-0.34, -0.74, 0.07), new THREE.Vector3(-0.46, -0.5, 0.08),
    new THREE.Vector3(-0.34, -0.24, 0.1), new THREE.Vector3(-0.15, -0.02, 0.12), new THREE.Vector3(0.0, 0.18, 0.13),
    new THREE.Vector3(0.11, 0.36, 0.13), new THREE.Vector3(0.18, 0.5, 0.135), new THREE.Vector3(0.25, 0.65, 0.14), new THREE.Vector3(0.31, 0.8, 0.14),
  ]);
  const radiusFn = (t) => {
    const tail = 0.01 + 0.058 * smoothstep(0.0, 0.44, t);
    const body = 0.038 * Math.exp(-Math.pow((t - 0.6) / 0.14, 2));
    const neck = -0.013 * Math.exp(-Math.pow((t - 0.765) / 0.028, 2));
    const head = 0.05 * Math.exp(-Math.pow((t - 0.865) / 0.06, 2));
    let r = tail + body + neck + head;
    if (t > 0.9) r *= 1 - 0.8 * smoothstep(0.9, 1.0, t);
    return Math.max(0.006, r);
  };
  const squash = (t) => (t > 0.78 ? [1.38, 0.72] : [1.22, 0.7]);
  const { map, bump } = geckoSkinTextures();
  const skin = new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 3, roughness: 0.74, sheen: 0.25, sheenColor: new THREE.Color('#c9d3e0'), sheenRoughness: 0.7, envMapIntensity: 0.8 });
  g.add(new THREE.Mesh(variableTube(spine, { segments: 200, radial: 40, radiusFn, squash, upHint: up }), skin));

  // eyes: large, bulging, gold with a vertical slit pupil and a wet clear cornea
  const iris = canvasTexture(256, 256, (x) => {
    const gr = x.createRadialGradient(128, 128, 10, 128, 128, 128);
    gr.addColorStop(0, '#d9c46a'); gr.addColorStop(0.55, '#b89a46'); gr.addColorStop(0.85, '#8f6f2c'); gr.addColorStop(1, '#4d3a18');
    x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
    x.strokeStyle = 'rgba(90,60,20,.45)'; x.lineWidth = 2;
    for (let i = 0; i < 70; i++) { const a = rand() * Math.PI * 2; x.beginPath(); x.moveTo(128 + Math.cos(a) * 30, 128 + Math.sin(a) * 30); x.lineTo(128 + Math.cos(a) * 128, 128 + Math.sin(a) * 128); x.stroke(); }
  });
  const eyeMat = new THREE.MeshStandardMaterial({ map: iris, roughness: 0.35 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: '#0b0b0b', roughness: 0.2 });
  const corneaMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', transparent: true, opacity: 0.15, roughness: 0, clearcoat: 1, envMapIntensity: 2 });
  for (const s of [1, -1]) {
    const sp = surfacePoint(spine, 0.875, s > 0 ? -0.35 : Math.PI + 0.35, radiusFn, squash, up);
    const eye = new THREE.Group();
    eye.position.copy(sp.p).addScaledVector(sp.n, -0.024);
    eye.lookAt(eye.position.clone().add(sp.n));
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.032, 32, 24), eyeMat); eye.add(ball);
    // skin eyelid ring so the eye sits in a socket instead of floating on the head
    const lid = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.009, 10, 32), skin); lid.position.z = 0.012; eye.add(lid);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.036, 24, 16), pupilMat);
    pupil.scale.set(0.12, 0.75, 0.2); pupil.position.z = 0.03; eye.add(pupil);
    const cornea = new THREE.Mesh(new THREE.SphereGeometry(0.0345, 32, 24), corneaMat); eye.add(cornea);
    // orient slit along the head axis
    eye.updateMatrixWorld();
    const local = eye.worldToLocal(eye.position.clone().add(sp.T));
    pupil.rotation.z = Math.atan2(local.y, local.x) + Math.PI / 2;
    g.add(eye);
  }
  // mouth line along each side of the head
  const lipMat = new THREE.MeshStandardMaterial({ color: '#3b3f4a', roughness: 0.6 });
  for (const s of [1, -1]) {
    const pts = [];
    for (let i = 0; i <= 12; i++) { const t = 0.8 + i * 0.016; pts.push(surfacePoint(spine, t, s > 0 ? -0.05 : Math.PI + 0.05, radiusFn, squash, up).p); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 24, 0.0035, 6), lipMat));
  }
  // nostrils
  for (const s of [1, -1]) {
    const n = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), pupilMat);
    n.position.copy(surfacePoint(spine, 0.975, s > 0 ? 0.5 : Math.PI - 0.5, radiusFn, squash, up).p);
    g.add(n);
  }

  // limbs with broad adhesive toe pads
  const limbMat = new THREE.MeshPhysicalMaterial({ map: limbTexture(), bumpMap: bump, bumpScale: 2.5, roughness: 0.74, sheen: 0.2, sheenColor: new THREE.Color('#c9d3e0'), envMapIntensity: 0.8 });
  const padMat = new THREE.MeshStandardMaterial({ map: padTexture(), roughness: 0.75 });
  const clawMat = new THREE.MeshStandardMaterial({ color: '#e8e2d6', roughness: 0.4 });
  const legs = [
    { t: 0.735, s: 1, dir: [0.75, 0.75] }, { t: 0.735, s: -1, dir: [-0.85, 0.45] },
    { t: 0.455, s: 1, dir: [0.85, -0.45] }, { t: 0.455, s: -1, dir: [-0.6, -0.8] },
  ];
  // branch axis: straight under the belly, running the length of the body
  const BR = 0.085;
  const bA = spine.getPointAt(0.42), bB = spine.getPointAt(0.95);
  const bDir = bB.clone().sub(bA).setZ(0).normalize();
  const bellyZ = 0.075;
  const axisAt = (pt) => { const k = pt.clone().sub(bA).setZ(0).dot(bDir); return bA.clone().setZ(0).addScaledVector(bDir, k).setZ(bellyZ - BR); };
  const side = new THREE.Vector3(-bDir.y, bDir.x, 0);                 // horizontal, across the branch
  const Z = new THREE.Vector3(0, 0, 1);
  const onBranch = (pt, lift = 0.006) => { const c = axisAt(pt); const r = pt.clone().sub(c); r.sub(bDir.clone().multiplyScalar(r.dot(bDir))).normalize(); return { p: c.add(r.clone().multiplyScalar(BR + lift)), n: r }; };
  for (const L of legs) {
    const base = surfacePoint(spine, L.t, L.s > 0 ? -0.2 : Math.PI + 0.2, radiusFn, squash, up);
    const shoulder = base.p.clone().addScaledVector(base.n, -0.01);
    const sideSign = Math.sign(new THREE.Vector3(...L.dir, 0).dot(side)) || L.s;
    const along = (L.t > 0.6 ? 1 : -1) * 0.07;
    // foot clasps the side of the branch, a little below its widest point
    const theta = -0.35;
    const footDir = side.clone().multiplyScalar(sideSign * Math.cos(theta)).addScaledVector(Z, Math.sin(theta));
    const wrist = axisAt(shoulder).addScaledVector(bDir, along).addScaledVector(footDir, BR + 0.022);
    const elbow = shoulder.clone().lerp(wrist, 0.5).addScaledVector(side, sideSign * 0.05).add(new THREE.Vector3(0, 0, 0.045));
    g.add(limb([shoulder, shoulder.clone().lerp(elbow, 0.5).add(new THREE.Vector3(0, 0, 0.015)), elbow, wrist], 0.034, 0.018, limbMat));
    // five toes fanned around the branch, pads pressed flat against the bark
    const downAround = side.clone().multiplyScalar(sideSign * Math.sin(-theta)).addScaledVector(Z, -Math.cos(-theta)).normalize();
    for (let k = 0; k < 5; k++) {
      const phi = (k - 2) * 0.42 + (L.t > 0.6 ? 0.25 : -0.25);
      const d = downAround.clone().multiplyScalar(Math.cos(phi)).addScaledVector(bDir, Math.sin(phi)).normalize();
      const len = 0.06 + (k === 0 ? -0.018 : 0) + (k === 2 ? 0.008 : 0);
      const tipS = onBranch(wrist.clone().addScaledVector(d, len), 0.007);
      const mid = onBranch(wrist.clone().addScaledVector(d, len * 0.5), 0.012);
      g.add(limb([wrist, mid.p, tipS.p], 0.011, 0.009, limbMat, 10));
      // pad oriented to the bark: y along the toe, z out of the surface
      const nrm = tipS.n, ty = d.clone().sub(nrm.clone().multiplyScalar(d.dot(nrm))).normalize(), tx = new THREE.Vector3().crossVectors(ty, nrm);
      const qPad = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(tx, ty, nrm));
      const pad = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 14), limbMat);
      pad.scale.set(0.014, 0.019, 0.0075); pad.quaternion.copy(qPad);
      pad.position.copy(tipS.p).addScaledVector(ty, 0.006).addScaledVector(nrm, 0.002);
      g.add(pad);
      const sole = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10), padMat);
      sole.scale.set(0.012, 0.017, 0.004); sole.quaternion.copy(qPad);
      sole.position.copy(pad.position).addScaledVector(nrm, -0.004);
      g.add(sole);
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.0018, 0.008, 6), clawMat);
      claw.quaternion.copy(qPad); claw.position.copy(tipS.p).addScaledVector(ty, 0.026); g.add(claw);
    }
  }
  // lichen-covered branch
  const bAx = (k, bend = 0) => bA.clone().setZ(0).addScaledVector(bDir, k).addScaledVector(side, bend).setZ(bellyZ - BR);
  const branchCurve = new THREE.CatmullRomCurve3([bAx(-1.0, 0.03), bAx(-0.4, 0), bAx(0.3, 0), bAx(0.95, -0.03)]);   // runs along the gecko
  const BW = 1024, BH = 128;
  const barkH = (u, v) => {
    const f = fbm(u * 6, v * 20, { oct: 5, s: 51, px: 6, py: 20 });                  // long fissures run along the branch
    const ridges = Math.abs(Math.sin((v * 14 + f * 2.2) * Math.PI));
    return 0.55 * smoothstep(0.05, 0.6, ridges) + 0.45 * fbm(u * 40, v * 30, { oct: 3, s: 52, px: 40, py: 30 });
  };
  const lichen = (u, v) => smoothstep(0.6, 0.68, fbm(u * 48, v * 6, { oct: 4, s: 61, px: 48, py: 6 }));
  const barkMap = pixelTexture(BW, BH, (u, v, out) => {
    const h = barkH(u, v), l = lichen(u, v), n = fbm(u * 60, v * 20, { oct: 2, s: 71 });
    mix3(out, [44, 34, 27], [118, 104, 90], h);
    mix3(out, out, [118 + n * 26, 126 + n * 22, 104 + n * 18], l * 0.6);             // grey-green crustose lichen
  });
  const barkBump = pixelTexture(BW, BH, (u, v, out) => {
    const g = 40 + barkH(u, v) * 170 + lichen(u, v) * 30;
    out[0] = out[1] = out[2] = g;
  }, { color: false });
  g.add(new THREE.Mesh(variableTube(branchCurve, { segments: 90, radial: 28, radiusFn: () => BR }), new THREE.MeshStandardMaterial({ map: barkMap, bumpMap: barkBump, bumpScale: 5, roughness: 0.95, envMapIntensity: 0.6 })));
  g.rotation.set(-0.32, 0.12, 0);
  return g;
}

/* ------------------------------------------------------------------ 02 PANGOLIN */

function scaleShapeGeometry() {
  const s = new THREE.Shape();
  s.moveTo(0, -0.5);
  s.bezierCurveTo(0.45, -0.45, 0.55, 0.15, 0.32, 0.45);
  s.quadraticCurveTo(0, 0.62, -0.32, 0.45);
  s.bezierCurveTo(-0.55, 0.15, -0.45, -0.45, 0, -0.5);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 3, curveSegments: 14 });
  // Dome it so each scale is a shallow shell, and add fine longitudinal ridges
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const dome = 0.22 * (1 - (x * x) / 0.3 - ((y - 0.05) * (y - 0.05)) / 0.4);
    const ridge = z > 0.04 ? 0.012 * Math.sin(x * 40) * smoothstep(-0.4, 0.3, y) : 0;
    p.setZ(i, z + Math.max(0, dome) + ridge);
  }
  geo.computeVertexNormals();
  geo.center();
  return geo;
}

function buildPangolin() {
  const g = new THREE.Group();
  // Body curled as a planar spiral: head at centre, tail wrapping outside.
  const pts = [];
  const turns = 1.18;
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const a = 0.6 + t * Math.PI * 2 * turns;
    const r = 0.11 + 0.31 * Math.pow(t, 0.75);   // tight curl: the coils close up with no gap in the middle
    pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, (t - 0.5) * 0.12));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const radiusFn = (t) => 0.17 + 0.09 * Math.sin(Math.min(1, t * 1.25) * Math.PI * 0.92) * (1 - 0.6 * smoothstep(0.65, 1, t));   // thick at the centre so the middle of the ball is closed
  const under = new THREE.Mesh(
    variableTube(curve, { segments: 120, radial: 20, radiusFn: (t) => radiusFn(t) * 0.9, squash: [1, 1.15], upHint: new THREE.Vector3(0, 0, 1) }),
    new THREE.MeshStandardMaterial({ map: pixelTexture(256, 64, (u, v, out) => { const n = fbm(u * 30, v * 8, { oct: 4, s: 91, px: 30, py: 8 }); mix3(out, [62, 46, 30], [104, 80, 52], n); }), roughness: 0.95 })   // dark keratin brown, so no pale skin shows between the coils
  );
  g.add(under);

  // Overlapping keratin scales via instancing.
  const geo = scaleShapeGeometry();
  // keratin: darker at the attached base, a lighter translucent horn rim, fine lengthwise striations
  // (scale shape UVs are its raw x,y in -0.55..0.55; base at y=-0.5, free rounded edge toward +y)
  const keratin = pixelTexture(256, 256, (u, v, out) => {
    const x = (u - 0.5) * 1.1, y = (v - 0.5) * 1.1;
    const r = Math.sqrt((x * x) / 0.3 + ((y - 0.05) * (y - 0.05)) / 0.4);         // 0 centre -> 1 outline
    const stri = 0.5 + 0.5 * Math.sin(x * 46 + fbm(u * 4, v * 10, { oct: 2, s: 81 }) * 5);
    const n = fbm(u * 6, v * 6, { oct: 4, s: 83 });
    const base = 1 - smoothstep(-0.5, 0.2, y);                                        // near the skin
    mix3(out, [128, 98, 62], [70, 52, 34], base * 0.75 + (n - 0.5) * 0.6);
    mix3(out, out, [184, 156, 112], smoothstep(0.7, 0.98, r) * smoothstep(-0.1, 0.4, y) * 0.7);   // worn, lighter rim
    const k = 0.96 + stri * 0.06; out[0] *= k; out[1] *= k; out[2] *= k;
  });
  keratin.repeat.set(1 / 1.1, 1 / 1.1); keratin.offset.set(0.5, 0.5);
  const keratinBump = pixelTexture(256, 256, (u, v, out) => {
    const x = (u - 0.5) * 1.1;
    const g = 128 + 22 * Math.sin(x * 46 + fbm(u * 4, v * 10, { oct: 2, s: 81 }) * 5) + 40 * (fbm(u * 20, v * 20, { oct: 3, s: 85 }) - 0.5);
    out[0] = out[1] = out[2] = g;
  }, { color: false });
  keratinBump.repeat.copy(keratin.repeat); keratinBump.offset.copy(keratin.offset);
  const mat = new THREE.MeshPhysicalMaterial({ map: keratin, bumpMap: keratinBump, bumpScale: 0.9, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.45, sheen: 0.25, sheenColor: new THREE.Color('#e2c79c'), envMapIntensity: 0.85 });
  const rows = 46, perRow = 11;
  const inst = new THREE.InstancedMesh(geo, mat, rows * perRow);
  const frames = curve.computeFrenetFrames(rows, false);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3();
  const up = new THREE.Vector3(0, 0, 1);
  let n = 0;
  const colA = new THREE.Color('#ffffff'), colB = new THREE.Color('#d9c6a6'), colC = new THREE.Color('#9c8a70');   // tint the keratin map
  for (let i = 0; i < rows; i++) {
    const t = 0.03 + (i / rows) * 0.97;
    curve.getPointAt(t, P);
    const T = curve.getTangentAt(t);
    const N = new THREE.Vector3().crossVectors(up, T).normalize(); // points outward-ish in plane
    const B = new THREE.Vector3().crossVectors(T, N).normalize();
    const r = radiusFn(t);
    const size = 0.06 + r * 0.55;
    for (let j = 0; j < perRow; j++) {
      // cover the outward half + sides of the tube (inner side is hidden by the curl)
      const a = -2.2 + (j + (i % 2) * 0.5) / perRow * 4.4;
      const dir = new THREE.Vector3().addScaledVector(N, -Math.cos(a)).addScaledVector(B, Math.sin(a)).normalize();
      if (Math.cos(a) > 0.95) continue;
      const pos = P.clone().addScaledVector(dir, r * 1.02);
      // scale normal = dir, scale "down" direction points along -tangent (toward tail tip it overlaps)
      const z = dir;
      const y = T.clone().negate().addScaledVector(z, -T.clone().negate().dot(z)).normalize();
      const x = new THREE.Vector3().crossVectors(y, z);
      const basis = new THREE.Matrix4().makeBasis(x, y, z);
      q.setFromRotationMatrix(basis);
      // tilt so tip lifts off the body (overlap like roof tiles)
      q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), 0.32));
      S.set(size, size * 1.15, size * 0.9);
      m.compose(pos, q, S);
      inst.setMatrixAt(n, m);
      const c = colA.clone().lerp(rand() > 0.5 ? colB : colC, 0.25 + rand() * 0.55);
      inst.setColorAt(n, c);
      n++;
    }
  }
  inst.count = n;
  inst.instanceMatrix.needsUpdate = true;
  g.add(inst);
  // closed centre of the ball: a keratin-covered core where the head and tail tip meet
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.16, 40, 28), mat);
  core.scale.set(1, 1, 0.8); g.add(core);

  // a rolled pangolin hides its head and feet inside the ball, so none are drawn
  g.scale.setScalar(1.05);
  g.rotation.set(0.25, -0.35, 0.2);
  return g;
}

/* ------------------------------------------------------------------ 03 LOTUS (Nelumbo nucifera) */

// Broad, ovate, cupped petal: white at the base flushing to pink at the tip and rim, with fine parallel veins.
function lotusPetal(len, wid, cup, curl) {
  const geo = new THREE.PlaneGeometry(1, 1, 18, 28);
  const p = geo.attributes.position;
  const cols = [];
  const base = new THREE.Color('#f8f1e8'), mid = new THREE.Color('#f0c4d2'), tip = new THREE.Color('#cf5f8c'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2;          // -1..1 across
    const v = p.getY(i) + 0.5;        // 0..1 along
    // ovate outline, narrow claw at the base, softly pointed tip
    const w = wid * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.72)), 0.75) * (1 - 0.12 * v) + 0.004;
    const x = u * w;
    const y = v * len;
    // concave: edges lift toward the flower centre (+z), tip curls inward
    const z = cup * (u * u) * Math.sin(Math.PI * Math.min(1, v * 1.05)) * 1.0 + curl * v * v * len;
    p.setXYZ(i, x, y, z);
    const pink = smoothstep(0.35, 1, v) * 0.85 + smoothstep(0.55, 1, Math.abs(u)) * 0.35 * v;
    c.copy(base).lerp(mid, Math.min(1, pink * 1.4)).lerp(tip, smoothstep(0.55, 1, pink));
    c.multiplyScalar(1 - 0.1 * Math.pow(Math.abs(Math.sin(u * 30 + v * 2)), 8) * (0.3 + v));   // fine parallel veins
    cols.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildLotus() {
  const g = new THREE.Group();
  const petalMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.55, sheen: 0.6, sheenColor: new THREE.Color('#ffd3e6'), sheenRoughness: 0.45 });
  const flower = new THREE.Group();
  // [count, length, width, cup, curl, tilt from vertical, ring radius]
  const rings = [
    [6, 0.30, 0.12, 0.09, 0.10, 0.18, 0.035],
    [8, 0.36, 0.14, 0.10, 0.06, 0.42, 0.05],
    [8, 0.40, 0.16, 0.09, 0.02, 0.72, 0.06],
    [6, 0.38, 0.16, 0.07, -0.04, 1.05, 0.065],
  ];
  rings.forEach(([n, len, wid, cup, curl, tilt, r0], ri) => {
    for (let i = 0; i < n; i++) {
      const geo = lotusPetal(len * (0.92 + rand() * 0.14), wid * (0.9 + rand() * 0.15), cup, curl);
      const pivot = new THREE.Group();
      pivot.rotation.y = (i / n) * Math.PI * 2 + ri * 0.4 + (rand() - 0.5) * 0.12;
      const m = new THREE.Mesh(geo, petalMat);
      m.position.z = r0;
      m.rotation.x = tilt + (rand() - 0.5) * 0.1;   // open outward
      m.rotation.z = (rand() - 0.5) * 0.1;
      // the petal's concave face (+z) should face the centre
      m.rotation.y = Math.PI;
      pivot.add(m);
      flower.add(pivot);
    }
  });
  // receptacle (seed pod): flat-topped inverted cone with recessed seeds
  const podMat = new THREE.MeshPhysicalMaterial({ color: '#d6d76a', roughness: 0.55, sheen: 0.4, sheenColor: new THREE.Color('#f4f6c8') });
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.035, 0.07, 40, 1), podMat);
  pod.position.y = 0.05; flower.add(pod);
  const seedMat = new THREE.MeshStandardMaterial({ color: '#8b9632', roughness: 0.5 });
  const seedPos = [[0, 0]];
  for (let i = 0; i < 7; i++) seedPos.push([Math.cos(i / 7 * 6.283) * 0.03, Math.sin(i / 7 * 6.283) * 0.03]);
  for (let i = 0; i < 11; i++) seedPos.push([Math.cos(i / 11 * 6.283 + 0.3) * 0.056, Math.sin(i / 11 * 6.283 + 0.3) * 0.056]);
  for (const [sx, sz] of seedPos) {
    const s = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 14), seedMat);
    s.position.set(sx, 0.087, sz); flower.add(s);
  }
  // stamens: a dense ring of yellow filaments with anthers
  const filMat = new THREE.MeshStandardMaterial({ color: '#f4e3a6', roughness: 0.6 });
  const antherMat = new THREE.MeshStandardMaterial({ color: '#f0bf32', roughness: 0.5 });
  for (let i = 0; i < 90; i++) {
    const a = rand() * Math.PI * 2, r = 0.075 + rand() * 0.012;
    const grp = new THREE.Group();
    grp.position.set(Math.cos(a) * r, 0.035, Math.sin(a) * r);
    grp.rotation.set(Math.sin(a) * (0.35 + rand() * 0.3), 0, -Math.cos(a) * (0.35 + rand() * 0.3));
    const fil = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 0.05, 4), filMat); fil.position.y = 0.025; grp.add(fil);
    const an = new THREE.Mesh(new THREE.CapsuleGeometry(0.003, 0.012, 2, 6), antherMat); an.position.y = 0.055; grp.add(an);
    flower.add(grp);
  }
  flower.position.y = 0.1;
  flower.scale.setScalar(1.45);
  g.add(flower);

  // stem with tiny prickles
  const stemCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.1, 0), new THREE.Vector3(0.025, -0.25, 0.02), new THREE.Vector3(-0.015, -0.6, 0)]);
  const stemMat = new THREE.MeshPhysicalMaterial({ color: '#6f8f3a', roughness: 0.6, sheen: 0.3, sheenColor: new THREE.Color('#cfe0a0') });
  g.add(new THREE.Mesh(new THREE.TubeGeometry(stemCurve, 40, 0.02, 14), stemMat));
  for (let i = 0; i < 26; i++) {
    const t = rand(); const p = stemCurve.getPointAt(t); const a = rand() * Math.PI * 2;
    const pr = new THREE.Mesh(new THREE.ConeGeometry(0.003, 0.012, 5), stemMat);
    pr.position.copy(p).add(new THREE.Vector3(Math.cos(a) * 0.02, 0, Math.sin(a) * 0.02));
    pr.lookAt(pr.position.clone().add(new THREE.Vector3(Math.cos(a), 0.3, Math.sin(a)))); pr.rotateX(Math.PI / 2);
    g.add(pr);
  }

  // leaf: large peltate disc, shallow bowl with a wavy rim, blue-green waxy bloom and radial veins
  const leafGeo = new THREE.RingGeometry(0.015, 0.64, 128, 28);
  const lp = leafGeo.attributes.position;
  for (let i = 0; i < lp.count; i++) {
    const x = lp.getX(i), y = lp.getY(i);
    const r = Math.hypot(x, y), a = Math.atan2(y, x);
    lp.setZ(i, r * r * 0.42 + 0.03 * Math.sin(a * 7 + 0.5) * Math.pow(r / 0.64, 3) + 0.015 * Math.sin(a * 17) * Math.pow(r / 0.64, 4) + 0.004 * Math.pow(Math.abs(Math.cos(a * 11)), 30) * r);
  }
  leafGeo.computeVertexNormals();
  // UVs are planar over the disc: u,v 0..1 -> x,y -1..1
  const leafVein = (x, y) => {
    const r = Math.hypot(x, y), a = Math.atan2(y, x) + 0.04 * fbm(r * 6, 0, { oct: 2, s: 151 });
    const primary = Math.pow(Math.abs(Math.cos(a * 11)), 90) * smoothstep(0.03, 0.15, r);
    const [f1, f2] = worley(x * 26, y * 26, 153);
    const net = (1 - smoothstep(0.0, 0.07, f2 - f1)) * smoothstep(0.15, 0.4, r) * 0.35;   // reticulate minor veins
    return Math.min(1, primary + net);
  };
  const leafMap = pixelTexture(768, 768, (u, v, out) => {
    const x = u * 2 - 1, y = v * 2 - 1, r = Math.hypot(x, y);
    const n = fbm(u * 10, v * 10, { oct: 5, s: 155 });
    mix3(out, [56, 92, 52], [92, 128, 76], n);                                          // blue-green blade
    mix3(out, out, [130, 158, 128], smoothstep(0.55, 0.75, fbm(u * 5, v * 5, { oct: 3, s: 157 })) * 0.35);   // waxy bloom
    mix3(out, out, [126, 156, 96], leafVein(x, y) * 0.55);
    mix3(out, out, [176, 190, 132], (1 - smoothstep(0.02, 0.09, r)) * 0.9);            // pale navel where the stalk joins
    mix3(out, out, [112, 118, 62], smoothstep(0.9, 1.0, r) * 0.5);                     // yellowing, sun-worn rim
  });
  const leafBump = pixelTexture(512, 512, (u, v, out) => {
    const x = u * 2 - 1, y = v * 2 - 1;
    const g = 120 + leafVein(x, y) * 90 + (fbm(u * 120, v * 120, { oct: 2, s: 159 }) - 0.5) * 40;   // papillae roughness
    out[0] = out[1] = out[2] = g;
  }, { color: false });
  const leaf = new THREE.Mesh(leafGeo, new THREE.MeshPhysicalMaterial({ map: leafMap, bumpMap: leafBump, bumpScale: 2, side: THREE.DoubleSide, roughness: 0.62, sheen: 0.5, sheenColor: new THREE.Color('#c4d6c8'), sheenRoughness: 0.35, envMapIntensity: 0.8 }));
  leaf.rotation.x = -Math.PI / 2; leaf.position.y = -0.6;
  g.add(leaf);

  // water beading into near-perfect spheres (the Lotus Effect)
  const dropMat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0, metalness: 0, transmission: 1, thickness: 0.05, ior: 1.33, clearcoat: 1, envMapIntensity: 2 });
  for (let i = 0; i < 11; i++) {
    const a = rand() * Math.PI * 2, r = 0.12 + rand() * 0.42, s = 0.018 + rand() * 0.04;
    const d = new THREE.Mesh(new THREE.SphereGeometry(s, 24, 18), dropMat);
    d.scale.y = 0.88;
    d.position.set(Math.cos(a) * r, -0.6 + r * r * 0.42 + s * 0.86, -Math.sin(a) * r);
    g.add(d);
  }
  g.position.y = 0.1;
  g.rotation.set(0.3, 0.4, 0);
  return g;
}

/* ------------------------------------------------------------------ 04 HUMPBACK (Megaptera novaeangliae) */

function flipperGeometry(len, bumps = 8) {
  // long, narrow pectoral fin; scalloped tubercles along the leading edge (+y), smooth trailing edge
  const s = new THREE.Shape();
  const N = 80;
  s.moveTo(0, 0.03);
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const w = 0.085 * Math.pow(1 - t, 0.55) * Math.min(1, t * 9 + 0.35);
    const bump = t > 0.1 && t < 0.95 ? 0.011 * Math.pow(Math.sin(t * bumps * Math.PI), 2) * (1.1 - t * 0.7) : 0;   // rounded tubercles
    s.lineTo(t * len, w + bump);
  }
  for (let i = N; i >= 0; i--) {
    const t = i / N;
    s.lineTo(t * len, -(0.055 * Math.pow(1 - t, 0.8) + 0.004) * Math.min(1, t * 9 + 0.35));
  }
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.009, bevelSegments: 4, curveSegments: 6 });
  geo.translate(0, 0, -0.004);
  return geo;
}

function whaleSkin() {
  const W = 1024, H = 256;
  // u: snout (0) -> tail (1); v: 0.25 back, 0.75 belly  (flipY off so v maps straight to rows)
  const dv = (v, c) => Math.min(Math.abs(v - c), 1 - Math.abs(v - c));
  const bellyMask = (u, v) => {
    const reach = 0.13 * (1 - smoothstep(0.05, 0.62, u)) + 0.06 * fbm(u * 9, v * 4, { oct: 3, s: 101, px: 9, py: 4 });   // white throat, tapering toward the tail
    return 1 - smoothstep(reach - 0.02, reach + 0.02, dv(v, 0.75));
  };
  const pleat = (u, v) => (u < 0.55 ? Math.pow(Math.abs(Math.sin(v * 150)), 6) * bellyMask(u, v) * (1 - smoothstep(0.35, 0.55, u)) : 0);
  const map = pixelTexture(W, H, (u, v, out) => {
    const n = fbm(u * 14, v * 6, { oct: 5, s: 103, px: 14, py: 6 });
    const back = 1 - smoothstep(0, 0.3, dv(v, 0.25));
    mix3(out, [58, 66, 74], [24, 29, 35], back * 0.6 + n * 0.6);                        // slate grey, darkest along the back
    const blotch = smoothstep(0.62, 0.72, fbm(u * 30, v * 12, { oct: 3, s: 107, px: 30, py: 12 }));
    mix3(out, out, [70, 78, 86], blotch * 0.25);                                        // faint mottling
    const b = bellyMask(u, v);
    const inner = 0.9 + 0.1 * fbm(u * 50, v * 20, { oct: 2, s: 109 });
    mix3(out, out, [226 * inner, 230 * inner, 230 * inner], b);
    mix3(out, out, [40, 46, 52], b * smoothstep(0.7, 0.76, fbm(u * 22, v * 10, { oct: 3, s: 111, px: 22, py: 10 })) * 0.5);   // a few dark marks in the white
    const p = pleat(u, v); out[0] -= p * 70; out[1] -= p * 70; out[2] -= p * 66;
  }, {
    after: (x, w, h) => {
      // barnacle clusters on the chin and throat
      for (let c = 0; c < 3; c++) {
        const cx = 8 + rand() * 60, cy = h * (0.62 + rand() * 0.25);
        for (let i = 0; i < 6; i++) {
          const bx = cx + (rand() - 0.5) * 18, by = cy + (rand() - 0.5) * 14, r = 1.5 + rand() * 2.5;
          x.fillStyle = 'rgba(214,210,196,.95)'; x.beginPath(); x.arc(bx, by, r, 0, 7); x.fill();
          x.fillStyle = 'rgba(60,58,52,.9)'; x.beginPath(); x.arc(bx, by, r * 0.4, 0, 7); x.fill();
        }
      }
    },
  });
  const bump = pixelTexture(W, H, (u, v, out) => {
    const g = 120 - pleat(u, v) * 110 + (fbm(u * 80, v * 30, { oct: 3, s: 113, px: 80, py: 30 }) - 0.5) * 50;
    out[0] = out[1] = out[2] = g;
  }, { color: false });
  map.flipY = bump.flipY = false;   // belly painted at v 0.75 must land on the underside
  map.needsUpdate = bump.needsUpdate = true;
  return { map, bump };
}

function buildWhale() {
  const g = new THREE.Group();
  const up = new THREE.Vector3(0, 1, 0);
  const L = 1.55;
  const spine = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.78, -0.02, 0), new THREE.Vector3(-0.45, 0.03, 0), new THREE.Vector3(-0.05, 0.05, 0),
    new THREE.Vector3(0.32, 0.01, 0), new THREE.Vector3(0.6, -0.05, 0), new THREE.Vector3(0.78, -0.09, 0),
  ]);
  const radiusFn = (t) => {
    let r = t < 0.38 ? 0.2 * Math.pow(Math.sin((t / 0.38) * Math.PI / 2), 0.5) : 0.2 * (1 - 0.88 * smoothstep(0.38, 0.97, t));
    return Math.max(0.012, r);
  };
  // flat, broad rostrum; deep chest; laterally compressed tail stock
  const squash = (t) => [THREE.MathUtils.lerp(1.12, 1.0, smoothstep(0.05, 0.35, t)) * THREE.MathUtils.lerp(1, 0.5, smoothstep(0.7, 0.95, t)),
    THREE.MathUtils.lerp(0.72, 1.0, smoothstep(0.02, 0.35, t)) * THREE.MathUtils.lerp(1, 1.15, smoothstep(0.7, 0.95, t))];
  const { map, bump } = whaleSkin();
  const skin = new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 2, roughness: 0.55, envMapIntensity: 0.6, clearcoat: 0.15, clearcoatRoughness: 0.4 });
  g.add(new THREE.Mesh(variableTube(spine, { segments: 180, radial: 48, radiusFn, squash, upHint: up }), skin));

  // knobby tubercles on the head and lower jaw
  const knobMat = new THREE.MeshPhysicalMaterial({ color: '#2b3137', roughness: 0.6, envMapIntensity: 0.6 });
  for (let i = 0; i < 34; i++) {
    const t = 0.03 + rand() * 0.2;
    const a = Math.PI / 2 + (rand() - 0.5) * 1.1;
    const sp = surfacePoint(spine, t, a, radiusFn, squash, up);
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.005 + rand() * 0.004, 10, 8), knobMat);
    k.position.copy(sp.p).addScaledVector(sp.n, -0.002); k.scale.set(1, 0.6, 1); g.add(k);
  }
  // mouth line and eyes
  const lipMat = new THREE.MeshStandardMaterial({ color: '#15181c', roughness: 0.6 });
  for (const side of [0, Math.PI]) {
    const pts = [];
    for (let i = 0; i <= 16; i++) { const t = 0.01 + i * 0.015; pts.push(surfacePoint(spine, t, side ? Math.PI + 0.25 : -0.25, radiusFn, squash, up).p); }
    g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 32, 0.004, 6), lipMat));
    const e = surfacePoint(spine, 0.26, side ? Math.PI - 0.08 : 0.08, radiusFn, squash, up);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.012, 12, 10), new THREE.MeshPhysicalMaterial({ color: '#0a0a0a', roughness: 0.1, clearcoat: 1 }));
    eye.position.copy(e.p); g.add(eye);
  }

  // pectoral flippers: very long, white, with tubercles on the leading edge
  // mostly white with irregular dark mottling, darker toward the body and along the trailing edge
  const flipMap = pixelTexture(512, 128, (u, v, out) => {
    const n = fbm(u * 8, v * 3, { oct: 3, s: 121 });
    const dark = (1 - smoothstep(0.02, 0.3, u)) * 0.85 + (1 - smoothstep(0.05, 0.3, v)) * 0.35 + smoothstep(0.62, 0.78, n) * 0.25;
    mix3(out, [234, 237, 238], [46, 52, 58], Math.min(1, dark));
  });
  const flipGeo = flipperGeometry(0.62);
  flipGeo.computeBoundingBox();
  { // planar UVs for the fin texture
    const bb = flipGeo.boundingBox, pa = flipGeo.attributes.position, uv = flipGeo.attributes.uv;
    for (let i = 0; i < pa.count; i++) uv.setXY(i, (pa.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (pa.getY(i) - bb.min.y) / (bb.max.y - bb.min.y));
  }
  flipGeo.rotateX(Math.PI / 2); // lay flat; leading edge toward +z before placement
  const flipMat = new THREE.MeshPhysicalMaterial({ map: flipMap, roughness: 0.55, envMapIntensity: 0.6, clearcoat: 0.12 });
  // near (+z) flipper, and an explicitly mirrored far (-z) one (geometry + rotation mirrored across z)
  const flipGeoM = flipGeo.clone(); flipGeoM.scale(1, 1, -1); flipGeoM.computeVertexNormals();
  const flipMatM = flipMat.clone(); flipMatM.side = THREE.DoubleSide;   // mirroring flips the winding
  for (const s of [1, -1]) {
    const root = surfacePoint(spine, 0.3, Math.PI + 0.75, radiusFn, squash, up); // lower flank, +z side
    const pivot = new THREE.Group();
    pivot.position.set(root.p.x + 0.02, root.p.y + 0.01, s * Math.abs(root.p.z) * 0.72);
    pivot.rotation.set(s * 0.32, s * (-Math.PI / 2 + 0.6), 0); // swept back, hanging gently down
    pivot.add(s > 0 ? new THREE.Mesh(flipGeo, flipMat) : new THREE.Mesh(flipGeoM, flipMatM));
    g.add(pivot);
  }

  // small dorsal fin on a hump
  const df = new THREE.Shape(); df.moveTo(0, 0); df.quadraticCurveTo(0.05, 0.02, 0.085, 0.06); df.quadraticCurveTo(0.08, 0.02, 0.11, 0); df.closePath();
  const dfin = new THREE.Mesh(new THREE.ExtrudeGeometry(df, { depth: 0.01, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }), skin);
  const top = surfacePoint(spine, 0.66, Math.PI / 2, radiusFn, squash, up);
  dfin.position.set(top.p.x - 0.05, top.p.y - 0.012, -0.005); dfin.rotation.z = -0.12; g.add(dfin);

  // broad flukes with a serrated trailing edge and central notch
  const fs = new THREE.Shape();
  fs.moveTo(0, 0);
  fs.bezierCurveTo(0.04, 0.06, 0.1, 0.18, 0.2, 0.27);   // leading edge to right tip
  const serr = 12;
  for (let i = 1; i <= serr; i++) { const t = i / serr; fs.lineTo(0.2 - t * 0.12 + (i % 2) * 0.01, 0.27 * (1 - t) + 0.004 * (i % 2)); }
  fs.lineTo(0.08, 0); // notch
  for (let i = 1; i <= serr; i++) { const t = i / serr; fs.lineTo(0.08 + t * 0.12 + (i % 2) * 0.01, -0.27 * t - 0.004 * (i % 2)); }
  fs.bezierCurveTo(0.1, -0.18, 0.04, -0.06, 0, 0);
  const flukeGeo = new THREE.ExtrudeGeometry(fs, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 3 });
  flukeGeo.translate(0, 0, -0.004); flukeGeo.rotateX(Math.PI / 2);
  const fluke = new THREE.Mesh(flukeGeo, new THREE.MeshPhysicalMaterial({ color: '#272d34', roughness: 0.55, envMapIntensity: 0.6, clearcoat: 0.15 }));
  const tail = spine.getPointAt(0.985);
  fluke.position.copy(tail); fluke.rotation.z = -0.2; g.add(fluke);

  g.rotation.set(0.2, 0.55, 0.22);
  g.scale.setScalar(1.05);
  return g;
}

/* ------------------------------------------------------------------ 05 BLUE MORPHO (Morpho peleides) */

// Shared wing space: x 0..0.72 (outward from body), y -0.5..0.5. Canvas px = x/0.72*S, py = (0.5-y)*S.
const WING = { X: 0.72, S: 1024 };
const wpx = (x) => (x / WING.X) * WING.S, wpy = (y) => (0.5 - y) * WING.S;

function morphoTopTexture() {
  const S = WING.S;
  const stops = [[0, [130, 222, 255]], [0.22, [44, 156, 255]], [0.5, [20, 96, 236]], [0.74, [12, 50, 168]], [0.9, [8, 12, 30]]];
  const ramp = (t, out) => {
    for (let i = 1; i < stops.length; i++) if (t <= stops[i][0] || i === stops.length - 1) {
      const [t0, c0] = stops[i - 1], [t1, c1] = stops[i];
      return mix3(out, c0, c1, Math.min(1, Math.max(0, (t - t0) / (t1 - t0))));
    }
  };
  return pixelTexture(S, S, (u, v, out) => {
    const X = u * WING.X, Y = 0.5 - v;
    const d = Math.hypot(X - 0.03, Y * 0.9);
    const n = fbm(u * 7, v * 7, { oct: 4, s: 131 });
    ramp(Math.min(1, d / 0.64 + (n - 0.5) * 0.18), out);
    // overlapping scale rows catch the light unevenly (structural colour shimmer)
    const rows = 0.5 + 0.5 * Math.sin((X * 0.8 + Y * 0.25) * 1400 + n * 8);
    const k = 0.88 + 0.16 * rows + (hash2(Math.floor(u * S), Math.floor(v * S), 7) - 0.5) * 0.12;
    out[0] *= k; out[1] *= k; out[2] *= k;
  }, {
    after: (x) => {
      const ink = 'rgba(8,10,22,1)';
      x.lineCap = 'round';
      x.filter = 'blur(5px)';
      x.strokeStyle = ink;
      x.lineWidth = 36; x.beginPath(); x.moveTo(wpx(0.03), wpy(0.05)); x.quadraticCurveTo(wpx(0.3), wpy(0.33), wpx(0.64), wpy(0.44)); x.stroke();   // costal band
      x.lineWidth = 104; x.beginPath(); x.moveTo(wpx(0.59), wpy(0.46)); x.quadraticCurveTo(wpx(0.71), wpy(0.3), wpx(0.57), wpy(0.02)); x.stroke(); // apex
      x.lineWidth = 58; x.beginPath(); x.moveTo(wpx(0.46), wpy(-0.05)); x.quadraticCurveTo(wpx(0.56), wpy(-0.3), wpx(0.2), wpy(-0.47)); x.stroke();  // hindwing margin
      x.filter = 'blur(1px)';
      // venation: curved veins from the base, plus the closed discal cell
      x.strokeStyle = 'rgba(6,10,34,.55)'; x.lineWidth = 2.2;
      for (let i = 0; i < 11; i++) {
        const a = 0.95 - i * 0.2, bend = 0.06 * Math.sin(i * 1.7);
        x.beginPath(); x.moveTo(wpx(0.03), wpy(0));
        x.bezierCurveTo(wpx(0.18), wpy(0.05 * Math.sin(a) + bend), wpx(0.4 * Math.cos(a) + 0.08), wpy(0.4 * Math.sin(a) - bend), wpx(0.76 * Math.cos(a)), wpy(0.76 * Math.sin(a)));
        x.stroke();
      }
      x.filter = 'blur(1.5px)';
      x.fillStyle = 'rgba(236,240,250,.92)';   // white submarginal spots in the black border
      [[0.6, 0.38], [0.635, 0.3], [0.625, 0.22], [0.6, 0.14], [0.47, -0.12], [0.45, -0.22], [0.38, -0.32], [0.28, -0.41]].forEach(([sx, sy], i) => { x.beginPath(); x.ellipse(wpx(sx), wpy(sy), 8 - i * 0.5, 6 - i * 0.4, rand() * 3, 0, Math.PI * 2); x.fill(); });
      x.filter = 'none';
    },
  });
}

function morphoUnderTexture() {
  return pixelTexture(WING.S, WING.S, (u, v, out) => {
    const n = fbm(u * 9, v * 9, { oct: 4, s: 141 });
    mix3(out, [86, 62, 40], [132, 100, 66], n);
    const k = 0.9 + 0.12 * (0.5 + 0.5 * Math.sin((u * 0.8 + v * 0.2) * 1100 + n * 6)); out[0] *= k; out[1] *= k; out[2] *= k;
  }, { after: (x, W, H) => {
    x.filter = 'blur(2px)';
    // pale and dark bands
    x.strokeStyle = 'rgba(160,120,80,.6)'; x.lineWidth = 26;
    for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(wpx(0), wpy(0), wpx(0.18 + i * 0.13), -1.4, 1.4); x.stroke(); }
    x.strokeStyle = 'rgba(40,26,14,.5)'; x.lineWidth = 10;
    for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(wpx(0), wpy(0), wpx(0.25 + i * 0.13), -1.4, 1.4); x.stroke(); }
    // eyespots (ocelli): yellow ring, black ring, white pupil
    const spot = (sx, sy, r) => {
      const cx = wpx(sx), cy = wpy(sy);
      x.fillStyle = '#e8b64a'; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
      x.fillStyle = '#2a1a10'; x.beginPath(); x.arc(cx, cy, r * 0.75, 0, 7); x.fill();
      x.fillStyle = '#c8783a'; x.beginPath(); x.arc(cx, cy, r * 0.55, 0, 7); x.fill();
      x.fillStyle = '#f6f1e6'; x.beginPath(); x.arc(cx - r * 0.12, cy - r * 0.12, r * 0.18, 0, 7); x.fill();
    };
    spot(0.45, 0.3, 30); spot(0.52, 0.18, 22); spot(0.3, -0.15, 34); spot(0.36, -0.26, 26); spot(0.22, -0.33, 30);
    x.filter = 'none';
  } });
}

function morphoWing(points) {
  const s = new THREE.Shape(); s.moveTo(...points[0]);
  for (let i = 1; i < points.length; i += 3) s.bezierCurveTo(...points[i], ...points[i + 1], ...points[i + 2]);
  const geo = new THREE.ShapeGeometry(s, 40);
  const p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const X = p.getX(i), Y = p.getY(i);
    uv.setXY(i, X / WING.X, Y + 0.5);
    p.setZ(i, 0.035 * Math.sin((X / WING.X) * Math.PI) + 0.02 * X * X);   // gentle camber
  }
  geo.computeVertexNormals();
  return geo;
}

function buildMorpho() {
  const g = new THREE.Group();
  const topMat = new THREE.MeshPhysicalMaterial({
    map: morphoTopTexture(), side: THREE.FrontSide, roughness: 0.35, metalness: 0,
    iridescence: 0.35, iridescenceIOR: 1.4, iridescenceThicknessRange: [300, 420], envMapIntensity: 0.7,
    clearcoat: 0.15, clearcoatRoughness: 0.35,
  });
  const underMat = new THREE.MeshStandardMaterial({ map: morphoUnderTexture(), side: THREE.BackSide, roughness: 0.75 });
  // forewing: straight costa, pointed apex, slightly concave outer margin
  const fore = morphoWing([[0, 0.02], [0.14, 0.2], [0.4, 0.4], [0.62, 0.46], [0.7, 0.4], [0.64, 0.18], [0.56, 0.0], [0.38, -0.04], [0.14, -0.03], [0.01, -0.01]]);
  // hindwing: rounded, slightly scalloped
  const hind = morphoWing([[0.01, -0.02], [0.22, 0.0], [0.42, -0.02], [0.5, -0.12], [0.56, -0.26], [0.42, -0.46], [0.24, -0.47], [0.1, -0.42], [0.03, -0.24], [0.01, -0.03]]);
  const wings = [];
  for (const s of [1, -1]) {
    const pivot = new THREE.Group();
    for (const geo of [fore, hind]) { pivot.add(new THREE.Mesh(geo, topMat)); pivot.add(new THREE.Mesh(geo, underMat)); }
    pivot.scale.x = s; pivot.position.x = s * 0.025;
    g.add(pivot); wings.push(pivot);
  }
  // body: furry thorax, segmented abdomen, head with large compound eyes
  const fur = new THREE.MeshPhysicalMaterial({ color: '#1e1813', roughness: 0.95, sheen: 0.6, sheenColor: new THREE.Color('#6e5c48'), sheenRoughness: 0.6, envMapIntensity: 0.6 });
  const thorax = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), fur); thorax.scale.set(0.045, 0.085, 0.045); thorax.position.y = 0.0; g.add(thorax);
  const abdGeo = new THREE.CapsuleGeometry(0.026, 0.24, 8, 16);
  { const p = abdGeo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); const k = (0.6 + 0.4 * (1 - Math.abs(y + 0.03) / 0.16)) * (1 + 0.06 * Math.sin(y * 120)); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } abdGeo.computeVertexNormals(); }
  const abdomen = new THREE.Mesh(abdGeo, fur); abdomen.position.y = -0.2; g.add(abdomen);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.035, 20, 16), fur); head.position.y = 0.11; g.add(head);
  const eyeMat = new THREE.MeshPhysicalMaterial({ color: '#3a3524', roughness: 0.25, clearcoat: 1 });
  const legMat = new THREE.MeshStandardMaterial({ color: '#1d1712', roughness: 0.7 });
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.022, 16, 12), eyeMat); e.position.set(s * 0.026, 0.12, 0.012); g.add(e);
    // clubbed antennae
    const ant = new THREE.CatmullRomCurve3([new THREE.Vector3(s * 0.012, 0.14, 0.01), new THREE.Vector3(s * 0.07, 0.3, 0.04), new THREE.Vector3(s * 0.14, 0.45, 0.06)]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(ant, 20, 0.0035, 6), legMat));
    const club = new THREE.Mesh(new THREE.CapsuleGeometry(0.007, 0.02, 4, 8), legMat); club.position.copy(ant.getPoint(1)); club.lookAt(ant.getPoint(0.9)); club.rotateX(Math.PI / 2); g.add(club);
    // legs tucked under the thorax
    for (let k = 0; k < 3; k++) {
      const a = new THREE.Vector3(s * 0.02, 0.03 - k * 0.04, -0.03);
      g.add(limb([a, a.clone().add(new THREE.Vector3(s * 0.07, -0.01, -0.03)), a.clone().add(new THREE.Vector3(s * 0.1, -0.06 - k * 0.02, -0.05))], 0.004, 0.0025, legMat, 10));
    }
  }
  // coiled proboscis
  const coil = [];
  for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 4; const r = 0.015 * (1 - i / 50); coil.push(new THREE.Vector3(0, 0.09 + Math.sin(a) * r, 0.035 + Math.cos(a) * r)); }
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coil), 60, 0.0022, 5), legMat));

  g.userData.animate = (t) => { const a = 0.5 + Math.sin(t * 2.2) * 0.38; wings[0].rotation.y = -a; wings[1].rotation.y = a; };
  g.userData.animate(0);
  g.rotation.set(-0.55, 0, 0.1);
  g.position.y = 0.05;
  g.scale.setScalar(1.12);
  return g;
}

/* ------------------------------------------------------------------ 06 FERN */

function spiralCurve(origin, h, turns, r0, plane = 1) {
  // straight-ish stem then logarithmic coil
  const pts = [];
  for (let i = 0; i <= 10; i++) pts.push(new THREE.Vector3(origin.x + Math.sin(i * 0.3) * 0.02, origin.y + (i / 10) * h, origin.z));
  const top = pts[pts.length - 1];
  const N = 70;
  for (let i = 1; i <= N; i++) {
    const t = i / N;
    const a = t * turns * Math.PI * 2;
    const r = r0 * Math.exp(-t * 2.4);
    // circle starting at top, curling forward/down
    const cx = top.x + plane * (r0 - r * Math.cos(a));
    const cy = top.y + r * Math.sin(a);
    pts.push(new THREE.Vector3(cx, cy, top.z));
  }
  return new THREE.CatmullRomCurve3(pts);
}

function buildFern() {
  const g = new THREE.Group();
  const green = new THREE.Color('#3b5e1f'), lime = new THREE.Color('#5c8030'), brown = new THREE.Color('#5a3f24');
  const fuzz = pixelTexture(512, 64, (u, v, out) => { const n = fbm(u * 90, v * 12, { oct: 3, s: 161, px: 90, py: 12 }); const g = 190 + n * 65; out[0] = out[1] = out[2] = g; });
  const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, map: fuzz, bumpMap: fuzz, bumpScale: 1.5, roughness: 0.7, sheen: 0.6, sheenColor: new THREE.Color('#c9d8a6'), sheenRoughness: 0.6 });
  const leafletMat = new THREE.MeshPhysicalMaterial({ color: '#466d26', roughness: 0.65, side: THREE.DoubleSide, sheen: 0.4, sheenColor: new THREE.Color('#bcd39a') });

  const chaffMat = new THREE.MeshStandardMaterial({ color: '#6e4524', roughness: 0.85, side: THREE.DoubleSide, transparent: true, opacity: 0.92 });
  const makeFiddlehead = (origin, h, r0, thick, plane, rotY) => {
    const grp = new THREE.Group();
    const curve = spiralCurve(new THREE.Vector3(0, 0, 0), h, 2.1, r0, plane);
    const geo = variableTube(curve, {
      segments: 220, radial: 14,
      radiusFn: (t) => thick * (t < 0.25 ? 1 : Math.max(0.12, Math.exp(-(t - 0.25) * 2.2))),
      colorFn: (t, a, v, c) => { c.copy(brown).lerp(green, smoothstep(0.0, 0.25, t)).lerp(lime, smoothstep(0.5, 1, t)); if (Math.sin(a * 6 + t * 200) > 0.9) c.multiplyScalar(0.85); },
      upHint: new THREE.Vector3(0, 0, 1),
    });
    grp.add(new THREE.Mesh(geo, mat));
    // tiny rolled pinnae along the coil
    for (let i = 0; i < 26; i++) {
      const t = 0.3 + (i / 26) * 0.6;
      const p = curve.getPointAt(t);
      for (const s of [-1, 1]) {
        const curl = new THREE.Mesh(new THREE.TorusGeometry(thick * 0.55 * Math.exp(-(t - 0.3) * 1.6), thick * 0.22 * Math.exp(-(t - 0.3) * 1.6), 6, 10, Math.PI * 1.5), leafletMat);
        curl.position.copy(p).add(new THREE.Vector3(0, 0, s * thick * 1.15));
        curl.rotation.set(0, 0, t * 20);
        grp.add(curl);
      }
    }
    // brown chaffy scales on the lower stalk
    for (let i = 0; i < 40; i++) {
      const t = rand() * 0.3; const p = curve.getPointAt(t); const a = rand() * Math.PI * 2;
      const flake = new THREE.Mesh(new THREE.ConeGeometry(thick * 0.35, thick * 1.2, 3), chaffMat);
      flake.position.copy(p).add(new THREE.Vector3(Math.cos(a) * thick, 0, Math.sin(a) * thick));
      flake.rotation.set(Math.sin(a) * 0.9, a, -Math.cos(a) * 0.9); flake.scale.z = 0.25;
      grp.add(flake);
    }
    grp.position.copy(origin);
    grp.rotation.y = rotY;
    return grp;
  };
  g.add(makeFiddlehead(new THREE.Vector3(0, -0.8, 0), 0.85, 0.24, 0.06, 1, 0.2));
  g.add(makeFiddlehead(new THREE.Vector3(-0.25, -0.8, 0.12), 0.45, 0.15, 0.04, -1, -0.6));
  g.add(makeFiddlehead(new THREE.Vector3(0.28, -0.8, -0.1), 0.3, 0.11, 0.032, 1, 1.4));

  // a half-unfurled frond in the back
  const frondCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0.1, -0.8, -0.3), new THREE.Vector3(0.3, -0.3, -0.35), new THREE.Vector3(0.55, 0.15, -0.3), new THREE.Vector3(0.62, 0.35, -0.2), new THREE.Vector3(0.55, 0.42, -0.12)]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(frondCurve, 40, 0.014, 6), new THREE.MeshStandardMaterial({ color: '#4d6f27', roughness: 0.7 })));
  const lf = new THREE.Shape(); lf.moveTo(0, 0); lf.quadraticCurveTo(0.03, 0.06, 0, 0.14); lf.quadraticCurveTo(-0.03, 0.06, 0, 0);
  const lgeo = new THREE.ShapeGeometry(lf, 6);
  for (let i = 0; i < 22; i++) {
    const t = 0.15 + (i / 22) * 0.8;
    const p = frondCurve.getPointAt(t); const T = frondCurve.getTangentAt(t);
    for (const s of [-1, 1]) {
      const l = new THREE.Mesh(lgeo, leafletMat);
      l.position.copy(p);
      l.lookAt(p.clone().add(new THREE.Vector3(0, 0, 1)));
      l.rotation.z = Math.atan2(T.y, T.x) - Math.PI / 2 + s * 1.2;
      l.scale.setScalar(1.3 - t * 0.9);
      g.add(l);
    }
  }
  // mossy ground
  const groundMap = pixelTexture(512, 256, (u, v, out) => {
    const m = smoothstep(0.4, 0.62, fbm(u * 28, v * 14, { oct: 5, s: 171, px: 28, py: 14 }));
    const n = fbm(u * 80, v * 40, { oct: 3, s: 173, px: 80, py: 40 });
    mix3(out, [70 + n * 30, 52 + n * 22, 36 + n * 16], [62 + n * 40, 92 + n * 46, 38 + n * 20], m);   // dark soil -> cushion moss
    if (hash2(Math.floor(u * 512), Math.floor(v * 256), 175) > 0.985) { out[0] = 150; out[1] = 118; out[2] = 70; }   // bits of leaf litter
  });
  const moss = new THREE.Mesh(new THREE.SphereGeometry(0.5, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ map: groundMap, bumpMap: groundMap, bumpScale: 4, roughness: 1 }));
  moss.scale.y = 0.18; moss.position.y = -0.82;
  g.add(moss);
  g.rotation.set(0.1, -0.4, 0);
  g.position.y = 0.06;
  return g;
}

/* ------------------------------------------------------------------ public */

const BUILDERS = { attach: buildGecko, protect: buildPangolin, regulate: buildLotus, move: buildWhale, conceal: buildMorpho, grow: buildFern };

export function buildSpecimen(key) {
  const fn = BUILDERS[key];
  const grp = fn ? fn() : new THREE.Group();
  grp.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
  const wrap = new THREE.Group();
  wrap.add(grp);
  wrap.userData.animate = grp.userData.animate;
  return wrap;
}

// Clear acrylic capsule: a thin transparent shell plus a fresnel rim, so the
// specimen inside stays crisp (no transmission blur) while the glass still reads.
export function glassMaterial({ frosted = false, tint = '#ffffff' } = {}) {
  return new THREE.MeshPhysicalMaterial({
    color: tint,
    metalness: 0,
    roughness: frosted ? 0.55 : 0.04,
    transparent: true,
    opacity: frosted ? 0.82 : 0.14,
    clearcoat: 1,
    clearcoatRoughness: frosted ? 0.4 : 0.03,
    envMapIntensity: frosted ? 1 : 2.2,
    depthWrite: false,
  });
}

function rimMaterial(strength = 1) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uStrength: { value: strength } },
    vertexShader: `varying vec3 vN; varying vec3 vV;
      void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `varying vec3 vN; varying vec3 vV; uniform float uStrength;
      void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
        float rim = pow(f, 2.6) * 0.75 + pow(f, 12.0) * 0.6;
        // soft window highlight
        vec3 h = normalize(vec3(-0.45, 0.6, 1.0));
        float spec = pow(max(dot(reflect(-normalize(vV), normalize(vN)), h), 0.0), 60.0) * 0.9;
        gl_FragColor = vec4(vec3(1.0), clamp((rim + spec) * uStrength, 0.0, 1.0)); }`,
  });
}

// A complete capsule: glass shell + seam ring + specimen inside.
export function buildCapsule(key, radius, { frosted = false, tint } = {}) {
  const group = new THREE.Group();
  const sphere = new THREE.SphereGeometry(radius, 64, 48);
  const back = new THREE.Mesh(sphere, new THREE.MeshPhysicalMaterial({ color: '#ffffff', side: THREE.BackSide, transparent: true, opacity: frosted ? 0.5 : 0.06, roughness: 0.1, depthWrite: false }));
  back.renderOrder = 1;
  group.add(back);
  const shell = new THREE.Mesh(sphere, glassMaterial({ frosted, tint }));
  shell.renderOrder = 2;
  group.add(shell);
  const rim = new THREE.Mesh(sphere, rimMaterial(frosted ? 0.5 : 1));
  rim.renderOrder = 3;
  rim.raycast = () => {};
  group.add(rim);
  // subtle seam like a two-part capsule
  const seam = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.998, radius * 0.01, 8, 96), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.15, transparent: true, opacity: 0.5, depthWrite: false }));
  seam.renderOrder = 2;
  seam.raycast = () => {};
  seam.rotation.x = Math.PI / 2;
  group.add(seam);
  let specimen = null;
  if (key) {
    specimen = buildSpecimen(key);
    specimen.scale.setScalar(radius * 0.9);
    group.add(specimen);
  }
  group.userData = { shell, specimen, radius };
  return group;
}
