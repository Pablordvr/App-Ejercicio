/* Service worker: la app siempre se pide a la red (así HTML y JS son de la misma versión); la caché es solo para cuando no hay conexión */
const CACHE = 'entreno-v20';
const SHELL = ['./', 'index.html', 'app.js', 'programa.js', 'progreso.js', 'seguimiento.js', 'tecnica.js', 'cardio.js', 'ejercicios.js', 'imagenes.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  const key = req.mode === 'navigate' ? 'index.html' : req;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const net = fetch(req).then(r => { if (r.ok) cache.put(key, r.clone()); return r; });
    try { return await Promise.race([net, new Promise((_, no) => setTimeout(no, 4000))]); } // red lenta o sin red: lo guardado
    catch (err) { return (await cache.match(key)) || net.catch(() => Response.error()); }
  })());
});
