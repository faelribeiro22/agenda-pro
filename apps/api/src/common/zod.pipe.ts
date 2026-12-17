import type { PipeTransform } from "@nestjs/common";
import type { ZodError, ZodType } from "zod";
import { AppException } from "./errors.js";

export interface ValidationIssue {
  path: string;
  message: string;
  code: string;
}

export function formatZodIssues(error: ZodError): Array<ValidationIssue> {
  return error.issues.map((issue) => ({
    path: issue.path.join("."),
    message: issue.message,
    code: issue.code,
  }));
}

export class ZodValidationPipe<T extends ZodType> implements PipeTransform<unknown, T["_output"]> {
  constructor(private readonly schema: T) {}

  transform(value: unknown): T["_output"] {
    const result = this.schema.safeParse(value);
    if (!result.success) {
      throw new AppException(
        400,
        "VALIDATION_ERROR",
        "Dados inválidos",
        formatZodIssues(result.error),
      );
    }
    return result.data;
  }
}
