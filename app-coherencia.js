/* ═══════════════════════════════════════════════════════════════════
   COHERENCIA — Si el usuario ha metido sus datos reales, el inicio
   enseña SUS datos, no los del simulador.

   Antes: metías que ganas 1.026 €/mes y tu patrimonio real, y el inicio
   seguía diciendo 1.800 €/mes y 1.500 € (el sueldo y el dinero de partida
   del simulador), con lo real como una etiqueta pequeña al lado. En una app
   de finanzas, los números del usuario mandan.

   Fuente única de los datos reales: FL_real(). Si no hay datos reales,
   todo se queda como estaba (el simulador).
   Envuelve renderFinancialProfile, _f25_renderHeroBadge,
   renderPatrimonyBreakdown y renderIncomePanel sin tocar sus archivos.
═══════════════════════════════════════════════════════════════════ */

function FL_real() {
  const hist = Array.isArray(S._realMoneyHistory) ? S._realMoneyHistory : [];
  const mes  = hist.length ? hist[hist.length - 1] : null;
  const tienePatr = S.realPatrimony !== null && S.realPatrimony !== undefined;
  const a = S.realAssets || {}, d = S.realDebts || {};
  return {
    hayPatrimonio: tienePatr,
    hayIngresos:   !!(mes && mes.income > 0),
    patrimonio:    tienePatr ? S.realPatrimony : null,
    liquido:       (a.checking || 0),
    invertido:     (a.funds || 0) + (a.stocks || 0) + (a.pension || 0),
    inmuebles:     (a.property || 0),
    otros:         (a.other || 0),
    deudas:        (d.mortgage || 0) + (d.loans || 0) + (d.cards || 0),
    ingresos:      mes ? mes.income : null,
    gastos:        mes ? mes.totalExpenses : null,
    ahorroMes:     mes ? mes.savings : null,
    mesEtiqueta:   mes ? mes.month : null,
  };
}
window.FL_real = FL_real;

