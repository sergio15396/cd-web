// La ciudad alrededor del complejo, a la misma escala: una planta del complejo mide 1 unidad,
// así que un edificio de 20 plantas mide 20. El complejo es un edificio más (sin techo, para ver dentro).
// Manzanas grandes separadas por avenidas con carriles, aceras, farolas, neones, antenas con baliza
// y tráfico que circula. Casi todo es geometría fusionada o instanciada: pocas llamadas de dibujo.
import * as THREE from 'three';

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const hexOf = (c) => `#${c.getHexString(THREE.SRGBColorSpace)}`;

function canvasTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Fachada: cada 2 × 2 unidades de textura caben 8 × 8 ventanas (4 por planta y unidad, como en el complejo).
// Mapa de color (oscuro) y mapa emisivo (ventanas encendidas).
function facadeTextures(colors) {
  // Plantas encendidas por tramos (oficinas con la luz puesta), no ventanas sueltas al azar
  const r = rng(7);
  const lit = [];
  for (let y = 0; y < 8; y++) {
    const rowOn = r() < 0.45, col = colors[Math.floor(r() * colors.length)];
    for (let x = 0; x < 8; x++) lit.push(rowOn && r() < 0.75 ? col : (r() < 0.06 ? colors[0] : null));
  }
  const draw = (emissive) => (g, w, h) => {
    g.fillStyle = emissive ? '#000' : '#62626f'; g.fillRect(0, 0, w, h);
    const cols = 8, rows = 8, cw = w / cols, rh = h / rows;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const c = lit[y * cols + x];
      if (emissive) { if (c) { g.fillStyle = c; g.globalAlpha = 0.55 + ((x * 7 + y * 3) % 5) * 0.09; g.fillRect(x * cw + 3, y * rh + 9, cw - 6, rh - 18); g.globalAlpha = 1; } }
      else { g.fillStyle = '#2a2a35'; g.fillRect(x * cw + 2, y * rh + 8, cw - 4, rh - 16); }
    }
    if (!emissive) {
      g.fillStyle = '#4a4a57'; for (let y = 0; y < rows; y++) g.fillRect(0, y * rh, w, 4);       // forjados
      g.fillStyle = '#3c3c48'; for (let x = 0; x < cols; x += 2) g.fillRect(x * cw - 2, 0, 5, h);  // pilares
    }
  };
  return { map: canvasTexture(256, 256, draw(false)), emissiveMap: canvasTexture(256, 256, draw(true)) };
}

// Letrero de neón: barras y trazos que recuerdan a caracteres, en blanco (el color lo pone el material)
function signTexture(seed) {
  const r = rng(seed);
  return canvasTexture(64, 256, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = '#fff';
    for (let y = 16; y < h - 30; y += 36) {
      for (let k = 0; k < 4; k++) {
        const x = 12 + r() * 30, yy = y + r() * 24, horizontal = r() < 0.5;
        g.fillRect(x, yy, horizontal ? 10 + r() * 16 : 4, horizontal ? 4 : 8 + r() * 14);
      }
    }
  });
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
  // Caja con UV en unidades de mundo (escala s), de y0 a y1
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

// Intervalos de manzana a lo largo de un eje, hacia fuera desde la manzana central
function intervals(half, road, sizes, limit) {
  const out = [[-half, half]];
  let a = half + road, k = 0;
  while (a < limit) { const s = sizes[k++ % sizes.length]; out.push([a, a + s]); a += s + road; }
  a = -half - road; k = 2;
  while (a > -limit) { const s = sizes[k++ % sizes.length]; out.push([a - s, a]); a -= s + road; }
  return out.sort((p, q) => p[0] - q[0]);
}

