// La ciudad alrededor del complejo, a la misma escala: una planta del complejo mide 1 unidad.
// El complejo ocupa una planta alta de su edificio; abajo, el vestíbulo con su acceso a la calle.
// Manzanas con avenidas, pasos de cebra y marcas que se cortan en los cruces, semáforos que ordenan
// el tráfico, farolas, neones, azoteas con depósitos, máquinas, placas y vallas luminosas, y gente
// paseando por las aceras. Casi todo es geometría fusionada o instanciada: pocas llamadas de dibujo.
import * as THREE from 'three';

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const hexOf = (c) => `#${c.getHexString(THREE.SRGBColorSpace)}`;

function canvasTexture(w, h, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Fachada: la textura cubre 8 × 8 unidades (8 plantas de 16 ventanas), así el patrón casi no se repite.
// Cada ventana se enciende o no por separado; algunas plantas tienden a estar más vivas que otras.
const FACADE_UV = 1 / 8;
function facadeTextures(seed, colors, litRatio) {
  const r = rng(seed);
  const cols = 16, rows = 8;
  const lit = [];
  for (let y = 0; y < rows; y++) {
    const mood = litRatio * (0.4 + r() * 1.2);
    for (let x = 0; x < cols; x++) lit.push(r() < mood ? colors[r() < 0.8 ? Math.floor(r() * 2) : 2 + Math.floor(r() * (colors.length - 2))] : null);
  }
  const draw = (emissive) => (g, w, h) => {
    const cw = w / cols, rh = h / rows;
    g.fillStyle = emissive ? '#000' : '#5e5e6b'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const c = lit[y * cols + x];
      const wx = x * cw + cw * 0.14, wy = y * rh + rh * 0.2, ww = cw * 0.72, wh = rh * 0.58;
      if (emissive) {
        if (c) { g.fillStyle = c; g.globalAlpha = 0.55 + ((x * 7 + y * 3) % 5) * 0.09; g.fillRect(wx, wy, ww, wh); g.globalAlpha = 1; }
      } else {
        g.fillStyle = '#23232e'; g.fillRect(wx, wy, ww, wh);
        g.fillStyle = '#34343f'; g.fillRect(wx + ww / 2 - 1, wy, 2, wh);              // parteluz
        if (((x * 5 + y * 3) % 9) === 0) { g.fillStyle = '#3c3c49'; g.fillRect(wx, wy, ww, wh * 0.55); } // persiana
      }
    }
    if (!emissive) { g.fillStyle = '#4a4a57'; for (let y = 0; y < rows; y++) g.fillRect(0, y * rh, w, 5); }
  };
  return { map: canvasTexture(512, 512, draw(false)), emissiveMap: canvasTexture(512, 512, draw(true)) };
}

// Letrero de neón: barras y trazos que recuerdan a caracteres
function signTexture(seed, w = 64, h = 256) {
  const r = rng(seed);
  return canvasTexture(w, h, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = '#fff';
    const horiz = w > h;
    const n = horiz ? Math.floor(w / 40) : Math.floor(h / 36);
    for (let k = 0; k < n; k++) {
      for (let j = 0; j < 4; j++) {
        const x = horiz ? 12 + k * 40 + r() * 20 : 12 + r() * (w - 30);
        const y = horiz ? 14 + r() * (h - 34) : 16 + k * 36 + r() * 20;
        const hz = r() < 0.5;
        g.fillRect(x, y, hz ? 8 + r() * 14 : 4, hz ? 4 : 8 + r() * 12);
      }
    }
  }, false);
}

// Rótulo del acceso al complejo
function entranceSign() {
  return canvasTexture(1024, 160, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff';
    g.font = '800 96px "Archivo", "Arial Black", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('CYBERDUNGEON', w / 2, h / 2 + 4);
  }, false);
}

