// ADAPTED — claw machine home page.
// Steer the claw, grab a capsule, and the issue inside opens for reading.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BOOKS } from './js/books-data.js';
import { buildCapsule } from './js/specimens.js?v=20261210b';

const $ = (s) => document.querySelector(s);
const stage = $('#stage');
const toast = $('#toast');
// Article/page links are switched off while the home page is being worked on. Set to true to re-enable.
const LINKS_ON = true;
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ------------------------------------------------------------- renderer */
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#ecebe8');
const pmrem = new THREE.PMREMGenerator(renderer);
// Studio environment: the stock room plus tall softbox strips and a dark flag in front of the machine,
// so flat steel panels pick up crisp light/dark bands the way polished chrome does.
const envScene = new RoomEnvironment(renderer);
{
  const strip = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5, 5.2) });
  const flag = new THREE.MeshBasicMaterial({ color: '#5d6066', side: THREE.DoubleSide });
  const add = (mat, w, h, x, y, z, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(x, y, z); m.rotation.y = ry; envScene.add(m); };
  add(flag, 6, 4.5, 0.6, -2.8, 6.5, Math.PI);     // soft dark band in front, low down (cabinet picks it up)
  add(strip, 0.9, 9, -3.6, 2, 6.0, Math.PI - 0.5); // key softbox, front-left
  add(strip, 0.5, 9, 3.4, 2, 6.2, Math.PI + 0.5);  // rim softbox, front-right
  add(strip, 8, 0.6, 0, 6.5, 3, Math.PI);          // overhead strip
}
scene.environment = pmrem.fromScene(new RoomEnvironment(renderer), 0.04).texture; // room, walls, capsules
const studioEnv = pmrem.fromScene(envScene, 0.04).texture;                       // machine metal only

const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
const camTarget = new THREE.Vector3(0, 4.15, 0);

scene.add(new THREE.HemisphereLight('#ffffff', '#d8d4cc', 0.9));
const key = new THREE.DirectionalLight('#ffffff', 1.6);
key.position.set(3, 9, 6);
scene.add(key);

/* ------------------------------------------------------------- textures */
function brushedTexture(w = 512, h = 512, vertical = false) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const x = cv.getContext('2d');
  // satin stainless: an even, cool grey with only a faint, fine grain (soft reflections do the rest)
  x.fillStyle = '#d4d7da'; x.fillRect(0, 0, w, h);
  for (let i = 0; i < 1800; i++) {
    const v = 195 + Math.random() * 60;
    x.strokeStyle = `rgba(${v},${v},${v + 2},${0.03 + Math.random() * 0.06})`;
    x.lineWidth = 0.5 + Math.random() * 0.8;
    const p = Math.random() * (vertical ? w : h);
    x.beginPath();
    if (vertical) { x.moveTo(p, 0); x.lineTo(p + (Math.random() - 0.5) * 4, h); }
    else { x.moveTo(0, p); x.lineTo(w, p + (Math.random() - 0.5) * 4); }
    x.stroke();
  }
  const t = new THREE.CanvasTexture(cv);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function radialShadowTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const x = cv.getContext('2d');
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(0,0,0,0.55)'); g.addColorStop(0.5, 'rgba(0,0,0,0.2)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(cv);
}
const shadowTex = radialShadowTexture();
function blobShadow(w, d, opacity = 1) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

/* ------------------------------------------------------------- room */
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: '#e8e7e4', roughness: 0.9, metalness: 0.0 }));
floor.rotation.x = -Math.PI / 2;
scene.add(floor);
const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 20), new THREE.MeshStandardMaterial({ color: '#efeeeb', roughness: 0.95 }));
wall.position.set(0, 10, -4.5);
scene.add(wall);
const skirting = new THREE.Mesh(new THREE.BoxGeometry(40, 0.25, 0.06), new THREE.MeshStandardMaterial({ color: '#f6f5f2', roughness: 0.6 }));
skirting.position.set(0, 0.125, -4.47);
scene.add(skirting);

