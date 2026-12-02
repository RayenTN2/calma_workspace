import AvailabilitySearch from "@/components/rooms/AvailabilitySearch";
import { requireRole } from "@/features/auth/utils/session";
import { ROLES } from "@/features/auth/roles";

export const metadata = {
  title: "Disponibilité des salles | Calma Workspace",
};

export default async function AgentPaiementSallesPage() {
  const user = await requireRole([ROLES.AGENT_PAIEMENT], {
    from: "/agent-paiement/salles",
  });

  return (
    <AvailabilitySearch
      user={{
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        profileType: user.profileType,
      }}
    />
  );
}
