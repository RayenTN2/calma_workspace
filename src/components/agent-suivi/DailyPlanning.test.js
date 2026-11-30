import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import DailyPlanning, { PLANNING_MESSAGES } from "./DailyPlanning";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: jest.fn(), refresh: jest.fn() }),
}));

// Lundi 30/11/2026, 11:00 à Tunis (10:00 UTC).
const NOW = new Date("2026-11-30T10:00:00Z");
const TODAY = "2026-11-30";

const atlas = { id: "room-atlas", name: "Salle Atlas", capacity: 8, roomType: "MEETING" };
const oasis = { id: "room-oasis", name: "Salle Oasis", capacity: 20, roomType: "TRAINING" };

function entry(id, startAt, endAt, extra = {}) {
  return {
    id,
    startAt,
    endAt,
    participants: 3,
    purpose: "MEETING",
    status: "CONFIRMED",
    paid: true,
    room: atlas,
    client: {
      id: `client-${id}`,
      fullName: `Client ${id}`,
      email: `${id}@example.com`,
      profileType: "DEVELOPER",
    },
    ...extra,
  };
}

const planningOfToday = {
  date: TODAY,
  isToday: true,
  rooms: [atlas, oasis],
  reservations: [
    entry("matin", "2026-11-30T07:00:00Z", "2026-11-30T08:00:00Z", { room: oasis }),
    entry("encours", "2026-11-30T09:00:00Z", "2026-11-30T11:00:00Z", { participants: 6 }),
    entry("apresmidi", "2026-11-30T13:00:00Z", "2026-11-30T14:30:00Z", {
      room: oasis,
      status: "PENDING_PAYMENT",
      paid: false,
    }),
    entry("annulee", "2026-11-30T09:30:00Z", "2026-11-30T10:30:00Z", { room: oasis, status: "CANCELLED", paid: false }),
  ],
};

function mockApi(responses) {
  const queue = Array.isArray(responses) ? [...responses] : null;
  global.fetch = jest.fn(async (url) => {
    const next = queue ? queue.shift() ?? responses[responses.length - 1] : responses;
    if (next instanceof Error) throw next;
    const { status = 200, body } = typeof next === "function" ? next(url) : next;
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  });
}

function rows() {
  return screen.queryAllByTestId("planning-row");
}

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
});

afterEach(() => {
  jest.useRealTimers();
});

async function renderPlanning(props = {}) {
  render(<DailyPlanning user={{ firstName: "Nour", lastName: "Agent" }} initialDate={TODAY} {...props} />);
  await screen.findAllByTestId("planning-row");
}

