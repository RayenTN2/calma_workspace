import { render, screen, waitFor, within } from "@testing-library/react";
import ParentalAuthorizationReview from "./ParentalAuthorizationReview";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: jest.fn(), refresh: jest.fn() }),
}));

function apiResponse(payload) {
  return { ok: true, status: 200, json: async () => payload };
}

beforeEach(() => {
  global.fetch = jest.fn(async (url) => {
    if (url === "/api/gerant/rooms") return apiResponse({ rooms: [{ id: "r1" }, { id: "r2" }] });
    if (url === "/api/gerant/equipment") return apiResponse({ equipment: [{ id: "e1" }] });
    return apiResponse({ authorizations: [] });
  });
});

async function renderFor(role) {
  render(<ParentalAuthorizationReview user={{ firstName: "Nour", lastName: "Kefi", role }} />);
  // Attendre la fin du chargement initial des autorisations.
  await waitFor(() => expect(global.fetch).toHaveBeenCalled());
  return within(screen.getByRole("navigation", { name: "Navigation principale" }));
}

function hrefs(nav) {
  return nav.getAllByRole("link").map((link) => [link.textContent.replace(/\d+$/, ""), link.getAttribute("href")]);
}

describe("ParentalAuthorizationReview — menu selon le rôle", () => {
  test("l'agent de suivi retrouve son planning du jour, sans les liens du gérant", async () => {
    const nav = await renderFor("AGENT_SUIVI");

    expect(hrefs(nav)).toEqual([
      ["Planning du jour", "/agent-suivi"],
      ["Autorisations parentales", "/autorisations-parentales"],
      ["Disponibilité salles", "/rooms"],
    ]);
    expect(screen.getByText("ESPACE ACCUEIL")).toBeInTheDocument();
    // Aucun appel aux API du gérant (elles renverraient 403).
    expect(global.fetch).not.toHaveBeenCalledWith("/api/gerant/rooms", expect.anything());
  });

  test("l'agent de paiement retrouve son espace caisse", async () => {
    const nav = await renderFor("AGENT_PAIEMENT");

    expect(hrefs(nav)).toEqual([
      ["Encaissement & Reçus", "/agent-paiement"],
      ["Disponibilité salles", "/agent-paiement/salles"],
      ["Autorisations parentales", "/autorisations-parentales"],
    ]);
  });

  test("le gérant garde son menu avec les compteurs de salles et d'équipements", async () => {
    const nav = await renderFor("GERANT");

    await waitFor(() => expect(nav.getByRole("link", { name: /Salles/ })).toHaveTextContent("2"));
    expect(nav.getByRole("link", { name: /Équipements/ })).toHaveTextContent("1");
    expect(nav.queryByRole("link", { name: /Planning du jour/ })).not.toBeInTheDocument();
  });

  test("la page courante est signalée", async () => {
    const nav = await renderFor("AGENT_SUIVI");

    expect(nav.getByRole("link", { name: "Autorisations parentales" })).toHaveAttribute("aria-current", "page");
    expect(nav.getByRole("link", { name: "Planning du jour" })).not.toHaveAttribute("aria-current");
  });
});
