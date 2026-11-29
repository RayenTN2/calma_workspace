import { NextResponse } from "next/server";
import { requireApiRoles } from "@/features/auth/utils/api-guard";
import { PAYMENT_AGENT_ROLES } from "@/features/payments/config";
import { listReservationsForAgent } from "@/features/payments/services/payment.service";

export async function GET(request) {
  const auth = await requireApiRoles(request, PAYMENT_AGENT_ROLES);
  if (auth.response) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status") || "ALL";
    const search = searchParams.get("q") || "";

    const reservations = await listReservationsForAgent({ status, search });
    return NextResponse.json({ reservations }, { status: 200 });
  } catch (error) {
    console.error("List agent-paiement reservations error:", error);
    return NextResponse.json(
      { message: "Une erreur interne est survenue." },
      { status: 500 }
    );
  }
}
