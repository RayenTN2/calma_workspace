import SessionGuard from "@/components/auth/SessionGuard";
import { requireRole } from "@/features/auth/utils/session";
import { ROLES } from "@/features/auth/roles";

export default async function AgentPaiementLayout({ children }) {
  await requireRole([ROLES.AGENT_PAIEMENT], { from: "/agent-paiement" });

  return (
    <>
      {children}
      <SessionGuard />
    </>
  );
}
