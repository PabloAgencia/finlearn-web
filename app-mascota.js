/* ═══════════════════════════════════════════════════════════════════
   MASCOTA "HUCHI" — hucha que acompaña las lecciones con emociones,
   como el lingote de Lingote o el búho de Duolingo.

   Dibujada en SVG: nítida a cualquier tamaño, sin imágenes que cargar y
   con cinco caras: normal, feliz, triste, sorpresa y pensando.

   Dónde sale (todo desde este archivo, envolviendo funciones existentes):
   · bocadillo al principio de cada paso de la lección
   · explicación de cada quiz (feliz / triste)
   · "¿Te vas ya?" al salir a medias
   · celebración de módulo completado
   · ventana de "sin fichas"
═══════════════════════════════════════════════════════════════════ */

let _flMascN = 0;

function FL_mascotaSVG(estado, t) {
  const n = ++_flMascN;               // ids únicos: varios SVG pueden convivir en la página
  const g = 'flmg' + n;
  const OSC = '#10212B';
  const ojo = (cx, cy, r) =>
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${OSC}"/><circle cx="${cx + r * 0.35}" cy="${cy - r * 0.35}" r="${r * 0.33}" fill="#fff"/>`;

  let ojos, boca, extra = '';
  switch (estado) {
    case 'feliz':
      ojos = `<path d="M38 62 q6 -8 12 0" stroke="${OSC}" stroke-width="3.6" stroke-linecap="round" fill="none"/>
              <path d="M70 62 q6 -8 12 0" stroke="${OSC}" stroke-width="3.6" stroke-linecap="round" fill="none"/>`;
      boca = `<path d="M51 85 q9 12 18 0 z" fill="${OSC}"/><path d="M55 89 q5 4 10 0" fill="#FF7A93"/>`;
      // Moneda entrando por la ranura
      extra = `<g class="flm-moneda"><circle cx="60" cy="20" r="9" fill="#F5C542" stroke="#D9A21B" stroke-width="2"/>
               <text x="60" y="24.5" font-size="11" font-weight="800" text-anchor="middle" fill="#B07F0E" font-family="system-ui,sans-serif">€</text></g>`;
      break;
    case 'triste':
      ojos = ojo(44, 63, 5.5) + ojo(76, 63, 5.5) +
             `<path d="M36 55 L49 50" stroke="${OSC}" stroke-width="3" stroke-linecap="round"/>
              <path d="M84 55 L71 50" stroke="${OSC}" stroke-width="3" stroke-linecap="round"/>`;
      boca = `<path d="M53 91 q7 -7 14 0" stroke="${OSC}" stroke-width="3" stroke-linecap="round" fill="none"/>`;
      extra = `<path class="flm-lagrima" d="M38 70 q-3 6 0 8 q3 -2 0 -8 z" fill="#7CC8FF"/>`;
      break;
    case 'sorpresa':
      ojos = ojo(44, 61, 7.5) + ojo(76, 61, 7.5);
      boca = `<ellipse cx="60" cy="89" rx="4" ry="5" fill="${OSC}"/>`;
      break;
    case 'pensando':
      ojos = `<circle cx="44" cy="62" r="6" fill="${OSC}"/><circle cx="46" cy="58.5" r="2" fill="#fff"/>
              <circle cx="76" cy="62" r="6" fill="${OSC}"/><circle cx="78" cy="58.5" r="2" fill="#fff"/>
              <path d="M70 50 q6 -4 12 -1" stroke="${OSC}" stroke-width="3" stroke-linecap="round" fill="none"/>`;
      boca = `<path d="M55 88 L66 86.5" stroke="${OSC}" stroke-width="3" stroke-linecap="round"/>`;
      extra = `<g class="flm-idea"><circle cx="100" cy="30" r="3" fill="#F5C542"/><circle cx="107" cy="20" r="4.5" fill="#F5C542"/></g>`;
      break;
    default: // normal
      ojos = ojo(44, 62, 6) + ojo(76, 62, 6);
      boca = `<path d="M53 87 q7 5 14 0" stroke="${OSC}" stroke-width="3" stroke-linecap="round" fill="none"/>`;
  }

  // Respira y parpadea (CSS en app-vistosidad.css). Cada Huchi con su propio
  // ritmo, para que si hay dos en pantalla no parpadeen a la vez. Con los ojos
  // de "feliz" (arcos cerrados) no se parpadea.
  const ritmo = `animation-delay:-${(n * 1.37) % 5}s`;
  const ojosG = estado === 'feliz' ? ojos : `<g class="flm-ojos" style="${ritmo}">${ojos}</g>`;

  return `<svg class="fl-masc fl-masc-${estado}" width="${t}" height="${t}" viewBox="0 0 120 120" aria-hidden="true">
    <defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3CF0B4"/><stop offset="1" stop-color="#00B884"/></linearGradient></defs>
    <ellipse cx="60" cy="111" rx="30" ry="5" fill="#000" opacity=".18"/>
    <g class="flm-cuerpo" style="${ritmo}">
    <rect x="38" y="90" width="13" height="16" rx="5" fill="#00A174"/>
    <rect x="69" y="90" width="13" height="16" rx="5" fill="#00A174"/>
    <path d="M99 66 q10 -5 7 5 q-3 6 5 6" stroke="#00B884" stroke-width="3.2" stroke-linecap="round" fill="none"/>
    <path d="M32 46 Q22 20 51 35 Z" fill="#1FCF95" stroke="#1FCF95" stroke-width="4" stroke-linejoin="round"/>
    <path d="M88 46 Q98 20 69 35 Z" fill="#1FCF95" stroke="#1FCF95" stroke-width="4" stroke-linejoin="round"/>
    <ellipse cx="60" cy="66" rx="41" ry="33" fill="url(#${g})"/>
    <path d="M35 40 Q30 28 44 35 Z" fill="#FFB3C4" stroke="#FFB3C4" stroke-width="2" stroke-linejoin="round"/>
    <path d="M85 40 Q90 28 76 35 Z" fill="#FFB3C4" stroke="#FFB3C4" stroke-width="2" stroke-linejoin="round"/>
    <ellipse cx="46" cy="49" rx="17" ry="8" fill="#fff" opacity=".2"/>
    <rect x="50" y="35" width="20" height="4.5" rx="2.2" fill="#0B7F5B" opacity=".75"/>
    <ellipse cx="33" cy="74" rx="6.5" ry="3.8" fill="#FF6F91" opacity=".8"/>
    <ellipse cx="87" cy="74" rx="6.5" ry="3.8" fill="#FF6F91" opacity=".8"/>
    <ellipse cx="60" cy="75" rx="13.5" ry="9.5" fill="#9BF7D9"/>
    <ellipse cx="55" cy="75" rx="2.3" ry="3.3" fill="#0B7F5B"/>
    <ellipse cx="65" cy="75" rx="2.3" ry="3.3" fill="#0B7F5B"/>
    ${ojosG}${boca}
    </g>${extra}
  </svg>`;
}

