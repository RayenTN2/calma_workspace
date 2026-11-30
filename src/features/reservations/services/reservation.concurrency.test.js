/** @jest-environment node */

// Corrections issues de la vérification d'intégration S2-T16 (voir docs/INTEGRATION.md) :
// - le refus du garde PostgreSQL (23P01) renvoie 409 et non 500 ;
// - l'email de confirmation part après la validation de la transaction.

jest.mock("@/infrastructure/database/prisma", () => ({ prisma: { $transaction: jest.fn() } }));
jest.mock("../repositories/reservation.repository", () => ({
  findReservationUserProfile: jest.fn(),
  hasValidatedParentalAuthorization: jest.fn(),
  findRoomById: jest.fn(),
  findConflictingReservations: jest.fn(),
  createReservation: jest.fn(),
}));
jest.mock("@/features/auth/repositories/auth.repository", () => ({ findUserById: jest.fn() }));
jest.mock("@/infrastructure/email/mailer", () => ({
  sendReservationConfirmationEmail: jest.fn(),
  sendReservationReminderEmail: jest.fn(),
}));

const { prisma } = require("@/infrastructure/database/prisma");
const repository = require("../repositories/reservation.repository");
const { findUserById } = require("@/features/auth/repositories/auth.repository");
const { sendReservationConfirmationEmail } = require("@/infrastructure/email/mailer");
const { createReservation, isOverlapViolation } = require("./reservation.service");

const roomId = "11111111-1111-4111-8111-111111111111";
const userId = "22222222-2222-4222-8222-222222222222";
const room = { id: roomId, name: "Salle Atlas", capacity: 10, roomType: "MEETING", isActive: true };
const payload = { roomId, purpose: "MEETING", participants: 4, date: "2031-03-10", startTime: "10:00", endTime: "11:00" };

// Erreur telle que Prisma 7 la renvoie quand le trigger reservations_overlap_guard refuse.
function prismaOverlapError() {
  return Object.assign(
    new Error("Database error. Code: `23P01`. Message: `This room is already booked for the selected time slot.`"),
    {
      code: "P2039",
      meta: { driverAdapterError: { cause: { originalCode: "23P01" } } },
    },
  );
}

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
  repository.findReservationUserProfile.mockResolvedValue({ profileType: "STUDENT" });
  repository.findRoomById.mockResolvedValue(room);
  repository.findConflictingReservations.mockResolvedValue([]);
  findUserById.mockResolvedValue({ id: userId, firstName: "Alice", email: "alice@example.com" });
});

afterEach(() => {
  console.error.mockRestore();
});

describe("isOverlapViolation", () => {
  test("reconnaît le refus du garde PostgreSQL", () => {
    expect(isOverlapViolation(prismaOverlapError())).toBe(true);
    expect(isOverlapViolation(new Error("Code: `23P01`"))).toBe(true);
  });

  test("ne confond pas les autres erreurs", () => {
    expect(isOverlapViolation(new Error("connection refused"))).toBe(false);
    expect(isOverlapViolation(Object.assign(new Error("unique"), { code: "P2002" }))).toBe(false);
    expect(isOverlapViolation(undefined)).toBe(false);
  });
});

describe("createReservation — demandes simultanées", () => {
  test("le refus de la base (réservation concurrente) devient un 409 CONFLICT", async () => {
    prisma.$transaction.mockImplementation(async (callback) => {
      await callback(prisma);
      throw prismaOverlapError();
    });
    repository.createReservation.mockResolvedValue({ id: "r1", room });

    await expect(createReservation({ userId, payload })).rejects.toMatchObject({
      status: 409,
      code: "CONFLICT",
    });
  });

  test("une autre erreur de base reste une erreur serveur", async () => {
    prisma.$transaction.mockRejectedValue(new Error("connection refused"));

    await expect(createReservation({ userId, payload })).rejects.toThrow("connection refused");
  });
});

describe("createReservation — email de confirmation", () => {
  test("envoyé seulement après la validation de la transaction", async () => {
    const order = [];
    prisma.$transaction.mockImplementation(async (callback) => {
      const value = await callback(prisma);
      order.push("commit");
      return value;
    });
    repository.createReservation.mockResolvedValue({ id: "r1", room, startAt: new Date(), endAt: new Date() });
    sendReservationConfirmationEmail.mockImplementation(async () => order.push("email"));

    await createReservation({ userId, payload });

    expect(order).toEqual(["commit", "email"]);
  });

  test("jamais envoyé si la base refuse la réservation", async () => {
    prisma.$transaction.mockImplementation(async (callback) => {
      await callback(prisma);
      throw prismaOverlapError();
    });
    repository.createReservation.mockResolvedValue({ id: "r1", room });

    await expect(createReservation({ userId, payload })).rejects.toMatchObject({ status: 409 });
    expect(sendReservationConfirmationEmail).not.toHaveBeenCalled();
  });

  test("un échec d'envoi ne fait pas échouer la réservation", async () => {
    prisma.$transaction.mockImplementation((callback) => callback(prisma));
    repository.createReservation.mockResolvedValue({ id: "r1", room, startAt: new Date(), endAt: new Date() });
    sendReservationConfirmationEmail.mockRejectedValue(new Error("SMTP indisponible"));

    await expect(createReservation({ userId, payload })).resolves.toMatchObject({ id: "r1" });
  });
});
