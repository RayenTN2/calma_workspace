/** @jest-environment node */

jest.mock("@/infrastructure/database/prisma", () => ({
  prisma: {
    $transaction: jest.fn(),
    payment: { create: jest.fn(), findFirst: jest.fn() },
    reservation: { findUnique: jest.fn(), update: jest.fn(), findMany: jest.fn() },
  },
}));

jest.mock("@/features/reservations/services/pricing.service", () => ({
  calculateReservationCost: jest.fn(() => ({ amount: 50 })),
  enrichReservationWithCost: jest.fn((r) => r),
  formatAmount: jest.fn((amount, currency = "DT") => `${Number(amount).toFixed(2)} ${currency}`),
}));

jest.mock("../repositories/payment.repository", () => ({
  findReservationForPayment: jest.fn(),
  createPaymentAndConfirmReservation: jest.fn(),
  findPaymentByIdOrReservationId: jest.fn(),
  findReservationsForPaymentAgent: jest.fn(),
}));

const {
  generateReceiptNumber,
  buildReceiptPayload,
} = require("./payment.service");

describe("generateReceiptNumber", () => {
  it("génère un numéro au format REC-YYYYMMDD-XXXXXX", () => {
    const num = generateReceiptNumber(new Date("2026-11-29T11:00:00Z"));
    expect(num).toMatch(/^REC-20261129-[0-9A-F]{6}$/);
  });

  it("génère des numéros uniques à chaque appel", () => {
    const nums = new Set(Array.from({ length: 50 }, () => generateReceiptNumber()));
    expect(nums.size).toBe(50);
  });

  it("utilise la date courante par défaut", () => {
    const before = Date.now();
    const num = generateReceiptNumber();
    const after = Date.now();
    // Extract date portion
    const datePart = num.slice(4, 12); // e.g. "20261129"
    const year = parseInt(datePart.slice(0, 4), 10);
    const month = parseInt(datePart.slice(4, 6), 10);
    const day = parseInt(datePart.slice(6, 8), 10);
    const reconstructed = new Date(year, month - 1, day).getTime();
    const startOfToday = new Date(before).setHours(0, 0, 0, 0);
    expect(reconstructed).toBeGreaterThanOrEqual(startOfToday);
  });
});

describe("buildReceiptPayload", () => {
  const mockPayment = {
    id: "pay-1",
    receiptNumber: "REC-20261129-ABCDEF",
    paidAt: new Date("2026-11-29T10:00:00Z"),
    amount: "50.00",
    currency: "DT",
    method: "CASH",
    reference: null,
    notes: null,
    agent: {
      id: "agent-1",
      firstName: "Hana",
      lastName: "Ben Ali",
      email: "hana@calma.tn",
    },
    reservation: {
      id: "res-1",
      purpose: "MEETING",
      status: "CONFIRMED",
      startAt: new Date("2026-11-30T09:00:00Z"),
      endAt: new Date("2026-11-30T11:00:00Z"),
      participants: 4,
      user: {
        id: "user-1",
        firstName: "Rayen",
        lastName: "Ben Youssef",
        email: "rayen@calma.tn",
      },
      room: {
        id: "room-1",
        name: "Salle Atlas",
        roomType: "MEETING",
        customRoomType: null,
        capacity: 8,
      },
    },
  };

  it("construit un reçu avec tous les champs attendus", () => {
    const receipt = buildReceiptPayload(mockPayment);

    expect(receipt.paymentId).toBe("pay-1");
    expect(receipt.receiptNumber).toBe("REC-20261129-ABCDEF");
    expect(receipt.amount).toBe(50);
    expect(receipt.formattedAmount).toBe("50.00 DT");
    expect(receipt.currency).toBe("DT");
    expect(receipt.method).toBe("CASH");
    expect(receipt.methodLabel).toBe("Espèces");
    expect(receipt.reference).toBeNull();
    expect(receipt.notes).toBeNull();

    expect(receipt.client.fullName).toBe("Rayen Ben Youssef");
    expect(receipt.client.email).toBe("rayen@calma.tn");

    expect(receipt.agent.fullName).toBe("Hana Ben Ali");

    expect(receipt.reservation.id).toBe("res-1");
    expect(receipt.reservation.room.name).toBe("Salle Atlas");
    expect(receipt.reservation.participants).toBe(4);
  });

  it("tolère un paiement sans agent ni user", () => {
    const receipt = buildReceiptPayload({
      ...mockPayment,
      agent: null,
      reservation: { ...mockPayment.reservation, user: null },
    });
    expect(receipt.agent).toBeNull();
    expect(receipt.client).toBeNull();
  });

  it("tolère une réservation sans salle", () => {
    const receipt = buildReceiptPayload({
      ...mockPayment,
      reservation: { ...mockPayment.reservation, room: null },
    });
    expect(receipt.reservation.room).toBeNull();
  });

  it("construit les labels de méthode pour CARD", () => {
    const receipt = buildReceiptPayload({ ...mockPayment, method: "CARD" });
    expect(receipt.methodLabel).toBe("Carte bancaire");
  });

  it("construit les labels de méthode pour BANK_TRANSFER", () => {
    const receipt = buildReceiptPayload({ ...mockPayment, method: "BANK_TRANSFER" });
    expect(receipt.methodLabel).toBe("Virement bancaire");
  });

  it("construit les labels de méthode pour CHEQUE", () => {
    const receipt = buildReceiptPayload({ ...mockPayment, method: "CHEQUE" });
    expect(receipt.methodLabel).toBe("Chèque");
  });
});
