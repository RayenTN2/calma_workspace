import { prisma } from "@/infrastructure/database/prisma";
import {
  BOOKING_BUFFER_MINUTES,
  PURPOSE_TO_ROOM_TYPE,
  REMINDER_WINDOW_MINUTES,
} from "../config";
import {
  validateCreateReservation,
  validateParticipants,
  validateDuration,
} from "../validators/reservation.validator";
import {
  findReservationUserProfile,
  hasValidatedParentalAuthorization,
  findRoomById,
  findConflictingReservations,
  createReservation as createReservationRecord,
  findReservationById,
  findReservationsByUserId,
  findAllReservations,
  updateReservationStatus,
  findReservationsDueForReminder,
  markReminderSent,
} from "../repositories/reservation.repository";
import { findUserById } from "@/features/auth/repositories/auth.repository";
import {
  sendReservationConfirmationEmail,
  sendReservationReminderEmail,
} from "@/infrastructure/email/mailer";
import { hasOverlap } from "@/features/availability/utils/overlap";
import {
  calculateReservationCost,
  enrichReservationWithCost,
} from "./pricing.service";

function createError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

const CONFLICT_MESSAGE =
  "Ce créneau chevauche une réservation existante (temps de battement inclus).";

function conflictError() {
  const err = createError(CONFLICT_MESSAGE, 409);
  err.code = "CONFLICT";
  return err;
}

// Refus du garde PostgreSQL (prisma/sql/reservation_overlap_guard.sql, code 23P01).
// Arrive quand deux demandes simultanées passent la vérification applicative en même
// temps : la base n'en accepte qu'une, l'autre doit recevoir 409 et non 500 (S2-T16).
export function isOverlapViolation(error) {
  if (!error) return false;
  const cause = error.meta?.driverAdapterError?.cause;
  return (
    cause?.originalCode === "23P01" ||
    cause?.code === "23P01" ||
    /\b23P01\b/.test(String(error.message ?? ""))
  );
}

export async function createReservation({ userId, payload }) {
  // 1. Validate payload
  const { error, value } = validateCreateReservation(payload);

  if (error) {
    throw createError(error, 400);
  }

  const { roomId, purpose, participants, startAt, endAt } = value;

  // 2. Perform room verification and conflict check in a transaction
  let result;
  try {
    result = await prisma.$transaction(async (tx) => {
    const reservationUser = await findReservationUserProfile(userId, tx);
    if (
      reservationUser?.profileType === "PUPIL"
      && !(await hasValidatedParentalAuthorization(userId, tx))
    ) {
      const error = createError(
        "Une autorisation parentale validée est obligatoire pour réserver pour un élève du secondaire.",
        403,
      );
      error.code = "PARENTAL_AUTHORIZATION_REQUIRED";
      throw error;
    }

    // Check room existence and status
    const room = await findRoomById(roomId, tx);

    if (!room) {
      throw createError("Room not found.", 404);
    }

    if (!room.isActive) {
      throw createError("This room is currently inactive.", 400);
    }

    
    // Check capacity (S2-T12)
    const capacityCheck = validateParticipants(participants, room.capacity);
    if (!capacityCheck.valid) {
      throw createError(capacityCheck.message, 400);
    }
        // Check duration (S2-T13) — sécurité supplémentaire
    const durationCheck = validateDuration(startAt, endAt);
    if (!durationCheck.valid) {
      throw createError(durationCheck.message, 400);
    }
	
    // Check purpose compatibility with room type
    const expectedRoomType = PURPOSE_TO_ROOM_TYPE[purpose];
    if (expectedRoomType && room.roomType !== expectedRoomType) {
      throw createError(
        `Room type (${room.roomType}) is not compatible with the selected purpose (${purpose}). Expected: ${expectedRoomType}.`,
        400
      );
    }

    // Check time conflicts (anti-collision)
    const bufferMs = BOOKING_BUFFER_MINUTES * 60 * 1000;
    const windowStart = new Date(startAt.getTime() - bufferMs);
    const windowEnd = new Date(endAt.getTime() + bufferMs);

    const existingReservations = await findConflictingReservations(tx, {
      roomId,
      windowStart,
      windowEnd,
    });

    const isConflicting = existingReservations.some((existing) =>
      hasOverlap(
        { start: existing.startAt, end: existing.endAt },
        { start: startAt, end: endAt },
        BOOKING_BUFFER_MINUTES
      )
    );

    if (isConflicting) {
      throw conflictError();
    }

    // Calculate reservation cost automatically (US-08)
    const cost = calculateReservationCost({
      room,
      startAt,
      endAt,
      purpose,
      participants,
      pricingMode: payload.pricingMode,
    });

    // Create reservation with PENDING_PAYMENT status and computed total amount
    const created = await createReservationRecord(tx, {
      userId,
      roomId,
      purpose,
      participants,
      startAt,
      endAt,
      status: "PENDING_PAYMENT",
      totalAmount: cost.amount,
    });

    const enriched = enrichReservationWithCost({
      ...created,
      room: created.room || room,
      startAt: created.startAt || startAt,
      endAt: created.endAt || endAt,
      totalAmount: created.totalAmount ?? cost.amount,
      cost,
    });

    return { enriched, room, cost };
  });
  } catch (error) {
    if (isOverlapViolation(error)) throw conflictError();
    throw error;
  }

  // 5. Notification de confirmation par email, APRÈS la validation de la transaction :
  // un serveur SMTP lent ne doit ni bloquer la base ni faire expirer la transaction
  // (5 s par défaut), et un email n'est jamais envoyé pour une réservation annulée
  // par la base. Un échec d'envoi ne fait pas échouer la réservation.
  try {
    const user = await findUserById(userId);
    if (user?.email) {
      await sendReservationConfirmationEmail({
        to: user.email,
        firstName: user.firstName,
        roomName: result.room.name,
        startAt,
        endAt,
        purpose,
        totalAmount: Number(result.cost.amount),
      });
    }
  } catch (emailError) {
    console.error("Échec de l'envoi de l'email de confirmation:", emailError);
  }

  return result.enriched;
}

