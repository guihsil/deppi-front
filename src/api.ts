const API_BASE = "/backend";

type ApiOptions = {
  method?: string;
  body?: unknown;
  token?: string | null;
  auth?: boolean;
  cache?: RequestCache;
  signal?: AbortSignal;
  expectedStatus?: number;
};

type ApiErrorBody = {
  mensagem?: unknown;
  error?: unknown;
  message?: unknown;
  detail?: unknown;
  title?: unknown;
  msg?: unknown;
  erros?: unknown;
};

export type ApiFieldError = { campo: string; mensagem: string };

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly fieldErrors: ApiFieldError[] = [],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

function errorMessage(data: unknown): string | undefined {
  if (typeof data !== "object" || data === null) return undefined;
  const body = data as ApiErrorBody;
  if (typeof body.mensagem === "string") return body.mensagem;
  if (typeof body.error === "string") return body.error;
  if (typeof body.message === "string") return body.message;
  if (typeof body.detail === "string") return body.detail;
  if (typeof body.title === "string") return body.title;
  if (typeof (body as { erro?: unknown }).erro === "string") return (body as { erro: string }).erro;
  if (typeof body.msg === "string") return body.msg;
  return undefined;
}

function fieldErrors(data: unknown): ApiFieldError[] {
  if (typeof data !== "object" || data === null) return [];
  const { erros } = data as ApiErrorBody;
  if (!Array.isArray(erros)) return [];
  return erros.flatMap((item): ApiFieldError[] => {
    if (typeof item !== "object" || item === null) return [];
    const { campo, mensagem, path, message } = item as Record<string, unknown>;
    if (typeof campo === "string" && typeof mensagem === "string") return [{ campo, mensagem }];
    if (Array.isArray(path) && typeof message === "string") {
      return [{ campo: path.join("."), mensagem: message }];
    }
    return [];
  });
}

async function request(
  path: string,
  { method = "GET", body, token, cache, signal }: ApiOptions,
): Promise<Response> {
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  try {
    return await fetch(`${API_BASE}${path}`, {
      method,
      cache,
      signal,
      headers: {
        ...(isFormData || body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body:
        body === undefined
          ? undefined
          : isFormData
            ? (body as FormData)
            : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Não foi possível falar com o servidor. Tente novamente.", 0);
  }
}

async function readData(response: Response): Promise<unknown> {
  let responseText: string;
  try {
    responseText = await response.text();
  } catch {
    if (response.ok) {
      throw new ApiError("Não foi possível ler a resposta do servidor.", response.status);
    }
    return null;
  }

  try {
    return JSON.parse(responseText);
  } catch {
    if (response.ok) {
      throw new ApiError("O servidor retornou uma resposta inválida.", response.status);
    }
    const message = responseText.trim();
    return message ? { message } : null;
  }
}

function throwResponseError(
  response: Response,
  data: unknown,
  { auth = true, signal }: ApiOptions,
): never {
  if (response.status === 401 && auth && !signal?.aborted && typeof window !== "undefined") {
    window.dispatchEvent(new Event("deppi:unauthorized"));
  }
  const fields = fieldErrors(data);
  throw new ApiError(
    errorMessage(data) ??
      (fields.length > 0
        ? "Corrija os campos destacados."
        : `Algo deu errado (HTTP ${response.status}).`),
    response.status,
    fields,
  );
}

function checkStatus(response: Response, expectedStatus: number | undefined) {
  if (expectedStatus !== undefined && response.status !== expectedStatus) {
    throw new ApiError(`O servidor retornou um status inesperado (HTTP ${response.status}).`, response.status);
  }
}

export async function api<T>(path: string, options: ApiOptions = {}): Promise<T> {
  const response = await request(path, options);
  if (!response.ok) throwResponseError(response, await readData(response), options);
  checkStatus(response, options.expectedStatus);
  if (response.status === 204) return undefined as T;
  return (await readData(response)) as T;
}

export async function apiStatus(
  path: string,
  options: ApiOptions & { expectedStatus: number },
): Promise<void> {
  const response = await request(path, options);
  if (!response.ok) throwResponseError(response, await readData(response), options);
  checkStatus(response, options.expectedStatus);
}

export async function apiBlob(
  path: string,
  options: Pick<ApiOptions, "token" | "auth" | "cache" | "signal"> = {},
): Promise<Blob> {
  const response = await request(path, options);
  if (!response.ok) throwResponseError(response, await readData(response), options);

  const mediaType = response.headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (response.status !== 200 || mediaType !== "text/csv") {
    throw new ApiError("O servidor retornou um arquivo CSV inválido.", response.status);
  }

  let blob: Blob;
  try {
    blob = await response.blob();
  } catch {
    throw new ApiError("Não foi possível ler o arquivo CSV.", response.status);
  }
  if (blob.size === 0) {
    throw new ApiError("O servidor retornou um arquivo CSV vazio.", response.status);
  }
  return blob;
}
