# FinitoXD

Votre ciné-club à deux : films, séries, courts-métrages, documentaires et animés, avec notes, critiques, journal et watchparties.

Tout le monde peut lire le site, vous seuls pouvez le modifier, chacun avec son pseudo et son mot de passe. Un seul compte GitHub suffit.

## Mise en ligne

1. Sur GitHub : **New repository**, nom `finitoxd`, **Public**, puis **Create repository**.
2. Clique sur **uploading an existing file** et glisse **le contenu** de ce dossier (pas le dossier lui-même). `index.html` doit être à la racine. Clique sur **Commit changes**.
3. **Settings > Pages** : source **Deploy from a branch**, branche **main**, dossier **/ (root)**, **Save**.

Quelques minutes plus tard, le site est sur `https://TON-PSEUDO-GITHUB.github.io/finitoxd/`.

## Créer vos deux comptes

À faire une fois, par la personne qui a créé le dépôt :

1. Ouvre le site et clique sur **Se connecter**. La fenêtre « Première installation » s'ouvre.
2. Crée le jeton GitHub avec le lien affiché. Limite-le au dépôt `finitoxd` et à lui seul.
3. Choisis ton pseudo et ton mot de passe, puis ceux de ton pote.
4. Envoie-lui l'adresse du site, son pseudo et son mot de passe en privé.

Ensuite, vous vous connectez tous les deux avec pseudo et mot de passe.

- **Mot de passe oublié** : l'autre peut en créer un nouveau dans **profil > Réglages**.
- **Au bout d'un an**, le jeton expire. Le site demande alors un nouveau jeton à la connexion ; vos mots de passe ne changent pas.

## Sécurité

Le jeton est rangé dans le dépôt (`acces.json`), chiffré avec vos mots de passe. Les mots de passe ne sont enregistrés nulle part. Comme le dépôt est public, quelqu'un pourrait télécharger ce fichier et essayer des mots de passe sans limite : prenez-les longs, et jamais identiques à ceux d'un autre site.

Si un mot de passe fuite : change-le, puis supprime le jeton sur GitHub (**Settings > Developer settings > Fine-grained tokens**) et reconnecte-toi avec un nouveau.

## Affiches automatiques

Demandez une clé gratuite sur <https://www.themoviedb.org/settings/api> et collez-la dans **profil > Réglages**. Elle reste dans le navigateur. Sans clé, les fiches se remplissent à la main.

## Animations et musique

Certaines fiches ont une animation de fond de 10 secondes (`js/anim.js`) et une musique originale (`js/sound.js`). Sur la fiche, trois boutons : **Masquer la fiche** pour voir l'animation en plein écran, **Couper le son** et **Masquer l'animation**. Vos choix sont gardés sur votre appareil.

Quand on clique sur un film, son animation joue d'abord en plein écran, puis la fiche apparaît. Un clic, la molette ou Échap l'affiche tout de suite. Avec **Masquer l'animation**, la fiche s'ouvre directement.

## Bon à savoir

- **Tout est public** : notes, critiques, watchparties. Pas d'adresse postale ni de lien d'invitation privé.
- Les données sont dans la branche `donnees`, fichier `bibliotheque.json`. Chaque modification y laisse une trace, donc on peut revenir en arrière.
- Mettre à jour les fichiers du site ne touche ni à vos données ni à vos comptes.
- Un visiteur non connecté peut voir les changements avec environ 5 minutes de retard.

Fiches et affiches : TMDB. Ce site utilise l'API TMDB mais n'est ni approuvé ni certifié par TMDB. Polices Big Shoulders et Instrument Sans, licence SIL Open Font.
