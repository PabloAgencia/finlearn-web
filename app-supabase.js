// ═══ SUPABASE — Auth + Cloud Sync ═══
const SUPABASE_URL  = 'https://qurxeuqoprcjstipvfcb.supabase.co';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF1cnhldXFvcHJjanN0aXB2ZmNiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU5MjcwMTMsImV4cCI6MjA5MTUwMzAxM30.h1wUJzYM2J_bgezlb9zRa456ezDA81LNcAExp3ILLL8';

// Cliente Supabase (cargado desde CDN en index.html)
let _sb = null;
function getSB() {
  if (!_sb) _sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON);
  return _sb;
}

// Usuario autenticado actual
let _sbUser = null;
function getSBUser() { return _sbUser; }

// ── AUTH ──────────────────────────────────────────────────────────

async function sbSignUp(email, password) {
  const { data, error } = await getSB().auth.signUp({ email, password });
  if (error) throw error;
  return data;
}

async function sbSignIn(email, password) {
  const { data, error } = await getSB().auth.signInWithPassword({ email, password });
  if (error) throw error;
  _sbUser = data.user;
  return data;
}

async function sbSignInGoogle() {
  const { error } = await getSB().auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin }
  });
  if (error) throw error;
}

// Cerrar sesión (auditoría 2-nov, seguridad 5): antes los datos se quedaban en
// el dispositivo. En un móvil compartido, el siguiente que entraba veía el
// progreso del anterior y, al crear su cuenta, se lo llevaba a ella (Elite incluido).
// Ahora: se sube lo pendiente, se cierra la sesión y se borra todo del dispositivo.
async function sbSignOut() {
  if (_sbUser && !_sbBloqueado) {
    if (navigator.onLine === false) {
      if (typeof toast === 'function') toast('📡 Sin conexión', 'Conéctate antes de cerrar sesión para no perder el progreso de hoy.', 't-warn');
      throw new Error('offline');
    }
    try { await sbSaveState(); } catch (e) {}
  }
  try { await getSB().auth.signOut(); } catch (e) {}
  _sbUser = null;
  _sbCloudTs = null;
  try { localStorage.clear(); sessionStorage.clear(); } catch (e) {}
}

// ── CLOUD SYNC ────────────────────────────────────────────────────
// Auditoría 2-nov (seguridad 4). Antes:
//  · al arrancar, la nube pisaba siempre lo del dispositivo, aunque lo del
//    dispositivo fuera más nuevo (por ejemplo, jugado sin conexión);
//  · si la lectura de la nube fallaba por red, se tomaba como "no hay nada en la
//    nube" y se subía el estado local viejo encima del bueno;
//  · dos dispositivos se pisaban: ganaba el último en guardar, entero.
// Ahora:
//  · se sube solo si la nube sigue en la versión que conocemos (updated_at);
//    si otro dispositivo o el servidor escribió entre medias, se fusiona;
//  · al arrancar gana la versión más reciente (lastSessionTs), fusionando el
//    aprendizaje (módulos, logros, XP) para que no se pierda nada estudiado;
//  · si la nube no se pudo leer, NO se sube nada hasta poder leerla.

let _sbCloudTs   = null;   // updated_at de la versión de la nube que conocemos
let _sbBloqueado = false;  // true si no se pudo leer la nube: no subir para no pisarla
let _sbEnCurso   = null;   // promesa de la subida en marcha (las subidas van de una en una)
let _sbPendiente = false;

// Campos que solo escribe el servidor: en una fusión manda siempre la nube
const _SB_CAMPOS_SERVIDOR = ['_premium', '_stripeCustomer', '_stripeSubscription', '_premiumUpdatedAt',
                             '_premiumEventTs', '_premiumEventId', '_pagoFallidoAt'];

function _sbEstadoParaSubir() {
  const t = { ...S };
  delete t.currentMod;
  t.currentModId = S.currentMod ? S.currentMod.id : null;
  t._sbUserId = _sbUser ? _sbUser.id : null;
  return t;
}

