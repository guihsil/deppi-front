export const ROLE_ORDER = ["ADMIN", "DEPPI", "PROFESSOR", "ALUNO"] as const;

export type Role = (typeof ROLE_ORDER)[number];

export const ROLE_LABEL: Record<Role, string> = {
  ADMIN: "Administrador",
  DEPPI: "Equipe DEPPI",
  PROFESSOR: "Professor",
  ALUNO: "Aluno",
};

export type RouteDefinition = {
  path: string;
  label: string;
  roles: readonly Role[];
};

export const ROUTES: readonly RouteDefinition[] = [
  { path: "/admin", label: "Início", roles: ["ADMIN"] },
  { path: "/deppi", label: "Início", roles: ["DEPPI"] },
  { path: "/deppi/inscricoes", label: "Inscrições", roles: ["DEPPI", "ADMIN"] },
  { path: "/deppi/instituicoes", label: "Instituições", roles: ["DEPPI", "ADMIN"] },
  { path: "/deppi/professores", label: "Professores", roles: ["DEPPI"] },
  { path: "/deppi/cursos", label: "Cursos", roles: ["DEPPI", "ADMIN"] },
  { path: "/admin/relatorios", label: "Relatórios", roles: ["ADMIN"] },
  { path: "/admin/usuarios", label: "Gestão de usuários", roles: ["ADMIN"] },
  { path: "/professor", label: "Início", roles: ["PROFESSOR"] },
  { path: "/professor/cursos", label: "Criar curso", roles: ["PROFESSOR"] },
  { path: "/aluno", label: "Início", roles: ["ALUNO"] },
  { path: "/aluno/minhas-inscricoes", label: "Minhas inscrições", roles: ["ALUNO"] },
  { path: "/professor/conta", label: "Minha conta", roles: ["PROFESSOR"] },
];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && ROLE_ORDER.some((role) => role === value);
}

export function homeFor(cargos: readonly Role[] = []): string {
  const role = ROLE_ORDER.find((candidate) => cargos.includes(candidate));
  if (!role) return "/login";
  return ROUTES.find((route) => route.roles.includes(role))?.path ?? "/login";
}