/* ------------------------------------------------------------- machine */
const W = 5.0, D = 2.9;              // outer footprint
const BASE_H = 2.8;                  // lower cabinet
const GLASS_H = 3.2;                 // glass section
const HEAD_H = 0.75;                 // header box
const FLOOR_Y = BASE_H;              // inside floor of the play area
const TOP_Y = BASE_H + GLASS_H;
const INNER = { x0: -W / 2 + 0.15, x1: W / 2 - 0.15, z0: -D / 2 + 0.15, z1: D / 2 - 0.15 };
const CHUTE = { x0: 1.25, x1: INNER.x1, z0: 0.05, z1: INNER.z1, cx: 1.8, cz: 0.68 };

const brushed = brushedTexture();
const brushedV = brushedTexture(512, 512, true);
// polished satin stainless (after the reference): low roughness so the room reflects as soft
// light-and-shadow bands, with a little anisotropy for the brushed stretch of the highlights
// polished, near-chrome stainless: same mirror-like reflectivity as the joystick and button
const steelFinish = { envMap: studioEnv, color: '#eceef1', metalness: 1, roughness: 0.13, envMapIntensity: 1.1, anisotropy: 0.2, anisotropyRotation: Math.PI / 2 };
const metal = new THREE.MeshPhysicalMaterial({ ...steelFinish, map: brushed });
const metalV = new THREE.MeshPhysicalMaterial({ ...steelFinish, map: brushedV, anisotropyRotation: 0 });
const darkMetal = new THREE.MeshPhysicalMaterial({ ...steelFinish, color: '#c9cdd1', roughness: 0.14 }); // seams: a shade deeper than the panels
const postMetal = new THREE.MeshStandardMaterial({ envMap: studioEnv, color: '#dfe2e5', metalness: 1, roughness: 0.12 }); // posts + stand top: polished chrome-like
const chrome = new THREE.MeshStandardMaterial({ envMap: studioEnv, color: '#f4f5f7', metalness: 1, roughness: 0.12 });
const innerWhite = new THREE.MeshStandardMaterial({ color: '#f4f4f2', roughness: 0.85 });
const glass = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.02, metalness: 0, transparent: true, opacity: 0.08, clearcoat: 1, envMapIntensity: 1.6, depthWrite: false, side: THREE.DoubleSide });

const machine = new THREE.Group();
scene.add(machine);

const box = (w, h, d, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); machine.add(m); return m; };

// lower cabinet
box(W, BASE_H - 0.12, D, [metal, metal, metal, metal, metalV, metal], 0, (BASE_H - 0.12) / 2 + 0.12, 0); // vertical grain on the front, like the reference
box(W + 0.04, 0.06, D + 0.04, darkMetal, 0, BASE_H - 0.03, 0); // seam
// feet
for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
  const f = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.12, 20), chrome);
  f.position.set(sx * (W / 2 - 0.3), 0.06, sz * (D / 2 - 0.3));
  machine.add(f);
}
// inside floor of play area
box(W - 0.1, 0.04, D - 0.1, innerWhite, 0, FLOOR_Y + 0.02, 0);
// corner posts
const postW = 0.12;
for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(postW, GLASS_H, postW, postMetal, sx * (W / 2 - postW / 2), FLOOR_Y + GLASS_H / 2, sz * (D / 2 - postW / 2));
// header box
const header = new THREE.Mesh(new THREE.BoxGeometry(W, HEAD_H, D), [metal, metal, metal, metal, metalV, metal]);   // same brushed steel as the cabinet front
header.position.set(0, TOP_Y + HEAD_H / 2, 0);
machine.add(header);
// header lip
box(W + 0.06, 0.05, D + 0.06, darkMetal, 0, TOP_Y + 0.025, 0);
// glass panels (front, back, sides)
const gp = (w, h, x, y, z, ry = 0) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glass); m.position.set(x, y, z); m.rotation.y = ry; m.renderOrder = 10; machine.add(m); };
gp(W - postW * 2, GLASS_H, 0, FLOOR_Y + GLASS_H / 2, D / 2 - 0.05);
gp(D - postW * 2, GLASS_H, -W / 2 + 0.05, FLOOR_Y + GLASS_H / 2, 0, Math.PI / 2);
gp(D - postW * 2, GLASS_H, W / 2 - 0.05, FLOOR_Y + GLASS_H / 2, 0, Math.PI / 2);
// back panel: brushed metal inside (like the reference) with soft light strip
box(W - 0.2, GLASS_H, 0.04, new THREE.MeshStandardMaterial({ color: '#f1f1ef', roughness: 0.7 }), 0, FLOOR_Y + GLASS_H / 2, -D / 2 + 0.06);
const lightStrip = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.6, 0.05), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
lightStrip.position.set(0, TOP_Y - 0.08, 0); lightStrip.rotation.x = Math.PI / 2; machine.add(lightStrip);

