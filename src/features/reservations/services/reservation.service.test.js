/** @jest-environment node */

jest.mock("@/infrastructure/database/prisma", () => ({
  prisma: {
    $transaction: jest.fn(),
  },
}));

jest.mock("../repositories/reservation.repository", () => ({
  findReservationUserProfile: jest.fn(),
  hasValidatedParentalAuthorization: jest.fn(),
  findRoomById: jest.fn(),
  findConflictingReservations: jest.fn(),
  createReservation: jest.fn(),
  findReservationById: jest.fn(),
  findReservationsByUserId: jest.fn(),
  findAllReservations: jest.fn(),
  updateReservationStatus: jest.fn(),
  findReservationsDueForReminder: jest.fn(),
  markReminderSent: jest.fn(),
}));

jest.mock("@/features/auth/repositories/auth.repository", () => ({
  findUserById: jest.fn(),
}));

jest.mock("@/infrastructure/email/mailer", () => ({
  sendReservationConfirmationEmail: jest.fn(),
  sendReservationReminderEmail: jest.fn(),
  sendVerificationEmail: jest.fn(),
}));

const { prisma } = require("@/infrastructure/database/prisma");
const {
  findReservationUserProfile,
  hasValidatedParentalAuthorization,
  findRoomById,
  findConflictingReservations,
  createReservation: createReservationRecord,
  findReservationById,
  findReservationsByUserId,
  findAllReservations,
  updateReservationStatus,
  findReservationsDueForReminder,
  markReminderSent,
} = require("../repositories/reservation.repository");
const { findUserById } = require("@/features/auth/repositories/auth.repository");
const {
  sendReservationConfirmationEmail,
  sendReservationReminderEmail,
} = require("@/infrastructure/email/mailer");
const {
  createReservation,
  getReservationsForUser,
  getReservation,
  cancelReservation,
  sendUpcomingReservationReminders,
} = require("./reservation.service");

