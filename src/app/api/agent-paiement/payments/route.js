import { NextResponse } from "next/server";
import { requireApiRoles } from "@/features/auth/utils/api-guard";
import { PAYMENT_AGENT_ROLES } from "@/features/payments/config";
import { recordPayment } from "@/features/payments/services/payment.service";

export async function POST(request) {
  const auth = await requireApiRoles(request, PAYMENT_AGENT_ROLES);
  if (auth.response) return auth.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { message: "Corps JSON invalide." },
      { status: 400 }
    );
  }

  try {
    const result = await recordPayment({
      agentId: auth.user.id,
      payload: body,
    });

    return NextResponse.json(
      {
        message: "Règlement enregistré et réservation confirmée avec succès.",
        ...result,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error.status) {
      const payload = { message: error.message };
      if (error.code) payload.error = error.code;
      return NextResponse.json(payload, { status: error.status });
    }

    console.error("Record payment error:", error);
    return NextResponse.json(
      { message: "Une erreur interne est survenue." },
      { status: 500 }
    );
  }
}
