import { MONSTERS } from './monsters.js';

const bySlug = Object.fromEntries(MONSTERS.map((m) => [m.slug, m]));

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

/* ---------- Bestiario por niveles ---------- */
function filterMonstersByLevel(level) {
  document.querySelectorAll('.monster').forEach((card) => { card.hidden = Number(card.dataset.level) !== level; });
  document.querySelectorAll('.level').forEach((tab) => {
    const on = Number(tab.dataset.level) === level;
    tab.setAttribute('aria-selected', String(on));
    tab.tabIndex = on ? 0 : -1;
  });
}
// Flechas izquierda/derecha entre pestañas
document.querySelector('.levels')?.addEventListener('keydown', (e) => {
  if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  const tabs = [...document.querySelectorAll('.level')];
  const i = tabs.indexOf(document.activeElement);
  const next = tabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
  next.focus();
  filterMonstersByLevel(Number(next.dataset.level));
});

/* ---------- Reglas en pestañas ---------- */
const ruleTabs = [...document.querySelectorAll('.rules__tabs [role="tab"]')];
function showRule(tab) {
  ruleTabs.forEach((t) => {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
  });
}
ruleTabs.forEach((t) => t.addEventListener('click', () => showRule(t)));
document.querySelector('.rules__tabs')?.addEventListener('keydown', (e) => {
  const keys = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
  if (!(e.key in keys)) return;
  e.preventDefault();
  const i = ruleTabs.indexOf(document.activeElement);
  const next = ruleTabs[(i + keys[e.key] + ruleTabs.length) % ruleTabs.length];
  next.focus();
  showRule(next);
});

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
  dice: [...document.querySelectorAll('.die')],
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

function setDie(el, v) {
  el.dataset.v = v;
  el.classList.remove('is-rolling');
  void el.offsetWidth; // reinicia la animación
  el.classList.add('is-rolling');
}

function roll() {
  const { op, m, bonus, target } = state();
  const d = () => 1 + Math.floor(Math.random() * 6);
  const a = d(), b = d(), total = a + b + bonus;
  setDie(els.dice[0], a);
  setDie(els.dice[1], b);
  const rows = document.querySelectorAll('#penalty tbody tr');
  rows.forEach((r) => r.classList.remove('is-hit'));
  const sum = bonus ? `${a} + ${b} + ${bonus} = ${total}` : `${a} + ${b} = ${total}`;
  if (total >= target) {
    setDie(els.dice[2], 0);
    els.result.textContent = `${sum}, frente a ${target}. Victoria: ${opName[op]} se lleva un tesoro y la sala de ${m.name} queda limpia.`;
    form.dataset.outcome = 'win';
  } else {
    const pen = d();
    setDie(els.dice[2], pen);
    const row = [...rows].find((r) => { const [lo, hi] = r.dataset.range.split('-').map(Number); return pen >= lo && pen <= hi; });
    row?.classList.add('is-hit');
    const what = pen <= 3 ? 'herida grave, pierdes el 10 % de tus créditos' : pen <= 5 ? 'herida leve, pierdes el 5 %' : 'escapas sin perder nada';
    els.result.textContent = `${sum}, frente a ${target}. Derrota. Dado de penalización: ${pen}, ${what}. Retrocedes una casilla.`;
    form.dataset.outcome = 'lose';
  }
}

form.addEventListener('change', update);
els.bonus.addEventListener('input', update);
els.roll.addEventListener('click', roll);

// Pulsar una carta del bestiario la lleva a la tirada
document.querySelectorAll('[data-monster]').forEach((btn) => btn.addEventListener('click', () => {
  els.monster.value = btn.dataset.monster;
  update();
  form.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  els.roll.focus({ preventScroll: true });
}));

filterMonstersByLevel(1);
update();

// Los manejadores inline del HTML necesitan estas funciones en window
Object.assign(window, { toggleMobileMenu, closeMobileMenu, filterMonstersByLevel });
