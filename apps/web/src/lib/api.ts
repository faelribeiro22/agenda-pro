import type { PermissionKey } from "@agenda-pro/contracts";
import type { ReactNode } from "react";

export type JsonPrimitive = string | number | boolean | null;
export type JsonValue = JsonPrimitive | Array<JsonValue> | { [key: string]: JsonValue };

export const API_BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");
const TENANT_STORAGE_KEY = "agenda-pro.tenant-id";

function readStoredTenant(): string | null {
  try {
    return window.localStorage.getItem(TENANT_STORAGE_KEY);
  } catch {
    return null;
  }
}

let activeTenantId: string | null = readStoredTenant();

export function setActiveTenantId(tenantId: string | null): void {
  activeTenantId = tenantId;
  try {
    if (tenantId) {
      window.localStorage.setItem(TENANT_STORAGE_KEY, tenantId);
    } else {
      window.localStorage.removeItem(TENANT_STORAGE_KEY);
    }
  } catch {
    // Armazenamento indisponível (ex.: navegação privada): mantém apenas em memória.
  }
}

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
  headers?: Record<string, string>;
  skipTenant?: boolean;
}

function isJsonValue(value: unknown): value is JsonValue {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return true;
  }
  if (Array.isArray(value)) {
    return value.every((item: unknown) => isJsonValue(item));
  }
  if (typeof value === "object") {
    return Object.values(value).every((item: unknown) => isJsonValue(item));
  }
  return false;
}

function isJsonObject(value: JsonValue | null | undefined): value is { [key: string]: JsonValue } {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(record: { [key: string]: JsonValue }, key: string): string | undefined {
  const value = record[key];
  return typeof value === "string" ? value : undefined;
}

function parseJsonPayload(text: string): JsonValue | null {
  try {
    const parsed: unknown = JSON.parse(text);
    return isJsonValue(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

interface ParsedErrorDetails {
  code?: string;
  message?: string;
  requestId?: string;
  details?: JsonValue;
}

interface ParsedErrorEnvelope extends ParsedErrorDetails {
  error?: ParsedErrorDetails;
}

function parseErrorEnvelope(payload: JsonValue | null): ParsedErrorEnvelope {
  if (!isJsonObject(payload)) {
    return {};
  }
  const result: ParsedErrorEnvelope = {};
  const nested = payload.error;
  if (isJsonObject(nested)) {
    result.error = {
      code: readString(nested, "code"),
      message: readString(nested, "message"),
      requestId: readString(nested, "requestId"),
      details: nested.details,
    };
  }
  result.code = readString(payload, "code");
  result.message = readString(payload, "message");
  return result;
}

function isPayloadOf<T>(_value: JsonValue | null): _value is JsonValue | null & T {
  return true;
}

export async function apiFetch<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set("Accept", "application/json");
  if (options.body !== undefined) {
    headers.set("Content-Type", "application/json");
  }
  if (activeTenantId && !options.skipTenant) {
    headers.set("X-Tenant-Id", activeTenantId);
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

  const text = await response.text();
  const payload = text ? parseJsonPayload(text) : null;

  if (!response.ok) {
    const envelope = parseErrorEnvelope(payload);
    const nested = envelope.error;
    const code = nested?.code ?? envelope.code ?? `HTTP_${response.status}`;
    const message =
      nested?.message ?? envelope.message ?? "Não foi possível concluir a operação.";
    const requestId = nested?.requestId ?? response.headers.get("x-request-id") ?? undefined;
    throw new ApiError(response.status, code, message, requestId, nested?.details);
  }

  if (!isPayloadOf<T>(payload)) {
    throw new ApiError(response.status, "INVALID_RESPONSE", "Resposta inválida da API.");
  }
  return payload;
}

export type { PermissionKey, ReactNode };
