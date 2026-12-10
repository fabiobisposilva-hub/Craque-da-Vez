// Service worker do Craque da Vez: permite instalar o app no celular.
// Busca sempre na rede (os dados vêm do Supabase); sem rede, abre a última versão das telas.
const CACHE = 'craque-da-vez-v2';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/ort/')) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copia = res.clone();
          caches.open(CACHE).then((c) => c.put(req.mode === 'navigate' ? '/' : req, copia));
        }
        return res;
      })
      .catch(() => caches.match(req.mode === 'navigate' ? '/' : req).then((r) => r ?? Response.error())),
  );
});

// Avisos no celular (véspera do jogo, lançar o placar, curtida da família)
self.addEventListener('push', (e) => {
  let a = { titulo: 'Craque da Vez', texto: '', url: '/' };
  try { a = { ...a, ...e.data.json() }; } catch { /* aviso sem dados */ }
  e.waitUntil(self.registration.showNotification(a.titulo, { body: a.texto, icon: '/icone-192.png', badge: '/icone-192.png', data: { url: a.url }, lang: 'pt-BR' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((abas) => {
    const aba = abas.find((c) => c.url.startsWith(self.location.origin));
    if (aba) { aba.focus(); return aba.navigate(url); }
    return self.clients.openWindow(url);
  }));
});
