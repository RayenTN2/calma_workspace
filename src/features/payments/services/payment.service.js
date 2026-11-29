import crypto from "node:crypto";
import { prisma } from "@/infrastructure/database/prisma";
import { ROLES } from "@/features/auth/roles";
import {
  calculateReservationCost,
  enrichReservationWithCost,
  formatAmount,
} from "@/features/reservations/services/pricing.service";
import { DEFAULT_CURRENCY, PAYMENT_METHOD_LABELS } from "../config";
import { isValidUuid, validateRecordPayment } from "../validators/payment.validator";
import {
  createPaymentAndConfirmReservation,
  findPaymentByIdOrReservationId,
  findReservationForPayment,
  findReservationsForPaymentAgent,
} from "../repositories/payment.repository";

function createError(message, status, code) {
  const error = new Error(message);
  error.status = status;
  if (code) error.code = code;
  return error;
}

/**
 * Génère un numéro de reçu unique lisible : REC-YYYYMMDD-XXXXXX
 */
export function generateReceiptNumber(date = new Date()) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `REC-${year}${month}${day}-${suffix}`;
}

/**
 * Formate un paiement enregistré en reçu structuré pour affichage et impression.
 */
export function buildReceiptPayload(payment) {
  const amountNumber = Number(payment.amount);
  const currency = payment.currency || DEFAULT_CURRENCY;
  const reservation = payment.reservation;
  const client = reservation?.user;
  const room = reservation?.room;
  const agent = payment.agent;

  return {
    paymentId: payment.id,
    receiptNumber: payment.receiptNumber,
    paidAt: payment.paidAt,
    amount: amountNumber,
    formattedAmount: formatAmount(amountNumber, currency),
    currency,
    method: payment.method,
    methodLabel: PAYMENT_METHOD_LABELS[payment.method] || payment.method,
    reference: payment.reference || null,
    notes: payment.notes || null,
    client: client
      ? {
          id: client.id,
          firstName: client.firstName,
          lastName: client.lastName,
          fullName: `${client.firstName} ${client.lastName}`.trim(),
          email: client.email,
        }
      : null,
    agent: agent
      ? {
          id: agent.id,
          firstName: agent.firstName,
          lastName: agent.lastName,
          fullName: `${agent.firstName} ${agent.lastName}`.trim(),
          email: agent.email,
        }
      : null,
    reservation: reservation
      ? {
          id: reservation.id,
          purpose: reservation.purpose,
          status: reservation.status,
          startAt: reservation.startAt,
          endAt: reservation.endAt,
          participants: reservation.participants,
          room: room
            ? {
                id: room.id,
                name: room.name,
                roomType: room.roomType,
                customRoomType: room.customRoomType || null,
                capacity: room.capacity,
              }
            : null,
        }
      : null,
  };
}

/**
 * Liste les réservations pour l'Agent de paiement avec leurs montants et paiements éventuels.
 */
export async function listReservationsForAgent({ status, search } = {}) {
  const reservations = await findReservationsForPaymentAgent({ status, search });
  return reservations.map((reservation) => {
    const enriched = enrichReservationWithCost(reservation);
    return {
      ...enriched,
      payment: reservation.payment
        ? {
            id: reservation.payment.id,
            receiptNumber: reservation.payment.receiptNumber,
            amount: Number(reservation.payment.amount),
            formattedAmount: formatAmount(
              reservation.payment.amount,
              reservation.payment.currency || DEFAULT_CURRENCY
            ),
            currency: reservation.payment.currency || DEFAULT_CURRENCY,
            method: reservation.payment.method,
            methodLabel:
              PAYMENT_METHOD_LABELS[reservation.payment.method] ||
              reservation.payment.method,
            reference: reservation.payment.reference || null,
            notes: reservation.payment.notes || null,
            paidAt: reservation.payment.paidAt,
            agent: reservation.payment.agent || null,
          }
        : null,
    };
  });
}

