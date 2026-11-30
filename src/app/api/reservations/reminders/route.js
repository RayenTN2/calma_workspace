import { NextResponse } from "next/server";
import { authorizeRoles } from "@/features/auth/utils/authorization";
import {
  ROLES,
} from "@/features/auth/roles";
import { sendUpcomingReservationReminders } from "@/features/reservations/services/reservation.service";

const REMINDER_ROLES = Object.freeze([
  ROLES.AGENT_SUIVI,
]);

export async function POST(request) {
  try {
    // 1. Authorize staff only (sending reminders is an operational action)
    const auth = await authorizeRoles(request, REMINDER_ROLES);

    if (!auth.authorized) {
      return NextResponse.json(
        { message: "You must be a staff member to trigger reminders." },
        { status: auth.status }
      );
    }

    // 2. Send reminders for upcoming reservations
    const result = await sendUpcomingReservationReminders();

    return NextResponse.json(
      {
        message: "Reminders processed.",
        processed: result.processed,
        results: result.results,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Send reminders error:", error);
    return NextResponse.json(
      { message: "Internal server error." },
      { status: 500 }
    );
  }
}
