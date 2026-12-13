/* ═══════════════════════════════════════════════════════════════════
   MERCADO REAL — avisos de movimientos que han pasado de verdad.

   Sustituye a los avisos inventados (flash crash, MARKET_NEWS, ECON_NEWS,
   crisis aleatorias), que Pablo pidió quitar el 1-nov-2026: «si no son
   reales, molestan y son absurdos».

   Cómo funciona, sin que nadie tenga que escribir nada en el código:
   · Al entrar en el inicio (como mucho cada 3 horas) se piden los precios
     reales de una lista de empresas e índices conocidos a /api/market
     (Yahoo Finance, con unos 15 minutos de retraso).
   · Si alguno se ha movido mucho en su última sesión (por ejemplo,
     Alphabet −12%), sale un aviso discreto arriba, que se cierra solo.
   · Cada movimiento se avisa una sola vez y, como mucho, uno por visita.
═══════════════════════════════════════════════════════════════════ */
(function () {
  // Umbral de "movimiento fuerte" según el tipo de activo
  const UMBRAL = { accion: 5, indice: 2, cripto: 7, materia: 3 };
  const LISTA = [
    { s: 'GOOGL',   n: 'Alphabet (Google)', t: 'accion' },
    { s: 'AAPL',    n: 'Apple',             t: 'accion' },
    { s: 'MSFT',    n: 'Microsoft',         t: 'accion' },
    { s: 'AMZN',    n: 'Amazon',            t: 'accion' },
    { s: 'NVDA',    n: 'Nvidia',            t: 'accion' },
    { s: 'META',    n: 'Meta',              t: 'accion' },
    { s: 'TSLA',    n: 'Tesla',             t: 'accion' },
    { s: 'SAN.MC',  n: 'Banco Santander',   t: 'accion' },
    { s: 'BBVA.MC', n: 'BBVA',              t: 'accion' },
    { s: 'ITX.MC',  n: 'Inditex',           t: 'accion' },
    { s: 'IBE.MC',  n: 'Iberdrola',         t: 'accion' },
    { s: 'TEF.MC',  n: 'Telefónica',        t: 'accion' },
    { s: 'REP.MC',  n: 'Repsol',            t: 'accion' },
    { s: '^IBEX',   n: 'El IBEX 35',        t: 'indice' },
    { s: '^GSPC',   n: 'El S&P 500',        t: 'indice' },
    { s: '^IXIC',   n: 'El Nasdaq',         t: 'indice' },
    { s: '^STOXX50E', n: 'El Euro Stoxx 50', t: 'indice' },
    { s: 'BTC-USD', n: 'Bitcoin',           t: 'cripto' },
    { s: 'GC=F',    n: 'El oro',            t: 'materia' },
  ];
  // Qué aprender de cada tipo de movimiento (sin consejos de compra o venta)
  const LECCION = {
    accion_baja:   'Una caída fuerte de una sola empresa es justo el riesgo que reduce un fondo diversificado.',
    accion_sube:   'Lo que ya ha subido mucho no dice nada de lo que hará después: perseguirlo suele llevar a comprar caro.',
    indice_baja:   'Las caídas del mercado entero son normales. Lo que importa es cuándo vas a necesitar ese dinero.',
    indice_sube:   'Días así son los que se pierde quien sale del mercado por miedo.',
    cripto_baja:   'Bitcoin es muy volátil: solo tiene sentido con dinero que puedas permitirte perder.',
    cripto_sube:   'Bitcoin es muy volátil: lo que hoy sube mucho mañana puede bajar igual de rápido.',
    materia_baja:  'El oro suele moverse distinto que la bolsa, pero también tiene días malos.',
    materia_sube:  'El oro sube a menudo cuando hay miedo en los mercados.',
  };
  const CADA = 3 * 3600 * 1000;
  let _pidiendo = false;

  function yaVisto(clave) { return !!(S._mercadoVisto && S._mercadoVisto[clave]); }
  function marcar(clave) {
    if (!S._mercadoVisto) S._mercadoVisto = {};
    S._mercadoVisto[clave] = Date.now();
    // Se guardan como mucho los últimos 60
    const ks = Object.keys(S._mercadoVisto).sort((a, b) => S._mercadoVisto[a] - S._mercadoVisto[b]);
    while (ks.length > 60) delete S._mercadoVisto[ks.shift()];
    if (typeof saveState === 'function') saveState();
  }

  async function revisar() {
    if (_pidiendo || typeof S === 'undefined' || !S.userName || !navigator.onLine) return;
    if (Date.now() - (S._mercadoRevisado || 0) < CADA) return;
    _pidiendo = true;
    try {
      const r = await fetch(FL_API + '/api/market?symbols=' + encodeURIComponent(LISTA.map(x => x.s).join(',')));
      const j = r.ok ? await r.json() : null;
      if (!j || !j.ok || !j.data) return;
      S._mercadoRevisado = Date.now();
      const candidatos = LISTA.map(x => {
        const q = j.data[x.s];
        if (!q || !isFinite(q.changePct)) return null;
        const clave = x.s + '@' + (q.time ? new Date(q.time * 1000).toISOString().slice(0, 10) : '');
        return { ...x, q, clave, fuerza: Math.abs(q.changePct) / UMBRAL[x.t] };
      }).filter(c => c && c.fuerza >= 1 && !yaVisto(c.clave)).sort((a, b) => b.fuerza - a.fuerza);
      if (candidatos.length) mostrar(candidatos[0]);
    } catch (e) { /* sin conexión o sin datos: no se avisa */ }
    finally { _pidiendo = false; }
  }

  function cuando(q) {
    if (!q.time) return 'en su última sesión';
    const d = new Date(q.time * 1000), hoy = new Date();
    return d.toDateString() === hoy.toDateString() ? 'hoy' : 'en su última sesión (' + d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric' }) + ')';
  }

  function mostrar(c) {
    marcar(c.clave);
    const baja = c.q.changePct < 0;
    const pct = Math.abs(c.q.changePct).toLocaleString('es-ES', { maximumFractionDigits: 1 });
    document.getElementById('fl-mercado')?.remove();
    const div = document.createElement('div');
    div.id = 'fl-mercado';
    div.className = 'fl-mercado ' + (baja ? 'baja' : 'sube');
    div.setAttribute('role', 'status');
    div.innerHTML = `
      <div class="fl-mercado-masc">${typeof FL_mascota === 'function' ? FL_mascota(baja ? 'sorpresa' : 'feliz', 44) : (baja ? '📉' : '📈')}</div>
      <div class="fl-mercado-txt">
        <div class="fl-mercado-eti">${baja ? '📉' : '📈'} Pasó de verdad</div>
        <div class="fl-mercado-tit"></div>
        <div class="fl-mercado-lec"></div>
        <div class="fl-mercado-fuente">Datos reales de Yahoo Finance · pueden llevar 15 min de retraso</div>
      </div>
      <button class="fl-mercado-x" aria-label="Cerrar">✕</button>`;
    div.querySelector('.fl-mercado-tit').textContent = `${c.n} ${baja ? 'cae' : 'sube'} un ${pct}% ${cuando(c.q)}`;
    div.querySelector('.fl-mercado-lec').textContent = LECCION[c.t + (baja ? '_baja' : '_sube')] || '';
    document.body.appendChild(div);
    const cerrar = () => { div.classList.add('sale'); setTimeout(() => div.remove(), 350); };
    div.querySelector('.fl-mercado-x').onclick = cerrar;
    setTimeout(cerrar, 12000);
    if (typeof SFX !== 'undefined' && SFX.notification) SFX.notification();
    if (typeof FL_track === 'function') FL_track('mercado_real_visto');
  }

  // Se revisa al entrar en el inicio (no en mitad de una lección)
  const _goTo = window.goTo;
  if (typeof _goTo === 'function') {
    window.goTo = function (screen) {
      const r = _goTo.apply(this, arguments);
      if (screen === 'home') setTimeout(revisar, 2500);
      return r;
    };
  }
  setTimeout(() => {
    const act = document.querySelector('.screen.active');
    if (act && act.id === 's-home') revisar();
  }, 8000);

  window.FL_mercadoReal = { revisar, mostrar };
})();
