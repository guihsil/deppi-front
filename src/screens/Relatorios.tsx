"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  COURSE_STATUSES,
  ENROLLMENT_STATUSES,
  formatCount,
  type CourseStatus,
  type EnrollmentStatus,
} from "@/lib/admin/dashboard";
import { ApiError, api, apiBlob } from "../api";
import { useAuth } from "../auth/AuthContext";

type StatusCount<T extends string> = { status: T; quantidade: number };

type ReportTotals = {
  usuarios: number;
  alunos: number;
  professores: number;
  cursos: number;
  inscricoes: number;
  instituicoes: number;
  vagasRestantes: number;
};

type ReportSummaryResponse = {
  mensagem: string;
  resumo: {
    geradoEm: string;
    totais: ReportTotals;
    inscricoesPorSituacao: StatusCount<EnrollmentStatus>[];
    cursosPorSituacao: StatusCount<CourseStatus>[];
  };
};

type EnrollmentReportResponse = {
  mensagem: string;
  relatorio: StatusCount<EnrollmentStatus>[];
};

type CourseReportRow = {
  id: string;
  nome: string;
  status: CourseStatus;
  _count: { inscricao: number };
};

const REPORT_PATH = "/admin/relatorios";
const TOTALS = [
  ["usuarios", "Usuários"],
  ["alunos", "Alunos"],
  ["professores", "Professores"],
  ["cursos", "Cursos"],
  ["inscricoes", "Inscrições"],
  ["instituicoes", "Instituições"],
  ["vagasRestantes", "Vagas restantes"],
] as const satisfies ReadonlyArray<readonly [keyof ReportTotals, string]>;
const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

type QueryResult<T> = { data: T } | { error: string };
type ReportQuery<T> = { result: QueryResult<T> | null; retry: () => void };

function useReportQuery<T>(path: string, token: string | null): ReportQuery<T> {
  const [attempt, setAttempt] = useState(0);
  const [completed, setCompleted] = useState<{ token: string; attempt: number; result: QueryResult<T> }>();

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    const { signal } = controller;

    const finish = (result: QueryResult<T>) => {
      if (!signal.aborted) setCompleted({ token, attempt, result });
    };

    api<T>(path, { token, signal, cache: "no-store" }).then(
      (data) => finish({ data }),
      (error: unknown) => finish({
        error: error instanceof ApiError ? error.message : "Não foi possível carregar o relatório.",
      }),
    );

    return () => controller.abort();
  }, [path, token, attempt]);

  return {
    result: completed?.token === token && completed.attempt === attempt ? completed.result : null,
    retry: () => setAttempt((value) => value + 1),
  };
}

function ReportContent<T>({ query, loadingMessage, children }: {
  query: ReportQuery<T>;
  loadingMessage: string;
  children: (data: T) => ReactNode;
}) {
  const { result, retry } = query;
  if (!result) return <p className="muted" role="status">{loadingMessage}</p>;

  if ("error" in result) {
    return (
      <>
        <p className="alert" role="alert">{result.error}</p>
        <button className="btn btn-ghost" type="button" onClick={retry}>Tentar novamente</button>
      </>
    );
  }

  return children(result.data);
}

function StatusDistribution<T extends string>({ counts, definitions }: {
  counts: StatusCount<T>[];
  definitions: readonly { key: T; label: string; color: string }[];
}) {
  const maximum = Math.max(1, ...counts.map(({ quantidade }) => quantidade));

  return (
    <ul className="space-y-3" role="list">
      {counts.map(({ status, quantidade }) => {
        const definition = definitions.find(({ key }) => key === status);
        return (
          <li className="grid grid-cols-[minmax(0,8rem)_minmax(1.5rem,1fr)_auto] items-center gap-3" key={status}>
            <span>{definition?.label ?? status}</span>
            <span className="bar-track" aria-hidden="true">
              <span className="bar-fill" style={{ width: `${quantidade / maximum * 100}%`, backgroundColor: definition?.color }} />
            </span>
            <strong className="tabular-nums">{formatCount(quantidade)}</strong>
          </li>
        );
      })}
    </ul>
  );
}

