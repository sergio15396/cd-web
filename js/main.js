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
function tabs(list, onShow, onClick) {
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
  items.forEach((t, i) => t.addEventListener('click', () => (onClick ? onClick(i) : show(t))));
  list.addEventListener('keydown', (e) => {
    const keys = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };
    if (!(e.key in keys)) return;
    e.preventDefault();
    const i = items.indexOf(document.activeElement);
    const next = items[(i + keys[e.key] + items.length) % items.length];
    next.focus();
    if (onClick) onClick(items.indexOf(next)); else show(next);
  });
  return { show, items };
}
const picker = document.querySelector('.picker');
const opSection = document.getElementById('operativos');
const pinnable = () => !reduceMotion() && matchMedia('(min-width: 60rem)').matches;
let opIndex = 0;
const opTabs = picker && tabs(picker, (tab) => decode(document.getElementById(tab.getAttribute('aria-controls')).querySelector('h3')), (i) => {
  // Fijado: pulsar un operativo lleva el scroll a su tramo; sin fijar, cambia sin más
  if (opSection.classList.contains('is-pinned')) {
    const span = opSection.offsetHeight - innerHeight;
    scrollTo({ top: opSection.offsetTop + span * ((i + 0.5) / 3), behavior: reduceMotion() ? 'auto' : 'smooth' });
  } else opTabs.show(opTabs.items[i]);
});
const ruleTabs = document.querySelector('.rules__tabs');
if (ruleTabs) tabs(ruleTabs);

const DIFFICULTY = ['baja', 'baja-media', 'media', 'media-alta', 'alta', 'muy alta'];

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
      sec.querySelector('.deck__label').textContent = `Dificultad ${DIFFICULTY[level - 1]}`;
    }
  });
  shown.forEach((card) => { card.classList.remove('is-flipped'); card.querySelector('.monster__card').setAttribute('aria-pressed', 'false'); });
  if (!animate || reduceMotion()) return;
  shown.forEach((card, i) => { card.classList.add('is-dealing'); card.style.setProperty('--i', i); });
  requestAnimationFrame(() => requestAnimationFrame(() => shown.forEach((card) => card.classList.remove('is-dealing'))));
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
  document.querySelectorAll('.monster[data-level="1"]').forEach((c) => c.classList.add('is-dealing'));
  new IntersectionObserver(([e], io) => {
    if (!e.isIntersecting) return;
    io.disconnect();
    filterMonstersByLevel(Number(document.querySelector('.level[aria-selected="true"]').dataset.level));
  }, { threshold: 0.25 }).observe(bestiary);
}

filterMonstersByLevel(1, false);

/* ---------- Titulares que se decodifican: caracteres al azar que se asientan en la palabra ---------- */
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#/<>_';
function decode(el) {
  if (!el || reduceMotion()) return;
  // Titulares con líneas fijas: se decodifica cada línea por separado para no perder los cortes
  if (el.children.length && !el.dataset.text) { if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', el.textContent); [...el.children].forEach((c) => { c.setAttribute('aria-hidden', 'true'); decode(c); }); return; }
  const final = el.dataset.text || (el.dataset.text = el.textContent);
  if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', final);
  cancelAnimationFrame(el._raf);
  // Cada palabra queda en una caja con el ancho de la palabra final: los glifos al azar
  // no cambian el ancho de las líneas y el texto nunca salta de renglón mientras se descifra.
  el.textContent = '';
  const words = final.split(' ').map((w, i) => {
    if (i) el.append(' ');
    const sp = document.createElement('span');
    sp.textContent = w;
    el.append(sp);
    return sp;
  });
  words.forEach((sp) => { sp.style.width = `${sp.getBoundingClientRect().width}px`; });
  words.forEach((sp) => { sp.style.display = 'inline-block'; sp.style.whiteSpace = 'nowrap'; });
  const t0 = performance.now(), dur = 650 + final.length * 18;
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur);
    let settled = Math.floor(final.length * k);
    if (k >= 1) { el.textContent = final; return; }
    words.forEach((sp, wi) => {
      const w = final.split(' ')[wi];
      sp.textContent = [...w].map((c, i) => (i < settled ? c : GLYPHS[Math.floor(Math.random() * GLYPHS.length)])).join('');
      settled -= w.length + 1;
    });
    el._raf = requestAnimationFrame(step);
  };
  el._raf = requestAnimationFrame(step);
}
const decodeIO = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { decode(e.target); decodeIO.unobserve(e.target); } }), { threshold: 0.6 });
document.querySelectorAll('[data-decode]').forEach((el) => decodeIO.observe(el));

