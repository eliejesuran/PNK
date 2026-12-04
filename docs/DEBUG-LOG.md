# Journal de debug

Résultat actuel : `npm run check` → typecheck strict propre, **157 tests** verts (runtime Workers réel + base D1 locale).
`npm audit --omit=dev` : 0 vulnérabilité (les alertes restantes sont dans l'outillage de dev).

## Passe 1 — tests d'intégration au premier lancement
| Bug trouvé | Cause | Correction |
|---|---|---|
| **Pages sans `<!DOCTYPE html>`** (navigateur en mode quirks) | Hono `c.html(<JSX/>)` ne l'ajoute pas | doctype injecté dans les 3 gabarits de page |
| Taux de TVA `"21 %"` refusé | `trim()` avant retrait du `%` | ordre corrigé + test |
| Nettoyage du limiteur de débit sans effet | purge basée sur un numéro de fenêtre mélangeant des durées différentes | colonne `at` + purge par date |
| Un caractère BOM littéral dans `text.ts` | l'outil d'écriture avait décodé `﻿` | remplacé par l'échappement, vérifié |
| Attributs `style=""` en vues (bloqués par la CSP) | oubli | classes CSS ; test « aucun style inline » |
| Attributs JSX `maxlength`/`colspan` en chaînes | typage Hono | nombres |

## Passe 2 — revue et robustesse
| Constat | Correction |
|---|---|
| Un JWT d'algorithme `none` déclenchait une récupération de clés réseau avant d'être rejeté | `algorithms: ['RS256']` imposé (rejet avant tout appel réseau) |
| 20 achats simultanés / 5 places : le limiteur de débit masquait l'issue | test réécrit avec IP distinctes ; **exactement 5 passent**, 0 survente |
| `Response.text()` retire le BOM des CSV | test sur les octets bruts (le BOM est bien envoyé pour Excel) |
| `/o/../admin` normalisé en `/admin` par `URL` | cas de test remplacé (`..%2f`), comportement correct |

## Passe 3 — navigateur réel (wrangler dev + navigateur intégré, desktop + mobile 375 px)
Parcours complet joué à la main : achat 2 Standard + 1 NIP → faux paiement → billets QR → facture → dashboard → scanner.
| Constat | Correction |
|---|---|
| Code du billet coupé sur 2 lignes sous le QR | `white-space: nowrap` + taille |
| Scanner : compteur « — / — » jusqu'au 1er scan | endpoint `GET /api/scan/stats`, chargé à l'ouverture + rafraîchi toutes les 15 s |
| Scanner mobile : liste des concerts tronquée | mise en page en colonne |
| CSS mis en cache 1 h (invisible après modification) | cache assets 5 min (`public/_headers`) |
| Bouton « Payer » resté grisé au retour arrière depuis Stripe (bfcache) | réactivé sur `pageshow` |
| Champ slug refusé par le navigateur avant normalisation serveur | `pattern` retiré |
| Facture caisse sans nom d'acheteur | repli « — » |
Vérifié : aucune erreur ni violation CSP dans la console ; aucune page testée ne déborde horizontalement en mobile ; QR décodés par
jsQR (SVG et PNG) et PNG validé par `file`/`sips`/CRC/zlib.

## Passe 4 — chaos
`test/invariants.test.ts` : 4 graines × 50 tours de jusqu'à 5 opérations **simultanées** (achat, paiement, annulation, expiration, paiement
tardif, remboursement, caisse, invitation, scan) sur des quotas minuscules. Invariants vérifiés à chaque tour : jamais plus de places prises
que le quota ; billets cohérents avec le statut de chaque commande ; factures uniques et sans trou ; pas de facture pour du gratuit ;
codes uniques. Scénarios réellement atteints : commandes payées/remboursées/expirées, **remboursement automatique pour survente**,
3 canaux, scans. Aucune violation.

