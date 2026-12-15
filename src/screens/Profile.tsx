"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ApiError, api } from "../api";
import { useAuth } from "../auth/AuthContext";
import { isRole, ROLE_LABEL, type Role } from "../roles";

type Cargo = {
  id?: number;
  cargo: Role;
  desc?: string | null;
};

type AlunoProfile = {
  id?: string;
  matricula: string;
  fkUsuario?: string;
};

type ProfessorProfile = {
  id?: string;
  siape: string;
  emailSiape?: string;
  telefonesInstitucionais: string[];
  telefonesPessoais: string[];
  emPGD?: boolean;
  emailNotificacoes?: string;
  emailClassroom?: string;
  titulacao?: string;
  escolaridade?: string;
  grupoSanguineo?: string;
  setorSuap?: string;
  lotacaoSiape?: string;
  exercicioSiape?: string;
  situacao?: string;
  regimeTrabalho?: string;
  jornadaTrabalho?: string;
  operadorRaioX?: boolean;
  inicioServicoPublico?: string;
  dataDePosseInstituicao?: string;
  inicioServicoInstituicao?: string;
  tempoServicoInstituicaao?: string;
  dataPosseCargo?: string;
  inicioExercicioCargo?: string;
  tempoServicoCargo?: string;
  cargoInstitucional?: string;
  classeCargo?: string;
  padrao?: string;
  grupoCargo?: string;
  codigoVaga?: number;
  NCE?: string;
  qtdDependentes?: number;
  pisPasep?: string;
  fkUsuario?: string;
};

type ProfileData = {
  id?: string;
  nome: string;
  nomeSocial?: string;
  dataNasc?: string;
  naturalidade?: string;
  emailInstitucional?: string;
  emailSecundario?: string;
  nomeMae?: string;
  nomePai?: string;
  sexo?: string;
  raca?: string;
  criadoEm?: string;
  atualizadoEm?: string;
  cargos: Cargo[];
  alunos: AlunoProfile | null;
  professor: ProfessorProfile | null;
};

type ProfileUpdate = {
  nome?: string;
  nomeSocial?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readText(value: unknown): string | undefined {
  if (typeof value === "string") return value.trim() ? value : undefined;
  if (typeof value === "number") return String(value);
  return undefined;
}

function readTextList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
}

function readBoolean(value: unknown): boolean | undefined {
  return typeof value === "boolean" ? value : undefined;
}

function readNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function parseCargos(value: unknown): Cargo[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): Cargo[] => {
    if (typeof item === "string" && isRole(item)) return [{ cargo: item }];
    if (!isRecord(item) || !isRole(item.cargo)) return [];
    return [{
      ...(typeof item.id === "number" ? { id: item.id } : {}),
      cargo: item.cargo,
      ...(typeof item.desc === "string" || item.desc === null ? { desc: item.desc } : {}),
    }];
  });
}

