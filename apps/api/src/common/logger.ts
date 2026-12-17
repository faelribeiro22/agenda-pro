import { Inject, Injectable } from "@nestjs/common";
import type { LogLevel } from "../config/config.js";
import { APP_CONFIG } from "../config/config.js";
import type { AppConfig } from "../config/config.js";
import { getRequestStore } from "../database/context.js";

const REDACTED_KEYS = new Set([
  "password",
  "token",
  "secret",
  "authorization",
  "cookie",
  "set-cookie",
  "databaseurl",
  "smtpurl",
  "betterauthsecret",
]);

function redact(value: unknown, depth = 0): unknown {
  if (depth > 4) {
    return "[truncated]";
  }
  if (Array.isArray(value)) {
    return value.map((item) => redact(item, depth + 1));
  }
  if (value && typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (REDACTED_KEYS.has(key.toLowerCase())) {
        result[key] = "[redacted]";
      } else {
        result[key] = redact(entry, depth + 1);
      }
    }
    return result;
  }
  return value;
}

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

/**
 * Logger JSON estruturado. Campos padrão: level, time, service, msg, requestId,
 * tenantId e userId (quando houver contexto de requisição). Nunca usa console e
 * redige chaves sensíveis.
 */
@Injectable()
export class AppLogger {
  constructor(@Inject(APP_CONFIG) private readonly config: AppConfig) {}

  debug(message: string, meta?: Record<string, unknown>) {
    this.write("debug", message, meta);
  }

  info(message: string, meta?: Record<string, unknown>) {
    this.write("info", message, meta);
  }

  warn(message: string, meta?: Record<string, unknown>) {
    this.write("warn", message, meta);
  }

  error(message: string, meta?: Record<string, unknown>) {
    this.write("error", message, meta);
  }

  private write(level: LogLevel, message: string, meta?: Record<string, unknown>) {
    if (this.config.nodeEnv === "test" && level !== "error") {
      return;
    }
    if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[this.config.logLevel]) {
      return;
    }

    const store = getRequestStore();
    const entry: Record<string, unknown> = {
      level,
      time: new Date().toISOString(),
      service: "api",
      msg: message,
    };
    if (store?.requestId) {
      entry.requestId = store.requestId;
    }
    if (store?.identity?.tenant?.id) {
      entry.tenantId = store.identity.tenant.id;
    }
    if (store?.identity?.user.id) {
      entry.userId = store.identity.user.id;
    }
    if (meta) {
      entry.meta = redact(meta);
    }

    const line = JSON.stringify(entry);
    if (level === "error") {
      process.stderr.write(`${line}\n`);
    } else {
      process.stdout.write(`${line}\n`);
    }
  }
}
