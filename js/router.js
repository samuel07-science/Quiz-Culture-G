/**
 * Quiz Culture G — navigation « garder en vie »
 * ---------------------------------------------
 * L'application reste un site multi-pages (chaque page fonctionne seule si on
 * l'ouvre directement), mais les liens internes sont interceptés : la vue
 * cible est chargée puis affichée sans recharger le document.
 *
 * La vue quittée n'est pas détruite : elle est simplement masquée
 * (attribut hidden) et conservée dans le DOM. On retrouve donc exactement son
 * état en y revenant (partie en cours, question affichée, brouillon du
 * formulaire de paramètres, position de défilement…).
 *
 * Chaque vue affichée est mémorisée dans l'état commun (QuizStore.setRoute).
 * Quand le site est ouvert par sa porte d'entrée (la racine ou index.html,
 * ce que fait l'application installée à son lancement), le routeur rouvre
 * directement la dernière vue : si une manche était en cours dans le jeu, on
 * retombe sur l'écran de jeu tel qu'il était (question, correction, cœurs,
 * progression ou résultat final), pas sur l'accueil.
 *
 * Les contrôleurs de page s'enregistrent avec QuizRouter.onView(callback) :
 * le callback est appelé une fois par vue, avec la clé de la vue et la racine
 * <main data-view="…"> montée (celle présente dans la page au chargement ou
 * celle récupérée et insérée par le routeur).
 */