/** Une dos versiones del estado. La base es la más reciente; el aprendizaje se suma. */
function _sbFusionar(a, b) {
  const nueva = (a.lastSessionTs || 0) >= (b.lastSessionTs || 0) ? a : b;
  const r = { ...nueva };
  const union = (k) => Array.from(new Set([...(Array.isArray(a[k]) ? a[k] : []), ...(Array.isArray(b[k]) ? b[k] : [])]));
  ['completedMods', 'unlockedAchs', 'claimedAchs', 'streakMilestonesGiven', '_hitosEntregados'].forEach(k => {
    if (Array.isArray(a[k]) || Array.isArray(b[k])) r[k] = union(k);
  });
  r.xp        = Math.max(+a.xp || 0, +b.xp || 0);
  r.maxStreak = Math.max(+a.maxStreak || 0, +b.maxStreak || 0);
  // Preguntas ya pagadas: unión por módulo (para no volver a cobrarlas)
  const qa = a._quizPagados || {}, qb = b._quizPagados || {};
  r._quizPagados = {};
  new Set([...Object.keys(qa), ...Object.keys(qb)]).forEach(m => {
    r._quizPagados[m] = Array.from(new Set([...(qa[m] || []), ...(qb[m] || [])]));
  });
  // Los datos del pago los decide el servidor
  _SB_CAMPOS_SERVIDOR.forEach(k => { if (k in b) r[k] = b[k]; else delete r[k]; });
  return r;
}

function _sbLeerLocal() {
  try { return JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) { return null; }
}

// Guarda el estado S en Supabase (tabla user_state). Devuelve una promesa.
function sbSaveState() {
  if (!_sbUser || _sbBloqueado) return Promise.resolve();
  if (_sbEnCurso) { _sbPendiente = true; return _sbEnCurso; }
  _sbEnCurso = (async () => {
    let vueltas = 0;
    do {
      _sbPendiente = false;
      try { await _sbSubirUnaVez(); } catch (e) { console.warn('[SB] saveState exception:', e); }
    } while (_sbPendiente && ++vueltas < 4);
  })().finally(() => { _sbEnCurso = null; });
  return _sbEnCurso;
}

async function _sbSubirUnaVez() {
  const sb = getSB(), id = _sbUser.id;
  const state = _sbEstadoParaSubir();
  const ahora = new Date().toISOString();
  if (_sbCloudTs) {
    // Solo si la nube sigue como la dejamos
    const { data, error } = await sb.from('user_state').update({ state, updated_at: ahora })
      .eq('user_id', id).eq('updated_at', _sbCloudTs).select('updated_at');
    if (error) { console.warn('[SB] saveState error:', error.message); return; }
    if (data && data.length) { _sbCloudTs = data[0].updated_at; return; }
    await _sbResolverConflicto();
    return;
  }
  // No conocemos ninguna versión en la nube: crear la fila (si ya existe, conflicto)
  const { data, error } = await sb.from('user_state').insert({ user_id: id, state, updated_at: ahora }).select('updated_at');
  if (!error && data && data.length) { _sbCloudTs = data[0].updated_at; return; }
  if (error && (error.code === '23505' || /duplicate/i.test(error.message || ''))) { await _sbResolverConflicto(); return; }
  if (error) console.warn('[SB] saveState error:', error.message);
}