function FL_mascota(estado, tam) {
  return FL_mascotaSVG(estado || 'normal', tam || 56);
}

// ── Quiz: explicación con la mascota ──────────────────────────────
const _FL_FB_OK  = ['¡Genial!', '¡Bien visto!', '¡Exacto!', '¡Eso es!'];
const _FL_FB_BAD = ['Casi', 'Ojo con esto', 'No pasa nada', 'Repasémoslo'];

function FL_quizFeedbackHTML(ok, texto) {
  const lista = ok ? _FL_FB_OK : _FL_FB_BAD;
  const titulo = lista[Math.floor(Math.random() * lista.length)];
  return `<div class="fl-fb">
    ${FL_mascota(ok ? 'feliz' : 'triste', 52)}
    <div class="fl-fb-txt">
      <div class="fl-fb-title">${titulo}</div>
      <div class="fl-fb-body">${texto || ''}</div>
    </div>
  </div>`;
}

// ── Bocadillo al principio de cada paso ───────────────────────────
const _FL_FRASES_PASO = [
  'Sigue, que esto es clave.',
  'Fíjate en lo subrayado: es lo que hay que recordar.',
  'Esto te va a servir en la vida real.',
  'Ya casi lo tienes.',
];

function _flFraseDelPaso(mod, step, idx) {
  if (step.type === 'quiz' || step.type === 'exam_question') return ['pensando', 'Tu turno. Piénsalo antes de tocar.'];
  if (step.type === 'final') return ['feliz', '¡Lo has conseguido!'];
  if (idx === 0) {
    return (mod.tag === 'CASO REAL')
      ? ['normal', 'Hoy toca un caso real. Haz las cuentas conmigo.']
      : ['normal', '¡Vamos allá! Te lo cuento paso a paso.'];
  }
  return ['normal', _FL_FRASES_PASO[idx % _FL_FRASES_PASO.length]];
}

