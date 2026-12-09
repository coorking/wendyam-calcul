# Wendyam Calcul

Petit site pour calculer les frais de transport aérien ou maritime et préparer les reçus de la commande.

## Utilisation

1. Choisissez **Aérien** ou **Maritime**, puis saisissez le tarif donné par le transporteur.
2. Ajoutez une ligne pour chaque colis : nom, téléphone, commande, prix des articles, poids et/ou CBM.
3. Si une personne a plusieurs colis, répétez son nom et son numéro. Ses commandes et ses montants seront regroupés.
4. Choisissez **Une personne** pour préparer un reçu individuel, ou **Tout le groupe** pour créer le reçu de groupage.
5. Téléchargez le reçu PDF. Le logo Wendyam apparaît en haut et le sceau officiel en bas.
6. Le bouton WhatsApp prépare le texte du reçu ou du récapitulatif. Joignez le PDF téléchargé dans WhatsApp avant de l’envoyer.

Les reçus indiquent le nom, le numéro WhatsApp, la commande, les articles, le transport, les frais en plus et le montant à payer. Les calculs restent dans le navigateur et ne se synchronisent pas. Wendyam Calcul n’envoie pas les données à un serveur ; le bouton WhatsApp ouvre un brouillon que vous choisissez d’envoyer.

## Exemples de reçus

Les reçus PDF sont créés directement par le calculateur avec les informations saisies.

## Calcul du transport

- En avion, le site compare le poids avec le poids calculé à partir du volume, puis retient la mesure la plus élevée.
- En bateau, il compare le CBM avec son équivalent en poids, puis retient la mesure la plus élevée.
- Les équivalences proposées peuvent être changées dans les réglages facultatifs.
- Les frais du groupe peuvent être partagés selon le transport, le prix des articles ou à parts égales.
- Les taxes et droits de douane ne sont pas calculés.

## Hébergement gratuit

### Netlify

Déposez le dossier `fret-partage` sur Netlify. Gardez le dossier `assets` avec les autres fichiers.

### GitHub Pages

Mettez le contenu de `fret-partage` à la racine d’un dépôt GitHub. Dans **Settings → Pages**, choisissez la branche principale et la racine du dépôt. Aucun `npm install` ni compilation n’est nécessaire.
