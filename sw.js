// Cambia VERSION en cada publicación, aquí y en js/plan.js. Esta caché solo guarda archivos de la app; los registros viven en localStorage.
const VERSION = '1.0.1';
const PREFIJO = 'mamadon-app-';
const CACHE = PREFIJO + VERSION;
const ARCHIVOS = [
  './', 'index.html', 'css/app.css', 'js/app.js', 'js/graficas.js', 'js/logica.js', 'js/plan.js', 'js/store.js', 'manifest.webmanifest',
  'icons/icono.svg', 'icons/icono-192.png', 'icons/icono-512.png', 'icons/icono-maskable-512.png', 'icons/apple-touch-icon.png'
];
const BASE = new URL('./', self.location).href;

self.addEventListener('install', e => {
  // cache: 'reload' evita mezclar archivos viejos de la caché HTTP con los nuevos.
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS.map(a => new Request(new URL(a, BASE), { cache: 'reload' })))));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    // El origen se comparte con otras apps: solo se borran cachés de esta.
    for (const k of await caches.keys()) if (k.startsWith(PREFIJO) && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', e => { if (e.data === 'aplicar') self.skipWaiting(); });

self.addEventListener('fetch', e => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(BASE)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const u = new URL(request.url); u.search = ''; u.hash = '';
    const guardado = await c.match(u.href);
    if (guardado) return guardado;
    try { return await fetch(request); }
    catch (error) {
      if (request.mode === 'navigate') { const inicio = await c.match(BASE); if (inicio) return inicio; }
      throw error;
    }
  })());
});