// prize chute: clear acrylic divider box in front-right corner
const acrylic = new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transparent: true, opacity: 0.18, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide });
const chuteH = 1.0;
const cw = CHUTE.x1 - CHUTE.x0, cd = CHUTE.z1 - CHUTE.z0;
const wallA = new THREE.Mesh(new THREE.BoxGeometry(0.03, chuteH, cd), acrylic); wallA.position.set(CHUTE.x0, FLOOR_Y + chuteH / 2, CHUTE.cz + 0.0); machine.add(wallA);
const wallB = new THREE.Mesh(new THREE.BoxGeometry(cw, chuteH, 0.03), acrylic); wallB.position.set(CHUTE.cx + 0.0, FLOOR_Y + chuteH / 2, CHUTE.z0); machine.add(wallB);
const hole = new THREE.Mesh(new THREE.PlaneGeometry(cw - 0.08, cd - 0.08), new THREE.MeshBasicMaterial({ color: '#2b2d30' }));
hole.rotation.x = -Math.PI / 2; hole.position.set(CHUTE.cx, FLOOR_Y + 0.045, CHUTE.cz); machine.add(hole);


// control pedestal (front-left), joystick + button
const ped = new THREE.Group(); machine.add(ped);
ped.position.set(-1.15, 0, D / 2 + 0.42);
const pedBody = new THREE.Mesh(new THREE.BoxGeometry(1.25, 2.25, 0.85), [metal, metal, metal, metal, metalV, metal]); pedBody.position.y = 1.125; ped.add(pedBody);
const pedTop = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.06, 0.9), postMetal); pedTop.position.y = 2.28; ped.add(pedTop);
const door = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.0, 0.02), new THREE.MeshPhysicalMaterial({ ...steelFinish, color: '#e2e5e8', map: brushedV, anisotropyRotation: 0 })); door.position.set(0, 1.15, 0.435); ped.add(door);
const doorEdge = new THREE.Mesh(new THREE.BoxGeometry(0.89, 1.04, 0.01), new THREE.MeshBasicMaterial({ color: '#8a8e93' })); doorEdge.position.set(0, 1.15, 0.428); ped.add(doorEdge);
const coin = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.03), darkMetal); coin.position.set(-0.12, 1.25, 0.45); ped.add(coin);
const lock = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.03, 20), chrome); lock.rotation.x = Math.PI / 2; lock.position.set(0.22, 1.25, 0.45); ped.add(lock);
const stickBase = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.06, 24), chrome); stickBase.position.set(-0.28, 2.34, 0.05); ped.add(stickBase);
const stick = new THREE.Group(); stick.position.copy(stickBase.position); ped.add(stick);
const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.32, 12), chrome); shaft.position.y = 0.16; stick.add(shaft);
const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 24, 16), chrome); knob.scale.y = 1.25; knob.position.y = 0.34; stick.add(knob);
const btnBase = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.05, 32), chrome); btnBase.position.set(0.28, 2.335, 0.05); ped.add(btnBase);
const btn = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 32), new THREE.MeshPhysicalMaterial({ color: '#e6e9ec', metalness: 1, roughness: 0.18 })); btn.position.set(0.28, 2.375, 0.05); ped.add(btn);
const pedShadow = blobShadow(2.0, 1.6, 0.6); pedShadow.position.set(ped.position.x, 0.005, ped.position.z); scene.add(pedShadow);
const machShadow = blobShadow(W * 1.6, D * 1.8, 0.8); machShadow.position.set(0, 0.004, 0); scene.add(machShadow);

