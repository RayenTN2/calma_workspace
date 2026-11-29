import { VALID_PAYMENT_METHODS } from "../config";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidUuid(value) {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

/**
 * Valide les données d'enregistrement d'un règlement client.
 */
export function validateRecordPayment(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { error: "Données de paiement invalides." };
  }

  const reservationId =
    typeof payload.reservationId === "string" ? payload.reservationId.trim() : "";
  if (!isValidUuid(reservationId)) {
    return { error: "Identifiant de réservation invalide." };
  }

  const method = typeof payload.method === "string" ? payload.method.trim() : "";
  if (!VALID_PAYMENT_METHODS.includes(method)) {
    return {
      error: `Mode de paiement invalide. Modes acceptés : ${VALID_PAYMENT_METHODS.join(", ")}.`,
    };
  }

  let amount = undefined;
  if (payload.amount !== undefined && payload.amount !== null && payload.amount !== "") {
    const parsed = Number(payload.amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      return { error: "Le montant du règlement doit être un nombre strictement positif." };
    }
    amount = Number(parsed.toFixed(2));
  }

  let reference = null;
  if (payload.reference !== undefined && payload.reference !== null) {
    if (typeof payload.reference !== "string") {
      return { error: "La référence de paiement doit être une chaîne de caractères." };
    }
    const trimmed = payload.reference.trim();
    if (trimmed.length > 100) {
      return { error: "La référence de paiement ne doit pas dépasser 100 caractères." };
    }
    reference = trimmed || null;
  }

  let notes = null;
  if (payload.notes !== undefined && payload.notes !== null) {
    if (typeof payload.notes !== "string") {
      return { error: "Les notes doivent être une chaîne de caractères." };
    }
    const trimmed = payload.notes.trim();
    if (trimmed.length > 500) {
      return { error: "Les notes ne doivent pas dépasser 500 caractères." };
    }
    notes = trimmed || null;
  }

  return {
    value: {
      reservationId,
      method,
      amount,
      reference,
      notes,
    },
  };
}
