const CACHE = 'eleva-v1';
const SDK_CACHE = 'eleva-sdk-v1';
const NETWORK_TIMEOUT = 3500;
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './data.js',
  './firebase-config.js',
  './sync.js',
  './admin.js',
  './firestore.rules',
  './planilha/Code.gs',
  './planilha/appsscript.json',
  './manifest.webmanifest',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      // um arquivo ausente (ex.: um ícone) não pode impedir a instalação inteira
      .then((cache) => Promise.allSettled(SHELL.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== SDK_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// rede primeiro (sempre a versão mais nova), com limite de tempo e cache de reserva:
// com sinal ruim o app abre do cache em vez de ficar travado.
async function networkFirst(event, request, key) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(key);
  const net = fetch(request).then((response) => {
    if (response && response.ok) cache.put(key, response.clone());
    return response;
  });
  event.waitUntil(net.catch(() => {}));
  if (!cached) return net;
  const fallback = net.then((response) => (response && response.ok ? response : cached)).catch(() => cached);
  const timeout = new Promise((resolve) => setTimeout(() => resolve(cached), NETWORK_TIMEOUT));
  return Promise.race([fallback, timeout]);
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // SDK do Firebase (versão fixa na URL): guarda para o app abrir offline.
  if (url.origin === 'https://www.gstatic.com' && url.pathname.indexOf('/firebasejs/') === 0) {
    event.respondWith(
      caches.open(SDK_CACHE).then((cache) =>
        cache.match(request).then((hit) => hit || fetch(request).then((response) => {
          if (response && response.ok) cache.put(request, response.clone());
          return response;
        }))
      )
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(event, request, './index.html'));
    return;
  }

  event.respondWith(networkFirst(event, request, request));
});