// Otro dispositivo (o el servidor, al cambiar Elite) escribió entre medias:
// se lee lo de la nube, se fusiona con lo de aquí y se vuelve a subir.
async function _sbResolverConflicto() {
  const { data, error } = await getSB().from('user_state').select('state,updated_at').eq('user_id', _sbUser.id).maybeSingle();
  if (error || !data) return;
  // Red de seguridad: si en la nube sigue la misma versión que conocíamos (nadie
  // escribió) y aun así no se aplicó, es que la fecha no casó por formato. Se
  // guarda directamente en vez de perder el guardado.
  if (_sbCloudTs && Date.parse(data.updated_at) === Date.parse(_sbCloudTs)) {
    const ahora = new Date().toISOString();
    const w = await getSB().from('user_state').update({ state: _sbEstadoParaSubir(), updated_at: ahora }).eq('user_id', _sbUser.id).select('updated_at');
    if (!w.error && w.data && w.data.length) _sbCloudTs = w.data[0].updated_at;
    return;
  }
  const fusion = _sbFusionar(_sbEstadoParaSubir(), data.state || {});
  const modId = fusion.currentModId;
  delete fusion.currentModId;
  Object.assign(S, fusion);
  S.currentMod = (modId != null && typeof MODULES !== 'undefined') ? (MODULES.find(m => m && m.id === modId) || null) : S.currentMod;
  _sbCloudTs = data.updated_at;
  try { const l = { ...S }; delete l.currentMod; l.currentModId = modId; localStorage.setItem(LS_KEY, JSON.stringify(l)); } catch (e) {}
  _sbPendiente = true;   // subir la versión fusionada
  if (typeof updateUIFromState === 'function') setTimeout(updateUIFromState, 50);
}

