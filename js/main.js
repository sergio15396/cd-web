import { MONSTERS } from './monsters.js';

const bySlug = Object.fromEntries(MONSTERS.map((m) => [m.slug, m]));
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Menú móvil ---------- */
const menu = document.getElementById('mobileMenu');
const toggle = document.querySelector('.nav__toggle');

function closeMobileMenu() {
  menu.classList.remove('is-open');
  toggle.setAttribute('aria-expanded', 'false');
}
function toggleMobileMenu() {
  const open = !menu.classList.contains('is-open');
  menu.classList.toggle('is-open', open);
  toggle.setAttribute('aria-expanded', String(open));
}
menu.addEventListener('click', (e) => { if (e.target.closest('a')) closeMobileMenu(); });
document.addEventListener('click', (e) => {
  if (menu.classList.contains('is-open') && !menu.contains(e.target) && !toggle.contains(e.target)) closeMobileMenu();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.classList.contains('is-open')) { closeMobileMenu(); toggle.focus(); } });

/* ---------- Pestañas genéricas (operativos y reglas) ---------- */
function tabs(list, onShow) {
  const items = [...list.querySelectorAll('[role="tab"]')];
  const show = (tab) => {
    items.forEach((t) => {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    });
    onShow?.(tab);
  };
  items.forEach((t) => t.addEventListener('click', () => show(t)));
  list.addEventListener('keydown', (e) => {
    const keys = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    if (!(e.key in keys)) return;
    e.preventDefault();
    const i = items.indexOf(document.activeElement);
    const next = items[(i + keys[e.key] + items.length) % items.length];
    next.focus();
    show(next);
  });
}
const picker = document.querySelector('.picker');
if (picker) tabs(picker);
const ruleTabs = document.querySelector('.rules__tabs');
if (ruleTabs) tabs(ruleTabs);

/* ---------- Monstruos por nivel: las cartas se revelan al cambiar de nivel ---------- */
function filterMonstersByLevel(level, animate = true) {
  const shown = [];
  document.querySelectorAll('.monster').forEach((card) => {
    const on = Number(card.dataset.level) === level;
    card.hidden = !on;
    if (on) shown.push(card);
  });
  document.querySelectorAll('.level').forEach((tab) => {
    const on = Number(tab.dataset.level) === level;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
  });
  if (!animate || reduceMotion()) return;
  shown.forEach((card, i) => { card.classList.add('is-face-down'); card.style.setProperty('--i', i); });
  requestAnimationFrame(() => requestAnimationFrame(() => shown.forEach((card) => card.classList.remove('is-face-down'))));
}
document.querySelector('.levels')?.addEventListener('keydown', (e) => {
  if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  const items = [...document.querySelectorAll('.level')];
  const i = items.indexOf(document.activeElement);
  const next = items[(i + (e.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length];
  next.focus();
  filterMonstersByLevel(Number(next.dataset.level));
});
// La primera revelación ocurre cuando la sección de monstruos entra en pantalla
const bestiary = document.getElementById('monstruos');
if (bestiary && !reduceMotion()) {
  document.querySelectorAll('.monster[data-level="1"]').forEach((c) => c.classList.add('is-face-down'));
  new IntersectionObserver(([e], io) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    filterMonstersByLevel(Number(document.querySelector('.level[aria-selected="true"]').dataset.level));
  }, { threshold: 0.25 }).observe(bestiary);
}

/* ---------- Tirada de prueba ---------- */
const form = document.getElementById('roller');
const els = {
  monster: document.getElementById('monster'),
  bonus: document.getElementById('bonus'),
  card: document.getElementById('roller-card'),
  target: document.getElementById('target'),
  odds: document.getElementById('odds'),
  roll: document.getElementById('roll'),
  result: document.getElementById('result'),
  dice: [...document.querySelectorAll('.die3d')],
};
const opName = { runner: 'Runner', hacker: 'Hacker', exop: 'Ex-Op' };

function state() {
  const op = form.elements.op.value;
  const m = bySlug[els.monster.value];
  const bonus = Math.max(0, Math.min(6, parseInt(els.bonus.value, 10) || 0));
  return { op, m, bonus, target: m[op] };
}
// P(2d6 + bonus ≥ objetivo), contando las 36 combinaciones
function odds(target, bonus) {
  let ok = 0;
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b + bonus >= target) ok++;
  return ok / 36;
}
const pct = (x) => `${Math.round(x * 100)} %`;

function update() {
  const { op, m, bonus, target } = state();
  els.card.src = `img/cartas/n${m.level}-${m.slug}.webp`;
  els.card.alt = `Carta de ${m.name}`;
  els.target.textContent = target;
  form.dataset.op = op;
  els.odds.innerHTML = `Probabilidad de victoria: <span class="num">${pct(odds(target, bonus))}</span>`;
}

