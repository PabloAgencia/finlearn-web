/* ══════════════════════════════════════════════════════════════════
   FinLearn — Service Worker v2.0
   Estrategia: Network First para HTML/JS/CSS (siempre buscar nueva
   versión), Cache First para fuentes y assets binarios.
   ══════════════════════════════════════════════════════════════════ */

const CACHE_NAME  = 'finlearn-v2.78.0';
const OFFLINE_URL = 'index.html';

const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.json',
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  const isAnthropic = url.hostname.includes('anthropic.com');
  const isAppFile   = url.origin === self.location.origin &&
                      (url.pathname.endsWith('.js')   ||
                       url.pathname.endsWith('.css')  ||
                       url.pathname.endsWith('.html') ||
                       url.pathname === '/' ||
                       event.request.mode === 'navigate');
  const isFont      = url.hostname.includes('fonts.googleapis.com') ||
                      url.hostname.includes('fonts.gstatic.com');

  // Datos privados (Supabase: estado, auth) → siempre red, NUNCA a la caché.
  // Antes caían en "Cache First" y el estado del usuario, con sus datos de
  // dinero real, podía quedarse guardado en el navegador tras cerrar sesión.
  if (url.hostname.endsWith('supabase.co')) return;

  // API propia → red primero. Solo las cotizaciones se guardan para usarlas sin
  // conexión; el resto (ranking, etc.) nunca se sirve viejo desde la caché.
  // (desde finlearn.creskio.com la API va al Worker finlearn-api: mismo trato)
  const _esApiPropia = url.origin === self.location.origin || url.hostname === 'finlearn-api.ia-pablo-agencia.workers.dev';
  if (_esApiPropia && url.pathname.startsWith('/api/')) {
    const cacheable = url.pathname.startsWith('/api/market');
    event.respondWith(
      fetch(event.request).then(response => {
        if (cacheable && response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
        }
        return response;
      }).catch(() => cacheable
        ? caches.match(event.request).then(c => c || new Response('{}', { status: 503, headers: { 'Content-Type': 'application/json' } }))
        : new Response('{}', { status: 503, headers: { 'Content-Type': 'application/json' } }))
    );
    return;
  }

  // APIs externas → siempre red, sin cache
  if (isAnthropic) {
    event.respondWith(
      fetch(event.request).catch(() =>
        new Response(JSON.stringify({ error: 'offline' }),
          { headers: { 'Content-Type': 'application/json' } })
      )
    );
    return;
  }

  // Archivos de la app (HTML/JS/CSS) → Network First
  if (isAppFile) {
    // Las navegaciones con parámetros (vuelta del pago con ?session_id=..., ?ref=,
    // ?duel=...) no se guardan: dejaban ese identificador guardado en la caché.
    const _noGuardar = event.request.mode === 'navigate' && !!url.search;
    event.respondWith(
      fetch(event.request).then(response => {
        if (response && response.status === 200 && !_noGuardar) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
        }
        return response;
      }).catch(() =>
        caches.match(event.request).then(c =>
          c || (event.request.mode === 'navigate'
            ? caches.match(OFFLINE_URL)
            : new Response('', { status: 408 }))
        )
      )
    );
    return;
  }

  // Fuentes, imágenes y sonidos → Cache First
  event.respondWith(
    caches.match(event.request).then(cached => {
      if (cached) return cached;
      return fetch(event.request).then(response => {
        if (response && response.status === 200 && response.type !== 'opaque') {
          const clone = response.clone();
          caches.open(CACHE_NAME).then(c => c.put(event.request, clone));
        }
        return response;
      }).catch(() => new Response('', { status: 408 }));
    })
  );
});

/* ── Avisos programados (mejor esfuerzo, NO garantizados) ─────────────────
   El navegador duerme el service worker a los ~30 segundos de inactividad y
   se pierden estos setTimeout. Sirven cuando el SW sigue despierto, y poco
   más. Las notificaciones fiables son las push de verdad, que salen del cron
   de Supabase y llegan aunque la app esté cerrada.
   No prometer al usuario que este mecanismo le va a avisar siempre.
────────────────────────────────────────────────────────────────────────── */
let _scheduledNotifs = {};

self.addEventListener('message', event => {
  if (!event.data) return;

  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }

  // Guardar schedule de notificaciones para disparar en background
  if (event.data.type === 'SCHEDULE_NOTIFICATIONS') {
    const items = event.data.schedule || [];
    items.forEach(item => {
      if (_scheduledNotifs[item.id]) clearTimeout(_scheduledNotifs[item.id].timer);
      const delay = Math.max(0, item.fireAt - Date.now());
      const timer = setTimeout(() => {
        self.registration.showNotification(item.title, {
          body:    item.body,
          icon:    './icons/icon-192.png',
          badge:   './icons/icon-96.png',
          tag:     item.tag || 'finlearn',
          vibrate: [120, 60, 120],
          data:    { url: item.url || './' },
        });
        delete _scheduledNotifs[item.id];
      }, delay);
      _scheduledNotifs[item.id] = { timer, item };
    });
    return;
  }

  // Cancelar notificaciones pendientes (usuario abrió la app)
  if (event.data.type === 'CANCEL_NOTIFICATIONS') {
    const ids = event.data.ids || [];
    ids.forEach(id => {
      if (_scheduledNotifs[id]) {
        clearTimeout(_scheduledNotifs[id].timer);
        delete _scheduledNotifs[id];
      }
    });
    // Cerrar notificaciones del sistema ya mostradas
    self.registration.getNotifications().then(notifs => {
      notifs.forEach(n => {
        if (ids.some(id => id.startsWith(n.tag))) n.close();
      });
    });
    return;
  }
});

self.addEventListener('push', event => {
  let data = { title: '🔥 FinLearn', body: 'Tu racha te espera. ¡1 minuto es suficiente!', tag: 'streak' };
  if (event.data) {
    try { data = { ...data, ...JSON.parse(event.data.text()) }; } catch(e) {}
  }
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body:    data.body,
      icon:    './icons/icon-192.png',
      badge:   './icons/icon-96.png',
      tag:     data.tag || 'finlearn',
      vibrate: [100, 50, 100],
      data:    { url: data.url || './' },
    })
  );
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || './';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      const existing = list.find(c => c.url.includes(self.location.origin) && 'focus' in c);
      if (existing) return existing.focus();
      return clients.openWindow(url);
    })
  );
});
