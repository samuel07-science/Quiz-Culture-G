/**
 * Quiz Culture G — vue d'accueil
 * ------------------------------
 * Le HTML de l'accueil ne contient aucune donnée « en dur » : tout ce qui
 * dépend de l'état est généré par ce contrôleur à partir de QuizStore et de
 * QuizConfig.
 *
 * - les cartes des niveaux sont construites à partir de
 *   QuizConfig.DIFFICULTY_LEVELS (nom, description, nombre de questions) ;
 * - les réglages (questions par manche, vies) et les statistiques de
 *   questions.json sont réécrits dès qu'ils changent, même quand la vue
 *   d'accueil est masquée derrière une autre page ;
 * - si questions.json ne peut pas être chargé, le contrôleur affiche des
 *   valeurs de secours calculées côté JavaScript.
 */
(function () {
    'use strict';

    const store = window.QuizStore;
    const router = window.QuizRouter;
    const config = window.QuizConfig;
    if (!store || !router || !config) return;

    /** Valeurs affichées si questions.json est inaccessible (hors ligne sans cache). */
    const FALLBACK_LEVELS = { 1: 43, 2: 81, 3: 53, 4: 25 };
    const FALLBACK_STATS = Object.freeze({
        total: Object.values(FALLBACK_LEVELS).reduce((sum, count) => sum + count, 0),
        levelsCount: config.DIFFICULTY_LEVELS.length,
        levels: FALLBACK_LEVELS,
    });

    function pluralLives(count) {
        return count > 1 ? 'vies' : 'vie';
    }

    function createController(root) {
        function setStat(name, value) {
            root.querySelectorAll(`[data-stat="${name}"]`).forEach(element => {
                element.textContent = String(value);
            });
        }

        /** Génère les cartes des niveaux à partir de QuizConfig.DIFFICULTY_LEVELS. */
        function renderLevels() {
            const list = root.querySelector('[data-levels-list]');
            if (!list || list.children.length > 0) return;

            const fragment = document.createDocumentFragment();

            config.DIFFICULTY_LEVELS.forEach(level => {
                const item = document.createElement('li');
                item.className = `level-card level-card--${level.value}`;

                const badge = document.createElement('span');
                badge.className = 'level-card__badge';
                badge.textContent = `Niveau ${level.value}`;

                const name = document.createElement('h3');
                name.className = 'level-card__name';
                name.textContent = level.label;

                const description = document.createElement('p');
                description.className = 'level-card__desc';
                description.textContent = level.description;

                const count = document.createElement('p');
                count.className = 'level-card__count';
                const value = document.createElement('strong');
                value.dataset.stat = `level-${level.value}`;
                value.textContent = '…';
                count.append(value, ' questions');

                const meter = document.createElement('span');
                meter.className = 'level-card__meter';
                meter.setAttribute('aria-hidden', 'true');
                for (let i = 0; i < 4; i++) meter.appendChild(document.createElement('i'));

                item.append(badge, name, description, count, meter);
                fragment.appendChild(item);
            });

            list.appendChild(fragment);
        }

        /** Rend les valeurs qui dépendent des réglages enregistrés. */
        function renderSettings(settings) {
            setStat('round-length', settings.roundLength);
            setStat('lives', settings.lives);

            root.querySelectorAll('[data-plural="lives"]').forEach(element => {
                element.textContent = pluralLives(settings.lives);
            });
        }

        /** Rend les compteurs calculés à partir de questions.json. */
        function renderQuestions(stats) {
            if (!stats) return;

            setStat('total-questions', stats.total);
            setStat('levels-count', stats.levelsCount);

            config.DIFFICULTY_LEVELS.forEach(level => {
                setStat(`level-${level.value}`, stats.levels[level.value] || 0);
            });
        }

        return { renderLevels, renderSettings, renderQuestions };
    }

    router.onView((view, root) => {
        if (view !== 'accueil') return;

        const controller = createController(root);

        controller.renderLevels();
        controller.renderSettings(store.get('settings'));
        controller.renderQuestions(store.get('questions'));

        store.subscribe((state, changed) => {
            if (changed.includes('settings')) controller.renderSettings(state.settings);
            if (changed.includes('questions')) controller.renderQuestions(state.questions);
        });

        store.loadQuestions().catch(() => {
            // questions.json inaccessible : on affiche les valeurs de secours.
            if (!store.get('questions')) controller.renderQuestions(FALLBACK_STATS);
        });
    });
})();
