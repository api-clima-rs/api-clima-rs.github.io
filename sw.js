/* =============================================================================
 * Clima RS — service worker (PWA)
 * Cache do app shell (offline-first para estáticos) · rede para dados de APIs
 * ========================================================================== */
'use strict';

var CACHE = 'clima-rs-v13';
var SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/app.css?v=13',
  './assets/app.js?v=13',
  './assets/icon-192.png',
  './assets/icon-512.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(SHELL).catch(function () { return null; });
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (key) {
        if (key !== CACHE) return caches.delete(key);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  var url = new URL(request.url);
  var sameOrigin = url.origin === self.location.origin;

  // Nunca cachear chamadas de APIs/dados (cross-origin ou caminhos de dados).
  var isData = !sameOrigin || url.pathname.indexOf('/api/') > -1 || url.pathname.indexOf('/data/') > -1;

  if (isData) return; // deixa a rede tratar (fetch padrão do app)

  if (request.mode === 'navigate') {
    // Navegação: rede primeiro, cai para o cache do shell.
    event.respondWith(
      fetch(request).catch(function () {
        return caches.match('./index.html').then(function (hit) {
          return hit || caches.match('./');
        });
      })
    );
    return;
  }

  // Estáticos do shell: cache primeiro, atualiza em background.
  event.respondWith(
    caches.match(request).then(function (hit) {
      if (hit) {
        fetch(request).then(function (response) {
          if (response && response.ok) {
            caches.open(CACHE).then(function (cache) { cache.put(request, response); });
          }
        }).catch(function () {});
        return hit;
      }
      return fetch(request).then(function (response) {
        if (response && response.ok && sameOrigin) {
          var copy = response.clone();
          caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
        }
        return response;
      });
    })
  );
});
