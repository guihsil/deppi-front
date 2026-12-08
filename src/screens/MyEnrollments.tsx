"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ApiError, api } from "../api";
import { useAuth } from "../auth/AuthContext";
import { date, dateTime, statusLabels, type Enrollment, type EnrollmentDetail, type EnrollmentDocument, type HistoryEvent } from "../lib/enrollment-review";
import { listEnrollmentDrafts, type EnrollmentDraft } from "../lib/enrollment-drafts";

type Status = keyof typeof statusLabels;

const explanations: Record<Status, string> = {
  PENDENTE: "Sua inscrição aguarda análise da equipe responsável.",
  DEFERIDO: "Sua inscrição foi aceita e aprovada.",
  INDEFERIDO: "Sua inscrição não foi aceita. Consulte o motivo no histórico.",
  CANCELADO: "Sua inscrição foi cancelada.",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeEnrollment(value: unknown): Enrollment | null {
  if (!isRecord(value)) return null;
  const aluno = isRecord(value.aluno) ? value.aluno : null;
  const usuario = aluno && isRecord(aluno.usuario) ? aluno.usuario : null;
  const curso = isRecord(value.curso) ? value.curso : null;
  const status = typeof value.status === "string" ? value.status.toUpperCase() : "";
  const id = typeof value.id === "string" ? value.id : "";
  if (!id || !curso || !(status in statusLabels)) return null;
  return {
    id,
    data: typeof value.data === "string" ? value.data : "",
    status: status as Status,
    aluno: {
      matricula: typeof aluno?.matricula === "string" ? aluno.matricula : "",
      usuario: {
        nome: typeof usuario?.nome === "string" ? usuario.nome : "Aluno",
        emailInstitucional: typeof usuario?.emailInstitucional === "string" ? usuario.emailInstitucional : null,
      },
    },
    curso: {
      id: typeof curso.id === "string" ? curso.id : "",
      nome: typeof curso.nome === "string" ? curso.nome : "Curso",
      vagas: typeof curso.vagas === "number" ? curso.vagas : Number(curso.vagas) || 0,
    },
  };
}

export default function MyEnrollments() {
  const { token } = useAuth();
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [drafts, setDrafts] = useState<EnrollmentDraft[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<EnrollmentDetail | null>(null);
  const [documents, setDocuments] = useState<EnrollmentDocument[] | null>(null);
  const [history, setHistory] = useState<HistoryEvent[] | null>(null);
  const [detailError, setDetailError] = useState("");

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    queueMicrotask(() => {
      try {
        setDrafts(listEnrollmentDrafts(token).filter((draft) => draft.etapa !== "RESUMO"));
      } catch {
        setDrafts([]);
      }
    });
    async function load() {
      setLoading(true);
      setError("");
      try {
        const response = await api<{ inscricoes: unknown[] }>("/inscricoes/minhas", { token, signal: controller.signal, cache: "no-store" });
        if (controller.signal.aborted) return;
        const rows = Array.isArray(response.inscricoes) ? response.inscricoes : [];
        setEnrollments(rows.map(normalizeEnrollment).filter((item): item is Enrollment => item !== null));
      } catch (loadError) {
        if (controller.signal.aborted) return;
        setError(loadError instanceof ApiError && loadError.status === 404
          ? "O endpoint GET /inscricoes/minhas ainda não está disponível no servidor."
          : loadError instanceof Error ? loadError.message : "Não foi possível carregar suas inscrições.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [token]);

  const timeline = useMemo(() => selected?.historico ?? history ?? [], [selected, history]);

  async function openDetails(item: Enrollment) {
    if (!token) return;
    setSelected(null);
    setDocuments(null);
    setHistory(null);
    setDetailError("");
    try {
      const [detailResponse, documentsResponse, historyResponse] = await Promise.all([
        api<{ inscricao: EnrollmentDetail }>(`/inscricoes/${encodeURIComponent(item.id)}`, { token, cache: "no-store" }),
        api<{ documentos: EnrollmentDocument[] }>(`/inscricoes/${encodeURIComponent(item.id)}/documentos`, { token, cache: "no-store" }),
        api<{ historico: HistoryEvent[] }>(`/inscricoes/${encodeURIComponent(item.id)}/historico`, { token, cache: "no-store" }),
      ]);
      setSelected(detailResponse.inscricao);
      setDocuments(documentsResponse.documentos);
      setHistory(historyResponse.historico);
    } catch (loadError) {
      setDetailError(loadError instanceof Error ? loadError.message : "Não foi possível carregar os detalhes da inscrição.");
    }
  }

  return (
    <div className="profile-page">
      <header className="profile-header">
        <div>
          <h1>Minhas inscrições</h1>
          <p className="muted">Acompanhe o andamento e o histórico das suas inscrições.</p>
        </div>
      </header>

      {loading ? <p className="card muted" role="status">Carregando inscrições…</p> : error ? (
        <div className="card">
          <p className="alert" role="alert">{error}</p>
          {drafts.length > 0 && <p className="muted">Suas inscrições iniciadas continuam disponíveis abaixo.</p>}
        </div>
      ) : null}

      {drafts.length > 0 && (
        <section className="card enrollment-resume" aria-labelledby="draft-heading">
          <h2 id="draft-heading">Inscrições em andamento</h2>
          <ul>
            {drafts.map((draft) => (
              <li key={draft.id}>
                <span>{draft.cursoNome ?? "Inscrição"} · PENDENTE</span>
                <Link className="btn btn-ghost" href={`/aluno/inscricoes/${encodeURIComponent(draft.id)}/${draft.etapa.toLowerCase()}`}>Continuar</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {enrollments.length > 0 ? (
        <section className="my-enrollment-list" aria-label="Lista de inscrições">
          {enrollments.map((item) => (
            <article className="card my-enrollment-card" key={item.id}>
              <div>
                <h2>{item.curso.nome}</h2>
                <p className="muted"><time dateTime={item.data}>{item.data ? date.format(new Date(item.data)) : "Data não informada"}</time></p>
              </div>
              <span className={`enrollment-status status-${item.status.toLowerCase()}`}>{statusLabels[item.status]}</span>
              <p>{explanations[item.status]}</p>
              <button type="button" className="btn btn-ghost" onClick={() => void openDetails(item)}>Ver detalhes</button>
            </article>
          ))}
        </section>
      ) : !loading && !error ? (
        <p className="card muted">Você ainda não possui inscrições enviadas.</p>
      ) : null}

      {(selected || detailError) && (
        <section className="card my-enrollment-detail" aria-label="Detalhes da inscrição">
          {detailError ? <p className="alert" role="alert">{detailError}</p> : selected && (
            <>
              <h2>{selected.curso.nome}</h2>
              <div className="profile-grid">
                <dl>
                  <div className="profile-field"><dt className="profile-field-label">Status</dt><dd>{statusLabels[selected.status]}</dd></div>
                  <div className="profile-field"><dt className="profile-field-label">Data</dt><dd>{date.format(new Date(selected.data))}</dd></div>
                  <div className="profile-field"><dt className="profile-field-label">Vagas</dt><dd>{selected.curso.vagas}</dd></div>
                </dl>
                <dl>
                  <div className="profile-field"><dt className="profile-field-label">Renda familiar</dt><dd>{selected.rendaFamiliar ? `R$ ${Number(selected.rendaFamiliar.rendaFamiliar).toLocaleString("pt-BR")} · ${selected.rendaFamiliar.numeroPessoas} pessoa(s)` : "Não informada"}</dd></div>
                </dl>
              </div>
              <h3>Documentos</h3>
              {documents?.length ? (
                <ul className="enrollment-review-rows">
                  {documents.map((document) => <li key={document.id}><strong>{document.nomeOriginal}</strong><span className="muted">{document.tipoMime}</span></li>)}
                </ul>
              ) : <p className="muted">Nenhum documento encontrado.</p>}
              <h3>Histórico e motivos</h3>
              {timeline.length ? (
                <ol className="enrollment-review-timeline">
                  {timeline.map((event) => (
                    <li key={event.id}>
                      <strong>{event.descricao}</strong>
                      <p>{statusLabels[event.statusAnterior]} → {statusLabels[event.statusAtual]}</p>
                      <time dateTime={event.dataModificacao}>{dateTime.format(new Date(event.dataModificacao))}</time>
                    </li>
                  ))}
                </ol>
              ) : <p className="muted">Nenhuma decisão registrada.</p>}
              <button type="button" className="btn btn-ghost" onClick={() => setSelected(null)}>Fechar detalhes</button>
            </>
          )}
        </section>
      )}
    </div>
  );
}
