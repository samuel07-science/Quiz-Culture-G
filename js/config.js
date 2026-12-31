/**
 * Quiz Culture G — configuration partagée
 * ---------------------------------------
 * Centralise les réglages du jeu (utilisés par l'accueil, le jeu et la page
 * de paramètres) ainsi que la gestion du thème clair / sombre.
 *
 * Ce fichier est chargé dans le <head> de chaque page : il applique le thème
 * avant l'affichage du body pour éviter tout clignotement.
 */
(function () {
    'use strict';

    const STORAGE_KEY = 'quiz-culture-g:settings';
    const THEME_KEY = 'theme';

    /** Valeurs par défaut d'une nouvelle partie. */
    const DEFAULTS = Object.freeze({
        difficulty: 1,
        lives: 3,
        roundLength: 10,
    });

    /** Bornes autorisées pour chaque réglage. */
    const LIMITS = Object.freeze({
        difficulty: { min: 1, max: 4 },
        lives: { min: 1, max: 5 },
        roundLength: { min: 5, max: 20 },
    });

    /**
     * Les quatre niveaux de difficulté, dans l'ordre d'affichage.
     * C'est la seule source de vérité : les listes déroulantes du jeu, les
     * options de la page Paramètres et les cartes de l'accueil sont générées
     * à partir de ce tableau par le JavaScript.
     */
    const DIFFICULTY_LEVELS = Object.freeze([
        Object.freeze({ value: 1, label: 'Facile', description: 'Pour se mettre en jambes.' }),
        Object.freeze({ value: 2, label: 'Normal', description: 'Le bon équilibre.' }),
        Object.freeze({ value: 3, label: 'Difficile', description: 'Pour les plus cultivés.' }),
        Object.freeze({ value: 4, label: 'Épique', description: 'Réservé aux plus courageux.' }),
    ]);

    const DIFFICULTY_LABELS = Object.freeze(
        DIFFICULTY_LEVELS.reduce((labels, level) => {
            labels[level.value] = level.label;
            return labels;
        }, {})
    );

    const THEME_COLORS = Object.freeze({
        light: '#e8f1e0',
        dark: '#04110a',
    });

    function clamp(value, min, max) {
        return Math.min(max, Math.max(min, value));
    }

    function toInteger(value, fallback) {
        const parsed = Number.parseInt(value, 10);
        return Number.isFinite(parsed) ? parsed : fallback;
    }

    /** Ramène n'importe quel objet de réglages dans des bornes valides. */
    function normalize(raw) {
        const source = raw && typeof raw === 'object' ? raw : {};

        return {
            difficulty: clamp(
                toInteger(source.difficulty, DEFAULTS.difficulty),
                LIMITS.difficulty.min,
                LIMITS.difficulty.max
            ),
            lives: clamp(
                toInteger(source.lives, DEFAULTS.lives),
                LIMITS.lives.min,
                LIMITS.lives.max
            ),
            roundLength: clamp(
                toInteger(source.roundLength, DEFAULTS.roundLength),
                LIMITS.roundLength.min,
                LIMITS.roundLength.max
            ),
        };
    }

    /** Lit les réglages enregistrés, ou retourne les valeurs par défaut. */
    function load() {
        try {
            const stored = window.localStorage.getItem(STORAGE_KEY);
            return stored ? normalize(JSON.parse(stored)) : { ...DEFAULTS };
        } catch (error) {
            console.warn('Quiz Culture G : réglages illisibles, valeurs par défaut utilisées.', error);
            return { ...DEFAULTS };
        }
    }

    /** Enregistre des réglages valides et retourne la version normalisée. */
    function save(settings) {
        const normalized = normalize(settings);
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(normalized));
        } catch (error) {
            console.warn('Quiz Culture G : impossible d’enregistrer les réglages.', error);
        }
        return normalized;
    }

    /** Efface les réglages enregistrés et retourne les valeurs par défaut. */
    function reset() {
        try {
            window.localStorage.removeItem(STORAGE_KEY);
        } catch (error) {
            console.warn('Quiz Culture G : impossible de réinitialiser les réglages.', error);
        }
        return { ...DEFAULTS };
    }

    function isDefault(settings) {
        const normalized = normalize(settings);
        return normalized.difficulty === DEFAULTS.difficulty
            && normalized.lives === DEFAULTS.lives
            && normalized.roundLength === DEFAULTS.roundLength;
    }

    /* ----------------------------- Thème ----------------------------- */

    function readStoredTheme() {
        try {
            const value = window.localStorage.getItem(THEME_KEY);
            return value === 'dark' || value === 'light' ? value : null;
        } catch (error) {
            return null;
        }
    }

    function systemTheme() {
        const prefersDark = typeof window.matchMedia === 'function'
            && window.matchMedia('(prefers-color-scheme: dark)').matches;
        return prefersDark ? 'dark' : 'light';
    }

    function preferredTheme() {
        return readStoredTheme() || systemTheme();
    }

    function syncThemeColor(theme) {
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', THEME_COLORS[theme]);
    }

    function applyTheme(theme) {
        const normalized = theme === 'dark' ? 'dark' : 'light';
        document.documentElement.classList.toggle('dark', normalized === 'dark');
        syncThemeColor(normalized);
        return normalized;
    }

    function saveTheme(theme) {
        const applied = applyTheme(theme);
        try {
            window.localStorage.setItem(THEME_KEY, applied);
        } catch (error) {
            console.warn('Quiz Culture G : impossible d’enregistrer le thème.', error);
        }
        return applied;
    }

    function currentTheme() {
        return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
    }

    // Applique le thème choisi (ou celui du système) dès le chargement de l'en-tête.
    applyTheme(preferredTheme());

    window.QuizConfig = Object.freeze({
        STORAGE_KEY,
        THEME_KEY,
        DEFAULTS,
        LIMITS,
        DIFFICULTY_LEVELS,
        DIFFICULTY_LABELS,
        normalize,
        load,
        save,
        reset,
        isDefault,
        theme: Object.freeze({
            apply: applyTheme,
            save: saveTheme,
            current: currentTheme,
            preferred: preferredTheme,
        }),
    });
})();
