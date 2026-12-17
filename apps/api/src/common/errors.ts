export type AppErrorCode =
  | "BAD_REQUEST"
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "INVALID_INVITATION"
  | "TENANT_REQUIRED"
  | "TENANT_UNAVAILABLE"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR";

export class AppException extends Error {
  constructor(
    readonly status: number,
    readonly code: AppErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppException";
  }
}

export const badRequest = (code: AppErrorCode, message: string, details?: unknown) =>
  new AppException(400, code, message, details);

export const unauthorized = (message = "Autenticação necessária") =>
  new AppException(401, "UNAUTHORIZED", message);

export const forbidden = (message = "Acesso negado") => new AppException(403, "FORBIDDEN", message);

export const notFound = (message = "Recurso não encontrado") =>
  new AppException(404, "NOT_FOUND", message);

export const conflict = (message: string) => new AppException(409, "CONFLICT", message);