## Passe 5 — revue de code complète (8 angles : lecture ligne à ligne, comportements supprimés, appelants, réutilisation, simplicité, efficacité, racine du problème, conventions)
| Constat | Correction |
|---|---|
| **Prix débité ≠ prix affiché** si un tarif change entre l'ouverture de la page et la validation | le formulaire embarque le prix vu ; si différent → 409 « Les prix ont changé », rien n'est créé |
| Un propriétaire d'amorçage (`BOOTSTRAP_OWNERS`) retiré de l'équipe était recréé « owner » à sa prochaine visite | l'amorçage ne joue que tant qu'**aucun propriétaire** n'existe |
| Turnstile à moitié configuré (secret sans clé publique) : plus personne ne pouvait acheter | contrôle actif seulement si les DEUX clés existent ; le tableau de bord signale la demi-configuration |
| Remboursement déjà fait chez Stripe (clé d'idempotence expirée, remboursement manuel) : la commande restait « payée » | `charge_already_refunded` = succès : commande remboursée, billets annulés |
| `expires_at` de la session Stripe calculé depuis `created_at` : refus si la création tarde > 1 min | calculé depuis « maintenant » |
| `clean()` laissait passer `\r\n\t` dans les champs d'une ligne (en-têtes d'emails) | aplatis ; l'adresse de facturation reste multi-lignes |
| Un INSERT par billet (jusqu'à 101 instructions) | un seul `INSERT … SELECT … FROM json_each` atomique |
| Accueil : une requête de stock par concert (N+1) | une seule requête groupée |
| `BASE_URL` vide signalé comme manquant alors que le repli est voulu | n'est signalé que s'il contient une valeur d'exemple |
| Code dupliqué (Shell, `Body`/`str`, requête de la page Caisse) | factorisé |
Chaque correction a un test de non-régression (157 tests au total).

## Ajout du fournisseur Mollie (par défaut) — tests dédiés (26 tests)
Vérifiés contre une API Mollie simulée qui contrôle le contenu exact des requêtes : montant en chaîne à 2 décimales, langue belge, adresses de retour/annulation/notification,
Bearer + clé d'idempotence, repli sans notification quand Mollie la refuse (autre clé d'idempotence), remboursement du montant restant (déjà remboursé = rien à envoyer,
409 toléré), fermeture des paiements périmés par la tâche planifiée (une seule fois, réessai si panne), notification forgée ou hors format (ne valide jamais rien,
aucun appel d'API pour un contenu sans rapport), panne de l'API pendant la notification (500 → Mollie réessaie), paiement tardif sans place (remboursement automatique).
Non vérifié en réel : la page de paiement Mollie, Apple Pay / Google Pay / Bancontact, l'acceptation d'une ASBL par Mollie.

## Passe 6 — premier essai réel : tous les paiements échouaient
Symptôme : « Le paiement est momentanément indisponible » à chaque achat sur Cloudflare, alors que tous les tests passaient.
Cause (lue avec `wrangler tail`) : `TypeError: Illegal invocation`. Les fournisseurs Mollie et Stripe gardaient le `fetch` global dans une propriété
puis l'appelaient comme une méthode (`this.fetcher(…)`) ; le runtime Workers le refuse. Les faux `fetch` des tests étaient des fonctions
ordinaires, qui acceptent n'importe quel `this`.
| Correction | Détail |
|---|---|
| Appel de `fetch` | fléchée `(input, init) => fetch(input, init)` ; test `runtime.test.ts` avec un `fetch` aussi strict que celui de Workers (échouait avant la correction) |
| Raison de l'échec invisible | colonne `orders.provider_error` (migration 0005), ligne *Échec* sur la commande, bandeau rouge au tableau de bord |
| Repli sans notification Mollie | déclenché aussi quand seul le message d'erreur mentionne le webhook |
Ajout dans la même passe : `SITE_ROLE` (site public et back-office sur deux Workers sans domaine) ; widget Turnstile vérifié en local sous la CSP
avec les clés de test de Cloudflare (aucune violation, achat factice complet).
164 tests au total.
Confirmé en réel après déploiement (2026-12-04) : achat Mollie en mode test réussi sur le site public, Turnstile actif, commande payée et billets émis.

## Passe 7 — premier essai du scanner à la porte
Retour d'usage : le résultat reste à l'écran, on ne sait plus à qui il correspond. Il s'efface maintenant après 10 s (l'historique reste).
Trouvé au passage : un billet laissé devant la caméra était renvoyé toutes les 4 s, « OK » devenant « DÉJÀ ENTRÉ ». Il n'est plus relu tant
qu'il reste dans le champ (nouvelle lecture après 2 s hors champ ; après un échec, nouvel essai à 4 s).
5 essais dans `test/scanner-client.node.mjs` (4 échouaient avec l'ancien script) ; effacement vérifié dans le navigateur en 375 px.

## Non vérifié en réel (aucun accès aux comptes — à faire à la recette)
- Mollie en `live_…`, remboursement et notification en réel ; vrai Stripe : testés contre des **API simulées** qui vérifient le contenu exact des requêtes.
- Cloudflare Access : la connexion fonctionne en réel ; les rejets (en-têtes forgés, `alg:none`, JWT invalide, config absente) sont couverts par les tests.
- Vrai envoi d'email (Cloudflare Email Service / Resend) et rendu dans les clients mail.
- Caméra sur vrai téléphone ; impression papier ; performance CPU sur le plan Workers gratuit.