function parseProfessor(value: unknown): ProfessorProfile | null {
  if (!isRecord(value)) return null;
  const siape = readText(value.siape);
  if (!siape) return null;
  return {
    ...(readText(value.id) ? { id: readText(value.id) } : {}),
    siape,
    ...(readText(value.emailSiape) ? { emailSiape: readText(value.emailSiape) } : {}),
    telefonesInstitucionais: readTextList(value.telefonesInstitucionais),
    telefonesPessoais: readTextList(value.telefonesPessoais),
    ...(readBoolean(value.emPGD) !== undefined ? { emPGD: readBoolean(value.emPGD) } : {}),
    ...(readText(value.emailNotificacoes) ? { emailNotificacoes: readText(value.emailNotificacoes) } : {}),
    ...(readText(value.emailClassroom) ? { emailClassroom: readText(value.emailClassroom) } : {}),
    ...(readText(value.titulacao) ? { titulacao: readText(value.titulacao) } : {}),
    ...(readText(value.escolaridade) ? { escolaridade: readText(value.escolaridade) } : {}),
    ...(readText(value.grupoSanguineo) ? { grupoSanguineo: readText(value.grupoSanguineo) } : {}),
    ...(readText(value.setorSuap) ? { setorSuap: readText(value.setorSuap) } : {}),
    ...(readText(value.lotacaoSiape) ? { lotacaoSiape: readText(value.lotacaoSiape) } : {}),
    ...(readText(value.exercicioSiape) ? { exercicioSiape: readText(value.exercicioSiape) } : {}),
    ...(readText(value.situacao) ? { situacao: readText(value.situacao) } : {}),
    ...(readText(value.regimeTrabalho) ? { regimeTrabalho: readText(value.regimeTrabalho) } : {}),
    ...(readText(value.jornadaTrabalho) ? { jornadaTrabalho: readText(value.jornadaTrabalho) } : {}),
    ...(readBoolean(value.operadorRaioX) !== undefined
      ? { operadorRaioX: readBoolean(value.operadorRaioX) }
      : {}),
    ...(readText(value.inicioServicoPublico) ? { inicioServicoPublico: readText(value.inicioServicoPublico) } : {}),
    ...(readText(value.dataDePosseInstituicao) ? { dataDePosseInstituicao: readText(value.dataDePosseInstituicao) } : {}),
    ...(readText(value.inicioServicoInstituicao) ? { inicioServicoInstituicao: readText(value.inicioServicoInstituicao) } : {}),
    ...(readText(value.tempoServicoInstituicaao) ? { tempoServicoInstituicaao: readText(value.tempoServicoInstituicaao) } : {}),
    ...(readText(value.dataPosseCargo) ? { dataPosseCargo: readText(value.dataPosseCargo) } : {}),
    ...(readText(value.inicioExercicioCargo) ? { inicioExercicioCargo: readText(value.inicioExercicioCargo) } : {}),
    ...(readText(value.tempoServicoCargo) ? { tempoServicoCargo: readText(value.tempoServicoCargo) } : {}),
    ...(readText(value.cargoInstitucional) ? { cargoInstitucional: readText(value.cargoInstitucional) } : {}),
    ...(readText(value.classeCargo) ? { classeCargo: readText(value.classeCargo) } : {}),
    ...(readText(value.padrao) ? { padrao: readText(value.padrao) } : {}),
    ...(readText(value.grupoCargo) ? { grupoCargo: readText(value.grupoCargo) } : {}),
    ...(readNumber(value.codigoVaga) !== undefined ? { codigoVaga: readNumber(value.codigoVaga) } : {}),
    ...(readText(value.NCE) ? { NCE: readText(value.NCE) } : {}),
    ...(readNumber(value.qtdDependentes) !== undefined ? { qtdDependentes: readNumber(value.qtdDependentes) } : {}),
    ...(readText(value.pisPasep) ? { pisPasep: readText(value.pisPasep) } : {}),
  };
}

function parseProfile(value: unknown, fallbackCargos: Role[]): ProfileData {
  const user = isRecord(value) && isRecord(value.usuario) ? value.usuario : value;
  if (!isRecord(user)) throw new ApiError("A resposta do perfil é inválida.", 502);

  const nome = readText(user.nome);
  if (!nome) throw new ApiError("A resposta do perfil não contém um nome válido.", 502);

  const aluno = isRecord(user.alunos)
    ? readText(user.alunos.matricula)
      ? { matricula: readText(user.alunos.matricula) as string,
          ...(readText(user.alunos.id) ? { id: readText(user.alunos.id) } : {}),
          ...(readText(user.alunos.fkUsuario) ? { fkUsuario: readText(user.alunos.fkUsuario) } : {}) }
      : null
    : null;

  const cargos = Array.isArray(user.cargos)
    ? parseCargos(user.cargos)
    : fallbackCargos.map((cargo) => ({ cargo }));

  return {
    ...(readText(user.id) ? { id: readText(user.id) } : {}),
    nome,
    nomeSocial: readText(user.nomeSocial),
    dataNasc: readText(user.dataNasc),
    naturalidade: readText(user.naturalidade),
    emailInstitucional: readText(user.emailInstitucional) ?? readText(user.email),
    emailSecundario: readText(user.emailSecundario),
    nomeMae: readText(user.nomeMae),
    nomePai: readText(user.nomePai),
    sexo: readText(user.sexo),
    raca: readText(user.raca),
    criadoEm: readText(user.criadoEm),
    atualizadoEm: readText(user.atualizadoEm),
    cargos,
    alunos: aluno,
    professor: parseProfessor(user.professor),
  };
}

function formatDate(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("pt-BR");
}

function formatBoolean(value: boolean | undefined): string | undefined {
  if (value === undefined) return undefined;
  return value ? "Sim" : "Não";
}

function cargoLabels(cargos: Cargo[]): string {
  return cargos.map(({ cargo, desc }) => desc?.trim() || ROLE_LABEL[cargo]).join(", ");
}

function ProfileField({ label, value }: { label: string; value?: string }) {
  if (!value) return null;
  return (
    <div className="profile-field">
      <span className="profile-field-label">{label}</span>
      <span>{value}</span>
    </div>
  );
}

