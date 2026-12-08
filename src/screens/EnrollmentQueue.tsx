"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ApiError, api } from "../api";
import { useAuth } from "../auth/AuthContext";
import { courseEnrollmentPath, date, statusLabels, type Enrollment } from "../lib/enrollment-review";

const statuses = ["TODOS", "PENDENTE", "DEFERIDO", "INDEFERIDO", "CANCELADO"] as const;
type StatusFilter = (typeof statuses)[number];
const pageSize = 10;

function normalizeEnrollment(value: unknown): Enrollment | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const aluno = typeof row.aluno === "object" && row.aluno !== null ? row.aluno as Record<string, unknown> : null;
  const usuario = aluno && typeof aluno.usuario === "object" && aluno.usuario !== null ? aluno.usuario as Record<string, unknown> : null;
  const curso = typeof row.curso === "object" && row.curso !== null ? row.curso as Record<string, unknown> : null;
  if (!aluno || !usuario || !curso) return null;

  const id = typeof row.id === "string" ? row.id : "";
  const data = typeof row.data === "string" ? row.data : "";
  const status = typeof row.status === "string" ? row.status.toUpperCase() : "";
  const nome = typeof usuario.nome === "string" ? usuario.nome : "";
  const email = typeof usuario.emailInstitucional === "string" ? usuario.emailInstitucional : "";
  const matricula = typeof aluno.matricula === "string" ? aluno.matricula : "";
  const cursoId = typeof curso.id === "string" ? curso.id : "";
  const cursoNome = typeof curso.nome === "string" ? curso.nome : "";
  const vagas = typeof curso.vagas === "number" ? curso.vagas : Number(curso.vagas) || 0;
  if (!id || !status || !(status in statusLabels) || !nome || !cursoId) return null;

  return {
    id,
    data,
    status: status as Enrollment["status"],
    aluno: { matricula, usuario: { nome, emailInstitucional: email } },
    curso: { id: cursoId, nome: cursoNome, vagas },
  };
}

export default function EnrollmentQueue() {
  const { token } = useAuth();
  const [status, setStatus] = useState<StatusFilter>("TODOS");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Enrollment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    queueMicrotask(() => {
      setLoading(true);
      setError("");
    });
    async function load() {
      try {
        const path = status === "TODOS" ? "/inscricoes" : `/inscricoes?status=${status}`;
        const response = await api<{ inscricoes: unknown[] }>(path, {
          token,
          signal: controller.signal,
          cache: "no-store",
        });
        if (controller.signal.aborted) return;
        setResult(response.inscricoes.map(normalizeEnrollment).filter((item): item is Enrollment => item !== null));
        setPage(1);
      } catch (loadError) {
        if (controller.signal.aborted) return;
        setError(loadError instanceof ApiError && loadError.status === 403
          ? "Você não tem permissão para consultar as inscrições."
          : loadError instanceof Error ? loadError.message : "Não foi possível carregar as inscrições.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [token, status, retry]);

  const visible = useMemo(() => {
    const term = search.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
    const filtered = term
      ? result.filter((item) =>
          `${item.aluno.usuario.nome} ${item.curso.nome}`
            .normalize("NFD")
            .replace(/\p{Diacritic}/gu, "")
            .toLowerCase()
            .includes(term),
        )
      : result;
    return filtered;
  }, [result, search]);

  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));
  const safePage = Math.min(page, pageCount);
  const paged = visible.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="profile-page">
      <header className="profile-header">
        <div>
          <h1>Lista de inscrições</h1>
          <p className="muted">{visible.length} inscrição(ões) encontrada(s)</p>
        </div>
        <button type="button" className="btn" onClick={() => setStatus("PENDENTE")}>Fila de pendentes</button>
      </header>

      <section className="card enrollment-queue-filters" aria-label="Filtros das inscrições">
        <div className="enrollment-status-tabs" role="tablist" aria-label="Status da inscrição">
          {statuses.map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={status === item}
              className={status === item ? "btn" : "btn btn-ghost"}
              onClick={() => setStatus(item)}
            >
              {item === "TODOS" ? "Todos" : statusLabels[item]}
            </button>
          ))}
        </div>
        <label>
          Buscar aluno ou curso
          <input type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Nome do aluno ou curso" />
        </label>
      </section>

      {loading ? <p className="card muted" role="status">Carregando inscrições…</p> : error ? (
        <div className="card profile-card">
          <p className="alert" role="alert">{error}</p>
          <button type="button" className="btn" onClick={() => setRetry((value) => value + 1)}>Tentar novamente</button>
        </div>
      ) : paged.length === 0 ? (
        <p className="card muted">Nenhuma inscrição encontrada.</p>
      ) : (
        <>
          <div className="card enrollment-table-wrap">
            <table className="enrollment-table">
              <thead>
                <tr>
                  <th>Aluno</th>
                  <th>E-mail</th>
                  <th>Curso</th>
                  <th>Vagas</th>
                  <th>Data</th>
                  <th>Status</th>
                  <th>Ação</th>
                </tr>
              </thead>
              <tbody>
                {paged.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.aluno.usuario.nome}</strong>
                      <div className="muted">{item.aluno.matricula || "Matrícula não informada"}</div>
                    </td>
                    <td>{item.aluno.usuario.emailInstitucional || "Não informado"}</td>
                    <td>{item.curso.nome}</td>
                    <td>{item.curso.vagas}</td>
                    <td><time dateTime={item.data}>{item.data ? date.format(new Date(item.data)) : "-"}</time></td>
                    <td><span className={`enrollment-status status-${item.status.toLowerCase()}`}>{statusLabels[item.status]}</span></td>
                    <td>
                      <Link className="btn btn-ghost" href={`${courseEnrollmentPath(item.curso.id)}/${encodeURIComponent(item.id)}`}>
                        Analisar
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <nav className="profile-actions" aria-label="Paginação das inscrições">
            <button type="button" className="btn btn-ghost" disabled={safePage === 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>Anterior</button>
            <span className="muted" role="status">Página {safePage} de {pageCount}</span>
            <button type="button" className="btn btn-ghost" disabled={safePage === pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))}>Próxima</button>
          </nav>
        </>
      )}
    </div>
  );
}
