import type { Paginated } from "@agenda-pro/contracts";

export type PayloadGuard<T> = (value: unknown) => value is T;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isString(value: unknown): value is string {
  return typeof value === "string";
}

export function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === "string";
}

export function isBoolean(value: unknown): value is boolean {
  return typeof value === "boolean";
}

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function isArrayOf<T>(guard: PayloadGuard<T>): PayloadGuard<Array<T>> {
  return (value): value is Array<T> =>
    Array.isArray(value) && value.every((item: unknown) => guard(item));
}

export function isPaginated<T>(itemGuard: PayloadGuard<T>): PayloadGuard<Paginated<T>> {
  const isItems = isArrayOf(itemGuard);
  return (value): value is Paginated<T> => {
    if (!isRecord(value)) {
      return false;
    }
    return (
      isItems(value.items) &&
      isFiniteNumber(value.page) &&
      isFiniteNumber(value.pageSize) &&
      isFiniteNumber(value.total) &&
      isFiniteNumber(value.totalPages)
    );
  };
}