/* ------------------------------------------------------------- gantry + claw */
const gantry = new THREE.Group(); machine.add(gantry);
const railY = TOP_Y - 0.18;
for (const sz of [-1, 1]) { const r = new THREE.Mesh(new THREE.BoxGeometry(W - 0.3, 0.07, 0.07), chrome); r.position.set(0, railY, sz * (D / 2 - 0.22)); gantry.add(r); }
const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, D - 0.4), chrome); bridge.position.y = railY - 0.07; gantry.add(bridge);
const carriage = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.3), new THREE.MeshStandardMaterial({ color: '#d9dbde', metalness: 0.7, roughness: 0.3 }));
carriage.position.y = railY - 0.2; machine.add(carriage);
const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 6), new THREE.MeshStandardMaterial({ color: '#333' }));
machine.add(cable);

const claw = new THREE.Group(); machine.add(claw);
const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.26, 24), chrome); hub.position.y = 0.13; claw.add(hub);
const hubCap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.08, 24), darkMetal); hubCap.position.y = 0.3; claw.add(hubCap);
const prongs = [];
const prongCurve = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.12, -0.14, 0), new THREE.Vector3(0.2, -0.36, 0), new THREE.Vector3(0.16, -0.55, 0), new THREE.Vector3(0.06, -0.64, 0)]);
const prongGeo = new THREE.TubeGeometry(prongCurve, 40, 0.018, 8);
for (let i = 0; i < 3; i++) {
  const pivot = new THREE.Group();
  pivot.rotation.y = (i / 3) * Math.PI * 2;
  const arm = new THREE.Group(); arm.position.x = 0.09; pivot.add(arm);
  const m = new THREE.Mesh(prongGeo, chrome); arm.add(m);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), chrome); tip.position.copy(prongCurve.getPoint(1)); arm.add(tip);
  claw.add(pivot); prongs.push(arm);
}
function setClawOpen(k) { // k: 0 closed, 1 open
  for (const a of prongs) a.rotation.z = THREE.MathUtils.lerp(0.18, -0.42, k);
}

/* ------------------------------------------------------------- capsules */
const R = 0.42;
const S = 0.86;
const xs = [-1.9, -1.9 + S, -1.9 + 2 * S, -1.9 + 3 * S];
const zs = [-0.9, -0.9 + S, -0.9 + 2 * S];
const rowsB = zs.map((z) => xs.map((x) => new THREE.Vector3(x, FLOOR_Y + 0.04 + R, z)));
const topY = FLOOR_Y + 0.04 + R + Math.sqrt((2 * R) ** 2 - 2 * (S / 2) ** 2);
const hollow = (i, j) => new THREE.Vector3((xs[i] + xs[i + 1]) / 2, topY, (zs[j] + zs[j + 1]) / 2);
// Issue capsules go where they're most visible: the whole front row + two on top.
const issueSlots = [...rowsB[2], hollow(0, 1), hollow(2, 1)];
const fillerSlots = [...rowsB[0], ...rowsB[1], hollow(1, 1), hollow(0, 0), hollow(2, 0)];
const slotOrder = [4, 0, 1, 5, 2, 3];
const capsules = [];
const tints = ['#f7f6f2', '#eaeef2', '#f3ede5', '#eef2ea'];
BOOKS.forEach((book, i) => {
  const c = buildCapsule(book.key, R);
  c.position.copy(issueSlots[slotOrder[i]]);
  c.rotation.set(Math.random() * 0.4, Math.random() * Math.PI * 2, Math.random() * 0.4);
  c.userData.book = book;
  c.userData.home = c.position.clone();
  c.userData.spin = (Math.random() - 0.5) * 0.25;
  machine.add(c); capsules.push(c);
});
fillerSlots.forEach((p, i) => {
  const c = buildCapsule(null, R, { frosted: true, tint: tints[i % tints.length] });
  c.position.copy(p);
  c.userData.filler = 7 + (i % 6);
  c.userData.home = c.position.clone();
  machine.add(c); capsules.push(c);
});
for (const c of capsules) {
  const sh = blobShadow(R * 2.4, R * 2.4, c.position.y < topY - 0.1 ? 0.55 : 0.0);
  sh.position.set(c.position.x, FLOOR_Y + 0.045, c.position.z);
  machine.add(sh); c.userData.shadow = sh;
}

