// Calcul des journées et des statuts horaires du planning (US-10).
// Fichier sans dépendance serveur : partagé entre l'API et l'interface.

// Le centre est à Tunis : UTC+1 toute l'année, sans heure d'été.
const CENTER_OFFSET_MS = 60 * 60 * 1000;
const CENTER_OFFSET = "+01:00";
const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Date du jour au centre, au format AAAA-MM-JJ. */
export function getCenterDateKey(now = new Date()) {
  return new Date(now.getTime() + CENTER_OFFSET_MS).toISOString().slice(0, 10);
}

/** Vrai si `value` est une date calendaire réelle au format AAAA-MM-JJ. */
export function isValidDateKey(value) {
  if (typeof value !== "string" || !DATE_KEY_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Début (inclus) et fin (exclue) de la journée `dateKey` à l'heure du centre. */
export function getDayBounds(dateKey) {
  const start = new Date(`${dateKey}T00:00:00${CENTER_OFFSET}`);
  return { start, end: new Date(start.getTime() + DAY_MS) };
}

/** Jour décalé de `days` jours (navigation jour précédent / suivant). */
export function shiftDateKey(dateKey, days) {
  const date = new Date(`${dateKey}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Statut horaire d'une réservation à l'instant `now`.
 * Début inclus, fin exclue : à l'heure de fin, la réservation est terminée.
 * @returns {"CANCELLED" | "UPCOMING" | "IN_PROGRESS" | "FINISHED"}
 */
export function getTimeStatus({ status, startAt, endAt }, now = new Date()) {
  if (status === "CANCELLED") return "CANCELLED";
  const time = now.getTime();
  if (time < new Date(startAt).getTime()) return "UPCOMING";
  if (time < new Date(endAt).getTime()) return "IN_PROGRESS";
  return "FINISHED";
}

/** Réservations correspondant au filtre de statut ("ALL" = toutes). */
export function filterByTimeStatus(reservations, filter, now = new Date()) {
  if (!filter || filter === "ALL") return reservations;
  return reservations.filter((reservation) => getTimeStatus(reservation, now) === filter);
}

/** Nombre de réservations par statut horaire, plus le total. */
export function countByTimeStatus(reservations, now = new Date()) {
  const counts = { ALL: reservations.length, UPCOMING: 0, IN_PROGRESS: 0, FINISHED: 0, CANCELLED: 0 };
  for (const reservation of reservations) {
    counts[getTimeStatus(reservation, now)] += 1;
  }
  return counts;
}

/**
 * Occupation des salles à l'instant `now` : pour chaque salle active, la réservation
 * en cours (salle occupée) et la prochaine réservation à venir.
 */
export function computeRoomOccupancy(rooms, reservations, now = new Date()) {
  const byStart = [...reservations].sort(
    (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
  );

  return rooms.map((room) => {
    const roomReservations = byStart.filter((reservation) => reservation.room?.id === room.id);
    const current =
      roomReservations.find((reservation) => getTimeStatus(reservation, now) === "IN_PROGRESS") ?? null;
    const next =
      roomReservations.find((reservation) => getTimeStatus(reservation, now) === "UPCOMING") ?? null;

    return {
      ...room,
      occupied: current !== null,
      currentReservation: current,
      nextReservation: next,
    };
  });
}
