# CLAUDE.md — The Swamp (billetterie, in-house)

> Fichier de travail pour Claude Code. Lis-le en entier avant de toucher au code ; mets-le à jour avant de finir.
> Humain : `README.md`. Décisions en attente : `docs/QUESTIONS.md`. Déploiement : `docs/DEPLOY.md`.

## 0. Règles (non négociables)
- **Dépôt public (AGPL)** : jamais d'email, de nom d'organisation réel, d'adresse, d'identifiant de compte ni de secret dans le code, les docs, les tests ou les messages de commit. Ces données vivent dans `seed/*.local.sql` (ignoré), `wrangler*.local.jsonc` (ignoré), `.dev.vars` (ignoré) et la table `settings`. Les conditions les affichent **depuis les réglages**.
- `npm run check` doit être vert avant tout commit. Message de commit en français, à l'impératif, avec la ligne de co-auteur demandée par la consigne système.
- Ne jamais déployer en production ni créer de ressource Cloudflare / Mollie / Stripe sans demande explicite.
- Ne jamais modifier une migration déjà publiée : en ajouter une (`migrations/000N_*.sql`).
- Ne pas renommer les identifiants techniques : Workers `pnk` et `billets`, base D1 `pnk`, dépôt GitHub `PNK`, URLs `eliejesuran.github.io/PNK/`. Le **nom affiché** est The Swamp.
- **Clés d'idempotence `pnk-checkout-…`, `pnk-refund-…`, `pnk-oversold-…` (Mollie et Stripe) : ne pas renommer.** Un changement de clé peut créer un second paiement.
- Toute chaîne publique passe par `t()` ; ajouter la clé dans `fr.ts` **puis** `en.ts` et `nl.ts` (parité vérifiée par `test/unit.test.ts`).
- CSP stricte : aucun `style=""` ni `<script>` en ligne. Le JS vit dans `public/assets/*.js`.
- Tout changement de logique métier = un test ; un bug corrigé laisse un test de non-régression.
- Ne commite pas sans demande explicite du propriétaire (les modifications de cette passe sont dans l’arbre de travail).

## 1. Commandes
```bash
npm run dev                  # wrangler dev sur http://localhost:8787 (copier .dev.vars.example -> .dev.vars d'abord)
npm run db:reset:local       # LOCAL : supprime l'état local, migrations + données de démo (seed/dev.sql)
npm run db:migrate:local     # migrations locales seules (sans effacer)
npm run check                # tsc --noEmit + vitest (≈ 10 s, 266 tests) + essais du scanner (node --test)
npm run build:assets         # recopie polices Courier Prime + jsQR dans public/assets (fichiers commités)
node scripts/stress.mjs http://127.0.0.1:8787 --seconds 30 --concurrency 20   # charge + stabilité (lecture seule)
npx wrangler d1 migrations apply DB --remote -c wrangler.local.jsonc          # prod : voir docs/DEPLOY.md
```

