import DailyPlanning from "@/components/agent-suivi/DailyPlanning";
import { requireRole } from "@/features/auth/utils/session";
import { ROLES } from "@/features/auth/roles";
import { getCenterDateKey } from "@/features/planning/utils/planning-day";

export const metadata = {
  title: "Planning du jour | Calma Workspace",
};

export default async function AgentSuiviPage() {
  const user = await requireRole([ROLES.AGENT_SUIVI], { from: "/agent-suivi" });

  // La date du jour est calculée côté serveur (heure du centre) pour un premier rendu cohérent.
  return (
    <DailyPlanning
      user={{ firstName: user.firstName, lastName: user.lastName }}
      initialDate={getCenterDateKey()}
    />
  );
}
