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

export type MemberStatus = "invited" | "active" | "inactive" | "deleted";

export const MEMBER_STATUS_LABEL = {
  invited: "Convidado",
  active: "Ativo",
  inactive: "Inativo",
  deleted: "Excluído",
} satisfies Record<MemberStatus, string>;

export function memberStatusLabel(status: string): string {
  return isMemberStatus(status) ? MEMBER_STATUS_LABEL[status] : status;
}

function isMemberStatus(value: string): value is MemberStatus {
  return Object.hasOwn(MEMBER_STATUS_LABEL, value);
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
