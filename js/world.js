// Vuelo de cámara sobre el tablero real de CyberDungeon.
// El scroll es nativo: la cámara solo lee el progreso de la sección #inicio.
// Se renderiza bajo demanda (sin bucle continuo) y nunca si la sección no está en pantalla.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { MAP, ROOMS, DOORS, WALL_RES, WALL_RECTS } from './map.js';
import { wallSide, wallGlow, wallTop, floorTile, skyTexture } from './textures.js';
import { buildOperative } from './operatives3d.js';
import { buildCity } from './city.js';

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
  renderer.shadowMap.enabled = false; // sin sombras proyectadas: el tablero se lee limpio
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // La luz no se mueve: el mapa de sombras se calcula una vez y solo se rehace cuando se mueve la carta
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const C = {
    paper: token('--color-paper'),
    wall: token('--color-wall'),
    wallTop: token('--color-wall-top'),
    corridor: token('--color-corridor'),
    hall: token('--color-hall'),
    grey: token('--color-room-grey'),
    r: token('--color-l1'), m: token('--color-l2'), y: token('--color-l3'),
    t: token('--color-l4'), p: token('--color-l5'), b: token('--color-l6'),
    l5: token('--color-l5'), runner: token('--color-runner'), hacker: token('--color-hacker'), exop: token('--color-exop'),
    road: token('--color-road'), muted: token('--color-muted'), accent: token('--color-accent'), cyan: token('--color-cyan'), horizon: token('--color-horizon'), metal: token('--color-metal'), glasses: token('--color-l5'),
  };

  const scene = new THREE.Scene();
  // Cielo en degradado y niebla del color del horizonte: el fondo deja de ser un negro plano
  scene.background = skyTexture(C.paper, C.horizon);
  scene.fog = new THREE.FogExp2(C.horizon.getHex(), 0.011);
  // Reflejos suaves para el metal de las fichas
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;

  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 260);

  // El complejo es la planta LIFT de un edificio: debajo hay plantas con su acceso a la calle
  const LIFT = 2;
  const complex = new THREE.Group();
  complex.position.y = LIFT;
  scene.add(complex);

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
  const hallLight = new THREE.PointLight(C.hall.getHex(), 4, 7, 1.8);
  hallLight.position.set(2.5, 2.4, 0.6);
  complex.add(hallLight);
  const roomLight = new THREE.PointLight(C.r.getHex(), 0, 9, 1.4);
  complex.add(roomLight);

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

  // ---------- Muros ----------
  // Salen de los píxeles negros de la imagen del tablero, fusionados en rectángulos:
  // bloques gruesos y bordes finos de sala vienen de la misma fuente y encajan exactos.
  const wallMat = new THREE.MeshStandardMaterial({ color: C.wall, map: wallSide(), roughness: 0.62, metalness: 0.35, emissive: C.cyan, emissiveMap: wallGlow(), emissiveIntensity: 1.1 });
  const topMat = new THREE.MeshStandardMaterial({ color: C.wallTop, map: wallTop(), roughness: 0.55, metalness: 0.45 });
  const R = WALL_RES, X0 = -W / 2, Z0 = -H / 2;
  const rects = WALL_RECTS.map(([x, y, w, h]) => [X0 + x * R, Z0 + y * R, w * R, h * R]);
  // Contorno del tablero original: una franja arriba, dos salientes abajo y la muesca del lado derecho
  // (la muesca ya es un hueco en el muro de la imagen). Mismas casillas que la imagen, sin marco añadido.
  // La imagen original dibuja un trozo de muro sobre una entrada (la sala de nivel 4 junto al pasillo de
  // la fila 16): se recorta para que la puerta quede abierta, como en el juego.
  {
    const hole = [X0 + 29 - 0.15, Z0 + 16.1, 0.3, 0.8];
    const keep = [];
    rects.forEach(([x, z, w, d]) => {
      const [hx, hz, hw, hd] = hole;
      if (hx >= x + w || hx + hw <= x || hz >= z + d || hz + hd <= z) { keep.push([x, z, w, d]); return; }
      if (hz > z) keep.push([x, z, w, hz - z]);
      if (hz + hd < z + d) keep.push([x, hz + hd, w, z + d - hz - hd]);
      const m0 = Math.max(z, hz), m1 = Math.min(z + d, hz + hd);
      if (hx > x) keep.push([x, m0, hx - x, m1 - m0]);
      if (hx + hw < x + w) keep.push([hx + hw, m0, x + w - hx - hw, m1 - m0]);
    });
    rects.length = 0; rects.push(...keep);
  }
  // Contorno exacto del tablero original, en casillas: los muros de la imagen van de 0,05 a 47,95 y
  // terminan abajo en 26,95; la franja superior, los dos salientes y la muesca derecha siguen el dibujo.
  const L = 0.05, Rt = 47.95, B = 26.95;
  rects.push([X0 + L, Z0 - 1, Rt - L, 1.06], [X0 + 1.05, Z0 + B - 0.01, 18.95, 28 - B + 0.01], [X0 + 32, Z0 + B - 0.01, 5, 28 - B + 0.01]);
  const OUTLINE = [[L, -1], [Rt, -1], [Rt, 11.95], [46.95, 11.95], [46.95, 13.05], [Rt, 13.05], [Rt, B], [37, B], [37, 28], [32, 28], [32, B], [20, B], [20, 28], [1.05, 28], [1.05, 25.95], [L, 25.95]]
    .map(([i, j]) => [X0 + i, Z0 + j]);
    .map(([i, j]) => [X0 + i, Z0 + j]);
  const sides = { pos: [], nrm: [], uv: [], idx: [] }, tops = { pos: [], nrm: [], uv: [], idx: [] };
  const quad = (b, pts, n, uvs) => {
    const o = b.pos.length / 3;
    pts.forEach((v) => b.pos.push(...v));
    for (let k = 0; k < 4; k++) b.nrm.push(...n);
    uvs.forEach((u) => b.uv.push(...u));
    b.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  rects.forEach(([x, z, w, d]) => {
    const x1 = x + w, z1 = z + d, y = WALL_H;
    // Techo: coordenadas de mundo, una placa por casilla
    quad(tops, [[x, y, z1], [x1, y, z1], [x1, y, z], [x, y, z]], [0, 1, 0], [[x, -z1], [x1, -z1], [x1, -z], [x, -z]]);
    // Caras laterales: u a lo largo del muro, v en altura (un panel por casilla)
    quad(sides, [[x, 0, z1], [x1, 0, z1], [x1, y, z1], [x, y, z1]], [0, 0, 1], [[x, 0], [x1, 0], [x1, 1], [x, 1]]);
    quad(sides, [[x1, 0, z], [x, 0, z], [x, y, z], [x1, y, z]], [0, 0, -1], [[-x1, 0], [-x, 0], [-x, 1], [-x1, 1]]);
    quad(sides, [[x1, 0, z1], [x1, 0, z], [x1, y, z], [x1, y, z1]], [1, 0, 0], [[-z1, 0], [-z, 0], [-z, 1], [-z1, 1]]);
    quad(sides, [[x, 0, z], [x, 0, z1], [x, y, z1], [x, y, z]], [-1, 0, 0], [[z, 0], [z1, 0], [z1, 1], [z, 1]]);
  });
  const toGeo = (b) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    g.setIndex(b.idx);
    return g;
  };
  const wallMesh = new THREE.Mesh(toGeo(sides), wallMat);
  const topMesh = new THREE.Mesh(toGeo(tops), topMat);
  wallMesh.castShadow = wallMesh.receiveShadow = topMesh.castShadow = topMesh.receiveShadow = shadows;
  complex.add(wallMesh, topMesh);

  // ---------- Suelos ----------
  // Pasillos, Main Hall, salas grises y salas de nivel: una baldosa por casilla
  const floorsList = MAP.flatMap((row, j) => [...row].map((ch, i) => [i, j, ch])).filter(([, , ch]) => ch !== '#');
  const floorMat = new THREE.MeshStandardMaterial({ map: floorTile(), roughness: 0.55, metalness: 0.25 });
  const floors = new THREE.InstancedMesh(box, floorMat, floorsList.length);
  floorsList.forEach(([i, j, ch], k) => {
    const [x, z] = at(i, j);
    const h = floorH(ch);
    floors.setMatrixAt(k, m4.compose(p.set(x, h / 2, z), q, s.set(0.985, h, 0.985)));
    floors.setColorAt(k, ch === '.' ? C.corridor : ch === 'H' ? C.hall.clone().multiplyScalar(0.7) : ch === 'g' ? C.grey : C[ch].clone().multiplyScalar(0.5));
  });
  floors.receiveShadow = shadows;
  complex.add(floors);

  // La ciudad a la misma escala: el complejo es un edificio más, con su acera y avenidas alrededor
  const sideTiles = floorTile();
  const city = buildCity({ C, board: [W / 2 + 0.5 + 2.5, H / 2 + 0.5 + 2.5], podium: { outline: OUTLINE, height: LIFT, front: Z0 + B }, tiles: sideTiles, small: small.matches });
  scene.add(city.group);


  // Accesos: el hueco de la puerta lleva un umbral luminoso del color del nivel, sobre el borde de la sala
  const edge = (i, j, side) => {
    const [x, z] = at(i, j);
    return side === 0 ? [x - 0.5, z, true] : side === 1 ? [x + 0.5, z, true] : side === 2 ? [x, z - 0.5, false] : [x, z + 0.5, false];
  };
  const doorMat = new THREE.MeshBasicMaterial({ toneMapped: false });
  const doors = new THREE.InstancedMesh(box, doorMat, DOORS.length);
  DOORS.forEach(([i, j, side, level], k) => {
    const [x, z, vertical] = edge(i, j, side);
    doors.setMatrixAt(k, m4.compose(p.set(x, FLOOR.room + 0.02, z), q, vertical ? s.set(0.1, 0.03, 0.8) : s.set(0.8, 0.03, 0.1)));
    doors.setColorAt(k, C['rmytpb'[level - 1]].clone().multiplyScalar(2.2)); // por encima de 1 para que brille
  });
  complex.add(doors);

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
    complex.add(mesh);
  }

  // La carta que se revela: se levanta del centro de su sala, gira y muestra a Aegis
  const card = new THREE.Group();
  const back = new THREE.Mesh(cardGeo, new THREE.MeshBasicMaterial({ map: tex(section.dataset.cardBack), color: 0xbfbfbf }));
  const front = new THREE.Mesh(cardGeo, new THREE.MeshBasicMaterial({ map: tex(section.dataset.cardFront) }));
  front.rotation.y = Math.PI;
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: C.r, emissiveIntensity: 0, toneMapped: false });
  const cardFrame = new THREE.Mesh(new THREE.PlaneGeometry(CARD_W + 0.14, CARD_H + 0.14), frameMat);
  cardFrame.rotation.y = Math.PI;
  cardFrame.position.z = 0.006;
  card.add(back, front, cardFrame);
  const [cx, cz] = centre(REVEAL);
  complex.add(card);
  const qStart = qFlat(REVEAL);
  const qUp = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0));
  roomLight.position.set(cx, 2.4, cz + 1.8);

  // Halo en el suelo de la sala revelada
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = glowCanvas.height = 128;
  const g2 = glowCanvas.getContext('2d');
  const grad = g2.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, `#${C.r.getHexString(THREE.SRGBColorSpace)}`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g2.fillStyle = grad;
  g2.fillRect(0, 0, 128, 128);
  const glowMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(glowCanvas), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), glowMat);
  glow.rotation.x = -Math.PI / 2;
  glow.position.set(cx, FLOOR.room + 0.03, cz);
  complex.add(glow);

  // ---------- Operativos ----------
  // Miniaturas modeladas: Runner (casco con aletas, bufanda y hoja), Hacker (capucha, visor y pantalla holográfica),
  // Ex-Op (gabardina, gafas y dos pistolas). Sobre peana con anillo de su color.
  const ops = [['runner', 25, 13], ['hacker', 26, 13], ['exop', 27, 13]].map(([k, x, z]) => {
    const fig = buildOperative(k, { color: C[k], metal: C.metal, glasses: C.glasses, shadows });
    // centro exacto de su casilla del Main Hall
    const [fx, fz] = at(x, z);
    fig.position.set(fx, FLOOR.H, fz);
    fig.rotation.y = -0.35;
    fig.scale.setScalar(1.25); // peana de 0,46 de radio: cabe dentro de la casilla
    complex.add(fig);
    return fig;
  });

  // ---------- Postprocesado: el brillo de umbrales, visores y la carta ----------
  // Antialiasing: el render intermedio del postprocesado lleva MSAA (sin él salen dientes de sierra)
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.7, 0.45, 0.88);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // ---------- Ruta de cámara ----------
  // Un punto de control por parada (0, 2, 3 y 5); el scroll se reparte para que cada texto caiga en su punto.
  const v = (x, y, z) => new THREE.Vector3(x, y + LIFT, z);
  const camPath = new THREE.CatmullRomCurve3([
    v(-14, 50, 54), v(-5, 24, 24), v(-2.2, 9.6, 10.4), v(6.5, 10.5, 10), v(cx - 2.6, 4.4, cz + 7.4), v(cx - 1.2, 3.1, cz + 8.6),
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
    // En reposo arriba del todo, la cámara orbita muy despacio sobre la ciudad
    if (!reduce.matches && u < 0.25) { const k = (1 - u / 0.25) * 2.2, tt = clock.elapsedTime * 0.12; camera.position.x += Math.sin(tt) * k; camera.position.z += Math.cos(tt) * k * 0.6; }
    camera.lookAt(look);

    // Primero se eleva en plano por encima de los muros y solo entonces gira: nunca atraviesa el tablero
    const lift = THREE.MathUtils.smoothstep(t, 0.72, 0.82);
    const up = THREE.MathUtils.smoothstep(t, 0.8, 0.95);
    card.quaternion.slerpQuaternions(qStart, qUp, up);
    card.position.set(cx, CARD_Y + lift * (2.15 - CARD_Y), cz);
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

  // Con movimiento permitido la ciudad está viva (el tráfico circula) mientras el recorrido está en pantalla;
  // con movimiento reducido solo se dibuja cuando cambia el scroll.
  const clock = new THREE.Clock();
  let lastCard = -1;
  function frame() {
    raf = 0;
    if (!visible) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    const d = target - current;
    current = reduce.matches ? target : current + d * 0.12;
    if (Math.abs(target - current) < 0.0004) current = target;
    place(current);
    const cardT = Math.round(current * 400);
    if (cardT !== lastCard && current > 0.7) { renderer.shadowMap.needsUpdate = true; lastCard = cardT; }
    const alive = !reduce.matches && !small.matches; // en móvil, sin bucle continuo para ahorrar batería
    if (alive) city.update(dt);
    composer.render();
    if (current !== target || alive) raf = requestAnimationFrame(frame);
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
