import PaymentAgentDashboard from "@/components/agent-paiement/PaymentAgentDashboard";
import { requireRole } from "@/features/auth/utils/session";
import { ROLES } from "@/features/auth/roles";

export const metadata = {
  title: "Encaissement & Reçus | Calma Workspace",
};

export default async function AgentPaiementPage() {
  const user = await requireRole([ROLES.AGENT_PAIEMENT], {
    from: "/agent-paiement",
  });

  return (
    <PaymentAgentDashboard
      user={{
        id: user.id,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
      }}
    />
  );
}