// Carga el estado S desde Supabase. true = había estado en la nube y se ha cargado.
async function sbLoadState() {
  if (!_sbUser) return false;
  try {
    let data = null, error = null;
    for (let intento = 0; intento < 2; intento++) {
      ({ data, error } = await getSB().from('user_state').select('state,updated_at').eq('user_id', _sbUser.id).maybeSingle());
      if (!error) break;
      await new Promise(r => setTimeout(r, 1500));
    }
    if (error) {
      // No sabemos qué hay en la nube: se juega con lo del dispositivo y no se sube nada
      _sbBloqueado = true;
      if (typeof toast === 'function') setTimeout(() => toast('📡 Sin conexión con tu cuenta', 'Tu progreso se guarda en este dispositivo y se sincronizará al volver a abrir la app con conexión.', 't-warn'), 2500);
      return false;
    }
    _sbBloqueado = false;
    if (!data) { _sbCloudTs = null; return false; }   // cuenta sin estado todavía
    _sbCloudTs = data.updated_at;
    let saved = data.state || {};
    // Si lo de este dispositivo es de esta misma cuenta y más reciente, no se pierde
    const local = _sbLeerLocal();
    let subirDespues = false;
    if (local && local._sbUserId === _sbUser.id && (local.lastSessionTs || 0) > (saved.lastSessionTs || 0)) {
      saved = _sbFusionar(local, saved);
      subirDespues = true;
    }
    // Fuera todo lo que hubiera en memoria (podía ser de otra cuenta) antes de cargar
    Object.keys(S).forEach(k => { if (!(k in DEFAULTS)) delete S[k]; });
    Object.assign(S, DEFAULTS, saved);
    S._sbUserId = _sbUser.id;
    if (subirDespues) setTimeout(() => sbSaveState(), 0);
    if (S._pagoFallidoAt && S._premium === '1' && typeof toast === 'function') {
      setTimeout(() => toast('💳 Tu último pago de Elite ha fallado', 'Actualiza tu tarjeta en el menú de cuenta → Gestionar suscripción para no perder Elite.', 't-warn'), 3500);
    }
    // El nombre se pinta con innerHTML en muchos sitios: solo texto
    if (S.userName) S.userName = String(S.userName).replace(/[<>&"'`\\]/g, '').trim().slice(0, 30);
    if (!Array.isArray(S.completedMods)) S.completedMods = [];
    S.completedMods = S.completedMods.filter(id => typeof id === 'number' && id >= 0 && id <= 999);
    if (!Array.isArray(S.viralMilestones)) S.viralMilestones = [];
    if (!Array.isArray(S.lifeEvents))      S.lifeEvents      = [];
    if (!Array.isArray(S.careerChanges))   S.careerChanges   = [];
    S.xp      = Math.max(0, parseInt(S.xp)       || 0);
    S.streak  = Math.max(0, parseInt(S.streak)    || 0);
    S.level   = Math.max(1, parseInt(S.level)     || 1);
    S.cash    = Math.max(0, parseFloat(S.cash)    || 0);
    S.invested= Math.max(0, parseFloat(S.invested)|| 0);
    if (!S.monthlyIncome) S.monthlyIncome = S.lifeSalary || S.income || 0;
    S.monthlyContribution = Math.max(0, parseFloat(S.monthlyContribution) || 200);
    S.patrimony = parseFloat(S.patrimony) || 0;   // puede ser negativo (más deudas que bienes)
    if (!S.patrimony && (S.cash || S.invested)) S.patrimony = recalcPatrimony();
    if (saved.currentModId != null)
      S.currentMod = MODULES.find(m => m && m.id === saved.currentModId) || null;
    if (typeof _applyDailyRollover === 'function') _applyDailyRollover();
    return true;
  } catch(e) { console.warn('[SB] loadState exception:', e); return false; }
}

// Cuenta nueva sin nada en la nube: el progreso de este dispositivo pasa a ella,
// salvo que ese progreso sea de OTRA cuenta (dispositivo compartido): entonces se
// empieza de cero en vez de regalarle a la nueva cuenta el progreso (y Elite) ajeno.
function _sbAdoptarProgresoLocal() {
  if (!_sbUser || _sbBloqueado) return;
  if (S._sbUserId && S._sbUserId !== _sbUser.id) {
    Object.keys(S).forEach(k => { if (!(k in DEFAULTS)) delete S[k]; });
    if (typeof clearState === 'function') clearState();
    S._sbUserId = _sbUser.id;
    return;
  }
  if (!S.userName) return;
  S._sbUserId = _sbUser.id;
  delete S._premium;   // Elite lo decide el servidor, nunca el dispositivo
  sbSaveState();
}
window._sbAdoptarProgresoLocal = _sbAdoptarProgresoLocal;

// ── INIT: detectar sesión activa al arrancar ──────────────────────
async function sbInit() {
  const { data: { session } } = await getSB().auth.getSession();
  if (session?.user) {
    _sbUser = session.user;
    return true;
  }
  // Escuchar cambios de sesión (OAuth redirect)
  getSB().auth.onAuthStateChange((_event, session) => {
    _sbUser = session?.user || null;
  });
  return false;
}

// ── MODAL DE AUTH ─────────────────────────────────────────────────
function sbHandleAccountBtn() {
  const user = getSBUser();
  if (!user) { sbShowAuthModal('login'); return; }
  // Ya logueado — mostrar mini menú
  let menu = document.getElementById('sb-account-menu');
  if (menu) { menu.remove(); return; }
  menu = document.createElement('div');
  menu.id = 'sb-account-menu';
  menu.style.cssText = 'position:fixed;top:60px;right:16px;z-index:9999;background:#0d1220;border:1px solid rgba(255,255,255,0.15);border-radius:12px;padding:12px 16px;min-width:200px;box-shadow:0 8px 32px rgba(0,0,0,.8);';
  menu.innerHTML = `
    <div style="font-size:12px;color:var(--text2);margin-bottom:8px;word-break:break-all;">✅ ${user.email}</div>
    ${(typeof isPremium==='function' && isPremium()) ? `<button onclick="SAAS_manageSubscription()" style="width:100%;padding:8px;margin-bottom:8px;border-radius:8px;background:rgba(0,229,160,.08);border:1px solid rgba(0,229,160,.3);color:#00e5a0;font-size:13px;cursor:pointer;font-weight:600;">Gestionar o cancelar suscripción</button>` : ''}
    <button onclick="sbSignOut().then(()=>{location.reload();}).catch(()=>{})"
      style="width:100%;padding:8px;border-radius:8px;background:rgba(239,68,68,.1);border:1px solid rgba(239,68,68,.3);color:#ef4444;font-size:13px;cursor:pointer;font-weight:600;">
      Cerrar sesión
    </button>
    <button onclick="FL_borrarCuenta()"
      style="width:100%;padding:6px;margin-top:8px;background:none;border:none;color:var(--text3,#6b7a90);font-size:11px;cursor:pointer;text-decoration:underline;">
      Borrar mi cuenta y mis datos
    </button>`;
  document.body.appendChild(menu);
  setTimeout(() => document.addEventListener('click', function h(e) {
    if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('click', h); }
  }), 100);
}
window.sbHandleAccountBtn = sbHandleAccountBtn;

// Abre el portal de Stripe (cambiar tarjeta, ver facturas, cancelar). El servidor
// comprueba quién eres con el token de sesión, no con un id que viaje en el cuerpo.
async function SAAS_manageSubscription() {
  try {
    const { data: { session } } = await getSB().auth.getSession();
    if (!session?.access_token) { toast('👤 Inicia sesión', 'Necesitas tu cuenta para gestionar la suscripción.', 't-warn'); return; }
    const res = await fetch(FL_API + '/api/stripe-portal', { method: 'POST', headers: { Authorization: 'Bearer ' + session.access_token } });
    const data = await res.json().catch(() => ({}));
    if (data.url) { location.href = data.url; return; }
    toast('⚠️ No se pudo abrir', data.text || 'Inténtalo de nuevo en unos minutos o escribe a finlearn@creskio.com.', 't-warn');
  } catch (e) {
    toast('⚠️ Sin conexión', 'No se pudo contactar con el servidor.', 't-warn');
  }
}
window.SAAS_manageSubscription = SAAS_manageSubscription;

// Borrar la cuenta: cancela la suscripción, borra los datos del servidor y la
// cuenta de acceso (functions/api/delete-account.js) y limpia este dispositivo.
// Pide escribir BORRAR para que no se haga por un toque sin querer.
function FL_borrarCuenta() {
  document.getElementById('sb-account-menu')?.remove();
  document.getElementById('fl-borrar')?.remove();
  const div = document.createElement('div');
  div.id = 'fl-borrar';
  div.className = 'fl-exit-bg';
  div.innerHTML = `<div class="fl-exit-card" role="dialog" aria-modal="true">
    ${typeof FL_mascota === 'function' ? FL_mascota('triste', 80) : ''}
    <div class="fl-exit-title">¿Borrar tu cuenta?</div>
    <div class="fl-exit-sub">Se borran tu cuenta, tu progreso y tus datos del servidor, y se cancela tu suscripción Elite si la tienes. <strong>No se puede deshacer.</strong><br><br>Escribe <strong>BORRAR</strong> para confirmar.</div>
    <input id="fl-borrar-txt" autocomplete="off" style="width:100%;padding:10px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:transparent;color:inherit;font-size:15px;text-align:center;margin-bottom:12px;box-sizing:border-box;">
    <button class="btn btn-block" id="fl-borrar-si" style="background:#ef4444;color:#fff;" disabled>Borrar definitivamente</button>
    <button class="fl-exit-salir" id="fl-borrar-no" style="color:var(--text2)">Cancelar</button>
  </div>`;
  document.body.appendChild(div);
  const txt = div.querySelector('#fl-borrar-txt'), si = div.querySelector('#fl-borrar-si');
  txt.oninput = () => { si.disabled = txt.value.trim().toUpperCase() !== 'BORRAR'; };
  div.querySelector('#fl-borrar-no').onclick = () => div.remove();
  si.onclick = async () => {
    si.disabled = true; si.textContent = 'Borrando…';
    try {
      const { data: { session } } = await getSB().auth.getSession();
      const res = await fetch(FL_API + '/api/delete-account', { method: 'POST', headers: { Authorization: 'Bearer ' + (session?.access_token || '') } });
      const data = await res.json().catch(() => ({}));
      if (!data.ok) { toast('⚠️ No se pudo borrar', data.error || 'Inténtalo más tarde.', 't-warn'); si.disabled = false; si.textContent = 'Borrar definitivamente'; return; }
      try { await getSB().auth.signOut(); } catch (e) {}
      try { localStorage.clear(); } catch (e) {}
      try { const ks = await caches.keys(); await Promise.all(ks.map(k => caches.delete(k))); } catch (e) {}
      location.reload();
    } catch (e) {
      toast('⚠️ Sin conexión', 'No se pudo contactar con el servidor.', 't-warn');
      si.disabled = false; si.textContent = 'Borrar definitivamente';
    }
  };
}
window.FL_borrarCuenta = FL_borrarCuenta;

function sbShowAuthModal(mode = 'login') {
  let modal = document.getElementById('m-auth');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'm-auth';
    modal.className = 'modal-overlay';
    modal.style.cssText = 'display:flex;position:fixed;inset:0;z-index:9999;background:rgba(0,0,0,.85);align-items:center;justify-content:center;padding:16px;';
    document.body.appendChild(modal);
  }
  const isLogin = mode === 'login';
  modal.innerHTML = `
    <div style="background:var(--card);border:1px solid var(--border);border-radius:20px;padding:28px 24px;max-width:380px;width:100%;position:relative;">
      <button onclick="document.getElementById('m-auth').style.display='none'"
        style="position:absolute;top:12px;right:12px;background:transparent;border:none;color:var(--text2);font-size:20px;cursor:pointer;">✕</button>
      <div style="font-size:28px;text-align:center;margin-bottom:8px;">${isLogin ? '👋' : '🚀'}</div>
      <div style="font-family:'Syne',sans-serif;font-weight:800;font-size:20px;text-align:center;color:var(--text1);margin-bottom:4px;">
        ${isLogin ? 'Bienvenido de vuelta' : 'Crear cuenta'}
      </div>
      <div style="font-size:13px;color:var(--text2);text-align:center;margin-bottom:20px;">
        ${isLogin ? 'Tu progreso se cargará automáticamente' : 'Tu progreso se guardará en la nube'}
      </div>
      <div id="auth-error" style="display:none;background:rgba(239,68,68,.1);border:1px solid rgba(239,68,68,.3);border-radius:8px;padding:8px 12px;font-size:13px;color:#ef4444;margin-bottom:12px;"></div>
      <input id="auth-email" type="email" placeholder="tu@email.com"
        style="width:100%;padding:12px 14px;border-radius:10px;border:1px solid var(--border);background:var(--surface);color:var(--text1);font-size:14px;box-sizing:border-box;margin-bottom:10px;">
      <input id="auth-pass" type="password" placeholder="Contraseña (mín. 6 caracteres)"
        style="width:100%;padding:12px 14px;border-radius:10px;border:1px solid var(--border);background:var(--surface);color:var(--text1);font-size:14px;box-sizing:border-box;margin-bottom:16px;">
      ${isLogin ? '' : `<label style="display:flex;gap:8px;align-items:flex-start;margin:4px 0 12px;font-size:12px;line-height:1.45;color:var(--text2);cursor:pointer;">
        <input type="checkbox" id="auth-consent" style="margin-top:3px;flex-shrink:0;accent-color:var(--accent);">
        <span>He leído y acepto la <a href="privacy.html" target="_blank" rel="noopener" style="color:var(--accent);">Política de Privacidad y los Términos</a>. Entiendo que solo aparezco en el ranking público si lo activo yo, y que FinLearn es educación financiera, no asesoramiento.</span>
      </label>`}
      <button onclick="sbHandleAuth('${mode}')"
        style="width:100%;padding:14px;border-radius:12px;background:var(--accent);border:none;color:#000;font-weight:800;font-size:15px;cursor:pointer;margin-bottom:10px;">
        ${isLogin ? 'Entrar' : 'Crear cuenta'}
      </button>
      <button onclick="sbGoogleDesdeModal('${mode}')"
        style="width:100%;padding:12px;border-radius:12px;background:var(--surface);border:1px solid var(--border);color:var(--text1);font-weight:600;font-size:14px;cursor:pointer;margin-bottom:14px;">
        🔵 Continuar con Google
      </button>
      <div style="text-align:center;font-size:13px;color:var(--text2);">
        ${isLogin
          ? `¿Sin cuenta? <span style="color:var(--accent);cursor:pointer;" onclick="sbShowAuthModal('register')">Crear cuenta</span>`
          : `¿Ya tienes cuenta? <span style="color:var(--accent);cursor:pointer;" onclick="sbShowAuthModal('login')">Entrar</span>`}
      </div>
      <div style="text-align:center;font-size:11px;color:var(--text3);margin-top:12px;line-height:1.4;">🔒 No vendemos tus datos ni usamos cookies de seguimiento. Detalles en la <a href="privacy.html" target="_blank" rel="noopener" style="color:var(--text3);">Política de Privacidad</a>.</div>
    </div>`;
  modal.style.display = 'flex';
}

