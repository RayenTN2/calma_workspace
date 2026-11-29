/** @jest-environment node */

jest.mock("node:fs/promises", () => ({
  mkdir: jest.fn(),
  readFile: jest.fn(),
  unlink: jest.fn(),
  writeFile: jest.fn(),
}));

jest.mock("@/features/parental-authorizations/repositories/parental-authorization.repository", () => ({
  createParentalAuthorization: jest.fn(),
  findParentalAuthorizationById: jest.fn(),
  findLatestParentalAuthorizationForClient: jest.fn(),
  findPendingParentalAuthorizations: jest.fn(),
  decidePendingParentalAuthorization: jest.fn(),
}));

const fs = require("node:fs/promises");
const path = require("node:path");
const repository = require("@/features/parental-authorizations/repositories/parental-authorization.repository");
const {
  MAX_PARENTAL_AUTHORIZATION_SIZE_BYTES,
  readParentalAuthorizationFile,
  uploadParentalAuthorization,
} = require("./parental-authorization-upload.service");

const clientId = "22222222-2222-4222-8222-222222222222";
const authorizationId = "33333333-3333-4333-8333-333333333333";
const storedPdfPath = "11111111-1111-4111-8111-111111111111.pdf";
const pdfBytes = Buffer.from("%PDF-1.7\nparental authorization");

function makeFile(bytes, type) {
  return {
    size: bytes.byteLength,
    type,
    arrayBuffer: jest.fn().mockResolvedValue(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    ),
  };
}

function makeStoredAuthorization(overrides = {}) {
  return {
    id: authorizationId,
    clientId,
    filePath: storedPdfPath,
    fileMimeType: "application/pdf",
    fileSizeBytes: BigInt(pdfBytes.byteLength),
    status: "EN_ATTENTE",
    submittedAt: new Date("2026-11-29T10:00:00.000Z"),
    ...overrides,
  };
}