/* ------------------------------------------------------------- state */
const LIMITS = { x0: INNER.x0 + 0.3, x1: INNER.x1 - 0.25, z0: INNER.z0 + 0.3, z1: INNER.z1 - 0.3 };
const HOME = new THREE.Vector3(CHUTE.cx, 0, CHUTE.cz);
const IDLE_Y = TOP_Y - 0.95;
const st = {
  x: HOME.x, z: HOME.z, y: IDLE_Y, open: 1,
  mode: 'idle', t: 0, target: null, held: null, dropY: 0, auto: null, slipAt: 0,
  input: { x: 0, z: 0 }, credits: Infinity,
};
setClawOpen(1);

function showToast(msg, ms = 2200) {
  toast.textContent = msg; toast.classList.add('show');
  clearTimeout(showToast._t); showToast._t = setTimeout(() => toast.classList.remove('show'), ms);
}

function pickTarget() {
  let best = null;
  for (const c of capsules) {
    if (c.userData.gone) continue;
    const d = Math.hypot(c.position.x - st.x, c.position.z - st.z);
    if (d < R * 0.85 && (!best || c.position.y > best.position.y)) best = c;
  }
  return best;
}

function startDrop() {
  if (st.mode !== 'idle' && st.mode !== 'auto') return;
  st.target = pickTarget();
  st.dropY = st.target ? st.target.position.y + R * 0.45 : FLOOR_Y + 0.7;
  st.mode = 'drop';
  btn.position.y = 2.355; setTimeout(() => (btn.position.y = 2.375), 160);
  $('#grab').classList.add('pressed'); setTimeout(() => $('#grab').classList.remove('pressed'), 160);
  updateStatus('Dropping…');
}

function autopilotTo(capsule) {
  if (st.mode !== 'idle') return;
  st.auto = capsule;
  st.mode = 'auto';
  updateStatus(capsule.userData.book ? `Going for Issue ${capsule.userData.book.issue}…` : 'Going for it…');
}

function updateStatus(s) { $('#status').textContent = s; }

/* ------------------------------------------------------------- input */
const keys = new Set();
window.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;   // leave browser shortcuts (⌘← etc.) alone
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a', 'd', 'w', 's', 'A', 'D', 'W', 'S'].includes(e.key)) { keys.add(e.key.toLowerCase()); e.preventDefault(); }
  // Space/Enter drop the claw, except on a focused link or button (STORE, ABOUT, the issue list, Grab), which keep their own action
  if (e.key === ' ' || e.key === 'Enter') { if (e.target.closest?.('a, button')) return; e.preventDefault(); startDrop(); }
  if (e.key === 't' || e.key === 'T') shake();
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());   // a key held while switching away never sends keyup

// on-screen joystick
const joy = $('#joy'), nub = $('#joy-nub');
let joyId = null;
joy.addEventListener('pointerdown', (e) => { joyId = e.pointerId; joy.setPointerCapture(e.pointerId); moveJoy(e); });
joy.addEventListener('pointermove', (e) => { if (e.pointerId === joyId) moveJoy(e); });
const endJoy = () => { joyId = null; st.input.x = st.input.z = 0; nub.style.transform = 'translate(-50%,-50%)'; };
joy.addEventListener('pointerup', endJoy); joy.addEventListener('pointercancel', endJoy);
function moveJoy(e) {
  const r = joy.getBoundingClientRect();
  let dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
  let dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
  const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
  st.input.x = dx; st.input.z = dy;
  nub.style.transform = `translate(calc(-50% + ${dx * 28}px), calc(-50% + ${dy * 28}px))`;
}
$('#grab').addEventListener('click', startDrop);

