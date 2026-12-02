/** @jest-environment node */

jest.mock("../repositories/planning.repository", () => ({
  findReservationsForDay: jest.fn(),
  findActiveRoomsForPlanning: jest.fn(),
}));

const {
  findActiveRoomsForPlanning,
  findReservationsForDay,
} = require("../repositories/planning.repository");
const { getDailyPlanning, PLANNING_ERRORS } = require("./planning.service");

// Lundi 30/11/2026, 11:00 à Tunis.
const NOW = new Date("2026-11-30T10:00:00Z");

const atlas = { id: "room-atlas", name: "Salle Atlas", capacity: 8, roomType: "MEETING", customRoomType: null };
const oasis = { id: "room-oasis", name: "Salle Oasis", capacity: 20, roomType: "TRAINING", customRoomType: null };

const client = {
  id: "user-1",
  firstName: "Amira",
  lastName: "Ben Salah",
  email: "amira@example.com",
  profileType: "STUDENT",
};

function dbReservation(id, startAt, endAt, extra = {}) {
  return {
    id,
    purpose: "MEETING",
    status: "CONFIRMED",
    startAt: new Date(startAt),
    endAt: new Date(endAt),
    participants: 4,
    room: atlas,
    user: client,
    payment: { receiptNumber: `REC-${id}`, paidAt: new Date(startAt) },
    ...extra,
  };
}

beforeEach(() => {
  jest.resetAllMocks();
  findActiveRoomsForPlanning.mockResolvedValue([atlas, oasis]);
});

describe("getDailyPlanning — sélection du jour", () => {
  test("par défaut, interroge la journée en cours à l'heure du centre", async () => {
    findReservationsForDay.mockResolvedValue([]);

    const planning = await getDailyPlanning({ now: NOW });

    expect(planning.date).toBe("2026-11-30");
    expect(planning.isToday).toBe(true);
    expect(findReservationsForDay).toHaveBeenCalledWith({
      dayStart: new Date("2026-11-29T23:00:00Z"),
      dayEnd: new Date("2026-11-30T23:00:00Z"),
    });
  });

  test("juste après minuit à Tunis, c'est déjà le jour suivant", async () => {
    findReservationsForDay.mockResolvedValue([]);

    const planning = await getDailyPlanning({ now: new Date("2026-11-30T23:15:00Z") });

    expect(planning.date).toBe("2026-12-01");
  });

  test("accepte une autre date (préparer le lendemain)", async () => {
    findReservationsForDay.mockResolvedValue([]);

    const planning = await getDailyPlanning({ date: "2026-12-01", now: NOW });

    expect(planning).toMatchObject({ date: "2026-12-01", isToday: false });
    expect(findReservationsForDay).toHaveBeenCalledWith({
      dayStart: new Date("2026-11-30T23:00:00Z"),
      dayEnd: new Date("2026-12-01T23:00:00Z"),
    });
  });

  test.each(["30/11/2026", "2026-02-30", "demain"])("rejette la date %p", async (date) => {
    await expect(getDailyPlanning({ date, now: NOW })).rejects.toMatchObject({
      status: 400,
      message: PLANNING_ERRORS.invalidDate,
    });
    expect(findReservationsForDay).not.toHaveBeenCalled();
  });
});

