// Bloom's 3D lotus for the site hero. Same lotus as AppStore/lotus3d (the prototype with controls).
// mount(canvas, { getOpen, layout, still }) draws a lotus whose openness (0 bud … 1 full bloom)
// comes from getOpen() every frame. Returns { resize, start, stop }.
import * as THREE from './three.module.min.js';
import { Reflector } from './Reflector.js';

export function mount(canvas, { getOpen, layout, still = false }) {
const small = Math.min(innerWidth, innerHeight) < 600;


// ---------- renderer, scene, camera ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;


const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x0e2028, 6, 16);
const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 60);
const target = new THREE.Vector3(0, 0.3, 0);

// Sky: a soft teal gradient, lighter up and to the right, like the hero picture.
const sky = new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: {},
  vertexShader: `varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `varying vec3 p; void main(){
    float h = clamp(p.y*1.6+0.15, 0., 1.);
    vec3 low = vec3(0.055,0.125,0.157), mid = vec3(0.09,0.17,0.2), high = vec3(0.24,0.33,0.37);
    vec3 c = mix(low, mid, smoothstep(0.,0.35,h)); c = mix(c, high, smoothstep(0.35,1.,h));
    c += vec3(0.05,0.07,0.08) * smoothstep(0.2,1.,p.x) * h;
    gl_FragColor = vec4(c,1.); }`
}));
scene.add(sky);

// ---------- lights ----------
scene.add(new THREE.HemisphereLight(0xb8d4da, 0x1c3038, 1.3));
const key = new THREE.DirectionalLight(0xfff1e6, 2.2); key.position.set(2.5, 4, 3); scene.add(key);
const rim = new THREE.DirectionalLight(0xff9fbf, 1.6); rim.position.set(-3, 2.5, -3.5); scene.add(rim);
const glow = new THREE.PointLight(0xffc766, 0, 2.2, 1.6); glow.position.set(0, 0.55, 0); scene.add(glow);

// ---------- textures, drawn on canvases ----------
const PALETTES = {
  pink:    { base: '#fff6ee', mid: '#f7b8ca', tip: '#e0789a', sw: '#e58aa2' },
  white:   { base: '#fffdf8', mid: '#f6f1ea', tip: '#e8ddd6', sw: '#f4efe8' },
  blue:    { base: '#f4f8ff', mid: '#a9c4f2', tip: '#5d84d6', sw: '#7f9fe6' },
  golden:  { base: '#fffbe8', mid: '#f8dc8a', tip: '#e8b23d', sw: '#f2c469' },
  crimson: { base: '#ffe9ec', mid: '#ec7f94', tip: '#b8304f', sw: '#c8435f' },
  violet:  { base: '#fbf3ff', mid: '#cfb0ee', tip: '#9563cf', sw: '#a77fd8' },
};
function petalTexture(p) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 512, 0, 0); // canvas bottom = petal base
  grad.addColorStop(0, '#f2ecc0'); grad.addColorStop(0.08, p.base); grad.addColorStop(0.5, p.mid); grad.addColorStop(1, p.tip);
  g.fillStyle = grad; g.fillRect(0, 0, 256, 512);
  // deeper colour towards the edges
  const edge = g.createLinearGradient(0, 0, 256, 0);
  edge.addColorStop(0, p.tip + '88'); edge.addColorStop(0.22, p.tip + '00'); edge.addColorStop(0.78, p.tip + '00'); edge.addColorStop(1, p.tip + '88');
  g.fillStyle = edge; g.fillRect(0, 0, 256, 512);
  // fine veins fanning from the base
  g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 1.4;
  for (let i = -9; i <= 9; i++) {
    g.beginPath(); g.moveTo(128, 512);
    g.quadraticCurveTo(128 + i * 9, 300, 128 + i * 13, 10); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function padTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  const r = g.createRadialGradient(256, 256, 10, 256, 256, 256);
  r.addColorStop(0, '#5d8253'); r.addColorStop(0.7, '#3d6340'); r.addColorStop(1, '#2f5134');
  g.fillStyle = r; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = 'rgba(170,205,140,0.22)'; g.lineWidth = 2;
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2;
    g.beginPath(); g.moveTo(256, 256); g.lineTo(256 + Math.cos(a) * 250, 256 + Math.sin(a) * 250); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function dotTexture(inner, outer) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, inner); r.addColorStop(1, outer); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

// ---------- the lotus ----------
const lotus = new THREE.Group(); scene.add(lotus);
const petalMat = new THREE.MeshPhysicalMaterial({
  side: THREE.DoubleSide, roughness: 0.55, sheen: 1, sheenRoughness: 0.4, sheenColor: new THREE.Color(0xffffff),
  emissive: new THREE.Color(0xffffff), emissiveIntensity: 0.3,
});
// Rings from outside in: count, length, width, base radius, closed tilt, open tilt (degrees), delay.
const RINGS = [
  { n: 8, L: 1.00, W: 0.56, r: 0.17, closed: 17, open: 76, cup: 0.30, d: 0.00, off: 0 },
  { n: 8, L: 0.96, W: 0.54, r: 0.15, closed: 13, open: 56, cup: 0.38, d: 0.12, off: 0.5 },
  { n: 8, L: 0.86, W: 0.50, r: 0.13, closed: 9,  open: 38, cup: 0.48, d: 0.24, off: 0.25 },
  { n: 6, L: 0.72, W: 0.44, r: 0.11, closed: 5,  open: 22, cup: 0.58, d: 0.36, off: 0.75 },
];
const petals = [];
RINGS.forEach((ring, k) => {
  for (let i = 0; i < ring.n; i++) {
    const geo = new THREE.PlaneGeometry(1, 1, 10, 22);
    const mesh = new THREE.Mesh(geo, petalMat);
    const holder = new THREE.Group();
    const a = (i + ring.off) / ring.n * Math.PI * 2 + k * 0.07;
    holder.rotation.y = a;
    mesh.position.z = ring.r;
    holder.add(mesh); lotus.add(holder);
    petals.push({ mesh, geo, ring, uv: geo.attributes.uv.array.slice(), jitter: Math.sin(i * 12.9 + k * 4.1) });
  }
});
const smooth = x => x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x);
function shapePetals(open) {
  for (const p of petals) {
    const { ring } = p;
    const o = smooth((open - ring.d) / (1 - 0.36));
    const tilt = THREE.MathUtils.degToRad(THREE.MathUtils.lerp(ring.closed, ring.open, o) + p.jitter * 3 * o);
    p.mesh.rotation.x = tilt;
    const cup = THREE.MathUtils.lerp(0.85, ring.cup, o);
    const bend = THREE.MathUtils.lerp(-0.42, 0.12, o);   // tip leans in when closed, out when open
    const pos = p.geo.attributes.position.array, uv = p.uv;
    for (let j = 0, n = pos.length / 3; j < n; j++) {
      const v = uv[j * 2] * 2 - 1, u = uv[j * 2 + 1];
      const w = ring.W * (0.08 + 0.92 * Math.pow(Math.sin(Math.PI * Math.pow(u, 1.1)), 0.8));
      pos[j * 3]     = v * w * 0.5 * 1.0;
      pos[j * 3 + 1] = ring.L * u;
      pos[j * 3 + 2] = -cup * (1 - Math.cos(v * 1.2)) / (1 - Math.cos(1.2)) * w * 0.5 * (0.55 + 0.45 * Math.sin(Math.PI * u)) + bend * ring.L * u * u;
    }
    p.geo.attributes.position.needsUpdate = true;
    p.geo.computeVertexNormals();
  }
}

// Seed pod and stamens
const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.17, 40),
  new THREE.MeshStandardMaterial({ color: 0xe8c95a, roughness: 0.6, emissive: 0xb88a1a, emissiveIntensity: 0.25 }));
pod.position.y = 0.2; lotus.add(pod);
const seedMat = new THREE.MeshStandardMaterial({ color: 0xa88a2a, roughness: 0.8 });
const seeds = new THREE.InstancedMesh(new THREE.SphereGeometry(0.018, 10, 8), seedMat, 13);
const m4 = new THREE.Matrix4();
[[0, 0]].concat([...Array(6)].map((_, i) => [0.06, i / 6]), [...Array(6)].map((_, i) => [0.115, i / 6 + 1 / 12]))
  .forEach(([r, f], i) => { m4.makeTranslation(Math.cos(f * 6.283) * r, 0.287, Math.sin(f * 6.283) * r); seeds.setMatrixAt(i, m4); });
lotus.add(seeds);
const stamenMat = new THREE.MeshStandardMaterial({ color: 0xf2c469, roughness: 0.5, emissive: 0xd09a30, emissiveIntensity: 0.3 });
const stamens = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.006, 0.008, 0.2, 5), stamenMat, 64);
lotus.add(stamens);
function shapeStamens(open) {
  const o = smooth((open - 0.3) / 0.7), q = new THREE.Quaternion(), e = new THREE.Euler();
  for (let i = 0; i < 64; i++) {
    const a = i / 64 * 6.283 + (i % 2) * 0.05, r = 0.16 + (i % 3) * 0.012;
    e.set(0, -a, THREE.MathUtils.degToRad(-(15 + 40 * o + (i % 3) * 6)), 'YXZ'); q.setFromEuler(e);
    const tip = new THREE.Vector3(0, 0.1, 0).applyQuaternion(q);
    const k = 0.05 + 0.95 * o;
    m4.compose(new THREE.Vector3(Math.cos(a) * r * k, 0.16, Math.sin(a) * r * k).add(tip.multiplyScalar(k)), q, new THREE.Vector3(k, k, k));
    stamens.setMatrixAt(i, m4);
  }
  stamens.instanceMatrix.needsUpdate = true;
}
// A soft golden glow over the centre
const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTexture('rgba(255,214,120,0.9)', 'rgba(255,200,100,0)'),
  blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
halo.position.y = 0.36; lotus.add(halo);

// ---------- pond ----------
const mirror = new Reflector(new THREE.CircleGeometry(60, 64), {
  textureWidth: small ? 512 : 1024, textureHeight: small ? 512 : 1024, color: 0x5d7a84, clipBias: 0.003 });
mirror.rotation.x = -Math.PI / 2; scene.add(mirror);
// Darken the mirror more with distance, so the water reads as deep and still.
const dimC = document.createElement('canvas'); dimC.width = dimC.height = 256;
{ const g = dimC.getContext('2d'), r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  r.addColorStop(0, 'rgba(255,255,255,0.25)'); r.addColorStop(0.06, 'rgba(255,255,255,0.5)'); r.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = r; g.fillRect(0, 0, 256, 256); }
const dim = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.MeshBasicMaterial({
  color: 0x0c1c23, transparent: true, alphaMap: new THREE.CanvasTexture(dimC), depthWrite: false }));
dim.rotation.x = -Math.PI / 2; dim.position.y = 0.002; scene.add(dim);

// Lily pads: a disc with a notch, edges lifted a touch.
const padMat = new THREE.MeshStandardMaterial({ map: padTexture(), roughness: 0.75, side: THREE.DoubleSide });
function lilyPad(r, x, z, rot) {
  const geo = new THREE.CircleGeometry(r, 64, 0.18, Math.PI * 2 - 0.36);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) { const d = Math.hypot(p.getX(i), p.getY(i)) / r; p.setZ(i, Math.pow(d, 6) * 0.03); }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, padMat); m.rotation.set(-Math.PI / 2, 0, rot); m.position.set(x, 0.012, z);
  scene.add(m); return m;
}
const pads = [lilyPad(0.55, -1.05, 0.1, 0.4), lilyPad(0.5, 1.15, -0.25, 2.2), lilyPad(0.42, 0.7, 1.0, 4.1)];

// Ripples spreading from the stem
const ripples = [...Array(3)].map(() => {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.98, 1, 96), new THREE.MeshBasicMaterial({
    color: 0xbfd6dc, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  m.rotation.x = -Math.PI / 2; m.position.y = 0.006; scene.add(m); return m;
});

// Gold sparks rising from the flower
const N = 70, sparkPos = new Float32Array(N * 3), sparkLife = new Float32Array(N);
const sparkGeo = new THREE.BufferGeometry(); sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
const sparks = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ size: 0.05, map: dotTexture('rgba(255,224,150,1)', 'rgba(255,200,100,0)'),
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
scene.add(sparks);
const seedSpark = i => { const a = Math.random() * 6.283, r = Math.random() * 0.35;
  sparkPos[i * 3] = Math.cos(a) * r; sparkPos[i * 3 + 1] = 0.35 + Math.random() * 0.2; sparkPos[i * 3 + 2] = Math.sin(a) * r; sparkLife[i] = Math.random(); };
for (let i = 0; i < N; i++) { seedSpark(i); sparkPos[i * 3 + 1] += Math.random() * 0.45; }


// ---------- colour ----------
const tex = petalTexture(PALETTES.pink);
petalMat.map = tex; petalMat.emissiveMap = tex;

const clock = new THREE.Clock();
let rippleT = 0, running = false;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05), time = still ? 4 : clock.elapsedTime;
  const open = THREE.MathUtils.clamp(getOpen(), 0, 1);
  const e = smooth(open);
  shapePetals(open); shapeStamens(open);
  lotus.position.y = -0.03 + Math.sin(time * 0.8) * 0.012;
  lotus.rotation.y = time * 0.04;
  lotus.scale.setScalar(0.78 + 0.22 * e);
  glow.intensity = 0.3 + 1.4 * e; halo.scale.setScalar(0.2 + 0.55 * e); halo.material.opacity = 0.1 + 0.35 * e;
  petalMat.emissiveIntensity = 0.28 + 0.12 * e;
  pads.forEach((p, i) => { p.position.y = 0.012 + Math.sin(time * 0.7 + i * 2) * 0.006; p.rotation.z += 0.0006 * (i % 2 ? 1 : -1); });

  rippleT += dt;
  ripples.forEach((r, i) => { const s = ((rippleT * 0.12 + i / 3) % 1); r.scale.setScalar(0.35 + s * 2.4);
    r.material.opacity = (1 - s) * s * 0.22; });

  for (let i = 0; i < N; i++) { sparkLife[i] += dt * 0.22; sparkPos[i * 3 + 1] += dt * 0.1;
    sparkPos[i * 3] += Math.sin(time + i) * dt * 0.02; if (sparkLife[i] > 1) seedSpark(i), sparkLife[i] = 0; }
  sparkGeo.attributes.position.needsUpdate = true;
  sparks.material.opacity = 0.9 * smooth((open - 0.5) / 0.5);

  const orbit = still ? 0.35 : 0.35 + Math.sin(time * 0.07) * 0.25;
  const dist = layout().dist;
  camera.position.set(Math.sin(orbit) * dist, dist * 0.36, Math.cos(orbit) * dist);
  camera.lookAt(target);
  renderer.render(scene, camera);
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight, L = layout();
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = L.fov;
  // Slide the lotus sideways in the frame (to the right on wide screens, leaving the left for words).
  if (L.shift) camera.setViewOffset(w, h, -L.shift * w, 0, w, h); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
resize();
return {
  resize,
  start() { if (running) return; running = true; clock.getDelta(); renderer.setAnimationLoop(frame); },
  stop() { running = false; renderer.setAnimationLoop(null); },
  frame,
};
}
