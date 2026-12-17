import express from "express";
import type { Express } from "express";
import { NestFactory } from "@nestjs/core";
import type { INestApplication } from "@nestjs/common";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { toNodeHandler } from "better-auth/node";
import { AppModule } from "./module.js";
import { APP_CONFIG } from "./config/config.js";
import type { AppConfig } from "./config/config.js";
import { AuthService } from "./auth/auth.service.js";
import { AppLogger } from "./common/logger.js";
import {
  createRateLimitMiddleware,
  createRequestContextMiddleware,
} from "./common/http-middleware.js";

export interface ApiBootstrapOptions {
  enableSwagger?: boolean;
}

/**
 * Configura CORS, contexto de requisição, rate limit, handler Better Auth,
 * parsers JSON/urlencoded e documentação OpenAPI. O body parser do Nest fica
 * desabilitado para que `/api/auth/*` receba o corpo cru antes do express.json.
 */
export function configureApiApplication(
  app: INestApplication,
  options: ApiBootstrapOptions = {},
): void {
  const config = app.get<AppConfig>(APP_CONFIG);
  const logger = app.get(AppLogger);
  const authService = app.get(AuthService);
  const expressApp = app.getHttpAdapter().getInstance() as Express;
  expressApp.disable("x-powered-by");

  app.enableCors({
    origin: Array.from(new Set([config.webAppUrl, config.adminAppUrl, ...config.trustedOrigins])),
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Tenant-Id",
      "X-Tenant-Slug",
      "X-Request-Id",
    ],
    exposedHeaders: ["X-Request-Id", "RateLimit-Limit", "RateLimit-Remaining", "RateLimit-Reset"],
  });

  expressApp.use(createRequestContextMiddleware(logger));
  expressApp.use(
    "/api/auth",
    createRateLimitMiddleware({
      scope: "auth",
      windowMs: config.authRateLimitTtlMs,
      limit: config.authRateLimitLimit,
      logger,
    }),
  );
  expressApp.all("/api/auth/*splat", toNodeHandler(authService.auth));
  expressApp.use(express.json({ limit: "1mb" }));
  expressApp.use(express.urlencoded({ extended: false, limit: "1mb" }));

  if (options.enableSwagger !== false) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle("AgendaPro API")
      .setDescription(
        "API multi-tenant do AgendaPro. Autenticação via cookies de sessão do Better Auth. " +
          "Tenant selecionado por vínculo de sessão; headers X-Tenant-Id/X-Tenant-Slug são apenas hints validados contra memberships ativos.",
      )
      .setVersion("0.1.0")
      .addCookieAuth("agenda-pro.session_token")
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup("docs", app, document);
  }
}

export async function createApiApplication(
  options: ApiBootstrapOptions = {},
): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule, { bodyParser: false, logger: false });
  app.enableShutdownHooks();
  configureApiApplication(app, options);
  return app;
}
