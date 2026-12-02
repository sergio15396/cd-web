// Texturas procedurales del complejo, dibujadas en canvas (sin archivos ni servicios externos).
// Van en escala de grises: el color real lo pone el material (tokens CSS) al multiplicar.
import * as THREE from 'three';

function canvasTex(size, draw, { repeat = true, color = true } = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
const grey = (v) => `rgb(${v},${v},${v})`;

// Pared: un panel por casilla, con junta vertical, ranura horizontal, rejilla de ventilación y zócalo
export const wallSide = () => canvasTex(256, (g, s) => {
  g.fillStyle = grey(150); g.fillRect(0, 0, s, s);
  // ruido fino para que el metal no sea plano
  for (let i = 0; i < 2200; i++) { g.fillStyle = grey(130 + Math.random() * 40); g.fillRect(Math.random() * s, Math.random() * s, 2, 2); }
  g.fillStyle = grey(95); g.fillRect(0, s * 0.86, s, s * 0.14);            // zócalo
  g.fillStyle = grey(70); g.fillRect(0, s * 0.855, s, 3);
  g.fillStyle = grey(70); g.fillRect(0, s * 0.26, s, 4);                   // ranura
  g.fillStyle = grey(200); g.fillRect(0, s * 0.26 + 4, s, 2);
  g.fillStyle = grey(60); g.fillRect(0, 0, 4, s);                          // junta entre paneles
  g.fillStyle = grey(190); g.fillRect(4, 0, 2, s);
  g.fillStyle = grey(200); g.fillRect(0, 0, s, 3);                         // canto superior
  for (let i = 0; i < 4; i++) { g.fillStyle = grey(55); g.fillRect(s * 0.3, s * (0.5 + i * 0.07), s * 0.4, 5); }   // rejilla
  [[0.12, 0.08], [0.88, 0.08], [0.12, 0.78], [0.88, 0.78]].forEach(([x, y]) => { g.fillStyle = grey(90); g.beginPath(); g.arc(s * x, s * y, 4, 0, 7); g.fill(); });
});

// Línea luminosa a lo largo de la ranura de cada pared
export const wallGlow = () => canvasTex(256, (g, s) => {
  g.fillStyle = '#000'; g.fillRect(0, 0, s, s);
  g.fillStyle = '#fff'; g.fillRect(0, s * 0.26 + 1, s, 2);
});

// Techo de los muros: placa con biselado y tornillos, como el suelo de un piso superior
export const wallTop = () => canvasTex(256, (g, s) => {
  g.fillStyle = grey(120); g.fillRect(0, 0, s, s);
  for (let i = 0; i < 1500; i++) { g.fillStyle = grey(105 + Math.random() * 30); g.fillRect(Math.random() * s, Math.random() * s, 2, 2); }
  g.strokeStyle = grey(70); g.lineWidth = 6; g.strokeRect(3, 3, s - 6, s - 6);
  g.strokeStyle = grey(165); g.lineWidth = 2; g.strokeRect(10, 10, s - 20, s - 20);
  g.strokeStyle = grey(95); g.lineWidth = 3;
  for (let k = -s; k < s; k += 32) { g.beginPath(); g.moveTo(k + 30, 30); g.lineTo(k + s - 30 + 30, s - 30); g.stroke(); }
  g.fillStyle = grey(120); g.fillRect(28, 28, s - 56, s - 56);
  [[20, 20], [s - 20, 20], [20, s - 20], [s - 20, s - 20]].forEach(([x, y]) => { g.fillStyle = grey(200); g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); });
});

// Baldosa de suelo: borde biselado y rejilla central
export const floorTile = () => canvasTex(256, (g, s) => {
  g.fillStyle = grey(205); g.fillRect(0, 0, s, s);
  for (let i = 0; i < 1800; i++) { g.fillStyle = grey(190 + Math.random() * 30); g.fillRect(Math.random() * s, Math.random() * s, 2, 2); }
  g.strokeStyle = grey(140); g.lineWidth = 8; g.strokeRect(4, 4, s - 8, s - 8);
  g.strokeStyle = grey(240); g.lineWidth = 2; g.strokeRect(12, 12, s - 24, s - 24);
  g.fillStyle = grey(165);
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) g.fillRect(s * 0.3 + x * s * 0.09, s * 0.3 + y * s * 0.09, s * 0.05, s * 0.05);
});

// Suelo exterior: rejilla tenue que se pierde en la niebla
export const groundGrid = () => canvasTex(256, (g, s) => {
  g.fillStyle = grey(40); g.fillRect(0, 0, s, s);
  g.strokeStyle = grey(85); g.lineWidth = 2; g.strokeRect(0, 0, s, s);
  g.strokeStyle = grey(55); g.lineWidth = 1;
  g.beginPath(); g.moveTo(s / 2, 0); g.lineTo(s / 2, s); g.moveTo(0, s / 2); g.lineTo(s, s / 2); g.stroke();
});

// Fondo: degradado vertical del color de la página hacia un rojo muy oscuro en el horizonte
export function skyTexture(top, horizon) {
  return canvasTex(512, (g, s) => {
    const grad = g.createLinearGradient(0, 0, 0, s);
    grad.addColorStop(0, `#${top.getHexString(THREE.SRGBColorSpace)}`);
    grad.addColorStop(0.62, `#${horizon.getHexString(THREE.SRGBColorSpace)}`);
    grad.addColorStop(1, `#${top.getHexString(THREE.SRGBColorSpace)}`);
    g.fillStyle = grad; g.fillRect(0, 0, s, s);
  }, { repeat: false });
}
