import { isRecord, isString, type PayloadGuard } from "./guards";

export const API_BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly requestId?: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

interface ApiRequestOptions {
  method?: string;
  body?: unknown;
}

interface ErrorDetailFields {
  code?: string;
  message?: string;
  requestId?: string;
  details?: unknown;
}

function parseJson(text: string): unknown {
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function parseErrorFields(payload: unknown): ErrorDetailFields {
  if (!isRecord(payload)) {
    return {};
  }
  const error = payload.error;
  if (!isRecord(error)) {
    return {};
  }
  const fields: ErrorDetailFields = { details: error.details };
  if (isString(error.code)) {
    fields.code = error.code;
  }
  if (isString(error.message)) {
    fields.message = error.message;
  }
  if (isString(error.requestId)) {
    fields.requestId = error.requestId;
  }
  return fields;
}

export async function apiFetch(path: string, options?: ApiRequestOptions): Promise<void>;
export async function apiFetch<T>(
  path: string,
  options: ApiRequestOptions,
  guard: PayloadGuard<T>,
): Promise<T>;
export async function apiFetch<T>(
  path: string,
  options: ApiRequestOptions = {},
  guard?: PayloadGuard<T>,
): Promise<T | void> {
  const headers = new Headers({ Accept: "application/json" });
  if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? "GET",
      headers,
      credentials: "include",
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Não foi possível conectar à API. Tente novamente.");
  }

  const payload = parseJson(await response.text());

  if (!response.ok) {
    const error = parseErrorFields(payload);
    const code = error.code ?? `HTTP_${response.status}`;
    const message = error.message ?? "Não foi possível concluir a operação.";
    const requestId = error.requestId ?? response.headers.get("x-request-id") ?? undefined;
    throw new ApiError(response.status, code, message, requestId, error.details);
  }

  if (!guard) {
    return;
  }
  if (!guard(payload)) {
    throw new ApiError(
      response.status,
      "INVALID_RESPONSE",
      "A API retornou uma resposta em formato inesperado.",
    );
  }
  return payload;
}
