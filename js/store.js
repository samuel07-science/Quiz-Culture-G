/**
 * Quiz Culture G — état commun réactif
 * ------------------------------------
 * Source de vérité unique partagée par toutes les pages (accueil, jeu,
 * paramètres), y compris celles conservées en arrière-plan par le routeur
 * (js/router.js) :
 *
 *   state = {
 *     settings:  { difficulty, lives, roundLength }  -> localStorage
 *     theme:     'light' | 'dark'                     -> localStorage
 *     game:      partie en cours (ou null)            -> localStorage
 *     route:     dernière vue affichée                -> localStorage
 *     questions: statistiques de questions.json (ou null, non persisté)
 *   }
 *
 * Les vues s'abonnent avec QuizStore.subscribe((state, changed) => ...) et
 * sont prévenues dès qu'une partie de l'état change : immédiatement dans la
 * page courante (vues cachées comprises) et dans les autres onglets grâce à
 * l'événement « storage ». Si la page revient du cache de navigation
 * (bouton Précédent, événement « pageshow »), l'état est relu depuis le
 * stockage local pour ne jamais travailler avec des valeurs périmées.
 *
 * Les réglages et le thème restent enregistrés aux mêmes clés que dans
 * js/config.js : les choix déjà faits par l'utilisateur sont conservés.
 */
