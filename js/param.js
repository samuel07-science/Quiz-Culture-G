/**
 * Quiz Culture G — vue des paramètres
 * -----------------------------------
 * Le formulaire est construit par le JavaScript à partir de QuizConfig :
 * - les options de difficulté viennent de QuizConfig.DIFFICULTY_LEVELS ;
 * - les bornes (min, max) et les graduations des curseurs viennent de
 *   QuizConfig.LIMITS.
 *
 * Le contrôleur relie ensuite le formulaire à l'état commun (QuizStore) :
 * - préremplit les champs avec les réglages enregistrés ;
 * - met à jour les valeurs affichées et l'aperçu de la prochaine partie ;
 * - enregistre automatiquement chaque modification dès qu'un champ change
 *   (pas de bouton « Enregistrer » à actionner) : chaque autre vue (accueil,
 *   jeu), visible ou masquée, ainsi que les autres onglets, est prévenue
 *   aussitôt ;
 * - le bouton « Réinitialiser » rétablit les valeurs par défaut.
 */
(function () {
    'use strict';

    const store = window.QuizStore;
    const router = window.QuizRouter;
    const config = window.QuizConfig;
    if (!store || !router || !config) return;

    function pluralLives(count) {
        return count > 1 ? 'vies' : 'vie';
    }

    /* ----------------------- Construction du formulaire ----------------------- */

    /** Crée les boutons radio de difficulté à partir de QuizConfig.DIFFICULTY_LEVELS. */
    function buildDifficultyOptions(container) {
        if (!container || container.children.length > 0) return;

        const fragment = document.createDocumentFragment();

        config.DIFFICULTY_LEVELS.forEach(level => {
            const label = document.createElement('label');
            label.className = 'option';

            const input = document.createElement('input');
            input.type = 'radio';
            input.name = 'difficulty';
            input.value = String(level.value);

            const dot = document.createElement('span');
            dot.className = 'option__dot';
            dot.setAttribute('aria-hidden', 'true');

            const body = document.createElement('span');
            body.className = 'option__body';

            const name = document.createElement('span');
            name.className = 'option__name';
            name.textContent = level.label;

            const description = document.createElement('span');
            description.className = 'option__desc';
            description.textContent = level.description;

            body.append(name, description);
            label.append(input, dot, body);
            fragment.appendChild(label);
        });

        container.appendChild(fragment);
    }

    /** Calcule les graduations affichées sous un curseur (4 repères réguliers). */
    function scaleTicks(min, max) {
        const span = max - min;
        if (span <= 0) return [min];
        if (span <= 5) return Array.from({ length: span + 1 }, (_, i) => min + i);

        const intervals = 3;
        const ticks = [];
        for (let i = 0; i <= intervals; i++) ticks.push(Math.round(min + (span * i) / intervals));
        return [...new Set(ticks)];
    }

    /** Pose les bornes d'un curseur et génère ses graduations d'après QuizConfig.LIMITS. */
    function configureRange(input, scale, limits) {
        if (input) {
            input.min = String(limits.min);
            input.max = String(limits.max);
            input.step = '1';
        }

        if (!scale) return;
        scale.replaceChildren();

        const fragment = document.createDocumentFragment();
        scaleTicks(limits.min, limits.max).forEach(tick => {
            const item = document.createElement('span');
            item.textContent = String(tick);
            fragment.appendChild(item);
        });
        scale.appendChild(fragment);
    }

    function createController(root) {
        const form = root.querySelector('#settings-form');
        if (!form) return null;

        // 1. Le HTML du formulaire est construit à partir de la configuration…
        buildDifficultyOptions(form.querySelector('[data-difficulty-options]'));
        configureRange(form.querySelector('#lives'), form.querySelector('[data-range-scale="lives"]'), config.LIMITS.lives);
        configureRange(
            form.querySelector('#round-length'),
            form.querySelector('[data-range-scale="round-length"]'),
            config.LIMITS.roundLength
        );

        // 2. … puis on récupère les éléments désormais présents pour les piloter.
        const difficultyInputs = Array.from(form.querySelectorAll('input[name="difficulty"]'));
        const livesInput = form.querySelector('#lives');
        const roundInput = form.querySelector('#round-length');
        const livesValue = form.querySelector('[data-value="lives"]');
        const livesUnit = form.querySelector('[data-unit="lives"]');
        const roundValue = form.querySelector('[data-value="round-length"]');
        const status = form.querySelector('#settings-status');
        const resetButton = form.querySelector('#reset-settings');
        const previewDifficulty = root.querySelector('#preview-difficulty');
        const previewLives = root.querySelector('#preview-lives');
        const previewRound = root.querySelector('#preview-round');

        function selectedDifficulty() {
            const checked = difficultyInputs.find(input => input.checked);
            return checked ? Number(checked.value) : config.DEFAULTS.difficulty;
        }

        function readForm() {
            return config.normalize({
                difficulty: selectedDifficulty(),
                lives: livesInput.value,
                roundLength: roundInput.value,
            });
        }

        function updateRangeFill(input) {
            const min = Number(input.min);
            const max = Number(input.max);
            const value = Number(input.value);
            const percent = max === min ? 0 : ((value - min) / (max - min)) * 100;
            input.style.setProperty('--fill', `${percent}%`);
        }

        function setStatus(message, isError) {
            status.textContent = message;
            status.classList.toggle('is-error', Boolean(isError));
        }

        /** Affiche l'état du formulaire (valeurs, aperçu, pastilles radio). */
        function updateUI() {
            const settings = readForm();

            livesValue.textContent = String(settings.lives);
            livesUnit.textContent = pluralLives(settings.lives);
            roundValue.textContent = String(settings.roundLength);

            updateRangeFill(livesInput);
            updateRangeFill(roundInput);

            difficultyInputs.forEach(input => {
                const option = input.closest('.option');
                if (option) option.classList.toggle('is-checked', input.checked);
            });

            previewDifficulty.textContent = config.DIFFICULTY_LABELS[settings.difficulty];
            previewLives.textContent = `${settings.lives} ${pluralLives(settings.lives)}`;
            previewRound.textContent = `Jusqu’à ${settings.roundLength} questions`;
        }

        /** Remplit les champs avec des réglages valides puis rafraîchit l'affichage. */
        function fillForm(settings) {
            const normalized = config.normalize(settings);

            difficultyInputs.forEach(input => {
                input.checked = Number(input.value) === normalized.difficulty;
            });
            livesInput.value = String(normalized.lives);
            roundInput.value = String(normalized.roundLength);

            updateUI();
        }

        let statusTimer = 0;

        function announce(message, isError) {
            setStatus(message, isError);
            window.clearTimeout(statusTimer);
            if (!isError) {
                statusTimer = window.setTimeout(() => setStatus(''), 6000);
            }
        }

        /**
         * Enregistre aussitôt les réglages saisis dans l'état commun.
         * Chaque modification (radio, curseur) prévient les autres vues et les
         * autres onglets ; le formulaire est réaligné sur la valeur validée
         * (utile si une valeur hors bornes a été ramenée dans les limites).
         */
        function persist() {
            updateUI();
            return store.updateSettings(readForm());
        }

        function describe(settings) {
            return `${config.DIFFICULTY_LABELS[settings.difficulty]}, `
                + `${settings.lives} ${pluralLives(settings.lives)} et jusqu’à ${settings.roundLength} questions par manche`;
        }

        // Pendant le déplacement d'un curseur : enregistrement immédiat, sans
        // message à chaque pixel ; le message arrive au relâchement (change).
        form.addEventListener('input', () => {
            persist();
        });

        // Fin de modification (radio, curseur relâché) : message de confirmation.
        form.addEventListener('change', () => {
            const saved = persist();
            announce(`Paramètres enregistrés automatiquement : ${describe(saved)}.`);
        });

        // Touche Entrée ou envoi implicite du formulaire : jamais de rechargement.
        form.addEventListener('submit', event => {
            event.preventDefault();
            const saved = persist();
            announce(`Paramètres enregistrés automatiquement : ${describe(saved)}.`);
        });

        resetButton.addEventListener('click', () => {
            const defaults = store.resetSettings();
            fillForm(defaults);
            announce('Paramètres réinitialisés : les réglages par défaut sont de nouveau appliqués.');
        });

        // Un autre onglet (ou une autre source : sélecteur du jeu, etc.) a
        // modifié les réglages : le formulaire et l'aperçu suivent aussitôt.
        store.subscribe((state, changed) => {
            if (!changed.includes('settings')) return;
            fillForm(state.settings);
        });

        fillForm(store.get('settings'));
        return { fillForm, updateUI };
    }

    router.onView((view, root) => {
        if (view !== 'parametres') return;
        createController(root);
    });
})();
