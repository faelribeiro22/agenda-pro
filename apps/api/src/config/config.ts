import { randomBytes } from "node:crypto";

export interface AppConfig {
  nodeEnv: "development" | "test" | "production";
  port: number;
  databaseUrl: string | undefined;
  betterAuthSecret: string;
  betterAuthUrl: string;
  webAppUrl: string;
  adminAppUrl: string;
  trustedOrigins: Array<string>;
  emailFrom: string;
  smtpUrl: string | undefined;
  emailDevLogLinks: boolean;
  throttleTtlMs: number;
  throttleLimit: number;
  authRateLimitTtlMs: number;
  authRateLimitLimit: number;
  logLevel: LogLevel;
}

export type LogLevel = "debug" | "info" | "warn" | "error";

function parseList(value: string | undefined): Array<string> {
  if (!value) {
    return [];
  }
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

function parseBoolean(value: string | undefined, fallback = false): boolean {
  if (value === undefined || value === "") {
    return fallback;
  }
  return ["1", "true", "yes", "on"].includes(value.toLowerCase());
}

function parseIntEnv(name: string, value: string | undefined, fallback: number): number {
  if (value === undefined || value === "") {
    return fallback;
  }
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Invalid integer for ${name}`);
  }
  return parsed;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnvRaw = env.NODE_ENV ?? "development";
  if (!["development", "test", "production"].includes(nodeEnvRaw)) {
    throw new Error(`Invalid NODE_ENV: ${nodeEnvRaw}`);
  }
  const nodeEnv = nodeEnvRaw as AppConfig["nodeEnv"];

  let betterAuthSecret = env.BETTER_AUTH_SECRET ?? "";
  if (betterAuthSecret.length < 32) {
    if (nodeEnv === "production") {
      throw new Error("BETTER_AUTH_SECRET must be set with at least 32 characters in production");
    }
    // Segredo efêmero apenas para dev/test sem .env; sessões expiram ao reiniciar.
    betterAuthSecret = randomBytes(32).toString("hex");
  }

  if (nodeEnv === "production" && !env.DATABASE_URL) {
    throw new Error("DATABASE_URL must be set in production");
  }

  const logLevelRaw = env.LOG_LEVEL ?? "info";
  const logLevels: Array<LogLevel> = ["debug", "info", "warn", "error"];
  if (!logLevels.includes(logLevelRaw as LogLevel)) {
    throw new Error(`Invalid LOG_LEVEL: ${logLevelRaw}`);
  }

  return {
    nodeEnv,
    port: parseIntEnv("PORT", env.PORT, 3000),
    databaseUrl: env.DATABASE_URL || "postgres://localhost/agenda_pro",
    betterAuthSecret,
    betterAuthUrl: env.BETTER_AUTH_URL ?? "http://localhost:3000",
    webAppUrl: env.WEB_APP_URL ?? "http://localhost:5173",
    adminAppUrl: env.ADMIN_APP_URL ?? "http://localhost:5174",
    trustedOrigins: parseList(env.TRUSTED_ORIGINS),
    emailFrom: env.EMAIL_FROM ?? "AgendaPro <no-reply@agendapro.local>",
    smtpUrl: env.SMTP_URL || undefined,
    emailDevLogLinks: parseBoolean(env.EMAIL_DEV_LOG_LINKS, false),
    throttleTtlMs: parseIntEnv("THROTTLE_TTL_MS", env.THROTTLE_TTL_MS, 60_000),
    throttleLimit: parseIntEnv("THROTTLE_LIMIT", env.THROTTLE_LIMIT, 120),
    authRateLimitTtlMs: parseIntEnv("AUTH_RATE_LIMIT_TTL_MS", env.AUTH_RATE_LIMIT_TTL_MS, 60_000),
    authRateLimitLimit: parseIntEnv("AUTH_RATE_LIMIT_LIMIT", env.AUTH_RATE_LIMIT_LIMIT, 20),
    logLevel: logLevelRaw as LogLevel,
  };
}

export const APP_CONFIG = Symbol("APP_CONFIG");