## 2. Carte du code
| Chemin | Rôle |
|---|---|
| `src/index.tsx` | Assemblage Hono, sécurité, **middleware « formulaire illisible → 400 »**, gardes de rôle, `SITE_ROLE`, 404/500, cron (`runScheduled`) |
| `src/env.ts` | Types des bindings et variables (`Env`, `Vars`, `Role`) |
| `src/ctx.ts` | Langue, réglages, `viewCtx()` (nom affiché, contact juridique, lien des conditions = `/cgu` par défaut) |
| `src/middleware.tsx` | `requireRole(min)` : identité Access → ligne `staff` → rôle |
| `src/lib/auth.ts` | JWT Cloudflare Access (RS256), auth dev sur localhost, `resolveStaff` (refus : inconnu, suspendu, fin d'accès), `isActiveStaff`, `envGaps` |
| `src/lib/security.ts` | CSP, en-têtes, anti-CSRF (Origin / Sec-Fetch-Site), hash d'IP, Turnstile |
| `src/lib/{ids,money,time,qr,text,flash,form}.ts` | codes billets (préfixe QR `SWAMP:`, `PNK:` accepté), centimes / TVA, fuseaux, QR, CSV sûr, flash |
| `src/services/orders.ts` | **Cœur** : `createOrder` (réservation atomique), `startCheckout`, `fulfillOrder`, `refundOrder` (verrou) + `resumeInterruptedRefunds`, `expireStaleOrders`, `closeExpiredProviderSessions` (file, `MAX_CLOSE_ATTEMPTS`), `rateLimited` |
| `src/services/payments/` | `mollie.ts` (défaut), `stripe.ts` (REST + signature), `mock.ts` (dev), `index.ts` (`getProvider`, échoue fermé), `types.ts` (interface, `PaymentRecord`, marque `PAYMENT_APP_TAG` = `swamp`) |
| `src/services/reconcile.ts` | **Paiements inconnus** (B-02) : paiement payé qu'aucune commande ne porte → rattaché à une commande ouverte (le premier payé gagne) ou remboursé (`pnk-stray-…`), décision tracée au journal (`payment.*`) |
| `src/services/audience.ts` | **Pixel de suivi anonyme** : `parsePixel` (valide le type de page et le concert), `countPageView` (un compteur par jour, type et concert existant ; ne lève jamais d'erreur), `audienceStats` (totaux et concerts les plus vus pour le tableau de bord) |
| `src/services/settings.ts` | réglages (table `settings`), `DEFAULT_ORG_NAME` = The Swamp, `DEFAULT_INVOICE_PREFIX` = SWAMP, `legal_email` |
| `src/services/{events,stats,mail,emails,audit,types}.ts` | métier, dashboards, file d'emails, gabarits d'emails (couleurs en ligne, palette The Swamp) |
| `src/legal/` | **Conditions** : `cgu-fr.ts` (référence), `cgu-en.ts`, `cgu-nl.ts`, `types.ts`, `index.ts` (`resolveCgu`, variables `{legal_name}`, `{address}`, `{company_number}`, `{legal_email}`, `{phone}`, `{website}`, `{org_name}`) |
| `src/routes/public.tsx` | accueil, `/cgu`, `/e/:slug`, achat, `/o/:token` (**lecture seule**, B-07), `/o/:token/verify` (POST), facture, annulation, `/q/:code.png`, pixel `/px.gif` (compteur anonyme), faux paiement dev |
| `src/routes/webhooks.ts` | `/webhooks/stripe` (signature + idempotence), `/webhooks/mollie` (id seul, non signé : on relit le paiement chez Mollie) |
| `src/routes/admin.tsx`, `admin-ops.tsx` | back-office : tableau de bord (ventes et audience du site), concerts, salles, commandes, caisse / invités, rapports, réglages, équipe, journal, `/scan`, `/api/scan` |
| `src/views/layout.tsx` | gabarits : `Page` (public), `AdminPage`, `Brand`, `NightToggle`, `Ticker`, footer (raison sociale, BCE, liens) |
| `src/views/public.tsx`, `legal.tsx`, `admin.tsx`, `admin2.tsx`, `errors.tsx` | JSX des pages ; accueil en « fenêtres » (`.win`) |
| `src/i18n/` | `fr.ts` (référence, définit `Dict`), `en.ts`, `nl.ts`, `index.ts` |
| `migrations/` | `0001` schéma ; `0002` petit texte ; `0003` n° d'entreprise ; `0004` `provider_closed` ; `0005` `provider_error` ; `0006` renommage (valeurs par défaut « PNK » seulement) ; **`0007` `provider_close_attempts` (B-05) et `refund_started_at` (B-06)** ; **`0008` `page_views`** (compteur anonyme de pages vues) ; **`0009` comptes d'équipe** (`name`, `note`, `disabled_at`, `access_until`) |
| `public/assets/swamp.css` | toute la mise en page (public, back-office, scanner, impression) |
| `public/assets/theme.js` | mode nuit (`data-theme="night"`, `localStorage` `swamp_theme`) ; chargé bloquant dans `<head>` |
| `public/assets/app.js`, `scan.js` | confirmations, double envoi, quantités, scanner caméra / saisie, vérification automatique d'un paiement en attente (POST, B-07) |
| `public/assets/img/the-swamp-logo.jpeg` | logo web (480 px, copie de `img/logoTheSWMP.jpeg`) |
| `scripts/stress.mjs` | test de charge + stabilité sur une instance lancée |
| `scripts/build-demo-site.py`, `scripts/demo-site/index.html` | démo statique (gh-pages) — ne pas publier sans accord |
| `test/` | `unit`, `flow` (achat), `admin`, `payments-mail`, `mollie` (dont rapprochement B-02), `stripe-webhook` (B-02 Stripe), `hardening` (B-03/B-04), `runtime`, `invariants` (chaos), `qr-decode`, **`legal`** (CGU, revente), **`brand`** (nom, mise en page, CSP, conditions, QR), **`stability`** (rafales, fuzz, charge simulée), **`return-page`** (B-07 : lecture sans effet, vérification en POST), **`audience`** (pixel, tableau de bord) |

## 3. Invariants métier (à ne pas casser)
1. **Argent en centimes (entiers)**, prix TTC, TVA extraite du TTC (`splitVat`). Dates UTC ISO, affichées dans `settings.timezone`.
2. **Pas de survente** : réservation = `INSERT … SELECT` conditionnel (`takenSql`), jamais « lire puis écrire » ; vérifier `meta.changes`. Réservations `pending` : 32 min (`HOLD_MINUTES`) ; Mollie n'expire pas à notre place → `closeExpiredProviderSessions`.
3. **`fulfillOrder` idempotent** (webhook, vérification au retour, cron, double clic). Facture : numéro calculé dans l'UPDATE + `UNIQUE(invoice_year, invoice_seq)`. Paiement reçu après expiration : re-réservation, sinon remboursement automatique.
4. **Échoue fermé** : pas de config Access en prod ⇒ 503 sur le back-office ; `PAYMENT_PROVIDER=mock` refusé hors `ENVIRONMENT=development` ; auth dev seulement sur localhost ; **`HASH_SECRET` absent en prod ⇒ aucun achat accepté (503)**.
5. **CSP stricte** (`style-src 'self'`, `script-src 'self'` + Turnstile). Pas de style ni de script en ligne (testé dans `brand.test.ts`).
6. **i18n** : parité des clés et des `{variables}` entre les trois langues.
7. **Échapper** : JSX échappe ; emails : `esc()` ; CSV : `csvCell` (anti-injection de formules).
8. **En-tête SPDX** en tête de chaque fichier source (`// SPDX-License-Identifier: AGPL-3.0-or-later`).
9. **Données d'installation hors dépôt** (voir §0). Les conditions n'ont **aucune** coordonnée en dur : elles lisent `settings` (`org_legal_name`, `org_address`, `org_company_number`, `legal_email` ou `org_email`, `org_phone`, `org_website`). Une valeur manquante s'affiche « [à renseigner dans les réglages] ».
10. **Conditions** : trois langues de même plan (même nombre d'articles, mêmes variables). Toute modification de texte : mettre à jour `updated` dans `cgu-*.ts` (date affichée sur la page).
11. **Préfixe QR** : `SWAMP:` pour les nouveaux billets ; `PNK:` reste accepté par `normalizeTicketCode` (billets de test émis avant le renommage).
12. **Impression des billets : 2 par page au maximum** (`@media print` dans `swamp.css`).
13. **Marque des paiements** : chaque paiement créé porte `metadata.app = 'swamp'` (Mollie) ou `metadata[app]` (Stripe). Un paiement payé **sans** cette marque n'est jamais remboursé ni rattaché : le compte peut servir à autre chose. Ne jamais retirer la marque.
14. **Paiement inconnu** (webhook sans commande) : relu chez le prestataire (`retrievePayment`), puis rattaché à une commande ouverte (le premier payé gagne, l'ancienne session est fermée) ; sinon remboursé avec la clé `pnk-stray-<id>`. Décision tracée (`payment.linked`, `payment.orphan_refunded`, `payment.duplicate_refunded`, `payment.other_provider_refunded`). Relectures limitées à 120 / 5 min : au-delà, 503 et le prestataire réessaie. Un 404 chez Mollie = identifiant inconnu : 200, pas de nouvel essai.
15. **Paiement créé mais non relié** : `startCheckout` ferme aussitôt la session chez le prestataire (`expireSession`) si la commande ne peut pas être liée.
16. **Remboursement** : verrou `refund_started_at` (5 min) ; ordre : verrou, remboursement chez le prestataire (idempotent, clé `pnk-refund-<id>`), finalisation (billets `void`, commande `refunded`, email). Une finalisation interrompue est reprise par la tâche planifiée (`resumeInterruptedRefunds`). Un refus du prestataire lève le verrou.
17. **Fermeture des paiements expirés** : file triée par `provider_close_attempts` puis id ; après `MAX_CLOSE_ATTEMPTS` (24) la commande n'est plus retentée (trace `payment.close_abandoned`). Un prestataire non configuré compte comme un essai. Un 404 Stripe ou Mollie = rien à fermer.
18. **Lecture sans effet (B-07)** : `GET` et `HEAD` sur `/o/:token` ne changent rien et n'appellent jamais le prestataire. Un paiement en attente se vérifie par `POST /o/:token/verify` (la page le demande toutes les 5 s ; sans JavaScript, un bouton) : au plus 150 vérifications par commande sur 10 minutes, origine contrôlée par `sameOriginOnly`. Toute action qui interroge un prestataire ou change un état est un POST.
19. **Mesure d'audience anonyme (pixel first-party)** : `/px.gif?p=<type>[&e=<concert>]` ajoute une vue à `page_views(day, kind, ref)`. Types : `home`, `event` (concert existant seulement), `cgu`, `order`. Ni adresse IP, ni user-agent, ni référent, ni identifiant, ni témoin ; jamais de jeton de commande dans l'URL ; rien n'est compté si `DNT: 1` ou `Sec-GPC: 1` ; une commande en attente (page qui se rafraîchit) n'est pas comptée. Pas d'outil tiers de mesure sans bandeau de consentement et nouvelle version des CGU (voir `docs/QUESTIONS.md`).
20. **Accès au back-office (comptes d'équipe)** : `resolveStaff` refuse un compte suspendu (`disabled_at`) ou dont la fin d'accès (`access_until`, `AAAA-MM-JJ`, jour inclus, fuseau du site) est passée. Il reste toujours au moins un propriétaire **actif** : `removesLastActiveOwner` refuse toute modification qui le retirerait (y compris soi-même). Suspendre ou échoir un compte n'efface rien : le journal garde ses actions. Le propriétaire ne peut ni se suspendre, ni limiter son propre accès.

## 4. Pièges connus
- **Formulaires illisibles** : `c.req.parseBody()` lève `TypeError` sur un multipart cassé. Le middleware de `src/index.tsx` répond 400 avant les routes. Hono **met en cache** le résultat : relire `parseBody()` ne relit pas le flux.
- `webhooks/*` et `/api/*` sont exclus de ce middleware (signature Stripe = corps brut `text()`).
- **Dans les tests**, un 503 (« mollie non configuré ») est attendu ; le fuzz ne compte que les 500.
- `fetch` global : ne jamais le stocker dans une propriété (« Illegal invocation » sur Workers) — passer une fléchée.
- `c.html(<Comp/>)` n'ajoute pas le doctype : `DOCTYPE` (`layout.tsx`) est injecté.
- JSX : attributs numériques `{120}`, pas `"120"`.
- `Response.text()` retire le BOM UTF-8 : lire `arrayBuffer()` pour tester le BOM des CSV.
- `URL` normalise `/o/../admin` : pour tester un chemin piégé, `..%2f`.
- `@cloudflare/vitest-pool-workers` déprécié → `@cloudflare/vitest-plugin`. Les tests tournent dans workerd : pas de `node:fs` dans `test/*.test.ts`.
- Limiteur de débit par `cf-connecting-ip` ; absent en `wrangler dev` (tous = « unknown »).
- D1 : paramètres `?1`, `?2` numérotés ; `batch()` transactionnel mais `INSERT…SELECT` à 0 ligne ne lève rien.
- Assets de `public/` servis **avant** le Worker (pas nos en-têtes de sécurité) ; cache 5 min (`public/_headers`).
- **Impression : compter les pages avec `grep -a -o "/Count [0-9]*"`** (le marqueur `/Type /Page` compte aussi `/Pages`). Attendu : 1 billet → 1 page, 2 → 1, 3 → 2, 4 → 2. Procédure : `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --no-pdf-header-footer --print-to-pdf=x.pdf http://127.0.0.1:8787/o/TOKEN`.
- Mollie : `Authorization: Bearer` ; montant en chaîne à 2 décimales ; notification = `id=tr_…` seul (non signé : on relit) ; `expiresAt` en lecture seule ; même `Idempotency-Key` + autres paramètres = 400 (d'où `…-sans-webhook`) ; remboursement exige le montant ; CSP `form-action` doit autoriser `https://*.mollie.com`.
- Iframes interdites (`X-Frame-Options: DENY`).
- Shell zsh : `$VAR` ne se découpe pas en mots → passer les listes par `xargs`. Perl : ne pas utiliser `-CSD` quand le motif contient des accents (échecs silencieux).
- `wrangler dev` déjà lancé sur 8787 (serveur local du propriétaire) : le réutiliser, ne pas le tuer.
- Simuler une base en panne dans un test : `{ ...env, DB: proxy }`. **Ne pas utiliser `Object.create(env)`** : des effets de bord incompréhensibles sur les requêtes suivantes ont été observés.
- Tout message d'erreur ou chemin d'URL journalisé passe par `redactForLog` (`lib/text.ts`) : adresses email et jetons `/o/<jeton>` sont masqués (B-04).
- Les notifications Mollie d'identifiants inconnus coûtent un appel API : d'où la limite de relectures (invariant 14). Ne pas la retirer.
- **Lecture sans effet** : ne jamais mettre un appel au prestataire ni un changement d'état dans un `GET` (aperçus de liens et préchargements l'exécutent). Un test qui attend une confirmation passe par le `POST` (voir `return-page.test.ts`).
- **`resetData()`** (`test/helpers.ts`) vide les tables listées : toute nouvelle table utilisée par les tests doit y figurer (ex. `page_views`), sinon les tests se polluent.
- **Compteur de pages vues** : aucune protection contre les robots (chaque requête du pixel écrit une ligne). Il donne une tendance, pas une mesure exacte : ne pas le présenter comme tel.

## 5. Bugs classés (revue de code du 7 décembre 2026)
Sévérités : **Critique** (perte d'argent ou de données, panne) · **Important** (risque réel, correction à planifier) · **Mineur** · **Info** (choix à connaître).

| ID | Sév. | Où | Constat | Statut |
|---|---|---|---|---|
| B-01 | Critique | `src/index.tsx` (middleware) | Un formulaire multipart cassé provoquait une page « Panne » (500) sur toutes les routes POST (`parseBody` non rattrapé). Trouvé par le fuzz. | **Corrigé** : 400 « Formulaire illisible ». Tests `stability.test.ts` |
| B-02 | Important | `src/services/orders.ts` (`startCheckout`), `src/routes/webhooks.ts` | Un paiement payé que plus aucune commande ne portait était acquitté (« ok ») sans rien faire : l'argent restait sans billet. Le lien pouvait aussi manquer après la création chez le prestataire. | **Corrigé** : rapprochement dans `services/reconcile.ts` (rattachement ou remboursement, invariants 13–15) ; fermeture du paiement créé quand le lien échoue. Tests : `mollie.test.ts` (B-02), `stripe-webhook.test.ts` |
| B-03 | Important | `src/lib/security.ts` (`ipHash`) | Sans `HASH_SECRET` en production, le sel de repli public rendait les empreintes d'IP réversibles. `envGaps` le signalait, rien ne bloquait. | **Corrigé** : `ipHash` lève `MissingSecretError` hors développement et l'achat est refusé (503, cause journalisée). Tests : `hardening.test.ts` |
| B-04 | Important | `src/services/mail.ts`, `src/index.tsx`, `src/routes/public.tsx`, `src/services/orders.ts` | Les journaux contenaient des adresses email (pilote d'envoi, erreurs d'envoi) et, dans l'erreur globale, des jetons de commande (`/o/<jeton>`). | **Corrigé** : `redactForLog` partout où un message peut contenir ces données. Tests : `hardening.test.ts` |
| B-05 | Mineur | `src/services/orders.ts` (`closeExpiredProviderSessions`), `src/services/payments/stripe.ts` | `LIMIT 20` sans tri : les paiements qui échouent sans cesse occupaient toute la tranche et bloquaient les autres. Un prestataire non configuré n'était jamais compté. Une session Stripe introuvable (404) était retentée sans fin. | **Corrigé** : file triée par nombre d'essais, abandon après `MAX_CLOSE_ATTEMPTS` (24) avec trace `payment.close_abandoned`, 404 Stripe tenu pour fermé (migration `0007`). Tests : `mollie.test.ts` (B-05) |
| B-06 | Mineur | `src/services/orders.ts` (`refundOrder`) | Le remboursement chez le prestataire était fait **avant** la mise à jour de la base. Un échec entre les deux laissait la commande « payée » avec des billets valides, sans que rien ne la reprenne. | **Corrigé** : verrou de remboursement (`refund_started_at`, 5 min), finalisation idempotente, reprise par la tâche planifiée (`resumeInterruptedRefunds`), levée du verrou si le prestataire refuse. Tests : `mollie.test.ts` (B-06) |
| B-07 | Mineur | `src/routes/public.tsx:180-196` | `GET /o/:token` modifie l'état (appel au prestataire + `fulfillOrder`). Un préchargement de navigateur peut le déclencher. | **Corrigé** : `GET /o/:token` en lecture seule ; vérification en `POST /o/:token/verify` (la page la demande toutes les 5 s, bouton sans JavaScript), 150 par commande sur 10 min, origine contrôlée. Tests : `return-page`, `mollie`, `payments-mail` |
| B-08 | Mineur | `src/routes/admin.tsx:225-232`, `:339` | Deux concerts créés avec le même titre au même moment : contrainte `UNIQUE(slug)` → 500 au lieu d'un message. | Ouvert — rattraper l'erreur d'INSERT |
| B-09 | Mineur | `public/assets/scan.js:127, 152-156` | Les statistiques sont relues toutes les 15 s même onglet caché ; la caméra n'est pas libérée à `pagehide`. | Ouvert |
| B-10 | Mineur | `src/services/orders.ts:84` + `src/routes/admin-ops.tsx` (caisse) | Un staff en caisse « espèces » pouvait vendre une catégorie `online = 0` (NIP). | **Corrigé** (2026-12-09) : une catégorie hors vente en ligne est toujours une invitation gratuite, quel que soit le mode demandé (`POST /admin/door`) ; le formulaire masque alors le mode. Tests : `admin.test.ts` (caisse et invités). À confirmer par le propriétaire. |
| B-11 | Mineur | `src/services/orders.ts:124-136` (`createOrder`) | La commande est insérée avant la réservation ; un crash entre les deux laisse une commande `pending` sans lignes (expire seule). | Ouvert — inoffensif |
| B-12 | Info | `src/services/orders.ts` (`expireStaleOrders`) | Une réservation expirée pendant qu'un acheteur paie chez Mollie est reprise à la confirmation (re-réservation ou remboursement). Comportement voulu. | Accepté |
| B-13 | Info | clés `pnk-…` | Préfixes d'idempotence conservés volontairement (voir §0). | Accepté |
| B-14 | Info | `src/routes/webhooks.ts` (Stripe) | Un événement traité deux fois est rejoué (idempotent). `webhook_events` est écrit après traitement. | Accepté |

Trouvés par le fuzz et les tests de rafale : **un seul 500 réel** (B-01). B-02 à B-04 corrigés le 7 décembre (tests dans `mollie`, `stripe-webhook`, `hardening`). Aucune survente, aucune facture en double, aucun billet en double dans les tests de rafale (60 achats pour 9 places, 50 scans, 20 validations, 5 passages du cron).

## 6. État d'avancement
**Fait et vérifié**
- Nom The Swamp partout (site, back-office, emails, factures, QR, docs). Migration 0006.
- Mise en page calquée sur le site de l'organisation : en-tête, bandeau défilant, fenêtres à ombre décalée, boutons, mode nuit (front et back), footer légal (raison sociale, BCE).
- Conditions générales `/cgu` en FR / EN / NL, remplies depuis les réglages ; `legal_email` réglable.
- `npm run check` vert : tsc, 259 tests vitest, 5 essais scanner.
- B-02 (paiements inconnus), B-03 (HASH_SECRET en prod), B-04 (journaux), B-05 (file de fermeture), B-06 (remboursements interrompus) corrigés, avec tests.
- CGU : revente plafonnée au prix d'achat + frais de transaction, sans aucune marge (règle confirmée par le propriétaire ; texte à faire relire par un avocat) ; pas de note de crédit (décision du propriétaire).
- Charge locale (`scripts/stress.mjs`, wrangler dev, D1 locale) : 21 173 requêtes en 45 s à 50 connexions, 0 erreur 5xx, p95 185 ms. Ce n'est pas une mesure de production.
- Impression : 1, 2, 3, 4 billets → 1, 1, 2, 2 pages.
- B-07 corrigé : lire une page de commande ne touche plus au prestataire ; la vérification est un POST (tests `return-page`).
- Pixel de suivi anonyme (first-party, sans témoin) : compteurs par jour et par type de page (accueil, concert, conditions, commande) ; panneau « Audience du site » au tableau de bord ; CGU art. 18–19 mises à jour (FR/EN/NL).

**En attente du propriétaire** (détail dans `docs/QUESTIONS.md` et `docs/DEPLOY.md`)
- Relecture juridique des conditions (avocat belge) et politique de confidentialité détaillée.
- Compte Mollie de l'ASBL, clé `live_…`, test d'un vrai paiement puis remboursement.
- Domaine d'envoi et Cloudflare Email Service ; rendu des emails.
- Deux déploiements (`npm run deploy`) par le propriétaire ; Access ; `BOOTSTRAP_OWNERS` en secret.
- Réglages de production : nom affiché, préfixe SWAMP, contact juridique, n° BCE, TVA.
- Migrations `0008` (compteur de pages vues) et `0009` (comptes d'équipe) à appliquer en production avant le déploiement.
- Politique Cloudflare Access : choisir « Everyone + code par email » (recommandé, `docs/DEPLOY.md` §4) ou la liste d'emails ; à décider par le propriétaire.
- Outil de mesure tiers (Google Analytics, Meta…) : non ajouté ; il exige un bandeau de consentement et une nouvelle version des CGU.
- Démo gh-pages : régénérer après relecture (`npm run db:reset:local` puis le script) ; ne pas pousser sans accord.

**Prochaines étapes (dev)** : B-08 (course sur le titre des concerts), B-09 (scanner). B-10 attend une décision du propriétaire (NIP vendus en caisse « espèces »).

## 7. Historique court
- 2026-12-04 : premier achat Mollie (mode test), scanner testé sur téléphone, correction « tous les paiements échouent » (`fetch` non lié).
- 2026-12-07 : renommage The Swamp ; nouvelle mise en page ; conditions intégrées ; mode nuit ; migration 0006 ; fuzz et tests de rafale ; script de charge ; revue de code (§5).
- 2026-12-07 (suite) : B-02 à B-04 corrigés avec tests ; revente plafonnée et pas de note de crédit dans les CGU.
- 2026-12-07 (suite) : B-05 et B-06 corrigés avec tests (migration 0007).
- 2026-12-07 (suite) : B-07 corrigé (lecture sans effet, vérification en POST) ; pixel de suivi anonyme et panneau « Audience du site » ; CGU art. 18–19 ; migration 0008.
- 2026-12-07 (suite) : comptes d'équipe : nom, note, suspension / rétablissement, fin d'accès, garde du dernier propriétaire actif (migration 0009, `test/staff.test.ts`).
- 2026-12-09 : caisse : NIP toujours gratuit (plus de doublon « catégorie NIP » + « liste invités ») ; un concert en brouillon figure en caisse, avec invitations gratuites seulement (vente payante après publication) ; les annulés n'y figurent plus. Textes publics : « Bruxelles · Belgique » retiré, formules trop familières réécrites (FR/EN/NL) ; le tutoiement est gardé partout, y compris les emails. Titre de paiement « Paiement confirmé, t’es dedans ». Déployé en production (pnk et billets) le même jour ; migrations 0001–0009 déjà appliquées à la base distante.