describe("Reservation Service", () => {
  const roomId = "11111111-1111-4111-8111-111111111111";
  const userId = "22222222-2222-4222-8222-222222222222";

  beforeEach(() => {
    jest.resetAllMocks();
    findReservationUserProfile.mockResolvedValue({ profileType: "STUDENT" });
    hasValidatedParentalAuthorization.mockResolvedValue(false);
  });

  describe("createReservation", () => {
    const validPayload = {
      roomId,
      purpose: "MEETING",
      participants: 6,
      date: "2026-11-25",
      startTime: "10:00",
      endTime: "12:00",
    };

    const mockRoom = {
      id: roomId,
      name: "Salle Atlas",
      capacity: 10,
      roomType: "MEETING",
      isActive: true,
    };

    test("creates a reservation successfully and blocks the slot", async () => {
      prisma.$transaction.mockImplementation((callback) => callback(prisma));
      findRoomById.mockResolvedValue(mockRoom);
      findConflictingReservations.mockResolvedValue([]);
      findUserById.mockResolvedValue({
        id: userId,
        firstName: "Rayen",
        email: "client@example.com",
      });
      createReservationRecord.mockResolvedValue({
        id: "res-1",
        userId,
        roomId,
        purpose: "MEETING",
        status: "PENDING_PAYMENT",
        startAt: new Date("2026-11-25T10:00:00+01:00"),
        endAt: new Date("2026-11-25T12:00:00+01:00"),
        participants: 6,
        room: mockRoom,
      });

      const result = await createReservation({
        userId,
        payload: validPayload,
      });

      expect(result.id).toBe("res-1");
      expect(result.status).toBe("PENDING_PAYMENT");
      expect(result.totalAmount).toBe(50.0); // 2 hours in MEETING (GROUP) @ 25 DT/h
      expect(result.formattedTotalAmount).toBe("50.00 DT");
      expect(result.cost).toBeDefined();
      expect(result.cost.amount).toBe(50.0);
      expect(result.cost.typology).toBe("GROUP");
      expect(findRoomById).toHaveBeenCalledWith(roomId, prisma);
      expect(findConflictingReservations).toHaveBeenCalled();
      expect(createReservationRecord).toHaveBeenCalledWith(
        prisma,
        expect.objectContaining({
          userId,
          roomId,
          purpose: "MEETING",
          participants: 6,
          status: "PENDING_PAYMENT",
          totalAmount: 50.0,
        })
      );
      expect(findUserById).toHaveBeenCalledWith(userId);
      expect(sendReservationConfirmationEmail).toHaveBeenCalledTimes(1);
      const emailCall = sendReservationConfirmationEmail.mock.calls[0][0];
      expect(emailCall.to).toBe("client@example.com");
      expect(emailCall.firstName).toBe("Rayen");
      expect(emailCall.roomName).toBe("Salle Atlas");
      expect(emailCall.totalAmount).toBe(50);
    });

    test("still succeeds when confirmation email fails", async () => {
      prisma.$transaction.mockImplementation((callback) => callback(prisma));
      findRoomById.mockResolvedValue(mockRoom);
      findConflictingReservations.mockResolvedValue([]);
      findUserById.mockResolvedValue({
        id: userId,
        firstName: "Rayen",
        email: "client@example.com",
      });
      createReservationRecord.mockResolvedValue({
        id: "res-email-fail",
        userId,
        roomId,
        purpose: "MEETING",
        status: "PENDING_PAYMENT",
        startAt: new Date("2026-11-25T10:00:00+01:00"),
        endAt: new Date("2026-11-25T12:00:00+01:00"),
        participants: 6,
        room: mockRoom,
      });
      sendReservationConfirmationEmail.mockRejectedValue(
        new Error("SMTP down")
      );

      const result = await createReservation({
        userId,
        payload: validPayload,
      });

      expect(result.id).toBe("res-email-fail");
      expect(sendReservationConfirmationEmail).toHaveBeenCalledTimes(1);
    });

    test("throws 404 when room does not exist", async () => {
      prisma.$transaction.mockImplementation((callback) => callback(prisma));
      findRoomById.mockResolvedValue(null);

      await expect(
        createReservation({ userId, payload: validPayload })
      ).rejects.toMatchObject({
        message: "Room not found.",
        status: 404,
      });
      expect(createReservationRecord).not.toHaveBeenCalled();
    });

    test("throws 400 when room is inactive", async () => {
      prisma.$transaction.mockImplementation((callback) => callback(prisma));
      findRoomById.mockResolvedValue({ ...mockRoom, isActive: false });

      await expect(
        createReservation({ userId, payload: validPayload })
      ).rejects.toMatchObject({
        message: "This room is currently inactive.",
        status: 400,
      });
    });

    test("throws 400 when participants exceed room capacity", async () => {
      prisma.$transaction.mockImplementation((callback) => callback(prisma));
      findRoomById.mockResolvedValue({ ...mockRoom, capacity: 4 });

      await expect(
        createReservation({
          userId,
          payload: { ...validPayload, participants: 8 },
        })
      ).rejects.toMatchObject({
        message: expect.stringContaining("dépasse la capacité"),
        status: 400,
      });
    });

    test("throws 400 when room type does not match purpose", async () => {
      prisma.$transaction.mockImplementation((callback) => callback(prisma));
      findRoomById.mockResolvedValue({ ...mockRoom, roomType: "INDIVIDUAL" });

      await expect(
        createReservation({
          userId,
          payload: { ...validPayload, purpose: "MEETING" },
        })
      ).rejects.toMatchObject({
        message: expect.stringContaining("not compatible with the selected purpose"),
        status: 400,
      });
    });

    test("throws 409 conflict when room is already reserved for an overlapping slot", async () => {
      prisma.$transaction.mockImplementation((callback) => callback(prisma));
      findRoomById.mockResolvedValue(mockRoom);
      findConflictingReservations.mockResolvedValue([
        {
          id: "existing-res",
          startAt: new Date("2026-11-25T11:00:00+01:00"),
          endAt: new Date("2026-11-25T13:00:00+01:00"),
          status: "PENDING_PAYMENT",
        },
      ]);

      await expect(
        createReservation({ userId, payload: validPayload })
      ).rejects.toMatchObject({
        message: "Ce créneau chevauche une réservation existante (temps de battement inclus).",
        status: 409,
      });

      expect(createReservationRecord).not.toHaveBeenCalled();
    });

    test("throws 409 conflict when room has an existing reservation within buffer time", async () => {
      prisma.$transaction.mockImplementation((callback) => callback(prisma));
      findRoomById.mockResolvedValue(mockRoom);
      // Existing reservation from 12:10 to 14:00; requested is 10:00 to 12:00 (only 10 min gap < 15 min buffer)
      findConflictingReservations.mockResolvedValue([
        {
          id: "existing-res",
          startAt: new Date("2026-11-25T12:10:00+01:00"),
          endAt: new Date("2026-11-25T14:00:00+01:00"),
          status: "CONFIRMED",
        },
      ]);

      await expect(
        createReservation({ userId, payload: validPayload })
      ).rejects.toMatchObject({
        message: "Ce créneau chevauche une réservation existante (temps de battement inclus).",
        status: 409,
      });

      expect(createReservationRecord).not.toHaveBeenCalled();
    });

    test("allows reservation when buffer time is respected after requested slot", async () => {
      prisma.$transaction.mockImplementation((callback) => callback(prisma));
      findRoomById.mockResolvedValue(mockRoom);
      // Existing reservation starts at 12:15; requested ends at 12:00 (15 min buffer respected)
      findConflictingReservations.mockResolvedValue([
        {
          id: "existing-res",
          startAt: new Date("2026-11-25T12:15:00+01:00"),
          endAt: new Date("2026-11-25T14:00:00+01:00"),
          status: "CONFIRMED",
        },
      ]);
      createReservationRecord.mockResolvedValue({ id: "res-after-buffer" });

      const res = await createReservation({ userId, payload: validPayload });
      expect(res.id).toBe("res-after-buffer");
    });

    test("allows reservation when buffer time is respected before requested slot", async () => {
      prisma.$transaction.mockImplementation((callback) => callback(prisma));
      findRoomById.mockResolvedValue(mockRoom);
      // Existing reservation ends at 09:45; requested starts at 10:00 (15 min buffer respected)
      findConflictingReservations.mockResolvedValue([
        {
          id: "existing-res",
          startAt: new Date("2026-11-25T08:00:00+01:00"),
          endAt: new Date("2026-11-25T09:45:00+01:00"),
          status: "CONFIRMED",
        },
      ]);
      createReservationRecord.mockResolvedValue({ id: "res-before-buffer" });

      const res = await createReservation({ userId, payload: validPayload });
      expect(res.id).toBe("res-before-buffer");
    });
  });

  describe("getReservationsForUser", () => {
    test("returns user reservations for customer", async () => {
      const mockList = [{ id: "r1", userId }];
      findReservationsByUserId.mockResolvedValue(mockList);

      const result = await getReservationsForUser(userId, "USER");
      expect(result).toEqual(mockList);
      expect(findReservationsByUserId).toHaveBeenCalledWith(userId);
      expect(findAllReservations).not.toHaveBeenCalled();
    });

    test("returns all reservations for manager", async () => {
      const mockList = [{ id: "r1" }, { id: "r2" }];
      findAllReservations.mockResolvedValue(mockList);

      const result = await getReservationsForUser(userId, "GERANT");
      expect(result).toEqual(mockList);
      expect(findAllReservations).toHaveBeenCalled();
    });
  });

  describe("getReservation", () => {
    test("returns reservation for owner", async () => {
      const mock = { id: "r1", userId };
      findReservationById.mockResolvedValue(mock);

      const result = await getReservation("r1", { userId, role: "USER" });
      expect(result).toEqual(mock);
    });

    test("throws 403 when user is not owner and not GERANT", async () => {
      findReservationById.mockResolvedValue({ id: "r1", userId: "other-user" });

      await expect(
        getReservation("r1", { userId, role: "USER" })
      ).rejects.toMatchObject({
        status: 403,
      });
    });

    test("allows GERANT to view another user reservation", async () => {
      const mock = { id: "r1", userId: "other-user" };
      findReservationById.mockResolvedValue(mock);

      const result = await getReservation("r1", { userId, role: "GERANT" });
      expect(result).toEqual(mock);
    });

    test("throws 404 when reservation not found", async () => {
      findReservationById.mockResolvedValue(null);

      await expect(
        getReservation("nonexistent", { userId, role: "USER" })
      ).rejects.toMatchObject({
        status: 404,
      });
    });
  });

  describe("cancelReservation", () => {
    test("cancels reservation successfully", async () => {
      findReservationById.mockResolvedValue({
        id: "r1",
        userId,
        status: "PENDING_PAYMENT",
      });
      updateReservationStatus.mockResolvedValue({
        id: "r1",
        status: "CANCELLED",
      });

      const result = await cancelReservation("r1", { userId, role: "USER" });
      expect(result.status).toBe("CANCELLED");
      expect(updateReservationStatus).toHaveBeenCalledWith("r1", "CANCELLED");
    });

    test("throws 400 if already cancelled", async () => {
      findReservationById.mockResolvedValue({
        id: "r1",
        userId,
        status: "CANCELLED",
      });

      await expect(
        cancelReservation("r1", { userId, role: "USER" })
      ).rejects.toMatchObject({
        status: 400,
        message: "This reservation is already cancelled.",
      });
    });
  });

  describe("sendUpcomingReservationReminders", () => {
    const now = new Date("2026-11-25T08:00:00+01:00");
    const soon = new Date("2026-11-25T10:00:00+01:00"); // within 24h window
    const later = new Date("2026-11-26T10:00:00+01:00"); // outside window

    beforeEach(() => {
      jest.useFakeTimers().setSystemTime(now);
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    test("sends reminders for upcoming reservations and marks them", async () => {
      findReservationsDueForReminder.mockResolvedValue([
        {
          id: "res-soon",
          user: { id: userId, firstName: "Rayen", email: "client@example.com" },
          room: { name: "Salle Atlas" },
          startAt: soon,
          endAt: new Date("2026-11-25T12:00:00+01:00"),
          reminderSentAt: null,
        },
        {
          id: "res-no-email",
          user: { id: userId, firstName: "Rayen", email: null },
          room: { name: "Salle Atlas" },
          startAt: soon,
          endAt: new Date("2026-11-25T12:00:00+01:00"),
          reminderSentAt: null,
        },
      ]);
      sendReservationReminderEmail.mockResolvedValue({ messageId: "<x>" });
      markReminderSent.mockResolvedValue({});

      const result = await sendUpcomingReservationReminders();

      expect(result.processed).toBe(2);
      expect(sendReservationReminderEmail).toHaveBeenCalledTimes(1);
      expect(markReminderSent).toHaveBeenCalledWith("res-soon", now);
      expect(result.results[0]).toMatchObject({ id: "res-soon", sent: true });
      expect(result.results[1]).toMatchObject({ id: "res-no-email", sent: false });
    });

    test("does not send reminders when none are due", async () => {
      findReservationsDueForReminder.mockResolvedValue([]);

      const result = await sendUpcomingReservationReminders();

      expect(result.processed).toBe(0);
      expect(sendReservationReminderEmail).not.toHaveBeenCalled();
    });

    test("continues and reports failure when email sending fails", async () => {
      findReservationsDueForReminder.mockResolvedValue([
        {
          id: "res-fail",
          user: { id: userId, firstName: "Rayen", email: "client@example.com" },
          room: { name: "Salle Atlas" },
          startAt: soon,
          endAt: new Date("2026-11-25T12:00:00+01:00"),
          reminderSentAt: null,
        },
      ]);
      sendReservationReminderEmail.mockRejectedValue(new Error("SMTP down"));

      const result = await sendUpcomingReservationReminders();

      expect(result.processed).toBe(1);
      expect(result.results[0]).toMatchObject({ id: "res-fail", sent: false });
      expect(markReminderSent).not.toHaveBeenCalled();
    });
  });
});
