import { prisma } from "@/infrastructure/database/prisma";

const PLANNING_ROOM_SELECT = {
  id: true,
  name: true,
  capacity: true,
  roomType: true,
  customRoomType: true,
};

/**
 * Réservations qui chevauchent la journée [dayStart, dayEnd[, y compris celles
 * commencées la veille ou finissant le lendemain, triées par heure de début.
 */
export async function findReservationsForDay({ dayStart, dayEnd }, client = prisma) {
  return client.reservation.findMany({
    where: {
      startAt: { lt: dayEnd },
      endAt: { gt: dayStart },
    },
    select: {
      id: true,
      purpose: true,
      status: true,
      startAt: true,
      endAt: true,
      participants: true,
      room: { select: PLANNING_ROOM_SELECT },
      user: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
          profileType: true,
        },
      },
      payment: { select: { receiptNumber: true, paidAt: true } },
    },
    orderBy: [{ startAt: "asc" }, { endAt: "asc" }],
  });
}

/** Salles actives, pour l'indicateur d'occupation. */
export async function findActiveRoomsForPlanning(client = prisma) {
  return client.room.findMany({
    where: { isActive: true },
    select: PLANNING_ROOM_SELECT,
    orderBy: { name: "asc" },
  });
}
