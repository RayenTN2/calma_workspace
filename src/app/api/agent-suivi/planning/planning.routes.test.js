/** @jest-environment node */
import { NextRequest } from "next/server";

// Le vrai garde (requireApiRoles) est utilisé ; seule la session est simulée.
jest.mock("@/features/auth/utils/authorization", () => ({ authorizeRoles: jest.fn() }));
jest.mock("@/features/planning/services/planning.service", () => ({
  getDailyPlanning: jest.fn(),
}));

const { authorizeRoles } = require("@/features/auth/utils/authorization");
const { getDailyPlanning } = require("@/features/planning/services/planning.service");
const { GET } = require("./route");

function request(query = "") {
  return new NextRequest(new URL(`/api/agent-suivi/planning${query}`, "http://localhost:3000"));
}

function sessionWithRole(role) {
  // Reproduit authorizeRoles : 403 si le rôle n'est pas dans la liste autorisée.
  authorizeRoles.mockImplementation(async (_request, allowedRoles) =>
    allowedRoles.includes(role)
      ? { authorized: true, user: { id: "u-1", role } }
      : { authorized: false, status: 403 },
  );
}

beforeEach(() => {
  jest.resetAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  console.error.mockRestore();
});

describe("GET /api/agent-suivi/planning — accès", () => {
  test("refuse un visiteur non connecté (401)", async () => {
    authorizeRoles.mockResolvedValue({ authorized: false, status: 401 });

    const response = await GET(request());

    expect(response.status).toBe(401);
    expect(getDailyPlanning).not.toHaveBeenCalled();
  });

  test.each(["USER", "GERANT", "AGENT_PAIEMENT"])("refuse le rôle %s (403)", async (role) => {
    sessionWithRole(role);

    const response = await GET(request());

    expect(response.status).toBe(403);
    expect(getDailyPlanning).not.toHaveBeenCalled();
  });

  test("seul le rôle AGENT_SUIVI est autorisé", async () => {
    sessionWithRole("AGENT_SUIVI");
    getDailyPlanning.mockResolvedValue({ date: "2026-11-30", reservations: [] });

    const response = await GET(request());

    expect(response.status).toBe(200);
    expect(authorizeRoles.mock.calls[0][1]).toEqual(["AGENT_SUIVI"]);
  });
});

describe("GET /api/agent-suivi/planning — réponses", () => {
  beforeEach(() => sessionWithRole("AGENT_SUIVI"));

  test("transmet la date et le filtre, et interdit la mise en cache", async () => {
    const planning = { date: "2026-12-01", reservations: [{ id: "r1" }] };
    getDailyPlanning.mockResolvedValue(planning);

    const response = await GET(request("?date=2026-12-01&status=UPCOMING"));

    expect(getDailyPlanning).toHaveBeenCalledWith({ date: "2026-12-01", status: "UPCOMING" });
    await expect(response.json()).resolves.toEqual(planning);
    expect(response.headers.get("cache-control")).toBe("no-store");
  });

  test("date ou filtre invalide : 400 avec le message", async () => {
    getDailyPlanning.mockRejectedValue(Object.assign(new Error("Date invalide."), { status: 400 }));

    const response = await GET(request("?date=demain"));

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ message: "Date invalide." });
  });

  test("erreur inattendue : 500 sans détail technique", async () => {
    getDailyPlanning.mockRejectedValue(new Error("connection refused"));

    const response = await GET(request());

    expect(response.status).toBe(500);
    const body = await response.json();
    expect(JSON.stringify(body)).not.toContain("connection refused");
  });
});
