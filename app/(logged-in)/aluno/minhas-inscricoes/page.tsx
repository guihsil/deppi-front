import ProtectedRoute from "@/src/components/ProtectedRoute";
import MyEnrollments from "@/src/screens/MyEnrollments";

export default function MyEnrollmentsPage() {
  return (
    <ProtectedRoute roles={["ALUNO"]}>
      <MyEnrollments />
    </ProtectedRoute>
  );
}
