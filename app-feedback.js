/* ══════════════════════════════════════════════════════════════════
   COMENTARIOS — botón "Enviar comentario" (fallos, ideas, otros)
   Envía a /api/feedback. No hace falta cuenta. El correo es opcional.
══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var tipoSel = 'idea';

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function chip(id, txt) {
    var on = id === tipoSel;
    return '<button type="button" data-fbtipo="' + id + '" onclick="FL_feedbackTipo(\'' + id + '\')" style="flex:1;padding:9px 6px;border-radius:10px;font-size:13px;cursor:pointer;border:1px solid ' + (on ? 'var(--accent)' : 'var(--border)') + ';background:' + (on ? 'rgba(0,230,150,.12)' : 'var(--surface)') + ';color:var(--text1);">' + txt + '</button>';
  }

  function FL_feedbackTipo(t) {
    tipoSel = t;
    var w = document.getElementById('fb-tipos');
    if (w) w.innerHTML = chip('fallo', '🐞 Fallo') + chip('idea', '💡 Idea') + chip('otro', '💬 Otro');
  }

  function FL_cerrarFeedback() {
    var m = document.getElementById('m-feedback');
    if (m) m.remove();
  }

  function FL_abrirFeedback() {
    FL_cerrarFeedback();
    tipoSel = 'idea';
    var m = document.createElement('div');
    m.id = 'm-feedback';
    m.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.85);display:flex;align-items:center;justify-content:center;padding:16px;';
    m.innerHTML =
      '<div role="dialog" aria-label="Enviar comentario" style="background:var(--card);border:1px solid var(--border);border-radius:20px;padding:24px 20px;max-width:400px;width:100%;position:relative;max-height:92vh;overflow:auto;">' +
        '<button type="button" aria-label="Cerrar" onclick="FL_cerrarFeedback()" style="position:absolute;top:10px;right:12px;background:transparent;border:none;color:var(--text2);font-size:20px;cursor:pointer;">✕</button>' +
        '<div style="font-family:\'Syne\',sans-serif;font-weight:800;font-size:20px;color:var(--text1);margin-bottom:4px;">Cuéntanos</div>' +
        '<div style="font-size:13px;color:var(--text2);margin-bottom:14px;line-height:1.4;">Un fallo, una idea o lo que quieras. Lo leemos todo.</div>' +
        '<div id="fb-tipos" style="display:flex;gap:8px;margin-bottom:12px;">' + chip('fallo', '🐞 Fallo') + chip('idea', '💡 Idea') + chip('otro', '💬 Otro') + '</div>' +
        '<textarea id="fb-msg" maxlength="1500" rows="5" placeholder="Escribe aquí. Si es un fallo, cuéntanos qué hacías y qué pasó." style="width:100%;padding:12px 14px;border-radius:10px;border:1px solid var(--border);background:var(--surface);color:var(--text1);font-size:14px;box-sizing:border-box;resize:vertical;font-family:inherit;"></textarea>' +
        '<input id="fb-email" type="email" maxlength="200" placeholder="Tu correo (opcional, solo si quieres respuesta)" autocomplete="email" style="width:100%;padding:12px 14px;border-radius:10px;border:1px solid var(--border);background:var(--surface);color:var(--text1);font-size:14px;box-sizing:border-box;margin-top:10px;">' +
        '<input id="fb-web" type="text" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;opacity:0;height:0;width:0;">' +
        '<div id="fb-err" style="display:none;margin-top:10px;font-size:13px;color:#ef4444;"></div>' +
        '<button type="button" id="fb-send" onclick="FL_enviarFeedback()" style="width:100%;margin-top:14px;padding:13px;border-radius:12px;border:none;background:var(--accent);color:#04120c;font-weight:700;font-size:15px;cursor:pointer;">Enviar</button>' +
        '<div style="margin-top:10px;font-size:11px;line-height:1.4;color:var(--text3);">Guardamos tu mensaje (y tu correo si lo pones) solo para mejorar la app y responderte. Más en la <a href="privacy.html" target="_blank" rel="noopener" style="color:var(--text3);">Política de Privacidad</a>.</div>' +
      '</div>';
    m.addEventListener('click', function (e) { if (e.target === m) FL_cerrarFeedback(); });
    document.body.appendChild(m);
    var t = document.getElementById('fb-msg'); if (t) t.focus();
  }

  async function FL_enviarFeedback() {
    var msg = (document.getElementById('fb-msg') || {}).value || '';
    var email = (document.getElementById('fb-email') || {}).value || '';
    var web = (document.getElementById('fb-web') || {}).value || '';
    var err = document.getElementById('fb-err');
    var btn = document.getElementById('fb-send');
    function falla(t) { if (err) { err.textContent = t; err.style.display = 'block'; } if (btn) { btn.disabled = false; btn.textContent = 'Enviar'; } }
    if (err) err.style.display = 'none';
    if (msg.trim().length < 5) return falla('Escribe al menos unas palabras.');
    if (btn) { btn.disabled = true; btn.textContent = 'Enviando…'; }

    var headers = { 'Content-Type': 'application/json' };
    try {
      if (typeof getSB === 'function') {
        var s = await getSB().auth.getSession();
        var tk = s && s.data && s.data.session && s.data.session.access_token;
        if (tk) headers.Authorization = 'Bearer ' + tk;
      }
    } catch (e) { /* sin sesión: se envía como anónimo */ }

    try {
      var r = await fetch(FL_API + '/api/feedback', {
        method: 'POST',
        headers: headers,
        body: JSON.stringify({ tipo: tipoSel, mensaje: msg, email: email, web: web, pantalla: (location.pathname + location.hash).slice(0, 80) }),
      });
      var d = {};
      try { d = await r.json(); } catch (e) { /* sin cuerpo */ }
      if (!r.ok) return falla(d.error || 'No se pudo enviar. Escribe a finlearn@creskio.com.');
      FL_cerrarFeedback();
      if (typeof toast === 'function') toast('¡Gracias! 🙌', 'Tu comentario ha llegado. Lo leeremos.');
    } catch (e) {
      falla('Sin conexión. Inténtalo de nuevo en un momento.');
    }
  }

  window.FL_abrirFeedback = FL_abrirFeedback;
  window.FL_cerrarFeedback = FL_cerrarFeedback;
  window.FL_enviarFeedback = FL_enviarFeedback;
  window.FL_feedbackTipo = FL_feedbackTipo;
})();