/**
 * Enregistre le règlement d'un client, confirme définitivement la réservation
 * et génère le reçu de paiement associé dans une transaction atomique.
 */
export async function recordPayment({ agentId, payload }) {
  const { error, value } = validateRecordPayment(payload);
  if (error) {
    throw createError(error, 400, "VALIDATION_ERROR");
  }

  const { reservationId, method, amount, reference, notes } = value;

  return prisma.$transaction(async (tx) => {
    const reservation = await findReservationForPayment(reservationId, tx);

    if (!reservation) {
      throw createError("Réservation introuvable.", 404, "NOT_FOUND");
    }

    if (reservation.status === "CANCELLED") {
      throw createError(
        "Impossible d'enregistrer un règlement pour une réservation annulée.",
        409,
        "RESERVATION_CANCELLED"
      );
    }

    if (reservation.status === "CONFIRMED" || reservation.payment) {
      throw createError(
        "Cette réservation a déjà été réglée et confirmée.",
        409,
        "ALREADY_PAID"
      );
    }

    const expectedAmount =
      reservation.totalAmount !== null && reservation.totalAmount !== undefined
        ? Number(reservation.totalAmount)
        : calculateReservationCost({
            room: reservation.room,
            startAt: reservation.startAt,
            endAt: reservation.endAt,
            purpose: reservation.purpose,
            participants: reservation.participants,
          }).amount;

    if (!Number.isFinite(expectedAmount) || expectedAmount <= 0) {
      throw createError(
        "Le montant de cette réservation est invalide.",
        400,
        "INVALID_AMOUNT"
      );
    }

    if (amount !== undefined && Math.abs(amount - expectedAmount) > 0.01) {
      throw createError(
        `Le montant saisi (${formatAmount(amount)}) ne correspond pas au montant dû (${formatAmount(expectedAmount)}).`,
        400,
        "AMOUNT_MISMATCH"
      );
    }

    const finalAmount = amount ?? expectedAmount;
    const receiptNumber = generateReceiptNumber();

    const { payment, reservation: updatedReservation } =
      await createPaymentAndConfirmReservation(tx, {
        reservationId,
        agentId,
        amount: finalAmount,
        currency: DEFAULT_CURRENCY,
        method,
        reference,
        receiptNumber,
        notes,
      });

    const receipt = buildReceiptPayload({
      ...payment,
      reservation: {
        ...payment.reservation,
        status: updatedReservation.status,
      },
    });

    return {
      payment: {
        id: payment.id,
        reservationId: payment.reservationId,
        receiptNumber: payment.receiptNumber,
        amount: Number(payment.amount),
        formattedAmount: formatAmount(payment.amount, payment.currency),
        currency: payment.currency,
        method: payment.method,
        methodLabel: PAYMENT_METHOD_LABELS[payment.method] || payment.method,
        reference: payment.reference,
        notes: payment.notes,
        paidAt: payment.paidAt,
        agent: payment.agent,
      },
      reservation: enrichReservationWithCost(updatedReservation),
      receipt,
    };
  });
}

/**
 * Récupère le reçu de paiement par identifiant de paiement ou de réservation.
 * Vérifie que l'utilisateur est Agent de paiement, Gérant, ou le propriétaire de la réservation.
 */
export async function getPaymentReceipt(id, { userId, role }) {
  if (!isValidUuid(id)) {
    throw createError("Identifiant invalide.", 400, "INVALID_ID");
  }

  const payment = await findPaymentByIdOrReservationId(id);
  if (!payment) {
    throw createError("Reçu de paiement introuvable.", 404, "RECEIPT_NOT_FOUND");
  }

  const isPrivileged =
    role === ROLES.AGENT_PAIEMENT ||
    role === ROLES.GERANT ||
    role === ROLES.AGENT_SUIVI;

  if (!isPrivileged && payment.reservation?.userId !== userId) {
    throw createError(
      "Vous n'avez pas les droits nécessaires pour consulter ce reçu.",
      403,
      "FORBIDDEN"
    );
  }

  return buildReceiptPayload(payment);
}