/* ---------- Indicador de progreso: línea que se llena y planta actual ---------- */
const hud = document.querySelector('.hud');
const hudLinks = [...document.querySelectorAll('.hud a')];
const sections = hudLinks.map((a) => document.getElementById(a.dataset.sec));
let ticking = false;
function onScroll() {
  ticking = false;
  const max = document.documentElement.scrollHeight - innerHeight;
  hud?.style.setProperty('--p', max > 0 ? (scrollY / max).toFixed(4) : 0);
  const mid = scrollY + innerHeight * 0.45;
  let active = 0;
  sections.forEach((s, i) => { if (s && s.offsetTop <= mid) active = i; });
  hudLinks.forEach((a, i) => a.setAttribute('aria-current', String(i === active)));
  // Operativos fijados: el tramo de scroll elige el operativo
  if (opSection?.classList.contains('is-pinned')) {
    const span = opSection.offsetHeight - innerHeight;
    const p = Math.min(1, Math.max(0, (scrollY - opSection.offsetTop) / span));
    const i = Math.min(2, Math.floor(p * 3));
    opTabs.items.forEach((t, k) => t.style.setProperty('--p', Math.min(1, Math.max(0, p * 3 - k)).toFixed(3)));
    opSection.style.setProperty('--slab', p.toFixed(4)); // la losa viaja de izquierda (Runner) a derecha (Ex-Op)
    if (i !== opIndex) { opIndex = i; opTabs.show(opTabs.items[i]); }
  }
}
addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
function setPin() {
  opSection?.classList.toggle('is-pinned', pinnable());
  if (!pinnable()) opSection?.style.removeProperty('--slab');
  onScroll();
}
addEventListener('resize', setPin);
setPin();

/* ---------- Tirada de ejemplo: el visitante lanza los dados contra Oracle ---------- */
const FACE = { 1: [0, 0], 2: [0, -90], 3: [-90, 0], 4: [90, 0], 5: [0, 90], 6: [0, 180] };
// Igual que en el juego: el dado salta, gira y al caer se enciende la cara que ha salido
function throwDie(el, v) {
  const n = (Number(el.dataset.turns) || 0) + 2;
  el.dataset.turns = n;
  const [x, y] = FACE[v];
  const cube = el.querySelector('.cube');
  el.classList.remove('is-landed');
  cube.style.setProperty('--rx', `${x - 16 + 360 * n}deg`);
  cube.style.setProperty('--ry', `${y + 22 + 360 * n}deg`);
  if (!reduceMotion()) el.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-70px) scale(1.12)', offset: 0.35 }, { transform: 'translateY(0) scale(.95)', offset: 0.7 }, { transform: 'translateY(-12px)', offset: 0.83 }, { transform: 'translateY(0)' }], { duration: 1300, easing: 'ease-out' });
  setTimeout(() => el.classList.add('is-landed'), reduceMotion() ? 0 : 1250);
}
const demo = document.querySelector('.roll-demo');
if (demo) {
  const [dA, dB, dP] = demo.querySelectorAll('.die3d');
  const line = demo.querySelector('.roll-line');
  const TARGET = 9; // Oracle (nivel 4) contra el Runner
  const roll = () => {
    const d = () => 1 + Math.floor(Math.random() * 6);
    const a = d(), b = d(), sum = a + b;
    throwDie(dA, a); throwDie(dB, b);
    line.innerHTML = '&nbsp;';
    if (sum >= TARGET) dP.style.opacity = '0.3';
    else { dP.style.opacity = '1'; throwDie(dP, d()); }
    setTimeout(() => {
      line.innerHTML = sum >= TARGET
        ? `${a} + ${b} = ${sum} contra ${TARGET}: <span class="win">victoria</span>`
        : `${a} + ${b} = ${sum} contra ${TARGET}: <span class="lose">derrota</span>`;
    }, reduceMotion() ? 0 : 1250);
  };
  const btn = demo.querySelector('.roll-btn');
  btn.addEventListener('click', () => {
    roll();
    btn.disabled = true;
    setTimeout(() => { btn.disabled = false; btn.textContent = 'Tirar otra vez'; }, reduceMotion() ? 0 : 1300);
  });
}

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
  document.querySelectorAll('.op__art, .steps li, .fan, .combate__visual, .penalty-col, .pvp__stakes > div, .roll-demo').forEach((el) => { el.classList.add('will-reveal'); revealIO.observe(el); });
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

