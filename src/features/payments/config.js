import { ROLES } from "@/features/auth/roles";

export const PAYMENT_METHODS = Object.freeze({
  CASH: "CASH",
  CARD: "CARD",
  BANK_TRANSFER: "BANK_TRANSFER",
  CHEQUE: "CHEQUE",
});

export const VALID_PAYMENT_METHODS = Object.freeze(Object.values(PAYMENT_METHODS));

export const PAYMENT_METHOD_LABELS = Object.freeze({
  [PAYMENT_METHODS.CASH]: "Espèces",
  [PAYMENT_METHODS.CARD]: "Carte bancaire",
  [PAYMENT_METHODS.BANK_TRANSFER]: "Virement bancaire",
  [PAYMENT_METHODS.CHEQUE]: "Chèque",
});

export const PAYMENT_AGENT_ROLES = Object.freeze([ROLES.AGENT_PAIEMENT]);

export const RECEIPT_VIEW_ROLES = Object.freeze([
  ROLES.AGENT_PAIEMENT,
  ROLES.GERANT,
  ROLES.USER,
  ROLES.AGENT_SUIVI,
]);

export const DEFAULT_CURRENCY = "DT";
