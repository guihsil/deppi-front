"use client";

import { useEffect, useRef, useState } from "react";
import { ApiError, api, apiStatus } from "../api";
import { useAuth } from "../auth/AuthContext";
import ReviewDialog from "../components/ReviewDialog";
import { isRole, ROLE_LABEL, ROLE_ORDER, type Role } from "../roles";

type Account = {
  id: string;
  nome: string;
  emailInstitucional: string;
  criadoEm: string;
  cargos: { cargo: Role }[];
};

const MANAGED_ROLES = ["DEPPI", "ADMIN"] as const;
type ManagedRole = (typeof MANAGED_ROLES)[number];
type RoleChange = { account: Account; cargo: ManagedRole; action: "add" | "remove" };
type ListResult = { attempt: number; accounts: Account[] | null; error: ApiError | null };

const registrationDate = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short" });

function isAccount(value: unknown): value is Account {
  if (typeof value !== "object" || value === null) return false;
  const { id, nome, emailInstitucional, criadoEm, cargos } = value as Partial<Account>;

  return typeof id === "string"
    && typeof nome === "string"
    && typeof emailInstitucional === "string"
    && typeof criadoEm === "string"
    && Number.isFinite(Date.parse(criadoEm))
    && Array.isArray(cargos)
    && cargos.every((item) => isRole(item?.cargo));
}

