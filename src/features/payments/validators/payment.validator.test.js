/** @jest-environment node */

const {
  validateRecordPayment,
} = require("./payment.validator");

describe("validateRecordPayment", () => {
  const validPayload = {
    reservationId: "123e4567-e89b-12d3-a456-426614174000",
    method: "CASH",
  };

  it("accepte un payload minimal valide", () => {
    const { error, value } = validateRecordPayment(validPayload);
    expect(error).toBeUndefined();
    expect(value.reservationId).toBe(validPayload.reservationId);
    expect(value.method).toBe("CASH");
    expect(value.amount).toBeUndefined();
    expect(value.reference).toBeNull();
    expect(value.notes).toBeNull();
  });

  it("accepte un payload complet valide", () => {
    const { error, value } = validateRecordPayment({
      ...validPayload,
      method: "CARD",
      amount: 25.0,
      reference: "REF-123",
      notes: "Paiement CB le matin",
    });
    expect(error).toBeUndefined();
    expect(value.method).toBe("CARD");
    expect(value.amount).toBe(25.0);
    expect(value.reference).toBe("REF-123");
    expect(value.notes).toBe("Paiement CB le matin");
  });

  it("rejette un payload null", () => {
    const { error } = validateRecordPayment(null);
    expect(error).toMatch(/invalides/i);
  });

  it("rejette un payload tableau", () => {
    const { error } = validateRecordPayment([]);
    expect(error).toMatch(/invalides/i);
  });

  it("rejette un reservationId manquant", () => {
    const { error } = validateRecordPayment({ method: "CASH" });
    expect(error).toMatch(/réservation/i);
  });

  it("rejette un reservationId non-UUID", () => {
    const { error } = validateRecordPayment({
      reservationId: "not-a-uuid",
      method: "CASH",
    });
    expect(error).toMatch(/réservation/i);
  });

  it("rejette un mode de paiement invalide", () => {
    const { error } = validateRecordPayment({
      ...validPayload,
      method: "BITCOIN",
    });
    expect(error).toMatch(/mode de paiement/i);
  });

  it("rejette un montant négatif", () => {
    const { error } = validateRecordPayment({
      ...validPayload,
      amount: -5,
    });
    expect(error).toMatch(/montant/i);
  });

  it("rejette un montant égal à zéro", () => {
    const { error } = validateRecordPayment({
      ...validPayload,
      amount: 0,
    });
    expect(error).toMatch(/montant/i);
  });

  it("rejette une référence trop longue (>100)", () => {
    const { error } = validateRecordPayment({
      ...validPayload,
      reference: "R".repeat(101),
    });
    expect(error).toMatch(/référence/i);
  });

  it("rejette des notes trop longues (>500)", () => {
    const { error } = validateRecordPayment({
      ...validPayload,
      notes: "N".repeat(501),
    });
    expect(error).toMatch(/notes/i);
  });

  it("retourne amount arrondi à 2 décimales", () => {
    const { value } = validateRecordPayment({
      ...validPayload,
      amount: 15.9999,
    });
    expect(value.amount).toBe(16.0);
  });

  it.each(["CASH", "CARD", "BANK_TRANSFER", "CHEQUE"])(
    "accepte la méthode %s",
    (method) => {
      const { error } = validateRecordPayment({ ...validPayload, method });
      expect(error).toBeUndefined();
    }
  );

  it("traite une référence vide comme null", () => {
    const { value } = validateRecordPayment({
      ...validPayload,
      reference: "   ",
    });
    expect(value.reference).toBeNull();
  });

  it("traite des notes vides comme null", () => {
    const { value } = validateRecordPayment({
      ...validPayload,
      notes: "   ",
    });
    expect(value.notes).toBeNull();
  });
});
