/** @jest-environment node */
import {
  computeRoomOccupancy,
  countByTimeStatus,
  filterByTimeStatus,
  getCenterDateKey,
  getDayBounds,
  getTimeStatus,
  isValidDateKey,
  shiftDateKey,
} from "./planning-day";

// Rappel : Tunis = UTC+1. 10:00 à Tunis = 09:00Z.
const at = (iso) => new Date(iso);

function reservation(id, startAt, endAt, extra = {}) {
  return { id, startAt, endAt, status: "CONFIRMED", room: { id: "room-1" }, ...extra };
}

describe("sélection du jour (heure du centre)", () => {
  test("le jour du centre suit l'heure de Tunis, pas l'heure UTC", () => {
    // 23:30 UTC le 30/11 = 00:30 le 1/12 à Tunis.
    expect(getCenterDateKey(at("2026-11-30T23:30:00Z"))).toBe("2026-12-01");
    expect(getCenterDateKey(at("2026-11-30T22:59:00Z"))).toBe("2026-11-30");
  });

  test("bornes de la journée : minuit à minuit, heure de Tunis", () => {
    const { start, end } = getDayBounds("2026-11-30");
    expect(start.toISOString()).toBe("2026-11-29T23:00:00.000Z");
    expect(end.toISOString()).toBe("2026-11-30T23:00:00.000Z");
  });

  test.each([["2026-11-30", true], ["2028-02-29", true], ["2026-02-30", false], ["2026-13-01", false], ["30/11/2026", false], ["", false], [null, false]])(
    "isValidDateKey(%p) = %p",
    (value, expected) => {
      expect(isValidDateKey(value)).toBe(expected);
    },
  );

  test("navigation jour précédent / suivant, y compris entre deux mois", () => {
    expect(shiftDateKey("2026-11-30", 1)).toBe("2026-12-01");
    expect(shiftDateKey("2026-12-01", -1)).toBe("2026-11-30");
  });
});

describe("statut horaire", () => {
  const r = reservation("r", "2026-11-30T09:00:00Z", "2026-11-30T11:00:00Z");

  test("à venir avant le début", () => {
    expect(getTimeStatus(r, at("2026-11-30T08:59:59Z"))).toBe("UPCOMING");
  });

  test("en cours dès l'heure de début", () => {
    expect(getTimeStatus(r, at("2026-11-30T09:00:00Z"))).toBe("IN_PROGRESS");
  });

  test("terminée à l'heure de fin", () => {
    expect(getTimeStatus(r, at("2026-11-30T11:00:00Z"))).toBe("FINISHED");
  });

  test("une réservation annulée reste annulée, quelle que soit l'heure", () => {
    expect(getTimeStatus({ ...r, status: "CANCELLED" }, at("2026-11-30T10:00:00Z"))).toBe("CANCELLED");
  });
});

describe("filtres par statut", () => {
  const now = at("2026-11-30T10:00:00Z");
  const list = [
    reservation("finished", "2026-11-30T07:00:00Z", "2026-11-30T08:00:00Z"),
    reservation("in-progress", "2026-11-30T09:30:00Z", "2026-11-30T11:00:00Z"),
    reservation("upcoming", "2026-11-30T14:00:00Z", "2026-11-30T15:00:00Z"),
    reservation("cancelled", "2026-11-30T09:30:00Z", "2026-11-30T11:00:00Z", { status: "CANCELLED" }),
  ];

  test.each([
    ["UPCOMING", ["upcoming"]],
    ["IN_PROGRESS", ["in-progress"]],
    ["FINISHED", ["finished"]],
    ["CANCELLED", ["cancelled"]],
    ["ALL", ["finished", "in-progress", "upcoming", "cancelled"]],
  ])("filtre %s", (filter, ids) => {
    expect(filterByTimeStatus(list, filter, now).map((x) => x.id)).toEqual(ids);
  });

  test("compteurs par statut", () => {
    expect(countByTimeStatus(list, now)).toEqual({
      ALL: 4,
      UPCOMING: 1,
      IN_PROGRESS: 1,
      FINISHED: 1,
      CANCELLED: 1,
    });
  });
});

describe("salles occupées", () => {
  const now = at("2026-11-30T10:00:00Z");
  const rooms = [{ id: "atlas", name: "Atlas" }, { id: "oasis", name: "Oasis" }, { id: "calme", name: "Calme" }];

  test("une salle est occupée seulement pendant une réservation en cours", () => {
    const occupancy = computeRoomOccupancy(
      rooms,
      [
        reservation("now", "2026-11-30T09:00:00Z", "2026-11-30T11:00:00Z", { room: { id: "atlas" } }),
        reservation("later", "2026-11-30T13:00:00Z", "2026-11-30T14:00:00Z", { room: { id: "oasis" } }),
        reservation("soon", "2026-11-30T11:00:00Z", "2026-11-30T12:00:00Z", { room: { id: "oasis" } }),
      ],
      now,
    );

    const [atlas, oasis, calme] = occupancy;
    expect(atlas.occupied).toBe(true);
    expect(atlas.currentReservation.id).toBe("now");
    expect(oasis.occupied).toBe(false);
    // La prochaine réservation est la plus proche, quel que soit l'ordre reçu.
    expect(oasis.nextReservation.id).toBe("soon");
    expect(calme).toMatchObject({ occupied: false, currentReservation: null, nextReservation: null });
  });

  test("une réservation annulée n'occupe pas la salle", () => {
    const [atlas] = computeRoomOccupancy(
      rooms.slice(0, 1),
      [reservation("x", "2026-11-30T09:00:00Z", "2026-11-30T11:00:00Z", { room: { id: "atlas" }, status: "CANCELLED" })],
      now,
    );
    expect(atlas.occupied).toBe(false);
  });

  test("une réservation en attente de paiement occupe la salle (le client est présent)", () => {
    const [atlas] = computeRoomOccupancy(
      rooms.slice(0, 1),
      [reservation("x", "2026-11-30T09:00:00Z", "2026-11-30T11:00:00Z", { room: { id: "atlas" }, status: "PENDING_PAYMENT" })],
      now,
    );
    expect(atlas.occupied).toBe(true);
  });
});
