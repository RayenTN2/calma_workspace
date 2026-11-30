/** @jest-environment node */

jest.mock("@/features/auth/utils/session", () => ({ requireRole: jest.fn() }));
jest.mock("@/components/auth/SessionGuard", () => function SessionGuard() {
  return null;
});

const { requireRole } = require("@/features/auth/utils/session");
const AgentSuiviLayout = require("./layout").default;

describe("espace /agent-suivi", () => {
  beforeEach(() => jest.resetAllMocks());

  test("la page est réservée au rôle AGENT_SUIVI côté serveur", async () => {
    requireRole.mockResolvedValue({ id: "u-1", role: "AGENT_SUIVI" });

    await AgentSuiviLayout({ children: null });

    expect(requireRole).toHaveBeenCalledWith(["AGENT_SUIVI"], { from: "/agent-suivi" });
  });

  test("un autre rôle n'obtient pas la page (requireRole interrompt le rendu)", async () => {
    requireRole.mockRejectedValue(Object.assign(new Error("NEXT_REDIRECT"), { url: "/acces-refuse" }));

    await expect(AgentSuiviLayout({ children: null })).rejects.toMatchObject({ url: "/acces-refuse" });
  });
});