// Registrarse (con correo o con Google) exige aceptar la política de privacidad: queda constancia del consentimiento
function sbGoogleDesdeModal(mode) {
  if (mode === 'register' && !document.getElementById('auth-consent')?.checked) {
    const e = document.getElementById('auth-error');
    if (e) { e.textContent = 'Para crear la cuenta, acepta la Política de Privacidad y los Términos.'; e.style.display = 'block'; }
    return;
  }
  sbSignInGoogle();
}
window.sbGoogleDesdeModal = sbGoogleDesdeModal;

async function sbHandleAuth(mode) {
  const email = document.getElementById('auth-email')?.value?.trim();
  const pass  = document.getElementById('auth-pass')?.value;
  const errEl = document.getElementById('auth-error');
  if (mode === 'register' && !document.getElementById('auth-consent')?.checked) {
    if (errEl) { errEl.textContent = 'Para crear la cuenta, acepta la Política de Privacidad y los Términos.'; errEl.style.display = 'block'; }
    return;
  }
  if (!email || !pass) { if(errEl){errEl.textContent='Rellena email y contraseña';errEl.style.display='block';} return; }
  const btn = document.querySelector('#m-auth button');
  try {
    if (mode === 'register') { await sbSignUp(email, pass); await sbSignIn(email, pass); }
    else await sbSignIn(email, pass);
    document.getElementById('m-auth').style.display = 'none';
    if (typeof _calcGateRemove === 'function') _calcGateRemove();
    const hasCloud = await sbLoadState();
    if (!hasCloud) _sbAdoptarProgresoLocal();
    if (S.userName) {
      showScreen('s-home');
      document.getElementById('bottom-nav')?.classList?.remove('hidden');
      renderHomeScreen();
      toast('☁️ Sesión iniciada', 'Tu progreso está sincronizado', 't-success');
    } else {
      showScreen('s-onboard');
    }
  } catch(e) {
    if(errEl){ errEl.textContent = e.message || 'Error al autenticar'; errEl.style.display='block'; }
  }
}

