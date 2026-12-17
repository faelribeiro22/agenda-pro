import { Catch, HttpException, HttpStatus } from "@nestjs/common";
import type { ArgumentsHost, ExceptionFilter } from "@nestjs/common";
import type { ErrorEnvelope } from "@agenda-pro/contracts";
import type { Response } from "express";
import { getRequestStore } from "../database/context.js";
import { AppException } from "./errors.js";
import type { AppErrorCode } from "./errors.js";
import type { AppLogger } from "./logger.js";

function codeForStatus(status: number): AppErrorCode {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return "BAD_REQUEST";
    case HttpStatus.UNAUTHORIZED:
      return "UNAUTHORIZED";
    case HttpStatus.FORBIDDEN:
      return "FORBIDDEN";
    case HttpStatus.NOT_FOUND:
      return "NOT_FOUND";
    case HttpStatus.CONFLICT:
      return "CONFLICT";
    case HttpStatus.TOO_MANY_REQUESTS:
      return "RATE_LIMITED";
    default:
      return "INTERNAL_ERROR";
  }
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly logger: AppLogger) {}

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    if (response.headersSent) {
      return;
    }

    const requestId = getRequestStore()?.requestId ?? "unknown";
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: AppErrorCode = "INTERNAL_ERROR";
    let message = "Erro interno do servidor";
    let details: unknown;

    if (exception instanceof AppException) {
      status = exception.status;
      code = exception.code;
      message = exception.message;
      details = exception.details;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      code = codeForStatus(status);
      const payload = exception.getResponse();
      if (typeof payload === "string") {
        message = payload;
      } else if (payload && typeof payload === "object") {
        const candidate = payload as { message?: unknown; error?: unknown };
        if (Array.isArray(candidate.message)) {
          message = "Dados inválidos";
          details = candidate.message.map(String);
        } else if (typeof candidate.message === "string") {
          message = candidate.message;
        } else {
          message = exception.message;
        }
      }
    } else {
      // Nunca expor stack/detalhes internos na resposta. O erro completo fica no log.
      const error = exception instanceof Error ? exception : new Error(String(exception));
      this.logger.error("unhandled_exception", {
        name: error.name,
        message: error.message,
        stack: error.stack,
      });
    }

    if (status >= 500 && exception instanceof HttpException) {
      this.logger.error("http_server_error", { status, message });
    }

    const envelope: ErrorEnvelope = {
      error: {
        code,
        message: code === "INTERNAL_ERROR" ? "Erro interno do servidor" : message,
        requestId,
        ...(details !== undefined ? { details } : {}),
      },
    };

    response.status(status).json(envelope);
  }
}
