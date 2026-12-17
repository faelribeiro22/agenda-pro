export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) {
    return "—";
  }
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    return "—";
  }
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

export function tenantStatusLabel(status: string): string {
  switch (status) {
    case "active":
      return "Ativo";
    case "suspended":
      return "Suspenso";
    case "deleted":
      return "Excluído";
    default:
      return status;
  }
}

export function errorMessage(
  error: unknown,
  fallback = "Não foi possível concluir a operação.",
): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}
