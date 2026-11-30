# Démonstration du sprint — Gestion des réservations

Durée visée : 10 à 12 minutes. Objectif du sprint 2 : les clients réservent une salle, seuls ou en
groupe, pour un objet choisi, et le système empêche chevauchements, violations du temps de
battement, dépassements de capacité et réservations trop longues, y compris en cas de demandes
simultanées.

## Préparation (la veille, puis 15 min avant)

```bash
npm run db:setup      # schéma à jour + battement de 15 min en base
npm run seed:demo     # recrée comptes, salles et réservations du jour
npm run build && npm start
```

`npm run seed:demo` se base sur la date du jour : relancez-le le matin même de la démo.
Ouvrir deux navigateurs (ou une fenêtre privée) pour jouer deux clients en parallèle.

Comptes (mot de passe commun affiché par le script, par défaut `Calma-Demo-2026`) :

| Compte | Rôle | Utilité dans la démo |
| --- | --- | --- |
| `sarra@calma-demo.test` | Client, étudiante | révision individuelle |
| `karim@calma-demo.test` | Client, entrepreneur | réunion de groupe |
| `yassine@calma-demo.test` | Client, élève | refus sans autorisation parentale |
| `gerant@calma-demo.test` | Gérant | catalogue des salles |
| `paiement@calma-demo.test` | Agent de paiement | encaissement (aperçu du sprint 3) |
| `accueil@calma-demo.test` | Agent de suivi | autorisations parentales |

Salles : Bureau Calme A (2 places), Bureau Calme B (1), Salle de Réunion Atlas (8, projecteur),
Salle de Formation Oasis (20). Réservations du jour : Atlas 09:00–10:30 (payée), Calme A
11:00–13:00 (en attente), Atlas 13:00–14:00 (annulée), Oasis 14:00–17:00 (payée), Atlas
17:00–18:00 (en attente) ; demain : Atlas 10:00–12:00.

## Déroulé

| # | Étape | Compte | Ce qu'on montre | US |
| --- | --- | --- | --- | --- |
| 1 | Rappel du sprint 1 (1 min) | `gerant` | Connexion, arrivée sur le catalogue des salles | US-01 à US-03 |
| 2 | Recherche | `karim` | `/rooms` : demain 14:00–16:00, 6 personnes, réunion, projecteur → Atlas proposée | US-04 |
| 3 | Réservation de groupe | `karim` | Réserver Atlas : statut « en attente de paiement », montant calculé (50 DT) | US-05 |
| 4 | Le créneau disparaît | `sarra` | Même recherche, 2 personnes → Atlas n'est plus proposée | US-06 |
| 5 | Temps de battement | `sarra` | Demain 16:05–17:00 → Atlas absente ; 16:15–17:00 → Atlas proposée | US-06 |
| 6 | Capacité et durée | `sarra` | Demain, 9 personnes → Atlas absente ; **après-demain** 08:00–13:00 (5 h) → Atlas proposée, mais la réservation est refusée : « La durée maximale d'une réservation est de 4 h. » | US-07 |
| 7 | Objet | `sarra` | Révision personnelle → seuls les bureaux individuels sont proposés | US-05 |
| 8 | Annulation | `karim` | `/reservations` : annuler la réservation de l'étape 3 → la salle redevient disponible | US-05 |
| 9 | Élève | `yassine` | Tentative de réservation → refus : autorisation parentale requise | US-12 |
| 10 | Réservations simultanées | terminal | `npm run test:integration` (scénarios 8 et 9) : une seule réservation acceptée | US-06 |

Pour l'étape 10, présenter plutôt le rapport de [INTEGRATION.md](INTEGRATION.md) si la base de test
n'est pas prête : deux clics « en même temps » dans deux navigateurs ne garantissent pas une vraie
concurrence.

## Messages clés

- Une seule règle de chevauchement pour la recherche et la réservation : ce qui est proposé peut
  être réservé, ce qui est refusé n'est pas proposé.
- La base de données refuse elle aussi les conflits : deux demandes simultanées ne passent jamais
  toutes les deux.
- Valeurs provisoires à faire valider par le Product Owner : battement 15 min (décision n°5),
  durée 30 min – 4 h (n°3, n°4), correspondance objet → type de salle (n°6), tarifs (n°2).

## Plan B

- Erreur de connexion à la démo : relancer `npm run seed:demo` (remet les mots de passe et les
  réservations des comptes de démo, sans toucher au reste).
- Créneau déjà pris pendant la démo : choisir un autre jour, les étapes ne dépendent que des
  réservations faites pendant la démo.
- Page blanche ou erreur 500 : vérifier `DATABASE_URL`, `JWT_SECRET` dans `.env.local` puis
  `npm run db:setup`.
