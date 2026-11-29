import ParentalAuthorizationReview from "@/components/parental-authorizations/ParentalAuthorizationReview";
import { PARENTAL_AUTHORIZATION_REVIEWER_ROLES } from "@/features/auth/roles";
import { requireRole } from "@/features/auth/utils/session";

export const metadata = {
  title: "Autorisations parentales | Calma Workspace",
};

export default async function ParentalAuthorizationReviewPage() {
  const user = await requireRole(PARENTAL_AUTHORIZATION_REVIEWER_ROLES, {
    from: "/autorisations-parentales",
  });

  return (
    <ParentalAuthorizationReview
      user={{ firstName: user.firstName, lastName: user.lastName, role: user.role }}
    />
  );
}