class Merge {
  constructor() { this.pos = []; this.nrm = []; this.uv = []; this.idx = []; }
  quad(pts, n, uvs) {
    const o = this.pos.length / 3;
    pts.forEach((v) => this.pos.push(...v));
    for (let k = 0; k < 4; k++) this.nrm.push(...n);
    uvs.forEach((u) => this.uv.push(...u));
    this.idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  // Caja con UV en unidades de mundo (escala s), de y0 a y1; caras opcionales
  box(x, z, w, d, y0, y1, s = 0.5, top = true) {
    const x1 = x + w, z1 = z + d;
    this.quad([[x, y0, z1], [x1, y0, z1], [x1, y1, z1], [x, y1, z1]], [0, 0, 1], [[x * s, y0 * s], [x1 * s, y0 * s], [x1 * s, y1 * s], [x * s, y1 * s]]);
    this.quad([[x1, y0, z], [x, y0, z], [x, y1, z], [x1, y1, z]], [0, 0, -1], [[-x1 * s, y0 * s], [-x * s, y0 * s], [-x * s, y1 * s], [-x1 * s, y1 * s]]);
    this.quad([[x1, y0, z1], [x1, y0, z], [x1, y1, z], [x1, y1, z1]], [1, 0, 0], [[-z1 * s, y0 * s], [-z * s, y0 * s], [-z * s, y1 * s], [-z1 * s, y1 * s]]);
    this.quad([[x, y0, z], [x, y0, z1], [x, y1, z1], [x, y1, z]], [-1, 0, 0], [[z * s, y0 * s], [z1 * s, y0 * s], [z1 * s, y1 * s], [z * s, y1 * s]]);
    if (top) this.quad([[x, y1, z1], [x1, y1, z1], [x1, y1, z], [x, y1, z]], [0, 1, 0], [[x * s, -z1 * s], [x1 * s, -z1 * s], [x1 * s, -z * s], [x * s, -z * s]]);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    return g;
  }
}

function intervals(half, road, sizes, limit) {
  const out = [[-half, half]];
  let a = half + road, k = 0;
  while (a < limit) { const s = sizes[k++ % sizes.length]; out.push([a, a + s]); a += s + road; }
  a = -half - road; k = 2;
  while (a > -limit) { const s = sizes[k++ % sizes.length]; out.push([a - s, a]); a -= s + road; }
  return out.sort((p, q) => p[0] - q[0]);
}

export function buildCity({ C, board, podium, tiles, small }) {
  const group = new THREE.Group();
  const r = rng(20261202);
  const ROAD = 7, LIMIT = small ? 90 : 140;
  const [hx, hz] = board;
  const xs = intervals(hx, ROAD, [30, 22, 38, 26, 34], LIMIT);
  const zs = intervals(hz, ROAD, [24, 18, 30, 22], LIMIT * 0.8);
  const XMIN = xs[0][0], XMAX = xs[xs.length - 1][1], ZMIN = zs[0][0], ZMAX = zs[zs.length - 1][1];

  // ---------- Calzada ----------
  const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(LIMIT * 2.6, LIMIT * 2.6), new THREE.MeshStandardMaterial({ color: C.road, roughness: 0.85, metalness: 0.2 }));
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.y = -0.02;
  asphalt.receiveShadow = true;
  group.add(asphalt);

