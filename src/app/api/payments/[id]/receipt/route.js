import { NextResponse } from "next/server";
import { requireApiRoles } from "@/features/auth/utils/api-guard";
import { RECEIPT_VIEW_ROLES } from "@/features/payments/config";
import { getPaymentReceipt } from "@/features/payments/services/payment.service";

export async function GET(request, { params }) {
  const auth = await requireApiRoles(request, RECEIPT_VIEW_ROLES);
  if (auth.response) return auth.response;

  try {
    const { id } = await params;
    const receipt = await getPaymentReceipt(id, {
      userId: auth.user.id,
      role: auth.user.role,
    });

    return NextResponse.json({ receipt }, { status: 200 });
  } catch (error) {
    if (error.status) {
      const payload = { message: error.message };
      if (error.code) payload.error = error.code;
      return NextResponse.json(payload, { status: error.status });
    }

    console.error("Get payment receipt error:", error);
    return NextResponse.json(
      { message: "Une erreur interne est survenue." },
      { status: 500 }
    );
  }
}