// Giro que deja de frente cada cara (rotateX, rotateY), con una ligera inclinación para que se vea el cubo
const FACE = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
function throwDie(el, v) {
  const n = (Number(el.dataset.turns) || 0) + 2;
  el.dataset.turns = n;
  el.dataset.v = v;
  const [x, y] = FACE[v];
  const cube = el.querySelector('.cube');
  cube.style.setProperty('--rx', `${x - 14 + 360 * n}deg`);
  cube.style.setProperty('--ry', `${y + 18 + 360 * n}deg`);
}

function roll() {
  const { op, m, bonus, target } = state();
  const d = () => 1 + Math.floor(Math.random() * 6);
  const a = d(), b = d(), total = a + b + bonus;
  const [dA, dB, dPen] = els.dice;
  throwDie(dA, a);
  throwDie(dB, b);
  const rows = document.querySelectorAll('#penalty tbody tr');
  rows.forEach((r) => r.classList.remove('is-hit'));
  const sum = bonus ? `${a} + ${b} + ${bonus} = ${total}` : `${a} + ${b} = ${total}`;
  dA.setAttribute('aria-label', `Primer dado: ${a}`);
  dB.setAttribute('aria-label', `Segundo dado: ${b}`);
  if (total >= target) {
    dPen.setAttribute('data-idle', '');
    dPen.setAttribute('aria-label', 'Dado de penalización: no se lanza');
    els.result.textContent = `${sum}, frente a ${target}. Victoria: ${opName[op]} se lleva un tesoro y la sala de ${m.name} queda limpia.`;
    form.dataset.outcome = 'win';
  } else {
    const pen = d();
    dPen.removeAttribute('data-idle');
    throwDie(dPen, pen);
    dPen.setAttribute('aria-label', `Dado de penalización: ${pen}`);
    const row = [...rows].find((r) => { const [lo, hi] = r.dataset.range.split('-').map(Number); return pen >= lo && pen <= hi; });
    row?.classList.add('is-hit');
    const what = pen <= 3 ? 'herida grave, pierdes el 10 % de tus créditos' : pen <= 5 ? 'herida leve, pierdes el 5 %' : 'escapas sin perder nada';
    els.result.textContent = `${sum}, frente a ${target}. Derrota. Penalización: ${pen}, ${what}. Retrocedes una casilla.`;
    form.dataset.outcome = 'lose';
  }
}

if (form) {
  els.dice[2].setAttribute('data-idle', '');
  form.addEventListener('change', update);
  els.bonus.addEventListener('input', update);
  els.roll.addEventListener('click', roll);

  // Pulsar una carta de monstruo la lleva a la tirada
  document.querySelectorAll('[data-monster]').forEach((btn) => btn.addEventListener('click', () => {
    els.monster.value = btn.dataset.monster;
    update();
    form.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' });
    els.roll.focus({ preventScroll: true });
  }));
  update();
}

filterMonstersByLevel(1, false);

/* ---------- Movimiento de la página ---------- */
// Revelado al entrar en pantalla, una vez por bloque
const revealIO = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (!e.isIntersecting) return;
  e.target.classList.add('is-in');
  revealIO.unobserve(e.target);
}), { threshold: 0.15, rootMargin: '0px 0px -8% 0px' });
document.querySelectorAll('[data-reveal]').forEach((el) => (reduceMotion() ? el.classList.add('is-in') : revealIO.observe(el)));

// Cifras del recorrido que cuentan hasta su valor al aparecer
const countIO = new IntersectionObserver((entries) => entries.forEach((e) => {
  if (!e.isIntersecting) return;
  countIO.unobserve(e.target);
  const end = Number(e.target.dataset.count), t0 = performance.now(), dur = 900;
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur);
    e.target.textContent = Math.round(end * (1 - Math.pow(1 - k, 3)));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}), { threshold: 0.6 });
if (!reduceMotion()) document.querySelectorAll('[data-count]').forEach((el) => countIO.observe(el));

// Inclinación 3D de cartas y retratos al mover el ratón por encima
if (matchMedia('(hover: hover) and (pointer: fine)').matches && !reduceMotion()) {
  document.querySelectorAll('[data-tilt]').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      el.style.setProperty('--ty', `${x * 10}deg`);
      el.style.setProperty('--tx', `${-y * 10}deg`);
    });
    el.addEventListener('pointerleave', () => { el.style.removeProperty('--tx'); el.style.removeProperty('--ty'); });
  });
}

// Los manejadores inline del HTML necesitan estas funciones en window
Object.assign(window, { toggleMobileMenu, closeMobileMenu, filterMonstersByLevel });