  // ---------- Edificios ----------
  const palette = [hexOf(C.p), hexOf(C.hall), hexOf(C.cyan), hexOf(C.m)]; // cálida, fría y algún neón
  const VARIANTS = [
    { tex: facadeTextures(7, palette, 0.22), color: C.wallTop },
    { tex: facadeTextures(19, palette, 0.38), color: C.wall },
    { tex: facadeTextures(31, palette, 0.55), color: C.metal },
  ];
  const facades = VARIANTS.map(() => new Merge());
  const walk = new Merge(), roofs = new Merge(), parapets = new Merge();
  const roofBoxes = [], tanks = [], antennas = [], signs = [], panels = [], lamps = [], blocks = [];
  const posts = [], rails = [], huts = [], chimneys = [], doors = [];
  // Azotea con baldosa: coordenadas de textura en unidades de mundo, una baldosa por unidad
  const roofQuad = (x0, z0, x1, z1, y) => roofs.quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [0, 1, 0], [[x0, -z1], [x1, -z1], [x1, -z0], [x0, -z0]]);
  // Borde de azotea: bordillo bajo y barandilla de postes con pasamanos
  const parapet = (x0, z0, x1, z1, y) => {
    const t = 0.16, h = 0.18;
    parapets.box(x0, z0, x1 - x0, t, y, y + h); parapets.box(x0, z1 - t, x1 - x0, t, y, y + h);
    parapets.box(x0, z0, t, z1 - z0, y, y + h); parapets.box(x1 - t, z0, t, z1 - z0, y, y + h);
    const H = y + 0.75, o = 0.08;
    rails.push([(x0 + x1) / 2, H, z0 + o, x1 - x0, 0], [(x0 + x1) / 2, H, z1 - o, x1 - x0, 0], [x0 + o, H, (z0 + z1) / 2, z1 - z0, 1], [x1 - o, H, (z0 + z1) / 2, z1 - z0, 1]);
    for (let x = x0 + o; x <= x1 - o + 0.01; x += 1.2) posts.push([x, y, z0 + o], [x, y, z1 - o]);
    for (let z = z0 + o + 1.2; z < z1 - o; z += 1.2) posts.push([x0 + o, y, z], [x1 - o, y, z]);
  };
  const roofKit = (x0, z0, x1, z1, y, tall) => {
    parapet(x0, z0, x1, z1, y);
    const w = x1 - x0, d = z1 - z0;
    const at = (m) => [x0 + m + r() * Math.max(0, w - 2 * m), z0 + m + r() * Math.max(0, d - 2 * m)];
    // Caseta de la escalera, con su puerta
    const [hx0, hz0] = at(2.2); huts.push([hx0, y, hz0]);
    for (let k = 0; k < 3; k++) if (r() < 0.75) { const [ax, az] = at(1.6); roofBoxes.push([ax, y, az, 0.8 + r() * 1.4, 0.45 + r() * 0.6, 0.8 + r() * 1.1]); }
    if (r() < 0.5) { const [tx, tz] = at(2); tanks.push([tx, y, tz]); }
    for (let k = 0; k < (w * d > 120 ? 2 : 1); k++) { const [cx0, cz0] = at(1.5); chimneys.push([cx0, y, cz0, 1 + r() * 0.8]); }
    if (r() < 0.35 && w > 7 && d > 7) { const pz = z0 + d * 0.62; for (let i = 0; i < Math.floor((w - 4) / 1.4); i++) panels.push([x0 + 2 + i * 1.4, y, pz]); }
    if (tall || r() < 0.5) { const [nx, nz] = at(1.5); antennas.push([nx, y, nz, tall ? 3 + r() * 4 : 1.2 + r() * 2]); }
  };

  xs.forEach(([x0, x1]) => zs.forEach(([z0, z1]) => {
    walk.box(x0, z0, x1 - x0, z1 - z0, -0.02, 0.1, 1);
    blocks.push([x0, z0, x1, z1]);
    for (let x = x0 + 2; x < x1 - 1; x += 9) { lamps.push([x, z0 + 0.6, Math.PI]); lamps.push([x, z1 - 0.6, 0]); }
    for (let z = z0 + 2; z < z1 - 1; z += 9) { lamps.push([x0 + 0.6, z, -Math.PI / 2]); lamps.push([x1 - 0.6, z, Math.PI / 2]); }
    if (x0 === -hx && z0 === -hz) return; // la manzana del complejo

    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const dist = Math.hypot(cx, cz * 1.3);
    const near = dist < 60;
    const inset = 1.6, gap = 1.6;
    const W = x1 - x0 - inset * 2, D = z1 - z0 - inset * 2;
    const mode = r();
    const parts = mode < 0.3 ? [[0, 0, 1, 1]] : mode < 0.7 ? (W > D ? [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]] : [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]]) : [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]];
    parts.forEach(([u, v, su, sv]) => {
      const bx = x0 + inset + u * W + (u > 0 ? gap / 2 : 0), bz = z0 + inset + v * D + (v > 0 ? gap / 2 : 0);
      const bw = su * W - (su < 1 ? gap / 2 : 0), bd = sv * D - (sv < 1 ? gap / 2 : 0);
      const floors = Math.max(2, Math.round(near ? 3 + r() * 9 : 6 + Math.min(1, dist / 120) * 30 * (0.4 + r())));
      const f = facades[Math.floor(r() * facades.length)];
      if (floors > 14 && r() < 0.7) {
        const pd = 3 + Math.round(r() * 3);
        f.box(bx, bz, bw, bd, 0, pd, FACADE_UV, false);
        const ix = bw * 0.2, iz = bd * 0.2;
        f.box(bx + ix, bz + iz, bw - ix * 2, bd - iz * 2, pd, floors, FACADE_UV, false);
        roofQuad(bx, bz, bx + bw, bz + bd, pd + 0.01);
        parapet(bx, bz, bx + bw, bz + bd, pd);
        roofQuad(bx + ix, bz + iz, bx + bw - ix, bz + bd - iz, floors + 0.01);
        roofKit(bx + ix, bz + iz, bx + bw - ix, bz + bd - iz, floors, true);
      } else {
        f.box(bx, bz, bw, bd, 0, floors, FACADE_UV, false);
        roofQuad(bx, bz, bx + bw, bz + bd, floors + 0.01);
        roofKit(bx, bz, bx + bw, bz + bd, floors, false);
      }
      // Portales a pie de calle: uno o dos por edificio, en caras que dan a la acera
      for (let k = 0; k < (bw + bd > 30 ? 2 : 1); k++) {
        const face = Math.floor(r() * 4), u = 0.25 + r() * 0.5;
        doors.push(face === 0 ? [bx + bw * u, bz + bd + 0.02, 0] : face === 1 ? [bx + bw * u, bz - 0.02, Math.PI] : face === 2 ? [bx + bw + 0.02, bz + bd * u, Math.PI / 2] : [bx - 0.02, bz + bd * u, -Math.PI / 2]);
      }
      // Neón vertical en una fachada
      if (r() < 0.6) {
        const face = Math.floor(r() * 4), hgt = Math.min(floors - 1, 3 + r() * 5), y = 1 + r() * Math.max(0, floors - hgt - 2);
        const at = face === 0 ? [bx + bw * (0.2 + r() * 0.6), bz + bd + 0.12, 0] : face === 1 ? [bx + bw * (0.2 + r() * 0.6), bz - 0.12, Math.PI] : face === 2 ? [bx + bw + 0.12, bz + bd * (0.2 + r() * 0.6), Math.PI / 2] : [bx - 0.12, bz + bd * (0.2 + r() * 0.6), -Math.PI / 2];
        if (hgt > 2) signs.push([at[0], y + hgt / 2, at[1], at[2], hgt, Math.floor(r() * 2)]);
      }
    });
  }));

  // ---------- Vestíbulo del complejo: plantas bajas con el acceso al sur ----------
  const entrance = [];
  if (podium) {
    const [px, pz, ph] = podium;
    const f = facades[1];
    f.box(-px, -pz, px * 2, pz * 2, 0, ph, FACADE_UV, false);
    const EW = 9, ED = 0.6; // acceso hundido
    entrance.push(['glass', 0, ph * 0.4, pz + 0.01, EW * 0.6, ph * 0.72]);
    entrance.push(['canopy', 0, 1.58, pz + 0.35, 4.2, 0.7]);
    entrance.push(['sign', 0, 1.82, pz + 0.03, 5.6, 0.36]);
    void ED;
  }

  const buildingMats = VARIANTS.map((vr) => new THREE.MeshStandardMaterial({ color: vr.color, map: vr.tex.map, emissive: 0xffffff, emissiveMap: vr.tex.emissiveMap, emissiveIntensity: 0.75, roughness: 0.65, metalness: 0.35 }));
  facades.forEach((m, k) => { const mesh = new THREE.Mesh(m.geometry(), buildingMats[k]); mesh.castShadow = mesh.receiveShadow = true; group.add(mesh); });
  const roofMat = new THREE.MeshStandardMaterial({ color: C.road.clone().lerp(C.wall, 0.5), map: tiles, roughness: 0.9, metalness: 0.15 });
  const roofMesh = new THREE.Mesh(roofs.geometry(), roofMat);
  roofMesh.receiveShadow = true;
  const parapetMesh = new THREE.Mesh(parapets.geometry(), new THREE.MeshStandardMaterial({ color: C.wall, roughness: 0.7, metalness: 0.3 }));
  parapetMesh.castShadow = true;
  const walkMesh = new THREE.Mesh(walk.geometry(), new THREE.MeshStandardMaterial({ color: C.corridor, map: tiles, roughness: 0.8, metalness: 0.1 }));
  walkMesh.receiveShadow = true;
  group.add(roofMesh, parapetMesh, walkMesh);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
  const box = new THREE.BoxGeometry(1, 1, 1);
  const inst = (geo, mat, list, fn) => {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length));
    m.count = list.length;
    list.forEach((it, k) => { fn(it); m.setMatrixAt(k, m4.compose(p, q, s)); });
    group.add(m);
    return m;
  };
  const glow = (col, k = 2) => new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(k), toneMapped: false });
  const darkMat = new THREE.MeshStandardMaterial({ color: C.wall, roughness: 0.7, metalness: 0.4 });

  // Azoteas: todo en los tonos del edificio
  const metalMat = new THREE.MeshStandardMaterial({ color: C.metal, roughness: 0.5, metalness: 0.6 });
  inst(box, darkMat, roofBoxes, ([x, y, z, w, h, d]) => { p.set(x, y + h / 2, z); q.identity(); s.set(w, h, d); });
  inst(new THREE.CylinderGeometry(0.6, 0.6, 1.3, 14), metalMat, tanks, ([x, y, z]) => { p.set(x, y + 1.25, z); q.identity(); s.set(1, 1, 1); });
  inst(box, darkMat, tanks, ([x, y, z]) => { p.set(x, y + 0.3, z); q.identity(); s.set(1.1, 0.6, 1.1); });
  inst(box, metalMat, panels, ([x, y, z]) => { p.set(x, y + 0.35, z); q.setFromEuler(e.set(-0.5, 0, 0)); s.set(1.2, 0.05, 2.2); });
  inst(new THREE.CylinderGeometry(0.05, 0.08, 1, 6), metalMat, antennas, ([x, y, z, h]) => { p.set(x, y + h / 2, z); q.identity(); s.set(1, h, 1); });
  inst(box, metalMat, posts, ([x, y, z]) => { p.set(x, y + 0.4, z); q.identity(); s.set(0.05, 0.8, 0.05); });
  inst(box, metalMat, rails, ([x, y, z, len, axis]) => { p.set(x, y, z); q.identity(); s.set(axis ? 0.06 : len, 0.06, axis ? len : 0.06); });
  inst(box, darkMat, huts, ([x, y, z]) => { p.set(x, y + 1.1, z); q.identity(); s.set(1.8, 2.2, 1.4); });
  inst(box, new THREE.MeshStandardMaterial({ color: C.road, roughness: 0.6, metalness: 0.4 }), huts, ([x, y, z]) => { p.set(x, y + 0.85, z + 0.71); q.identity(); s.set(0.7, 1.6, 0.03); });
  inst(box, new THREE.MeshStandardMaterial({ color: C.wallTop, roughness: 0.8, metalness: 0.2 }), chimneys, ([x, y, z, h]) => { p.set(x, y + h / 2, z); q.identity(); s.set(0.42, h, 0.42); });

  // Humo de las chimeneas: bocanadas que suben, se abren y se desvanecen con el viento
  const PUFFS = 7;
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(chimneys.length * PUFFS * 3), 3));
  smokeGeo.setAttribute('aSize', new THREE.BufferAttribute(new Float32Array(chimneys.length * PUFFS), 1));
  smokeGeo.setAttribute('aAlpha', new THREE.BufferAttribute(new Float32Array(chimneys.length * PUFFS), 1));
  const smoke = new THREE.Points(smokeGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uColor: { value: C.muted.clone().multiplyScalar(0.55) } },
    vertexShader: 'attribute float aSize; attribute float aAlpha; varying float vA; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * (420.0 / -mv.z); vA = aAlpha; }',
    fragmentShader: 'uniform vec3 uColor; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d) * vA; if (a < 0.01) discard; gl_FragColor = vec4(uColor, a); }',
  }));
  smoke.frustumCulled = false;
  group.add(smoke);
  const placeSmoke = (time) => {
    const pos = smokeGeo.attributes.position.array, size = smokeGeo.attributes.aSize.array, alpha = smokeGeo.attributes.aAlpha.array;
    chimneys.forEach(([x, y, z, h], c) => {
      for (let k = 0; k < PUFFS; k++) {
        const ph = (time * 0.18 + k / PUFFS + c * 0.137) % 1, i = c * PUFFS + k;
        pos[i * 3] = x + ph * 1.6; pos[i * 3 + 1] = y + h + 0.2 + ph * 3.2; pos[i * 3 + 2] = z + ph * 0.6;
        size[i] = 0.5 + ph * 1.8; alpha[i] = Math.sin(ph * Math.PI) * 0.32;
      }
    });
    smokeGeo.attributes.position.needsUpdate = smokeGeo.attributes.aSize.needsUpdate = smokeGeo.attributes.aAlpha.needsUpdate = true;
  };
  placeSmoke(0);

  // Neones de fachada: magenta y cian
  [C.m, C.cyan].forEach((col, k) => {
    inst(new THREE.PlaneGeometry(1.1, 1), new THREE.MeshBasicMaterial({ map: signTexture(11 + k), color: col.clone().multiplyScalar(1.8), toneMapped: false, side: THREE.DoubleSide }), signs.filter((sg) => sg[5] === k), ([x, y, z, ry, h]) => { p.set(x, y, z); q.setFromEuler(e.set(0, ry, 0)); s.set(1, h, 1); });
  });

  // Portales: hueco iluminado y tejadillo
  inst(new THREE.PlaneGeometry(1.2, 0.85), new THREE.MeshBasicMaterial({ color: C.p.clone().multiplyScalar(0.9), toneMapped: false }), doors, ([x, z, ry]) => { p.set(x, 0.53, z); q.setFromEuler(e.set(0, ry, 0)); s.set(1, 1, 1); });
  inst(box, darkMat, doors, ([x, z, ry]) => { p.set(x + Math.sin(ry) * 0.3, 1.05, z + Math.cos(ry) * 0.3); q.setFromEuler(e.set(0, ry, 0)); s.set(1.6, 0.06, 0.6); });

  // Acceso del complejo: cristal iluminado, marquesina y rótulo
  entrance.forEach(([kind, x, y, z, w, h]) => {
    if (kind === 'glass') { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: C.cyan.clone().multiplyScalar(0.55), toneMapped: false })); m.position.set(x, y, z); group.add(m); }
    if (kind === 'canopy') { const m = new THREE.Mesh(box, darkMat); m.position.set(x, y, z); m.scale.set(w, 0.15, h); m.castShadow = true; group.add(m); const l = new THREE.Mesh(box, glow(C.cyan, 2)); l.position.set(x, y - 0.09, z + h / 2 - 0.05); l.scale.set(w, 0.04, 0.08); group.add(l); }
    if (kind === 'sign') { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: entranceSign(), color: C.cyan.clone().multiplyScalar(2), transparent: true, blending: THREE.AdditiveBlending, toneMapped: false })); m.position.set(x, y, z); group.add(m); }
  });

  // Farolas
  inst(box, darkMat, lamps, ([x, z]) => { p.set(x, 1.3, z); q.identity(); s.set(0.08, 2.6, 0.08); });
  inst(box, glow(C.hall, 1.6), lamps, ([x, z, ry]) => { p.set(x + Math.sin(ry) * 0.35, 2.6, z + Math.cos(ry) * 0.35); q.setFromEuler(e.set(0, ry, 0)); s.set(0.18, 0.06, 0.7); });

  // ---------- Marcas viales: discontinuas solo entre cruces, pasos de cebra y líneas de detención ----------
  const roadsX = [], roadsZ = [];
  for (let k = 0; k < xs.length - 1; k++) roadsX.push((xs[k][1] + xs[k + 1][0]) / 2);
  for (let k = 0; k < zs.length - 1; k++) roadsZ.push((zs[k][1] + zs[k + 1][0]) / 2);
  const dashes = [], zebra = [], stops = [];
  roadsX.forEach((x) => zs.forEach(([z0, z1]) => { for (let z = z0 + 2.5; z < z1 - 2; z += 3) dashes.push([x, z + 0.65, 0]); }));
  roadsZ.forEach((z) => xs.forEach(([x0, x1]) => { for (let x = x0 + 2.5; x < x1 - 2; x += 3) dashes.push([x + 0.65, z, Math.PI / 2]); }));
  roadsX.forEach((x) => roadsZ.forEach((z) => {
    // Pasos de cebra en los cuatro lados del cruce
    for (let k = -2.5; k <= 2.5; k += 0.9) {
      zebra.push([x + k, z - ROAD / 2 - 1.2, 0]); zebra.push([x + k, z + ROAD / 2 + 1.2, 0]);
      zebra.push([x - ROAD / 2 - 1.2, z + k, Math.PI / 2]); zebra.push([x + ROAD / 2 + 1.2, z + k, Math.PI / 2]);
    }
    stops.push([x - 1.7, z - ROAD / 2 - 2.4, 0], [x + 1.7, z + ROAD / 2 + 2.4, 0], [x + ROAD / 2 + 2.4, z - 1.7, Math.PI / 2], [x - ROAD / 2 - 2.4, z + 1.7, Math.PI / 2]);
  }));
  const paint = new THREE.MeshBasicMaterial({ color: C.muted });
  inst(box, paint, dashes, ([x, z, ry]) => { p.set(x, 0, z); q.setFromEuler(e.set(0, ry, 0)); s.set(0.12, 0.02, 1.3); });
  inst(box, paint, zebra, ([x, z, ry]) => { p.set(x, 0, z); q.setFromEuler(e.set(0, ry, 0)); s.set(0.45, 0.02, 1.6); });
  inst(box, paint, stops, ([x, z, ry]) => { p.set(x, 0, z); q.setFromEuler(e.set(0, ry, 0)); s.set(3.2, 0.02, 0.18); });

  // ---------- Tráfico ----------
  // Prioridad alterna en los cruces (sin semáforos a la vista): cada 12 s, 5 s pasa un eje, 1 s nadie, 5 s el otro, 1 s nadie.
  // Los coches ceden el paso en la línea de detención y guardan distancia con el de delante.
  const CYCLE = 12;
  const greenFor = (time, axis) => { const c = time % CYCLE; return axis === 0 ? c < 5 : c >= 6 && c < 11; };
  // Carriles: cada coche guarda distancia con el de delante y se detiene en rojo antes del cruce
  const lanes = [
    ...roadsX.flatMap((x) => [{ c: x - 1.7, axis: 0, dir: 1, cross: roadsZ }, { c: x + 1.7, axis: 0, dir: -1, cross: roadsZ }]),
    ...roadsZ.flatMap((z) => [{ c: z - 1.7, axis: 1, dir: -1, cross: roadsX }, { c: z + 1.7, axis: 1, dir: 1, cross: roadsX }]),
  ];
  const cars = [];
  const perLane = small ? 3 : 5;
  lanes.forEach((lane) => {
    lane.min = lane.axis === 0 ? ZMIN : XMIN; lane.max = lane.axis === 0 ? ZMAX : XMAX;
    lane.cars = [];
    const len = lane.max - lane.min, off = r() * len;
    for (let k = 0; k < perLane; k++) {
      const car = { lane, t: lane.min + ((off + (k * len) / perLane) % len), v: 0, vmax: 8 + r() * 2 };
      lane.cars.push(car); cars.push(car);
    }
  });
  const body = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ color: C.wall, roughness: 0.4, metalness: 0.7 }), cars.length);
  const head = new THREE.InstancedMesh(box, glow(C.hall, 2.5), cars.length);
  const tail = new THREE.InstancedMesh(box, glow(C.r, 2.5), cars.length);
  group.add(body, head, tail);

  // ---------- Gente por las aceras ----------
  const walkers = [];
  const nPer = small ? 2 : 4;
  blocks.forEach(([x0, z0, x1, z1]) => {
    const rect = [x0 + 0.8, z0 + 0.8, x1 - 0.8, z1 - 0.8];
    const per = 2 * ((rect[2] - rect[0]) + (rect[3] - rect[1]));
    for (let k = 0; k < nPer; k++) walkers.push({ rect, per, s: r() * per, v: (0.5 + r() * 0.5) * (r() < 0.5 ? 1 : -1), col: Math.floor(r() * 5) });
  });
  const peopleCols = [C.cyan, C.m, C.y, C.hall, C.p];
  const people = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.11, 0.3, 3, 8), new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.1, emissive: 0xffffff, emissiveIntensity: 0.15 }), walkers.length);
  walkers.forEach((w, k) => people.setColorAt(k, peopleCols[w.col].clone().multiplyScalar(0.7)));
  group.add(people);
  const walkerPos = (w) => {
    if (w.fixed) return w.fixed;
    const [ax, az, bx, bz] = w.rect, wd = bx - ax, dp = bz - az;
    let d = ((w.s % w.per) + w.per) % w.per;
    if (d < wd) return [ax + d, az]; d -= wd;
    if (d < dp) return [bx, az + d]; d -= dp;
    if (d < wd) return [bx - d, bz]; d -= wd;
    return [ax, bz - d];
  };

  let time = 0;
  const step = (dt) => {
    time += dt;
    placeSmoke(time);
    // Coches
    lanes.forEach((lane) => {
      const green = greenFor(time, lane.axis);
      const sorted = lane.cars.slice().sort((a, b) => (b.t - a.t) * lane.dir); // de delante a detrás
      sorted.forEach((car, i) => {
        let room = Infinity;
        const ahead = sorted[i - 1];
        if (ahead) room = (ahead.t - car.t) * lane.dir - 3;
        if (!green) {
          // Línea de detención del siguiente cruce
          lane.cross.forEach((cc) => {
            const stopAt = cc - lane.dir * (ROAD / 2 + 2.6);
            const d = (stopAt - car.t) * lane.dir;
            if (d > -0.2 && d < room) room = d;
          });
        }
        const target = Math.max(0, Math.min(car.vmax, room * 1.6));
        car.v += (target - car.v) * Math.min(1, dt * 3);
        car.t += lane.dir * car.v * dt;
        if (car.t > lane.max) car.t = lane.min; else if (car.t < lane.min) car.t = lane.max;
      });
    });
    cars.forEach((car, k) => {
      const { lane } = car;
      const x = lane.axis === 0 ? lane.c : car.t, z = lane.axis === 0 ? car.t : lane.c;
      const ry = lane.axis === 0 ? (lane.dir > 0 ? 0 : Math.PI) : (lane.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
      q.setFromEuler(e.set(0, ry, 0));
      const fx = Math.sin(ry), fz = Math.cos(ry);
      body.setMatrixAt(k, m4.compose(p.set(x, 0.3, z), q, s.set(0.9, 0.4, 2)));
      head.setMatrixAt(k, m4.compose(p.set(x + fx * 1.01, 0.3, z + fz * 1.01), q, s.set(0.8, 0.1, 0.05)));
      tail.setMatrixAt(k, m4.compose(p.set(x - fx * 1.01, 0.32, z - fz * 1.01), q, s.set(0.8, 0.1, 0.05)));
    });
    body.instanceMatrix.needsUpdate = head.instanceMatrix.needsUpdate = tail.instanceMatrix.needsUpdate = true;
    // Gente
    walkers.forEach((w, k) => {
      if (!w.fixed) w.s += w.v * dt;
      const [x, z] = walkerPos(w);
      people.setMatrixAt(k, m4.compose(p.set(x, 0.38 + (w.fixed ? 0 : Math.abs(Math.sin(time * 6 + k)) * 0.03), z), q.identity(), s.set(1, 1, 1)));
    });
    people.instanceMatrix.needsUpdate = true;
  };
  step(0);

  return { group, update: step };
}
