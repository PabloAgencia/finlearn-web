/* ═══════════════════════════════════════════════════════════════════
   VISTOSIDAD — lo que Pablo eligió el 1-nov-2026 ("vamos con todo"):

   1. Sonidos: clic suave al tocar, "whoosh" al cambiar de pantalla y
      monedas cuando sube tu patrimonio real o guardas un mes con ahorro.
   2. Huchi con vida: respira y parpadea (CSS; los grupos están en
      app-mascota.js) y celebra a lo grande al acabar una rama.
   3. Camino de módulos en zigzag, como Lingote/Duolingo: nodos grandes,
      una línea que los une y un brillo que la recorre al desbloquear.
   4. Racha: la llama crece y cambia de color con los días, y se enciende
      con animación la primera vez que la ves cada día.
   5. Mi Dinero Real: los números cuentan hacia arriba, el anillo se llena,
      las barras crecen y la gráfica se dibuja al entrar.
   6. Rama completada: el certificado que ya existía sale a su tiempo
      (tras la celebración del módulo) y con Huchi de fiesta.
   7. Huchi celebra los aciertos seguidos (3, 5, 7, 10...) y te anima
      cuando se corta la racha.
   8. Vibración al acertar, fallar, subir de nivel... (Android).
   9. "Tu semana en FinLearn": resumen animado tipo historias, que
      sustituye a la ventana de F48.

   Todo envolviendo funciones existentes, sin tocar sus archivos. Estilos en
   app-vistosidad.css. Respeta "reducir movimiento" del sistema.
═══════════════════════════════════════════════════════════════════ */
(function () {
  const reducir = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hoy = () => new Date().toLocaleDateString('sv');
  const eur = (n) => (n < 0 ? '−' : '') + Math.abs(Math.round(n)).toLocaleString('es-ES') + ' €';

  function envolver(nombre, antes, despues) {
    const orig = window[nombre];
    if (typeof orig !== 'function') return;
    window[nombre] = function () {
      let ctx;
      try { ctx = antes ? antes.apply(this, arguments) : undefined; } catch (e) {}
      const r = orig.apply(this, arguments);
      try { if (despues) despues(ctx, arguments); } catch (e) { /* lo visual nunca rompe la app */ }
      return r;
    };
  }

  /* ── 1. SONIDOS ─────────────────────────────────────────────────── */
  let _ac = null;
  const callado = () => (typeof AUDIO_MUTED !== 'undefined' && AUDIO_MUTED);
  function ac() {
    if (!_ac) _ac = new (window.AudioContext || window.webkitAudioContext)();
    if (_ac.state === 'suspended') _ac.resume();
    return _ac;
  }
  function tono(f, tipo, dur, vol, retraso, fFin) {
    if (callado()) return;
    try {
      const c = ac(), t = c.currentTime + (retraso || 0);
      const o = c.createOscillator(), g = c.createGain();
      o.type = tipo; o.frequency.setValueAtTime(f, t);
      if (fFin) o.frequency.exponentialRampToValueAtTime(fFin, t + dur);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination);
      o.start(t); o.stop(t + dur + 0.02);
    } catch (e) {}
  }
  function soplo(dur, vol, fDesde, fHasta) {
    if (callado()) return;
    try {
      const c = ac(), t = c.currentTime;
      const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = c.createBufferSource(); src.buffer = buf;
      const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
      bp.frequency.setValueAtTime(fDesde, t);
      bp.frequency.exponentialRampToValueAtTime(fHasta, t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + dur * 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(bp); bp.connect(g); g.connect(c.destination);
      src.start(t); src.stop(t + dur + 0.02);
    } catch (e) {}
  }

  if (typeof SFX !== 'undefined') {
    Object.assign(SFX, {
      // Toque de botón: muy corto y bajito, que acompañe sin cansar
      tap()    { tono(1400, 'sine', 0.045, 0.035, 0, 900); },
      // Cambio de pantalla
      whoosh() { soplo(0.26, 0.06, 500, 2400); },
      // Monedas: unos tintineos metálicos escalonados
      coins()  {
        [0, 0.07, 0.15, 0.24, 0.31].forEach((r, i) => {
          tono(i % 2 ? 2093 : 1760, 'triangle', 0.16, 0.05, r);
          tono(i % 2 ? 3136 : 2637, 'sine', 0.10, 0.025, r + 0.01);
        });
      },
    });
  }

  // Clic suave en cualquier botón. Las opciones de quiz ya suenan con acierto
  // o fallo, y "atrás" tiene su propio sonido: ahí no se añade nada.
  let _ultTap = 0;
  document.addEventListener('click', (e) => {
    const el = e.target.closest && e.target.closest('button, .btn, [onclick], .f28z-nodo, .aprende-tab');
    if (!el || el.disabled) return;
    if (el.closest('.quiz-opt, .dca-opt, .nav-back, .f28z-bloq')) return;
    const ahora = Date.now();
    if (ahora - _ultTap < 80) return;
    _ultTap = ahora;
    if (typeof SFX !== 'undefined' && SFX.tap) SFX.tap();
  }, true);

  // Al volver atrás, cada pantalla recupera por dónde ibas (decisión de
  // Pablo, 1-nov-2026). goTo pone el scroll a 0 siempre; si la navegación
  // viene de un botón "atrás" o del atrás del móvil, se restaura.
  const _scrollDe = {};
  let _atrasEn = 0;
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('.nav-back, [onclick*="SFX.back"]');
    if (b) _atrasEn = Date.now();
  }, true);
  window.addEventListener('popstate', () => { _atrasEn = Date.now(); });

  // Whoosh al cambiar de pantalla (solo si cambia de verdad)
  envolver('goTo',
    () => {
      const act = document.querySelector('.screen.active');
      if (act && act.id) _scrollDe[act.id] = act.scrollTop;
      return act && act.id;
    },
    (antes) => {
      const act = document.querySelector('.screen.active');
      const ahora = act && act.id;
      if (ahora && ahora !== antes && typeof SFX !== 'undefined' && SFX.whoosh) SFX.whoosh();
      if (ahora && ahora !== antes && Date.now() - _atrasEn < 800 && _scrollDe[ahora] > 0) {
        const y = _scrollDe[ahora];
        // Varios intentos: el inicio se vuelve a pintar justo después de goTo
        [0, 120, 350].forEach(ms => setTimeout(() => { if (act.classList.contains('active')) act.scrollTop = y; }, ms));
      }
    });

  // Monedas que caen desde arriba (acompañan al sonido)
  function lluviaMonedas(n) {
    if (reducir) return;
    const capa = document.createElement('div');
    capa.className = 'fl-monedas';
    for (let i = 0; i < (n || 14); i++) {
      const m = document.createElement('span');
      m.className = 'fl-moneda';
      m.textContent = '€';
      m.style.left = (5 + Math.random() * 90) + '%';
      m.style.animationDelay = (Math.random() * 0.5) + 's';
      m.style.animationDuration = (1.1 + Math.random() * 0.7) + 's';
      capa.appendChild(m);
    }
    document.body.appendChild(capa);
    setTimeout(() => capa.remove(), 2600);
  }
  window.FL_lluviaMonedas = lluviaMonedas;

  envolver('F25_save',
    () => S.realPatrimony,
    (antes) => {
      const ahora = S.realPatrimony;
      if (ahora != null && (antes == null ? ahora > 0 : ahora > antes)) {
        if (typeof SFX !== 'undefined' && SFX.coins) SFX.coins();
        lluviaMonedas();
      }
    });
  envolver('_rmSaveMonth', null, () => {
    const h = S._realMoneyHistory || [], u = h[h.length - 1];
    if (u && u.savings > 0) {
      if (typeof SFX !== 'undefined' && SFX.coins) SFX.coins();
      lluviaMonedas(10);
    }
  });

  /* ── 3. CAMINO DE MÓDULOS EN ZIGZAG ─────────────────────────────── */
  // Desplazamiento horizontal de cada nodo, en px, por su posición en la rama
  const ZIG = [0, 46, 70, 46, 0, -46, -70, -46];
  const ALTO_FILA = 104;
  let _abiertas = null;          // ramas desplegadas (Set de ids)

  function ramaActual(hechos) {
    const sug = S.suggestedModuleId;
    const porSug = F28_BRANCHES.find(b => sug != null && b.mods.includes(sug) && !hechos.has(sug));
    if (porSug) return porSug.id;
    const empezada = F28_BRANCHES.find(b => b.mods.some(id => hechos.has(id)) && !b.mods.every(id => hechos.has(id)));
    if (empezada) return empezada.id;
    const libre = F28_BRANCHES.find(b => !b.mods.every(id => hechos.has(id)));
    return (libre || F28_BRANCHES[0]).id;
  }

  function F28_render() {
    const cont = document.getElementById('f28-skill-tree');
    if (!cont || typeof F28_BRANCHES === 'undefined') return;
    const hechos = new Set(S.completedMods || []);
    const actual = ramaActual(hechos);
    if (!_abiertas) _abiertas = new Set([actual]);
    const desbloqueado = (typeof _f28LastUnlock !== 'undefined') ? _f28LastUnlock : null;
    // Al desbloquear un módulo, su rama se abre sola
    if (desbloqueado != null) {
      const b = F28_BRANCHES.find(x => x.mods.includes(desbloqueado));
      if (b) _abiertas.add(b.id);
    }

    let html = '';
    F28_BRANCHES.forEach((rama) => {
      const mods = rama.mods.map(id => (typeof MODULES !== 'undefined') ? MODULES.find(m => m && m.id === id) : null).filter(Boolean);
      const n = mods.filter(m => hechos.has(m.id)).length;
      const total = mods.length;
      const completa = total > 0 && n === total;
      const abierta = _abiertas.has(rama.id);
      const pct = total ? Math.round(n / total * 100) : 0;

      html += `<div class="f28z-rama${abierta ? ' abierta' : ''}" data-rama="${rama.id}" style="--rc:${rama.color}">
        <button class="f28z-cab" onclick="F28Z_alternar('${rama.id}')" aria-expanded="${abierta}">
          <span class="f28z-emoji">${rama.emoji}</span>
          <span class="f28z-nombre">${rama.label}</span>
          <span class="f28z-barra"><span style="width:${pct}%"></span></span>
          <span class="f28z-cuenta">${n}/${total}</span>
          <span class="f28z-flecha">▾</span>
        </button>`;
      if (completa) {
        html += `<button class="f28z-cert-btn" onclick="FL_verCertificadoRama('${rama.id}')">🏅 Ver tu certificado</button>`;
      }
      if (abierta) {
        html += `<div class="f28z-camino" style="height:${mods.length * ALTO_FILA + 10}px">
          <svg class="f28z-svg" aria-hidden="true"></svg>`;
        mods.forEach((m, i) => {
          const hecho = hechos.has(m.id);
          const libre = i === 0 || hechos.has(mods[i - 1].id);
          const bloq = !hecho && !libre;
          const siguiente = !hecho && libre;
          const dx = ZIG[i % ZIG.length];
          const cls = 'f28z-nodo' + (hecho ? ' hecho' : bloq ? ' f28z-bloq' : ' libre') +
                      (siguiente ? ' siguiente' : '') + (m.id === desbloqueado ? ' recien' : '');
          const accion = bloq ? '' : `onclick="startModule(${m.id})"`;
          html += `<div class="f28z-fila" style="top:${i * ALTO_FILA}px;--dx:${dx}px" data-i="${i}">
            ${siguiente ? `<div class="f28z-bocadillo ${dx > 0 ? 'izq' : 'der'}">${n === 0 && i === 0 ? '¡Empieza aquí!' : 'Siguiente'}</div>` : ''}
            <div class="${cls}" ${accion} role="button" tabindex="${bloq ? -1 : 0}" aria-label="${m.title}${hecho ? ' (hecho)' : bloq ? ' (bloqueado)' : ''}">
              <span class="f28z-ico">${hecho ? '✓' : bloq ? '🔒' : m.icon}</span>
            </div>
            <div class="f28z-titulo">${m.title}</div>
          </div>`;
        });
        html += `</div>`;
      }
      html += `</div>`;
    });

    cont.innerHTML = `<div class="f28z">${html}</div>`;
    cont.querySelectorAll('.f28z-camino').forEach(dibujarLinea);
    vigilarTamano(cont);

    // Lleva la vista al módulo recién desbloqueado
    if (desbloqueado != null) {
      const nuevo = cont.querySelector('.f28z-nodo.recien');
      if (nuevo && cont.offsetParent) setTimeout(() => nuevo.scrollIntoView({ behavior: reducir ? 'auto' : 'smooth', block: 'center' }), 250);
    }
  }

  // Línea que une los nodos: gris de fondo, color de la rama hasta donde has
  // llegado y, si acabas de desbloquear uno, un brillo que recorre el último tramo.
  function dibujarLinea(camino) {
    const svg = camino.querySelector('.f28z-svg');
    const filas = [...camino.querySelectorAll('.f28z-fila')];
    const w = camino.clientWidth || 300;
    if (!svg || filas.length < 2) { if (svg) svg.innerHTML = ''; return; }
    const pts = filas.map((f, i) => [w / 2 + ZIG[i % ZIG.length], i * ALTO_FILA + 34]);
    const tramo = (a, b) => {
      const my = (pts[a][1] + pts[b][1]) / 2;
      return `M${pts[a][0]},${pts[a][1]} C${pts[a][0]},${my} ${pts[b][0]},${my} ${pts[b][0]},${pts[b][1]}`;
    };
    const todo = pts.slice(1).map((_, i) => tramo(i, i + 1)).join(' ');
    // Hasta el último nodo hecho o libre
    let hasta = 0;
    filas.forEach((f, i) => { if (!f.querySelector('.f28z-bloq')) hasta = i; });
    const hecho = hasta > 0 ? pts.slice(1, hasta + 1).map((_, i) => tramo(i, i + 1)).join(' ') : '';
    const iRecien = filas.findIndex(f => f.querySelector('.recien'));

    svg.setAttribute('viewBox', `0 0 ${w} ${camino.clientHeight || filas.length * ALTO_FILA}`);
    svg.innerHTML =
      `<path d="${todo}" class="f28z-linea-fondo"/>` +
      (hecho ? `<path d="${hecho}" class="f28z-linea-hecha"/>` : '') +
      (iRecien > 0 && !reducir ? `<path d="${tramo(iRecien - 1, iRecien)}" class="f28z-linea-brillo"/>` : '');
    const brillo = svg.querySelector('.f28z-linea-brillo');
    if (brillo && brillo.getTotalLength) {
      const L = brillo.getTotalLength();
      brillo.style.strokeDasharray = `${Math.min(28, L / 3)} ${L + 40}`;
      brillo.style.setProperty('--L', L + 'px');
    }
  }

  let _ro = null;
  function vigilarTamano(cont) {
    if (_ro || typeof ResizeObserver === 'undefined') return;
    let ancho = 0;
    _ro = new ResizeObserver(() => {
      if (cont.clientWidth === ancho) return;
      ancho = cont.clientWidth;
      cont.querySelectorAll('.f28z-camino').forEach(dibujarLinea);
    });
    _ro.observe(cont);
  }

  window.F28Z_alternar = function (id) {
    if (!_abiertas) _abiertas = new Set();
    _abiertas.has(id) ? _abiertas.delete(id) : _abiertas.add(id);
    F28_render();
  };
  // Mantiene el botón antiguo funcionando: abre o cierra todas las ramas
  window.F28_toggle = function () {
    const todas = F28_BRANCHES.every(b => _abiertas && _abiertas.has(b.id));
    _abiertas = todas ? new Set([ramaActual(new Set(S.completedMods || []))]) : new Set(F28_BRANCHES.map(b => b.id));
    F28_render();
  };
  if (typeof F28_BRANCHES !== 'undefined') window.F28_render = F28_render;

  /* ── 4. LLAMA DE LA RACHA ───────────────────────────────────────── */
  const LLAMAS = [
    { desde: 30, nombre: 'Morada', a: '#c084fc', b: '#7c3aed', esc: 1.35 },
    { desde: 14, nombre: 'Azul',   a: '#7dd3fc', b: '#2563eb', esc: 1.25 },
    { desde: 7,  nombre: 'Roja',   a: '#fca5a5', b: '#dc2626', esc: 1.15 },
    { desde: 3,  nombre: 'Naranja', a: '#fde68a', b: '#f97316', esc: 1.0 },
    { desde: 1,  nombre: 'Chispa', a: '#fef08a', b: '#fb923c', esc: 0.85 },
  ];
  function llamaSVG(racha, id) {
    const t = LLAMAS.find(l => racha >= l.desde);
    const a = t ? t.a : '#9ca3af', b = t ? t.b : '#4b5563';
    return `<svg viewBox="0 0 48 60" width="40" height="50" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" stop-color="${b}"/><stop offset="1" stop-color="${a}"/></linearGradient></defs>
      <path class="fl-llama-ext" d="M24 2 C30 14 42 20 42 36 C42 49 34 58 24 58 C14 58 6 49 6 36 C6 27 11 22 14 15 C15 22 18 25 21 25 C19 16 21 8 24 2 Z" fill="url(#${id})"/>
      <path class="fl-llama-int" d="M24 26 C28 33 33 37 33 45 C33 51 29 55 24 55 C19 55 15 51 15 45 C15 40 18 37 20 33 C21 37 23 38 24 38 C23 34 23 30 24 26 Z" fill="#fff" opacity="${t ? .55 : .2}"/>
    </svg>`;
  }

  envolver('renderStreakCard', null, () => {
    const caja = document.querySelector('#streak-card-widget .sc-card-fire');
    if (!caja) return;
    const racha = S.streak || 0;
    const t = LLAMAS.find(l => racha >= l.desde);
    caja.innerHTML = llamaSVG(racha, 'flLl' + racha);
    caja.className = 'sc-card-fire fl-llama' + (t ? '' : ' apagada');
    caja.style.setProperty('--esc', t ? t.esc : 0.8);

    // Qué color tiene y cuál viene después: motiva a no romperla
    const sub = document.querySelector('#streak-card-widget .sc-card-sublabel');
    if (sub && !sub.parentNode.querySelector('.fl-llama-nivel')) {
      const sig = [...LLAMAS].reverse().find(l => l.desde > racha);
      const d = document.createElement('div');
      d.className = 'fl-llama-nivel';
      d.textContent = t
        ? `Llama ${t.nombre.toLowerCase()}` + (sig ? ` · ${sig.nombre.toLowerCase()} a los ${sig.desde} días` : ' · la máxima')
        : 'Haz una lección hoy para encenderla';
      sub.parentNode.appendChild(d);
    }

    // Se enciende con animación la primera vez que la ves cada día
    if (racha > 0 && !reducir) {
      let visto = null;
      try { visto = localStorage.getItem('fl_llama_dia'); } catch (e) {}
      if (visto !== hoy()) {
        caja.classList.add('encendiendo');
        try { localStorage.setItem('fl_llama_dia', hoy()); } catch (e) {}
        setTimeout(() => soplo(0.4, 0.05, 300, 1400), 150);   // "fuuum" al prender
      }
    }
  });

  /* ── 5. MI DINERO REAL ANIMADO ──────────────────────────────────── */
  function numDe(txt) { return parseFloat(String(txt || '').replace(/[^\d,-]/g, '').replace(/\./g, '').replace(',', '.')) || 0; }

  function contar(el, hasta, formato, dur) {
    if (!el) return;
    if (reducir) { el.textContent = formato(hasta); return; }
    const t0 = performance.now(), d = dur || 900;
    const tok = (el._flTok = (el._flTok || 0) + 1);
    const paso = (now) => {
      if (el._flTok !== tok) return;
      const p = Math.min(1, (now - t0) / d), e = 1 - Math.pow(1 - p, 3);
      el.textContent = formato(hasta * e);
      if (p < 1) requestAnimationFrame(paso);
    };
    el.textContent = formato(0);
    requestAnimationFrame(paso);
  }

  function graficaAhorro() {
    const card = document.getElementById('rm-history-card');
    const h = (S._realMoneyHistory || []).slice(-12);
    if (!card) return;
    let caja = document.getElementById('fl-rm-grafica');
    if (h.length < 2) { if (caja) caja.remove(); return; }
    if (!caja) {
      caja = document.createElement('div');
      caja.id = 'fl-rm-grafica';
      caja.className = 'fl-rm-grafica';
      const barras = document.getElementById('rm-history-bars');
      barras ? card.insertBefore(caja, barras) : card.appendChild(caja);
    }
    const W = 320, H = 90, P = 10;
    const vals = h.map(x => x.savings || 0);
    const max = Math.max(...vals, 1), min = Math.min(...vals, 0);
    const x = i => P + i * (W - 2 * P) / (vals.length - 1);
    const y = v => H - P - (v - min) / ((max - min) || 1) * (H - 2 * P);
    let d = `M${x(0)},${y(vals[0])}`;
    for (let i = 1; i < vals.length; i++) {
      const cx = (x(i - 1) + x(i)) / 2;
      d += ` C${cx},${y(vals[i - 1])} ${cx},${y(vals[i])} ${x(i)},${y(vals[i])}`;
    }
    const area = `${d} L${x(vals.length - 1)},${H - P} L${x(0)},${H - P} Z`;
    caja.innerHTML = `<div class="fl-rm-grafica-t">Ahorro de cada mes</div>
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="flRmG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#00e5a0" stop-opacity=".3"/><stop offset="1" stop-color="#00e5a0" stop-opacity="0"/></linearGradient></defs>
        <path d="${area}" fill="url(#flRmG)" class="fl-dib-area"/>
        <path d="${d}" fill="none" stroke="#00e5a0" stroke-width="2.5" stroke-linecap="round" class="fl-dib-linea"/>
        <circle cx="${x(vals.length - 1)}" cy="${y(vals[vals.length - 1])}" r="4" fill="#00e5a0" class="fl-dib-punto"/>
      </svg>`;
    animarTrazo(caja);
  }

  // Dibuja las líneas de una gráfica de izquierda a derecha
  function animarTrazo(raiz) {
    if (reducir || !raiz) return;
    raiz.querySelectorAll('path[fill="none"]').forEach((p) => {
      if (!p.getTotalLength) return;
      const L = p.getTotalLength();
      p.style.transition = 'none';
      p.style.strokeDasharray = L;
      p.style.strokeDashoffset = L;
      void p.getBoundingClientRect();
      p.style.transition = 'stroke-dashoffset 1.1s cubic-bezier(.4,0,.2,1)';
      p.style.strokeDashoffset = 0;
    });
    raiz.querySelectorAll('svg').forEach(s => { s.classList.remove('fl-dib'); void s.getBoundingClientRect(); s.classList.add('fl-dib'); });
  }

  envolver('_rmLoad', null, () => {
    // Número grande y total, contando desde cero
    const val = document.getElementById('rm-savings-val');
    if (val) contar(val, numDe(val.textContent), v => '€' + Math.round(v).toLocaleString('es'), 1000);
    const tot = document.getElementById('rm-total-val');
    if (tot) contar(tot, numDe(tot.textContent), v => '€' + Math.round(v).toLocaleString('es'), 1100);
    if (reducir) { graficaAhorro(); return; }
    // Anillo: vuelve a cero y se llena
    const ring = document.getElementById('rm-rate-ring');
    if (ring) {
      const fin = ring.style.strokeDashoffset || ring.getAttribute('stroke-dashoffset');
      const tr = ring.style.transition;
      ring.style.transition = 'none'; ring.style.strokeDashoffset = '314';
      void ring.getBoundingClientRect();
      ring.style.transition = tr || 'stroke-dashoffset .9s cubic-bezier(.4,0,.2,1)';
      requestAnimationFrame(() => { ring.style.strokeDashoffset = fin; });
    }
    // Barras del historial: crecen una detrás de otra
    document.querySelectorAll('#rm-history-bars div[style*="background:#00e5a0"]').forEach((b, i) => {
      const w = b.style.width;
      b.style.transition = 'none'; b.style.width = '0';
      void b.offsetWidth;
      b.style.transition = `width .7s cubic-bezier(.4,0,.2,1) ${i * 90}ms`;
      b.style.width = w;
    });
    graficaAhorro();
  });
  envolver('_rmSaveMonth', null, graficaAhorro);
  // Gráfica de patrimonio real (ventana de patrimonio)
  envolver('_f25_renderHistoryChart', null, () => animarTrazo(document.getElementById('rpt-history-card')));
  envolver('F25_renderSummary', null, () => {
    const el = document.getElementById('rpt-sn-amount');
    if (el && S.realPatrimony != null) contar(el, S.realPatrimony, v => (v < 0 ? '-€' : '€') + Math.abs(Math.round(v)).toLocaleString('es-ES'), 900);
    document.querySelectorAll('#rpt-breakdown .rpt-bd-bar, #rpt-health-card .rpt-hc-bar-fill').forEach((b, i) => {
      if (reducir) return;
      const w = b.style.width;
      b.style.transition = 'none'; b.style.width = '0'; void b.offsetWidth;
      b.style.transition = `width .7s cubic-bezier(.4,0,.2,1) ${i * 60}ms`;
      b.style.width = w;
    });
  });

  /* ── 6. RAMA COMPLETADA: CERTIFICADO A SU TIEMPO Y CON HUCHI ────── */
  // El certificado de rama ya existía (CERT_openBranch, app-extras2B.js, con
  // descarga en imagen). Lo que fallaba: se abría a los 3,5 s del final del
  // módulo, encima de la pantalla de nivel y de la celebración. Ahora espera
  // a que se cierren, sale con Huchi de fiesta y se puede volver a ver desde
  // el camino de módulos.
  function esperarCelebraciones(hecho) {
    // Espera a que salga y se cierre la celebración del módulo (y la de nivel,
    // si toca). Si en 6 s no ha salido ninguna, sigue igualmente.
    let intentos = 0, vista = false;
    const t = setInterval(() => {
      intentos++;
      const abierto = document.querySelector('#m-cel.open, #level-up-overlay, .modal-bg.open');
      if (abierto) vista = true;
      if ((!abierto && (vista || intentos > 15)) || intentos > 900) { clearInterval(t); hecho(); }
    }, 400);
  }

  function abrirCertificado(rama, celebrar) {
    if (typeof CERT_openBranch !== 'function') return;
    CERT_openBranch(rama);
    const modal = document.getElementById('cert-branch-modal');
    const inner = modal && modal.querySelector('.certb-inner');
    if (inner && celebrar && typeof FL_mascota === 'function') {
      const h = document.createElement('div');
      h.className = 'fl-rama-huchi';
      h.innerHTML = FL_mascota('feliz', 96);
      inner.insertBefore(h, inner.firstChild);
    }
    if (celebrar) {
      if (typeof SFX !== 'undefined' && SFX.levelUp) SFX.levelUp();
      if (typeof confetti === 'function' && !reducir) { confetti(); setTimeout(confetti, 700); }
    }
  }

  if (typeof CERT_checkBranch === 'function') {
    // Misma comprobación que la original (S.branchCerts evita repetirlo),
    // solo cambia cuándo se abre.
    window.CERT_checkBranch = function (modId) {
      try {
        const rama = F28_BRANCHES.find(b => b.mods.includes(modId));
        if (!rama || (S.branchCerts || []).includes(rama.id)) return;
        const hechos = new Set(S.completedMods || []);
        if (!rama.mods.every(id => hechos.has(id))) return;
        if (!S.branchCerts) S.branchCerts = [];
        S.branchCerts.push(rama.id);
        saveState();
        if (typeof FL_track === 'function') FL_track('rama_completada');
        esperarCelebraciones(() => abrirCertificado(rama, true));
      } catch (e) { console.warn('CERT_checkBranch', e); }
    };
  }

  window.FL_verCertificadoRama = (id) => {
    const rama = (typeof F28_BRANCHES !== 'undefined') ? F28_BRANCHES.find(b => b.id === id) : null;
    if (rama) abrirCertificado(rama, false);
  };
  /* ── 7. HUCHI REACCIONA A LOS ACIERTOS SEGUIDOS ─────────────────── */
  // También apunta los aciertos de cada día para el resumen semanal.
  const HITOS_COMBO = { 3: '¡3 seguidas!', 5: '¡5 seguidas! Vas lanzado', 7: '¡7! Esto ya es nivel experto', 10: '¡10 seguidas! Imparable' };
  function huchiDice(cara, texto) {
    if (typeof FL_mascota !== 'function') return;
    document.getElementById('fl-huchi-pop')?.remove();
    const d = document.createElement('div');
    d.id = 'fl-huchi-pop';
    d.className = 'fl-huchi-pop';
    d.innerHTML = FL_mascota(cara, 64) + '<div class="fl-huchi-pop-txt"></div>';
    d.querySelector('.fl-huchi-pop-txt').textContent = texto;
    document.body.appendChild(d);
    setTimeout(() => d.classList.add('sale'), 1900);
    setTimeout(() => d.remove(), 2400);
  }
  if (typeof window._comboHit === 'function') {
    const _hit = window._comboHit;
    window._comboHit = function (correcto) {
      const antes = (typeof _COMBO !== 'undefined') ? _COMBO.count : 0;
      const r = _hit.apply(this, arguments);
      try {
        if (correcto) {
          if (!S._aciertosDia) S._aciertosDia = {};
          const k = hoy();
          S._aciertosDia[k] = (S._aciertosDia[k] || 0) + 1;
        }
        const n = (typeof _COMBO !== 'undefined') ? _COMBO.count : 0;
        if (correcto && (HITOS_COMBO[n] || (n > 10 && n % 5 === 0))) huchiDice('feliz', HITOS_COMBO[n] || `¡${n} seguidas!`);
        if (correcto && n === 5 && typeof FL_misionEv === 'function') FL_misionEv('combo5');
        else if (!correcto && antes >= 3) huchiDice('triste', `Se cortó la racha de ${antes}. ¡A por otra!`);
      } catch (e) {}
      return r;
    };
  }

  /* ── 8. VIBRACIÓN ───────────────────────────────────────────────── */
  // Acompaña a los sonidos en los móviles que la tienen (Android; iPhone no
  // deja). Con "silencio total" tampoco vibra.
  // La app ya tenía HAPTIC (app-tools.js) en algunos sitios, a menudo justo
  // después de un sonido: las dos vías pasan por vibrar(), que ignora una
  // vibración si otra empezó hace menos de 300 ms, para no vibrar dos veces.
  const VIBRA = { correct: 18, wrong: [40, 50, 40], levelUp: [30, 40, 30, 40, 90], achievement: [20, 30, 60], coins: [10, 30, 10, 30, 10], moduleComplete: [25, 40, 50] };
  let _ultVib = 0;
  function vibrar(patron) {
    if (callado() || !navigator.vibrate) return;
    const ahora = Date.now();
    if (ahora - _ultVib < 300) return;
    _ultVib = ahora;
    try { navigator.vibrate(patron); } catch (e) {}
  }
  if (typeof SFX !== 'undefined' && navigator.vibrate) {
    Object.keys(VIBRA).forEach((k) => {
      const orig = SFX[k];
      if (typeof orig !== 'function') return;
      SFX[k] = function () {
        const r = orig.apply(this, arguments);
        vibrar(VIBRA[k]);
        return r;
      };
    });
  }
  if (typeof HAPTIC !== 'undefined') {
    const H = { light: 30, medium: 60, heavy: 120, success: [30, 50, 80], error: [80, 30, 80], levelUp: [50, 30, 50, 30, 150] };
    Object.keys(H).forEach((k) => { HAPTIC[k] = () => vibrar(H[k]); });
  }

  /* ── 9. TU SEMANA EN FINLEARN (resumen animado) ─────────────────── */
  // Sustituye la ventana de F48 (app-extras.js), que tenía un fallo de base:
  // al empezar semana comparaba el final de la semana pasada con el momento
  // actual (casi iguales), así que siempre salía +0 XP. Además solo aparecía
  // si abrías la app un lunes. Ahora: la primera vez que entras en la semana
  // nueva, con datos con fecha (módulos, días, minutos, aciertos, patrimonio).
  const fechaLocal = (d) => d.toLocaleDateString('sv');            // AAAA-MM-DD local
  function lunesDe(d) {
    const x = new Date(d); x.setHours(0, 0, 0, 0);
    x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
    return x;
  }
  // Minutos por día: el contador de app-trato.js solo guarda el de hoy
  function guardarMinutos() {
    if (!S._minHoy || !S._minHoy.d) return;
    if (!S._minPorDia) S._minPorDia = {};
    S._minPorDia[S._minHoy.d] = S._minHoy.s || 0;
    const dias = Object.keys(S._minPorDia).sort();
    while (dias.length > 21) delete S._minPorDia[dias.shift()];
  }
  // Cada 30 s también se guarda el XP de la semana: antes solo al abrir la app, y el XP de la
  // última sesión de la semana no entraba en el resumen
  setInterval(() => { try { guardarMinutos(); if (typeof F48_updateSnapshot === 'function') F48_updateSnapshot(); if (_tratoSegHoyV() >= 300 && typeof FL_marcarEstudio === 'function') FL_marcarEstudio(); } catch (e) {} }, 30000);
  // 5 minutos en lecciones también cuentan como día de estudio para la racha
  function _tratoSegHoyV() { return (S._minHoy && S._minHoy.d === new Date().toLocaleDateString('sv')) ? (S._minHoy.s || 0) : 0; }

  function F48_updateSnapshot() {
    if (!S.userName) return;
    guardarMinutos();
    if (!S._semanas) S._semanas = {};
    const k = fechaLocal(lunesDe(new Date()));
    if (!S._semanas[k]) S._semanas[k] = { xpIni: S.xp || 0 };
    S._semanas[k].xpFin = S.xp || 0;
    const ks = Object.keys(S._semanas).sort();
    while (ks.length > 8) delete S._semanas[ks.shift()];
  }

  function datosSemana(lunes) {
    const ini = lunes.getTime(), fin = ini + 7 * 86400000;
    const enRango = (iso) => { const t = new Date(iso + 'T12:00:00').getTime(); return t >= ini && t < fin; };
    const sem = (S._semanas || {})[fechaLocal(lunes)];
    const mods = Object.values(S._modsCompletadosEn || {}).filter(ts => ts >= ini && ts < fin).length;
    const dias = Object.keys(S.activityLog || {}).filter(enRango).length;
    const seg = Object.entries(S._minPorDia || {}).filter(([d]) => enRango(d)).reduce((a, [, s]) => a + s, 0);
    const aciertos = Object.entries(S._aciertosDia || {}).filter(([d]) => enRango(d)).reduce((a, [, n]) => a + n, 0);
    // Patrimonio real: último dato antes de la semana frente al último dentro
    const h = (S.realPatrimonyHistory || []).slice().sort((a, b) => a.date < b.date ? -1 : 1);
    const finIso = fechaLocal(new Date(fin - 1)), iniIso = fechaLocal(lunes);
    // (si no hay ninguno anterior, el primero de la semana)
    const pDespues = h.filter(p => p.date <= finIso).pop();
    const pAntes = h.filter(p => p.date < iniIso).pop() || h.find(p => p.date >= iniIso && p.date <= finIso);
    const patr = (pAntes && pDespues && pDespues !== pAntes) ? pDespues.value - pAntes.value : null;
    return {
      ini: lunes, fin: new Date(fin - 86400000),
      xp: sem && sem.xpFin != null ? Math.max(0, sem.xpFin - sem.xpIni) : null,
      mods, dias, min: Math.round(seg / 60), aciertos, patr, racha: S.streak || 0,
    };
  }

  function F48_checkShow() {
    if (!S.userName) return;
    F48_updateSnapshot();
    const lunesAct = lunesDe(new Date());
    const k = fechaLocal(lunesAct);
    if (S.weeklyReviewSeen === k) return;
    const prev = new Date(lunesAct); prev.setDate(prev.getDate() - 7);
    const D = datosSemana(prev);
    if (!(D.mods || D.dias || D.aciertos || D.xp)) return;   // semana sin nada que contar
    S.weeklyReviewSeen = k;
    saveState();
    setTimeout(() => esperarCelebraciones(() => mostrarSemana(D)), 3500);
  }

  function mostrarSemana(D) {
    document.getElementById('fl-semana')?.remove();
    const f = (d) => d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
    const masc = (c, t) => (typeof FL_mascota === 'function' ? FL_mascota(c, t) : '');
    const t = LLAMAS.find(l => D.racha >= l.desde);
    const slides = [];
    slides.push({ fondo: 'a', html: `${masc('feliz', 120)}<div class="fls-mini">${f(D.ini)} – ${f(D.fin)}</div><div class="fls-titulo">Tu semana en FinLearn</div><div class="fls-sub">Vamos a ver qué tal te ha ido</div>` });
    if (D.xp) slides.push({ fondo: 'b', html: `<div class="fls-mini">Has ganado</div><div class="fls-num" data-n="${D.xp}" data-pre="+" data-suf=" XP">0</div><div class="fls-sub">${D.dias ? `en ${D.dias} ${D.dias === 1 ? 'día' : 'días'} con lección` : 'esta semana'}</div>` });
    if (D.mods || D.min || D.aciertos) slides.push({ fondo: 'c', html: `<div class="fls-mini">Has aprendido</div>
      ${D.mods ? `<div class="fls-num" data-n="${D.mods}" data-suf="${D.mods === 1 ? ' módulo' : ' módulos'}">0</div>` : ''}
      <div class="fls-filas">${D.min ? `<div>⏱️ <b>${D.min}</b> minutos de lección</div>` : ''}${D.aciertos ? `<div>✅ <b>${D.aciertos}</b> respuestas correctas</div>` : ''}</div>` });
    if (D.racha > 0) slides.push({ fondo: 'd', html: `<div class="fl-llama fls-llama" style="--esc:1.8">${llamaSVG(D.racha, 'flsLl')}</div><div class="fls-num" data-n="${D.racha}" data-suf="${D.racha === 1 ? ' día' : ' días'}">0</div><div class="fls-sub">de racha${t ? ` · llama ${t.nombre.toLowerCase()}` : ''}</div>` });
    if (D.patr !== null) slides.push({ fondo: D.patr >= 0 ? 'b' : 'e', html: `<div class="fls-mini">Tu patrimonio real</div><div class="fls-num" data-n="${Math.abs(Math.round(D.patr))}" data-pre="${D.patr >= 0 ? '+' : '−'}" data-suf=" €">0</div><div class="fls-sub">${D.patr >= 0 ? '¡Ha crecido! Eso es lo que de verdad cuenta.' : 'Ha bajado esta semana. Lo importante es la tendencia.'}</div>` });
    const resumen = [D.xp ? `⚡ +${D.xp} XP` : '', D.mods ? `📚 ${D.mods} módulos` : '', D.min ? `⏱️ ${D.min} min` : '', D.racha ? `🔥 ${D.racha} días` : ''].filter(Boolean);
    slides.push({ fondo: 'a', fin: true, html: `${masc('feliz', 90)}<div class="fls-titulo">¡A por otra semana!</div><div class="fls-chips">${resumen.map(r => `<span>${r}</span>`).join('')}</div>
      <button class="btn btn-primary btn-block" id="fls-compartir">📤 Compartir mi semana</button><button class="fls-cerrar-txt" id="fls-cerrar2">Cerrar</button>` });

    const div = document.createElement('div');
    div.id = 'fl-semana';
    div.className = 'fls';
    div.innerHTML = `<div class="fls-barras">${slides.map(() => '<span><i></i></span>').join('')}</div>
      <button class="fls-x" aria-label="Cerrar">✕</button>
      ${slides.map((s, i) => `<div class="fls-slide fls-f${s.fondo}" data-i="${i}">${s.html}</div>`).join('')}`;
    document.body.appendChild(div);

    let i = -1, timer = null;
    const cerrar = () => { clearTimeout(timer); div.classList.add('cierra'); setTimeout(() => div.remove(), 300); };
    const ir = (n) => {
      if (!div.isConnected) { clearTimeout(timer); return; }
      if (n < 0) n = 0;
      if (n >= slides.length) { cerrar(); return; }
      i = n;
      div.querySelectorAll('.fls-slide').forEach((s, j) => s.classList.toggle('activa', j === i));
      div.querySelectorAll('.fls-barras span').forEach((b, j) => {
        b.className = j < i ? 'hecha' : j === i ? 'actual' : '';
        const bi = b.querySelector('i'); bi.style.animation = 'none'; void bi.offsetWidth; bi.style.animation = '';
      });
      div.querySelectorAll('.fls-slide.activa .fls-num').forEach((el) =>
        contar(el, +el.dataset.n, v => (el.dataset.pre || '') + Math.round(v).toLocaleString('es-ES') + (el.dataset.suf || ''), 1100));
      if (typeof SFX !== 'undefined' && SFX.whoosh && i > 0) SFX.whoosh();
      clearTimeout(timer);
      if (!slides[i].fin) timer = setTimeout(() => ir(i + 1), 4500);
    };
    div.addEventListener('click', (e) => {
      if (e.target.closest('.fls-x, #fls-cerrar2')) { cerrar(); return; }
      if (e.target.closest('#fls-compartir')) {
        const txt = `Mi semana en FinLearn:\n${resumen.join('\n')}\n¿Y la tuya? ${location.origin}/`;
        if (navigator.share) navigator.share({ title: 'Mi semana en FinLearn', text: txt }).catch(() => {});
        else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => typeof toast === 'function' && toast('📋 Copiado', 'Comparte tu semana', 't-success')).catch(() => {});
        return;
      }
      if (e.target.closest('button')) return;
      ir(e.clientX < window.innerWidth / 3 ? i - 1 : i + 1);
    });
    ir(0);
    if (typeof FL_track === 'function') FL_track('semana_vista');
  }

  window.F48_updateSnapshot = F48_updateSnapshot;
  window.F48_checkShow = F48_checkShow;
  // Para verla a mano (y para probarla): la semana pasada o la actual
  window.FL_verSemana = (actual) => {
    const l = lunesDe(new Date());
    if (!actual) l.setDate(l.getDate() - 7);
    mostrarSemana(datosSemana(l));
  };

  /* ── 10. AVATARES QUE SE DESBLOQUEAN CON EL NIVEL ───────────────── */
  // La ventana decía «Tu avatar evoluciona con tu nivel. Desbloquea más al
  // avanzar», pero los 8 estaban libres desde el principio. Ahora es verdad
  // (decisión de Pablo, 1-nov-2026). Quien ya tenga uno bloqueado lo conserva.
  const NIVEL_AV = { novato: 1, estratega: 1, visionario: 1, cristal: 5, llama: 10, cohete: 15, rayo: 20, dragon: 30 };
  const NOMBRE_AV = { novato: 'Novato', estratega: 'Estratega', visionario: 'Visionario', cristal: 'Cristal', llama: 'Llama', cohete: 'Cohete', rayo: 'Rayo', dragon: 'Dragón' };
  function nivelActual() {
    const t = (typeof LEVEL_XP_THRESHOLDS !== 'undefined') ? LEVEL_XP_THRESHOLDS : [];
    let l = 1; for (let i = 0; i < t.length; i++) if ((S.xp || 0) >= t[i]) l = i + 1;
    return l;
  }
  const spriteDeEmoji = (em) => ({ '🌱': 'novato', '🦊': 'estratega', '🦅': 'visionario', '💎': 'cristal', '🔥': 'llama', '🚀': 'cohete', '🐉': 'dragon', '⚡': 'rayo' })[em];
  const bloqueado = (sp) => nivelActual() < (NIVEL_AV[sp] || 1) && spriteDeEmoji(S.avatar) !== sp;

  function marcarAvatares() {
    document.querySelectorAll('.av-opt').forEach((o) => {
      const sp = o.querySelector('img[data-sprite]')?.getAttribute('data-sprite');
      if (!sp) return;
      const b = bloqueado(sp);
      o.classList.toggle('av-bloq', b);
      let et = o.querySelector('.av-req');
      if (b && !et) { et = document.createElement('span'); et.className = 'av-req'; o.appendChild(et); }
      if (et) { et.textContent = b ? '🔒 Nivel ' + NIVEL_AV[sp] : ''; et.style.display = b ? '' : 'none'; }
    });
  }
  ['pickAvatar', 'pickAvatar2'].forEach((fn) => {
    const orig = window[fn];
    if (typeof orig !== 'function') return;
    window[fn] = function (emoji, name) {
      const sp = spriteDeEmoji(emoji);
      if (sp && bloqueado(sp)) {
        if (typeof toast === 'function') toast('🔒 ' + NOMBRE_AV[sp], 'Se desbloquea al llegar al nivel ' + NIVEL_AV[sp] + '. ¡Sigue aprendiendo!', 't-warn');
        if (typeof SFX !== 'undefined' && SFX.wrong) SFX.wrong();
        return;
      }
      return orig.apply(this, arguments);
    };
  });
  envolver('openModal', null, (ctx, args) => { if (args[0] === 'm-avatar') marcarAvatares(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', marcarAvatares); else marcarAvatares();
  const txtAv = document.querySelector('#m-avatar .modal > div[style*="margin-bottom:16px"]');
  if (txtAv) txtAv.textContent = 'Desbloqueas avatares nuevos al subir de nivel: Cristal (5), Llama (10), Cohete (15), Rayo (20) y Dragón (30).';

  // Aviso cuando se desbloquea uno nuevo
  function revisarDesbloqueos() {
    if (typeof S === 'undefined' || !S.userName) return;
    const n = nivelActual();
    if (!Array.isArray(S._avVistos)) { S._avVistos = Object.keys(NIVEL_AV).filter(k => NIVEL_AV[k] <= n); return; }
    Object.keys(NIVEL_AV).filter(k => NIVEL_AV[k] <= n && !S._avVistos.includes(k)).forEach((k) => {
      S._avVistos.push(k);
      if (typeof saveState === 'function') saveState();
      setTimeout(() => {
        if (typeof toast === 'function') toast('🎉 Nuevo avatar: ' + NOMBRE_AV[k], 'Ya puedes elegirlo en tu perfil', 't-success');
        if (typeof SFX !== 'undefined' && SFX.achievement) SFX.achievement();
      }, 1500);
    });
    marcarAvatares();
  }
  setInterval(() => { try { revisarDesbloqueos(); } catch (e) {} }, 6000);

  /* ── 11. BOTÓN DE CUENTA QUE SE ENTIENDE ────────────────────────── */
  // Era un 👤 fijo: no decía si habías entrado ni para qué servía.
  function pintarCuenta() {
    const btn = document.getElementById('nav-account-btn');
    if (!btn) return;
    const u = (typeof getSBUser === 'function') ? getSBUser() : null;
    const estado = u ? 'in:' + (u.email || '') : 'out:' + ((S.xp || 0) > 0 ? 1 : 0);
    if (btn.dataset.estado === estado) return;
    btn.dataset.estado = estado;
    if (u) {
      const ini = ((u.email || '?').trim()[0] || '?').toUpperCase();
      btn.className = 'nav-cuenta dentro';
      btn.title = 'Tu cuenta: progreso guardado en la nube';
      btn.innerHTML = '<span class="nav-cuenta-ini"></span><span class="nav-cuenta-ok">✓</span>';
      btn.querySelector('.nav-cuenta-ini').textContent = ini;
    } else {
      btn.className = 'nav-cuenta fuera' + ((S.xp || 0) > 0 ? ' llama-atencion' : '');
      btn.title = 'Crea una cuenta gratis para guardar tu progreso';
      btn.innerHTML = '<span class="nav-cuenta-ico">☁️</span><span class="nav-cuenta-txt">Guardar</span>';
    }
    btn.removeAttribute('style');
  }
  setInterval(() => { try { pintarCuenta(); } catch (e) {} }, 2500);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', pintarCuenta); else pintarCuenta();

  /* ── 12. MI DINERO REAL, MEJOR ORDENADO ─────────────────────────── */
  // Pablo (1-nov-2026): «debe ser mucho más atractiva y mejor estructurada».
  // Antes lo principal (apuntar el mes) estaba al final y cerrado, el desglose
  // de gastos repetía la regla 50/30/20 y no había enlace a tu patrimonio
  // real. Se reordena sin tocar los cálculos de app-ui2B.js.
  const CAT_RM = [
    { k: 'home', n: 'Vivienda', c: '#f87171', i: '🏠' },
    { k: 'food', n: 'Comida', c: '#fbbf24', i: '🛒' },
    { k: 'transport', n: 'Transporte', c: '#60a5fa', i: '🚗' },
    { k: 'fun', n: 'Ocio', c: '#c084fc', i: '🎉' },
    { k: 'other', n: 'Otros', c: '#94a3b8', i: '📦' },
  ];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const eurRM = (n) => Math.round(n).toLocaleString('es-ES') + ' €';
  const valRM = (id) => parseFloat((document.getElementById(id) || {}).value) || 0;

  function abrirEditorRM() {
    const body = document.getElementById('rm-edit-body');
    if (!body) return;
    body.style.maxHeight = '1400px';   // antes 600px: el formulario no cabía entero
    const ar = document.getElementById('rm-edit-arrow');
    if (ar) ar.style.transform = 'rotate(180deg)';
    setTimeout(() => body.scrollIntoView({ behavior: reducir ? 'auto' : 'smooth', block: 'start' }), 150);
  }
  window.FL_rmApuntar = abrirEditorRM;

  function ordenarRM() {
    const cuerpo = document.querySelector('#s-realmoney .sc-body');
    if (!cuerpo) return;
    const hero = [...cuerpo.children].find(e => !e.id && e.querySelector('#rm-savings-val'));
    const editor = document.getElementById('rm-edit-toggle')?.parentElement;
    const h = S._realMoneyHistory || [];
    const mesAct = new Date().toISOString().slice(0, 7);
    const ultimo = h[h.length - 1];
    const hechoEsteMes = !!(ultimo && ultimo.month === mesAct);
    const nombreMes = MESES[new Date().getMonth()];

    // 1. Cabecera con Huchi
    let cab = document.getElementById('fl-rm-cab');
    if (!cab) { cab = document.createElement('div'); cab.id = 'fl-rm-cab'; cab.className = 'fl-rm-cab'; cuerpo.insertBefore(cab, cuerpo.firstChild); }
    const ahorro = ultimo ? ultimo.savings : 0;
    const cara = !ultimo ? 'normal' : hechoEsteMes ? (ahorro > 0 ? 'feliz' : 'triste') : 'pensando';
    const msg = !ultimo
      ? 'Apunta lo que ganas y lo que gastas este mes y te digo cómo vas. Son 2 minutos.'
      : hechoEsteMes
        ? (ahorro > 0 ? 'En ' + nombreMes + ' llevas ' + eurRM(ahorro) + ' ahorrados. ¡Así se hace!' : 'Este mes no te ha sobrado nada. Mira abajo a dónde se va el dinero.')
        : 'Aún no has apuntado ' + nombreMes + '. ¿Lo hacemos ahora?';
    if (cab.dataset.firma !== cara + msg) {
      cab.dataset.firma = cara + msg;
      cab.innerHTML = (typeof FL_mascota === 'function' ? FL_mascota(cara, 64) : '') +
        '<div class="fl-rm-cab-txt"><div class="fl-rm-cab-mes">' + nombreMes.charAt(0).toUpperCase() + nombreMes.slice(1) + ' ' + new Date().getFullYear() + '</div><div class="fl-rm-cab-msg"></div>' +
        (hechoEsteMes ? '' : '<button class="btn btn-primary btn-sm fl-rm-cab-btn" onclick="FL_rmApuntar()">✏️ Apuntar ' + nombreMes + '</button>') + '</div>';
      cab.querySelector('.fl-rm-cab-msg').textContent = msg;
    }

    // 1b. Atajo a la nómina con IA (app-nomina.js)
    if (typeof FL_abrirNomina === 'function' && !document.getElementById('fl-rm-nomina')) {
      const nb = document.createElement('button');
      nb.id = 'fl-rm-nomina'; nb.className = 'fl-rm-patr fl-rm-nomina';
      nb.innerHTML = '<span class="fl-rm-patr-i">📄</span><span class="fl-rm-patr-t"><b>Analiza tu nómina con IA</b><small>Súbela y te explico qué cobras, qué te quitan y si te retienen bien</small></span><span class="fl-rm-patr-f">›</span>';
      nb.onclick = () => FL_abrirNomina();
      cab.after(nb);
    }

    // 2. El formulario, justo debajo del número grande
    if (editor && hero && hero.nextElementSibling !== editor) hero.after(editor);
    if (editor) editor.classList.add('fl-rm-editor');

    // 3. A dónde va cada euro (sustituye al desglose repetido)
    const inc = valRM('rm-income');
    const gastos = CAT_RM.map(c => ({ ...c, v: valRM('rm-exp-' + c.k) })).filter(c => c.v > 0);
    const totalG = gastos.reduce((a, c) => a + c.v, 0);
    const libre = Math.max(0, inc - totalG);
    let flujo = document.getElementById('fl-rm-flujo');
    if (!flujo) { flujo = document.createElement('div'); flujo.id = 'fl-rm-flujo'; flujo.className = 'fl-rm-flujo'; }
    const tras = editor || hero;
    if (tras && tras.nextElementSibling !== flujo) tras.after(flujo);
    if (inc > 0) {
      const partes = gastos.concat(libre > 0 ? [{ n: 'Ahorro', c: '#00e5a0', i: '💰', v: libre }] : []);
      const base = Math.max(inc, totalG);
      flujo.style.display = '';
      flujo.innerHTML = '<div class="fl-rm-tit">💶 A dónde va cada euro</div>' +
        '<div class="fl-rm-barra">' + partes.map((p, i) => '<span style="width:' + (p.v / base * 100) + '%;background:' + p.c + ';animation-delay:' + (i * 80) + 'ms"></span>').join('') + '</div>' +
        '<div class="fl-rm-leyenda">' + partes.map(p => '<div><span class="fl-rm-pt" style="background:' + p.c + '"></span>' + p.i + ' ' + p.n + '<b>' + eurRM(p.v) + '</b><em>' + Math.round(p.v / base * 100) + '%</em></div>').join('') + '</div>' +
        (totalG > inc ? '<div class="fl-rm-aviso">⚠️ Gastas ' + eurRM(totalG - inc) + ' más de lo que ingresas.</div>' : '');
    } else flujo.style.display = 'none';
    const desg = document.getElementById('rm-breakdown-card');
    if (desg) desg.style.display = 'none';

    // 4. Comparación con el mes anterior, dentro del historial
    const hist = document.getElementById('rm-history-card'), cmp = document.getElementById('rm-comparison');
    if (hist && cmp && cmp.parentElement !== hist) hist.appendChild(cmp);
    if (cmp) cmp.classList.add('fl-rm-cmp');

    // 5. Enlace a tu patrimonio real
    let pat = document.getElementById('fl-rm-patr');
    if (!pat) {
      pat = document.createElement('button');
      pat.id = 'fl-rm-patr'; pat.className = 'fl-rm-patr';
      pat.onclick = () => { if (typeof F25_open === 'function') F25_open(); };
    }
    const R = (typeof FL_real === 'function') ? FL_real() : {};
    pat.innerHTML = '<span class="fl-rm-patr-i">🏦</span><span class="fl-rm-patr-t"><b>Tu patrimonio real</b><small>' +
      (R.hayPatrimonio ? eurRM(R.patrimonio) + ' · toca para actualizarlo' : 'Lo que tienes menos lo que debes. Apúntalo en 1 minuto') + '</small></span><span class="fl-rm-patr-f">›</span>';
    if (cuerpo.lastElementChild !== pat) cuerpo.appendChild(pat);

    // Si no has apuntado el mes, el formulario se abre solo (una vez por visita)
    if (!hechoEsteMes && !ordenarRM._abierto) {
      ordenarRM._abierto = true;
      const body = document.getElementById('rm-edit-body');
      if (body) body.style.maxHeight = '1400px';
    }
  }
  envolver('_rmLoad', () => { ordenarRM._abierto = false; }, ordenarRM);
  envolver('_rmUpdate', null, ordenarRM);
  envolver('_rmSaveMonth', null, ordenarRM);
  envolver('_rmToggleEdit', null, () => {
    const b = document.getElementById('rm-edit-body');
    if (b && b.style.maxHeight === '600px') b.style.maxHeight = '1400px';
  });

  /* ── 13. HUCHI MÁS PRESENTE ─────────────────────────────────────── */
  // Pablo (1-nov-2026): «que Huchi esté mucho más presente».
  // a) En todos los avisos (toast), con la cara que toca según el tipo.
  const CARA_TOAST = { 't-success': 'feliz', 't-warn': 'pensando', 't-warning': 'pensando', 't-danger': 'triste', 't-error': 'triste' };
  envolver('toast', null, (ctx, args) => {
    if (typeof FL_mascota !== 'function') return;
    const wrap = document.getElementById('toast-wrap');
    const el = wrap && wrap.lastElementChild;
    if (!el || el.classList.contains('con-huchi')) return;
    const cara = CARA_TOAST[args[2] || 't-success'] || 'normal';
    const txt = document.createElement('div');
    txt.className = 'toast-txt';
    while (el.firstChild) txt.appendChild(el.firstChild);
    el.innerHTML = FL_mascota(cara, 34);
    el.appendChild(txt);
    el.classList.add('con-huchi');
  });

  // b) En el inicio: saludo según la hora y lo siguiente que conviene hacer
  function huchiInicio() {
    const home = document.querySelector('#s-home .home-inner');
    if (!home || !S.userName) return;
    let card = document.getElementById('fl-huchi-inicio');
    if (!card) { card = document.createElement('div'); card.id = 'fl-huchi-inicio'; card.className = 'fl-huchi-inicio'; home.insertBefore(card, home.firstChild); }
    const h = new Date().getHours();
    const saludo = h < 6 ? '¿Trasnochando' : h < 14 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches';
    const nombre = String(S.userName).split(' ')[0];
    const hoyISO = new Date().toLocaleDateString('sv');
    const estudioHoy = !!(S.activityLog && S.activityLog[hoyISO]);
    let cara = 'feliz', msg, boton = '', accion = '';
    if (!S.dcaDone) {
      cara = 'pensando'; msg = 'Tienes la pregunta del día esperándote. ¿Te atreves?';
      boton = '🎯 Responder'; accion = "document.getElementById('dca-not-done')?.scrollIntoView({behavior:'smooth',block:'center'})";
    } else if ((S.streak || 0) > 0 && !estudioHoy && h >= 18) {
      cara = 'sorpresa'; msg = 'Tu racha de ' + S.streak + ' días está en juego. Una lección corta y la salvas.';
      boton = '🔥 Salvar la racha'; accion = "goTo('guides');APRENDE_tab&&APRENDE_tab('mods')";
    } else if (!estudioHoy) {
      cara = 'normal'; msg = 'Hoy aún no has hecho ninguna lección. Con 5 minutos basta.';
      boton = '📚 Ir al camino'; accion = "goTo('guides');APRENDE_tab&&APRENDE_tab('mods')";
    } else {
      msg = '¡Hoy ya has aprendido algo! Cada día suma, como el interés compuesto.';
    }
    const firma = cara + msg;
    if (card.dataset.firma === firma) return;
    card.dataset.firma = firma;
    card.innerHTML = (typeof FL_mascota === 'function' ? FL_mascota(cara, 56) : '') +
      '<div class="fl-hi-txt"><div class="fl-hi-saludo"></div><div class="fl-hi-msg"></div>' +
      (boton ? '<button class="fl-hi-btn" onclick="' + accion + '">' + boton + '</button>' : '') + '</div>';
    card.querySelector('.fl-hi-saludo').textContent = saludo + (h < 6 ? ', ' + nombre + '?' : ', ' + nombre);
    card.querySelector('.fl-hi-msg').textContent = msg;
  }
  envolver('renderHomeScreen', null, huchiInicio);
  envolver('answerDCA', null, () => setTimeout(huchiInicio, 400));
  setTimeout(() => { try { huchiInicio(); } catch (e) {} }, 1500);
})();
