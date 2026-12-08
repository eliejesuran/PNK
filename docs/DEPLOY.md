# Déployer The Swamp sur Cloudflare

Durée : ~1 h la première fois. Rien n'est facturé hors du forfait Workers (recommandé : **Workers Payant**, ≈ 5 $/mois — la page « billets » fait du
calcul de QR, le plan gratuit limite le CPU à 10 ms par requête) et des frais de transaction du prestataire de paiement.

> ⚠️ Ne déploie qu'après avoir répondu aux questions 🔴 de [QUESTIONS.md](QUESTIONS.md) (TVA, identité légale…) : elles s'impriment sur de vraies factures.

## 0. Prérequis
- Compte Cloudflare, `npm install` fait, `npx wrangler login` effectué (une fenêtre de navigateur s'ouvre : tu cliques « Autoriser »).
- **Un nom de domaine** (≈ 10–15 €/an) géré par Cloudflare : pas nécessaire pour développer et tester sur `*.workers.dev`, mais **indispensable avant d'ouvrir la vente** (emails d'expédition, protection du back-office par chemin, confiance des acheteurs).
- Compte Mollie (au nom de l'organisateur légal), en **mode test** d'abord (voir §5).

## 1. Base de données D1 et configuration locale
Le dépôt est public : les identifiants propres à ton compte ne vont **jamais** dans `wrangler.jsonc`. On les met dans `wrangler.local.jsonc`
(copie de `wrangler.jsonc`, **ignorée par git**), utilisée par `npm run deploy` et `npm run db:migrate:remote`.
```bash
npx wrangler d1 create pnk --location weur     # base en Europe de l'Ouest
cp wrangler.jsonc wrangler.local.jsonc          # puis colle le "database_id" affiché dans wrangler.local.jsonc
npm run db:migrate:remote
```
Ne lance **jamais** `seed/dev.sql` en production (données de démonstration).
La configuration de l'installation (raison sociale, adresse, TVA par défaut) se pose avec un fichier **non commité** :
`seed/instance.local.sql` (ignoré par git) puis `npx wrangler d1 execute DB --remote -c wrangler.local.jsonc --file=seed/instance.local.sql`.
Tout reste modifiable ensuite dans *Réglages*.

## 2. Variables (`wrangler.local.jsonc` → `vars`)
| Variable | Valeur |
|---|---|
| `BASE_URL` | `https://billets.tondomaine.be` (sans slash final) |
| `MAIL_FROM` | `The Swamp <billets@tondomaine.be>` |
| `MAIL_DRIVER` | `cloudflare` (défaut) ou `resend` |
| `ACCESS_TEAM_DOMAIN` / `ACCESS_AUD` | voir §4 |
| `PAYMENT_PROVIDER` | `mollie` (défaut) ou `stripe` (ne jamais mettre `mock` en prod : il est refusé) |

Domaine personnalisé : ajoute dans `wrangler.jsonc` : `"routes": [{ "pattern": "billets.tondomaine.be", "custom_domain": true }]`.

## 3. Secrets
```bash
npx wrangler secret put HASH_SECRET -c wrangler.local.jsonc            # openssl rand -hex 32 — OBLIGATOIRE : sans lui, aucun achat n'est accepté en production
npx wrangler secret put BOOTSTRAP_OWNERS -c wrangler.local.jsonc       # emails (séparés par des virgules) des 1ers PROPRIÉTAIRES, ex. toi@exemple.be
                                               # (en secret et non dans wrangler.jsonc : le dépôt est public)
npx wrangler secret put MOLLIE_API_KEY -c wrangler.local.jsonc         # test_… pour essayer, puis live_… pour de vrais paiements (voir §5)
# (seulement si PAYMENT_PROVIDER=stripe : STRIPE_SECRET_KEY et STRIPE_WEBHOOK_SECRET)
# facultatifs : TURNSTILE_SITE_KEY et TURNSTILE_SECRET (voir §7), RESEND_API_KEY
```

## 3 bis. Sans nom de domaine : deux adresses `*.workers.dev`
Sur `*.workers.dev`, Access protège un Worker **entier**, pas un chemin. Pour avoir une billetterie publique et un back-office fermé avant
d'avoir un domaine, on déploie **le même code deux fois**, sur **la même base D1** :

| | Site public | Back-office |
|---|---|---|
| Worker (`name`) | `billets` | `pnk` |
| Adresse | `https://billets.<sous-domaine>.workers.dev` | `https://pnk.<sous-domaine>.workers.dev/admin` |
| Fichier de config (ignoré par git) | `wrangler.public.local.jsonc` | `wrangler.local.jsonc` |
| `SITE_ROLE` | `public` (`/admin`, `/scan`, `/api` répondent 404) | `backoffice` |
| `BASE_URL` | l'adresse **publique** | l'adresse **publique** aussi (liens des billets, emails, retour de paiement) |
| `ACCESS_TEAM_DOMAIN` / `ACCESS_AUD` | vides | ceux de l'application Access |
| Cloudflare Access | **aucun** | *All traffic* |
| `triggers.crons` | `["*/10 * * * *"]` | `[]` (une seule tâche planifiée suffit) |
| Secrets | `HASH_SECRET`, `MOLLIE_API_KEY`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET` | `HASH_SECRET`, `BOOTSTRAP_OWNERS`, `MOLLIE_API_KEY` (pour rembourser) |

**Les secrets sont propres à chaque Worker** : toujours préciser le fichier avec `-c`. `HASH_SECRET` peut être différent d'un Worker à l'autre.

Mise en place :
1. Créer les deux fichiers de configuration (copies de `wrangler.jsonc`) avec les valeurs du tableau et le même `database_id`.
2. `npm run db:migrate:remote` puis `npm run deploy` (déploie les deux dès que `wrangler.public.local.jsonc` existe). La première fois, wrangler demande de
   choisir le sous-domaine `workers.dev`.
3. Protéger **uniquement** le Worker `pnk` : Cloudflare → *Zero Trust* (première fois : nom d'équipe + offre gratuite), puis *Workers & Pages* → `pnk` →
   onglet **Access** → *Protect this Worker behind Access* → **All traffic** → une politique (les emails de l'équipe) → *Apply Access*.
4. Reporter le **domaine d'équipe** (`xxxx.cloudflareaccess.com`) et l'**AUD tag** dans `wrangler.local.jsonc`, puis `npm run deploy`.
5. Poser les secrets (§3), Turnstile compris (§7).
6. Vérifier : l'adresse publique s'ouvre sans connexion et `/admin` y répond « introuvable » ; l'adresse du back-office demande la connexion.

> ⚠️ L'adresse publique est **réellement publique** : toute personne qui la trouve voit les concerts et les coordonnées de l'organisation, et peut
> faire des achats d'essai (clé `test_`). Ces commandes d'essai consomment des **numéros de facture** : avant la première vraie vente, la base doit être
> remise à zéro côté commandes (après sauvegarde).

Une seule adresse, entièrement privée (variante) : ne pas créer `wrangler.public.local.jsonc`, laisser `SITE_ROLE` vide et protéger `pnk` en *All traffic*.
Limite : les notifications de paiement sont alors bloquées par Access ; The Swamp recrée le paiement sans adresse de notification si Mollie la refuse et
confirme au retour de l'acheteur.

Avec un nom de domaine, un seul Worker suffit : `SITE_ROLE` vide, application Access limitée à `/admin*`, `/scan*`, `/api/*` (§4).

## 4. Cloudflare Access (la porte du back-office) — **obligatoire**
Sans ça, `/admin`, `/scan` et `/api/*` répondent **503** (le Worker refuse par sécurité).
1. Zero Trust → Access → Applications → *Add an application* → **Self-hosted**.
2. Domaine : `billets.tondomaine.be`, chemins : `/admin*`, `/scan*`, `/api/*` (trois entrées).
3. Politique *Allow*, deux options :
   - **Recommandée : « Everyone » (tout le monde) avec code à usage unique par email.** The Swamp refuse déjà toute adresse qui n'est pas dans la page *Équipe* : tu ajoutes, suspends ou retires une personne à **un seul endroit**. Vérifie que le code par email est la seule méthode proposée.
   - Ou les emails de l'équipe (ou ton domaine mail) : il faut alors aussi ajouter et retirer chaque personne dans Access, en plus de *Équipe*.
4. Durée de session : **≥ 24 h** (sinon le scanner est déconnecté en pleine soirée → « ERREUR » à l'écran).
5. Récupère l'**Application Audience (AUD) tag** → `ACCESS_AUD`, et ton domaine d'équipe (`xxxx.cloudflareaccess.com`) → `ACCESS_TEAM_DOMAIN`.
6. Rôles et comptes *dans* The Swamp : page **Équipe** (propriétaire / gestionnaire / contrôle), avec suspension et fin d'accès. Access dit **qui** tu es, The Swamp dit **ce que tu peux faire, et jusqu'à quand**.

## 5. Paiement : Mollie (par défaut)
Mollie est une société néerlandaise (UE). Le client paie sur une page Mollie : Bancontact, cartes, Apple Pay, Google Pay, Wero, iDEAL selon ce que tu actives.
1. **Compte** sur mollie.com (pays Belgique), au nom de l'ASBL. Vérification demandée : pièce d'identité des représentants légaux, n° d'entreprise, IBAN.
   Avant de t'engager, **demande au support Mollie qu'une ASBL est bien acceptée** et quels documents fournir.
2. **Clé de test** : Tableau de bord → *Développeurs* → *Clés API* → la clé `test_…` du profil du site. La poser en secret :
   `npx wrangler secret put MOLLIE_API_KEY -c wrangler.local.jsonc` (colle la clé quand il la demande, jamais dans un chat).
3. **Moyens de paiement** : *Paramètres* → *Moyens de paiement* : active Bancontact, cartes, Apple Pay, Google Pay (et Wero / iDEAL). Aucun changement de code.
4. **Notifications** : rien à configurer. The Swamp envoie l'adresse `/webhooks/mollie` avec chaque paiement. Mollie ne signe pas ses notifications : The Swamp relit
   donc toujours le paiement chez Mollie avec ta clé avant d'agir (une fausse requête ne valide rien).
5. **Essais** : en mode test, Mollie affiche une page où tu choisis le résultat (payé, annulé, échoué, expiré). Cartes de test : Visa `4543 4740 0224 9996`,
   Mastercard `2223 0000 1047 9399`, date future et code au hasard. Sans clé `test_`, le tableau de bord The Swamp affiche « Paiements Mollie en mode TEST ».
6. **Vrais paiements** : une fois le compte activé par Mollie, remplace par la clé `live_…` (même commande), puis fais un vrai achat de 1 € et rembourse-le.
Les paiements qui expirent côté The Swamp (réservation de 32 min) sont fermés automatiquement chez Mollie par la tâche planifiée.

*Alternative Stripe* : `PAYMENT_PROVIDER=stripe`, secrets `STRIPE_SECRET_KEY` et `STRIPE_WEBHOOK_SECRET`, webhook `https://…/webhooks/stripe` avec les évènements
`checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`.

## 6. Emails
- **Cloudflare Email Service** : `npx wrangler email sending enable tondomaine.be`, puis `MAIL_FROM` avec une adresse de ce domaine.
  Vérifie dans la doc/le tableau de bord que l'offre est disponible sur ton forfait.
- **Alternative** : `MAIL_DRIVER=resend` + secret `RESEND_API_KEY` + domaine vérifié chez Resend.
- Les emails sont mis en file (`email_outbox`) et réessayés par le cron toutes les 10 min (5 essais).

## 7. (Recommandé) Anti-robots et limites
**Turnstile** (gratuit), la case anti-robots du formulaire d'achat :
1. Tableau de bord Cloudflare → **Turnstile** → *Add widget* : un nom, le **hostname** de la billetterie publique (sans `https://`, par exemple
   `billets.<sous-domaine>.workers.dev`, puis ton domaine quand tu en auras un), mode **Managed**.
2. Cloudflare affiche une **Site Key** et une **Secret Key**. Les poser sur le Worker **public** (coller chaque valeur quand wrangler la demande) :
   ```bash
   npx wrangler secret put TURNSTILE_SITE_KEY -c wrangler.public.local.jsonc
   ```
   ```bash
   npx wrangler secret put TURNSTILE_SECRET -c wrangler.public.local.jsonc
   ```
   (installation à une seule adresse : `-c wrangler.local.jsonc`). Effet immédiat, sans redéployer.
3. Recharger la page d'un concert : la case apparaît au-dessus du bouton *Payer*. Si elle affiche une erreur, vérifier le hostname du widget.

Il faut **les deux** clés : avec une seule, Turnstile est ignoré. Pour essayer en local, Cloudflare fournit des clés de test publiques
(site `1x00000000000000000000AA`, secret `1x0000000000000000000000000000000AA`) à mettre dans `.dev.vars`.

Aussi, avec un domaine : WAF → règle de limitation de débit sur `POST /e/*/checkout` (ex. 20 requêtes/minute/IP) en plus de la limite interne (12/10 min).

## 8. Déployer puis recette
```bash
npm run db:migrate:remote
npm run deploy      # = npm run check, puis déploie wrangler.local.jsonc (et wrangler.public.local.jsonc s'il existe)
```
Recette à faire **en mode test Mollie**, avec toi (je ne peux pas la faire seul) :
- [ ] `https://…/` s'affiche ; `/admin` te demande ta connexion Access puis t'ouvre ; un inconnu est refusé.
- [ ] Réglages renseignés (raison sociale, adresse, n° TVA, TVA, lien CGV) → le bandeau jaune disparaît.
- [ ] Salle + concert créés, publié, visible en FR/EN/NL.
- [ ] Achat de test (page de test Mollie : « payé ») : page de confirmation, **email reçu** (Gmail + Outlook), QR lisible.
- [ ] Apple Pay / Google Pay proposés sur téléphone ; Bancontact (mode test) si activé.
- [ ] Facture : mentions correctes ; **faire valider par le comptable**.
- [ ] Billet imprimé sur ton imprimante : QR scannable.
- [ ] Scanner sur un vrai téléphone (iPhone **et** Android) : OK, « déjà entré », mauvais concert.
- [ ] Remboursement depuis la page d'une commande : Mollie rembourse, billet « ANNULÉ ».
- [ ] Notification : dans le tableau de bord Mollie, l'appel `/webhooks/mollie` est livré (statut 200) sur l'adresse publique (impossible derrière Access « All traffic »).
- [ ] Puis seulement : clé **live**, un vrai achat de 1 €, remboursé.

## 9. Exploitation
- **Sauvegardes** : D1 garde l'historique (Time Travel : `npx wrangler d1 time-travel info pnk`). Export manuel :
  `npx wrangler d1 export pnk --remote --output=sauvegarde.sql` (contient des données personnelles : à stocker avec soin).
- **Paiement qui échoue** : la raison exacte s'affiche en bandeau rouge sur le tableau de bord et sur la fiche de la commande (ligne *Échec*).
- **Journaux** : `npx wrangler tail -c wrangler.public.local.jsonc` (ou `-c wrangler.local.jsonc`). Emails en échec : `SELECT * FROM email_outbox WHERE status != 'sent'` (via `wrangler d1 execute`).
- **Mises à jour** : `git pull && npm install && npm run db:migrate:remote && npm run deploy`.
- Ne modifie jamais une migration déjà appliquée : ajoute `migrations/000N_….sql`.

## Après le renommage en The Swamp

- **Migration 0006** (`migrations/0006_nom_the_swamp.sql`) : elle remplace seulement les valeurs par défaut « PNK » du *nom affiché* et du *préfixe des factures*. Elle part avec `npm run db:migrate:remote` (ou `wrangler d1 migrations apply DB --remote -c wrangler.local.jsonc`).
- **Réglages** (back-office) : vérifie le *Nom affiché* (`The Swamp`) et le *Préfixe des factures* (`SWAMP`). Le premier numéro de facture réel sera `SWAMP-2026-00001` si aucune facture n’a encore été émise.
- **Contact juridique** : renseigne *Email pour les demandes légales* (vide = email de contact). Il apparaît dans les conditions et dans le pied de page.
- **Billets** : le QR code commence désormais par `SWAMP:`. Les billets de test émis avec `PNK:` restent acceptés au scanner.
- **Ressources Cloudflare inchangées** : Workers `pnk` et `billets`, base D1 `pnk`. Les renommer demande de recréer les ressources ; ce n’est pas nécessaire pour le nom affiché.

## Paiements sans commande : rapprochement automatique

Si un paiement arrive chez le prestataire pour une commande que la billetterie ne reconnaît pas (lien jamais enregistré, second paiement, commande déjà réglée…), la notification est relue chez le prestataire :
- le paiement porte la marque de la billetterie et désigne une commande encore ouverte : il la règle (le premier payé gagne, l'ancienne session est fermée) ;
- sinon il est **remboursé automatiquement**.

Chaque décision est dans le journal d'audit (back-office → Journal, actions `payment.*`). Les paiements sans la marque de la billetterie ne sont jamais touchés.

## Migrations à appliquer (décembre 2026)

- `0006` : renommage (valeurs par défaut « PNK » seulement).
- `0007` : suivi des fermetures de paiements expirés (B-05) et verrou des remboursements (B-06). La tâche planifiée termine les remboursements interrompus.
- `0008` : compteur anonyme de pages vues (`page_views`, pixel de suivi). Aucune donnée personnelle ; rien d'autre à configurer.

Vérifier les migrations en attente : `npx wrangler d1 migrations list DB --remote -c wrangler.local.jsonc`.

