import ProtectedRoute from "@/src/components/ProtectedRoute";
import Relatorios from "@/src/screens/Relatorios";

export const instant = false;

export default function RelatoriosPage() {
  return (
    <ProtectedRoute roles={["ADMIN"]}>
      <Relatorios />
    </ProtectedRoute>
  );
}
