import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RomanticMusic } from './music.js';

/* ------------------------------------------------------------------ *
 *  Settings
 * ------------------------------------------------------------------ */
const PHOTO = 'assets/photo.jpg';
const MUSIC_FILE = ''; // e.g. 'assets/music.mp3' to use your own song instead of the built-in tune
const FRAME_W = 3.32;
const FRAME_H = 4.32;
const FZ = -48; // where the finale photo lives
const LANTERNS = [
  { x: 1.6, y: 0.4, z: -9, year: '2023' },
  { x: -1.6, y: 0.1, z: -17, year: '2024' },
  { x: 1.6, y: 0.5, z: -25, year: '2025' },
  { x: -1.6, y: 0.2, z: -33, year: '2026' },
];

const isMobile = matchMedia('(pointer: coarse)').matches || innerWidth < 700;
const PALETTE = [0xf2c76b, 0xe8467c, 0xffd9e6, 0xff9a3c, 0xfff4e2, 0xc2185b];

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const rand = (a, b) => a + Math.random() * (b - a);

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
window.scrollTo(0, 0);

/* ------------------------------------------------------------------ *
 *  Renderer / scene / camera
 * ------------------------------------------------------------------ */
const canvas = document.getElementById('scene');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: !isMobile, alpha: true, powerPreference: 'high-performance' });
} catch (e) {
  noWebGL();
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, isMobile ? 1.75 : 2));
renderer.setSize(innerWidth, innerHeight);
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x16040b, 0.012);
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.05, 300);
const tanH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.add(new THREE.AmbientLight(0xffe6cc, 0.5));
const keyLight = new THREE.DirectionalLight(0xffd7a0, 1.4);
keyLight.position.set(3, 4, 6);
scene.add(keyLight);

/* ------------------------------------------------------------------ *
 *  Small texture helpers
 * ------------------------------------------------------------------ */
function canvasTex(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function glowTexture(stops) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  stops.forEach(([p, col]) => gr.addColorStop(p, col));
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  return canvasTex(c);
}
const GLOW = glowTexture([[0, 'rgba(255,255,255,1)'], [0.2, 'rgba(255,236,200,0.85)'], [0.5, 'rgba(255,190,120,0.25)'], [1, 'rgba(0,0,0,0)']]);
const SOFT = glowTexture([[0, 'rgba(255,255,255,0.9)'], [0.4, 'rgba(255,255,255,0.25)'], [1, 'rgba(255,255,255,0)']]);

function heartTexture(color) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.shadowColor = color;
  g.shadowBlur = 18;
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(64, 104);
  g.bezierCurveTo(10, 70, 14, 24, 44, 24);
  g.bezierCurveTo(56, 24, 62, 32, 64, 40);
  g.bezierCurveTo(66, 32, 72, 24, 84, 24);
  g.bezierCurveTo(114, 24, 118, 70, 64, 104);
  g.fill();
  return canvasTex(c);
}

function textSprite(text, { font = 'Great Vibes', size = 120, color = '#f2c76b', w = 2, h = 1 } = {}) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  g.font = `${size}px "${font}", cursive`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = 'rgba(242,199,107,0.8)';
  g.shadowBlur = 24;
  g.fillStyle = color;
  g.fillText(text, 256, 132);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(c), transparent: true, depthWrite: false, fog: false }));
  s.scale.set(w, h, 1);
  return s;
}

/* ------------------------------------------------------------------ *
 *  Twinkling sparkle points (stars, dust, halos)
 * ------------------------------------------------------------------ */
