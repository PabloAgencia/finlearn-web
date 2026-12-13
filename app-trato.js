/* ═══════════════════════════════════════════════════════════════════
   TRATO DIARIO + LO QUE TE JUEGAS — dos tarjetas en el inicio
   inspiradas en Lingote.

   · Trato: el usuario elige cuántos minutos al día (3/6/10/15) y la app
     MIDE de verdad el tiempo dentro de las lecciones. Antes existía
     S.dailyGoalMinutes pero no lo leía nadie.
   · Lo que te juegas: Lingote enseña "lo que te ahorras" con una cifra de
     cursos. Aquí solo se usan cifras calculadas en los casos reales, y cada
     una lleva a su módulo.
═══════════════════════════════════════════════════════════════════ */

const TRATO_OPCIONES = [
  { min: 3,  emoji: '🐢', label: 'Relajado' },
  { min: 6,  emoji: '💪', label: 'Normal' },
  { min: 10, emoji: '🚀', label: 'Serio' },
  { min: 15, emoji: '🔥', label: 'Intenso' },
];

const EN_JUEGO = [
  { id: 186, v: '28.500 €',      t: 'puede costarte un fondo caro frente a uno indexado en 25 años' },
  { id: 189, v: '+206 € al mes', t: 'sube una hipoteca variable de 180.000 € si el Euríbor sube 2 puntos' },
  { id: 190, v: '540 € al año',  t: 'se van en intereses con 3.000 € en una tarjeta al 18%' },
  { id: 185, v: '1 de cada 5 €', t: 'de tu sueldo bruto no llega a tu cuenta' },
];

const _hoy = () => new Date().toLocaleDateString('sv');

function _tratoSegHoy() {
  return (S._minHoy && S._minHoy.d === _hoy()) ? (S._minHoy.s || 0) : 0;
}

function TRATO_elegir(min) {
  S.dailyGoalMinutes = min;
  S._trato = true;
  if (typeof saveState === 'function') saveState();
  if (typeof FL_track === 'function') FL_track('trato_' + min);
  if (typeof toast === 'function') toast('🤝 ¡Trato hecho!', min + ' minutos al día. Cuento el tiempo que pasas en las lecciones.', 't-success');
  TRATO_render();
}

// "Cambiar" ahora se guarda (antes solo se apagaba en memoria y al recargar volvía el trato anterior)
function TRATO_cambiar() {
  S._trato = false;
  if (typeof saveState === 'function') saveState();
  TRATO_render();
}
window.TRATO_cambiar = TRATO_cambiar;

function _tratoCard() {
  if (!S._trato) {
    return `<div class="fl-card fl-trato">
      <div class="fl-card-top">${FL_mascota('normal', 52)}
        <div class="fl-bubble"><strong>¡Hagamos un trato!</strong> ¿Cuánto tiempo le dedicarás cada día?</div></div>
      <div class="fl-trato-grid">${TRATO_OPCIONES.map(o =>
        `<button class="fl-trato-opt" onclick="TRATO_elegir(${o.min})"><span class="fl-trato-emo">${o.emoji}</span><strong>${o.min} min</strong><span>${o.label}</span></button>`).join('')}
      </div></div>`;
  }
  const meta = S.dailyGoalMinutes || 10;
  const min = Math.floor(_tratoSegHoy() / 60);
  const hecho = min >= meta;
  const pct = Math.min(100, Math.round(min / meta * 100));
  return `<div class="fl-card fl-trato fl-trato-on">
    <div class="fl-card-top">${FL_mascota(hecho ? 'feliz' : 'normal', 48)}
      <div style="flex:1">
        <div class="fl-trato-t">${hecho ? '¡Trato cumplido hoy!' : 'Tu trato: ' + meta + ' min al día'}</div>
        <div class="fl-trato-bar"><div style="width:${pct}%"></div></div>
        <div class="fl-trato-sub">Hoy llevas ${min} de ${meta} min en lecciones
          · <a href="#" onclick="TRATO_cambiar();return false;">cambiar</a></div>
      </div></div></div>`;
}

function _enJuegoCard() {
  const hechos = new Set(S.completedMods || []);
  const filas = EN_JUEGO.filter(x => !hechos.has(x.id) && MODULES.some(m => m.id === x.id)).slice(0, 3);
  if (!filas.length) return '';
  return `<div class="fl-card fl-juego">
    <div class="fl-juego-h">💸 Lo que te juegas sin saberlo</div>
    ${filas.map(x => `<button class="fl-juego-row" onclick="EN_JUEGO_abrir(${x.id})">
      <span class="fl-juego-v">${x.v}</span><span class="fl-juego-t">${x.t}</span><span class="fl-juego-go">›</span></button>`).join('')}
    <div class="fl-juego-pie">Cifras de los casos reales de FinLearn, con ejemplos concretos.</div>
  </div>`;
}

// Si el caso aún está bloqueado en su rama, abre el primero pendiente de la rama.
function EN_JUEGO_abrir(id) {
  let destino = id;
  if (typeof _isModUnlockedByBranch === 'function' && !_isModUnlockedByBranch(id)) {
    const rama = (typeof F28_BRANCHES !== 'undefined') && F28_BRANCHES.find(b => b.id === 'casos');
    const hechos = new Set(S.completedMods || []);
    destino = rama ? (rama.mods.find(m => !hechos.has(m)) ?? id) : id;
  }
  if (typeof FL_track === 'function') FL_track('en_juego_click');
  startModule(destino);
}

function TRATO_render() {
  const hub = document.getElementById('daily-hub');
  if (!hub || typeof FL_mascota !== 'function') return;
  let box = document.getElementById('fl-home-extra');
  if (!box) {
    box = document.createElement('div');
    box.id = 'fl-home-extra';
    hub.parentNode.insertBefore(box, hub);
  }
  box.innerHTML = _tratoCard() + _enJuegoCard();
}

// Medir el tiempo real dentro de las lecciones (pestaña visible y pantalla de lección activa)
setInterval(() => {
  try {
    if (document.visibilityState !== 'visible' || typeof S === 'undefined') return;
    const sl = document.getElementById('s-lesson');
    if (!sl || getComputedStyle(sl).display === 'none') return;
    const d = _hoy();
    if (!S._minHoy || S._minHoy.d !== d) S._minHoy = { d: d, s: 0 };
    S._minHoy.s += 5;
    const meta = (S.dailyGoalMinutes || 10) * 60;
    if (S._trato && S._minHoy.s >= meta && S._tratoCumplido !== d) {
      S._tratoCumplido = d;
      if (typeof toast === 'function') toast('🤝 ¡Trato cumplido!', 'Hoy has llegado a tus ' + (S.dailyGoalMinutes || 10) + ' minutos.', 't-success');
      if (typeof FL_track === 'function') FL_track('trato_cumplido');
      if (typeof FL_misionEv === 'function') FL_misionEv('trato');
    }
  } catch (e) { /* medir nunca debe romper la app */ }
}, 5000);

// Repintar cada vez que se pinta el inicio
(function () {
  const _hub = window.renderDailyHub;
  if (typeof _hub === 'function') {
    window.renderDailyHub = function () {
      const r = _hub.apply(this, arguments);
      try { TRATO_render(); } catch (e) {}
      return r;
    };
  }
})();

window.TRATO_elegir = TRATO_elegir;
window.TRATO_render = TRATO_render;
window.EN_JUEGO_abrir = EN_JUEGO_abrir;
