import { NextResponse } from "next/server";

import { PARENTAL_AUTHORIZATION_REVIEWER_ROLES } from "@/features/auth/roles";
import { authorizeRoles } from "@/features/auth/utils/authorization";
import { decideParentalAuthorization } from "@/features/parental-authorizations/services/parental-authorization-upload.service";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request, { params }) {
  const auth = await authorizeRoles(request, PARENTAL_AUTHORIZATION_REVIEWER_ROLES);
  if (!auth.authorized) {
    const message = auth.status === 401
      ? "Vous devez vous connecter pour traiter cette autorisation."
      : "Seuls le gérant et les agents autorisés peuvent traiter cette autorisation.";
    return NextResponse.json({ message }, { status: auth.status });
  }

  const { id } = await params;
  if (!uuidPattern.test(id)) {
    return NextResponse.json({ message: "Autorisation parentale introuvable." }, { status: 404 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Corps JSON invalide." }, { status: 400 });
  }

  try {
    const authorization = await decideParentalAuthorization({
      id,
      validatorId: auth.user.id,
      status: body?.status,
      rejectionReason: body?.rejectionReason,
    });
    if (!authorization) {
      return NextResponse.json(
        { message: "Cette autorisation a déjà été traitée ou n’existe pas." },
        { status: 409 },
      );
    }

    return NextResponse.json({ authorization });
  } catch (error) {
    if (error.status) {
      return NextResponse.json({ message: error.message }, { status: error.status });
    }
    return NextResponse.json({ message: "Impossible d’enregistrer la décision." }, { status: 500 });
  }
}
