/**
 * Quiz Culture G — service worker (modèle PWA)
 * --------------------------------------------
 * - précharge toute l'application (pages, styles, scripts, polices, images,
 *   questions et manifeste) dans un cache versionné ;
 * - les pages et questions.json sont demandées au réseau d'abord (pour rester
 *   à jour) puis servies depuis le cache hors ligne ;
 * - les autres fichiers (styles, scripts, polices, images) sont servis depuis
 *   le cache immédiatement, puis rafraîchis en arrière-plan dès que le réseau
 *   répond (stale-while-revalidate) : à la connexion suivante, la nouvelle
 *   version du script est déjà en cache, sans attendre ;
 * - une navigation hors ligne vers une page inconnue retombe sur l'accueil.
 *
 * Pour publier une nouvelle version, incrémentez CACHE_VERSION : l'ancien
 * cache est supprimé à l'activation du nouveau service worker.
 */
const CACHE_VERSION = 'quiz-culture-g-v2';

const APP_SHELL = [
    './',
    './index.html',
    './app.html',
    './param.html',
    './manifest.webmanifest',
    './questions.json',
    './css/fonts.css',
    './css/styles.css',
    './js/config.js',
    './js/store.js',
    './js/router.js',
    './js/ui.js',
    './js/home.js',
    './js/script.js',
    './js/param.js',
    './js/pwa.js',
    './assets/images/logo.svg',
    './assets/images/capture-jeu.png',
    './assets/icons/pwa-192.png',
    './assets/icons/pwa-512.png',
    './assets/icons/pwa-maskable-512.png',
    './assets/icons/apple-touch-icon.png',
    './assets/fonts/caveat-latin.woff2',
    './assets/fonts/caveat-latin-ext.woff2',
    './assets/fonts/fraunces-latin.woff2',
    './assets/fonts/fraunces-latin-ext.woff2',
    './assets/fonts/fraunces-italic-latin.woff2',
    './assets/fonts/fraunces-italic-latin-ext.woff2',
    './assets/fonts/manrope-latin.woff2',
    './assets/fonts/manrope-latin-ext.woff2',
];

self.addEventListener('install', event => {
    event.waitUntil(
        caches.open(CACHE_VERSION)
            .then(cache => cache.addAll(APP_SHELL))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys
                    .filter(key => key.startsWith('quiz-culture-g-') && key !== CACHE_VERSION)
                    .map(key => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET') return;

    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    const isNavigation = request.mode === 'navigate';
    const isQuestions = url.pathname.endsWith('/questions.json');

    if (isNavigation || isQuestions) {
        event.respondWith(networkFirst(request));
        return;
    }

    event.respondWith(staleWhileRevalidate(event));
});

/** Réseau d'abord ; en cas de coupure, réponse depuis le cache. */
async function networkFirst(request) {
    const cache = await caches.open(CACHE_VERSION);

    try {
        const response = await fetch(request);
        if (response && response.ok) await cache.put(request, response.clone());
        return response;
    } catch (error) {
        const cached = await cache.match(request, { ignoreSearch: true });
        if (cached) return cached;

        if (request.mode === 'navigate') {
            const fallback = await cache.match(new URL('./index.html', self.registration.scope).href);
            if (fallback) return fallback;
        }

        return Response.error();
    }
}

/**
 * Cache d'abord, puis mise à jour en arrière-plan : la réponse en cache est
 * renvoyée tout de suite, pendant que le réseau rafraîchit l'entrée pour la
 * prochaine visite. Sans cache (premier passage), la réponse réseau est
 * attendue normalement.
 */
async function staleWhileRevalidate(event) {
    const request = event.request;
    const cache = await caches.open(CACHE_VERSION);
    const cached = await cache.match(request, { ignoreSearch: true });

    const update = fetch(request)
        .then(response => {
            if (response && response.ok) {
                return cache.put(request, response.clone()).then(() => response);
            }
            return response;
        })
        .catch(() => null);

    if (cached) {
        event.waitUntil(update);
        return cached;
    }

    const response = await update;
    return response || Response.error();
}
