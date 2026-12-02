// Vuelo de cámara sobre el tablero real de CyberDungeon.
// El scroll es nativo: la cámara solo lee el progreso de la sección #inicio.
// Se renderiza bajo demanda (sin bucle continuo) y nunca si la sección no está en pantalla.
import * as THREE from '../vendor/three.module.min.js';
import { MAP, ROOMS, ROOM_WALLS, DOORS } from './map.js';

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

  const WALL_H = 1.0;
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
    const h = WALL_H; // misma altura en todo el complejo: encima podría ir otro piso
    walls.setMatrixAt(k, m4.compose(p.set(x, h / 2, z), q, s.set(1, h, 1)));
    walls.setColorAt(k, C.wall);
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


  // Muros de las salas: cada borde sin puerta se cierra con un muro bajo; en cada acceso, un umbral del color del nivel
  const edge = (i, j, side) => {
    const [x, z] = at(i, j);
    return [x + [-0.5, 0.5, 0, 0][side], z + [0, 0, -0.5, 0.5][side], side < 2];
  };
  const roomWalls = new THREE.InstancedMesh(box, wallMat, ROOM_WALLS.length);
  ROOM_WALLS.forEach(([i, j, side], k) => {
    const [x, z, vertical] = edge(i, j, side);
    roomWalls.setMatrixAt(k, m4.compose(p.set(x, WALL_H / 2, z), q, vertical ? s.set(0.16, WALL_H, 1.16) : s.set(1.16, WALL_H, 0.16)));
    roomWalls.setColorAt(k, C.wall);
  });
  roomWalls.castShadow = roomWalls.receiveShadow = renderer.shadowMap.enabled;
  scene.add(roomWalls);

  const doorMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const doors = new THREE.InstancedMesh(box, doorMat, DOORS.length);
  DOORS.forEach(([i, j, side, level], k) => {
    const [x, z, vertical] = edge(i, j, side);
    doors.setMatrixAt(k, m4.compose(p.set(x, 0.33, z), q, vertical ? s.set(0.22, 0.05, 0.86) : s.set(0.86, 0.05, 0.22)));
    doors.setColorAt(k, C['rmytpb'[level - 1]]);
  });
  scene.add(doors);

  // Cartas boca abajo: una por sala de nivel, tumbada sobre sus 2×3 o 3×2 casillas, con el reverso de su nivel
  const loader = new THREE.TextureLoader();
  const tex = (src) => {
    const t = loader.load(src, requestRender);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return t;
  };
  const ROOM_TOP = height.r ?? 0.3;
  const cardGeo = new THREE.PlaneGeometry(1.86, 2.82); // proporción de carta 2:3, casi toda la sala
  const yaw = (r) => (r[3] > r[4] ? -Math.PI / 2 : 0); // salas 3×2: la carta se gira 90° para que se lea M-0x de izquierda a derecha
  const qFlat = (r) => new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, yaw(r), 0, 'YXZ'));
  const centre = (r) => at(r[1] + (r[3] - 1) / 2, r[2] + (r[4] - 1) / 2);

  const REVEAL = ROOMS.find((r) => r[0] === 1 && r[1] === 29 && r[2] === 12); // la sala roja junto al Main Hall
  for (let level = 1; level <= 6; level++) {
    const list = ROOMS.filter((r) => r[0] === level && r !== REVEAL);
    const mesh = new THREE.InstancedMesh(cardGeo, new THREE.MeshBasicMaterial({ map: tex(`img/cartas/n${level}-back.webp`) }), list.length);
    list.forEach((r, k) => {
      const [x, z] = centre(r);
      mesh.setMatrixAt(k, m4.compose(p.set(x, ROOM_TOP + 0.012, z), qFlat(r), s.set(1, 1, 1)));
    });
    mesh.receiveShadow = renderer.shadowMap.enabled;
    scene.add(mesh);
  }

  // La carta que se revela: se levanta del centro de su sala, gira y muestra a Aegis, enmarcada y con luz propia
  const card = new THREE.Group();
  const back = new THREE.Mesh(cardGeo, new THREE.MeshBasicMaterial({ map: tex(section.dataset.cardBack) }));
  const front = new THREE.Mesh(cardGeo, new THREE.MeshBasicMaterial({ map: tex(section.dataset.cardFront) }));
  front.rotation.y = Math.PI;
  const frameMat = new THREE.MeshBasicMaterial({ color: C.accent, transparent: true, opacity: 0 });
  const cardFrame = new THREE.Mesh(new THREE.PlaneGeometry(1.86 + 0.16, 2.82 + 0.16), frameMat);
  cardFrame.rotation.y = Math.PI;
  cardFrame.position.z = 0.006;
  card.add(back, front, cardFrame);
  const [cx, cz] = centre(REVEAL);
  scene.add(card);
  const qStart = qFlat(REVEAL);
  const qUp = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0));

  // Halo en el suelo de la sala: degradado radial del color de acento
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 128;
  const g = glowCanvas.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, `#${C.accent.getHexString(THREE.SRGBColorSpace)}`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const glowMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(glowCanvas), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(cx, ROOM_TOP + 0.02, cz);
  scene.add(glow);
  roomLight.position.set(cx, 2.4, cz + 1.8);

  // Los tres operativos en el Main Hall: figuras recortadas de su arte, sobre una peana de su color, siempre de cara a la cámara
  const HALL_TOP = height.H;
  const standees = [['runner', 1.35, 0.25], ['hacker', 2.5, -0.15], ['exop', 3.65, 0.25]].map(([k, x, z]) => {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.08, 40), new THREE.MeshStandardMaterial({ color: C[k], roughness: 0.4, metalness: 0.3 }));
    base.position.y = 0.04;
    base.castShadow = renderer.shadowMap.enabled;
    const map = tex(`img/operativos/${k}.webp`);
    const figure = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 1.5), new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide }));
    figure.position.y = 0.08 + 0.75;
    figure.castShadow = renderer.shadowMap.enabled;
    figure.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.5 });
    g.add(base, figure);
    g.position.set(x, HALL_TOP, z);
    scene.add(g);
    return g;
  });

  // Ruta de cámara: vista del complejo → descenso al Main Hall → pasillo → sala roja
  const v = (x, y, z) => new THREE.Vector3(x, y, z);
  // Un punto de control por parada (0, 2, 3 y 5); el progreso del scroll se reparte para que cada texto caiga en su punto
  const camPath = new THREE.CatmullRomCurve3([
    v(-4, 30, 30), v(-1, 14, 14), v(2.2, 3.3, 5.2), v(4.2, 7.5, 6.5), v(cx - 2.8, 4.0, cz + 7.2), v(cx - 1.2, 3.0, cz + 8.4),
  ], false, 'centripetal');
  const lookPath = new THREE.CatmullRomCurve3([
    v(0, 0, 0), v(1.5, 0.3, 0), v(2.5, 1.0, 0), v(4.8, 0.2, -0.6), v(cx - 0.4, 1.0, cz), v(cx - 0.5, 1.9, cz),
  ], false, 'centripetal');
  const KEYS = [[0, 0], [0.36, 0.4], [0.68, 0.6], [1, 1]]; // [progreso, posición en la curva]
  const along = (t) => {
    for (let k = 1; k < KEYS.length; k++) {
      const [t0, u0] = KEYS[k - 1], [t1, u1] = KEYS[k];
      if (t <= t1) return u0 + (u1 - u0) * THREE.MathUtils.smootherstep(t, t0, t1);
    }
    return 1;
  };
  const STOPS = [0, 0.36, 0.68, 1];

  let target = 0, current = 0, raf = 0, visible = true, tall = false;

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
    const u = along(t);
    const look = lookPath.getPoint(u);
    camera.position.copy(camPath.getPoint(u));
    // En pantallas verticales la cámara se aleja un poco para que quepan las figuras y la carta
    if (tall) { look.x += 0.5 * u; camera.position.sub(look).multiplyScalar(1.3).add(look); }
    camera.lookAt(look);
    standees.forEach((g) => { g.rotation.y = Math.atan2(camera.position.x - g.position.x, camera.position.z - g.position.z); });
    // En el último tramo la carta se levanta del centro de la sala y se da la vuelta
    const up = THREE.MathUtils.smoothstep(t, 0.74, 0.95);
    card.quaternion.slerpQuaternions(qStart, qUp, up);
    card.position.set(cx, THREE.MathUtils.lerp(ROOM_TOP + 0.012, 2.05, up), cz);
    card.scale.setScalar(THREE.MathUtils.lerp(1, 1.18, up));
    const lit = THREE.MathUtils.smoothstep(t, 0.86, 0.98);
    frameMat.opacity = lit;
    glowMat.opacity = up * 0.45 + lit * 0.55;
    roomLight.intensity = THREE.MathUtils.smoothstep(t, 0.6, 0.85) * 6 + lit * 8;
  }

  function resize() {
    const w = stage.clientWidth, h = stage.clientHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, small.matches ? 1.5 : 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    tall = w / h < 0.8;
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
