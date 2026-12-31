/**
 * Quiz Culture G — fonctions PWA
 * -------------------------------
 * - enregistre le service worker (sw.js) qui met l'application en cache pour
 *   un fonctionnement hors ligne ;
 * - propose une bannière d'installation quand le navigateur signale que
 *   l'application est installable (événement « beforeinstallprompt »).
 *
 * Le manifeste (manifest.webmanifest) décrit le nom, les couleurs, les icônes
 * et les raccourcis de l'application installée.
 */
(function () {
    'use strict';

    const DISMISS_KEY = 'quiz-culture-g:install-dismissed';

    /* --------------------------- Service worker --------------------------- */

    function registerServiceWorker() {
        if (!('serviceWorker' in navigator)) return;

        window.addEventListener('load', () => {
            navigator.serviceWorker.register('sw.js').catch(error => {
                console.warn('Quiz Culture G : service worker non enregistré, le mode hors ligne est indisponible.', error);
            });
        });
    }

    /* ------------------------ Bannière d'installation ------------------------ */

    function setupInstallPrompt() {
        const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
            || window.navigator.standalone === true;
        if (standalone) return;

        let deferredPrompt = null;
        let banner = null;
        let dismissed = false;

        try {
            dismissed = window.localStorage.getItem(DISMISS_KEY) === '1';
        } catch (error) {
            dismissed = false;
        }

        function buildBanner() {
            if (banner) return banner;

            banner = document.createElement('aside');
            banner.className = 'install-banner';
            banner.id = 'install-banner';
            banner.setAttribute('role', 'region');
            banner.setAttribute('aria-label', 'Installer l’application');
            banner.hidden = true;
            banner.innerHTML = `
                <img class="install-banner__icon" src="assets/icons/pwa-192.png" alt="" width="40" height="40">
                <div class="install-banner__text">
                    <strong>Installer Quiz Culture G</strong>
                    <span>Jouez hors ligne, directement depuis votre écran d’accueil.</span>
                </div>
                <div class="install-banner__actions">
                    <button type="button" class="btn btn--primary" data-install-accept>Installer</button>
                    <button type="button" class="btn btn--ghost" data-install-dismiss>Plus tard</button>
                </div>
            `;

            banner.querySelector('[data-install-accept]').addEventListener('click', () => {
                banner.hidden = true;
                if (!deferredPrompt) return;

                const promptEvent = deferredPrompt;
                deferredPrompt = null;
                promptEvent.prompt();
                if (promptEvent.userChoice && typeof promptEvent.userChoice.then === 'function') {
                    promptEvent.userChoice.catch(() => {});
                }
            });

            banner.querySelector('[data-install-dismiss]').addEventListener('click', () => {
                dismissed = true;
                try {
                    window.localStorage.setItem(DISMISS_KEY, '1');
                } catch (error) {
                    // Stockage indisponible : la bannière reste simplement masquée pour cette visite.
                }
                banner.hidden = true;
            });

            document.body.appendChild(banner);
            return banner;
        }

        window.addEventListener('beforeinstallprompt', event => {
            // Empêche l'invite automatique du navigateur : c'est notre bannière qui la déclenche.
            event.preventDefault();
            deferredPrompt = event;

            if (dismissed) return;
            buildBanner().hidden = false;
        });

        window.addEventListener('appinstalled', () => {
            deferredPrompt = null;
            if (banner) banner.hidden = true;
        });
    }

    registerServiceWorker();
    setupInstallPrompt();
})();