export function buildCity({ C, board, tiles, small }) {
  const group = new THREE.Group();
  const r = rng(20261202);
  const ROAD = 7, LIMIT = small ? 90 : 140;
  const [hx, hz] = board; // semiancho y semifondo de la manzana del complejo (acera incluida)
  const xs = intervals(hx, ROAD, [30, 22, 38, 26, 34], LIMIT);
  const zs = intervals(hz, ROAD, [24, 18, 30, 22], LIMIT * 0.8);

  // --- Calzada y aceras ---
  const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(LIMIT * 2.4, LIMIT * 2.4), new THREE.MeshStandardMaterial({ color: C.road, roughness: 0.85, metalness: 0.2 }));
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.y = -0.02;
  asphalt.receiveShadow = true;
  group.add(asphalt);

  const walk = new Merge(), towers = new Merge(), roofs = new Merge();
  const roofBoxes = [], antennas = [], signs = [], lamps = [];
  const roofQuad = (x0, z0, x1, z1, y) => roofs.quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [0, 1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  xs.forEach(([x0, x1]) => zs.forEach(([z0, z1]) => {
    walk.box(x0, z0, x1 - x0, z1 - z0, -0.02, 0.1, 1);
    const centre = x0 === -hx && z0 === -hz;
    // Farolas por el borde de la acera, cada 9 unidades
    for (let x = x0 + 2; x < x1 - 1; x += 9) { lamps.push([x, z0 + 0.6, Math.PI]); lamps.push([x, z1 - 0.6, 0]); }
    for (let z = z0 + 2; z < z1 - 1; z += 9) { lamps.push([x0 + 0.6, z, -Math.PI / 2]); lamps.push([x1 - 0.6, z, Math.PI / 2]); }
    if (centre) return;

    // Edificios de la manzana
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
      // Altura en plantas: más baja junto al complejo, rascacielos hacia el horizonte
      const floors = Math.max(2, Math.round(near ? 3 + r() * 9 : 6 + Math.min(1, dist / 120) * 30 * (0.4 + r())));
      if (floors > 14 && r() < 0.7) {
        // Zócalo ancho y torre retranqueada
        const pd = 3 + Math.round(r() * 3);
        towers.box(bx, bz, bw, bd, 0, pd);
        const ix = bw * 0.2, iz = bd * 0.2;
        towers.box(bx + ix, bz + iz, bw - ix * 2, bd - iz * 2, pd, floors);
        roofQuad(bx, bz, bx + bw, bz + bd, pd + 0.02);
        roofQuad(bx + ix, bz + iz, bx + bw - ix, bz + bd - iz, floors + 0.02);
        antennas.push([bx + bw / 2, floors, bz + bd / 2, 2 + r() * 4]);
      } else {
        towers.box(bx, bz, bw, bd, 0, floors);
        roofQuad(bx, bz, bx + bw, bz + bd, floors + 0.02);
        if (r() < 0.5) antennas.push([bx + bw * (0.2 + r() * 0.6), floors, bz + bd * (0.2 + r() * 0.6), 1.5 + r() * 3]);
      }
      // Máquinas en la azotea
      for (let k = 0; k < 3; k++) if (r() < 0.7) roofBoxes.push([bx + 1.5 + r() * Math.max(0, bw - 3), floors, bz + 1.5 + r() * Math.max(0, bd - 3), 0.8 + r() * 1.6, 0.5 + r() * 0.8, 0.8 + r() * 1.2]);
      // Neones verticales en una fachada
      if (r() < 0.6) {
        const face = Math.floor(r() * 4), hgt = Math.min(floors - 1, 3 + r() * 5), y = 1 + r() * Math.max(0, floors - hgt - 2);
        const at = face === 0 ? [bx + bw * (0.2 + r() * 0.6), bz + bd + 0.12, 0] : face === 1 ? [bx + bw * (0.2 + r() * 0.6), bz - 0.12, Math.PI] : face === 2 ? [bx + bw + 0.12, bz + bd * (0.2 + r() * 0.6), Math.PI / 2] : [bx - 0.12, bz + bd * (0.2 + r() * 0.6), -Math.PI / 2];
        if (hgt > 2) signs.push([at[0], y + hgt / 2, at[1], at[2], hgt, Math.floor(r() * 3)]);
      }
    });
  }));

  const facade = facadeTextures([hexOf(C.hall), hexOf(C.hall), hexOf(C.cyan), hexOf(C.p), hexOf(C.m)]);
  const buildingMat = new THREE.MeshStandardMaterial({ color: C.wallTop, map: facade.map, emissive: 0xffffff, emissiveMap: facade.emissiveMap, emissiveIntensity: 0.7, roughness: 0.65, metalness: 0.35 });
  const towerMesh = new THREE.Mesh(towers.geometry(), buildingMat);
  towerMesh.castShadow = towerMesh.receiveShadow = true;
  const roofMesh = new THREE.Mesh(roofs.geometry(), new THREE.MeshStandardMaterial({ color: C.road, roughness: 0.9, metalness: 0.2 }));
  roofMesh.receiveShadow = true;
  const walkMesh = new THREE.Mesh(walk.geometry(), new THREE.MeshStandardMaterial({ color: C.corridor, map: tiles, roughness: 0.8, metalness: 0.1 }));
  walkMesh.receiveShadow = true;
  group.add(towerMesh, roofMesh, walkMesh);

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

  // Azoteas: máquinas y antenas con baliza roja
  const darkMat = new THREE.MeshStandardMaterial({ color: C.wall, roughness: 0.7, metalness: 0.4 });
  inst(box, darkMat, roofBoxes, ([x, y, z, w, h, d]) => { p.set(x, y + h / 2, z); q.identity(); s.set(w, h, d); });
  inst(new THREE.CylinderGeometry(0.06, 0.1, 1, 6), darkMat, antennas, ([x, y, z, h]) => { p.set(x, y + h / 2, z); q.identity(); s.set(1, h, 1); });
  inst(new THREE.SphereGeometry(0.18, 8, 6), glow(C.r, 3), antennas, ([x, y, z, h]) => { p.set(x, y + h, z); q.identity(); s.set(1, 1, 1); });

  // Neones: tres colores, cada uno con su textura de signos
  [C.m, C.cyan, C.y].forEach((col, k) => {
    const list = signs.filter((sg) => sg[5] === k);
    const mat = new THREE.MeshBasicMaterial({ map: signTexture(11 + k), color: col.clone().multiplyScalar(2.2), toneMapped: false, side: THREE.DoubleSide });
    inst(new THREE.PlaneGeometry(1.1, 1), mat, list, ([x, y, z, ry, h]) => { p.set(x, y, z); q.setFromEuler(e.set(0, ry, 0)); s.set(1, h, 1); });
  });

  // Farolas: poste y luminaria hacia la calzada
  inst(box, darkMat, lamps, ([x, z]) => { p.set(x, 1.3, z); q.identity(); s.set(0.08, 2.6, 0.08); });
  inst(box, glow(C.hall, 1.6), lamps, ([x, z, ry]) => { p.set(x + Math.sin(ry) * 0.35, 2.6, z + Math.cos(ry) * 0.35); q.setFromEuler(e.set(0, ry, 0)); s.set(0.18, 0.06, 0.7); });

  // Avenidas: líneas de carril discontinuas
  const roadsX = [], roadsZ = [];
  for (let k = 0; k < xs.length - 1; k++) roadsX.push((xs[k][1] + xs[k + 1][0]) / 2);
  for (let k = 0; k < zs.length - 1; k++) roadsZ.push((zs[k][1] + zs[k + 1][0]) / 2);
  const dashes = [];
  roadsX.forEach((x) => { for (let z = -LIMIT; z < LIMIT; z += 3) dashes.push([x, z, 0]); });
  roadsZ.forEach((z) => { for (let x = -LIMIT; x < LIMIT; x += 3) dashes.push([x, z, Math.PI / 2]); });
  inst(box, new THREE.MeshBasicMaterial({ color: C.muted }), dashes, ([x, z, ry]) => { p.set(x, 0, z); q.setFromEuler(e.set(0, ry, 0)); s.set(0.12, 0.02, 1.3); });

  // Tráfico: carrocería oscura, faros blancos delante y pilotos rojos detrás
  const cars = [];
  const lanes = [
    ...roadsX.flatMap((x) => [[x - 1.7, 0, 1], [x + 1.7, 0, -1]]),
    ...roadsZ.flatMap((z) => [[z - 1.7, 1, -1], [z + 1.7, 1, 1]]),
  ];
  lanes.forEach(([c, axis, dir]) => { for (let k = 0; k < (small ? 2 : 4); k++) cars.push({ c, axis, dir, t: r() * LIMIT * 2 - LIMIT, v: 7 + r() * 7 }); });
  const body = new THREE.InstancedMesh(box, new THREE.MeshStandardMaterial({ color: C.wall, roughness: 0.4, metalness: 0.7 }), cars.length);
  const head = new THREE.InstancedMesh(box, glow(C.hall, 2.5), cars.length);
  const tail = new THREE.InstancedMesh(box, glow(C.r, 2.5), cars.length);
  group.add(body, head, tail);
  const place = () => {
    cars.forEach((car, k) => {
      const x = car.axis === 0 ? car.c : car.t, z = car.axis === 0 ? car.t : car.c;
      const ry = car.axis === 0 ? (car.dir > 0 ? 0 : Math.PI) : (car.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
      q.setFromEuler(e.set(0, ry, 0));
      const fx = Math.sin(ry), fz = Math.cos(ry);
      body.setMatrixAt(k, m4.compose(p.set(x, 0.3, z), q, s.set(0.9, 0.4, 2)));
      head.setMatrixAt(k, m4.compose(p.set(x + fx * 1.01, 0.3, z + fz * 1.01), q, s.set(0.8, 0.1, 0.05)));
      tail.setMatrixAt(k, m4.compose(p.set(x - fx * 1.01, 0.32, z - fz * 1.01), q, s.set(0.8, 0.1, 0.05)));
    });
    body.instanceMatrix.needsUpdate = head.instanceMatrix.needsUpdate = tail.instanceMatrix.needsUpdate = true;
  };
  place();

  return {
    group,
    update(dt) {
      cars.forEach((car) => {
        car.t += car.dir * car.v * dt;
        if (car.t > LIMIT) car.t = -LIMIT; else if (car.t < -LIMIT) car.t = LIMIT;
      });
      place();
    },
  };
}