function CourseTable({ courses }: { courses: CourseReportRow[] }) {
  if (courses.length === 0) return <p className="muted">Nenhum curso encontrado.</p>;

  return (
    <table className="w-full table-fixed border-collapse text-left" aria-labelledby="relatorios-inscritos">
      <thead>
        <tr className="border-b-2 border-line">
          <th className="py-2 pr-3" scope="col">Curso</th>
          <th className="w-28 py-2 text-right sm:w-36" scope="col">Nº de inscritos</th>
        </tr>
      </thead>
      <tbody>
        {courses.map(({ id, nome, _count }) => (
          <tr className="border-b border-line last:border-b-0" key={id}>
            <td className="py-3 pr-3 wrap-anywhere">{nome}</td>
            <td className="py-3 text-right tabular-nums">{formatCount(_count.inscricao)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function Relatorios() {
  const { token } = useAuth();
  const summary = useReportQuery<ReportSummaryResponse>(`${REPORT_PATH}/resumo`, token);
  const enrollments = useReportQuery<EnrollmentReportResponse>(`${REPORT_PATH}/inscricoes-por-situacao`, token);
  const courses = useReportQuery<CourseReportRow[]>(`${REPORT_PATH}/cursos`, token);
  const report = summary.result && "data" in summary.result ? summary.result.data.resumo : null;
  const exportRequest = useRef<AbortController | null>(null);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => () => exportRequest.current?.abort(), []);

  async function exportCsv() {
    if (!token || exportRequest.current) return;
    const controller = new AbortController();
    exportRequest.current = controller;
    setExporting(true);
    setExportError(null);

    try {
      const csv = await apiBlob(`${REPORT_PATH}/cursos/exportar`, { token, signal: controller.signal, cache: "no-store" });
      if (controller.signal.aborted) return;

      const link = document.createElement("a");
      const url = URL.createObjectURL(csv);
      try {
        link.href = url;
        link.download = "relatorio_cursos_ifce.csv";
        document.body.append(link);
        link.click();
      } finally {
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 0);
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        setExportError(error instanceof ApiError ? error.message : "Não foi possível baixar o arquivo CSV.");
      }
    } finally {
      exportRequest.current = null;
      if (!controller.signal.aborted) setExporting(false);
    }
  }

  return (
    <>
      <header className="page-head flex-wrap">
        <div>
          <h1 className="page-title">Relatórios</h1>
          {report && (
            <p className="muted">Gerado em <time dateTime={report.geradoEm}>{dateTime.format(new Date(report.geradoEm))}</time></p>
          )}
        </div>
        <button className="btn" type="button" onClick={exportCsv} disabled={!token || exporting}>
          {exporting ? "Exportando CSV…" : "Exportar CSV"}
        </button>
      </header>
      {exportError && <p className="alert" role="alert">{exportError}</p>}

      <section aria-labelledby="relatorios-totais">
        <h2 id="relatorios-totais">Totais gerais</h2>
        <ReportContent query={summary} loadingMessage="Carregando resumo…">
          {({ resumo }) => (
            <dl className="stats">
              {TOTALS.map(([field, label]) => (
                <div className="card stat tone-blue" key={field}>
                  <dt className="stat-label">{label}</dt>
                  <dd className="stat-value tabular-nums">{formatCount(resumo.totais[field])}</dd>
                </div>
              ))}
            </dl>
          )}
        </ReportContent>
      </section>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))] items-start gap-5 [&>section]:mt-0">
        <section className="card">
          <h2>Inscrições por situação</h2>
          <ReportContent query={enrollments} loadingMessage="Carregando situações das inscrições…">
            {({ relatorio }) => <StatusDistribution counts={relatorio} definitions={ENROLLMENT_STATUSES} />}
          </ReportContent>
        </section>
        {report && (
          <section className="card">
            <h2>Cursos por situação</h2>
            <StatusDistribution counts={report.cursosPorSituacao} definitions={COURSE_STATUSES} />
          </section>
        )}
      </div>

      <section className="card" aria-labelledby="relatorios-inscritos">
        <h2 id="relatorios-inscritos">Inscritos por curso</h2>
        <ReportContent query={courses} loadingMessage="Carregando cursos…">
          {(data) => <CourseTable courses={data} />}
        </ReportContent>
      </section>
    </>
  );
}