function _flBocadillo() {
  const c = document.getElementById('lesson-content');
  const mod = S.currentMod;
  if (!c || !mod || !mod.steps) return;
  const step = mod.steps[S.step];
  if (!step || c.querySelector('.fl-bubble-row')) return;
  const [cara, frase] = _flFraseDelPaso(mod, step, S.step);
  const row = document.createElement('div');
  row.className = 'fl-bubble-row';
  row.innerHTML = FL_mascota(cara, 60) + `<div class="fl-bubble">${frase}</div>`;
  c.insertBefore(row, c.firstChild);
}

// ── Salir a medias ────────────────────────────────────────────────
function FL_exitModal(onSalir) {
  const mod = S.currentMod;
  const total = mod && mod.steps ? mod.steps.length : 0;
  const paso = S.step || 0;
  if (!mod || paso === 0) { onSalir(); return; }   // nada que perder

  document.getElementById('fl-exit')?.remove();
  const quedan = Math.max(0, total - paso);
  const div = document.createElement('div');
  div.id = 'fl-exit';
  div.className = 'fl-exit-bg';
  div.innerHTML = `<div class="fl-exit-card" role="dialog" aria-modal="true" aria-labelledby="fl-exit-t">
    ${FL_mascota('triste', 96)}
    <div class="fl-exit-title" id="fl-exit-t">¿Te vas ya?</div>
    <div class="fl-exit-sub">Te ${quedan === 1 ? 'queda 1 paso' : 'quedan ' + quedan + ' pasos'}. Guardamos por dónde vas: al volver seguirás en este paso.</div>
    <button class="btn btn-primary btn-block" id="fl-exit-seguir">Seguir aprendiendo</button>
    <button class="fl-exit-salir" id="fl-exit-salir">Salir</button>
  </div>`;
  document.body.appendChild(div);
  const cerrar = () => div.remove();
  div.querySelector('#fl-exit-seguir').onclick = cerrar;
  div.querySelector('#fl-exit-salir').onclick = () => { cerrar(); onSalir(); };
  div.onclick = (e) => { if (e.target === div) cerrar(); };
  if (typeof FL_track === 'function') FL_track('salida_avisada');
}

// ── Enganches en funciones existentes (sin tocar sus archivos) ────
(function () {
  const _render = window.renderStep;
  if (typeof _render === 'function') {
    window.renderStep = function () {
      const r = _render.apply(this, arguments);
      try { _flBocadillo(); } catch (e) { /* la mascota nunca debe romper la lección */ }
      return r;
    };
  }

  // Celebración: la mascota feliz en lugar del emoji fijo
  const cel = document.getElementById('cel-emoji');
  if (cel) { cel.innerHTML = FL_mascota('feliz', 110); cel.style.fontSize = '0'; }

  // Sin fichas: mascota triste arriba de la ventana
  const _noHearts = window._f46_noHeartsModal;
  if (typeof _noHearts === 'function') {
    window._f46_noHeartsModal = function () {
      const r = _noHearts.apply(this, arguments);
      const m = document.getElementById('m-f46-hearts');
      const caja = m && (m.querySelector('.modal') || m.firstElementChild);
      if (caja && !caja.querySelector('.fl-masc')) {
        const d = document.createElement('div');
        d.style.cssText = 'text-align:center;margin-bottom:4px';
        d.innerHTML = FL_mascota('triste', 84);
        caja.insertBefore(d, caja.firstChild);
      }
      return r;
    };
  }
})();

window.FL_mascota = FL_mascota;
window.FL_quizFeedbackHTML = FL_quizFeedbackHTML;
window.FL_exitModal = FL_exitModal;