// hover + click on capsules
const ray = new THREE.Raycaster();
const ptr = new THREE.Vector2();
let hovered = null;
const shells = () => capsules.filter((c) => !c.userData.gone).map((c) => c.userData.shell);
function hit(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ptr, camera);
  const h = ray.intersectObjects(shells(), false)[0];
  return h ? capsules.find((c) => c.userData.shell === h.object) : null;
}
renderer.domElement.addEventListener('pointermove', (e) => {
  mouse.x = (e.clientX / window.innerWidth) * 2 - 1; mouse.y = (e.clientY / window.innerHeight) * 2 - 1;
  const c = hit(e);
  setHover(c);
});
renderer.domElement.addEventListener('pointerleave', () => setHover(null));
renderer.domElement.addEventListener('click', (e) => { const c = hit(e); if (c) autopilotTo(c); });
// double-click the machine (not a capsule) to give it a shake
renderer.domElement.addEventListener('dblclick', (e) => { if (!hit(e)) shake(); });

/* ------------------------------------------------------------- shake */
// The cabinet rocks, every capsule hops and lands back in its spot, and the specimens spin.
let shakeT = -1, shakes = 0;
function shake() {
  if (st.mode !== 'idle' || shakeT >= 0) return;
  shakeT = 0; shakes++;
  if (shakes === 1) showToast('Tilt!', 1200);
  else if (shakes === 5) showToast('Careful — the specimens are getting dizzy.', 2200);
  if (reduceMotion) { shakeT = -1; return; }
  for (const c of capsules) {
    const u = c.userData;
    if (u.gone || u.falling) continue;
    u.falling = { vy: 1.4 + Math.random() * 2.4 };
    u.boost = 6 + Math.random() * 6;
    u.tumble = (Math.random() - 0.5) * 3;
    if (u.rz0 === undefined) u.rz0 = c.rotation.z;
  }
}
function stepShake(dt) {
  if (shakeT < 0) return;
  shakeT += dt;
  const k = Math.exp(-shakeT * 4.5);
  machine.rotation.z = Math.sin(shakeT * 34) * 0.02 * k;
  machine.position.x = Math.sin(shakeT * 27 + 1) * 0.05 * k;
  if (shakeT > 1.6) { shakeT = -1; machine.rotation.z = 0; machine.position.x = 0; }
}

function setHover(c) {
  if (hovered === c) return;
  hovered = c;
  document.body.style.cursor = c ? 'pointer' : '';
  document.querySelectorAll('#index li').forEach((li) => li.classList.toggle('hot', !!c?.userData.book && li.dataset.key === c.userData.book.key));
}

// issue index (accessible list of every specimen)
const list = $('#index ol');
BOOKS.forEach((b) => {
  const li = document.createElement('li');
  li.dataset.key = b.key;
  li.style.setProperty('--a', b.colorA); li.style.setProperty('--b', b.colorB);
  li.innerHTML = `<button type="button"><span class="ix-n">${b.issue}</span><span class="ix-t">${b.name}</span></button>`;
  const cap = capsules.find((c) => c.userData.book === b);
  li.addEventListener('mouseenter', () => setHover(cap));
  li.addEventListener('mouseleave', () => setHover(null));
  li.querySelector('button').addEventListener('click', () => autopilotTo(cap));
  list.appendChild(li);
});
$('#skip').addEventListener('click', () => document.querySelector('#index button')?.focus());

/* ------------------------------------------------------------- open issue */
function openIssue(book, screenPos) {
  const wipe = $('#wipe');
  // the opener uses the issue's colours inverted from its pages (Conceal's pages are already flipped)
  const inv = book.key === 'conceal', bg = inv ? book.colorA : book.colorB, fg = inv ? book.colorB : book.colorA;
  wipe.style.setProperty('--a', bg);
  wipe.dataset.issue = book.key;
  wipe.style.setProperty('--x', screenPos.x + 'px');
  wipe.style.setProperty('--y', screenPos.y + 'px');
  wipe.innerHTML = `<div class="wipe-inner" style="color:${fg}"><strong>${[...book.name].map((c) => `<span>${c}</span>`).join('')}</strong></div>`;
  wipe.classList.add('go');
  setTimeout(() => { location.href = `read.html?issue=${book.key}`; }, reduceMotion ? 150 : 1100);
}
function toScreen(v) {
  const p = v.clone(); machine.localToWorld(p); p.project(camera);
  return { x: (p.x * 0.5 + 0.5) * window.innerWidth, y: (-p.y * 0.5 + 0.5) * window.innerHeight };
}

