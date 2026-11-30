/** @jest-environment node */

jest.mock("@/infrastructure/database/prisma", () => ({ prisma: {} }));

const { findActiveRoomsForPlanning, findReservationsForDay } = require("./planning.repository");

describe("findReservationsForDay", () => {
  test("sélectionne les réservations qui chevauchent la journée, par ordre chronologique", async () => {
    const client = { reservation: { findMany: jest.fn().mockResolvedValue([]) } };
    const dayStart = new Date("2026-11-29T23:00:00Z");
    const dayEnd = new Date("2026-11-30T23:00:00Z");

    await findReservationsForDay({ dayStart, dayEnd }, client);

    const query = client.reservation.findMany.mock.calls[0][0];
    // Chevauchement : commence avant la fin du jour ET finit après son début
    // (inclut une réservation commencée la veille au soir).
    expect(query.where).toEqual({ startAt: { lt: dayEnd }, endAt: { gt: dayStart } });
    expect(query.orderBy).toEqual([{ startAt: "asc" }, { endAt: "asc" }]);
  });

  test("ne lit que les champs utiles du client (pas de mot de passe)", async () => {
    const client = { reservation: { findMany: jest.fn().mockResolvedValue([]) } };

    await findReservationsForDay({ dayStart: new Date(), dayEnd: new Date() }, client);

    const { select } = client.reservation.findMany.mock.calls[0][0];
    expect(select.user.select).toEqual({
      id: true,
      firstName: true,
      lastName: true,
      email: true,
      profileType: true,
    });
    expect(select.participants).toBe(true);
    expect(select.status).toBe(true);
  });
});

describe("findActiveRoomsForPlanning", () => {
  test("ne renvoie que les salles actives", async () => {
    const client = { room: { findMany: jest.fn().mockResolvedValue([]) } };

    await findActiveRoomsForPlanning(client);

    expect(client.room.findMany.mock.calls[0][0].where).toEqual({ isActive: true });
  });
});