/* ---------- Música ---------- */
// Tema synthwave original (generado por síntesis para esta web, sin derechos de terceros).
// Los navegadores no dejan sonar audio sin un gesto: arranca al 20 % con la primera pulsación o tecla,
// salvo que el visitante la haya silenciado antes. Web Audio para que el bucle no tenga corte.
const sound = document.querySelector('.sound');
if (sound) {
  const btn = sound.querySelector('.sound__toggle'), vol = sound.querySelector('.sound__vol');
  let ctx, gain, playing = false, loading;
  const store = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin almacenamiento */ } };
  const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const saved = Number(read('cd-vol'));
  if (read('cd-vol') !== null && saved >= 0 && saved <= 100) vol.value = saved;
  const level = () => Number(vol.value) / 100;
  const mute = sound.querySelector('.sound__mute');
  const phone = matchMedia('(max-width: 40rem)');
  const show = () => {
    btn.setAttribute('aria-pressed', String(playing));
    if (phone.matches) { btn.setAttribute('aria-label', 'Música'); btn.setAttribute('aria-expanded', String(sound.classList.contains('is-open'))); btn.setAttribute('aria-controls', 'soundPanel'); }
    else { btn.setAttribute('aria-label', playing ? 'Silenciar música' : 'Activar música'); btn.removeAttribute('aria-expanded'); }
    mute.textContent = playing ? 'Silenciar' : 'Activar';
  };
  phone.addEventListener('change', () => { sound.classList.remove('is-open'); show(); });
  async function start() {
    if (playing) return;
    playing = true; show();
    if (!ctx) {
      ctx = new AudioContext();
      gain = ctx.createGain(); gain.gain.value = 0; gain.connect(ctx.destination);
      loading = fetch(sound.dataset.src).then((r) => r.arrayBuffer()).then((b) => ctx.decodeAudioData(b)).then((buf) => {
        const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true; src.connect(gain); src.start();
      });
    }
    await ctx.resume();
    await loading;
    if (playing) gain.gain.setTargetAtTime(level(), ctx.currentTime, 0.4);
  }
  function stop() {
    playing = false; show();
    if (ctx) { gain.gain.setTargetAtTime(0, ctx.currentTime, 0.15); setTimeout(() => { if (!playing) ctx.suspend(); }, 700); }
  }
  const toggle = () => { if (playing) { stop(); store('cd-music', 'off'); } else { store('cd-music', 'on'); start(); } };
  // En el móvil el altavoz abre el panel; en escritorio silencia o activa directamente
  btn.addEventListener('click', () => { if (phone.matches) { sound.classList.toggle('is-open'); show(); } else toggle(); });
  mute.addEventListener('click', toggle);
  document.addEventListener('pointerdown', (e) => { if (!sound.contains(e.target) && sound.classList.contains('is-open')) { sound.classList.remove('is-open'); show(); } });
  addEventListener('scroll', () => { if (sound.classList.contains('is-open')) { sound.classList.remove('is-open'); show(); } }, { passive: true });
  sound.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sound.classList.contains('is-open')) { sound.classList.remove('is-open'); show(); btn.focus(); } });
  vol.addEventListener('input', () => {
    store('cd-vol', vol.value);
    if (Number(vol.value) === 0) { if (playing) stop(); return; }
    if (!playing) { store('cd-music', 'on'); start(); } else gain?.gain.setTargetAtTime(level(), ctx.currentTime, 0.05);
  });
  const first = (e) => {
    removeEventListener('pointerdown', first, true); removeEventListener('keydown', first, true);
    if (sound.contains(e.target) || read('cd-music') === 'off' || Number(vol.value) === 0) return;
    start();
  };
  addEventListener('pointerdown', first, true); addEventListener('keydown', first, true);
  show();
}
