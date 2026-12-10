# Wendyam Factures et reçus

Outil simple pour créer une facture ou un reçu, pour une personne ou tout un groupe.

## Utilisation

1. Choisissez **Individuel** ou **Tout le groupe**.
2. Pour la commande, saisissez le montant total des articles et créez la facture.
3. Cochez **Articles payés** pour créer le reçu des articles après paiement.
4. Quand le colis arrive, saisissez le transport et créez sa facture. Cochez **Transport payé** pour créer le reçu après paiement.
5. Téléchargez le PDF ou préparez le message WhatsApp.

Chaque facture et chaque reçu porte sur une seule étape : articles ou transport. Le reçu est disponible après avoir coché le paiement correspondant. Le logo Wendyam apparaît en haut du PDF et le sceau officiel en bas. Les informations saisies restent dans le navigateur utilisé.

## Vérification anti-fraude des PDF

Les PDF officiels portent un code aléatoire et un QR qui ouvre `verifier.html`. La page de vérification ne montre que le type de document, l'étape, le montant, la date et le statut. Elle ne publie ni nom, ni téléphone, ni détail de commande.

Les bibliothèques de connexion et de QR sont servies depuis `assets/vendor/`; le site n'a donc pas besoin de charger ces scripts depuis un CDN externe. Leurs licences MIT sont incluses dans ce dossier.

La création d'un PDF officiel est désactivée tant que le registre central n'est pas configuré et qu'un compte autorisé Wendyam n'est pas connecté. Cela évite de produire un document qui prétend être vérifiable sans qu'il soit inscrit au registre. WhatsApp peut toujours servir à partager le récapitulatif.

### Installer le registre Supabase

1. Crée un projet Supabase gratuit et ouvre son **SQL Editor**.
2. Copie et exécute le contenu de [`supabase/schema.sql`](supabase/schema.sql).
3. Dans **Authentication → Users**, crée le compte email/mot de passe de l'équipe Wendyam. Désactive les inscriptions publiques dans les réglages d'authentification.
4. Copie l'ID UUID de cet utilisateur, puis exécute dans SQL Editor :

   ```sql
   insert into public.wendyam_admins (user_id)
   values ('UUID_DE_L_UTILISATEUR');
   ```

5. Dans les réglages API du projet, copie l'URL du projet et la clé publique `anon` (ou `publishable`). Renseigne-les dans `backend-config.js` :

   ```js
   window.WENDYAM_BACKEND = {
     supabaseUrl: "https://IDENTIFIANT.supabase.co",
     supabaseAnonKey: "CLE_PUBLIQUE"
   };
   ```

6. Dans **Authentication → URL Configuration**, règle **Site URL** sur `https://coorking.github.io/wendyam-calcul/set-password.html` et autorise aussi cette adresse dans **Redirect URLs**. Ajoute également `https://coorking.github.io/wendyam-calcul/` pour le retour à l’outil.
7. Publie de nouveau le site. La clé publique peut être incluse dans le site : les règles RLS du schéma interdisent au public de lire ou d'inscrire directement des documents. **Ne mets jamais une clé `service_role` dans ce fichier.**

Le [plan gratuit Supabase](https://supabase.com/pricing) est disponible pour démarrer, mais ses projets gratuits peuvent être mis en pause après une semaine sans activité. Pour un service de vérification disponible en continu, surveille l'activité du projet ou choisis une offre qui ne met pas le projet en pause.

Une facture inscrite est marquée « paiement non confirmé ». Un reçu n'est émis qu'après confirmation du paiement et son statut public devient « paiement confirmé par Wendyam ». Le registre conserve uniquement des métadonnées de vérification, pas les coordonnées des clients.

## Publication

Le site est composé de fichiers statiques. Aucun `npm install` ni compilation n’est nécessaire. Pour GitHub Pages, publiez la branche `main` depuis la racine du dépôt.
