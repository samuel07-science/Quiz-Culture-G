/**
 * Quiz Culture G — vue du jeu
 * ---------------------------
 * Contrôleur de la vue « jeu », branché sur l'état commun (QuizStore) :
 * - les réglages (difficulté par défaut, points de vie, longueur des manches)
 *   sont lus au démarrage de chaque manche ; s'ils changent depuis la page des
 *   paramètres (ou un autre onglet), l'écran d'accueil du jeu est mis à jour
 *   immédiatement et la manche suivante les applique, sans toucher à une
 *   manche déjà en cours ;
 * - changer la difficulté dans le sélecteur de l'écran d'accueil du jeu met
 *   à jour le réglage « difficulté par défaut » dans l'état commun : la page
 *   des paramètres (radio et aperçu), les autres onglets et les prochaines
 *   manches affichent ou utilisent aussitôt ce nouveau niveau ;
 * - chaque étape de la manche (question, réponses, cœurs, écran final) est
 *   enregistrée dans l'état commun : en changeant de page ou en rechargeant,
 *   la partie reprend exactement là où elle en était ;
 * - « Nouvelle partie » efface la manche enregistrée et revient à l'écran
 *   d'accueil du jeu.
 */
(function () {
    'use strict';

    const store = window.QuizStore;
    const router = window.QuizRouter;
    const config = window.QuizConfig;
    if (!store || !router || !config) return;

    const HEART_PATH = 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5A4.5 4.5 0 0 1 6.5 4c1.74 0 3.41.81 4.5 2.09A6.12 6.12 0 0 1 15.5 4A4.5 4.5 0 0 1 20 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z';
    const FALLBACK_SETTINGS = { difficulty: 1, lives: 3, roundLength: 10 };
    const LOADING_DELAY = 700;

    let controller = null;

    function pluralLives(count) {
        return count > 1 ? 'vies' : 'vie';
    }

    function createController(root) {
        const ui = {
            loading: root.querySelector('#loading-screen'),
            container: root.querySelector('#container'),
            start: root.querySelector('#start-container'),
            startButton: root.querySelector('#start'),
            startInfo: root.querySelector('#start-round-info'),
            question: root.querySelector('#question-container'),
            final: root.querySelector('#final-screen'),
            difficulty: root.querySelector('#difficulty-select'),
            hp: root.querySelector('#hp-wrapper'),
            progress: root.querySelector('#progress'),
            progressBar: root.querySelector('#progress-bar'),
            progressPercent: root.querySelector('#progress-percent'),
            progressContent: root.querySelector('#content'),
            questionContent: root.querySelector('#question-content'),
            choices: root.querySelector('#choices'),
            previous: root.querySelector('#prev-btn'),
            next: root.querySelector('#next-btn'),
            score: root.querySelector('#score'),
            hpStatus: root.querySelector('#hp-status'),
            finalMessage: root.querySelector('#final-message'),
            restart: root.querySelector('#restart'),
        };

        const state = {
            questions: [],
            index: 0,
            answers: new Map(),
            revealed: new Set(),
            difficulty: 1,
            hp: 3,
            maxHp: 3,
            roundLength: 10,
            screen: 'start', // 'start' | 'question' | 'final'
            startedAt: 0,
        };

        /* ------------------------------ Outils ------------------------------ */

        function currentSettings() {
            return store.get('settings') || FALLBACK_SETTINGS;
        }

        function setLoading(isLoading) {
            ui.loading.classList.toggle('hidden', !isLoading);
            ui.loading.setAttribute('aria-busy', String(isLoading));
        }

        function waitForLoadingDelay() {
            return new Promise(resolve => window.setTimeout(resolve, LOADING_DELAY));
        }

        /** Copie mélangée avec l'algorithme de Fisher-Yates. */
        function shuffle(list) {
            const copy = [...list];
            for (let i = copy.length - 1; i > 0; i--) {
                const randomIndex = Math.floor(Math.random() * (i + 1));
                [copy[i], copy[randomIndex]] = [copy[randomIndex], copy[i]];
            }
            return copy;
        }

        /** Cœurs SVG créés sans markup HTML interprétable. */
        function renderHp() {
            ui.hp.replaceChildren();
            const fragment = document.createDocumentFragment();

            for (let i = 0; i < state.maxHp; i++) {
                const heart = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                heart.setAttribute('viewBox', '0 0 24 24');
                heart.setAttribute('class', `hp-heart ${i < state.hp ? 'active' : 'empty'}`);
                heart.setAttribute('aria-hidden', 'true');

                const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
                path.setAttribute('d', HEART_PATH);
                heart.appendChild(path);
                fragment.appendChild(heart);
            }

            ui.hp.appendChild(fragment);
            const label = `${state.hp} point${state.hp > 1 ? 's' : ''} de vie restant${state.hp > 1 ? 's' : ''} sur ${state.maxHp}`;
            ui.hp.setAttribute('aria-label', label);
        }

        /* --------------------------- État commun --------------------------- */

        /** Enregistre la manche en cours dans l'état commun (et le stockage local). */
        function saveSession() {
            if (state.screen === 'start' || state.questions.length === 0) return;

            store.saveGame({
                status: state.screen,
                difficulty: state.difficulty,
                maxHp: state.maxHp,
                hp: state.hp,
                questions: state.questions,
                index: state.index,
                answers: [...state.answers.entries()],
                revealed: [...state.revealed],
                startedAt: state.startedAt,
            });
        }

        /** Génère les options du sélecteur de difficulté (le HTML ne contient aucune option en dur). */
        function renderDifficultyOptions() {
            ui.difficulty.replaceChildren();
            const fragment = document.createDocumentFragment();

            config.DIFFICULTY_LEVELS.forEach(level => {
                const option = document.createElement('option');
                option.value = String(level.value);
                option.textContent = level.label;
                fragment.appendChild(option);
            });

            ui.difficulty.appendChild(fragment);
        }

        /** Résume les réglages courants sur l'écran d'accueil du jeu. */
        function updateStartInfo(settings) {
            if (!ui.startInfo) return;
            const current = settings || currentSettings();
            ui.startInfo.textContent = `Jusqu’à ${current.roundLength} questions · ${current.lives} ${pluralLives(current.lives)} · correction immédiate`;
        }

        /** Aligne l'écran d'accueil du jeu sur les réglages enregistrés. */
        function syncStartScreen() {
            const settings = currentSettings();
            ui.difficulty.value = String(settings.difficulty);
            updateStartInfo(settings);
        }

        /* ------------------------------ Écrans ------------------------------ */

        /** Affiche l'écran d'accueil du jeu et masque les autres écrans. */
        function renderStart() {
            state.screen = 'start';
            ui.start.hidden = false;
            ui.question.hidden = true;
            ui.final.hidden = true;
            syncStartScreen();
        }

        /** Construit uniquement la question actuellement visible. */
        function renderQuestion() {
            const question = state.questions[state.index];
            if (!question) {
                showResults();
                return;
            }

            state.screen = 'question';
            ui.start.hidden = true;
            ui.question.hidden = false;
            ui.final.hidden = true;
            ui.progress.textContent = `Question ${state.index + 1} sur ${state.questions.length}`;
            ui.questionContent.textContent = question.question;
            ui.choices.replaceChildren();

            const answer = state.answers.get(state.index);
            const isRevealed = state.revealed.has(state.index);
            const fragment = document.createDocumentFragment();

            question.choices.forEach((choice, choiceIndex) => {
                const item = document.createElement('li');
                item.className = 'choice';
                item.tabIndex = isRevealed ? -1 : 0;
                item.dataset.index = String(choiceIndex);
                item.setAttribute('role', 'button');
                item.setAttribute('aria-pressed', String(answer === choiceIndex));

                const label = document.createElement('span');
                label.className = 'label';
                label.textContent = String.fromCharCode(65 + choiceIndex);
                const text = document.createElement('span');
                text.className = 'text';
                text.textContent = choice;
                item.append(label, text);

                if (isRevealed) {
                    item.style.pointerEvents = 'none';
                    item.setAttribute('aria-disabled', 'true');
                    if (choiceIndex === question.answer) item.classList.add('correct');
                    if (choiceIndex === answer && answer !== question.answer) item.classList.add('wrong');
                } else if (answer === choiceIndex) {
                    item.classList.add('selected');
                }

                fragment.appendChild(item);
            });

            ui.choices.appendChild(fragment);
            ui.previous.disabled = state.index === 0;
            ui.next.textContent = state.index === state.questions.length - 1 ? 'Terminer' : 'Suivant';
            ui.next.disabled = !isRevealed;
            updateProgress();
            saveSession();
        }

        /** Met à jour la barre de progression de la manche (visuel et accessibilité). */
        function updateProgress() {
            const total = state.questions.length;
            const percent = total ? Math.round((state.revealed.size / total) * 100) : 0;

            ui.progressContent.style.width = `${percent}%`;
            ui.progressBar.setAttribute('aria-valuenow', String(percent));
            ui.progressBar.setAttribute('aria-valuetext', `${percent} % de la manche terminée`);
            if (ui.progressPercent) ui.progressPercent.textContent = `${percent} %`;
        }

        /** Affiche le score, les PV restants et le bilan de la manche. */
        function showResults() {
            state.screen = 'final';
            ui.start.hidden = true;
            ui.question.hidden = true;
            ui.final.hidden = false;

            const total = state.questions.length;
            const score = state.questions.reduce((sum, question, index) =>
                sum + Number(state.answers.get(index) === question.answer), 0);

            ui.score.textContent = `Vous avez obtenu ${score} / ${total}`;
            ui.hpStatus.textContent = `PV restants : ${state.hp} / ${state.maxHp}`;
            ui.finalMessage.textContent = state.hp <= 0
                ? 'Partie terminée : vos PV sont à zéro.'
                : score === total
                    ? 'Parfait ! Toutes les réponses sont correctes.'
                    : score >= total / 2
                        ? 'Bonne performance !'
                        : 'La prochaine partie sera meilleure.';

            saveSession();
        }

        /* ------------------------------ Actions ------------------------------ */

        /** Prépare une nouvelle manche avec les réglages actuels. */
        function startGame() {
            const settings = currentSettings();
            const requested = Number(ui.difficulty.value);
            const difficulty = Number.isInteger(requested) && requested >= 1 && requested <= 4
                ? requested
                : settings.difficulty;

            const pool = shuffle((store.getQuestions() || []).filter(question =>
                Number(question.difficulty) === difficulty
            ));
            const questionCount = Math.min(settings.roundLength, pool.length);

            if (questionCount === 0) {
                ui.container.textContent = '';
                const message = document.createElement('p');
                message.className = 'error';
                message.textContent = 'Aucune question disponible pour cette difficulté.';
                ui.container.appendChild(message);
                return;
            }

            state.questions = pool.slice(0, questionCount);
            state.index = 0;
            state.answers.clear();
            state.revealed.clear();
            state.difficulty = difficulty;
            state.maxHp = settings.lives;
            state.hp = settings.lives;
            state.roundLength = settings.roundLength;
            state.startedAt = Date.now();
            state.screen = 'question';

            renderHp();
            renderQuestion();
        }

        /** Enregistre une réponse, révèle la correction et retire un PV si besoin. */
        function selectChoice(choiceIndex) {
            const question = state.questions[state.index];
            if (!question || state.revealed.has(state.index)) return;
            if (choiceIndex < 0 || choiceIndex >= question.choices.length) return;

            state.answers.set(state.index, choiceIndex);
            state.revealed.add(state.index);

            if (choiceIndex !== question.answer) {
                state.hp = Math.max(0, state.hp - 1);
                renderHp();
            }

            renderQuestion();

            if (state.hp <= 0) {
                window.setTimeout(() => {
                    if (state.screen === 'question' && state.hp <= 0) showResults();
                }, 350);
            }
        }

        /** Revient à la question précédente pour revoir une correction. */
        function goToPrevious() {
            if (state.index === 0) return;
            state.index--;
            renderQuestion();
        }

        /** Passe à la question suivante ou affiche le résultat final. */
        function next() {
            if (state.index === state.questions.length - 1) {
                showResults();
                return;
            }
            state.index++;
            renderQuestion();
        }

        /** Efface la manche en cours et revient à l'écran d'accueil du jeu. */
        function restart() {
            const settings = currentSettings();

            store.clearGame();
            state.questions = [];
            state.index = 0;
            state.answers.clear();
            state.revealed.clear();
            state.startedAt = 0;
            state.difficulty = settings.difficulty;
            state.maxHp = settings.lives;
            state.hp = state.maxHp;

            renderHp();
            updateProgress();
            ui.container.replaceChildren();
            renderStart();
        }

        /** Reprend une manche enregistrée (changement de page, rechargement…). */
        function restoreSession(session) {
            state.questions = session.questions.map(question => ({
                ...question,
                choices: [...question.choices],
            }));
            state.index = session.index;
            state.answers = new Map(session.answers);
            state.revealed = new Set(session.revealed);
            state.difficulty = session.difficulty;
            state.maxHp = session.maxHp;
            state.hp = session.hp;
            state.roundLength = session.questions.length;
            state.startedAt = session.startedAt;
            state.screen = session.status;

            renderHp();

            if (session.status === 'final' || session.hp <= 0) showResults();
            else renderQuestion();
        }

        /* ---------------------------- Événements ---------------------------- */

        function bindUI() {
            ui.startButton.addEventListener('click', startGame);
            ui.previous.addEventListener('click', goToPrevious);
            ui.next.addEventListener('click', next);
            ui.restart.addEventListener('click', restart);

            // Le sélecteur de difficulté de l'écran d'accueil du jeu n'est pas
            // qu'un choix ponctuel : il modifie le réglage « difficulté par
            // défaut » de l'état commun. La page des paramètres, l'accueil et
            // les autres onglets abonnés sont aussitôt mis à jour.
            ui.difficulty.addEventListener('change', () => {
                const chosen = Number(ui.difficulty.value);
                if (!Number.isInteger(chosen)) return;
                store.updateSettings({ difficulty: chosen });
            });

            // Un seul écouteur pour tous les choix, y compris ceux recréés à chaque question.
            ui.choices.addEventListener('click', event => {
                const choice = event.target.closest('.choice');
                if (choice) selectChoice(Number(choice.dataset.index));
            });

            ui.choices.addEventListener('keydown', event => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                const choice = event.target.closest('.choice');
                if (!choice) return;
                event.preventDefault();
                selectChoice(Number(choice.dataset.index));
            });

            // Raccourcis clavier : seulement quand la vue jeu est celle affichée,
            // pendant une question, et hors champs de saisie.
            window.addEventListener('keydown', event => {
                if (router.current() !== 'jeu') return;
                if (ui.question.hidden || state.screen !== 'question') return;
                if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;

                const target = event.target;
                const tag = target && target.tagName;
                if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || (target && target.isContentEditable)) return;

                if (/^[1-4]$/.test(event.key)) {
                    selectChoice(Number(event.key) - 1);
                } else if (event.key === 'ArrowRight' && !ui.next.disabled) {
                    event.preventDefault();
                    next();
                } else if (event.key === 'ArrowLeft' && !ui.previous.disabled) {
                    event.preventDefault();
                    goToPrevious();
                }
            });

            // Les réglages changent (page Paramètres, autre onglet…) : on met à
            // jour l'écran d'accueil du jeu sans toucher à la manche en cours.
            store.subscribe((snapshot, changed) => {
                if (!changed.includes('settings')) return;

                updateStartInfo(snapshot.settings);
                if (state.screen === 'start') {
                    ui.difficulty.value = String(snapshot.settings.difficulty);
                }
            });
        }

        async function init() {
            bindUI();
            renderDifficultyOptions();

            const settings = currentSettings();
            state.difficulty = settings.difficulty;
            state.maxHp = settings.lives;
            state.hp = state.maxHp;
            renderHp();
            updateStartInfo(settings);
            ui.difficulty.value = String(settings.difficulty);

            setLoading(true);

            try {
                await Promise.all([store.loadQuestions(), waitForLoadingDelay()]);
            } catch (error) {
                console.error(error);
                ui.container.textContent = '';
                const message = document.createElement('p');
                message.className = 'error';
                const detail = error && error.message && !/fetch/i.test(error.message)
                    ? error.message
                    : 'impossible de charger les questions';
                message.textContent = `Erreur : ${detail}`;
                ui.container.appendChild(message);
                setLoading(false);
                return;
            }

            const session = store.get('game');
            if (session) restoreSession(session);
            else renderStart();

            setLoading(false);
        }

        return { init };
    }

    router.onView((view, root) => {
        if (view !== 'jeu' || controller) return;
        controller = createController(root);
        controller.init();
    });
})();
