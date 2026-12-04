/* Monteiro Finanças — funciona offline após a primeira visita */
const PREFIXO = 'caderneta2-';
const CACHE = PREFIXO + 'v10';
const ARQUIVOS = [
  './', 'index.html', 'estilo.css', 'fonts.css', 'manifest.webmanifest',
  'js/config.js', 'js/nuvem.js', 'js/conta.js', 'js/dados.js', 'js/arquivos.js', 'js/exportar.js', 'js/planilha.js', 'js/foto.js', 'js/fatura.js', 'js/ui.js', 'js/telas.js', 'js/formularios.js', 'js/app.js',
  'fonts/source-serif-4-latin-400-normal.woff2', 'fonts/source-serif-4-latin-600-normal.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png'
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith(PREFIXO) && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
// rede primeiro (pega atualizações), cache quando offline
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    // revalida no servidor, para não misturar arquivos de versões diferentes
    fetch(req.url, { cache: 'no-cache' }).then(r => {
      if (r.ok) { const copia = r.clone(); caches.open(CACHE).then(c => c.put(req, copia)); }
      return r;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(hit => hit || caches.match('index.html')))
  );
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow('./'));
});
