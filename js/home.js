/**
 * Quiz Culture G — vue d'accueil
 * ------------------------------
 * Contrôleur branché sur l'état commun (QuizStore) :
 * - réglages (nombre de questions par manche, vies) mis à jour en direct,
 *   même quand la vue d'accueil est masquée derrière une autre page ;
 * - statistiques des questions (total et comptes par niveau) calculées une
 *   seule fois à partir de questions.json par le store.
 *
 * En cas d'échec du chargement des questions, les valeurs de secours écrites
 * dans le HTML restent affichées.
 */
(function () {
    'use strict';

    const store = window.QuizStore;
    const router = window.QuizRouter;
    if (!store || !router) return;

    function pluralLives(count) {
        return count > 1 ? 'vies' : 'vie';
    }

    function createController(root) {
        function setStat(name, value) {
            root.querySelectorAll(`[data-stat="${name}"]`).forEach(element => {
                element.textContent = String(value);
            });
        }

        function renderSettings(settings) {
            setStat('round-length', settings.roundLength);
            setStat('lives', settings.lives);

            root.querySelectorAll('[data-plural="lives"]').forEach(element => {
                element.textContent = pluralLives(settings.lives);
            });
        }

        function renderQuestions(stats) {
            if (!stats) return;

            setStat('total-questions', stats.total);
            setStat('levels-count', stats.levelsCount);

            for (let level = 1; level <= 4; level++) {
                setStat(`level-${level}`, stats.levels[level] || 0);
            }
        }

        return { renderSettings, renderQuestions };
    }

    router.onView((view, root) => {
        if (view !== 'accueil') return;

        const controller = createController(root);

        controller.renderSettings(store.get('settings'));
        controller.renderQuestions(store.get('questions'));

        store.subscribe((state, changed) => {
            if (changed.includes('settings')) controller.renderSettings(state.settings);
            if (changed.includes('questions')) controller.renderQuestions(state.questions);
        });

        store.loadQuestions().catch(() => {
            // Les valeurs de secours écrites dans le HTML restent visibles.
        });
    });
})();
