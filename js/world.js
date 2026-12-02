// Vuelo de cámara sobre el tablero real de CyberDungeon.
// El scroll es nativo: la cámara solo lee el progreso de la sección #inicio.
// Se renderiza bajo demanda (sin bucle continuo) y nunca si la sección no está en pantalla.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MAP, ROOMS, ROOM_WALLS, DOORS } from './map.js';
import { buildOperative } from './operatives3d.js';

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
  renderer.toneMappingExposure = 1.15;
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
    accent: token('--color-accent'), metal: token('--color-metal'), glasses: token('--color-l5'),
  };

  const scene = new THREE.Scene();
  scene.background = C.paper.clone();
  scene.fog = new THREE.FogExp2(C.paper.getHex(), 0.016);
  // Reflejos suaves para el metal de las fichas
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);

  // ---------- Luz ----------
  scene.add(new THREE.HemisphereLight(0xffffff, C.paper.getHex(), 0.75));
  const sun = new THREE.DirectionalLight(0xffffff, 1.9);
  sun.position.set(-16, 28, 18);
  sun.castShadow = renderer.shadowMap.enabled;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 18, bottom: -18, near: 1, far: 80 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const hallLight = new THREE.PointLight(C.hall.getHex(), 7, 8, 1.6);
  hallLight.position.set(2.5, 2.4, 0.6);
  scene.add(hallLight);
  const roomLight = new THREE.PointLight(C.accent.getHex(), 0, 9, 1.4);
  scene.add(roomLight);

  // ---------- Tablero ----------
  // Rejilla de 1 unidad por casilla. Todo lo que es muro mide WALL_H, como si encima hubiera otro piso.
  const H = MAP.length, W = MAP[0].length;
  const at = (i, j) => [i - (W - 1) / 2, j - (H - 1) / 2];
  const WALL_H = 1.0;
  const FLOOR = { '.': 0.08, H: 0.2, g: 0.16, room: 0.14 };
  const floorH = (ch) => FLOOR[ch] ?? FLOOR.room;

  const box = new THREE.BoxGeometry(1, 1, 1);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  const shadows = renderer.shadowMap.enabled;

  const wallMat = new THREE.MeshStandardMaterial({ color: C.wall, roughness: 0.82, metalness: 0.2 });
  const blocks = MAP.flatMap((row, j) => [...row].map((ch, i) => [i, j, ch])).filter(([, , ch]) => ch === '#');
  const floorsList = MAP.flatMap((row, j) => [...row].map((ch, i) => [i, j, ch])).filter(([, , ch]) => ch !== '#');

  // Muros macizos: casillas negras del tablero
  const walls = new THREE.InstancedMesh(box, wallMat, blocks.length);
  blocks.forEach(([i, j], k) => {
    const [x, z] = at(i, j);
    walls.setMatrixAt(k, m4.compose(p.set(x, WALL_H / 2, z), q, s.set(1, WALL_H, 1)));
  });
  walls.castShadow = walls.receiveShadow = shadows;

  // Suelos: pasillos, Main Hall, salas grises y salas de nivel, cada casilla con su junta
  const floorMat = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.1 });
  const floors = new THREE.InstancedMesh(box, floorMat, floorsList.length);
  floorsList.forEach(([i, j, ch], k) => {
    const [x, z] = at(i, j);
    const h = floorH(ch);
    const gap = ch === '.' ? 0.97 : 0.94;
    floors.setMatrixAt(k, m4.compose(p.set(x, h / 2, z), q, s.set(gap, h, gap)));
    floors.setColorAt(k, ch === '.' ? C.corridor : ch === 'H' ? C.hall.clone().multiplyScalar(0.62) : ch === 'g' ? C.grey : C[ch].clone().multiplyScalar(0.45));
  });
  floors.receiveShadow = shadows;
  scene.add(walls, floors);

  // Paredes de sala: van por DENTRO de la casilla, con la cara exterior en el borde,
  // así quedan enrasadas con los muros macizos y se cierran en las esquinas.
  const T = 0.14;
  const edgeWall = (i, j, side) => {
    const [x, z] = at(i, j);
    const o = 0.5 - T / 2;
    return side === 0 ? [x - o, z, T, 1] : side === 1 ? [x + o, z, T, 1] : side === 2 ? [x, z - o, 1, T] : [x, z + o, 1, T];
  };
  const roomWalls = new THREE.InstancedMesh(box, wallMat, ROOM_WALLS.length);
  ROOM_WALLS.forEach(([i, j, side], k) => {
    const [x, z, sx, sz] = edgeWall(i, j, side);
    roomWalls.setMatrixAt(k, m4.compose(p.set(x, WALL_H / 2, z), q, s.set(sx, WALL_H, sz)));
  });
  roomWalls.castShadow = roomWalls.receiveShadow = shadows;
  scene.add(roomWalls);

  // Accesos: el hueco de la puerta lleva un umbral luminoso del color del nivel
  const doorMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const doors = new THREE.InstancedMesh(box, doorMat, DOORS.length);
  DOORS.forEach(([i, j, side, level], k) => {
    const [x, z, sx, sz] = edgeWall(i, j, side);
    doors.setMatrixAt(k, m4.compose(p.set(x, FLOOR.room + 0.02, z), q, s.set(sx === T ? 0.08 : 0.8, 0.03, sz === T ? 0.08 : 0.8)));
    doors.setColorAt(k, C['rmytpb'[level - 1]].clone().multiplyScalar(2.2)); // por encima de 1 para que brille
  });
  scene.add(doors);

  // ---------- Cartas ----------
  const loader = new THREE.TextureLoader();
  const tex = (src) => {
    const t = loader.load(src, requestRender);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  };
  const CARD_W = 1.6, CARD_H = 2.4; // proporción 2:3, dentro de las paredes de la sala
  const cardGeo = new THREE.PlaneGeometry(CARD_W, CARD_H);
  const yaw = (r) => (r[3] > r[4] ? -Math.PI / 2 : 0); // salas 3×2: «M-0x» se lee de izquierda a derecha
  const qFlat = (r) => new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, yaw(r), 0, 'YXZ'));
  const centre = (r) => at(r[1] + (r[3] - 1) / 2, r[2] + (r[4] - 1) / 2);
  const CARD_Y = FLOOR.room + 0.012;

  const REVEAL = ROOMS.find((r) => r[0] === 1 && r[1] === 29 && r[2] === 12); // sala roja junto al Main Hall
  for (let level = 1; level <= 6; level++) {
    const list = ROOMS.filter((r) => r[0] === level && r !== REVEAL);
    const mat = new THREE.MeshBasicMaterial({ map: tex(`img/cartas/n${level}-back.webp`), color: 0xbfbfbf });
    const mesh = new THREE.InstancedMesh(cardGeo, mat, list.length);
    list.forEach((r, k) => {
      const [x, z] = centre(r);
      mesh.setMatrixAt(k, m4.compose(p.set(x, CARD_Y, z), qFlat(r), s.set(1, 1, 1)));
    });
    scene.add(mesh);
  }

  // La carta que se revela: se levanta del centro de su sala, gira y muestra a Aegis
  const card = new THREE.Group();
  const back = new THREE.Mesh(cardGeo, new THREE.MeshBasicMaterial({ map: tex(section.dataset.cardBack), color: 0xbfbfbf }));
  const front = new THREE.Mesh(cardGeo, new THREE.MeshBasicMaterial({ map: tex(section.dataset.cardFront) }));
  front.rotation.y = Math.PI;
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: C.accent, emissiveIntensity: 0, toneMapped: false });
  const cardFrame = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W + 0.14, CARD_H + 0.14), frameMat);
  cardFrame.rotation.y = Math.PI;
  cardFrame.position.z = 0.006;
  card.add(back, front, cardFrame);
  const [cx, cz] = centre(REVEAL);
  scene.add(card);
  const qStart = qFlat(REVEAL);
  const qUp = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0));
  roomLight.position.set(cx, 2.4, cz + 1.8);

  // Halo en el suelo de la sala revelada
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 128;
  const g2 = glowCanvas.getContext('2d');
  const grad = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, `#${C.accent.getHexString(THREE.SRGBColorSpace)}`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g2.fillStyle = grad;
  g2.fillRect(0, 0, 128, 128);
  const glowMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(glowCanvas), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(cx, FLOOR.room + 0.03, cz);
  scene.add(glow);

  // ---------- Operativos ----------
  // Miniaturas modeladas: Runner (casco con aletas, bufanda y hoja), Hacker (capucha, visor y pantalla holográfica),
  // Ex-Op (gabardina, gafas y dos pistolas). Sobre peana con anillo de su color.
  const ops = [['runner', 1.3, 0.3], ['hacker', 2.5, -0.25], ['exop', 3.7, 0.3]].map(([k, x, z]) => {
    const fig = buildOperative(k, { color: C[k], metal: C.metal, glasses: C.glasses, shadows });
    fig.position.set(x, FLOOR.H, z);
    fig.rotation.y = -0.35;
    fig.scale.setScalar(1.45);
    scene.add(fig);
    return fig;
  });

  // ---------- Postprocesado: el brillo de umbrales, visores y la carta ----------
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.7, 0.45, 0.88);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ---------- Ruta de cámara ----------
  // Un punto de control por parada (0, 2, 3 y 5); el scroll se reparte para que cada texto caiga en su punto.
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  const camPath = new THREE.CatmullRomCurve3([
    v(-5, 31, 29), v(-3, 19, 18), v(-2.2, 9.6, 10.4), v(6.5, 10.5, 10), v(cx - 2.6, 4.4, cz + 7.4), v(cx - 1.2, 3.1, cz + 8.6),
  ], false, 'centripetal');
  const lookPath = new THREE.CatmullRomCurve3([
    v(0, 0, 0), v(1.5, 0.2, 0), v(2.6, 0.6, -0.2), v(5.5, 0, -1.5), v(cx - 0.4, 1.0, cz), v(cx - 0.5, 1.95, cz),
  ], false, 'centripetal');
  const KEYS = [[0, 0], [0.36, 0.4], [0.68, 0.6], [1, 1]];
  const STOPS = KEYS.map(([t]) => t);
  const along = (t) => {
    for (let k = 1; k < KEYS.length; k++) {
      const [t0, u0] = KEYS[k - 1], [t1, u1] = KEYS[k];
      if (t <= t1) return u0 + (u1 - u0) * THREE.MathUtils.smootherstep(t, t0, t1);
    }
    return 1;
  };

  let target = 0, current = 0, raf = 0, visible = true, tall = false;

  function readProgress() {
    const r = section.getBoundingClientRect();
    const span = section.offsetHeight - window.innerHeight;
    const pr = span > 0 ? Math.min(1, Math.max(0, -r.top / span)) : 0;
    if (reduce.matches) return STOPS.reduce((a, b) => (Math.abs(b - pr) < Math.abs(a - pr) ? b : a));
    return pr;
  }

  function place(t) {
    const u = along(t);
    const look = lookPath.getPoint(u);
    camera.position.copy(camPath.getPoint(u));
    if (tall) { look.x += 0.4 * u; camera.position.sub(look).multiplyScalar(1.3).add(look); }
    camera.lookAt(look);

    const up = THREE.MathUtils.smoothstep(t, 0.74, 0.95);
    card.quaternion.slerpQuaternions(qStart, qUp, up);
    card.position.set(cx, THREE.MathUtils.lerp(CARD_Y, 2.0, up), cz);
    card.scale.setScalar(THREE.MathUtils.lerp(1, 1.3, up));
    const lit = THREE.MathUtils.smoothstep(t, 0.86, 0.98);
    frameMat.emissiveIntensity = lit * 2.4;
    back.material.color.setScalar(THREE.MathUtils.lerp(0.75, 1, up));
    glowMat.opacity = up * 0.45 + lit * 0.55;
    roomLight.intensity = THREE.MathUtils.smoothstep(t, 0.6, 0.85) * 6 + lit * 8;
  }

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    const dpr = Math.min(window.devicePixelRatio, small.matches ? 1.5 : 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    bloom.resolution.set(w / 2, h / 2);
    tall = w / h < 0.8;
    camera.aspect = w / h;
    camera.fov = tall ? 60 : 40;
    // Encuadre desplazado: a la derecha del texto en escritorio, hacia arriba en móvil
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
    composer.render();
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
  void ops;
}

if (section && canvas && webglOk()) init();
