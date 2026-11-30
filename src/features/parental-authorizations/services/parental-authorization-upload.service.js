import { randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

import {
  createParentalAuthorization,
  findParentalAuthorizationById,
  findLatestParentalAuthorizationForClient,
  findParentalAuthorizations,
  findPendingParentalAuthorizations,
  decidePendingParentalAuthorization,
} from "@/features/parental-authorizations/repositories/parental-authorization.repository";

export const MAX_PARENTAL_AUTHORIZATION_SIZE_BYTES = 5 * 1024 * 1024;

export async function getLatestParentalAuthorizationStatus(clientId) {
  return findLatestParentalAuthorizationForClient(clientId);
}

export async function listPendingParentalAuthorizations() {
  const authorizations = await findPendingParentalAuthorizations();
  return authorizations.map((authorization) => ({
    ...authorization,
    fileSizeBytes: Number(authorization.fileSizeBytes),
  }));
}

export async function listParentalAuthorizations() {
  const authorizations = await findParentalAuthorizations();
  return authorizations.map((authorization) => ({
    ...authorization,
    fileSizeBytes: Number(authorization.fileSizeBytes),
  }));
}

export async function decideParentalAuthorization({ id, validatorId, status, rejectionReason }) {
  if (status !== "VALIDEE" && status !== "REFUSEE") {
    const error = new Error("Choisissez une décision valide : validation ou refus.");
    error.status = 400;
    throw error;
  }

  let normalizedReason = null;
  if (status === "REFUSEE") {
    normalizedReason = typeof rejectionReason === "string" ? rejectionReason.trim() : "";
    if (!normalizedReason) {
      const error = new Error("Le motif du refus est obligatoire.");
      error.status = 400;
      throw error;
    }
    if (normalizedReason.length > 2000) {
      const error = new Error("Le motif du refus ne peut pas dépasser 2000 caractères.");
      error.status = 400;
      throw error;
    }
  }

  return decidePendingParentalAuthorization({
    id,
    status,
    validatorId,
    rejectionReason: normalizedReason,
  });
}

const FILE_TYPES = Object.freeze({
  "application/pdf": {
    extension: ".pdf",
    signature: (bytes) => bytes.subarray(0, 5).equals(Buffer.from("%PDF-")),
  },
  "image/jpeg": {
    extension: ".jpg",
    signature: (bytes) => bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  },
  "image/png": {
    extension: ".png",
    signature: (bytes) => bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  },
});

const STORED_FILE_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(pdf|jpg|png)$/i;

function uploadError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function getStorageDirectory() {
  const configuredDirectory = process.env.PARENTAL_AUTHORIZATION_STORAGE_DIR;
  const storageDirectory = path.resolve(
    configuredDirectory || path.join(process.cwd(), ".private-storage", "parental-authorizations"),
  );
  const publicDirectory = path.resolve(process.cwd(), "public");
  const relativeToPublic = path.relative(publicDirectory, storageDirectory);

  if (relativeToPublic === "" || (!relativeToPublic.startsWith(`..${path.sep}`) && relativeToPublic !== ".." && !path.isAbsolute(relativeToPublic))) {
    throw new Error("Parental authorization storage must be outside the public directory.");
  }

  return storageDirectory;
}

function getSafeStoredFilePath(filePath) {
  if (typeof filePath !== "string" || !STORED_FILE_PATTERN.test(filePath)) {
    throw new Error("Invalid stored parental authorization path.");
  }

  const storageDirectory = getStorageDirectory();
  const resolvedPath = path.resolve(storageDirectory, filePath);
  if (path.dirname(resolvedPath) !== storageDirectory) {
    throw new Error("Invalid stored parental authorization path.");
  }

  return { storageDirectory, resolvedPath };
}

function validateFile(file) {
  if (!file || typeof file.arrayBuffer !== "function" || typeof file.size !== "number" || typeof file.type !== "string") {
    throw uploadError("A PDF, JPG, or PNG file is required.");
  }

  if (file.size <= 0) {
    throw uploadError("The uploaded file is empty.");
  }
  if (file.size > MAX_PARENTAL_AUTHORIZATION_SIZE_BYTES) {
    throw uploadError("The uploaded file must not exceed 5 MB.", 413);
  }

  const mimeType = file.type.toLowerCase();
  if (!Object.hasOwn(FILE_TYPES, mimeType)) {
    throw uploadError("Only PDF, JPG, and PNG files are accepted.");
  }

  return mimeType;
}

function detectMimeType(bytes) {
  return Object.entries(FILE_TYPES).find(([, type]) => type.signature(bytes))?.[0] ?? null;
}

export async function uploadParentalAuthorization({ file, clientId }) {
  if (typeof clientId !== "string" || !clientId.trim()) {
    throw uploadError("A client is required.");
  }

  const declaredMimeType = validateFile(file);
  const bytes = Buffer.from(await file.arrayBuffer());
  if (bytes.byteLength > MAX_PARENTAL_AUTHORIZATION_SIZE_BYTES) {
    throw uploadError("The uploaded file must not exceed 5 MB.", 413);
  }
  const detectedMimeType = detectMimeType(bytes);
  if (detectedMimeType !== declaredMimeType) {
    throw uploadError("The file content does not match its declared type.");
  }

  const fileName = `${randomUUID()}${FILE_TYPES[detectedMimeType].extension}`;
  const { storageDirectory, resolvedPath } = getSafeStoredFilePath(fileName);
  await mkdir(storageDirectory, { recursive: true, mode: 0o700 });

  let storedFilePath;
  try {
    await writeFile(resolvedPath, bytes, { flag: "wx", mode: 0o600 });
    storedFilePath = resolvedPath;

    const authorization = await createParentalAuthorization({
      clientId,
      filePath: fileName,
      fileMimeType: detectedMimeType,
      fileSizeBytes: BigInt(bytes.byteLength),
    });

    return {
      id: authorization.id,
      clientId: authorization.clientId,
      fileMimeType: authorization.fileMimeType,
      fileSizeBytes: Number(authorization.fileSizeBytes),
      status: authorization.status,
      submittedAt: authorization.submittedAt,
    };
  } catch (error) {
    if (storedFilePath) {
      await unlink(storedFilePath).catch(() => {});
    }
    throw error;
  }
}

export async function readParentalAuthorizationFile(id) {
  const authorization = await findParentalAuthorizationById(id);
  if (!authorization) return null;

  const { resolvedPath } = getSafeStoredFilePath(authorization.filePath);
  const bytes = await readFile(resolvedPath);
  const detectedMimeType = detectMimeType(bytes);
  if (
    bytes.byteLength !== Number(authorization.fileSizeBytes)
    || detectedMimeType !== authorization.fileMimeType
  ) {
    throw new Error("Stored parental authorization failed its content check.");
  }

  return { authorization, bytes };
}
