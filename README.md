# Quiz Culture G

Bienvenue dans **Quiz Culture G** ! Ce petit jeu vous invite à faire travailler
votre mémoire, à tester vos connaissances et, surtout, à découvrir de nouvelles
choses sans pression. Choisissez un niveau, prenez le temps de réfléchir et
voyez jusqu'où votre curiosité vous mène.

## Jouer

Le projet ne demande ni installation ni compilation. Comme le jeu charge ses
questions depuis un fichier JSON, ouvrez-le avec un petit serveur local plutôt
qu'en double-cliquant sur `index.html` :

- **Avec Visual Studio Code** : ouvrez le dossier dans l'extension Live Server,
  puis choisissez **Open with Live Server** sur `index.html`.
- **Avec Python** : depuis le dossier du projet, lancez
  `python -m http.server 8000`, puis ouvrez <http://localhost:8000>.

## Comment jouer

1. Choisissez votre niveau de difficulté, de 1 à 4, sur la page du jeu.
2. Sélectionnez **Débuter** : une manche est tirée au hasard parmi les
   questions accessibles à ce niveau (dix questions au maximum par défaut).
3. Cliquez sur une réponse, ou utilisez les touches `1` à `4`. La correction
   s'affiche aussitôt.
4. Chaque erreur coûte un point de vie. La partie s'arrête lorsque tous les
   points de vie sont perdus ; sinon, terminez la manche avec **Suivant**, puis
   découvrez votre résultat. Les boutons **Précédent** et **Suivant** (ou les
   flèches `←` et `→`) permettent de revenir sur une question corrigée.
5. Choisissez **Nouvelle partie** pour rejouer avec une nouvelle sélection.

Le bouton du soleil et de la lune, présent en haut de chaque page, permet de
changer l'apparence du jeu.

## Personnaliser la partie

La page **Paramètres** (`param.html`) permet d'adapter le jeu :

- la **difficulté par défaut**, présélectionnée à l'ouverture du jeu ;
- les **points de vie** (de 1 à 5) ;
- le nombre de **questions par manche** (de 5 à 20).

Les réglages sont enregistrés automatiquement dans le navigateur (stockage
local) dès que vous modifiez un champ : inutile de valider, il n'y a pas de
bouton « Enregistrer ». Ils s'appliquent à chaque nouvelle manche. Le bouton
**Réinitialiser** rétablit les valeurs par défaut : niveau Facile, 3 vies et
10 questions par manche.

Les réglages sont partagés par toutes les pages : dès que vous les modifiez,
l'accueil et le jeu se mettent à jour, y compris s'ils sont ouverts dans un
autre onglet. Changer la difficulté dans le sélecteur de l'écran d'accueil du
jeu modifie lui aussi la difficulté par défaut : la page des paramètres (bouton
radio et aperçu) et les prochaines manches reprennent aussitôt ce niveau. Si
une manche est en cours, elle n'est pas modifiée : les nouveaux réglages
s'appliqueront à la manche suivante.

## Un état partagé et des pages qui restent en vie

Le site reste composé de trois pages (`index.html`, `app.html` et `param.html`),
qui fonctionnent chacune toutes seules si on les ouvre directement. En
naviguant avec les liens du menu, le routeur (`js/router.js`) charge la page
suivante sans recharger l'onglet : la page quittée est simplement masquée et
conservée. Vous retrouvez donc, en revenant sur une page :

- la manche en cours, la question affichée, les cœurs et la progression ;
- les réglages à jour, modifiés en direct depuis n'importe quelle vue ;
- la position de défilement et le focus clavier.

La partie en cours est également enregistrée dans le stockage local : elle
reprend là où vous l'aviez laissée même après un rechargement ou la fermeture
du navigateur. Le bouton **Nouvelle partie** l'efface.

La dernière vue visitée est mémorisée elle aussi. Si vous rouvrez le site par
sa porte d'entrée (la racine `index.html`, ce que fait aussi l'application
installée à son lancement) alors qu'une manche était en cours, vous retombez
directement sur l'écran de jeu tel qu'il était : question affichée, correction,
cœurs et progression — ou sur l'écran de résultat. La mémorisation est propre à
chaque onglet (recharger ou rouvrir la racine dans un onglet retrouve sa
dernière vue sans être perturbé par les autres onglets), avec la dernière vue
du site comme valeur de repli pour un nouvel onglet ou l'application installée.

Toutes les vues lisent et modifient le même état commun (`js/store.js`) :
réglages, thème, questions, partie en cours et dernière vue affichée. Chaque
changement prévient aussitôt les vues abonnées, visibles ou masquées, ainsi que
les autres onglets ouverts. Le thème clair ou sombre est lui aussi synchronisé
entre les onglets.

Le HTML des trois pages ne contient aucune donnée en dur : c'est un squelette
avec des emplacements vides que le JavaScript remplit à partir de
`QuizConfig` (niveaux et limites) et de `QuizStore` (réglages, questions,
session). Les cartes de niveaux, les options de difficulté, les boutons radio,
les bornes et graduations des curseurs, les compteurs et les aperçus sont
générés par `js/home.js`, `js/param.js` et `js/script.js` : modifier
`DIFFICULTY_LEVELS` ou `LIMITS` dans `js/config.js` suffit à mettre les trois
pages à jour.

