import ProtectedRoute from "@/src/components/ProtectedRoute";
import EnrollmentQueue from "@/src/screens/EnrollmentQueue";

export default function EnrollmentsPage() {
  return (
    <ProtectedRoute roles={["DEPPI", "ADMIN"]}>
      <EnrollmentQueue />
    </ProtectedRoute>
  );
}
