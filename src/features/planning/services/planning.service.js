// Planning du jour pour l'agent de suivi (US-10, S3-T11).
import { PLANNING_FILTERS } from "../config";
import {
  findActiveRoomsForPlanning,
  findReservationsForDay,
} from "../repositories/planning.repository";
import {
  computeRoomOccupancy,
  countByTimeStatus,
  filterByTimeStatus,
  getCenterDateKey,
  getDayBounds,
  getTimeStatus,
  isValidDateKey,
} from "../utils/planning-day";

export const PLANNING_ERRORS = Object.freeze({
  invalidDate: "Date invalide. Format attendu : AAAA-MM-JJ.",
  invalidStatus: "Filtre de statut invalide.",
});

function createError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function toPlanningEntry(reservation, now) {
  const { user, room, payment } = reservation;
  return {
    id: reservation.id,
    startAt: reservation.startAt,
    endAt: reservation.endAt,
    participants: reservation.participants,
    purpose: reservation.purpose,
    status: reservation.status,
    timeStatus: getTimeStatus(reservation, now),
    paid: Boolean(payment),
    receiptNumber: payment?.receiptNumber ?? null,
    room,
    client: user
      ? {
          id: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          fullName: `${user.firstName} ${user.lastName}`.trim(),
          email: user.email,
          profileType: user.profileType,
        }
      : null,
  };
}

/**
 * Planning d'une journée (par défaut aujourd'hui, heure du centre).
 * @param {{ date?: string | null, status?: string | null, now?: Date }} options
 */
export async function getDailyPlanning({ date, status, now = new Date() } = {}) {
  const dateKey = date || getCenterDateKey(now);
  if (!isValidDateKey(dateKey)) {
    throw createError(PLANNING_ERRORS.invalidDate, 400);
  }

  const filter = status || "ALL";
  if (!PLANNING_FILTERS.includes(filter)) {
    throw createError(PLANNING_ERRORS.invalidStatus, 400);
  }

  const { start, end } = getDayBounds(dateKey);
  const [reservations, rooms] = await Promise.all([
    findReservationsForDay({ dayStart: start, dayEnd: end }),
    findActiveRoomsForPlanning(),
  ]);

  const entries = reservations.map((reservation) => toPlanningEntry(reservation, now));
  const counts = countByTimeStatus(entries, now);
  const occupancy = computeRoomOccupancy(rooms, entries, now);
  const isToday = dateKey === getCenterDateKey(now);

  return {
    date: dateKey,
    isToday,
    generatedAt: now.toISOString(),
    summary: {
      ...counts,
      // L'occupation « en temps réel » n'a de sens que pour aujourd'hui.
      occupiedRooms: isToday ? occupancy.filter((room) => room.occupied).length : 0,
      totalRooms: rooms.length,
    },
    reservations: filterByTimeStatus(entries, filter, now),
    rooms: occupancy,
  };
}
