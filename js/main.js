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
    if (on) {
      // Código del mazo y dificultad del nivel elegido; la sección toma su color
      const sec = document.getElementById('monstruos');
      sec.dataset.level = level;
      sec.querySelector('.deck__code').textContent = `M-0${level}`;
      sec.querySelector('.deck__label').textContent = `Dificultad ${tab.querySelector('small').textContent.toLowerCase()}`;
    }
  });
  shown.forEach((card) => { card.classList.remove('is-flipped'); card.querySelector('.monster__card').setAttribute('aria-pressed', 'false'); });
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

filterMonstersByLevel(1, false);

// Pulsar una carta le da la vuelta (y otra pulsación la devuelve)
document.querySelectorAll('.monster__card').forEach((btn) => {
  const name = btn.querySelector('.flip__face').alt.replace('Carta de ', '');
  btn.setAttribute('aria-label', `Dar la vuelta a la carta de ${name}`);
  btn.addEventListener('click', () => {
    const li = btn.closest('.monster');
    const on = !li.classList.contains('is-flipped');
    li.classList.toggle('is-flipped', on);
    btn.setAttribute('aria-pressed', String(on));
  });
});

/* ---------- Movimiento de la página ---------- */
// Las animaciones ligadas al scroll van en CSS (animation-timeline). Donde el navegador no las soporta,
// los títulos y bloques marcados se revelan una vez al entrar en pantalla.
const scrollDriven = CSS.supports('animation-timeline: view()');
if (!scrollDriven && !reduceMotion()) {
  const revealIO = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add('is-in');
    revealIO.unobserve(e.target);
  }), { threshold: 0.15 });
  document.querySelectorAll('[data-wipe], .op__art, .steps li, .monster, .mecanicas__board, .fan, .combate__visual, .penalty-col, .pvp__stakes > div').forEach((el) => { el.classList.add('will-reveal'); revealIO.observe(el); });
}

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
