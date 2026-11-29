import { NextResponse } from "next/server";

import { PARENTAL_AUTHORIZATION_REVIEWER_ROLES } from "@/features/auth/roles";
import { authorizeRoles } from "@/features/auth/utils/authorization";
import { listPendingParentalAuthorizations } from "@/features/parental-authorizations/services/parental-authorization-upload.service";

export async function GET(request) {
  const auth = await authorizeRoles(request, PARENTAL_AUTHORIZATION_REVIEWER_ROLES);
  if (!auth.authorized) {
    const message = auth.status === 401
      ? "Vous devez vous connecter pour consulter ces autorisations."
      : "Cette fonction est réservée au gérant et aux agents autorisés.";
    return NextResponse.json({ message }, { status: auth.status });
  }

  try {
    const authorizations = await listPendingParentalAuthorizations();
    return NextResponse.json(
      { authorizations },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json({ message: "Impossible de charger les autorisations en attente." }, { status: 500 });
  }
}
