import SessionGuard from "@/components/auth/SessionGuard";
import { requireRole } from "@/features/auth/utils/session";
import { ROLES } from "@/features/auth/roles";

// Tout l'espace /agent-suivi est réservé au rôle AGENT_SUIVI (S3-T13) et soumis
// à la déconnexion automatique après inactivité.
export default async function AgentSuiviLayout({ children }) {
  await requireRole([ROLES.AGENT_SUIVI], { from: "/agent-suivi" });

  return (
    <>
      {children}
      <SessionGuard />
    </>
  );
}