function Users({ token }: { token: string }) {
  const { usuario, removeUserRole } = useAuth();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<ListResult | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<Role | "">("");
  const [profileId, setProfileId] = useState<string>();
  const [change, setChange] = useState<RoleChange | null>(null);
  const [changeError, setChangeError] = useState<ApiError | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [reloadNotice, setReloadNotice] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const pendingChange = useRef<AbortController | null>(null);
  const authenticatedId = usuario?.id || profileId;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function loadAccounts() {
      try {
        const data = await api<unknown>("/users", { token, signal, cache: "no-store", expectedStatus: 200 });
        if (signal.aborted) return;
        if (!Array.isArray(data) || !data.every(isAccount)) {
          throw new ApiError("A API retornou uma lista de contas inválida.", 502);
        }

        setResult({ attempt, accounts: data, error: null });
        setReloadNotice(null);
      } catch (cause) {
        if (signal.aborted) return;
        const error = cause instanceof ApiError ? cause : new ApiError("Falha ao consultar as contas.", 0);
        if (error.status === 403) removeUserRole("ADMIN", token);
        setResult((previous) => ({
          attempt,
          accounts: error.status === 401 || error.status === 403 ? null : previous?.accounts ?? null,
          error,
        }));
      }
    }

    void loadAccounts();
    return () => controller.abort();
  }, [attempt, removeUserRole, token]);

  useEffect(() => () => pendingChange.current?.abort(), []);

  const accounts = result?.accounts ?? null;
  const loading = result?.attempt !== attempt;
  const listError = loading ? null : result.error;
  const canChangeRole = !loading && !listError && !sending && !reloadNotice;
  const isRemoval = change?.action === "remove";
  const searchTerm = search.trim().toLocaleLowerCase("pt-BR");
  const visibleAccounts = accounts?.filter(({ nome, emailInstitucional, cargos }) => {
    const matchesSearch = nome.toLocaleLowerCase("pt-BR").includes(searchTerm)
      || emailInstitucional.toLocaleLowerCase("pt-BR").includes(searchTerm);
    return matchesSearch && (!roleFilter || cargos.some(({ cargo }) => cargo === roleFilter));
  });

  function reloadAccounts() {
    setAttempt((previous) => previous + 1);
  }

  function openChange(selection: RoleChange) {
    setSuccess(null);
    setChangeError(null);
    setChange(selection);
  }

  async function confirmChange() {
    if (!change || !canChangeRole || pendingChange.current) return;

    const { account, cargo, action } = change;
    const controller = new AbortController();
    const { signal } = controller;
    pendingChange.current = controller;
    setSending(true);
    setChangeError(null);

    try {
      if (action === "remove") {
        let userId = authenticatedId;
        if (!userId) {
          try {
            const profile = await api<{ id?: unknown; usuario?: { id?: unknown } } | null>(
              "/users/me", { token, signal, cache: "no-store", expectedStatus: 200 },
            );
            if (signal.aborted) return;
            const id = profile?.usuario?.id ?? profile?.id;
            if (typeof id === "string" && id.trim()) {
              userId = id;
              setProfileId(id);
            }
          } catch (cause) {
            if (signal.aborted) return;
            if (cause instanceof ApiError && cause.status === 401) throw cause;
          }
        }

        const response = await api<{ mensagem?: unknown; usuario?: unknown } | null>(
          `/admin/usuarios/${encodeURIComponent(account.id)}/cargos/${cargo}`,
          { method: "DELETE", token, signal, expectedStatus: 200 },
        );
        if (signal.aborted) return;
        const updated = response?.usuario;
        if (typeof response?.mensagem !== "string" || !isAccount(updated) || updated.id !== account.id
          || updated.cargos.some((role) => role.cargo === cargo)) {
          throw new ApiError("A API retornou dados inválidos para a remoção.", 502);
        }

        setResult((previous) => previous?.accounts ? {
          ...previous,
          accounts: previous.accounts.map((row) => row.id === updated.id ? updated : row),
        } : previous);
        if (cargo === "ADMIN" && (!userId || updated.id === userId)) {
          reloadAccounts();
        }
        if (cargo === "DEPPI" && updated.id === userId) {
          removeUserRole(cargo, token);
        }
        setSuccess(`Cargo ${cargo} removido da conta de ${account.nome}.`);
      } else {
        await apiStatus("/admin/cadastro", {
          method: "POST",
          token,
          signal,
          body: { id: account.id, cargo },
          expectedStatus: 201,
        });
        if (signal.aborted) return;

        setSuccess(`Cargo ${cargo} concedido a ${account.nome}.`);
        reloadAccounts();
      }
      setChange(null);
    } catch (cause) {
      if (signal.aborted) return;
      const error = cause instanceof ApiError ? cause : new ApiError("Falha ao enviar a alteração.", 0);
      if (error.status === 403) {
        setResult({ attempt, accounts: null, error });
        setChange(null);
        removeUserRole("ADMIN", token);
        return;
      }

      const gatewayError = error.status === 502 || error.status === 504;
      const unexpectedSuccess = error.status >= 200 && error.status < 300;
      if (error.status === 0 || gatewayError || unexpectedSuccess) {
        setChange(null);
        const operation = action === "remove" ? "remoção" : "concessão";
        setReloadNotice(`O servidor não confirmou a ${operation} do cargo ${cargo} na conta de ${account.nome}.`);
      } else {
        setChangeError(error);
        if (action === "remove" && (error.status === 404 || error.status === 409)) {
          setReloadNotice(error.message || "A lista de contas precisa ser atualizada.");
        }
      }
    } finally {
      pendingChange.current = null;
      if (!signal.aborted) setSending(false);
    }
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="page-title">Gestão de usuários</h1>
        </div>
      </header>

      <div role="status">
        {success && <p className="profile-feedback">{success}</p>}
        {loading && <p className="muted">{accounts ? "Recarregando lista…" : "Carregando contas…"}</p>}
      </div>

      {reloadNotice && !change && (
        <div className="my-4">
          <p className="alert" role="alert">
            {reloadNotice} Recarregue a lista para conferir os cargos antes de tentar novamente.
          </p>
          {!listError && <button className="btn btn-ghost" type="button" onClick={reloadAccounts} disabled={loading}>Recarregar lista</button>}
        </div>
      )}

      {listError && (
        <div className="my-4">
          <div className="alert" role="alert">
            <p className="font-bold">
              {success || reloadNotice
                ? "Não foi possível recarregar a lista de contas."
                : "Não foi possível carregar a lista de contas."}
            </p>
            <p>{listError.message}</p>
            {accounts && <p>A lista exibida está desatualizada.</p>}
          </div>
          <button className="btn btn-ghost" type="button" onClick={reloadAccounts}>
            {success || reloadNotice ? "Recarregar lista" : "Tentar novamente"}
          </button>
        </div>
      )}

      {accounts && (
        <section className="card mt-4" aria-label="Contas cadastradas">
          {accounts.length === 0 ? <p role="status">Nenhuma conta cadastrada.</p> : (
            <>
              <div className="mb-4 flex flex-wrap items-end gap-4">
                <label className="grid min-w-0 flex-[1_1_18rem] gap-1 font-bold">
                  Buscar por nome ou e-mail institucional
                  <input
                    className="w-full rounded-lg border-2 border-ink bg-white px-3 py-2.5 font-normal"
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                </label>
                <label className="grid gap-1 font-bold">
                  Cargo
                  <select value={roleFilter} onChange={(event) => {
                    const value = event.target.value;
                    setRoleFilter(isRole(value) ? value : "");
                  }}>
                    <option value="">Todos os cargos</option>
                    {ROLE_ORDER.map((role) => <option key={role} value={role}>{ROLE_LABEL[role]}</option>)}
                  </select>
                </label>
              </div>

              {visibleAccounts?.length ? (
                <div className="overflow-x-auto" role="region" aria-label="Tabela de contas" tabIndex={0}>
                  <table className="w-full min-w-[44rem] border-collapse text-left" aria-label="Contas cadastradas">
                    <thead>
                      <tr className="border-b-2 border-line">
                        <th className="p-2" scope="col">Nome</th>
                        <th className="p-2" scope="col">E-mail institucional</th>
                        <th className="p-2 whitespace-nowrap" scope="col">Data de cadastro</th>
                        <th className="p-2" scope="col">Cargos</th>
                        <th className="p-2" scope="col">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleAccounts.map((account) => {
                        return (
                          <tr className="border-b border-line last:border-b-0 [&>*]:p-2 [&>*]:align-top" key={account.id}>
                            <th className="wrap-anywhere" scope="row">{account.nome}</th>
                            <td className="wrap-anywhere">{account.emailInstitucional}</td>
                            <td><time dateTime={account.criadoEm}>{registrationDate.format(new Date(account.criadoEm))}</time></td>
                            <td>{account.cargos.map(({ cargo }) => ROLE_LABEL[cargo]).join(", ") || "Sem cargos"}</td>
                            <td>
                              <div className="flex flex-wrap items-start gap-2">
                                {MANAGED_ROLES.map((cargo) => {
                                  const hasRole = account.cargos.some((role) => role.cargo === cargo);
                                  const label = hasRole ? `Remover ${cargo}` : `Promover a ${cargo}`;
                                  return (
                                    <button
                                      key={cargo}
                                      className="btn btn-ghost whitespace-nowrap"
                                      type="button"
                                      aria-label={`${label} (${account.nome})`}
                                      disabled={!canChangeRole}
                                      onClick={() => openChange({ account, cargo, action: hasRole ? "remove" : "add" })}
                                    >
                                      {label}
                                    </button>
                                  );
                                })}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : <p role="status">Nenhuma conta encontrada com os filtros selecionados.</p>}
            </>
          )}
        </section>
      )}

      {change && (
        <ReviewDialog title={isRemoval ? "Confirmar remoção de cargo" : "Confirmar promoção"} onClose={() => setChange(null)} busy={sending}>
          <p>
            {isRemoval ? "Remover" : "Adicionar"} o cargo <strong>{change.cargo}</strong>
            {isRemoval ? " da conta de " : " à conta de "}
            <strong>{change.account.nome}</strong> ({change.account.emailInstitucional})?
          </p>
          {isRemoval && change.cargo === "ADMIN" && (!authenticatedId || change.account.id === authenticatedId) && (
            <p>{authenticatedId
              ? "Esta ação pode encerrar seu acesso à gestão de usuários."
              : "A remoção do próprio cargo ADMIN pode encerrar seu acesso à gestão de usuários."}</p>
          )}
          {changeError && (
            <div className="alert" role="alert">
              <p className="font-bold">
                {isRemoval ? "Não foi possível remover o cargo." : "Não foi possível concluir a promoção."}
              </p>
              <p>{changeError.message}</p>
              {changeError.fieldErrors.length > 0 && (
                <ul className="list-disc pl-5">
                  {changeError.fieldErrors.map(({ campo, mensagem }, index) => (
                    <li key={`${campo}-${index}`}>{mensagem}{campo && ` (${campo})`}</li>
                  ))}
                </ul>
              )}
              {(changeError.status === 409 || (isRemoval && changeError.status === 404)) && (
                <button className="btn btn-ghost" type="button" onClick={() => {
                  setChange(null);
                  reloadAccounts();
                }}>
                  Recarregar lista
                </button>
              )}
            </div>
          )}
          {sending && <p role="status">Enviando {isRemoval ? "remoção" : "promoção"}…</p>}
          <div className="flex flex-wrap justify-end gap-3">
            <button className="btn btn-ghost" type="button" disabled={sending} onClick={() => setChange(null)}>Cancelar</button>
            <button className="btn" type="button" disabled={!canChangeRole} onClick={confirmChange}>Confirmar</button>
          </div>
        </ReviewDialog>
      )}
    </>
  );
}

export default function GestaoUsuarios() {
  const { token } = useAuth();
  return token ? <Users key={token} token={token} /> : null;
}
