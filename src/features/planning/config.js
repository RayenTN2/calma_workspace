// Planning du jour de l'agent de suivi (US-10).
import { ROLES } from "@/features/auth/roles";

export { CENTER_UTC_OFFSET } from "@/features/availability/config";

// Seul l'agent de suivi (accueil) consulte le planning du jour (S3-T13).
export const PLANNING_ROLES = Object.freeze([ROLES.AGENT_SUIVI]);

// Filtres du planning. Décision ouverte n°11 : correspondance avec les statuts de
// réservation. Hypothèse retenue, à faire valider par l'équipe :
// - les statuts « À venir / En cours / Terminée » se déduisent de l'heure actuelle
//   par rapport au créneau de la réservation (aucune donnée stockée à mettre à jour) ;
// - une réservation annulée a son propre statut et n'occupe jamais de salle.
export const TIME_STATUSES = Object.freeze({
  UPCOMING: "UPCOMING",
  IN_PROGRESS: "IN_PROGRESS",
  FINISHED: "FINISHED",
  CANCELLED: "CANCELLED",
});

export const PLANNING_FILTERS = Object.freeze(["ALL", ...Object.values(TIME_STATUSES)]);

export const TIME_STATUS_LABELS = Object.freeze({
  [TIME_STATUSES.UPCOMING]: "À venir",
  [TIME_STATUSES.IN_PROGRESS]: "En cours",
  [TIME_STATUSES.FINISHED]: "Terminée",
  [TIME_STATUSES.CANCELLED]: "Annulée",
});