export async function getReservationsForUser(userId, role) {
  const reservations =
    role === "GERANT"
      ? await findAllReservations()
      : await findReservationsByUserId(userId);

  return reservations.map(enrichReservationWithCost);
}

export async function getReservation(id, { userId, role }) {
  const reservation = await findReservationById(id);

  if (!reservation) {
    throw createError("Reservation not found.", 404);
  }

  if (reservation.userId !== userId && role !== "GERANT") {
    throw createError(
      "You do not have permission to view this reservation.",
      403
    );
  }

  return enrichReservationWithCost(reservation);
}

export async function cancelReservation(id, { userId, role }) {
  const reservation = await findReservationById(id);

  if (!reservation) {
    throw createError("Reservation not found.", 404);
  }

  if (reservation.userId !== userId && role !== "GERANT") {
    throw createError(
      "You do not have permission to cancel this reservation.",
      403
    );
  }

  if (reservation.status === "CANCELLED") {
    throw createError("This reservation is already cancelled.", 400);
  }

  const updated = await updateReservationStatus(id, "CANCELLED");
  return enrichReservationWithCost(updated);
}

/**
 * Envoie un email de rappel pour chaque réservation à venir (statut bloquant)
 * dont le créneau débute dans la fenêtre de rappel et qui n'a pas encore été rappelée.
 * Marque chaque réservation traitée pour ne pas renvoyer de rappel en double.
 */
export async function sendUpcomingReservationReminders() {
  const now = new Date();
  const windowEnd = new Date(
    now.getTime() + REMINDER_WINDOW_MINUTES * 60 * 1000,
  );

  const reservations = await findReservationsDueForReminder({
    windowStart: now,
    windowEnd,
  });

  const results = [];

  for (const reservation of reservations) {
    const user = reservation.user;
    if (!user?.email) {
      results.push({
        id: reservation.id,
        sent: false,
        reason: "No email address.",
      });
      continue;
    }

    try {
      await sendReservationReminderEmail({
        to: user.email,
        firstName: user.firstName,
        roomName: reservation.room.name,
        startAt: reservation.startAt,
        endAt: reservation.endAt,
      });

      await markReminderSent(reservation.id, now);

      results.push({
        id: reservation.id,
        sent: true,
        to: user.email,
      });
    } catch (emailError) {
      console.error(
        `Échec de l'envoi du rappel pour la réservation ${reservation.id}:`,
        emailError,
      );
      results.push({
        id: reservation.id,
        sent: false,
        reason: emailError.message,
      });
    }
  }

  return { processed: reservations.length, results };
}
