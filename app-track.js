/* Medición propia y privada: contadores dentro del estado del usuario (S._ev).
   No sale nada a terceros. Si el usuario tiene cuenta, el estado se sincroniza y
   se pueden agregar con SQL: select key, sum(value::int) from user_state,
   jsonb_each_text(state->'_ev') group by key;
   Cloudflare Web Analytics solo cuenta visitas; esto cuenta lo que se hace dentro. */
(function () {
  function track(name) {
    try {
      if (typeof S === 'undefined') return;
      S._ev = S._ev || {};
      S._ev[name] = (S._ev[name] || 0) + 1;
      if (!S._evFirst) S._evFirst = new Date().toLocaleDateString('sv');
    } catch (e) { /* medir nunca debe romper la app */ }
  }
  window.FL_track = track;

  // Envolver funciones existentes sin tocar sus archivos. Si una no existe, se salta.
  function wrap(fnName, evName) {
    var orig = window[fnName];
    if (typeof orig !== 'function') return;
    window[fnName] = function () {
      track(typeof evName === 'function' ? evName.apply(null, arguments) : evName);
      return orig.apply(this, arguments);
    };
  }
  wrap('startModule', function (id) {
    var branch = (typeof _getModBranch === 'function' && _getModBranch(id)) || {};
    return 'modulo_empezado' + (branch.id === 'casos' ? '_caso' : '');
  });
  wrap('completeModule', 'modulo_completado');
  wrap('upgradeToPremium', 'paywall_visto');
  wrap('SAAS_startPayment', 'pago_iniciado');
  wrap('SAAS_manageSubscription', 'gestionar_suscripcion');
  wrap('SAAS_vote', function (id) { return 'voto_' + id; });
  track('sesion');
})();
