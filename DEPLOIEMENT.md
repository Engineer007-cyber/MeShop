# Mettre MeShop en ligne

## Version vitrine : Vercel seul (réglage actuel)

Pour montrer l'interface sans API ni base de données. Le site contient les produits de démo (`frontend/src/demo`) :
accueil, boutique, recherche, fiches produits et panier fonctionnent. Connexion, inscription, commande et administration sont coupées.

1. Envoyez le code sur GitHub (`git add .`, `git commit`, `git push origin main`).
2. Sur https://vercel.com, connectez-vous avec GitHub, puis **Add New > Project** et choisissez le dépôt MeShop.
3. Ne changez aucun réglage (**Root Directory** reste à la racine) et cliquez sur **Deploy**.
4. Envoyez à vos amis l'adresse principale du site.

Pour la voir sur votre PC : `npm --prefix frontend run dev:vitrine`, puis http://localhost:5174.

# Version complète : Vercel + Render + Atlas

Vos visiteurs ouvrent le site sur **Vercel**. Vercel transmet les appels `/api` et `/uploads` à l'API sur **Render**, qui lit les données dans **MongoDB Atlas**.

Suivez les étapes dans l'ordre. Les noms des boutons peuvent changer un peu selon les versions des sites.
Ne mettez jamais un mot de passe ou une clé dans le code : ils se saisissent uniquement sur Render.

## 1. Envoyer le code sur GitHub

```powershell
git add .
git commit -m "Preparation de la mise en ligne"
git push origin main
```

## 2. MongoDB Atlas (base de données)

1. Créez un compte sur https://www.mongodb.com/atlas, puis un cluster **gratuit** (Free / M0), si possible à Francfort.
2. **Database Access** : créez un utilisateur avec un mot de passe long, seulement des lettres et des chiffres (les symboles comme `@` ou `/` cassent l'adresse).
3. **Network Access** : ajoutez `0.0.0.0/0`. L'API gratuite de Render n'a pas d'adresse fixe ; c'est donc le mot de passe qui protège la base.
4. **Connect > Drivers** : copiez l'adresse, mettez votre mot de passe et ajoutez `meshop` juste avant le `?` :

```text
mongodb+srv://UTILISATEUR:MOT_DE_PASSE@cluster0.xxxxx.mongodb.net/meshop?retryWrites=true&w=majority
```

La base doit être **vide** : elle se remplit seule avec les données de démo au premier démarrage.

## 3. Render (API)

1. Créez un compte sur https://render.com avec GitHub.
2. **New > Blueprint**, puis choisissez le dépôt MeShop. Render lit le fichier `render.yaml`.
   Le dépôt doit être accessible à votre compte GitHub : s'il appartient à un autre compte, connectez-vous avec celui-là.
3. Remplissez les valeurs demandées :

| Variable | Valeur |
| --- | --- |
| `MONGO_URI` | l'adresse Atlas de l'étape 2 |
| `SEED_ADMIN_PASSWORD` | le mot de passe admin de votre choix, **12 caractères minimum** |
| `CLIENT_URL` | `http://localhost:5173` pour l'instant (corrigé à l'étape 5) |
| `STRIPE_SECRET_KEY` | vide pour l'instant (étape 6) |
| `STRIPE_WEBHOOK_SECRET` | vide pour l'instant (étape 6) |

4. Quand le service est actif, copiez son adresse, par exemple `https://meshop-api-ab12.onrender.com`.
5. Ouvrez `https://VOTRE-ADRESSE.onrender.com/api/health` : vous devez voir `"status":"ok"`.

## 4. Vercel (site)

1. Dans `vercel.json`, quittez la version vitrine : remplacez `build:vitrine` par `build`, puis ajoutez ces deux lignes au début de `rewrites`, avec votre adresse Render exacte :

```json
{ "source": "/api/:path*", "destination": "https://VOTRE-ADRESSE.onrender.com/api/:path*" },
{ "source": "/uploads/:path*", "destination": "https://VOTRE-ADRESSE.onrender.com/uploads/:path*" },
```

   Vérifiez-la bien : les connexions de vos clients passent par cette adresse.
2. Envoyez le changement :

```powershell
git add vercel.json
git commit -m "Adresse de l'API"
git push origin main
```

3. Créez un compte sur https://vercel.com avec GitHub, puis **Add New > Project** et choisissez le dépôt.
4. Laissez **Root Directory** à la racine du dépôt (pas `frontend`) et ne changez aucun réglage : tout est dans `vercel.json`. Cliquez sur **Deploy**.
5. Copiez l'adresse principale du site, par exemple `https://meshop.vercel.app`.

## 5. Autoriser le site sur l'API

Sur Render, dans **Environment**, mettez dans `CLIENT_URL` l'adresse Vercel principale, puis enregistrez. L'API redémarre.

Sans cela, la connexion affiche « Origine non autorisée ». Partagez toujours cette adresse principale : les adresses d'aperçu de Vercel ne sont pas autorisées.

## 6. Paiement de test avec Stripe (facultatif)

Sans Stripe, on peut parcourir la boutique et remplir le panier, mais pas terminer une commande.

1. Créez un compte sur https://stripe.com et restez en **mode test** (clé qui commence par `sk_test_`).
2. Créez un webhook vers `https://VOTRE-ADRESSE.onrender.com/api/payments/webhook` avec les événements
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired` et `checkout.session.async_payment_failed`.
3. Sur Render, remplissez `STRIPE_SECRET_KEY` (`sk_test_...`) et `STRIPE_WEBHOOK_SECRET` (`whsec_...`).
4. Vos amis paient avec la carte de test `4242 4242 4242 4242`, une date future et un code quelconque. Aucun argent n'est débité.

## 7. Avant d'envoyer le lien

- Ouvrez le site vous-même : après 15 minutes sans visite, l'API gratuite s'endort et met environ une minute à se réveiller.
- Créez un compte client, puis connectez-vous en admin (`admin@meshop.com` et votre `SEED_ADMIN_PASSWORD`).

## Bon à savoir

- **Photos ajoutées depuis l'admin** : Render les efface à chaque redémarrage. Pour les garder, créez un compte Cloudinary et ajoutez `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` et `CLOUDINARY_API_SECRET` sur Render. Les photos de démo, elles, restent.
- **Mot de passe admin** : `SEED_ADMIN_PASSWORD` ne sert qu'à la création de la base. Ensuite, changez-le depuis votre compte sur le site.
- **Compte `client@meshop.com`** : son mot de passe est public (README). N'y mettez rien de personnel.
- **Emails** : sans `SMTP_*`, aucun email n'est envoyé (donc pas de « mot de passe oublié »).
- **« Données de démo incomplètes »** dans les logs Render : le premier remplissage a été interrompu. Supprimez la base `meshop` dans Atlas, puis redémarrez l'API.