describe("DailyPlanning — sélection du jour", () => {
  test("charge le planning du jour au premier affichage", async () => {
    mockApi({ body: planningOfToday });
    await renderPlanning();

    expect(global.fetch).toHaveBeenCalledWith(
      "/api/agent-suivi/planning?date=2026-11-30",
      expect.objectContaining({ cache: "no-store" }),
    );
    expect(screen.getByTestId("planning-date")).toHaveTextContent(/lundi 30 novembre 2026/i);
  });

  test("navigue vers le jour suivant", async () => {
    mockApi((url) => ({
      body: url.includes("2026-12-01")
        ? { date: "2026-12-01", isToday: false, rooms: [atlas], reservations: [entry("demain", "2026-12-01T08:00:00Z", "2026-12-01T09:00:00Z")] }
        : planningOfToday,
    }));
    await renderPlanning();

    fireEvent.click(screen.getByRole("button", { name: "Jour suivant" }));

    await waitFor(() => expect(screen.getByText("Client demain")).toBeInTheDocument());
    expect(global.fetch).toHaveBeenLastCalledWith(
      "/api/agent-suivi/planning?date=2026-12-01",
      expect.anything(),
    );
    // Pas d'occupation « en direct » pour un autre jour.
    expect(screen.getByText(/uniquement pour aujourd'hui/)).toBeInTheDocument();
  });
});

describe("DailyPlanning — liste chronologique et données client", () => {
  test("affiche les réservations dans l'ordre, avec client, salle, horaire et participants", async () => {
    mockApi({ body: planningOfToday });
    await renderPlanning();

    expect(rows().map((row) => within(row).getByText(/^Client /).textContent)).toEqual([
      "Client matin",
      "Client encours",
      "Client apresmidi",
      "Client annulee",
    ]);

    const row = rows()[1];
    expect(row).toHaveTextContent("10:00 – 12:00");
    expect(row).toHaveTextContent("encours@example.com · Développeur");
    expect(row).toHaveTextContent("Salle Atlas");
    expect(row).toHaveTextContent("6 pers. · Réunion");
    expect(row).toHaveTextContent("Payée");
    expect(row).toHaveTextContent("En cours");
  });

  test("signale une réservation non payée", async () => {
    mockApi({ body: planningOfToday });
    await renderPlanning();

    expect(rows()[2]).toHaveTextContent("Paiement en attente");
    expect(rows()[2]).toHaveTextContent("À venir");
  });
});

describe("DailyPlanning — filtres par statut", () => {
  test.each([
    ["À venir", ["Client apresmidi"]],
    ["En cours", ["Client encours"]],
    ["Terminées", ["Client matin"]],
    ["Annulées", ["Client annulee"]],
  ])("filtre « %s »", async (tab, expected) => {
    mockApi({ body: planningOfToday });
    await renderPlanning();

    fireEvent.click(screen.getByRole("tab", { name: new RegExp(`^${tab}`) }));

    expect(rows().map((row) => within(row).getByText(/^Client /).textContent)).toEqual(expected);
    expect(screen.getByRole("tab", { name: new RegExp(`^${tab}`) })).toHaveAttribute("aria-selected", "true");
  });

  test("les onglets affichent le nombre de réservations", async () => {
    mockApi({ body: planningOfToday });
    await renderPlanning();

    expect(screen.getByRole("tab", { name: /^Toutes/ })).toHaveTextContent("(4)");
    expect(screen.getByRole("tab", { name: /^En cours/ })).toHaveTextContent("(1)");
  });

  test("message dédié quand le filtre ne renvoie rien", async () => {
    mockApi({ body: { ...planningOfToday, reservations: planningOfToday.reservations.slice(0, 1) } });
    await renderPlanning();

    fireEvent.click(screen.getByRole("tab", { name: /^En cours/ }));

    expect(screen.getByText(PLANNING_MESSAGES.emptyFilter)).toBeInTheDocument();
  });

  test("un statut évolue avec l'heure, sans rechargement", async () => {
    mockApi({ body: planningOfToday });
    await renderPlanning({ refreshIntervalMs: 60 * 60 * 1000 });
    expect(rows()[1]).toHaveTextContent("En cours");

    // 12:00 à Tunis : la réservation de 10:00 – 12:00 est terminée.
    await act(async () => {
      await jest.advanceTimersByTimeAsync(60 * 60 * 1000);
    });

    expect(rows()[1]).toHaveTextContent("Terminée");
  });
});

describe("DailyPlanning — salles occupées", () => {
  test("indique clairement les salles occupées et libres", async () => {
    mockApi({ body: planningOfToday });
    await renderPlanning();

    const roomAtlas = screen.getByTestId("room-room-atlas");
    expect(roomAtlas).toHaveAttribute("data-occupied", "true");
    expect(roomAtlas).toHaveTextContent("Occupée");
    expect(roomAtlas).toHaveTextContent("Client encours · 6 pers. · jusqu'à 12:00");

    const roomOasis = screen.getByTestId("room-room-oasis");
    expect(roomOasis).toHaveAttribute("data-occupied", "false");
    expect(roomOasis).toHaveTextContent("Libre");
    expect(roomOasis).toHaveTextContent("Prochaine réservation à 14:00");

    expect(screen.getByTestId("stat-occupied")).toHaveTextContent("1 / 2");
  });

  test("s'actualise automatiquement", async () => {
    const later = {
      ...planningOfToday,
      reservations: [
        ...planningOfToday.reservations,
        entry("nouveau", "2026-11-30T09:45:00Z", "2026-11-30T11:30:00Z", { room: oasis }),
      ],
    };
    mockApi([{ body: planningOfToday }, { body: later }]);
    await renderPlanning({ refreshIntervalMs: 60 * 1000 });
    expect(screen.getByTestId("room-room-oasis")).toHaveAttribute("data-occupied", "false");

    await act(async () => {
      await jest.advanceTimersByTimeAsync(60 * 1000);
    });

    expect(screen.getByTestId("room-room-oasis")).toHaveAttribute("data-occupied", "true");
    expect(screen.getByTestId("stat-occupied")).toHaveTextContent("2 / 2");
  });
});

describe("DailyPlanning — erreurs", () => {
  test("accès refusé par le serveur : affiche son message", async () => {
    mockApi({ status: 403, body: { message: "Vous n'avez pas les droits nécessaires pour accéder à cette ressource." } });
    render(<DailyPlanning user={{}} initialDate={TODAY} />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Vous n'avez pas les droits nécessaires");
    expect(rows()).toHaveLength(0);
  });

  test("serveur injoignable", async () => {
    mockApi(new TypeError("Failed to fetch"));
    render(<DailyPlanning user={{}} initialDate={TODAY} />);

    expect(await screen.findByRole("alert")).toHaveTextContent(PLANNING_MESSAGES.network);
  });

  test("journée sans réservation", async () => {
    mockApi({ body: { date: TODAY, isToday: true, rooms: [atlas], reservations: [] } });
    render(<DailyPlanning user={{}} initialDate={TODAY} />);

    expect(await screen.findByText(PLANNING_MESSAGES.empty)).toBeInTheDocument();
    expect(screen.getByTestId("room-room-atlas")).toHaveTextContent("Libre");
  });
});