(function () {
  const eur = (n) => (n < 0 ? '−' : '') + '€' + Math.abs(Math.round(n)).toLocaleString('es-ES');
  const set = (id, t) => { const e = document.getElementById(id); if (e) e.textContent = t; };

  function _proyeccion(P, mensual, anios) {
    const r = (S.expectedReturn || 7) / 100 / 12, n = anios * 12;
    return P * Math.pow(1 + r, n) + (r > 0 ? mensual * ((Math.pow(1 + r, n) - 1) / r) : mensual * n);
  }

  // ── Tarjeta principal del inicio ──
  function heroReal() {
    const R = FL_real();
    if (!R.hayPatrimonio) return;
    set('fpcard-eyebrow', 'Tu patrimonio real');
    const tot = document.getElementById('fpcard-total');
    if (tot) {
      if (typeof countUp === 'function') countUp('fpcard-total', Math.round(R.patrimonio), 700, '€');
      else tot.textContent = eur(R.patrimonio);
    }
    const badge = document.getElementById('hero-real-badge');
    if (badge) {
      badge.innerHTML = `<span class="hrb-label">Simulador</span><span class="hrb-val" style="color:var(--text2)">${eur(S.patrimony || 0)}</span>`;
      badge.style.display = 'flex';
    }
    set('fpg-savings', eur(R.liquido));
    set('fpg-invested', eur(R.invertido));
    const mensual = Math.max(0, R.ahorroMes || 0);
    set('fpg-10y', eur(_proyeccion(R.patrimonio, mensual, 10)));
    set('fpg-20y', eur(_proyeccion(R.patrimonio, mensual, 20)));
    set('fpg-supuesto', mensual > 0 ? 'Proyección con tu ahorro real de ' + eur(mensual) + '/mes al ' + (S.expectedReturn || 7) + '% anual' : 'Proyección sin aportaciones: apunta tu ahorro en Mi Dinero Real');
    const proj = document.getElementById('fpcard-proj');
    if (proj) {
      proj.innerHTML = mensual > 0
        ? `Si sigues ahorrando <strong>${eur(mensual)}/mes</strong> al ${S.expectedReturn || 7}%, en 20 años tendrías <strong>${eur(_proyeccion(R.patrimonio, mensual, 20))}</strong>.`
        : `Apunta tus ingresos y gastos en <strong>Mi Dinero Real</strong> para ver cuánto tendrías en 10 y 20 años.`;
    }
  }

  // ── Desglose del patrimonio ──
  function desgloseReal() {
    const R = FL_real();
    const el = document.getElementById('patr-breakdown');
    if (!el || !R.hayPatrimonio) return;
    const partes = [
      { l: '🏦 Cuentas',     v: R.liquido,   c: '#00e5a0' },
      { l: '📈 Inversiones', v: R.invertido, c: '#60a5fa' },
      { l: '🏠 Inmuebles',   v: R.inmuebles, c: '#f0b429' },
      { l: '📦 Otros',       v: R.otros,     c: '#c084fc' },
    ].filter(p => p.v > 0);
    const activos = partes.reduce((s, p) => s + p.v, 0);
    el.innerHTML = `
      <div class="pb-bar">${partes.map(p => `<span class="pb-seg" style="width:${activos ? p.v / activos * 100 : 0}%;background:${p.c};"></span>`).join('')}</div>
      <div class="pb-rows">
        ${partes.map(p => `<div class="pb-row"><span class="pb-dot" style="background:${p.c};"></span><span class="pb-label">${p.l}</span><span class="pb-pct">${activos ? Math.round(p.v / activos * 100) : 0}%</span><span class="pb-val">${eur(p.v)}</span></div>`).join('')}
        ${R.deudas > 0 ? `<div class="pb-row pb-debt"><span class="pb-dot" style="background:#ff4b5c;"></span><span class="pb-label">💳 Deudas</span><span class="pb-pct"></span><span class="pb-val">−${eur(R.deudas)}</span></div>` : ''}
      </div>
      <div class="pb-total"><span class="pb-label">Patrimonio neto real</span><span class="pb-val pb-net">${eur(R.patrimonio)}</span></div>`;
  }

  // ── Panel de ingresos ──
  function ingresosReales() {
    const R = FL_real();
    if (!R.hayIngresos) {
      // Sin datos reales, el panel enseñaba el sueldo del simulador (1.800 €)
      // como si fuera el tuyo. Se dice claramente y se invita a poner el real.
      const panel = document.getElementById('income-summary-panel');
      const src = panel && panel.querySelector('.income-panel-source');
      if (src) src.textContent = '🎮 Tu sueldo en el simulador de práctica';
      if (panel && !panel.querySelector('.income-panel-cta')) {
        const cta = document.createElement('button');
        cta.className = 'income-panel-cta';
        cta.textContent = '💰 ¿Y el tuyo de verdad? Apúntalo en Mi Dinero Real →';
        cta.onclick = (e) => { e.stopPropagation(); if (typeof goTo === 'function') goTo('realmoney'); };
        panel.appendChild(cta);
      }
      return;
    }
    const panel = document.getElementById('income-summary-panel');
    if (panel) {
      const amt = panel.querySelector('.income-panel-amount');
      const src = panel.querySelector('.income-panel-source');
      const ico = panel.querySelector('.income-panel-icon');
      if (amt) amt.innerHTML = `${eur(R.ingresos)}<span class="income-panel-period">/mes</span>`;
      if (src) src.textContent = `Tus ingresos reales · ahorras ${eur(Math.max(0, R.ahorroMes || 0))}/mes`;
      if (ico) ico.textContent = '💼';
    }
    const body = document.getElementById('income-modal-body');
    if (body) {
      const sim = typeof calcMonthlySalary === 'function' ? calcMonthlySalary() : (S.lifeSalary || 0);
      body.innerHTML = `
        <div class="income-modal-rows">
          <div class="income-modal-row"><span>💼 Tus ingresos (Mi Dinero Real)</span><strong>${eur(R.ingresos)}/mes</strong></div>
          <div class="income-modal-row"><span>🧾 Tus gastos</span><strong>−${eur(R.gastos || 0)}/mes</strong></div>
          <div class="income-modal-divider"></div>
          <div class="income-modal-row income-modal-total"><span>💰 Ahorras</span><strong>${eur(Math.max(0, R.ahorroMes || 0))}/mes</strong></div>
        </div>
        <p class="income-modal-tip">🎮 En el simulador de práctica tu sueldo es de ${eur(sim)}/mes: es un juego aparte para practicar sin arriesgar tu dinero. Los números de arriba son los tuyos.</p>`;
    }
  }

  function envolver(nombre, despues) {
    const orig = window[nombre];
    if (typeof orig !== 'function') return;
    window[nombre] = function () {
      const r = orig.apply(this, arguments);
      try { despues(); } catch (e) { /* nunca romper el inicio */ }
      return r;
    };
  }
  envolver('renderFinancialProfile', heroReal);
  envolver('_f25_renderHeroBadge', heroReal);
  envolver('renderPatrimonyBreakdown', desgloseReal);
  envolver('renderIncomePanel', ingresosReales);
})();
