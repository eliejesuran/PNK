# The Swamp — billetterie, in-house

Une billetterie pour salle de concert : **robuste, dématérialisée, imprimable, pas chère**, sans commission de plateforme.
Tourne sur Cloudflare (Workers + D1), logiciel libre sous **GNU AGPL-3.0**.

*Du bruit. Des gens. Des places.*

👉 **[Voir à quoi ça ressemble : visite en ligne](https://eliejesuran.github.io/PNK/)** (pages réelles de l'appli, données fictives).

## Ce que ça fait

**Public (FR / EN / NL)**
- Page par concert : infos, prix, places restantes, achat en 2 clics ; liste des prochains concerts.
- Paiement par **Mollie** (société néerlandaise, UE) : **Bancontact**, cartes, **Apple Pay**, **Google Pay**, Wero / iDEAL selon ta config. Stripe reste disponible en option.
- Billet avec **QR code** (page web + email), **imprimable** (A4, 2 billets par page au maximum) ; **facture** (HT/TVA/TTC) imprimable.
- Facture au nom d'une société sur demande (n° TVA, adresse).

**Back-office** (protégé par Cloudflare Access + rôles)
- Concerts, **salles** (ajout libre), catégories de places (au départ *Standard* et *NIP*, extensibles), prix, quotas, ouverture/fermeture des ventes.
- **Tableau de bord** : recettes, billets vendus, panier moyen, courbe par jour, canaux, remplissage par concert, liste de tâches de mise en route.
- **Caisse / invités** : vente à l'entrée (espèces, terminal) et listes d'invités → billets générés et imprimés tout de suite.
- **Commandes** : recherche, remboursement, renvoi d'email. **Rapports** + exports CSV (Excel). **Journal d'audit**.
- **Scanner d'entrée** (téléphone) : caméra ou saisie du code, anti double passage, compteur d'entrées.
- **Équipe** : propriétaire / gestionnaire / contrôle (scanner seul). Chaque compte a un nom, une note, peut être suspendu et avoir une fin d'accès.

**Fiabilité** : jamais de survente (même avec des centaines d'achats simultanés), paiement idempotent (webhook + vérification du retour, en POST),
numérotation des factures sans trou, remboursement automatique si un paiement arrive trop tard, paiement reçu sans commande rattaché ou remboursé automatiquement, emails mis en file et réessayés.

**Pages légales** : conditions générales d’utilisation et de vente intégrées au site (`/cgu`, FR / EN / NL). Les coordonnées de l’organisation et le contact juridique se règlent dans le back-office (Réglages). Le texte est un modèle : il doit être relu par un avocat avant la vente.

**Mesure d’audience** : un compteur anonyme de pages vues (accueil, concerts, conditions, commande), par jour et par type de page. Aucun témoin, aucune adresse IP, aucun identifiant ; le signal « Ne pas suivre » est respecté. Les totaux s’affichent au tableau de bord. Aucun outil tiers.

**Stabilité** : une suite de tests de rafale et de requêtes mal formées tourne avec `npm run check`. Pour un test de charge sur une instance lancée : `node scripts/stress.mjs http://127.0.0.1:8787 --seconds 30 --concurrency 20`.

## Démarrer en local

Prérequis : Node ≥ 20.

```bash
npm install
cp .dev.vars.example .dev.vars     # réglages de développement (faux paiement, emails journalisés)
npm run db:reset:local             # crée la base locale + 3 concerts de démo
npm run dev                        # http://localhost:8787  (back-office : /admin)
```

En local, `/admin` s'ouvre directement (identité `dev@swamp.local`, propriétaire) et le paiement est un **faux écran** « Payer / Échouer ».
Ces deux facilités sont **désactivées automatiquement** hors `ENVIRONMENT=development` et hors `localhost`.

```bash
npm run check    # typecheck + 169 tests (vrai runtime Workers, vraie base D1 locale ; script du scanner sous Node)
```

## Déployer

Voir **[docs/DEPLOY.md](docs/DEPLOY.md)** : base D1, secrets, paiement Mollie, Cloudflare Access, emails, domaine, recette.
Les questions encore ouvertes pour finir (TVA, identité légale, sens de « NIP », domaine…) : **[docs/QUESTIONS.md](docs/QUESTIONS.md)**.

## Documentation

| | |
|---|---|
| [Visite en ligne](https://eliejesuran.github.io/PNK/) | Démo cliquable (GitHub Pages, branche `gh-pages`) |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Mise en production pas à pas + recette |
| [docs/QUESTIONS.md](docs/QUESTIONS.md) | Décisions à prendre / infos manquantes |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Modèle de données, flux d'achat, sécurité |
| [docs/DEBUG-LOG.md](docs/DEBUG-LOG.md) | Passes de debug : bugs trouvés, ce qui reste non vérifié |
| [SECURITY.md](SECURITY.md) | Modèle de sécurité, signalement de failles |
| [CLAUDE.md](CLAUDE.md) | Suivi technique pour Claude Code (état, règles, pièges) |
| [THIRD_PARTY.md](THIRD_PARTY.md) | Licences des composants tiers |

## Licence

**GNU Affero General Public License v3.0 ou ultérieure** (`AGPL-3.0-or-later`) — voir [LICENSE](LICENSE).
Tu peux utiliser, étudier, modifier et redistribuer The Swamp. Si tu en fournis une version modifiée à des utilisateurs via un réseau
(c'est un site web), tu dois leur en proposer le code source sous la même licence. Chaque fichier source porte son en-tête SPDX.

Les contributions sont bienvenues : voir [CONTRIBUTING.md](CONTRIBUTING.md).