// ── PREMIUM SYNC ──────────────────────────────────────────────────

// Guarda el estado premium en Supabase (dentro de user_state)
async function sbSetPremium(isPrem) {
  if (!_sbUser) return;
  try {
    await getSB()
      .from('user_state')
      .upsert({ user_id: _sbUser.id, state: { ...((await sbGetStateRaw()) || {}), _premium: isPrem ? '1' : '0' }, updated_at: new Date().toISOString() },
               { onConflict: 'user_id' });
  } catch(e) { console.warn('[SB] setPremium error:', e); }
}

// Lee el estado premium desde Supabase
async function sbGetPremium() {
  if (!_sbUser) return false;
  try {
    const { data } = await getSB()
      .from('user_state')
      .select('state')
      .eq('user_id', _sbUser.id)
      .single();
    return data?.state?._premium === '1';
  } catch(e) { return false; }
}

// Helper interno para leer el state actual sin parsear todo
async function sbGetStateRaw() {
  try {
    const { data } = await getSB()
      .from('user_state')
      .select('state')
      .eq('user_id', _sbUser.id)
      .single();
    return data?.state || {};
  } catch(e) { return {}; }
}

window.sbSetPremium  = sbSetPremium;
window.sbGetPremium  = sbGetPremium;

window.sbShowAuthModal  = sbShowAuthModal;
window.sbHandleAuth     = sbHandleAuth;
window.sbSignInGoogle   = sbSignInGoogle;
window.sbSignOut        = sbSignOut;
window.sbSaveState      = sbSaveState;
window.sbLoadState      = sbLoadState;
window.sbInit           = sbInit;
window.getSBUser        = getSBUser;
