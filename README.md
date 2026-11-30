# Calma Workspace

Application web de réservation de salles pour un centre de travail et d'étude collaboratif :
les clients recherchent et réservent une salle, le gérant administre le catalogue, l'agent de
paiement encaisse et remet un reçu, l'agent de suivi accueille les clients.

Projet Agile Scrum (3 sprints). Le découpage en User Stories, les décisions ouvertes et la
Definition of Done sont dans les documents de sprint de l'équipe.

**Pile technique :** Next.js 16 (App Router, JavaScript), Tailwind CSS et CSS Modules,
PostgreSQL avec Prisma 7 (`@prisma/adapter-pg`), authentification JWT (`jose`, cookies HttpOnly),
emails avec Nodemailer, tests avec Jest et Testing Library.

## Démarrage rapide

Prérequis : Node.js 22, PostgreSQL 16 (ou 14+).

```bash
npm install
cp .env.example .env          # puis renseigner DATABASE_URL, JWT_SECRET, OTP_SECRET
cp .env .env.local            # Next.js lit .env.local, Prisma et les scripts lisent .env
npm run db:setup              # crée les tables (Prisma) + contraintes et garde anti-chevauchement (SQL)
npm run seed:demo             # comptes de démo, salles et réservations du jour (facultatif)
npm run dev                   # http://localhost:3000
```

`npm run db:setup` enchaîne `prisma db push` puis les scripts de `prisma/sql/` dans le bon ordre.
Tous peuvent être relancés. Après avoir récupéré une nouvelle version du schéma, relancez-le.

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur de développement (Turbopack) |
| `npm run build` / `npm start` | Build et serveur de production |
| `npm run lint` | ESLint |
| `npm test` | Tests unitaires et de composants (Jest), sans base de données |
| `npm run test:integration` | Parcours recherche → réservation sur l'application réelle et une base de test ([docs/INTEGRATION.md](docs/INTEGRATION.md)) |
| `npm run db:setup` | Schéma Prisma + scripts SQL complémentaires |
| `npm run db:sql` | Scripts SQL seuls (réaligne aussi le temps de battement en base) |
| `npm run seed:demo` | Données de démonstration ([docs/DEMO-SPRINT.md](docs/DEMO-SPRINT.md)) |

## Variables d'environnement

Toutes sont décrites dans [.env.example](.env.example). Obligatoires : `DATABASE_URL`,
`JWT_SECRET` (32 caractères minimum), `OTP_SECRET`. Sans configuration SMTP, l'application
fonctionne mais les emails (code de vérification, confirmation, rappel) ne partent pas : pour
tester l'inscription en local, utilisez les comptes de `npm run seed:demo`, déjà vérifiés.

## Rôles et pages

| Rôle | Arrive sur | Pages |
| --- | --- | --- |
| Visiteur | `/` | `/login`, `/register`, `/verify-email` |
| Client (`USER`) | `/rooms` | `/rooms` (recherche et réservation), `/reservations` |
| Gérant (`GERANT`) | `/gerant/salles` | catalogue des salles et équipements, `/autorisations-parentales` |
| Agent de paiement (`AGENT_PAIEMENT`) | `/autorisations-parentales` | `/agent-paiement` (encaissement, reçus) |
| Agent de suivi (`AGENT_SUIVI`) | `/autorisations-parentales` | `/autorisations-parentales` |

Les pages réservées sont protégées par `src/proxy.js` (session) puis par `requireRole` (rôle,
vérifié en base). Les API vérifient le rôle avec `authorizeRoles` / `requireApiRoles`.
Sans activité pendant 30 minutes, l'utilisateur est déconnecté automatiquement.

## Règles de réservation

- **Heure du centre :** Tunis (UTC+1, sans heure d'été). Les dates sont stockées en UTC.
- **Chevauchement et temps de battement :** une même règle (`src/features/availability/utils/overlap.js`)
  sert à la recherche et à la réservation, avec 15 min de battement entre deux réservations
  d'une salle. En base, le déclencheur `reservations_overlap_guard` applique la même règle,
  ce qui empêche deux demandes simultanées de réserver le même créneau.
- **Capacité, durée :** participants ≤ capacité de la salle ; durée entre 30 min et 4 h
  (décisions n°3 et n°4, valeurs provisoires).
- **Objet → type de salle :** révision ou tâche personnelle → salle individuelle ; réunion → salle
  de réunion ; formation de groupe → salle de formation (décision n°6, hypothèse).
- **Statut :** une réservation est créée « en attente de paiement », passe « confirmée » au
  paiement, et une réservation annulée libère le créneau.
- **Élève du secondaire :** réservation impossible sans autorisation parentale validée.

## Structure

```
prisma/schema.prisma        Modèle de données (Prisma)
prisma/sql/                 Contraintes et garde SQL que Prisma ne sait pas exprimer
scripts/db/apply-sql.mjs    Application des scripts SQL (npm run db:sql)
scripts/demo/               Données de démonstration (npm run seed:demo)
scripts/integration/        Vérification d'intégration (npm run test:integration)
src/app/                    Pages et routes API (App Router)
src/components/             Composants d'interface par espace
src/features/<domaine>/     Logique métier : services, repositories, validators, config
src/infrastructure/         Prisma, emails
src/proxy.js                Protection des routes (ancien middleware)
docs/                       Intégration et démonstration
```

## Tests

- `npm test` : tests unitaires (services, validateurs, routes avec base simulée) et de composants.
  Les tests d'intégration SQL existants s'exécutent seulement si `DATABASE_URL_TEST` est défini.
- `npm run test:integration` : voir [docs/INTEGRATION.md](docs/INTEGRATION.md). Le dernier
  rapport d'exécution y est consigné, comme l'exige la Definition of Done.
