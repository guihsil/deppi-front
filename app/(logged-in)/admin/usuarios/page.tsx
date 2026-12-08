import ProtectedRoute from "@/src/components/ProtectedRoute";
import GestaoUsuarios from "@/src/screens/GestaoUsuarios";

export const instant = false;

export default function GestaoUsuariosPage() {
  return (
    <ProtectedRoute roles={["ADMIN"]}>
      <GestaoUsuarios />
    </ProtectedRoute>
  );
}
