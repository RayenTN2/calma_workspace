/** @jest-environment node */

jest.mock("@/features/auth/utils/authorization", () => ({
  authorizeRoles: jest.fn(),
}));

jest.mock("@/features/reservations/services/reservation.service", () => ({
  sendUpcomingReservationReminders: jest.fn(),
}));

const { authorizeRoles } = require("@/features/auth/utils/authorization");
const { sendUpcomingReservationReminders } = require(
  "@/features/reservations/services/reservation.service"
);
const remindersRoute = require("./route");

function jsonRequest(body) {
  return {
    json: async () => body,
  };
}

describe("Reminders API route", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    console.error.mockRestore();
  });

  test("returns 403 when user is not a staff member", async () => {
    authorizeRoles.mockResolvedValue({ authorized: false, status: 403 });

    const response = await remindersRoute.POST(jsonRequest({}));

    expect(response.status).toBe(403);
    expect((await response.json()).message).toContain("staff");
    expect(sendUpcomingReservationReminders).not.toHaveBeenCalled();
  });

  test("returns 401 when user is not authenticated", async () => {
    authorizeRoles.mockResolvedValue({ authorized: false, status: 401 });

    const response = await remindersRoute.POST(jsonRequest({}));

    expect(response.status).toBe(401);
    expect(sendUpcomingReservationReminders).not.toHaveBeenCalled();
  });

  test("triggers reminders and returns 200", async () => {
    authorizeRoles.mockResolvedValue({
      authorized: true,
      user: { id: "agent-1", role: "AGENT_SUIVI" },
    });
    sendUpcomingReservationReminders.mockResolvedValue({
      processed: 2,
      results: [{ id: "r1", sent: true }],
    });

    const response = await remindersRoute.POST(jsonRequest({}));

    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.message).toBe("Reminders processed.");
    expect(json.processed).toBe(2);
    expect(sendUpcomingReservationReminders).toHaveBeenCalledTimes(1);
  });
});
