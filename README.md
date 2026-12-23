# MeShop

Plateforme e-commerce B2C mono-boutique (mode, beauté, bijoux) construite sur la stack **MERN**, conformément au SRS MeShop v1.0.

| Dossier | Contenu |
| --- | --- |
| `backend/` | API REST Node.js / Express / Mongoose |
| `frontend/` | SPA React (Vite, Redux Toolkit + RTK Query, React Router, Tailwind CSS v4) |
| `src/` | Prototype statique d'origine (ses photos servent au jeu de données de démo) |

## Démarrage rapide

Prérequis : Node.js ≥ 20. MongoDB est optionnel en développement.

```bash
npm run install:all          # installe racine + backend + frontend
cp backend/.env.example backend/.env
npm run dev                  # API sur :5000 + front sur http://localhost:5173
```

- Si `MONGO_URI` est vide, une base MongoDB embarquée est lancée (données dans `backend/storage/devdb`). Avec un MongoDB local : `MONGO_URI=mongodb://127.0.0.1:27017/meshop`.
- Une base vide est **remplie automatiquement** au démarrage : 16 produits, 4 catégories, des bannières, des codes promo, 14 utilisateurs, 70 commandes sur 12 mois et des avis.
- `npm run seed` réinitialise toutes les données de démo.

| Compte | Email | Mot de passe |
| --- | --- | --- |
| Administrateur | `admin@meshop.com` | `Admin123!` |
| Client | `client@meshop.com` | `Client123!` |

Ces identifiants ne valent qu'en développement. En production, le mot de passe administrateur vient de `SEED_ADMIN_PASSWORD` (12 caractères minimum), sans quoi les données de démo ne sont pas créées.

Codes promo : `BIENVENUE10` (-10 %), `BIJOUX15` (-15 % dès 30 000 FCFA), `MOINS3000` (-3 000 FCFA dès 20 000 FCFA), `NOEL20` (-20 %, du 25 au 31 décembre 2026).

Les prix sont en francs CFA (`CURRENCY=XAF`).

En développement, sans clés Stripe/Razorpay, une **passerelle de paiement simulée** permet de tester tout le tunnel. Elle est toujours désactivée en production. Les emails (bienvenue, réinitialisation, statut de commande avec facture) sont affichés dans la console tant que SMTP n'est pas configuré.

## Fonctionnalités (correspondance SRS)

| Exigence | Implémentation |
| --- | --- |
| §3 Charte & UI | Palette en tokens Tailwind (`frontend/src/index.css`), mobile-first, menu tiroir avec accordéon de catégories, tunnel de paiement en accordéon une colonne, images WebP en lazy-loading |
| §3.3 Page d'accueil | Carrousel hero, grille des catégories, carrousels tendances et nouveautés, ventes flash avec compte à rebours, badges de confiance, témoignages, footer avec newsletter |
| FR-1 Auth | Email/mot de passe + Google OAuth, bcrypt (12 rounds), JWT en cookie HttpOnly/SameSite, mot de passe oublié, profil, adresses multiples |
| FR-2 Catalogue | Variantes avec SKU, prix et stock propres ; recherche plein texte et suggestions ; filtres catégorie, prix (curseur double), note, stock, promo ; tris ; badges de stock |
| FR-3 Panier | Panier invité en localStorage, fusionné au panier du compte à la connexion ; totaux recalculés côté serveur (TVA, livraison, coupon) |
| FR-4 Paiement | Stripe Checkout et Razorpay ; webhook `/api/payments/webhook` vérifié par signature ; facture PDF générée au paiement |
| FR-5 Commandes | Statuts Pending → Processing → Shipped → Delivered / Cancelled, emails automatiques, suivi transporteur, mises à jour groupées côté admin, annulation par le client |
| FR-6 Admin | Portail protégé par rôle : tableau de bord (CA, commandes, utilisateurs actifs, ventes mensuelles, alertes stock), CRUD produits, catégories, bannières, codes promo et clients |
| NFR-1.3 Cache | Redis si `REDIS_URL` est défini, sinon cache mémoire |
| NFR-2 Sécurité | helmet + CSP, express-mongo-sanitize, nettoyage XSS, contrôle d'origine (CSRF), rate limit 100 req / 15 min / IP (+ limite renforcée sur l'auth), aucune donnée de carte sur le serveur |
| NFR-3.2 Scalabilité | API sans état, `Dockerfile` et `docker-compose.yml` |

Le stock est réservé à la création de la commande par décréments atomiques conditionnels (jamais négatif), avec rollback en cas d'échec. Il est remis en stock si le paiement échoue ou si la commande est annulée.

## Configuration des paiements

**Stripe** : renseigner `STRIPE_SECRET_KEY` et `STRIPE_WEBHOOK_SECRET`, puis, en local :

```bash
stripe listen --forward-to localhost:5000/api/payments/webhook
```

Événements traités : `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`, `checkout.session.async_payment_failed`.

**Razorpay** : renseigner `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` et `RAZORPAY_WEBHOOK_SECRET` (webhook `payment.captured`, `payment.failed`, `order.paid` vers la même URL). Razorpay ne fonctionne qu'avec certaines devises (principalement `CURRENCY=INR`).

**Google OAuth** : renseigner `GOOGLE_CLIENT_ID`. Le bouton « Continuer avec Google » n'apparaît que lorsque cette variable est définie.

**Images** : avec les variables `CLOUDINARY_*`, les uploads sont envoyés sur Cloudinary ; sinon ils sont stockés dans `backend/storage/uploads`. Ils sont convertis en WebP dans les deux cas.

## Mise en ligne (Vercel + Render + MongoDB Atlas)

Voir le guide pas à pas : [DEPLOIEMENT.md](DEPLOIEMENT.md).

## Production (Docker)

```bash
JWT_SECRET="une-longue-chaine-aleatoire-de-32-caracteres-min" docker compose up -d --build
# optionnel : données de démo (EFFACE la base existante)
docker compose exec -e SEED_ADMIN_PASSWORD="votre-mot-de-passe-admin" app node src/seed/seed.js
```

L'application (API + SPA) est alors servie sur http://localhost:5000. En production, HTTPS (TLS 1.3, NFR-2.1) est assuré par le reverse proxy ou le load balancer placé devant le conteneur, et les sauvegardes quotidiennes (NFR-3.3) sont gérées au niveau de MongoDB (Atlas ou `mongodump` planifié).

## API

Les principaux endpoints sont ceux du §6 du SRS : `/api/auth/*`, `/api/products`, `/api/cart`, `/api/orders`, `/api/payments/webhook` et `/api/admin/analytics`. On trouve aussi `/api/categories`, `/api/banners`, `/api/cart/quote`, `/api/orders/:id/invoice` et `/api/admin/{orders,products,users,coupons,uploads}`. La définition complète des routes est dans [backend/src/routes/index.js](backend/src/routes/index.js).
