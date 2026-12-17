import { randomUUID } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import type { ErrorEnvelope } from "@agenda-pro/contracts";
import { runWithRequestStore } from "../database/context.js";
import type { RequestStore } from "../database/context.js";
import type { AppLogger } from "./logger.js";

const REQUEST_ID_HEADER = "x-request-id";

export function createRequestContextMiddleware(logger: AppLogger) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const incoming = req.header(REQUEST_ID_HEADER);
    const requestId = incoming && incoming.length <= 100 ? incoming : randomUUID();
    res.setHeader(REQUEST_ID_HEADER, requestId);

    const store: RequestStore = {
      requestId,
      ip: req.ip ?? req.socket.remoteAddress ?? undefined,
      userAgent: req.header("user-agent")?.slice(0, 500),
    };
    const startedAt = Date.now();
    res.on("finish", () => {
      logger.info("http_request", {
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs: Date.now() - startedAt,
        tenantId: store.identity?.tenant?.id,
        userId: store.identity?.user.id,
      });
    });

    runWithRequestStore(store, () => next());
  };
}

export interface RateLimitOptions {
  windowMs: number;
  limit: number;
  logger: AppLogger;
  scope: string;
}

interface Bucket {
  count: number;
  resetAt: number;
}

/**
 * Rate limit em memória por IP. Suficiente para uma instância; em deployment
 * multi-instância deve ser substituído por store compartilhado (Redis), conforme
 * documentado no ADR de infraestrutura.
 */
export function createRateLimitMiddleware(options: RateLimitOptions) {
  const buckets = new Map<string, Bucket>();
  let lastCleanup = Date.now();

  return (req: Request, res: Response, next: NextFunction): void => {
    const now = Date.now();
    if (now - lastCleanup > options.windowMs) {
      for (const [key, bucket] of buckets) {
        if (bucket.resetAt <= now) {
          buckets.delete(key);
        }
      }
      lastCleanup = now;
    }

    const key = `${options.scope}:${req.ip ?? "unknown"}`;
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + options.windowMs };
      buckets.set(key, bucket);
    }
    bucket.count += 1;

    const remaining = Math.max(0, options.limit - bucket.count);
    res.setHeader("RateLimit-Limit", String(options.limit));
    res.setHeader("RateLimit-Remaining", String(remaining));
    res.setHeader("RateLimit-Reset", String(Math.ceil((bucket.resetAt - now) / 1000)));

    if (bucket.count > options.limit) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader("Retry-After", String(retryAfter));
      options.logger.warn("rate_limit_exceeded", { scope: options.scope, ip: req.ip });
      const envelope: ErrorEnvelope = {
        error: {
          code: "RATE_LIMITED",
          message: "Muitas tentativas. Tente novamente em instantes.",
          requestId: res.getHeader(REQUEST_ID_HEADER)?.toString() ?? "unknown",
        },
      };
      res.status(429).json(envelope);
      return;
    }

    next();
  };
}
