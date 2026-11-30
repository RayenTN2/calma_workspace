/** @jest-environment node */

const sendMailMock = jest.fn();

jest.mock("nodemailer", () => ({
  createTransport: jest.fn(() => ({
    sendMail: sendMailMock,
  })),
}));

const {
  sendReservationConfirmationEmail,
  sendReservationReminderEmail,
} = require("./mailer");

describe("Email mailer", () => {
  beforeEach(() => {
    sendMailMock.mockClear();
    sendMailMock.mockResolvedValue({ messageId: "<test>" });
  });

  describe("sendReservationConfirmationEmail", () => {
    test("sends a confirmation email with reservation details", async () => {
      await sendReservationConfirmationEmail({
        to: "client@example.com",
        firstName: "Rayen",
        roomName: "Salle Atlas",
        startAt: "2026-11-25T10:00:00+01:00",
        endAt: "2026-11-25T12:00:00+01:00",
        purpose: "MEETING",
        totalAmount: 50,
        currency: "DT",
      });

      expect(sendMailMock).toHaveBeenCalledTimes(1);
      const call = sendMailMock.mock.calls[0][0];
      expect(call.to).toBe("client@example.com");
      expect(call.subject).toContain("confirmée");
      expect(call.text).toContain("Rayen");
      expect(call.text).toContain("Salle Atlas");
      expect(call.text).toContain("MEETING");
      expect(call.html).toContain("50 DT");
    });

    test("displays 'à confirmer' when amount is undefined", async () => {
      await sendReservationConfirmationEmail({
        to: "client@example.com",
        firstName: "Rayen",
        roomName: "Salle Atlas",
        startAt: "2026-11-25T10:00:00+01:00",
        endAt: "2026-11-25T12:00:00+01:00",
        purpose: "MEETING",
      });

      const call = sendMailMock.mock.calls[0][0];
      expect(call.text).toContain("à confirmer");
      expect(call.html).toContain("à confirmer");
    });
  });

  describe("sendReservationReminderEmail", () => {
    test("sends a reminder email with slot details", async () => {
      await sendReservationReminderEmail({
        to: "client@example.com",
        firstName: "Rayen",
        roomName: "Salle Atlas",
        startAt: "2026-11-25T10:00:00+01:00",
        endAt: "2026-11-25T12:00:00+01:00",
      });

      expect(sendMailMock).toHaveBeenCalledTimes(1);
      const call = sendMailMock.mock.calls[0][0];
      expect(call.to).toBe("client@example.com");
      expect(call.subject).toContain("Rappel");
      expect(call.text).toContain("Rayen");
      expect(call.text).toContain("Salle Atlas");
      expect(call.html).toContain("Rappel");
    });
  });
});
