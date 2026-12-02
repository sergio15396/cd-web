// La ciudad alrededor del complejo: distritos de edificios sin detalle, con ventanas encendidas,
// para que el horizonte no quede vacío cuando la cámara se pone casi horizontal.
// Toda la ciudad es una sola malla (geometría fusionada) con coordenadas de textura en unidades de mundo.
import * as THREE from 'three';

// Aleatorio con semilla: la misma ciudad en cada visita
function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function facade(colors) {
  // Fachada: 4 × 4 ventanas por cada 2 × 2 unidades. Mapa de color (oscuro) y mapa emisivo (ventanas encendidas).
  const make = (lit) => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const r = rng(lit ? 7 : 7);
    g.fillStyle = lit ? '#000' : '#5a5a66';
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
      const on = r() < 0.3, col = colors[Math.floor(r() * colors.length)];
      if (lit) { if (on) { g.fillStyle = col; g.fillRect(x * 64 + 14, y * 64 + 18, 36, 26); } }
      else { g.fillStyle = '#2e2e38'; g.fillRect(x * 64 + 12, y * 64 + 16, 40, 30); }
    }
    if (!lit) { g.fillStyle = '#44444f'; for (let y = 0; y < 4; y++) g.fillRect(0, y * 64 + 56, 256, 4); }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    return t;
  };
  return { map: make(false), emissiveMap: make(true) };
}

export function buildCity({ C, board, shadows }) {
  const r = rng(20261202);
  const hex = (col) => `#${col.getHexString(THREE.SRGBColorSpace)}`;
  const { map, emissiveMap } = facade([hex(C.cyan), hex(C.cyan), hex(C.hall), hex(C.exop), hex(C.l5)]);

  const pos = [], nrm = [], uv = [], idx = [];
  const quad = (pts, n, uvs) => {
    const o = pos.length / 3;
    pts.forEach((v) => pos.push(...v));
    for (let k = 0; k < 4; k++) nrm.push(...n);
    uvs.forEach((u) => uv.push(...u));
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  const tower = (x, z, w, d, h) => {
    const x1 = x + w, z1 = z + d, s = 0.5; // una ventana-bloque cada 2 unidades
    quad([[x, 0, z1], [x1, 0, z1], [x1, h, z1], [x, h, z1]], [0, 0, 1], [[x * s, 0], [x1 * s, 0], [x1 * s, h * s], [x * s, h * s]]);
    quad([[x1, 0, z], [x, 0, z], [x, h, z], [x1, h, z]], [0, 0, -1], [[-x1 * s, 0], [-x * s, 0], [-x * s, h * s], [-x1 * s, h * s]]);
    quad([[x1, 0, z1], [x1, 0, z], [x1, h, z], [x1, h, z1]], [1, 0, 0], [[-z1 * s, 0], [-z * s, 0], [-z * s, h * s], [-z1 * s, h * s]]);
    quad([[x, 0, z], [x, 0, z1], [x, h, z1], [x, h, z]], [-1, 0, 0], [[z * s, 0], [z1 * s, 0], [z1 * s, h * s], [z * s, h * s]]);
    quad([[x, h, z1], [x1, h, z1], [x1, h, z], [x, h, z]], [0, 1, 0], [[0.02, 0.02], [0.03, 0.02], [0.03, 0.03], [0.02, 0.03]]); // azotea lisa
  };

  // Manzanas de 7 × 7 con calles de 2; alrededor del tablero queda una avenida ancha
  const B = 7, S = 2, R = 96;
  const [bx, bz] = board; // semiancho y semifondo del tablero con su avenida
  for (let gx = -R; gx < R; gx += B + S) {
    for (let gz = -R; gz < R; gz += B + S) {
      if (gx + B > -bx && gx < bx && gz + B > -bz && gz < bz) continue;
      const dist = Math.hypot(gx + B / 2, (gz + B / 2) * 1.4);
      // Cuanto más lejos, más altas: un perfil de ciudad que sube hacia el horizonte
      const base = 2 + Math.min(1, dist / 80) * 16;
      const split = r() < 0.5 ? 2 : r() < 0.6 ? 3 : 1;
      const cell = B / split;
      for (let i = 0; i < split; i++) for (let j = 0; j < split; j++) {
        if (r() < 0.12) continue; // algún solar vacío
        const w = cell * (0.62 + r() * 0.3), d = cell * (0.62 + r() * 0.3);
        const h = base * (0.45 + r() * 1.1) + (r() < 0.06 ? 14 : 0);
        tower(gx + i * cell + (cell - w) / 2, gz + j * cell + (cell - d) / 2, w, d, h);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const mat = new THREE.MeshStandardMaterial({ color: C.wallTop, map, emissive: 0xffffff, emissiveMap, emissiveIntensity: 0.85, roughness: 0.7, metalness: 0.3 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = shadows;
  return mesh;
}
