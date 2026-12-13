/* ═══════════════════════════════════════════════════════════════════
   APRENDE — la pestaña de abajo «Aprende» enseña el camino de módulos
   (como Duolingo/Lingote) y, en otra pestaña, las guías de lectura.

   Antes «Aprende» llevaba solo a las 18 guías y los 187 módulos estaban
   en el Inicio, más abajo. Decisión de Pablo, 30-oct-2026.

   La tarjeta de módulos (mapa F28 + lista) se MUEVE del Inicio a aquí al
   cargar: sus funciones (F28_render, renderModules...) buscan por id, así
   que siguen funcionando igual. En el Inicio queda una tarjeta compacta.
═══════════════════════════════════════════════════════════════════ */
(function () {
  let _tab = 'mods';

  function montar() {
    const scr = document.getElementById('s-guides');
    const card = document.querySelector('#s-home .modules-section-card');
    if (!scr || !card || document.getElementById('aprende-mods')) return;

    scr.innerHTML = `
      <div class="aprende-head">
        <div class="aprende-title">📚 Aprende</div>
        <div class="aprende-tabs" role="tablist">
          <button class="aprende-tab active" id="aprende-tab-mods" role="tab" onclick="APRENDE_tab('mods')">Módulos</button>
          <button class="aprende-tab" id="aprende-tab-guias" role="tab" onclick="APRENDE_tab('guias')">Guías</button>
        </div>
      </div>
      <div id="aprende-mods" class="aprende-panel"></div>
      <div id="guides-panel" class="aprende-panel" style="display:none;"></div>`;

    // Hueco en el Inicio: tarjeta compacta en el sitio de la de módulos
    const resumen = document.createElement('div');
    resumen.className = 'card aprende-resumen';
    resumen.id = 'home-aprende-resumen';
    card.parentNode.insertBefore(resumen, card);

    document.getElementById('aprende-mods').appendChild(card);
    pintarResumen();
  }

  function pintarResumen() {
    const el = document.getElementById('home-aprende-resumen');
    if (!el || typeof MODULES === 'undefined') return;
    const total = MODULES.length, hechos = (S.completedMods || []).length;
    const pct = total ? Math.round(hechos / total * 100) : 0;
    el.innerHTML = `
      <div class="aprende-resumen-row">
        <div>
          <div class="aprende-resumen-t">📚 Tus lecciones</div>
          <div class="aprende-resumen-s">${hechos} de ${total} módulos · ${pct}%</div>
        </div>
        <button class="btn btn-primary btn-sm" onclick="goTo('guides');APRENDE_tab('mods')">Ver el camino →</button>
      </div>
      <div class="aprende-resumen-bar"><div style="width:${Math.max(pct, hechos ? 2 : 0)}%"></div></div>`;
  }

  function APRENDE_tab(t) {
    _tab = t === 'guias' ? 'guias' : 'mods';
    const mods = document.getElementById('aprende-mods'), gu = document.getElementById('guides-panel');
    if (!mods || !gu) return;
    mods.style.display = _tab === 'mods' ? '' : 'none';
    gu.style.display   = _tab === 'guias' ? '' : 'none';
    document.getElementById('aprende-tab-mods')?.classList.toggle('active', _tab === 'mods');
    document.getElementById('aprende-tab-guias')?.classList.toggle('active', _tab === 'guias');
    if (_tab === 'guias' && typeof renderGuidesScreen === 'function') renderGuidesScreen();
    if (_tab === 'mods' && typeof switchModView === 'function') {
      // Respeta la vista elegida (mapa o lista): renderModules a secas enseñaba las dos
      switchModView(typeof _modView !== 'undefined' ? _modView : 'map');
    }
    const p = _tab === 'mods' ? mods : gu;
    p.classList.remove('fl-entra'); void p.offsetWidth; p.classList.add('fl-entra');
  }
  window.APRENDE_tab = APRENDE_tab;
  window.APRENDE_resumen = pintarResumen;

  // Al entrar en Aprende, se queda en la última pestaña usada
  const _goTo = window.goTo;
  if (typeof _goTo === 'function') {
    window.goTo = function (screen) {
      const r = _goTo.apply(this, arguments);
      try {
        if (screen === 'guides') APRENDE_tab(_tab);
        if (screen === 'home') pintarResumen();
      } catch (e) {}
      return r;
    };
  }
  // Tras completar un módulo, actualizar el resumen del Inicio
  const _done = window.completeModule;
  if (typeof _done === 'function') {
    window.completeModule = function () {
      const r = _done.apply(this, arguments);
      try { pintarResumen(); } catch (e) {}
      return r;
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montar);
  else montar();
})();