(function () {
    'use strict';

    const store = window.QuizStore || null;

    const VIEWS = {
        accueil: {
            file: 'index.html',
            title: 'Quiz Culture G — Testez vos connaissances',
            description: 'Quiz Culture G : testez votre culture générale avec des questions aléatoires, quatre niveaux de difficulté, des vies à préserver et des manches sans chrono.',
            bodyClass: 'page-home',
        },
        jeu: {
            file: 'app.html',
            title: 'Quiz Culture G — Jeu',
            description: 'Quiz Culture G : testez vos connaissances générales avec des questions aléatoires et quatre niveaux de difficulté.',
            bodyClass: 'page-game',
        },
        parametres: {
            file: 'param.html',
            title: 'Quiz Culture G — Paramètres',
            description: 'Paramètres de Quiz Culture G : choisissez votre difficulté par défaut, le nombre de points de vie et le nombre de questions par manche.',
            bodyClass: 'page-params',
        },
    };

    const FILE_TO_VIEW = {
        'index.html': 'accueil',
        'app.html': 'jeu',
        'param.html': 'parametres',
    };

    const BODY_CLASSES = Object.values(VIEWS).map(view => view.bodyClass);

    /** Vues montées : clé -> { root, scrollY }. */
    const views = new Map();
    const listeners = new Set();
    const htmlCache = new Map();
    let currentView = null;
    let navigationToken = 0;

    /* ------------------------------ Utilitaires ------------------------------ */

    function viewFromUrl(url) {
        const file = url.pathname.split('/').pop() || 'index.html';
        return FILE_TO_VIEW[file] || null;
    }

    function currentUrl() {
        return new URL(window.location.href);
    }

    function initialViewElement() {
        return document.querySelector('main[data-view]');
    }

    /** Vrai si l'URL est la porte d'entrée du site : racine ou index.html, sans ancre. */
    function isEntryUrl(url) {
        const file = url.pathname.split('/').pop() || '';
        return (file === '' || file === 'index.html') && !url.hash;
    }

    /** Dernière vue visitée, mémorisée dans l'état commun (ou null). */
    function savedRoute() {
        if (!store || typeof store.get !== 'function') return null;
        const view = store.get('route');
        return VIEWS[view] ? view : null;
    }

    function scrollToHash(hash) {
        if (!hash) return false;
        let id;
        try {
            id = decodeURIComponent(hash.slice(1));
        } catch (error) {
            id = hash.slice(1);
        }
        const target = id ? document.getElementById(id) : null;
        if (!target) return false;
        target.scrollIntoView({ behavior: 'auto', block: 'start' });
        return true;
    }

    function restoreScroll(top) {
        try {
            window.scrollTo({ top, left: 0, behavior: 'instant' });
        } catch (error) {
            window.scrollTo(0, top);
        }
    }

    /* ------------------------------ Montage des vues ------------------------------ */

    function registerView(view, root) {
        if (!root.hasAttribute('tabindex')) root.setAttribute('tabindex', '-1');
        views.set(view, { root, scrollY: 0 });
    }

    function announceView(view, root) {
        listeners.forEach(listener => {
            try {
                listener(view, root);
            } catch (error) {
                console.error('Quiz Culture G : erreur au montage d’une vue.', error);
            }
        });
    }

    function fetchViewHtml(view) {
        if (htmlCache.has(view)) return htmlCache.get(view);

        const promise = fetch(VIEWS[view].file, { credentials: 'same-origin' })
            .then(response => {
                if (!response.ok) throw new Error(`réponse HTTP ${response.status}`);
                return response.text();
            })
            .catch(error => {
                htmlCache.delete(view);
                throw error;
            });

        htmlCache.set(view, promise);
        return promise;
    }

    async function mountView(view) {
        if (views.has(view)) return views.get(view).root;

        const html = await fetchViewHtml(view);
        const parsed = new DOMParser().parseFromString(html, 'text/html');
        const sourceMain = parsed.querySelector('main[data-view]');
        if (!sourceMain) throw new Error('vue introuvable dans la page');

        const root = document.importNode(sourceMain, true);
        root.hidden = true;

        // La nouvelle vue se glisse entre l'en-tête et le pied de page, comme
        // les autres <main> ; seules les vues masquées restent invisibles.
        const footer = document.querySelector('body > .site-footer');
        if (footer) document.body.insertBefore(root, footer);
        else document.body.appendChild(root);

        if (parsed.title) VIEWS[view].title = parsed.title;
        const description = parsed.querySelector('meta[name="description"]');
        if (description) VIEWS[view].description = description.getAttribute('content') || VIEWS[view].description;

        registerView(view, root);
        announceView(view, root);
        return root;
    }

    /* --------------------------- Chrome commun (en-tête) --------------------------- */

    function syncChrome(view) {
        const meta = VIEWS[view];
        if (!meta) return;

        document.body.classList.remove(...BODY_CLASSES);
        document.body.classList.add(meta.bodyClass);
        document.title = meta.title;

        const description = document.querySelector('meta[name="description"]');
        if (description && meta.description) description.setAttribute('content', meta.description);

        document.querySelectorAll('.main-nav a, .site-footer__nav a').forEach(link => {
            let target = null;
            try {
                target = viewFromUrl(new URL(link.getAttribute('href'), window.location.href));
            } catch (error) {
                target = null;
            }
            if (target === view) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        });

        const skipLink = document.querySelector('.skip-link');
        const record = views.get(view);
        if (skipLink && record && record.root.id) {
            skipLink.setAttribute('href', `#${record.root.id}`);
        }
    }

    function showView(view, options) {
        const { restore = true, hash = '', focus = false } = options || {};

        if (currentView && currentView !== view) {
            const leaving = views.get(currentView);
            if (leaving) leaving.scrollY = window.scrollY;
        }

        views.forEach((record, key) => {
            record.root.hidden = key !== view;
        });

        const record = views.get(view);
        if (!record) return;
        currentView = view;
        if (store && typeof store.setRoute === 'function') store.setRoute(view);
        syncChrome(view);

        if (hash) {
            requestAnimationFrame(() => {
                if (!scrollToHash(hash)) restoreScroll(0);
            });
        } else {
            restoreScroll(restore ? record.scrollY : 0);
        }

        if (focus) {
            try {
                record.root.focus({ preventScroll: true });
            } catch (error) {
                record.root.focus();
            }
        }
    }

    /* ------------------------------- Navigation ------------------------------- */

    async function navigate(href, options) {
        const { replace = false, fromHistory = false } = options || {};

        let url;
        try {
            url = new URL(href, window.location.href);
        } catch (error) {
            window.location.href = href;
            return;
        }

        if (url.origin !== window.location.origin) {
            window.location.href = url.href;
            return;
        }

        const view = viewFromUrl(url);
        if (!view) {
            window.location.href = url.href;
            return;
        }

        // Déjà sur la vue : simple défilement (ancre ou retour en haut).
        if (view === currentView && !fromHistory) {
            if (url.hash) {
                if (scrollToHash(url.hash)) window.history.pushState({ view }, '', url.href);
            } else {
                window.scrollTo({ top: 0, behavior: 'smooth' });
            }
            return;
        }

        const token = ++navigationToken;

        try {
            if (!views.has(view)) await mountView(view);
            if (token !== navigationToken) return;

            showView(view, { restore: true, hash: url.hash, focus: true });

            if (!fromHistory) {
                if (replace) window.history.replaceState({ view }, '', url.href);
                else window.history.pushState({ view }, '', url.href);
            }
        } catch (error) {
            // Sans JavaScript ou hors ligne sans cache : on laisse le navigateur naviguer.
            console.warn('Quiz Culture G : navigation classique faute de vue en cache.', error);
            if (fromHistory) window.location.reload();
            else window.location.href = url.href;
        }
    }

    /* --------------------------------- Écouteurs --------------------------------- */

    document.addEventListener('click', event => {
        if (event.defaultPrevented) return;
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

        const target = event.target instanceof Element ? event.target : null;
        const link = target ? target.closest('a[href]') : null;
        if (!link) return;
        if (link.target && link.target !== '_self') return;
        if (link.hasAttribute('download')) return;

        let url;
        try {
            url = new URL(link.href, window.location.href);
        } catch (error) {
            return;
        }
        if (url.origin !== window.location.origin) return;

        const view = viewFromUrl(url);
        if (!view) return;

        // Lien vers une ancre de la vue courante : défilement natif.
        if (view === currentView && url.hash) return;

        event.preventDefault();
        navigate(url.href);
    });

    window.addEventListener('popstate', () => {
        const url = currentUrl();
        const view = viewFromUrl(url) || 'accueil';

        if (view === currentView) {
            if (url.hash) scrollToHash(url.hash);
            return;
        }

        navigate(url.href, { fromHistory: true });
    });

    /* ------------------------------- Initialisation ------------------------------- */

    function prefetchOtherViews(initial) {
        Object.keys(VIEWS)
            .filter(view => view !== initial)
            .forEach(view => {
                fetchViewHtml(view).catch(() => {});
            });
    }

    function init() {
        const root = initialViewElement();
        if (!root) return;

        const domView = VIEWS[root.dataset.view] ? root.dataset.view : 'accueil';
        const url = currentUrl();
        // Porte d'entrée (racine ou index.html sans ancre) : on rouvre la
        // dernière vue visitée si elle diffère de la vue écrite dans la page.
        const remembered = domView === 'accueil' && isEntryUrl(url) ? savedRoute() : null;
        const target = remembered && remembered !== domView ? remembered : domView;

        // La vue présente dans le HTML reste dans le DOM, masquée tant que le
        // routeur n'a pas décidé laquelle afficher.
        root.hidden = true;
        registerView(domView, root);
        announceView(domView, root);

        function start(view) {
            showView(view, { restore: false, focus: false });

            try {
                const href = view === domView ? window.location.href : VIEWS[view].file + url.search;
                window.history.replaceState({ view }, '', href);
            } catch (error) {
                // Certains navigateurs limitent replaceState sur file:// : sans gravité.
            }

            // Prépare les autres vues en arrière-plan pour une navigation instantanée.
            const run = () => prefetchOtherViews(view);
            if (typeof window.requestIdleCallback === 'function') {
                window.requestIdleCallback(run, { timeout: 2000 });
            } else {
                window.setTimeout(run, 600);
            }
        }

        if (target !== domView) {
            // Réouverture du site ou de l'application installée : on remonte la
            // vue mémorisée (le contrôleur du jeu restaure ensuite la manche).
            mountView(target)
                .then(() => start(target))
                .catch(() => start(domView));
            return;
        }

        start(domView);
    }

    if (document.readyState === 'complete') init();
    else document.addEventListener('DOMContentLoaded', init);

    window.QuizRouter = Object.freeze({
        VERSION: '1.1',
        current: () => currentView,
        getRoot: view => (views.has(view) ? views.get(view).root : null),
        isMounted: view => views.has(view),
        onView: listener => {
            if (typeof listener !== 'function') return () => {};
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        navigate: href => navigate(href),
    });
})();