describe("getDailyPlanning — contenu", () => {
  test("renvoie les données client, salle, horaire, participants et statut", async () => {
    findReservationsForDay.mockResolvedValue([
      dbReservation("r1", "2026-11-30T09:00:00Z", "2026-11-30T11:00:00Z"),
    ]);

    const { reservations } = await getDailyPlanning({ now: NOW });

    expect(reservations).toEqual([
      {
        id: "r1",
        startAt: new Date("2026-11-30T09:00:00Z"),
        endAt: new Date("2026-11-30T11:00:00Z"),
        participants: 4,
        purpose: "MEETING",
        status: "CONFIRMED",
        timeStatus: "IN_PROGRESS",
        paid: true,
        receiptNumber: "REC-r1",
        room: atlas,
        client: {
          id: "user-1",
          firstName: "Amira",
          lastName: "Ben Salah",
          fullName: "Amira Ben Salah",
          email: "amira@example.com",
          profileType: "STUDENT",
        },
      },
    ]);
  });

  test("ne divulgue pas de données sensibles du client", async () => {
    findReservationsForDay.mockResolvedValue([
      dbReservation("r1", "2026-11-30T09:00:00Z", "2026-11-30T11:00:00Z", {
        user: { ...client, passwordHash: "hash" },
      }),
    ]);

    const { reservations } = await getDailyPlanning({ now: NOW });

    expect(JSON.stringify(reservations)).not.toContain("hash");
  });

  test("une réservation non payée est signalée comme telle", async () => {
    findReservationsForDay.mockResolvedValue([
      dbReservation("r1", "2026-11-30T13:00:00Z", "2026-11-30T14:00:00Z", {
        status: "PENDING_PAYMENT",
        payment: null,
      }),
    ]);

    const { reservations } = await getDailyPlanning({ now: NOW });

    expect(reservations[0]).toMatchObject({ paid: false, receiptNumber: null, timeStatus: "UPCOMING" });
  });
});

describe("getDailyPlanning — filtres par statut et salles occupées", () => {
  beforeEach(() => {
    findReservationsForDay.mockResolvedValue([
      dbReservation("finished", "2026-11-30T07:00:00Z", "2026-11-30T08:00:00Z", { room: oasis }),
      dbReservation("in-progress", "2026-11-30T09:00:00Z", "2026-11-30T11:00:00Z"),
      dbReservation("upcoming", "2026-11-30T14:00:00Z", "2026-11-30T16:00:00Z", { room: oasis }),
      dbReservation("cancelled", "2026-11-30T09:30:00Z", "2026-11-30T10:30:00Z", { room: oasis, status: "CANCELLED" }),
    ]);
  });

  test.each([
    ["UPCOMING", ["upcoming"]],
    ["IN_PROGRESS", ["in-progress"]],
    ["FINISHED", ["finished"]],
    ["CANCELLED", ["cancelled"]],
    [undefined, ["finished", "in-progress", "upcoming", "cancelled"]],
  ])("filtre %p", async (status, ids) => {
    const { reservations } = await getDailyPlanning({ status, now: NOW });
    expect(reservations.map((r) => r.id)).toEqual(ids);
  });

  test("le résumé compte toute la journée, quel que soit le filtre", async () => {
    const { summary } = await getDailyPlanning({ status: "UPCOMING", now: NOW });

    expect(summary).toEqual({
      ALL: 4,
      UPCOMING: 1,
      IN_PROGRESS: 1,
      FINISHED: 1,
      CANCELLED: 1,
      occupiedRooms: 1,
      totalRooms: 2,
    });
  });

  test("indique les salles occupées et la prochaine réservation", async () => {
    const { rooms } = await getDailyPlanning({ now: NOW });

    const [roomAtlas, roomOasis] = rooms;
    expect(roomAtlas).toMatchObject({ id: "room-atlas", occupied: true });
    expect(roomAtlas.currentReservation.client.fullName).toBe("Amira Ben Salah");
    // La réservation annulée dans Oasis ne l'occupe pas.
    expect(roomOasis).toMatchObject({ id: "room-oasis", occupied: false });
    expect(roomOasis.nextReservation.id).toBe("upcoming");
  });

  test("pas d'occupation en temps réel pour un autre jour", async () => {
    const { summary } = await getDailyPlanning({ date: "2026-12-01", now: NOW });
    expect(summary.occupiedRooms).toBe(0);
  });

  test("rejette un filtre inconnu", async () => {
    await expect(getDailyPlanning({ status: "PAID", now: NOW })).rejects.toMatchObject({
      status: 400,
      message: PLANNING_ERRORS.invalidStatus,
    });
  });
});