/* ------------------------------------------------------------- loop */
const mouse = new THREE.Vector2();
const clock = new THREE.Clock();
function approach(cur, target, speed, dt) { const d = target - cur; const s = speed * dt; return Math.abs(d) <= s ? target : cur + Math.sign(d) * s; }

function update(dt, t) {
  // movement input
  let ix = st.input.x, iz = st.input.z;
  if (keys.has('arrowleft') || keys.has('a')) ix -= 1;
  if (keys.has('arrowright') || keys.has('d')) ix += 1;
  if (keys.has('arrowup') || keys.has('w')) iz -= 1;
  if (keys.has('arrowdown') || keys.has('s')) iz += 1;
  ix = THREE.MathUtils.clamp(ix, -1, 1); iz = THREE.MathUtils.clamp(iz, -1, 1);
  stick.rotation.z = THREE.MathUtils.lerp(stick.rotation.z, -ix * 0.35, 0.2);
  stick.rotation.x = THREE.MathUtils.lerp(stick.rotation.x, iz * 0.35, 0.2);

  switch (st.mode) {
    case 'idle':
      if (ix || iz) {
        st.x = THREE.MathUtils.clamp(st.x + ix * 1.5 * dt, LIMITS.x0, LIMITS.x1);
        st.z = THREE.MathUtils.clamp(st.z + iz * 1.5 * dt, LIMITS.z0, LIMITS.z1);
      }
      break;
    case 'auto': {
      const c = st.auto;
      st.x = approach(st.x, c.position.x, 2.2, dt);
      st.z = approach(st.z, c.position.z, 2.2, dt);
      if (st.x === c.position.x && st.z === c.position.z) { st.mode = 'idle'; startDrop(); }
      break;
    }
    case 'drop':
      st.y = approach(st.y, st.dropY, 2.0, dt);
      if (st.y === st.dropY) { st.mode = 'close'; st.t = 0; }
      break;
    case 'close':
      st.t += dt; st.open = Math.max(0, 1 - st.t / 0.45);
      if (st.t > 0.55) {
        if (st.target) { st.held = st.target; st.slipAt = st.target.userData.filler ? IDLE_Y - 0.5 : Infinity; }
        st.mode = 'lift';
      }
      break;
    case 'lift':
      st.y = approach(st.y, IDLE_Y, 1.4, dt);
      if (st.held && st.y > st.slipAt) {
        // future issues slip out of the claw
        const c = st.held; st.held = null; c.userData.falling = { vy: 0 };
        showToast(`Issue ${String(c.userData.filler).padStart(2, '0')} slipped! It’s still in the works — try another capsule.`);
        st.open = 0.35;
      }
      if (st.y === IDLE_Y) {
        if (st.held?.userData.book) { st.mode = 'carry'; updateStatus('Got one!'); }
        else { st.mode = 'reopen'; st.t = 0; if (!st.target) showToast('Missed! Steer over a capsule and try again. (Double-click the machine to shake it.)'); }
      }
      break;
    case 'reopen':
      st.t += dt; st.open = Math.min(1, st.open + dt * 2.5);
      if (st.open === 1) { st.mode = 'idle'; updateStatus('Steer the claw, then press the grab button'); }
      break;
    case 'carry':
      st.x = approach(st.x, HOME.x, 1.8, dt); st.z = approach(st.z, HOME.z, 1.8, dt);
      if (st.x === HOME.x && st.z === HOME.z) { st.mode = 'release'; st.t = 0; }
      break;
    case 'release': {
      st.t += dt; st.open = Math.min(1, st.t / 0.3);
      if (st.t > 0.15 && st.held) {
        const c = st.held; st.held = null; c.userData.falling = { vy: 0, intoChute: true };
        c.userData.shadow.visible = false;
      }
      if (st.t > 0.4) { st.mode = 'wait'; }
      break;
    }
  }

  stepShake(dt);

  // follow claw
  carriage.position.set(st.x, railY - 0.2, st.z);
  bridge.position.x = st.x;
  claw.position.set(st.x, st.y, st.z);
  const cableTop = railY - 0.3, cableBot = st.y + 0.34;
  cable.scale.y = Math.max(0.01, cableTop - cableBot);
  cable.position.set(st.x, (cableTop + cableBot) / 2, st.z);
  setClawOpen(st.open);

  if (st.held) {
    st.held.position.set(st.x, st.y - R * 0.45, st.z);
    st.held.userData.shadow.visible = false;
  }

  for (const c of capsules) {
    const u = c.userData;
    if (u.specimen?.userData.animate) u.specimen.userData.animate(t);
    if (u.specimen && !reduceMotion) u.specimen.rotation.y += ((u.spin || 0.1) + (u.boost || 0)) * dt;
    if (u.boost) { u.boost = Math.max(0, u.boost - dt * 5); }
    if (u.tumble && u.falling && !u.falling.intoChute) c.rotation.z += u.tumble * dt;   // a little tumble while it's in the air
    else if (u.rz0 !== undefined && !u.falling) c.rotation.z += (u.rz0 - c.rotation.z) * Math.min(1, dt * 6);   // settle back upright
    if (c === hovered && !st.held) { c.scale.setScalar(THREE.MathUtils.lerp(c.scale.x, 1.06, 0.15)); }
    else c.scale.setScalar(THREE.MathUtils.lerp(c.scale.x, 1, 0.15));
    if (u.falling) {
      u.falling.vy -= 9.8 * dt;
      c.position.y += u.falling.vy * dt;
      if (u.falling.intoChute) {
        c.rotation.x += dt * 3;
        if (c.position.y < FLOOR_Y - R && !u.gone) {
          if (LINKS_ON) {
            u.gone = true; c.visible = false;
            openIssue(u.book, toScreen(new THREE.Vector3(CHUTE.cx, FLOOR_Y, CHUTE.cz)));
          } else {
            // articles are unlinked for now: drop the capsule back onto its spot and reset the machine
            c.position.set(u.home.x, u.home.y + 1.2, u.home.z);
            u.falling = { vy: 0 };
            st.mode = 'idle'; updateStatus('Steer the claw, then press the grab button');
          }
        }
      } else if (c.position.y <= u.home.y) {
        if (Math.abs(u.falling.vy) > 1.2) { u.falling.vy *= -0.3; c.position.y = u.home.y; }
        else { c.position.y = u.home.y; u.falling = null; u.tumble = 0; u.shadow.visible = true; }
      }
    }
  }

  // gentle camera parallax
  if (!reduceMotion) {
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, baseCam.x + mouse.x * 0.45, 0.04);
    camera.position.y = THREE.MathUtils.lerp(camera.position.y, baseCam.y - mouse.y * 0.25, 0.04);
  }
  camera.lookAt(camTarget);
}