describe("parental authorization upload service", () => {
  const previousStorageDirectory = process.env.PARENTAL_AUTHORIZATION_STORAGE_DIR;

  beforeEach(() => {
    jest.resetAllMocks();
    delete process.env.PARENTAL_AUTHORIZATION_STORAGE_DIR;
    fs.unlink.mockResolvedValue(undefined);
    repository.createParentalAuthorization.mockImplementation(async (data) => ({
      ...makeStoredAuthorization(),
      ...data,
    }));
  });

  afterAll(() => {
    if (previousStorageDirectory === undefined) {
      delete process.env.PARENTAL_AUTHORIZATION_STORAGE_DIR;
    } else {
      process.env.PARENTAL_AUTHORIZATION_STORAGE_DIR = previousStorageDirectory;
    }
  });

  test.each([
    ["application/pdf", pdfBytes, ".pdf"],
    ["image/jpeg", Buffer.from([0xff, 0xd8, 0xff, 0x00]), ".jpg"],
    ["image/png", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), ".png"],
  ])("accepts %s and stores a randomly named file outside public", async (mimeType, bytes, extension) => {
    const result = await uploadParentalAuthorization({ file: makeFile(bytes, mimeType), clientId });

    expect(result).toMatchObject({
      id: authorizationId,
      clientId,
      fileMimeType: mimeType,
      fileSizeBytes: bytes.byteLength,
      status: "EN_ATTENTE",
    });
    expect(repository.createParentalAuthorization).toHaveBeenCalledWith(expect.objectContaining({
      clientId,
      fileMimeType: mimeType,
      fileSizeBytes: BigInt(bytes.byteLength),
      filePath: expect.stringMatching(new RegExp(`^[0-9a-f-]{36}\\${extension}$`)),
    }));
    expect(fs.mkdir).toHaveBeenCalledWith(
      expect.stringContaining(".private-storage"),
      expect.objectContaining({ recursive: true, mode: 0o700 }),
    );
    expect(fs.writeFile).toHaveBeenCalledWith(
      expect.stringContaining(".private-storage"),
      bytes,
      expect.objectContaining({ flag: "wx", mode: 0o600 }),
    );
    expect(result).not.toHaveProperty("filePath");
  });

  test("rejects unsupported MIME types before writing a file", async () => {
    await expect(uploadParentalAuthorization({
      file: makeFile(Buffer.from("plain text"), "text/plain"),
      clientId,
    })).rejects.toMatchObject({ status: 400 });

    expect(fs.writeFile).not.toHaveBeenCalled();
    expect(repository.createParentalAuthorization).not.toHaveBeenCalled();
  });

  test("rejects a file whose declared MIME type does not match its signature", async () => {
    await expect(uploadParentalAuthorization({
      file: makeFile(pdfBytes, "image/jpeg"),
      clientId,
    })).rejects.toMatchObject({ status: 400, message: "The file content does not match its declared type." });

    expect(fs.writeFile).not.toHaveBeenCalled();
    expect(repository.createParentalAuthorization).not.toHaveBeenCalled();
  });

  test("rejects files larger than 5 MiB", async () => {
    const file = makeFile(Buffer.alloc(0), "application/pdf");
    file.size = MAX_PARENTAL_AUTHORIZATION_SIZE_BYTES + 1;

    await expect(uploadParentalAuthorization({ file, clientId })).rejects.toMatchObject({ status: 413 });

    expect(file.arrayBuffer).not.toHaveBeenCalled();
    expect(fs.writeFile).not.toHaveBeenCalled();
  });

  test("rejects storage configured inside public", async () => {
    process.env.PARENTAL_AUTHORIZATION_STORAGE_DIR = path.join(process.cwd(), "public", "uploads");

    await expect(uploadParentalAuthorization({ file: makeFile(pdfBytes, "application/pdf"), clientId }))
      .rejects.toThrow("outside the public directory");

    expect(fs.mkdir).not.toHaveBeenCalled();
  });

  test("removes the stored file if the database insert fails", async () => {
    repository.createParentalAuthorization.mockRejectedValue(new Error("database unavailable"));

    await expect(uploadParentalAuthorization({ file: makeFile(pdfBytes, "application/pdf"), clientId }))
      .rejects.toThrow("database unavailable");

    expect(fs.unlink).toHaveBeenCalledWith(fs.writeFile.mock.calls[0][0]);
  });

  test("reads a stored file after checking its path, size, and signature", async () => {
    repository.findParentalAuthorizationById.mockResolvedValue(makeStoredAuthorization());
    fs.readFile.mockResolvedValue(pdfBytes);

    await expect(readParentalAuthorizationFile(authorizationId)).resolves.toEqual({
      authorization: makeStoredAuthorization(),
      bytes: pdfBytes,
    });
    expect(fs.readFile).toHaveBeenCalledWith(expect.stringContaining(storedPdfPath));
  });

  test("returns null when the authorization does not exist", async () => {
    repository.findParentalAuthorizationById.mockResolvedValue(null);

    await expect(readParentalAuthorizationFile(authorizationId)).resolves.toBeNull();
    expect(fs.readFile).not.toHaveBeenCalled();
  });

  test("rejects a stored path that is not a generated filename", async () => {
    repository.findParentalAuthorizationById.mockResolvedValue(makeStoredAuthorization({ filePath: "../private.pdf" }));

    await expect(readParentalAuthorizationFile(authorizationId)).rejects.toThrow("Invalid stored parental authorization path.");
    expect(fs.readFile).not.toHaveBeenCalled();
  });

  test("rejects a stored file whose bytes no longer match its metadata", async () => {
    repository.findParentalAuthorizationById.mockResolvedValue(makeStoredAuthorization());
    fs.readFile.mockResolvedValue(Buffer.from("%PDF-corrupted"));

    await expect(readParentalAuthorizationFile(authorizationId))
      .rejects.toThrow("Stored parental authorization failed its content check.");
  });
});
