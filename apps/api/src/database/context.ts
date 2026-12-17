import { AsyncLocalStorage } from "node:async_hooks";
import type { Identity } from "@agenda-pro/contracts";
import type { DbTransaction } from "./db.js";

export interface RequestStore {
  requestId: string;
  ip?: string;
  userAgent?: string;
  identity?: Identity;
  /** Transação aberta pelo interceptor de contexto para o handler atual. */
  tx?: DbTransaction;
  /** Rota exige platform owner: usar contexto de plataforma mesmo com tenant selecionado. */
  usePlatformContext?: boolean;
  /** Sinaliza que o serviço já registrou auditoria detalhada nesta requisição. */
  auditRecorded?: boolean;
}

const storage = new AsyncLocalStorage<RequestStore>();

export function runWithRequestStore<T>(store: RequestStore, fn: () => T): T {
  return storage.run(store, fn);
}

export function getRequestStore(): RequestStore | undefined {
  return storage.getStore();
}

export function requireRequestStore(): RequestStore {
  const store = storage.getStore();
  if (!store) {
    throw new Error("Request context is not available outside an HTTP request");
  }
  return store;
}

export function getCurrentTransaction(): DbTransaction | undefined {
  return storage.getStore()?.tx;
}
