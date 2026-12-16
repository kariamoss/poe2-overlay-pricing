<p align="center">
  <img src="./assets/icon.png" alt="Icône PoE2 Pricecheck" width="96" />
</p>

<h1 align="center">PoE2 Pricecheck</h1>

<p align="center">
  <strong>Un overlay de price-check rapide, léger et 100 % local pour Path of Exile 2.</strong><br />
  Sans Overwolf, sans publicité, sans compte tiers et habillé dans le style natif du jeu.
</p>

<p align="center">
  <img src="./assets/preview.jpg" alt="Aperçu de PoE2 Pricecheck en jeu" width="480" />
</p>

---

## Pourquoi cet outil ?

* **100 % local et léger** : aucune plateforme lourde en arrière-plan (pas d'Overwolf), pas de pub, pas de télémétrie. L'overlay communique directement avec le marché officiel Path of Exile 2 et les taux de devises `poe.ninja`.
* **Fidèle à Path of Exile 2** : typographie *Fontin*, cartouches teintées par rareté, badges de préfixes/suffixes (`P1`–`S8`, `Frac`, `Imp`, `Σ`) et vraies icônes d'orbes.
* **Adapté à la méta actuelle** : sélectionne automatiquement les affixes qui font réellement la valeur de l'objet sur la ligue en cours, sans avoir besoin de réinstaller l'application à chaque patch.
* **Respectueux des limites du jeu** : cache intégré de 90 secondes, jauge d'utilisation en temps réel et protection automatique pour éviter les blocages temporaires du site de trade.

---

## Fonctionnalités

### Estimation de prix rapide et fiable
* **Fourchette & score de confiance** : affiche le prix estimé, le nombre d'offres trouvées et un indice de confiance (0 à 100 %) en écartant automatiquement les offres aberrantes et les *price-fixers*.
* **Devise réelle du marché** : affiche directement le prix dans la monnaie la plus utilisée pour l'objet (ex. *Chaos*, *Alchemy*, *Exalted* ou *Divine*) avec son équivalent en Exalted, trié du moins cher au plus cher.
* **Mise en vente en 1 clic** : bouton `~price` pour copier instantanément la note de vente dans votre presse-papiers, et bouton `Trade ↗` pour ouvrir la recherche exacte sur le site officiel.
* **Inspection des concurrents (`👁`)** : cliquez sur l'œil d'un palier de prix pour inspecter les objets actuellement en vente sous forme d'infobulle PoE2 (y compris leur qualité et leurs affixes complets).

### Filtres transparents & mode Crafteur
* **Comprendre ce qui est recherché** : les affixes déjà intégrés dans une statistique globale (`pDPS`, résistances totales, vie totale…) sont mis en évidence par un repère (`→ pDPS`, `→ Rés.`, `→ Vie`).
* **Ajustement instantané** : démarre sur les valeurs exactes de votre objet (`Exact`), avec élargissement en un clic (`-5%`, `-10%`, `-15%`) et retour à la sélection automatique (`↺ Auto`).
* **Outils de craft** : filtrez facilement par **Base exacte**, **iLvl**, **Rareté** (`Non-Unique`, `Unique`, `Normal`…) ou **Affixes vides** (*Empty Prefix / Suffix*) pour évaluer une bonne base de craft.
* **Analyseur Recombinateur (`⚗`)** : compare deux objets compatibles de votre historique récent (sans OCR ni requête réseau automatique), propose le Top 3 des combinaisons (`1+1`, `2+1`, `2+2 Risqué`) avec scoring de synergie (`⚡`/`⚠`), permet de tester vos propres affixes et estime à la demande la valeur Trade2 et l'EV net (`% succès`).

### Couverture complète, du leveling à l'Endgame
* **Équipement & Bijoux** : armes (pDPS, eDPS, DPS, APS, Crit normalisés à 20 % de qualité), armures, carquois, anneaux, amulettes, ceintures et joyaux.
* **Uniques & Devises** : estimation directe des orbes, fragments et objets uniques (y compris les petits uniques listés en *Alchemy*).
* **Endgame PoE2** : prise en charge des **Waystones** (Tier, Corrupted, Pack Size, Rarity, Revives…), **Precursor Tablets**, **Reliques Sanctum** et **Charms**.
* **Analyseur de Faveurs Ritual** : valorisation instantanée des **Omens**, clés (`An Audience with the King`, `Head of the King`, `Call of the Shadows`) et piles via `poe.ninja` (`0` requête Trade2), détection automatique du coût en **Tribute** (presse-papiers + OCR Windows ciblé, ou saisie rapide en 1 seconde), calcul `ex / 1 000 Tribute`, verdict adapté au taux `Divine/Exalted` (`Jackpot`, `Rentable`, `Moyen`, `Skip`) et estimation du coût de **Defer** (avec option *Patient Devotion*).
* **Analyseur *The Well of Souls* (`Desecrated`)** : lors d'un `Alt + E` sur un objet *Desecrated* dans le panneau *The Well of Souls* (ou via le bouton `🔮 Scanner Well of Souls`), lecture OCR Windows locale des 3 choix proposés, placement automatique de l'overlay à droite du panneau sans masquer les boutons ni l'inventaire, classement par poids méta avec gains de stats (`+42 Vie`, `+14 eDPS`…) et estimation de prix simulée respectueuse des limites GGG (`★ #1` automatique, autres choix à la demande).

---

## Installation (Windows)

1. Rendez-vous dans la section **[Releases](https://github.com/kariamoss/poe2-pricecheck/releases/latest)** de ce dépôt.
2. Téléchargez le fichier installateur **`PoE2 Pricecheck_x.x.x_x64-setup.exe`**.
3. Lancez l'installateur et suivez les étapes.

> **Avertissement Windows SmartScreen :** l'application étant gratuite et non signée par un certificat commercial, Windows peut afficher *« Windows a protégé votre ordinateur »* au premier lancement. Cliquez sur **Informations complémentaires**, puis sur **Exécuter quand même**.

---

## Utilisation en jeu

### Prérequis
* **Affichage :** lancez Path of Exile 2 en mode **Windowed Fullscreen** (*Plein écran fenêtré*) ou **Windowed** (*Fenêtré*). Le mode plein écran exclusif empêche tout overlay de s'afficher par-dessus le jeu.
* **Langue du jeu :** le client PoE2 doit être en **Anglais** pour que l'outil puisse lire les objets correctement.

### Raccourcis et contrôles

| Action | Contrôle |
| --- | --- |
| **Estimer l'objet sous le curseur** | `Alt + E` |
| **Fermer l'overlay** | `Échap` ou clic en dehors de la fenêtre |
| **Garder la fenêtre ouverte** | Icône **Épingle (`📌`)** en haut à droite |
| **Déplacer la fenêtre** | Cliquer-glisser sur la barre de titre (nom de l'objet) |
| **Naviguer dans les 5 derniers objets** | Boutons `‹ 2/5 ›` dans la barre de titre |
| **Convertisseur rapide (Div / Ex / Chaos)** | Clic sur le taux `1 div = X ex` en pied de page |
| **Ouvrir les réglages** | Icône **Engrenage (`⚙`)** en haut à droite |

L'application reste discrètement accessible dans la zone de notification Windows (icône près de l'horloge) pour être quittée, configurée ou testée à tout moment, et passe automatiquement en **mode veille** lorsque Path of Exile 2 est fermé (raccourci `Alt + E` libéré).

---

## Réglages utiles (`⚙`)

* **Démarrage avec Windows & veille auto** : option activable dès le premier lancement ou dans `⚙ Réglages` (sans droits administrateur). Lorsque PoE2 est fermé, l'overlay reste en veille dans la barre des tâches sans bloquer `Alt + E` ni envoyer de requêtes réseau, puis se réactive automatiquement au lancement du jeu.
* **Échelle de l'interface** : ajustez la taille du texte (`90%`, `100%`, `115%`, `130%`) selon la résolution de votre écran.
* **Style visuel** : choisissez entre le style natif **PoE2 (Fontin)** ou un style **Moderne (Sans-serif)**.
* **Tolérance par défaut** : choisissez la marge appliquée automatiquement à l'ouverture (`Exact 0%`, `-5%`, `-10%` ou `-15%`).
* **Patient Devotion (Ritual)** : divise par deux l'estimation du coût de Deferral Ritual (`×0.5`) si vous avez activé la passive Atlas correspondante.
* **Filtre de devise** : affiche toutes les devises par défaut, avec possibilité de restreindre à `Ex/Div`, `Ex` ou `Div`.
* **Poids de méta** : mis à jour automatiquement toutes les 24 h en arrière-plan pour suivre la méta de la ligue en cours (possibilité aussi de forcer la mise à jour ou d'importer un fichier personnalisé).
* **Alerte de mise à jour** : vérification silencieuse toutes les 24 h des nouvelles versions sur GitHub Releases (badge discret `↑ vX.Y.Z` en pied de page et lien de téléchargement dans `⚙ Réglages`, plus lien *Revoir le guide rapide*).
* **Session Path of Exile (`POESESSID`, optionnel)** : renseigner votre cookie de session vous fait bénéficier des quotas de requêtes authentifiés (plus confortables si vous enchaînez beaucoup de price-checks).

<details>
<summary><strong>Comment récupérer son POESESSID (optionnel)</strong></summary>

1. Connectez-vous sur [pathofexile.com](https://www.pathofexile.com) dans votre navigateur.
2. Appuyez sur `F12` pour ouvrir les outils de développement.
3. Allez dans **Application** (Chrome/Edge) ou **Stockage** (Firefox) → **Cookies** → `https://www.pathofexile.com`.
4. Copiez la valeur de la ligne `POESESSID` et collez-la dans **⚙ Réglages** de l'overlay.

*Votre `POESESSID` est enregistré uniquement sur votre PC et n'est envoyé qu'aux serveurs officiels de `pathofexile.com`. Ne le partagez jamais avec personne.*

</details>

---

## Questions fréquentes

**`Alt + E` ne fait rien quand je survole un objet**
* Vérifiez que Path of Exile 2 est bien en mode **Windowed Fullscreen** (et non en plein écran exclusif).
* Si vous lancez Path of Exile 2 **en tant qu'administrateur**, Windows bloque les raccourcis des programmes classiques par sécurité : lancez également PoE2 Pricecheck en tant qu'administrateur (ou retirez le mode administrateur sur PoE2).

**La jauge en bas à droite monte ou j'ai un message de cooldown**
* Path of Exile limite le nombre de recherches autorisées par minute sur son API officielle. La jauge en bas à droite vous montre votre consommation en temps réel, et le cache de 90 secondes évite de consommer des requêtes si vous revérifiez le même objet.
* Notez que les recherches faites sur le marché intégré du jeu ou sur le site web comptent dans le même quota. Ajouter votre `POESESSID` dans `⚙` permet d'avoir plus de marge.

**Mon jeu est en français, est-ce compatible ?**
* Non, la lecture des objets repose sur les textes anglais du jeu. Il faut passer la langue de Path of Exile 2 en **English**.
