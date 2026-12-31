/**
 * Quiz Culture G — interactions communes aux pages
 * -------------------------------------------------
 * - bouton de thème clair / sombre, relié à l'état commun (QuizStore) ;
 * - menu de navigation mobile (ouverture, fermeture, clavier).
 *
 * L'en-tête et le pied de page sont communs à toutes les vues : ils sont
 * écrits une seule fois dans chaque page et restent en place lorsque le
 * routeur change de vue.
 */
(function () {
    'use strict';

    const store = window.QuizStore;
    if (!store) return;

    /* ----------------------- Thème clair / sombre ----------------------- */

    const themeButtons = document.querySelectorAll('[data-theme-toggle]');

    function syncThemeButtons() {
        const isDark = store.get('theme') === 'dark';

        themeButtons.forEach(button => {
            button.setAttribute('aria-pressed', String(isDark));
            button.setAttribute('aria-label', isDark ? 'Activer le mode clair' : 'Activer le mode sombre');
            button.title = isDark ? 'Passer en mode clair' : 'Passer en mode sombre';
        });
    }

    themeButtons.forEach(button => {
        button.addEventListener('click', () => store.toggleTheme());
    });

    // Réagit aux changements de thème, y compris ceux venus d'un autre onglet.
    store.subscribe((state, changed) => {
        if (changed.includes('theme')) syncThemeButtons();
    });

    syncThemeButtons();

    /* --------------------------- Menu mobile --------------------------- */

    const header = document.querySelector('.site-header');
    const navToggle = document.querySelector('.nav-toggle');
    const nav = document.querySelector('#navigation-principale');

    if (!header || !navToggle || !nav) return;

    const isOpen = () => header.classList.contains('is-open');

    function setOpen(open, restoreFocus) {
        header.classList.toggle('is-open', open);
        navToggle.setAttribute('aria-expanded', String(open));
        navToggle.setAttribute('aria-label', open ? 'Fermer le menu' : 'Ouvrir le menu');

        if (!open && restoreFocus) navToggle.focus();
    }

    navToggle.addEventListener('click', () => setOpen(!isOpen()));

    // Referme le menu après le choix d'un lien (le routeur s'occupe ensuite de la vue).
    nav.addEventListener('click', event => {
        if (event.target.closest('a')) setOpen(false);
    });

    // Referme le menu en cas de clic à l'extérieur.
    document.addEventListener('click', event => {
        if (isOpen() && !header.contains(event.target)) setOpen(false);
    });

    // La touche Échap referme le menu et rend le focus au bouton.
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && isOpen()) setOpen(false, true);
    });

    // En revenant sur un écran large, le menu mobile n'a plus lieu d'être.
    window.addEventListener('resize', () => {
        if (window.innerWidth > 860 && isOpen()) setOpen(false);
    });
})();
