import { NextResponse } from "next/server";

import { ALL_ROLES } from "@/features/auth/roles";
import { authorizeRoles } from "@/features/auth/utils/authorization";
import { readParentalAuthorizationFile } from "@/features/parental-authorizations/services/parental-authorization-upload.service";

export const runtime = "nodejs";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const allowedMimeTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);

export async function GET(request, { params }) {
  const auth = await authorizeRoles(request, ALL_ROLES);
  if (!auth.authorized) {
    const message = auth.status === 401
      ? "You must log in first."
      : "You do not have permission to access this file.";
    return NextResponse.json({ message }, { status: auth.status });
  }

  const { id } = await params;
  if (!uuidPattern.test(id)) {
    return NextResponse.json({ message: "Parental authorization not found." }, { status: 404 });
  }

  try {
    const result = await readParentalAuthorizationFile(id);
    if (!result || (auth.user.role === "USER" && result.authorization.clientId !== auth.user.id)) {
      return NextResponse.json({ message: "Parental authorization not found." }, { status: 404 });
    }
    if (!allowedMimeTypes.has(result.authorization.fileMimeType)) {
      return NextResponse.json({ message: "Parental authorization not found." }, { status: 404 });
    }

    const extension = result.authorization.fileMimeType === "application/pdf"
      ? "pdf"
      : result.authorization.fileMimeType === "image/jpeg" ? "jpg" : "png";
    return new Response(result.bytes, {
      headers: {
        "Content-Type": result.authorization.fileMimeType,
        "Content-Disposition": `attachment; filename="parental-authorization.${extension}"`,
        "Content-Length": String(result.bytes.byteLength),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ message: "Unable to read the parental authorization." }, { status: 500 });
  }
}
