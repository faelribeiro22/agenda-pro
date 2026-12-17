import { applyDecorators } from "@nestjs/common";
import { ApiBody, ApiQuery } from "@nestjs/swagger";
import type { SchemaObject } from "@nestjs/swagger";
import { z } from "zod";
import type { ZodType } from "zod";

export function ApiZodBody(schema: ZodType): MethodDecorator {
  const json = z.toJSONSchema(schema, { unrepresentable: "any" }) as Record<string, unknown>;
  delete json.$schema;
  return ApiBody({ schema: json as SchemaObject });
}

export function ApiPaginationQuery(): MethodDecorator {
  return applyDecorators(
    ApiQuery({ name: "page", required: false, schema: { type: "integer", minimum: 1 } }),
    ApiQuery({
      name: "pageSize",
      required: false,
      schema: { type: "integer", minimum: 1, maximum: 100 },
    }),
    ApiQuery({ name: "q", required: false, schema: { type: "string" } }),
    ApiQuery({ name: "status", required: false, schema: { type: "string" } }),
    ApiQuery({ name: "sort", required: false, schema: { type: "string" } }),
    ApiQuery({ name: "order", required: false, schema: { type: "string", enum: ["asc", "desc"] } }),
  );
}
