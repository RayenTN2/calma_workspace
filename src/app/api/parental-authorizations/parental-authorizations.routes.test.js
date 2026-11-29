/** @jest-environment node */

jest.mock("@/features/auth/utils/authorization", () => ({
  authorizeRoles: jest.fn(),
}));

jest.mock("@/features/parental-authorizations/services/parental-authorization-upload.service", () => ({
  MAX_PARENTAL_AUTHORIZATION_SIZE_BYTES: 5 * 1024 * 1024,
  getLatestParentalAuthorizationStatus: jest.fn(),
  listPendingParentalAuthorizations: jest.fn(),
  decideParentalAuthorization: jest.fn(),
  uploadParentalAuthorization: jest.fn(),
  readParentalAuthorizationFile: jest.fn(),
}));

const { authorizeRoles } = require("@/features/auth/utils/authorization");
const {
  uploadParentalAuthorization,
  readParentalAuthorizationFile,
} = require("@/features/parental-authorizations/services/parental-authorization-upload.service");
const uploadRoute = require("./route");
const fileRoute = require("./[id]/file/route");

const client = { id: "22222222-2222-4222-8222-222222222222", role: "USER" };
const otherClientId = "44444444-4444-4444-8444-444444444444";
const authorizationId = "33333333-3333-4333-8333-333333333333";
const pdfBytes = Buffer.from("%PDF-1.7\ntest document");
const uploadedFile = { name: "parental-form.pdf", type: "application/pdf" };
const createdAuthorization = {
  id: authorizationId,
  clientId: client.id,
  fileMimeType: "application/pdf",
  fileSizeBytes: pdfBytes.byteLength,
  status: "EN_ATTENTE",
  submittedAt: new Date("2026-11-29T10:00:00.000Z"),
};

function uploadRequest({ files = [uploadedFile], fields = ["file"], contentLength = null, formDataError } = {}) {
  return {
    headers: { get: jest.fn().mockReturnValue(contentLength) },
    formData: formDataError
      ? jest.fn().mockRejectedValue(formDataError)
      : jest.fn().mockResolvedValue({
        keys: () => fields.values(),
        getAll: (key) => key === "file" ? files : [],
      }),
  };
}

describe("parental authorization API routes", () => {
  beforeEach(() => {
    jest.resetAllMocks();
    authorizeRoles.mockResolvedValue({ authorized: true, status: 200, user: client });
    uploadParentalAuthorization.mockResolvedValue(createdAuthorization);
  });

  describe("POST /api/parental-authorizations", () => {
    test("creates an authorization for the authenticated client", async () => {
      const request = uploadRequest();

      const response = await uploadRoute.POST(request);

      expect(response.status).toBe(201);
      expect((await response.json()).authorization).toEqual({
        ...createdAuthorization,
        submittedAt: createdAuthorization.submittedAt.toISOString(),
      });
      expect(authorizeRoles).toHaveBeenCalledWith(request, ["USER"]);
      expect(uploadParentalAuthorization).toHaveBeenCalledWith({ file: uploadedFile, clientId: client.id });
    });

    test("rejects an unauthenticated request before parsing the body", async () => {
      authorizeRoles.mockResolvedValue({ authorized: false, status: 401 });
      const request = uploadRequest();

      const response = await uploadRoute.POST(request);

      expect(response.status).toBe(401);
      expect(request.formData).not.toHaveBeenCalled();
      expect(uploadParentalAuthorization).not.toHaveBeenCalled();
    });

    test("rejects a non-client role", async () => {
      authorizeRoles.mockResolvedValue({ authorized: false, status: 403 });

      const response = await uploadRoute.POST(uploadRequest());

      expect(response.status).toBe(403);
      expect(uploadParentalAuthorization).not.toHaveBeenCalled();
    });

    test("rejects a request above the multipart size limit before parsing", async () => {
      const request = uploadRequest({ contentLength: String(5 * 1024 * 1024 + 64 * 1024 + 1) });

      const response = await uploadRoute.POST(request);

      expect(response.status).toBe(413);
      expect(request.formData).not.toHaveBeenCalled();
      expect(uploadParentalAuthorization).not.toHaveBeenCalled();
    });

    test("rejects malformed multipart data", async () => {
      const response = await uploadRoute.POST(uploadRequest({ formDataError: new Error("malformed") }));

      expect(response.status).toBe(400);
      expect(uploadParentalAuthorization).not.toHaveBeenCalled();
    });

    test("requires exactly one file field", async () => {
      const response = await uploadRoute.POST(uploadRequest({ files: [] }));

      expect(response.status).toBe(400);
      expect(uploadParentalAuthorization).not.toHaveBeenCalled();
    });

    test("rejects unexpected form fields", async () => {
      const response = await uploadRoute.POST(uploadRequest({ fields: ["file", "clientId"] }));

      expect(response.status).toBe(400);
      expect(uploadParentalAuthorization).not.toHaveBeenCalled();
    });

    test("maps a service size error to 413", async () => {
      uploadParentalAuthorization.mockRejectedValue(Object.assign(new Error("too large"), { status: 413 }));

      const response = await uploadRoute.POST(uploadRequest());

      expect(response.status).toBe(413);
      expect((await response.json()).message).toBe("too large");
    });
  });

  describe("GET /api/parental-authorizations/:id/file", () => {
    const result = {
      authorization: { id: authorizationId, clientId: client.id, fileMimeType: "application/pdf" },
      bytes: pdfBytes,
    };

    test("returns the owner's file as a private attachment", async () => {
      readParentalAuthorizationFile.mockResolvedValue(result);

      const response = await fileRoute.GET({}, { params: Promise.resolve({ id: authorizationId }) });

      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toBe("application/pdf");
      expect(response.headers.get("content-disposition")).toContain("attachment");
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(response.headers.get("x-content-type-options")).toBe("nosniff");
      expect(Buffer.from(await response.arrayBuffer())).toEqual(pdfBytes);
    });

    test("returns 401 without a session", async () => {
      authorizeRoles.mockResolvedValue({ authorized: false, status: 401 });

      const response = await fileRoute.GET({}, { params: Promise.resolve({ id: authorizationId }) });

      expect(response.status).toBe(401);
      expect(readParentalAuthorizationFile).not.toHaveBeenCalled();
    });

    test("hides a file owned by another client", async () => {
      readParentalAuthorizationFile.mockResolvedValue({
        ...result,
        authorization: { ...result.authorization, clientId: otherClientId },
      });

      const response = await fileRoute.GET({}, { params: Promise.resolve({ id: authorizationId }) });

      expect(response.status).toBe(404);
      expect((await response.json()).message).toBe("Parental authorization not found.");
    });

    test("allows an authorized staff member to read a client's file", async () => {
      authorizeRoles.mockResolvedValue({
        authorized: true,
        status: 200,
        user: { id: "55555555-5555-4555-8555-555555555555", role: "AGENT_SUIVI" },
      });
      readParentalAuthorizationFile.mockResolvedValue({
        ...result,
        authorization: { ...result.authorization, clientId: otherClientId },
      });

      const response = await fileRoute.GET({}, { params: Promise.resolve({ id: authorizationId }) });

      expect(response.status).toBe(200);
    });

    test("returns 404 for an invalid authorization ID", async () => {
      const response = await fileRoute.GET({}, { params: Promise.resolve({ id: "invalid" }) });

      expect(response.status).toBe(404);
      expect(readParentalAuthorizationFile).not.toHaveBeenCalled();
    });
  });
});
