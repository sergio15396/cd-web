// Vuelo de cámara sobre el tablero real de CyberDungeon.
// El scroll es nativo: la cámara solo lee el progreso de la sección #inicio.
// Se renderiza bajo demanda (sin bucle continuo) y nunca si la sección no está en pantalla.
import * as THREE from '../vendor/three.module.min.js';
import { MAP } from './map.js';

const section = document.querySelector('[data-world]');
const stage = section?.querySelector('.world__stage');
const canvas = section?.querySelector('canvas');

function webglOk() {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { return false; }
}

// Los colores salen de los tokens CSS (oklch); el navegador los convierte a sRGB.
const probe = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
function token(name) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = v;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
}

function init() {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const small = window.matchMedia('(max-width: 40rem)');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  renderer.shadowMap.enabled = !small.matches;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const C = {
    paper: token('--color-paper'),
    wall: token('--color-wall'),
    wallTop: token('--color-wall-top'),
    corridor: token('--color-corridor'),
    hall: token('--color-hall'),
    grey: token('--color-room-grey'),
    r: token('--color-l1'), m: token('--color-l2'), y: token('--color-l3'),
    t: token('--color-l4'), p: token('--color-l5'), b: token('--color-l6'),
    runner: token('--color-runner'), hacker: token('--color-hacker'), exop: token('--color-exop'),
    accent: token('--color-accent'),
  };

  const scene = new THREE.Scene();
  scene.background = C.paper.clone();
  scene.fog = new THREE.FogExp2(C.paper.getHex(), 0.022);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);

  // Luz
  scene.add(new THREE.HemisphereLight(0xffffff, C.paper.getHex(), 0.9));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(-18, 30, 14);
  sun.castShadow = renderer.shadowMap.enabled;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 20, bottom: -20, near: 1, far: 80 });
  sun.shadow.bias = -0.0008;
  scene.add(sun);
  const hallLight = new THREE.PointLight(C.hall.getHex(), 18, 14, 1.6);
  hallLight.position.set(2.5, 3, 0);
  scene.add(hallLight);
  const roomLight = new THREE.PointLight(C.accent.getHex(), 0, 9, 1.4);
  scene.add(roomLight);

  // Tablero: una instancia por casilla. Muros altos, pasillos bajos, salas a media altura.
  const H = MAP.length, W = MAP[0].length;
  const at = (i, j) => [i - (W - 1) / 2, j - (H - 1) / 2];
  const cells = { wall: [], floor: [] };
  MAP.forEach((row, j) => [...row].forEach((ch, i) => (ch === '#' ? cells.wall : cells.floor).push([i, j, ch])));

  const box = new THREE.BoxGeometry(1, 1, 1);
  const wallMat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.15 });
  const walls = new THREE.InstancedMesh(box, wallMat, cells.wall.length);
  const floorMat = new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.05, emissive: 0xffffff, emissiveIntensity: 0 });
  const floors = new THREE.InstancedMesh(box, floorMat, cells.floor.length);
  walls.castShadow = walls.receiveShadow = renderer.shadowMap.enabled;
  floors.receiveShadow = renderer.shadowMap.enabled;

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  cells.wall.forEach(([i, j], k) => {
    const [x, z] = at(i, j);
    const h = 1.1 + ((i * 7 + j * 13) % 5) * 0.08;
    walls.setMatrixAt(k, m4.compose(p.set(x, h / 2, z), q, s.set(1, h, 1)));
    walls.setColorAt(k, ((i + j) % 3 === 0 ? C.wallTop : C.wall));
  });
  const height = { '.': 0.1, H: 0.34, g: 0.22 };
  cells.floor.forEach(([i, j, ch], k) => {
    const [x, z] = at(i, j);
    const h = height[ch] ?? 0.3;
    const gap = ch === '.' ? 0.98 : 0.92;
    floors.setMatrixAt(k, m4.compose(p.set(x, h / 2, z), q, s.set(gap, h, gap)));
    const c = ch === '.' ? C.corridor : ch === 'H' ? C.hall : ch === 'g' ? C.grey : C[ch];
    floors.setColorAt(k, c);
  });
  scene.add(walls, floors);

  // Fichas de los tres operativos en el Main Hall
  const tokenGeo = new THREE.CylinderGeometry(0.28, 0.34, 0.5, 24);
  [['runner', 1.5, 0.2], ['hacker', 2.5, -0.55], ['exop', 3.5, 0.2]].forEach(([k, x, z]) => {
    const t = new THREE.Mesh(tokenGeo, new THREE.MeshStandardMaterial({ color: C[k], roughness: 0.35, metalness: 0.3 }));
    t.position.set(x, 0.59, z);
    t.castShadow = renderer.shadowMap.enabled;
    scene.add(t);
  });

  // La carta de la sala roja junto al hall: reverso M-01 y, al girar, Aegis
  const loader = new THREE.TextureLoader();
  const tex = (src) => {
    const t = loader.load(src, requestRender);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  };
  const cardGeo = new THREE.PlaneGeometry(1.4, 2.1);
  const card = new THREE.Group();
  const back = new THREE.Mesh(cardGeo, new THREE.MeshBasicMaterial({ map: tex(section.dataset.cardBack) }));
  const front = new THREE.Mesh(cardGeo, new THREE.MeshBasicMaterial({ map: tex(section.dataset.cardFront) }));
  front.rotation.y = Math.PI;
  card.add(back, front);
  const [cx, cz] = at(30, 12.5);
  card.position.set(cx, 1.7, cz);
  scene.add(card);
  roomLight.position.set(cx, 1.6, cz + 1.4);

  // Ruta de cámara: vista del complejo → descenso al Main Hall → pasillo → sala roja
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const camPath = new THREE.CatmullRomCurve3([
    v(-4, 30, 30), v(-2, 18, 18), v(-1, 8.5, 9), v(1, 4.2, 6.2), v(cx - 2.2, 2.9, cz + 5.6), v(cx - 0.9, 2.3, cz + 5.0),
  ], false, 'centripetal');
  const lookPath = new THREE.CatmullRomCurve3([
    v(0, 0, 0), v(1, 0, 0), v(2.5, 0.3, 0), v(4, 0.6, -0.2), v(cx - 0.4, 1.4, cz), v(cx - 0.3, 1.6, cz),
  ], false, 'centripetal');
  // Progreso en el que la cámara se detiene en cada parada (coincide con los bloques de texto)
  const STOPS = [0, 0.36, 0.68, 1];

  let target = 0, current = 0, raf = 0, visible = true;

  function readProgress() {
    const r = section.getBoundingClientRect();
    const span = section.offsetHeight - window.innerHeight;
    const pr = span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0;
    if (reduce.matches) {
      // Movimiento reducido: escenas fijas, la más cercana a la posición del scroll
      return STOPS.reduce((a, b) => (Math.abs(b - pr) < Math.abs(a - pr) ? b : a));
    }
    return pr;
  }

  function place(t) {
    camera.position.copy(camPath.getPointAt(t));
    camera.lookAt(lookPath.getPointAt(t));
    // La carta gira en el último tramo
    const flip = THREE.MathUtils.smoothstep(t, 0.82, 0.97);
    card.rotation.y = flip * Math.PI;
    roomLight.intensity = THREE.MathUtils.smoothstep(t, 0.55, 0.8) * 7;
    floorMat.emissiveIntensity = 0;
  }

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, small.matches ? 1.5 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const tall = w / h < 0.8;
    camera.fov = tall ? 62 : 42;
    // Desplaza el encuadre: a la derecha del texto en escritorio, hacia arriba en móvil
    camera.setViewOffset(w, h, tall ? 0 : -w * 0.14, tall ? h * 0.2 : 0, w, h);
    camera.updateProjectionMatrix();
    requestRender();
  }

  function frame() {
    raf = 0;
    if (!visible) return;
    const d = target - current;
    current = reduce.matches ? target : current + d * 0.12;
    if (Math.abs(target - current) < 0.0004) current = target;
    place(current);
    renderer.render(scene, camera);
    if (current !== target) raf = requestAnimationFrame(frame);
  }
  function requestRender() { if (!raf) raf = requestAnimationFrame(frame); }

  window.addEventListener('scroll', () => { target = readProgress(); requestRender(); }, { passive: true });
  window.addEventListener('resize', resize);
  reduce.addEventListener?.('change', () => { target = readProgress(); requestRender(); });
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) requestRender(); }).observe(section);

  target = current = readProgress();
  resize();
  section.classList.add('is-3d');
}

if (section && canvas && webglOk()) init();
