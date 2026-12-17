// LDB Chihuahua: funciona sin señal. La página y los resultados se buscan primero en internet
// (para ver siempre lo más nuevo) y, si no hay conexión, se usan los guardados.
// Versión a prueba de fallas: nunca deja al navegador sin respuesta (evita ERR_FAILED en iPhone).
const CACHE = 'ldb-v4';
const PRECACHE = ['index.html', 'manifest.webmanifest', 'resultados.json',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png',
  'equipos/dorados.png', 'equipos/guerreros.png', 'equipos/bachilleres.png',
  'equipos/talentos.png', 'equipos/yankees.png', 'equipos/uchb.png',
  'convocatoria/c1.jpg', 'convocatoria/c2.jpg', 'convocatoria/c3.jpg', 'reglamento/texto.json'];

const OFFLINE_HTML = `<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>LDB Chihuahua</title>
<style>body{margin:0;font-family:system-ui,sans-serif;background:#fff;color:#1a1530;display:grid;place-items:center;min-height:100vh;text-align:center;padding:24px}
a{display:inline-block;margin-top:16px;background:#5a2db4;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:700}</style></head>
<body><div><h1>Sin conexión</h1><p>No pudimos cargar la página de la LDB. Revisa tu señal e inténtalo de nuevo.</p><a href="./">Reintentar</a></div></body></html>`;

// iPhone rechaza respuestas que vienen de una redirección cuando el service worker las entrega
// a una navegación: se copian en una respuesta limpia.
async function limpia(r) {
  if (!r || !r.redirected) return r;
  const body = await r.blob();
  return new Response(body, { status: r.status, statusText: r.statusText, headers: r.headers });
}

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => Promise.allSettled(PRECACHE.map(u => fetch(u, { cache: 'reload' }).then(async r => { if (r.ok) await c.put(u, await limpia(r)); }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.startsWith('ldb-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  // La app de Talentos CUU tiene su propio service worker: no la tocamos.
  if (url.pathname.includes('/talentoscuu')) return;

  // Páginas: red primero; si falla, la copia guardada; si no hay copia, una página de "sin conexión".
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const r = await fetch(req);
        if (r.ok && !r.redirected) { const cp = r.clone(); caches.open(CACHE).then(c => c.put('index.html', cp)).catch(() => {}); }
        return await limpia(r);
      } catch (err) {
        const guardada = await caches.match('index.html');
        if (guardada) return guardada;
        return new Response(OFFLINE_HTML, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      }
    })());
    return;
  }

  // Resultados: siempre lo más nuevo; si no hay red, lo guardado.
  if (url.pathname.endsWith('resultados.json')) {
    e.respondWith((async () => {
      try {
        const r = await fetch(req, { cache: 'no-store' });
        if (r.ok) { const cp = r.clone(); caches.open(CACHE).then(c => c.put('resultados.json', cp)).catch(() => {}); }
        return r;
      } catch (err) {
        return (await caches.match('resultados.json')) || Response.error();
      }
    })());
    return;
  }

  // Imágenes y demás archivos: lo guardado primero; si no está, de internet.
  e.respondWith((async () => {
    const guardado = await caches.match(req);
    if (guardado) return guardado;
    const r = await fetch(req);
    if (r.ok && !r.redirected) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)).catch(() => {}); }
    return r;
  })());
});
