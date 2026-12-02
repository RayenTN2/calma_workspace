# Vérification d'intégration — parcours recherche et réservation (S2-T16)

Le script `scripts/integration/booking-flow.e2e.mjs` teste l'application **réelle**, sans aucune
simulation : serveur Next.js démarré, connexion par `/api/auth/login` (vrai jeton JWT en cookie),
Prisma et PostgreSQL, y compris le garde SQL `reservations_overlap_guard`.

Les tests Jest (`npm test`) ne peuvent pas jouer ce rôle : Prisma 7 et `jose` sont des modules ESM
que Jest (mode CommonJS) ne charge pas, d'où la simulation de la base dans les tests unitaires.

## Scénarios vérifiés

| # | Scénario | Résultat attendu |
| --- | --- | --- |
| 1 | Recherche et réservation sans session | 401 |
| 2 | Recherche (date, créneau, participants, objet, équipement) → réservation → nouvelle recherche | salle proposée, réservation 201 « en attente de paiement » avec montant, heures correctes en base, salle retirée de la recherche |
| 3 | Créneau à 10 min puis à 15 min de la fin d'une réservation | 10 min : absente de la recherche et 409 ; 15 min : proposée et 201 |
| 4 | 9 participants dans une salle de 8, puis 8 | absente de la recherche et 400, puis 201 |
| 5 | Durée de 4 h 30, objet incompatible avec la salle | 400 |
| 6 | Annulation par un autre client, puis par l'auteur | 403, puis 200 et créneau de nouveau proposé |
| 7 | Élève sans autorisation parentale validée | 403 |
| 8 | Deux réservations simultanées du même créneau | une 201, une 409, une seule en base |
| 9 | Deux réservations simultanées à 5 min d'écart (battement violé) | une 201, une 409, une seule en base |

Les données créées (utilisateurs `@integration.test`, salles « IT … ») portent un suffixe unique,
sont placées en 2031 et sont supprimées à la fin, même en cas d'échec.

## Lancer la vérification

1. Créer une base **dédiée aux tests** (jamais la base de démonstration) et l'initialiser :
   ```bash
   createdb calma_test
   DATABASE_URL=postgresql://postgres:MOT_DE_PASSE@localhost:5432/calma_test npm run db:setup
   ```
2. Construire et démarrer l'application sur cette base :
   ```bash
   npm run build
   DATABASE_URL=postgresql://postgres:MOT_DE_PASSE@localhost:5432/calma_test JWT_SECRET=un-secret-de-test-d-au-moins-32-caracteres npm start
   ```
3. Dans un autre terminal :
   ```bash
   DATABASE_URL_TEST=postgresql://postgres:MOT_DE_PASSE@localhost:5432/calma_test BASE_URL=http://localhost:3000 npm run test:integration
   ```

## Rapport d'exécution — 30/11/2026

Environnement : PostgreSQL 16 local (base vierge initialisée par `npm run db:setup`), Next.js 16
en mode production (`npm run build && npm start`), Node.js 22, aucun serveur SMTP configuré.

### Première exécution : 6 réussis, 3 échecs

| Problème constaté | Cause | Correction |
| --- | --- | --- |
| Une réservation de 10:00 (Tunis) était stockée 08:00 UTC au lieu de 09:00 UTC | L'adaptateur Prisma pour PostgreSQL envoie les dates sans fuseau ; elles étaient interprétées dans le fuseau de la session PostgreSQL. Invisible dans l'application (lecture décalée de la même façon) mais faux pour `psql`, `seed.js` et toute donnée écrite autrement | Session forcée en UTC dans `src/infrastructure/database/prisma.js` (`options: "-c timezone=UTC"`), comme suggéré dans l'ancien README |
| Deux réservations simultanées du même créneau : la seconde recevait **500** | Le garde SQL refusait bien la seconde (code `23P01`), mais l'erreur Prisma `P2039` n'était pas reconnue | `isOverlapViolation` dans `reservation.service.js` : le refus devient **409 CONFLICT** |
| Deux réservations simultanées à 5 min d'écart : **toutes deux acceptées** | `reservation_overlap_guard.sql` initialisait le battement de la base à 0 min au lieu de 15 | Valeur 15 dans le script, réalignée à chaque `npm run db:sql` |

Corrections complémentaires :
- l'email de confirmation est envoyé **après** la validation de la transaction : un SMTP lent ne
  bloque plus la base (délai de transaction de 5 s) et aucun email ne part pour une réservation
  refusée par la base ;
- `reservations_checks.sql` peut être relancé sans erreur ;
- `npm run db:setup` applique schéma et scripts SQL dans le bon ordre.

Ces corrections sont aussi couvertes par des tests unitaires
(`src/features/reservations/services/reservation.concurrency.test.js`).

### Après corrections : 9 réussis sur 9

```
$ npm run test:integration
✔ accès refusé sans session (recherche et réservation)
✔ parcours complet : rechercher, réserver, la salle disparaît de la recherche
✔ temps de battement : même règle à la recherche et à la réservation
✔ capacité : salle trop petite non proposée, réservation refusée, égalité acceptée
✔ durée maximale et type de salle incompatible : refusés
✔ annulation : seul l'auteur annule, et le créneau redevient disponible
✔ un élève sans autorisation parentale validée ne peut pas réserver
✔ deux demandes simultanées sur le même créneau : une seule réussit, l'autre 409
✔ deux demandes simultanées qui violent le battement : une seule réussit
# tests 9
# pass 9
# fail 0
```

Exécution répétée 3 fois de plus (scénarios de concurrence compris) : 9/9 à chaque fois, aucune
donnée de test restante en base.

### Points restant à l'équipe

- Les bases existantes doivent relancer `npm run db:sql` pour passer le battement de la base à 15 min.
- Les réservations créées **avant** la correction du fuseau sont décalées d'une heure en base si le
  serveur PostgreSQL n'était pas en UTC. Vérifier avec `SHOW timezone;` et recréer les données de
  test si besoin.
- La recherche accepte un créneau de plus de 4 h (la salle est proposée) alors que la réservation
  le refuse : ajouter le contrôle de durée au validateur de recherche rendrait les deux cohérents.
- Le temps de battement est défini à deux endroits (variable d'environnement et table
  `reservation_settings`) : à garder égaux tant que l'application ne lit pas la valeur en base.