const sparkleUniforms = { uTime: { value: 0 }, uPR: { value: renderer.getPixelRatio() }, uScale: { value: innerHeight / 45 } };
function makeSparkles(positions, colors, sizes, opacity = 1) {
  const geo = new THREE.BufferGeometry();
  const n = positions.length / 3;
  const phase = new Float32Array(n).map(() => Math.random() * 100);
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...sparkleUniforms, uOpacity: { value: opacity } },
    vertexShader: /* glsl */ `
      uniform float uTime, uPR, uScale;
      attribute vec3 aColor; attribute float aSize; attribute float aPhase;
      varying vec3 vColor; varying float vTw;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        vTw = 0.55 + 0.45 * sin(uTime * (1.0 + fract(aPhase) * 1.5) + aPhase);
        gl_PointSize = clamp(aSize * uPR * uScale / -mv.z, 0.0, 40.0 * uPR);
        vColor = aColor;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying vec3 vColor; varying float vTw;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        gl_FragColor = vec4(vColor, a * a * vTw * uOpacity);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

// Sky of stars around the whole journey
{
  const n = isMobile ? 1600 : 3000;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(rand(45, 110));
    pos.set([v.x, v.y * 0.8, v.z - 20], i * 3);
    c.set(Math.random() < 0.7 ? 0xfff4e2 : Math.random() < 0.5 ? 0xf2c76b : 0xffb3c9);
    col.set([c.r, c.g, c.b], i * 3);
    size[i] = rand(9, 22);
  }
  scene.add(makeSparkles(pos, col, size));
}
// Floating golden dust along the path
const dust = (() => {
  const n = isMobile ? 500 : 900;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    pos.set([rand(-9, 9), rand(-6, 6), rand(14, FZ - 12)], i * 3);
    c.set(Math.random() < 0.75 ? 0xf2c76b : 0xff8fb1);
    col.set([c.r, c.g, c.b], i * 3);
    size[i] = rand(0.6, 1.6);
  }
  const p = makeSparkles(pos, col, size, 0.8);
  scene.add(p);
  return p;
})();

/* ------------------------------------------------------------------ *
 *  Framed photo (gold frame, glow, corner pearls)
 * ------------------------------------------------------------------ */
function makeFramedPhoto(texture) {
  const g = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xe0b35c, metalness: 1, roughness: 0.25, transparent: true });
  const goldDark = new THREE.MeshStandardMaterial({ color: 0x9a6a1c, metalness: 1, roughness: 0.35, transparent: true });

  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: SOFT, color: 0xff7aa2, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.scale.set(9, 10, 1);
  glow.position.z = -0.6;
  glow.userData.baseOpacity = 0.35;
  g.add(glow);

  const photo = new THREE.Mesh(
    new THREE.PlaneGeometry(3, 4),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false })
  );
  g.add(photo);

  const t = 0.16, d = 0.16;
  const bars = [
    [3 + 2 * t, t, 0, 2 + t / 2],
    [3 + 2 * t, t, 0, -2 - t / 2],
    [t, 4, -1.5 - t / 2, 0],
    [t, 4, 1.5 + t / 2, 0],
  ];
  for (const [w, h, x, y] of bars) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), gold);
    m.position.set(x, y, 0);
    g.add(m);
  }
  // thin inner lip
  const lip = 0.035;
  for (const [w, h, x, y] of [[3, lip, 0, 2 - lip / 2], [3, lip, 0, -2 + lip / 2], [lip, 4, -1.5 + lip / 2, 0], [lip, 4, 1.5 - lip / 2, 0]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.03), goldDark);
    m.position.set(x, y, 0.02);
    g.add(m);
  }
  // pearls on the corners
  const pearlGeo = new THREE.SphereGeometry(0.13, 24, 16);
  for (const [x, y] of [[-1.58, 2.08], [1.58, 2.08], [-1.58, -2.08], [1.58, -2.08]]) {
    const p = new THREE.Mesh(pearlGeo, gold);
    p.position.set(x, y, 0.08);
    g.add(p);
  }
  // little heart on the top of the frame
  const heartShape = new THREE.Shape();
  heartShape.moveTo(0, -0.18);
  heartShape.bezierCurveTo(-0.32, 0.02, -0.18, 0.26, 0, 0.12);
  heartShape.bezierCurveTo(0.18, 0.26, 0.32, 0.02, 0, -0.18);
  const heart = new THREE.Mesh(new THREE.ExtrudeGeometry(heartShape, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 3 }), gold);
  heart.position.set(0, 2.26, 0.02);
  g.add(heart);

  return g;
}

function setGroupOpacity(group, o) {
  group.visible = o > 0.005;
  group.traverse((obj) => {
    if (!obj.material) return;
    const base = obj.userData.baseOpacity ?? 1;
    obj.material.opacity = o * base;
  });
}

/* ------------------------------------------------------------------ *
 *  Photo → stars → heart particles
 * ------------------------------------------------------------------ */
const particleUniforms = {
  uTime: sparkleUniforms.uTime,
  uScatter: { value: 0 },
  uHeart: { value: 0 },
  uAlpha: { value: 0 },
  uSize: { value: 1 },
};
let particleSpacing = 0.02;

function buildPhotoParticles(img) {
  const cols = isMobile ? 120 : 170;
  const rows = Math.round((cols * 4) / 3);
  particleSpacing = 3 / cols;
  const c = document.createElement('canvas');
  c.width = cols;
  c.height = rows;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, cols, rows);
  const data = g.getImageData(0, 0, cols, rows).data;

  const P = [], S = [], H = [], C = [], R = [];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const k = (j * cols + i) * 4;
      const r = data[k] / 255, gg = data[k + 1] / 255, b = data[k + 2] / 255;
      const lum = 0.299 * r + 0.587 * gg + 0.114 * b;
      if (lum < 0.07 && Math.random() > 0.04) continue; // skip most of the black night sky
      P.push((i + 0.5) / cols * 3 - 1.5, 2 - (j + 0.5) / rows * 4, (lum - 0.5) * 0.22);

      const dir = new THREE.Vector3().randomDirection();
      const rad = 3.5 + Math.pow(Math.random(), 0.7) * 11;
      S.push(dir.x * rad * 1.2, dir.y * rad * 0.75, dir.z * rad * 0.8 - 3);

      const t = Math.random() * Math.PI * 2;
      const s = Math.random() < 0.35 ? rand(0.93, 1) : Math.sqrt(Math.random());
      const hx = 16 * Math.pow(Math.sin(t), 3);
      const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
      H.push(hx * 0.11 * s, hy * 0.11 * s + 0.35, (Math.random() - 0.5) * 0.7 * (1.1 - s));

      C.push(r, gg, b);
      R.push(Math.random(), Math.random(), Math.random());
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('aScatter', new THREE.Float32BufferAttribute(S, 3));
  geo.setAttribute('aHeart', new THREE.Float32BufferAttribute(H, 3));
  geo.setAttribute('aColor', new THREE.Float32BufferAttribute(C, 3));
  geo.setAttribute('aRand', new THREE.Float32BufferAttribute(R, 3));

  const mat = new THREE.ShaderMaterial({
    uniforms: particleUniforms,
    vertexShader: /* glsl */ `
      uniform float uTime, uScatter, uHeart, uSize;
      attribute vec3 aScatter, aHeart, aColor, aRand;
      varying vec3 vColor; varying float vTw;
      float ease(float x) { return x * x * (3.0 - 2.0 * x); }
      void main() {
        float p1 = ease(clamp((uScatter - aRand.x * 0.45) / 0.55, 0.0, 1.0));
        float p2 = ease(clamp((uHeart - aRand.y * 0.45) / 0.55, 0.0, 1.0));
        vec3 drift = vec3(sin(uTime * 0.4 + aRand.z * 20.0), cos(uTime * 0.3 + aRand.z * 13.0), sin(uTime * 0.35 + aRand.x * 17.0)) * 0.25;
        vec3 pos = mix(position, aScatter + drift, p1);
        float beat = 1.0 + 0.05 * pow(abs(sin(uTime * 1.6)), 12.0);
        vec3 hp = aHeart * beat + vec3(0.0, 0.0, sin(uTime + aRand.z * 6.28) * 0.05);
        pos = mix(pos, hp, p2);
        pos.y += sin(p1 * 3.14159) * (aRand.z - 0.5) * 1.5 + sin(p2 * 3.14159) * (aRand.x - 0.5) * 1.2;
        vec4 mv = modelViewMatrix * vec4(pos, 1.0);
        gl_Position = projectionMatrix * mv;
        float star = p1 * (1.0 - p2);
        gl_PointSize = uSize * (1.0 + star * (0.5 + aRand.z * 1.8)) * (1.0 + p2 * 0.5) / -mv.z;
        vec3 gold = vec3(1.0, 0.84, 0.52);
        vec3 rose = vec3(1.0, 0.34, 0.52);
        vColor = mix(aColor, mix(aColor, gold, 0.55) * 1.35, star);
        vColor = mix(vColor, mix(aColor, rose, 0.65) * 1.3, p2);
        vTw = mix(1.0, 0.5 + 0.5 * sin(uTime * 2.2 + aRand.z * 40.0), star);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAlpha;
      varying vec3 vColor; varying float vTw;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        float a = smoothstep(0.5, 0.12, d);
        gl_FragColor = vec4(vColor, a * uAlpha * vTw);
      }`,
    transparent: true,
    depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

/* ------------------------------------------------------------------ *
 *  Sky lanterns + glowing path for the "years together" journey
 * ------------------------------------------------------------------ */
let LANTERN_TEX = null;
function lanternTexture() {
  if (LANTERN_TEX) return LANTERN_TEX;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#c2361f');
  gr.addColorStop(0.45, '#ff8a2a');
  gr.addColorStop(0.85, '#ffd36b');
  gr.addColorStop(1, '#fff2b8');
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  // paper ribs
  g.strokeStyle = 'rgba(120,30,10,0.45)';
  g.lineWidth = 3;
  for (let x = 0; x <= 256; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); }
  // a small gold heart on the paper
  g.fillStyle = 'rgba(150,20,40,0.55)';
  g.beginPath();
  g.moveTo(64, 170); g.bezierCurveTo(40, 150, 44, 120, 64, 132); g.bezierCurveTo(84, 120, 88, 150, 64, 170);
  g.fill();
  g.strokeStyle = 'rgba(255,240,200,0.6)';
  g.lineWidth = 4;
  g.beginPath(); g.moveTo(0, 6); g.lineTo(256, 6); g.stroke();
  LANTERN_TEX = canvasTex(c);
  return LANTERN_TEX;
}

function makeLantern(scale = 1) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.24, 0.66, 32, 1, true),
    new THREE.MeshBasicMaterial({ map: lanternTexture(), side: THREE.DoubleSide, transparent: true, opacity: 0.97, fog: false, toneMapped: false })
  );
  g.add(body);
  const top = new THREE.Mesh(new THREE.CircleGeometry(0.32, 24), new THREE.MeshBasicMaterial({ color: 0xffb860, transparent: true, side: THREE.DoubleSide, fog: false }));
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.31;
  g.add(top);
  const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xfff1c0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  core.scale.set(0.9, 1.1, 1);
  core.position.y = -0.12;
  g.add(core);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xff8a2a, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  halo.scale.set(3.6, 3.6, 1);
  halo.userData.baseOpacity = 0.9;
  g.add(halo);
  g.userData.halo = halo;
  g.scale.setScalar(scale);
  return g;
}

const lanterns = LANTERNS.map((L, i) => {
  const lan = makeLantern();
  lan.position.set(L.x, L.y, L.z);
  lan.userData.base = new THREE.Vector3(L.x, L.y, L.z);
  lan.userData.phase = i * 1.7;
  scene.add(lan);
  return lan;
});
const yearSprites = [];

// glowing golden ribbon connecting the years
{
  const pts = [new THREE.Vector3(0, -1.6, -3)];
  LANTERNS.forEach((L) => pts.push(new THREE.Vector3(L.x * 0.8, L.y - 1.3, L.z)));
  pts.push(new THREE.Vector3(0, -2.8, FZ + 2));
  const curve = new THREE.CatmullRomCurve3(pts);
  const tube = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 400, 0.018, 6),
    new THREE.MeshBasicMaterial({ color: 0xf2c76b, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false })
  );
  scene.add(tube);
  const n = isMobile ? 260 : 500;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
  const c = new THREE.Color(0xf2c76b);
  for (let i = 0; i < n; i++) {
    const p = curve.getPoint(i / n);
    pos.set([p.x + rand(-0.12, 0.12), p.y + rand(-0.05, 0.2), p.z + rand(-0.12, 0.12)], i * 3);
    col.set([c.r, c.g, c.b], i * 3);
    size[i] = rand(0.6, 1.4);
  }
  scene.add(makeSparkles(pos, col, size));
}

/* ------------------------------------------------------------------ *
 *  Falling rose petals
 * ------------------------------------------------------------------ */
const petals = (() => {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.1);
  shape.bezierCurveTo(0.09, -0.06, 0.1, 0.06, 0, 0.11);
  shape.bezierCurveTo(-0.1, 0.06, -0.09, -0.06, 0, -0.1);
  const geo = new THREE.ShapeGeometry(shape, 8);
  const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.55, metalness: 0.05, transparent: true, opacity: 0.95 });
  const n = isMobile ? 55 : 110;
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.frustumCulled = false;
  const cols = [0xc2185b, 0xe8467c, 0xa50f35, 0xff8fb1, 0xd81b60];
  const data = [];
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    c.set(cols[i % cols.length]);
    mesh.setColorAt(i, c);
    data.push({
      x: rand(-7, 7), y: rand(-6, 7), z: rand(1, 15),
      speed: rand(0.35, 0.8), sway: rand(0.2, 0.6), phase: rand(0, 10),
      rx: rand(0, 6), ry: rand(0, 6), spin: rand(0.6, 1.8), scale: rand(0.8, 1.5),
    });
  }
  scene.add(mesh);
  return { mesh, data, boost: 0 };
})();
const dummy = new THREE.Object3D();
function updatePetals(dt, t) {
  const { mesh, data } = petals;
  const speedMul = 1 + petals.boost * 2.5;
  petals.boost = Math.max(0, petals.boost - dt * 0.25);
  for (let i = 0; i < data.length; i++) {
    const p = data[i];
    p.y -= p.speed * dt * speedMul;
    if (p.y < -6) { p.y = 7; p.x = rand(-7, 7); }
    dummy.position.set(
      camera.position.x + p.x + Math.sin(t * p.sway + p.phase) * 0.6,
      camera.position.y + p.y,
      camera.position.z - p.z
    );
    dummy.rotation.set(p.rx + t * p.spin, p.ry + t * p.spin * 0.7, t * 0.3 + p.phase);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

/* ------------------------------------------------------------------ *
 *  Fireworks + wish lanterns
 * ------------------------------------------------------------------ */
const bursts = [];
const rockets = [];
const wishLanterns = [];

function launchFirework(target, color) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: 0xffe0a0, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  s.scale.setScalar(0.35);
  s.position.set(target.x + rand(-0.4, 0.4), target.y - 7, target.z);
  scene.add(s);
  rockets.push({ s, from: s.position.clone(), to: target, age: 0, life: rand(0.8, 1.1), color });
}

function burst(pos, color) {
  const n = isMobile ? 110 : 170;
  const positions = new Float32Array(n * 3), colors = new Float32Array(n * 3), vel = new Float32Array(n * 3);
  const base = new THREE.Color(color), white = new THREE.Color(0xffffff), c = new THREE.Color();
  const speed = rand(2.2, 3.2);
  for (let i = 0; i < n; i++) {
    positions.set([pos.x, pos.y, pos.z], i * 3);
    const v = new THREE.Vector3().randomDirection().multiplyScalar(speed * rand(0.85, 1));
    vel.set([v.x, v.y, v.z], i * 3);
    c.copy(base).lerp(white, Math.random() * 0.4);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({ size: isMobile ? 0.26 : 0.2, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  bursts.push({ pts, vel, age: 0, life: rand(2.2, 2.9) });
}

function randomFireworkTarget() {
  const narrow = camera.aspect < 0.8;
  return new THREE.Vector3(rand(-1, 1) * (narrow ? 2.6 : 6), rand(0.8, 4.2), FZ - rand(1.5, 5));
}

function spawnWishLantern() {
  const l = makeLantern(rand(0.45, 0.75));
  l.position.set(rand(-6, 6), rand(-7, -4), FZ + rand(-4, 3));
  l.userData.v = rand(0.5, 0.9);
  l.userData.phase = rand(0, 10);
  l.userData.age = 0;
  scene.add(l);
  wishLanterns.push(l);
}

function updateEffects(dt, t) {
  for (let i = rockets.length - 1; i >= 0; i--) {
    const r = rockets[i];
    r.age += dt;
    const k = Math.min(1, r.age / r.life);
    r.s.position.lerpVectors(r.from, r.to, 1 - Math.pow(1 - k, 2.2));
    if (k >= 1) {
      burst(r.to, r.color);
      scene.remove(r.s);
      r.s.material.dispose();
      rockets.splice(i, 1);
    }
  }
  for (let i = bursts.length - 1; i >= 0; i--) {
    const b = bursts[i];
    b.age += dt;
    const pos = b.pts.geometry.attributes.position.array;
    const damp = Math.max(0, 1 - 1.3 * dt);
    for (let j = 0; j < pos.length; j += 3) {
      b.vel[j + 1] -= 0.9 * dt;
      b.vel[j] *= damp; b.vel[j + 1] *= damp; b.vel[j + 2] *= damp;
      pos[j] += b.vel[j] * dt; pos[j + 1] += b.vel[j + 1] * dt; pos[j + 2] += b.vel[j + 2] * dt;
    }
    b.pts.geometry.attributes.position.needsUpdate = true;
    const k = b.age / b.life;
    b.pts.material.opacity = Math.max(0, 1 - Math.pow(k, 1.6)) * (0.75 + 0.25 * Math.sin(t * 30 + i));
    if (k >= 1) {
      scene.remove(b.pts);
      b.pts.geometry.dispose();
      b.pts.material.dispose();
      bursts.splice(i, 1);
    }
  }
  for (let i = wishLanterns.length - 1; i >= 0; i--) {
    const l = wishLanterns[i];
    l.userData.age += dt;
    l.position.y += l.userData.v * dt;
    l.position.x += Math.sin(t * 0.6 + l.userData.phase) * 0.15 * dt;
    if (l.position.y > 10) {
      scene.remove(l);
      wishLanterns.splice(i, 1);
    }
  }
}

/* ------------------------------------------------------------------ *
 *  Finale halo + floating hearts
 * ------------------------------------------------------------------ */
const finale = new THREE.Group();
finale.position.set(0, 0, FZ);
scene.add(finale);
const finaleHalo = (() => {
  const n = isMobile ? 500 : 900;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 1 + rand(-0.06, 0.06) + (Math.random() < 0.2 ? rand(0, 0.25) : 0);
    pos.set([Math.cos(a) * 2.75 * r, Math.sin(a) * 3.35 * r, rand(-0.4, -0.1)], i * 3);
    c.set(Math.random() < 0.7 ? 0xf2c76b : 0xff8fb1);
    col.set([c.r, c.g, c.b], i * 3);
    size[i] = rand(0.8, 2.2);
  }
  const p = makeSparkles(pos, col, size);
  finale.add(p);
  return p;
})();
const floatingHearts = (() => {
  const texRose = heartTexture('#ff5c8a'), texGold = heartTexture('#f2c76b');
  const arr = [];
  for (let i = 0; i < (isMobile ? 18 : 30); i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: i % 3 ? texRose : texGold, transparent: true, depthWrite: false, fog: false }));
    const sc = rand(0.25, 0.6);
    s.scale.set(sc, sc, 1);
    s.position.set(rand(-6, 6), rand(-5, 5), rand(-5, -0.8));
    s.userData = { v: rand(0.2, 0.45), phase: rand(0, 10), baseOpacity: rand(0.5, 0.95) };
    finale.add(s);
    arr.push(s);
  }
  return arr;
})();

/* ------------------------------------------------------------------ *
 *  Scroll keyframes (one "stop" per section)
 * ------------------------------------------------------------------ */
function kf(s, keys) {
  if (s <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    if (s <= keys[i][0]) {
      const [s0, v0] = keys[i - 1], [s1, v1] = keys[i];
      let t = (s - s0) / (s1 - s0);
      t = t * t * (3 - 2 * t);
      return v0 + (v1 - v0) * t;
    }
  }
  return keys[keys.length - 1][1];
}

let K = {};
function fitDist(w, h, fracH, fracW) {
  return Math.max(h / (2 * tanH * fracH), w / (2 * tanH * camera.aspect * fracW));
}
function computeLayout() {
  const narrow = camera.aspect < 0.8;
  const dHero = fitDist(FRAME_W, FRAME_H, narrow ? 0.6 : 0.64, 0.86);
  const heroY = (narrow ? 0.15 : 0.11) * 2 * dHero * tanH;
  const dHeart = fitDist(3.8, 3.6, 0.5, 0.82);
  const heartY = -0.12 * 2 * dHeart * tanH;
  const dLan = narrow ? 6 : 5.5;
  const camF = narrow ? 0.55 : 0.3;
  const lookF = narrow ? 1 : 0.55;
  const dFin2 = fitDist(FRAME_W, FRAME_H, 0.78, 0.92);
  const L = LANTERNS;

  K = {
    camZ: [[0, dHero], [1, dHero + 6], [2, dHeart], ...L.map((l, i) => [3 + i, l.z + dLan]), [7, FZ + dHero], [8, FZ + dFin2]],
    camX: [[0, 0], [2, 0], ...L.map((l, i) => [3 + i, l.x * camF]), [7, 0]],
    camY: [[0, heroY], [1, 0], [2, heartY], ...L.map((l, i) => [3 + i, l.y + 0.15]), [7, heroY], [8, 0]],
    lookX: [[0, 0], [2, 0], ...L.map((l, i) => [3 + i, l.x * lookF]), [7, 0]],
    lookY: [[0, heroY], [1, 0], [2, heartY], ...L.map((l, i) => [3 + i, l.y - 0.55]), [7, heroY], [8, 0]],
    lookZ: [[0, 0], [2, 0], ...L.map((l, i) => [3 + i, l.z]), [7, FZ]],
    heroPhoto: [[0, 1], [0.3, 1], [0.75, 0]],
    particles: [[0.15, 0], [0.45, 1], [2.35, 1], [2.85, 0]],
    scatter: [[0.45, 0], [1.0, 1]],
    heart: [[1.3, 0], [1.95, 1]],
    finPhoto: [[6.3, 0], [6.85, 1], [7.4, 1], [8, 0.55], [8.45, 1]],
    finFx: [[5.8, 0], [6.6, 1]],
  };
}

/* ------------------------------------------------------------------ *
 *  Scroll position → "s" (0 = first section, 1 = second, …)
 * ------------------------------------------------------------------ */
const sections = [...document.querySelectorAll('.panel')];
let tops = [];
function measure() {
  tops = sections.map((el) => el.offsetTop);
}
function scrollS() {
  const y = window.scrollY;
  for (let i = tops.length - 1; i >= 0; i--) {
    if (y >= tops[i]) {
      const next = tops[i + 1];
      if (next === undefined) return i + Math.min(0.5, (y - tops[i]) / innerHeight);
      return i + (y - tops[i]) / (next - tops[i]);
    }
  }
  return 0;
}

// cards fade in as they enter
const io = new IntersectionObserver(
  (entries) => entries.forEach((e) => e.target.classList.toggle('visible', e.isIntersecting)),
  { threshold: 0.25 }
);
document.querySelectorAll('.card').forEach((c) => io.observe(c));

/* ------------------------------------------------------------------ *
 *  Pointer / gyro tilt
 * ------------------------------------------------------------------ */
const pointer = { x: 0, y: 0 };
const tilt = { x: 0, y: 0 };
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  pointer.x = (e.clientX / innerWidth) * 2 - 1;
  pointer.y = (e.clientY / innerHeight) * 2 - 1;
});
addEventListener('deviceorientation', (e) => {
  if (e.gamma == null) return;
  pointer.x = clamp(e.gamma / 30, -1, 1);
  pointer.y = clamp((e.beta - 45) / 30, -1, 1);
});

/* ------------------------------------------------------------------ *
 *  Load photo, build everything, then wait for the envelope tap
 * ------------------------------------------------------------------ */
let heroRig, heroFrame, finFrame, particles;
let ready = false;
let started = false;

function loadImage(src) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

async function init() {
  const fontsReady = Promise.race([document.fonts.load('120px "Great Vibes"').then(() => document.fonts.ready), new Promise((r) => setTimeout(r, 2500))]);
  const [img] = await Promise.all([loadImage(PHOTO), fontsReady]);

  const tex = new THREE.Texture(img);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
  tex.needsUpdate = true;

  heroRig = new THREE.Group();
  scene.add(heroRig);
  heroFrame = makeFramedPhoto(tex);
  heroRig.add(heroFrame);
  particles = buildPhotoParticles(img);
  heroRig.add(particles);

  finFrame = makeFramedPhoto(tex);
  finale.add(finFrame);

  LANTERNS.forEach((L, i) => {
    const s = textSprite(L.year, { w: 1.7, h: 0.85 });
    s.position.set(0, -0.95, 0);
    lanterns[i].add(s);
    yearSprites.push(s);
  });

  onResize();
  ready = true;
  const env = document.getElementById('envelope');
  env.disabled = false;
  document.getElementById('tap-hint').textContent = 'Tap the envelope 💌';
}

/* ------------------------------------------------------------------ *
 *  Music
 * ------------------------------------------------------------------ */
const musicBtn = document.getElementById('music');
let synth = null;
let audioEl = null;
function startMusic() {
  if (MUSIC_FILE) {
    audioEl = new Audio(MUSIC_FILE);
    audioEl.loop = true;
    audioEl.volume = 0.7;
    audioEl.play().catch(() => {});
    return;
  }
  try {
    synth = new RomanticMusic();
    synth.start();
  } catch (e) {
    console.warn('Audio unavailable', e);
  }
}
musicBtn.addEventListener('click', () => {
  let muted;
  if (audioEl) {
    if (audioEl.paused) audioEl.play(); else audioEl.pause();
    muted = audioEl.paused;
  } else if (synth) {
    muted = synth.toggle();
  }
  musicBtn.classList.toggle('muted', !!muted);
});

/* ------------------------------------------------------------------ *
 *  Open the envelope
 * ------------------------------------------------------------------ */
document.getElementById('envelope').addEventListener('click', async (e) => {
  if (!ready || started) return;
  started = true;
  e.currentTarget.classList.add('open');
  startMusic();
  // iOS needs permission for tilt, and it has to be asked inside a tap
  if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
    DeviceOrientationEvent.requestPermission().catch(() => {});
  }
  setTimeout(() => {
    document.getElementById('intro').classList.add('gone');
    document.body.classList.remove('locked');
    musicBtn.classList.add('ready');
    petals.boost = 1;
    measure();
  }, 1500);
});

/* ------------------------------------------------------------------ *
 *  Make a wish
 * ------------------------------------------------------------------ */
document.getElementById('wish').addEventListener('click', (e) => {
  const btn = e.currentTarget;
  for (let i = 0; i < 9; i++) {
    setTimeout(() => launchFirework(randomFireworkTarget(), PALETTE[i % PALETTE.length]), i * 260 + Math.random() * 150);
  }
  for (let i = 0; i < 14; i++) setTimeout(spawnWishLantern, i * 180);
  petals.boost = 1;
  document.getElementById('wish-msg').classList.add('show');
  btn.textContent = '🎆 Make another wish';
  setTimeout(scrollToEnd, 400);
});

function scrollToEnd() {
  const from = window.scrollY;
  const to = document.documentElement.scrollHeight - innerHeight;
  const t0 = performance.now(), dur = 1800;
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur);
    const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    window.scrollTo(0, from + (to - from) * e);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ------------------------------------------------------------------ *
 *  Resize
 * ------------------------------------------------------------------ */
function onResize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const bufferH = h * renderer.getPixelRatio();
  sparkleUniforms.uScale.value = h / 45;
  particleUniforms.uSize.value = (particleSpacing * 1.9 * bufferH) / (2 * tanH);
  computeLayout();
  measure();
}
addEventListener('resize', onResize);

/* ------------------------------------------------------------------ *
 *  Animation loop
 * ------------------------------------------------------------------ */
const clock = new THREE.Clock();
let sSmooth = 0;
let nextAutoFirework = 0;
const look = new THREE.Vector3();

function tick() {
  const rawDt = clock.getDelta();
  const dt = Math.min(rawDt, 0.05);
  const t = clock.elapsedTime;
  sparkleUniforms.uTime.value = t;

  if (ready) {
    const sTarget = started ? scrollS() : 0;
    sSmooth += (sTarget - sSmooth) * (1 - Math.exp(-rawDt * 4.5));
    const s = sSmooth;

    tilt.x += (pointer.x - tilt.x) * Math.min(1, dt * 3);
    tilt.y += (pointer.y - tilt.y) * Math.min(1, dt * 3);
    const idleX = Math.sin(t * 0.5) * 0.06, idleY = Math.cos(t * 0.4) * 0.04;

    // camera
    camera.position.set(kf(s, K.camX) + tilt.x * 0.25, kf(s, K.camY) - tilt.y * 0.15, kf(s, K.camZ));
    look.set(kf(s, K.lookX), kf(s, K.lookY), kf(s, K.lookZ));
    camera.lookAt(look);

    // hero photo + particles
    const heroOp = kf(s, K.heroPhoto);
    setGroupOpacity(heroFrame, heroOp);
    particleUniforms.uAlpha.value = kf(s, K.particles);
    particleUniforms.uScatter.value = kf(s, K.scatter);
    particleUniforms.uHeart.value = kf(s, K.heart);
    particles.visible = particleUniforms.uAlpha.value > 0.003;
    const heartSpin = particleUniforms.uHeart.value;
    heroRig.rotation.set(tilt.y * 0.22 + idleY, tilt.x * 0.35 + idleX + Math.sin(t * 0.7) * 0.25 * heartSpin, 0);
    heroRig.position.y = Math.sin(t * 0.8) * 0.04;

    // lanterns
    lanterns.forEach((l, i) => {
      const b = l.userData.base;
      l.position.set(b.x + Math.sin(t * 0.5 + l.userData.phase) * 0.08, b.y + Math.sin(t * 0.9 + l.userData.phase) * 0.12, b.z);
      l.rotation.y = t * 0.3;
      const near = Math.exp(-Math.abs(s - (3 + i)) * 1.6);
      setGroupOpacity(l.userData.halo, (0.45 + 0.55 * near) * (0.9 + 0.1 * Math.sin(t * 9 + i)));
      l.userData.halo.visible = true;
      yearSprites[i] && (yearSprites[i].material.opacity = near);
    });

    // finale
    const finOp = kf(s, K.finPhoto);
    const fx = kf(s, K.finFx);
    finale.visible = fx > 0.003;
    setGroupOpacity(finFrame, finOp);
    finFrame.rotation.set(tilt.y * 0.18 + idleY, tilt.x * 0.3 + idleX, 0);
    finaleHalo.material.uniforms.uOpacity.value = fx;
    finaleHalo.rotation.z = t * 0.08;
    floatingHearts.forEach((h) => {
      h.position.y += h.userData.v * dt;
      h.position.x += Math.sin(t + h.userData.phase) * 0.003;
      if (h.position.y > 5.5) h.position.y = -5.5;
      h.material.opacity = h.userData.baseOpacity * fx;
    });
    if (s > 6.85 && t > nextAutoFirework) {
      launchFirework(randomFireworkTarget(), PALETTE[Math.floor(Math.random() * PALETTE.length)]);
      nextAutoFirework = t + rand(2.6, 4.2);
    }
  }

  updatePetals(dt, t);
  updateEffects(dt, t);
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}

function noWebGL() {
  document.body.classList.remove('locked');
  const intro = document.getElementById('intro');
  intro && intro.classList.add('gone');
  const hero = document.querySelector('.hero');
  const img = document.createElement('img');
  img.src = PHOTO;
  img.alt = 'Priti & Parth';
  img.style.cssText = 'width:min(90vw,480px);border:6px solid #e0b35c;border-radius:6px;margin:24px auto;display:block;box-shadow:0 20px 60px rgba(0,0,0,.6)';
  hero && hero.insertBefore(img, hero.querySelector('.scroll-hint'));
  document.querySelectorAll('.card').forEach((c) => c.classList.add('visible'));
}

init().catch((err) => {
  console.error(err);
  document.getElementById('tap-hint').textContent = 'Could not load the photo 😢';
});
requestAnimationFrame(tick);
