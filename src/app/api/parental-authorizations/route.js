import { NextResponse } from "next/server";

import {
  getLatestParentalAuthorizationStatus,
  MAX_PARENTAL_AUTHORIZATION_SIZE_BYTES,
  uploadParentalAuthorization,
} from "@/features/parental-authorizations/services/parental-authorization-upload.service";
import { authorizeRoles } from "@/features/auth/utils/authorization";

export const runtime = "nodejs";

const MAX_MULTIPART_REQUEST_SIZE_BYTES = MAX_PARENTAL_AUTHORIZATION_SIZE_BYTES + 64 * 1024;

function authorizationResponse(auth) {
  if (auth.authorized) return null;
  const message = auth.status === 401
    ? "You must log in first."
    : "You do not have permission to upload a parental authorization.";
  return NextResponse.json({ message }, { status: auth.status });
}

export async function GET(request) {
  const auth = await authorizeRoles(request, ["USER"]);
  const denied = authorizationResponse(auth);
  if (denied) return denied;

  try {
    const authorization = await getLatestParentalAuthorizationStatus(auth.user.id);
    return NextResponse.json(
      { authorization },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json({ message: "Unable to load parental authorization status." }, { status: 500 });
  }
}

export async function POST(request) {
  const auth = await authorizeRoles(request, ["USER"]);
  const denied = authorizationResponse(auth);
  if (denied) return denied;

  const contentLength = request.headers.get("content-length");
  if (contentLength !== null) {
    const requestSize = Number(contentLength);
    if (!Number.isSafeInteger(requestSize) || requestSize > MAX_MULTIPART_REQUEST_SIZE_BYTES) {
      return NextResponse.json({ message: "The upload request must not exceed 5 MB plus multipart overhead." }, { status: 413 });
    }
  }

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ message: "Invalid multipart form data." }, { status: 400 });
  }

  const allowedFields = new Set(["file"]);
  if ([...formData.keys()].some((key) => !allowedFields.has(key))) {
    return NextResponse.json({ message: "Unexpected upload form field." }, { status: 400 });
  }

  const files = formData.getAll("file");
  if (files.length !== 1 || typeof files[0] === "string") {
    return NextResponse.json({ message: "Upload exactly one file in the 'file' field." }, { status: 400 });
  }

  try {
    const authorization = await uploadParentalAuthorization({ file: files[0], clientId: auth.user.id });
    return NextResponse.json({ authorization }, { status: 201 });
  } catch (error) {
    if (error.status) {
      return NextResponse.json({ message: error.message }, { status: error.status });
    }
    return NextResponse.json({ message: "Unable to store the parental authorization." }, { status: 500 });
  }
}