## Installer le jeu (PWA)

Quiz Culture G est une **application web progressive** : il s'installe comme une
application et fonctionne hors ligne une fois la première visite effectuée.

- **Installer** : ouvrez le site depuis un serveur local
  (<http://localhost:8000>) ou une adresse HTTPS, puis utilisez le bouton
  d'installation proposé par le navigateur (icône d'installation dans la barre
  d'adresse) ou la bannière « Installer Quiz Culture G » qui apparaît quand le
  navigateur le permet. Sur mobile, choisissez « Ajouter à l'écran d'accueil ».
- **Hors ligne** : pages, styles, scripts, polices, images et questions sont
  mis en cache par le service worker (`sw.js`) dès la première visite. Vous
  pouvez ensuite naviguer, jouer et modifier vos paramètres sans connexion.
- **Mise à jour** : les pages et `questions.json` sont d'abord demandées au
  réseau, puis servies depuis le cache si la connexion manque. Les styles,
  scripts, polices et images sont servis instantanément depuis le cache puis
  rafraîchis en arrière-plan dès que le réseau répond (stratégie
  « stale-while-revalidate »). Pour publier une nouvelle version majeure de
  l'application, incrémentez `CACHE_VERSION` dans `sw.js`.
- Le service worker a besoin de `http://localhost` (ou `127.0.0.1`) ou de HTTPS :
  il ne s'active pas si vous ouvrez simplement `index.html` en double-cliquant
  dessus, et le jeu fonctionne alors sans le mode hors ligne.

## Ce que vous trouverez dans le projet

- `index.html` : le squelette de la page d'accueil (présentation, étapes,
  niveaux et chiffres générés par le JavaScript depuis `QuizConfig` et
  `questions.json`).
- `app.html` : le squelette des écrans du jeu (accueil, question, résultat) ;
  les options de difficulté et les textes de manche viennent du JavaScript.
- `param.html` : le squelette des réglages ; options de difficulté, bornes et
  graduations des curseurs sont construites par `js/param.js`.
- `css/styles.css` : la mise en page, les couleurs, les thèmes clair et sombre
  ainsi que les adaptations aux petits écrans.
- `css/fonts.css` et `assets/fonts/` : les polices locales (Fraunces, Manrope
  et Caveat).
- `js/config.js` : les réglages par défaut, les niveaux de difficulté
  (`DIFFICULTY_LEVELS`), les limites (`LIMITS`), leur validation et leur
  enregistrement dans le navigateur, ainsi que le thème clair/sombre (appliqué
  avant l'affichage pour éviter tout clignotement).
- `js/store.js` : l'état commun réactif (réglages, thème, questions, partie en
  cours, dernière vue) partagé par toutes les vues et synchronisé entre les
  onglets.
- `js/router.js` : la navigation sans rechargement qui conserve les pages
  quittées, mémorise la dernière vue et la rouvre à l'ouverture de la porte
  d'entrée, et met à jour l'adresse, le titre et le lien actif du menu.
- `js/ui.js` : les interactions communes (bouton de thème, menu mobile).
- `js/home.js`, `js/param.js` et `js/script.js` : les contrôleurs des vues
  accueil, paramètres et jeu, branchés sur l'état commun.
- `js/pwa.js`, `manifest.webmanifest` et `sw.js` : l'installation de
  l'application et le fonctionnement hors ligne.
- `assets/icons/` : les icônes de l'application (192, 512, maskable et
  apple-touch) ; `assets/images/` : le logo et la capture du jeu.
- `questions.json` : les questions et leurs choix de réponse.

Le jeu est réalisé avec les technologies du navigateur : **HTML, CSS et
JavaScript natifs**, sans framework ni dépendance à installer.

## Ajouter une question

Les questions sont des objets dans le tableau de `questions.json`. Chaque objet
contient l'énoncé, quatre choix, l'index de la bonne réponse (en commençant à
zéro) et un niveau de difficulté de 1 à 4 :

```json
{
  "question": "Quelle planète est surnommée la planète rouge ?",
  "choices": ["Vénus", "Mars", "Jupiter", "Mercure"],
  "answer": 1,
  "difficulty": 1
}
```

Pour que le fichier reste valide, séparez les objets par des virgules, mais
n'ajoutez pas de virgule après le dernier. Pensez aussi à vérifier que
`answer` désigne bien l'un des choix.

## Pour apprendre en explorant

Vous pouvez suivre le parcours d'une réponse dans `js/script.js` : le jeu
sélectionne d'abord les questions du niveau choisi, en mélange l'ordre, puis
affiche les choix et met à jour le score et les points de vie. Les questions
sont construites avec les méthodes du DOM, tandis que leurs textes sont
insérés comme du texte plutôt que comme du HTML.

Amusez-vous bien, et bonne découverte !
