// Escritório Venus — service worker: só recebe os avisos (push) e abre o app. Não guarda nada offline.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = {titulo: 'Venus', corpo: e.data ? e.data.text() : ''}; }
  e.waitUntil((async () => {
    await self.registration.showNotification(d.titulo || 'Venus', {
      body: d.corpo || '', tag: d.tag || 'venus', renotify: true, requireInteraction: !!d.grande,
      vibrate: d.grande ? [400, 150, 400, 150, 800] : [200], icon: '/icone-192.png', badge: '/icone-192.png',
      data: {url: d.url || '/?app=1'}
    });
    const abertos = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    abertos.forEach(c => c.postMessage({tipo: 'alerta', dados: d}));
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || '/?app=1';
  e.waitUntil((async () => {
    const abertos = await self.clients.matchAll({type: 'window', includeUncontrolled: true});
    for (const c of abertos) if ('focus' in c) { await c.focus(); c.postMessage({tipo: 'abrir', url}); return; }
    await self.clients.openWindow(url);
  })());
});
