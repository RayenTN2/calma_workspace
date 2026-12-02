import { NextResponse } from "next/server";

import { PARENTAL_AUTHORIZATION_REVIEWER_ROLES } from "@/features/auth/roles";
import { authorizeRoles } from "@/features/auth/utils/authorization";
import { listParentalAuthorizations } from "@/features/parental-authorizations/services/parental-authorization-upload.service";

export async function GET(request) {
  console.log("[review] Starting GET request");
  let auth;
  try {
    auth = await authorizeRoles(request, PARENTAL_AUTHORIZATION_REVIEWER_ROLES);
    console.log("[review] Auth result:", auth);
  } catch (authError) {
    console.error("[review] authorizeRoles error:", authError);
    return NextResponse.json({ message: "Erreur d'authentification." }, { status: 500 });
  }

  if (!auth.authorized) {
    const message = auth.status === 401
      ? "Vous devez vous connecter pour consulter ces autorisations."
      : "Cette fonction est réservée au gérant et aux agents autorisés.";
    return NextResponse.json({ message }, { status: auth.status });
  }

  try {
    console.log("[review] Calling listParentalAuthorizations");
    const authorizations = await listParentalAuthorizations();
    console.log("[review] Got authorizations:", authorizations.length);
    return NextResponse.json(
      { authorizations },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    console.error("[review] listParentalAuthorizations error:", error);
    return NextResponse.json({ message: "Impossible de charger les autorisations." }, { status: 500 });
  }
}
