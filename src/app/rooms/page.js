import AvailabilitySearch from "@/components/rooms/AvailabilitySearch";
import SessionGuard from "@/components/auth/SessionGuard";
import { getCurrentUser } from "@/features/auth/utils/session";

export default async function RoomsPage() {
  const authenticatedUser = await getCurrentUser();
  const user = authenticatedUser
    ? {
        firstName: authenticatedUser.firstName,
        lastName: authenticatedUser.lastName,
        role: authenticatedUser.role,
        profileType: authenticatedUser.profileType,
      }
    : null;

  return (
    <>
      <AvailabilitySearch user={user} />
      {user ? <SessionGuard /> : null}
    </>
  );
}
