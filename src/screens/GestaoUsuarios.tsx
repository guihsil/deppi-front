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

const PROMOTION_ROLES = ["DEPPI", "ADMIN"] as const;
type Promotion = { account: Account; cargo: (typeof PROMOTION_ROLES)[number] };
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
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<ListResult | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<Role | "">("");
  const [promotion, setPromotion] = useState<Promotion | null>(null);
  const [promotionError, setPromotionError] = useState<ApiError | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [unconfirmed, setUnconfirmed] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const pendingPromotion = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function loadAccounts() {
      try {
        const data = await api<unknown>("/users", { token, signal, cache: "no-store" });
        if (signal.aborted) return;
        if (!Array.isArray(data) || !data.every(isAccount)) {
          throw new ApiError("A API retornou uma lista de contas inválida.", 502);
        }

        setResult({ attempt, accounts: data, error: null });
        setUnconfirmed(null);
      } catch (cause) {
        if (signal.aborted) return;
        const error = cause instanceof ApiError ? cause : new ApiError("Falha ao consultar as contas.", 0);
        setResult((previous) => ({
          attempt,
          accounts: error.status === 401 || error.status === 403 ? null : previous?.accounts ?? null,
          error,
        }));
      }
    }

    void loadAccounts();
    return () => controller.abort();
  }, [attempt, token]);

  useEffect(() => () => pendingPromotion.current?.abort(), []);

  const accounts = result?.accounts ?? null;
  const loading = result?.attempt !== attempt;
  const listError = loading ? null : result.error;
  const canPromote = !loading && !listError && !sending && !unconfirmed;
  const searchTerm = search.trim().toLocaleLowerCase("pt-BR");
  const visibleAccounts = accounts?.filter(({ nome, emailInstitucional, cargos }) => {
    const matchesSearch = nome.toLocaleLowerCase("pt-BR").includes(searchTerm)
      || emailInstitucional.toLocaleLowerCase("pt-BR").includes(searchTerm);
    return matchesSearch && (!roleFilter || cargos.some(({ cargo }) => cargo === roleFilter));
  });

  function reloadAccounts() {
    setAttempt((previous) => previous + 1);
  }

  function openPromotion(selection: Promotion) {
    setSuccess(null);
    setPromotionError(null);
    setPromotion(selection);
  }

  async function confirmPromotion() {
    if (!promotion || !canPromote || pendingPromotion.current) return;

    const { account, cargo } = promotion;
    const controller = new AbortController();
    const { signal } = controller;
    pendingPromotion.current = controller;
    setSending(true);
    setPromotionError(null);

    try {
      await apiStatus("/admin/cadastro", {
        method: "POST",
        token,
        signal,
        body: { id: account.id, cargo },
        expectedStatus: 201,
      });
      if (signal.aborted) return;

      setPromotion(null);
      setSuccess(`Cargo ${cargo} concedido a ${account.nome}.`);
      reloadAccounts();
    } catch (cause) {
      if (signal.aborted) return;
      const error = cause instanceof ApiError ? cause : new ApiError("Falha ao enviar a promoção.", 0);

      const gatewayError = error.status === 502 || error.status === 504;
      const unexpectedSuccess = error.status >= 200 && error.status < 300;
      if (error.status === 0 || gatewayError || unexpectedSuccess) {
        setPromotion(null);
        setUnconfirmed(`O servidor não confirmou a concessão do cargo ${cargo} a ${account.nome}.`);
      } else {
        setPromotionError(error);
      }
    } finally {
      pendingPromotion.current = null;
      if (!signal.aborted) setSending(false);
    }
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1 className="page-title">Gestão de usuários</h1>
          <p className="muted">A remoção de cargos está indisponível. Você pode adicionar DEPPI ou ADMIN.</p>
        </div>
      </header>

      <div role="status">
        {success && <p className="profile-feedback">{success}</p>}
        {loading && <p className="muted">{accounts ? "Recarregando lista…" : "Carregando contas…"}</p>}
      </div>

      {unconfirmed && (
        <div className="my-4">
          <p className="alert" role="alert">
            {unconfirmed} Recarregue a lista para conferir os cargos antes de tentar novamente.
          </p>
          {!listError && <button className="btn btn-ghost" type="button" onClick={reloadAccounts} disabled={loading}>Recarregar lista</button>}
        </div>
      )}

      {listError && (
        <div className="my-4">
          <div className="alert" role="alert">
            <p className="font-bold">
              {listError.status === 403
                ? "Acesso negado ao consultar as contas."
                : success || unconfirmed
                  ? "Não foi possível recarregar a lista de contas."
                  : "Não foi possível carregar a lista de contas."}
            </p>
            <p>{listError.message}</p>
            {accounts && <p>A lista exibida está desatualizada.</p>}
          </div>
          <button className="btn btn-ghost" type="button" onClick={reloadAccounts}>
            {success || unconfirmed ? "Recarregar lista" : "Tentar novamente"}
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
                        const availableRoles = PROMOTION_ROLES.filter((role) =>
                          !account.cargos.some(({ cargo }) => cargo === role),
                        );
                        return (
                          <tr className="border-b border-line last:border-b-0 [&>*]:p-2 [&>*]:align-top" key={account.id}>
                            <th className="wrap-anywhere" scope="row">{account.nome}</th>
                            <td className="wrap-anywhere">{account.emailInstitucional}</td>
                            <td><time dateTime={account.criadoEm}>{registrationDate.format(new Date(account.criadoEm))}</time></td>
                            <td>{account.cargos.map(({ cargo }) => ROLE_LABEL[cargo]).join(", ") || "Sem cargos"}</td>
                            <td>
                              {availableRoles.length === 0 ? <span className="muted">Já possui DEPPI e ADMIN</span> : (
                                <div className="flex flex-wrap items-start gap-2">
                                  {availableRoles.map((cargo) => (
                                    <button
                                      key={cargo}
                                      className="btn btn-ghost whitespace-nowrap"
                                      type="button"
                                      aria-label={`Promover a ${cargo} (${account.nome})`}
                                      disabled={!canPromote}
                                      onClick={() => openPromotion({ account, cargo })}
                                    >
                                      Promover a {cargo}
                                    </button>
                                  ))}
                                </div>
                              )}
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

      {promotion && (
        <ReviewDialog title="Confirmar promoção" onClose={() => setPromotion(null)} busy={sending}>
          <p>
            Adicionar o cargo <strong>{promotion.cargo}</strong> à conta de <strong>{promotion.account.nome}</strong> ({promotion.account.emailInstitucional})?
          </p>
          {promotionError && (
            <div className="alert" role="alert">
              <p className="font-bold">
                {promotionError.status === 403 ? "Acesso negado para esta promoção." : "Não foi possível concluir a promoção."}
              </p>
              <p>{promotionError.message}</p>
              {promotionError.fieldErrors.length > 0 && (
                <ul className="list-disc pl-5">
                  {promotionError.fieldErrors.map(({ campo, mensagem }, index) => (
                    <li key={`${campo}-${index}`}>{mensagem}{campo && ` (${campo})`}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
          {sending && <p role="status">Enviando promoção…</p>}
          <div className="flex flex-wrap justify-end gap-3">
            <button className="btn btn-ghost" type="button" disabled={sending} onClick={() => setPromotion(null)}>Cancelar</button>
            <button className="btn" type="button" disabled={!canPromote} onClick={confirmPromotion}>Confirmar</button>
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