export default function Profile() {
  const { token, cargos: sessionCargos, updateUserName } = useAuth();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [retry, setRetry] = useState(0);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ message: string; isError: boolean } | null>(null);
  const [nome, setNome] = useState("");
  const [nomeSocial, setNomeSocial] = useState("");

  useEffect(() => {
    const controller = new AbortController();

    async function loadProfile() {
      setLoading(true);
      setLoadError("");
      if (!token) {
        setLoadError("Sua sessão não está disponível. Entre novamente.");
        setLoading(false);
        return;
      }

      try {
        const response = await api<unknown>("/users/me", {
          token,
          signal: controller.signal,
          cache: "no-store",
          expectedStatus: 200,
        });
        if (controller.signal.aborted) return;
        const data = parseProfile(response, sessionCargos);
        setProfile(data);
        setNome(data.nome);
        setNomeSocial(data.nomeSocial ?? "");
      } catch (error) {
        if (controller.signal.aborted) return;
        setLoadError(
          error instanceof ApiError && error.status === 404
            ? "Usuário não encontrado."
            : error instanceof Error
              ? error.message
              : "Não foi possível carregar seu perfil.",
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadProfile();
    return () => controller.abort();
  }, [token, retry, sessionCargos]);

  function cancelEditing() {
    if (profile) {
      setNome(profile.nome);
      setNomeSocial(profile.nomeSocial ?? "");
    }
    setFeedback(null);
    setEditing(false);
  }

  async function reloadProfile() {
    if (!token) throw new ApiError("Sua sessão não está disponível. Entre novamente.", 401);
    try {
      const response = await api<unknown>("/users/me", { token, cache: "no-store", expectedStatus: 200 });
      const data = parseProfile(response, sessionCargos);
      setProfile(data);
      setNome(data.nome);
      setNomeSocial(data.nomeSocial ?? "");
      setLoadError("");
    } catch (error) {
      throw error instanceof Error
        ? new ApiError(
            `Perfil atualizado, mas não foi possível recarregar os dados: ${error.message}`,
            error instanceof ApiError ? error.status : 0,
          )
        : new ApiError("Perfil atualizado, mas não foi possível recarregar os dados.", 0);
    }
  }

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || !token) return;

    const nextName = nome.trim();
    if (!nextName) {
      setFeedback({ message: "Informe seu nome.", isError: true });
      return;
    }

    const update: ProfileUpdate = {};
    if (nextName !== profile.nome) update.nome = nextName;
    const nextSocialName = nomeSocial.trim();
    const currentSocialName = profile.nomeSocial ?? "";
    if (nextSocialName !== currentSocialName) update.nomeSocial = nextSocialName;

    if (Object.keys(update).length === 0) {
      setFeedback({ message: "Nenhuma alteração foi feita.", isError: false });
      setEditing(false);
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      await api<unknown>("/users/atualizar", {
        method: "PATCH",
        token,
        body: update,
      });

      if (update.nome !== undefined) updateUserName(update.nome);
      try {
        await reloadProfile();
        setFeedback({ message: "Perfil atualizado com sucesso.", isError: false });
      } catch (reloadError) {
        setFeedback({
          message: reloadError instanceof Error
            ? reloadError.message
            : "Perfil atualizado, mas não foi possível recarregar os dados.",
          isError: false,
        });
      }
      setEditing(false);
    } catch (error) {
      setFeedback({
        message: error instanceof Error
          ? error.message
          : "Não foi possível atualizar seu perfil.",
        isError: true,
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="center-msg" role="status">Carregando perfil…</p>;

  if (loadError) {
    return (
      <section className="card profile-page">
        <div>
          <h1>Meu perfil</h1>
          <p className="profile-feedback error" role="alert">{loadError}</p>
        </div>
        <div className="profile-actions">
          <button className="btn" type="button" onClick={() => setRetry((value) => value + 1)}>
            Tentar novamente
          </button>
        </div>
      </section>
    );
  }

  if (!profile) return null;

  const readOnlyFields = [
    { label: "E-mail institucional", value: profile.emailInstitucional },
    { label: "E-mail secundário", value: profile.emailSecundario },
    { label: "Data de nascimento", value: formatDate(profile.dataNasc) },
    { label: "Naturalidade", value: profile.naturalidade },
    { label: "Nome da mãe", value: profile.nomeMae },
    { label: "Nome do pai", value: profile.nomePai },
    { label: "Sexo", value: profile.sexo },
    { label: "Raça", value: profile.raca },
  ];

  const professor = profile.professor;
  const professorFields = professor ? [
    { label: "SIAPE", value: professor.siape },
    { label: "E-mail SIAPE", value: professor.emailSiape },
    { label: "Telefones institucionais", value: professor.telefonesInstitucionais.join(", ") },
    { label: "Telefones pessoais", value: professor.telefonesPessoais.join(", ") },
    { label: "Em PGD", value: formatBoolean(professor.emPGD) },
    { label: "E-mail para notificações", value: professor.emailNotificacoes },
    { label: "E-mail Classroom", value: professor.emailClassroom },
    { label: "Titulação", value: professor.titulacao },
    { label: "Escolaridade", value: professor.escolaridade },
    { label: "Grupo sanguíneo", value: professor.grupoSanguineo },
    { label: "Setor SUAP", value: professor.setorSuap },
    { label: "Lotação SIAPE", value: professor.lotacaoSiape },
    { label: "Exercício SIAPE", value: professor.exercicioSiape },
    { label: "Situação", value: professor.situacao },
    { label: "Regime de trabalho", value: professor.regimeTrabalho },
    { label: "Jornada de trabalho", value: professor.jornadaTrabalho },
    { label: "Operador de raio X", value: formatBoolean(professor.operadorRaioX) },
    { label: "Início no serviço público", value: formatDate(professor.inicioServicoPublico) },
    { label: "Posse na instituição", value: formatDate(professor.dataDePosseInstituicao) },
    { label: "Início no serviço da instituição", value: formatDate(professor.inicioServicoInstituicao) },
    { label: "Tempo de serviço na instituição", value: professor.tempoServicoInstituicaao },
    { label: "Posse no cargo", value: formatDate(professor.dataPosseCargo) },
    { label: "Início do exercício no cargo", value: formatDate(professor.inicioExercicioCargo) },
    { label: "Tempo de serviço no cargo", value: professor.tempoServicoCargo },
    { label: "Cargo institucional", value: professor.cargoInstitucional },
    { label: "Classe do cargo", value: professor.classeCargo },
    { label: "Padrão", value: professor.padrao },
    { label: "Grupo do cargo", value: professor.grupoCargo },
    { label: "Código da vaga", value: professor.codigoVaga === undefined ? undefined : String(professor.codigoVaga) },
    { label: "NCE", value: professor.NCE },
    { label: "Quantidade de dependentes", value: professor.qtdDependentes === undefined ? undefined : String(professor.qtdDependentes) },
    { label: "PIS/PASEP", value: professor.pisPasep },
  ] : [];

  return (
    <div className="profile-page">
      <header className="profile-header">
        <div>
          <h1>Meu perfil</h1>
          <p className="muted">Consulte seus dados pessoais e mantenha seu perfil atualizado.</p>
        </div>
        {!editing && (
          <button
            className="btn"
            type="button"
            onClick={() => {
              setNome(profile.nome);
              setNomeSocial(profile.nomeSocial ?? "");
              setFeedback(null);
              setEditing(true);
            }}
          >
            Editar perfil
          </button>
        )}
      </header>

      {feedback && (
        <p className={`profile-feedback${feedback.isError ? " error" : ""}`} role={feedback.isError ? "alert" : "status"}>
          {feedback.message}
        </p>
      )}

      <form className="card profile-card" onSubmit={saveProfile}>
        <section aria-labelledby="profile-personal-heading">
          <h2 className="profile-section-title" id="profile-personal-heading">
            Dados pessoais
          </h2>
          <div className="profile-grid">
            {editing ? (
              <>
                <label className="profile-field">
                  Nome
                  <input
                    autoComplete="name"
                    required
                    value={nome}
                    onChange={(event) => {
                      setNome(event.target.value);
                      setFeedback(null);
                    }}
                  />
                </label>
                <label className="profile-field">
                  Nome social
                  <input
                    autoComplete="nickname"
                    value={nomeSocial}
                    onChange={(event) => {
                      setNomeSocial(event.target.value);
                      setFeedback(null);
                    }}
                  />
                </label>
              </>
            ) : (
              <>
                <ProfileField label="Nome" value={profile.nome} />
                <ProfileField label="Nome social" value={profile.nomeSocial} />
              </>
            )}
            {readOnlyFields.map(({ label, value }) => (
              <ProfileField key={label} label={label} value={value} />
            ))}
            <ProfileField label="Cargos" value={profile.cargos.length ? cargoLabels(profile.cargos) : "Sem cargos"} />
            {profile.alunos && (
              <ProfileField label="Matrícula" value={profile.alunos.matricula} />
            )}
          </div>
        </section>

        {professor && (
          <section aria-labelledby="profile-professor-heading">
            <h2 className="profile-section-title" id="profile-professor-heading">
              Dados de professor
            </h2>
            <div className="profile-grid">
              {professorFields.map(({ label, value }) => (
                <ProfileField key={label} label={label} value={value} />
              ))}
            </div>
          </section>
        )}

        {editing && (
          <div className="profile-actions">
            <button className="btn" type="submit" disabled={saving}>
              {saving ? "Salvando…" : "Salvar alterações"}
            </button>
            <button className="btn btn-ghost" type="button" disabled={saving} onClick={cancelEditing}>
              Cancelar
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
