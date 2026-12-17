import type { Paginated } from "@agenda-pro/contracts";
import { z } from "zod";

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(100).optional(),
  status: z.string().trim().max(40).optional(),
  sort: z.string().trim().max(40).optional(),
  order: z.enum(["asc", "desc"]).default("desc"),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export function paginate<T>(
  items: Array<T>,
  page: number,
  pageSize: number,
  total: number,
): Paginated<T> {
  return {
    items,
    page,
    pageSize,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
  };
}

export function offsetFor(page: number, pageSize: number): number {
  return (page - 1) * pageSize;
}

/** Resolve a coluna de ordenação contra um mapa fechado (sem interpolar entrada do cliente). */
export function resolveSortColumn<T>(
  requested: string | undefined,
  allowed: Record<string, T>,
  fallback: T,
): T {
  if (!requested) {
    return fallback;
  }
  return allowed[requested] ?? fallback;
}