(function () {
    'use strict';

    const config = window.QuizConfig;
    if (!config) return;

    const SESSION_KEY = 'quiz-culture-g:session';
    const ROUTE_KEY = 'quiz-culture-g:route';
    const SESSION_VERSION = 1;
    const VIEWS = Object.freeze(['accueil', 'jeu', 'parametres']);
    const MAX_LEVEL = config.DIFFICULTY_LEVELS.length;

    /* ------------------------- Outils de validation ------------------------- */

    function clampInt(value, min, max, fallback) {
        const parsed = Number.parseInt(value, 10);
        if (!Number.isFinite(parsed)) return fallback;
        return Math.min(max, Math.max(min, parsed));
    }

    function isValidQuestion(question) {
        return Boolean(question)
            && typeof question === 'object'
            && typeof question.question === 'string'
            && question.question.length > 0
            && Array.isArray(question.choices)
            && question.choices.length >= 2
            && question.choices.every(choice => typeof choice === 'string')
            && Number.isInteger(question.answer)
            && question.answer >= 0
            && question.answer < question.choices.length
            && Number.isInteger(Number(question.difficulty))
            && Number(question.difficulty) >= config.LIMITS.difficulty.min
            && Number(question.difficulty) <= config.LIMITS.difficulty.max;
    }

    /**
     * Vérifie et remet en forme une session de jeu (partie commencée).
     * Retourne null si la session est inutilisable.
     */
    function normalizeGame(raw) {
        if (!raw || typeof raw !== 'object') return null;

        const status = raw.status === 'final' ? 'final' : raw.status === 'question' ? 'question' : null;
        if (!status) return null;

        if (!Array.isArray(raw.questions) || raw.questions.length === 0) return null;
        if (!raw.questions.every(isValidQuestion)) return null;

        const total = raw.questions.length;
        const maxHp = clampInt(raw.maxHp, config.LIMITS.lives.min, config.LIMITS.lives.max, config.DEFAULTS.lives);
        const hp = clampInt(raw.hp, 0, maxHp, maxHp);
        const index = clampInt(raw.index, 0, total - 1, 0);
        const difficulty = clampInt(
            raw.difficulty,
            config.LIMITS.difficulty.min,
            config.LIMITS.difficulty.max,
            config.DEFAULTS.difficulty
        );

        const answers = Array.isArray(raw.answers)
            ? raw.answers
                .filter(pair =>
                    Array.isArray(pair)
                    && pair.length >= 2
                    && Number.isInteger(pair[0])
                    && pair[0] >= 0
                    && pair[0] < total
                    && Number.isInteger(pair[1])
                    && pair[1] >= 0
                    && pair[1] < raw.questions[pair[0]].choices.length
                )
                .map(pair => [pair[0], pair[1]])
            : [];

        const answerIndexes = new Set(answers.map(pair => pair[0]));
        const revealed = Array.isArray(raw.revealed)
            ? [...new Set(raw.revealed)].filter(i => Number.isInteger(i) && answerIndexes.has(i))
            : [];

        const startedAt = Number.isFinite(Number(raw.startedAt)) ? Number(raw.startedAt) : Date.now();
        const updatedAt = Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : Date.now();

        return {
            version: SESSION_VERSION,
            status,
            difficulty,
            maxHp,
            hp,
            questions: raw.questions.map(question => ({ ...question, choices: [...question.choices] })),
            index,
            answers,
            revealed,
            startedAt,
            updatedAt,
        };
    }

    function readSession() {
        try {
            const stored = window.localStorage.getItem(SESSION_KEY);
            if (!stored) return null;
            return normalizeGame(JSON.parse(stored));
        } catch (error) {
            console.warn('Quiz Culture G : partie enregistrée illisible, elle est ignorée.', error);
            return null;
        }
    }

    /**
     * Lit la dernière vue visitée (accueil, jeu ou parametres), ou null.
     * La valeur de l'onglet courant (sessionStorage) est prioritaire : recharger
     * ou rouvrir la porte d'entrée dans cet onglet retrouve SA dernière vue,
     * sans être perturbé par les autres onglets ouverts. À défaut (nouvel
     * onglet, lancement de l'application installée), on retombe sur la
     * dernière vue enregistrée pour tout le site (localStorage).
     */
    function readRoute() {
        try {
            const local = window.sessionStorage.getItem(ROUTE_KEY);
            if (VIEWS.includes(local)) return local;
        } catch (error) {
            // sessionStorage indisponible : on lit le stockage partagé.
        }

        try {
            const stored = window.localStorage.getItem(ROUTE_KEY);
            if (!stored) return null;
            const parsed = JSON.parse(stored);
            const view = typeof parsed === 'string' ? parsed : parsed && parsed.view;
            return VIEWS.includes(view) ? view : null;
        } catch (error) {
            return null;
        }
    }

    /** Enregistre la vue dans l'onglet courant puis pour tout le site. */
    function writeRoute(view) {
        try {
            window.sessionStorage.setItem(ROUTE_KEY, view);
        } catch (error) {
            // sessionStorage indisponible : le stockage partagé suffit.
        }

        try {
            window.localStorage.setItem(ROUTE_KEY, JSON.stringify({ view, updatedAt: Date.now() }));
        } catch (error) {
            console.warn('Quiz Culture G : impossible d’enregistrer la dernière vue.', error);
        }
    }

    /* ----------------------------- État interne ----------------------------- */

    const state = {
        settings: config.load(),
        theme: config.theme.current(),
        game: readSession(),
        route: readRoute(),
        questions: null,
    };

    const listeners = new Set();
    let questionsPromise = null;
    let allQuestions = null;

    function getState() {
        return {
            settings: { ...state.settings },
            theme: state.theme,
            game: state.game,
            route: state.route,
            questions: state.questions,
        };
    }

    /** Retourne une tranche de l'état (lecture seule : passer par les actions). */
    function get(key) {
        return state[key];
    }

    /** Abonne une vue aux changements. Retourne une fonction de désabonnement. */
    function subscribe(listener) {
        if (typeof listener !== 'function') return () => {};
        listeners.add(listener);
        return () => listeners.delete(listener);
    }

    function notify(changed) {
        if (!changed || changed.length === 0) return;
        const snapshot = getState();

        listeners.forEach(listener => {
            try {
                listener(snapshot, changed);
            } catch (error) {
                console.error('Quiz Culture G : erreur dans un abonné de l’état commun.', error);
            }
        });
    }

    /* ------------------------------ Réglages ------------------------------ */

    /** Fusionne les réglages fournis avec les actuels, les enregistre et prévient tout le monde. */
    function updateSettings(partial) {
        const source = partial && typeof partial === 'object' ? partial : {};
        const merged = { ...state.settings, ...source };
        state.settings = config.save(merged);
        notify(['settings']);
        return state.settings;
    }

    /** Rétablit les réglages par défaut (Facile, 3 vies, 10 questions). */
    function resetSettings() {
        state.settings = config.reset();
        notify(['settings']);
        return state.settings;
    }

    /* -------------------------------- Thème -------------------------------- */

    function setTheme(theme) {
        state.theme = config.theme.save(theme);
        notify(['theme']);
        return state.theme;
    }

    function toggleTheme() {
        return setTheme(state.theme === 'dark' ? 'light' : 'dark');
    }

    /* --------------------------- Partie en cours --------------------------- */

    /** Enregistre la manche en cours pour la retrouver en changeant de page ou en rechargeant. */
    function saveGame(rawGame) {
        const normalized = normalizeGame(rawGame);
        if (!normalized) return null;

        try {
            window.localStorage.setItem(SESSION_KEY, JSON.stringify(normalized));
        } catch (error) {
            console.warn('Quiz Culture G : impossible d’enregistrer la partie en cours.', error);
        }

        state.game = normalized;
        notify(['game']);
        return normalized;
    }

    function clearGame() {
        try {
            window.localStorage.removeItem(SESSION_KEY);
        } catch (error) {
            console.warn('Quiz Culture G : impossible d’effacer la partie en cours.', error);
        }

        if (state.game !== null) {
            state.game = null;
            notify(['game']);
        }
    }

    /* --------------------------- Dernière vue visitée --------------------------- */

    /**
     * Mémorise la vue affichée par le routeur (accueil, jeu, parametres).
     * Au prochain lancement à la racine du site, le routeur rouvrira cette vue.
     */
    function setRoute(view) {
        if (!VIEWS.includes(view)) return state.route;
        if (state.route === view) return state.route;

        state.route = view;
        writeRoute(view);
        notify(['route']);
        return state.route;
    }

    /* ------------------------------- Questions ------------------------------- */

    function computeQuestionStats(list) {
        const levels = {};
        for (let level = 1; level <= MAX_LEVEL; level++) levels[level] = 0;

        let total = 0;
        list.forEach(question => {
            const level = Number(question && question.difficulty);
            if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL) return;
            levels[level] += 1;
            total += 1;
        });

        const levelsCount = Object.values(levels).filter(count => count > 0).length;
        return { total, levelsCount, levels };
    }

    /**
     * Charge questions.json une seule fois pour toutes les vues.
     * En cas d'échec, la promesse en cache est oubliée pour permettre un nouvel essai.
     */
    function loadQuestions() {
        if (questionsPromise) return questionsPromise;

        questionsPromise = fetch('questions.json')
            .then(response => {
                if (!response.ok) throw new Error('impossible de charger les questions');
                return response.json();
            })
            .then(list => {
                if (!Array.isArray(list)) throw new Error('format de questions invalide');
                allQuestions = list;
                state.questions = computeQuestionStats(list);
                notify(['questions']);
                return list;
            })
            .catch(error => {
                questionsPromise = null;
                throw error;
            });

        return questionsPromise;
    }

    function getQuestions() {
        return allQuestions;
    }

    /* ------------------- Synchronisation entre onglets/pages ------------------- */

    window.addEventListener('storage', event => {
        if (event.storageArea && event.storageArea !== window.localStorage) return;

        const isClear = event.key === null;
        const changed = [];

        if (isClear || event.key === config.STORAGE_KEY) {
            state.settings = config.load();
            changed.push('settings');
        }

        if (isClear || event.key === config.THEME_KEY) {
            state.theme = config.theme.apply(config.theme.preferred());
            changed.push('theme');
        }

        if (isClear || event.key === SESSION_KEY) {
            state.game = readSession();
            changed.push('game');
        }

        if (isClear || event.key === ROUTE_KEY) {
            state.route = readRoute();
            changed.push('route');
        }

        notify(changed);
    });

    /**
     * Page restaurée depuis le cache de navigation (bouton Précédent du
     * navigateur après une navigation complète) : le JavaScript n'a pas été
     * rejoué, l'état en mémoire peut donc être plus ancien que le stockage.
     * On relit tout et on prévient les vues.
     */
    window.addEventListener('pageshow', event => {
        if (!event.persisted) return;

        state.settings = config.load();
        state.theme = config.theme.apply(config.theme.preferred());
        state.game = readSession();
        state.route = readRoute();
        notify(['settings', 'theme', 'game', 'route']);
    });

    window.QuizStore = Object.freeze({
        SESSION_KEY,
        ROUTE_KEY,
        getState,
        get,
        subscribe,
        updateSettings,
        saveSettings: updateSettings,
        resetSettings,
        setTheme,
        toggleTheme,
        saveGame,
        clearGame,
        setRoute,
        loadQuestions,
        getQuestions,
    });
})();
