import { NextResponse } from "next/server";

import { requireApiRoles } from "@/features/auth/utils/api-guard";
import { PLANNING_ROLES } from "@/features/planning/config";
import { getDailyPlanning } from "@/features/planning/services/planning.service";

// GET /api/agent-suivi/planning?date=AAAA-MM-JJ&status=ALL|UPCOMING|IN_PROGRESS|FINISHED|CANCELLED
// Réservé au rôle AGENT_SUIVI, vérifié côté serveur (S3-T13).
export async function GET(request) {
  const auth = await requireApiRoles(request, PLANNING_ROLES);
  if (auth.response) return auth.response;

  try {
    const { searchParams } = new URL(request.url);
    const planning = await getDailyPlanning({
      date: searchParams.get("date"),
      status: searchParams.get("status"),
    });

    return NextResponse.json(planning, {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error.status === 400) {
      return NextResponse.json({ message: error.message }, { status: 400 });
    }

    console.error("Agent suivi planning error:", error);
    return NextResponse.json(
      { message: "Une erreur interne est survenue." },
      { status: 500 },
    );
  }
}
