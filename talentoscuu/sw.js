// Talentos CUU: la app se puede instalar y abre sin señal (los datos de Supabase siempre se piden en línea).
const CACHE = 'tc-v14';
const PRECACHE = ['./', 'index.html', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', '../equipos/talentos.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.allSettled(PRECACHE.map(u => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('tc-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.hostname.endsWith('supabase.co')) return;
  // Red primero (siempre la versión más nueva); si no hay señal, lo guardado
  // La página y archivos propios se piden sin caché del navegador para ver siempre la última versión
  const own = url.origin === location.origin;
  // iPhone rechaza respuestas redirigidas entregadas a una navegación: se copian limpias.
  const limpia = async r => (r && r.redirected) ? new Response(await r.blob(), { status:r.status, statusText:r.statusText, headers:r.headers }) : r;
  const SIN_RED = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Talentos CUU</title><body style="font-family:system-ui;text-align:center;padding:40px"><h1>Sin conexión</h1><p>Revisa tu señal e inténtalo de nuevo.</p><p><a href="./">Reintentar</a></p></body>';
  e.respondWith((own ? fetch(req.url, { cache:'no-store' }) : fetch(req)).then(r => {
    if (r.ok && !r.redirected && (url.origin === location.origin || url.hostname.includes('jsdelivr') || url.hostname.includes('gstatic') || url.hostname.includes('googleapis'))) {
      const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)).catch(() => {});
    }
    return req.mode === 'navigate' ? limpia(r) : r;
  }).catch(async () => {
    const g = await caches.match(req) || (req.mode === 'navigate' ? await caches.match('index.html') : null);
    if (g) return g;
    if (req.mode === 'navigate') return new Response(SIN_RED, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    return Response.error();
  }));
});