const baseCam = new THREE.Vector3();
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  // frame the glass box + controls; back off on narrow screens
  const narrow = w < 760;
  const needH = 8.2, needW = narrow ? 5.8 : 6.4; // whole machine, header to feet
  const fovR = THREE.MathUtils.degToRad(camera.fov);
  const distH = needH / 2 / Math.tan(fovR / 2);
  const distW = needW / 2 / Math.tan(fovR / 2) / camera.aspect;
  const dist = Math.max(distH, distW);
  camTarget.set(0, 3.25, 0); // vertical middle of the machine
  baseCam.set(0, camTarget.y + 1.1, dist + D / 2);
  camera.position.copy(baseCam);
  // portrait screens: lift the machine up under the header so the controls
  // and issue list get the free space at the bottom instead of covering it
  const visH = 2 * dist * Math.tan(fovR / 2);
  const topPx = h / 2 - (3.45 / visH) * h; // where the machine's roof lands
  const lift = h > w * 1.15 ? Math.max(0, topPx - 72) : 0;
  if (lift) camera.setViewOffset(w, h, 0, lift, w, h); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  update(dt, clock.elapsedTime);
  renderer.render(scene, camera);
});
document.body.classList.add('ready');
updateStatus('Steer the claw, then press the grab button');
const wanted = new URLSearchParams(location.search).get('grab');
if (wanted) { const c = capsules.find((k) => k.userData.book?.key === wanted); if (c) setTimeout(() => autopilotTo(c), 400); }
