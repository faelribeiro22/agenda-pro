/**
 * Catálogo estável de permissões do produto.
 *
 * A autorização efetiva acontece sempre na API; estes identificadores são a
 * fonte única para roles, seeds, contratos e interface. Nunca renomeie uma
 * chave existente: crie uma nova e migre os dados.
 */
export const PERMISSIONS = [
  {
    key: "users.read",
    group: "Usuários",
    description: "Visualizar usuários e convites do tenant",
  },
  {
    key: "users.manage",
    group: "Usuários",
    description: "Convidar, ativar, desativar e remover usuários do tenant",
  },
  {
    key: "roles.read",
    group: "Permissões",
    description: "Visualizar roles e permissões do tenant",
  },
  {
    key: "roles.manage",
    group: "Permissões",
    description: "Criar, editar e remover roles e atribuir permissões",
  },
  {
    key: "settings.read",
    group: "Configurações",
    description: "Visualizar configurações do tenant",
  },
  {
    key: "settings.update",
    group: "Configurações",
    description: "Alterar configurações do tenant",
  },
  {
    key: "audit.read",
    group: "Auditoria",
    description: "Visualizar registros de auditoria do tenant",
  },
  {
    key: "teachers.read",
    group: "Professores",
    description: "Visualizar professores",
  },
  {
    key: "teachers.update",
    group: "Professores",
    description: "Criar e atualizar professores",
  },
  {
    key: "agenda.read.self",
    group: "Agenda",
    description: "Visualizar a própria agenda",
  },
  {
    key: "agenda.read.any",
    group: "Agenda",
    description: "Visualizar a agenda de qualquer professor",
  },
  {
    key: "agenda.manage.self",
    group: "Agenda",
    description: "Gerenciar a própria agenda",
  },
  {
    key: "agenda.manage.any",
    group: "Agenda",
    description: "Gerenciar a agenda de qualquer professor",
  },
  {
    key: "reports.read",
    group: "Relatórios",
    description: "Visualizar relatórios e indicadores",
  },
] as const;

export type PermissionKey = (typeof PERMISSIONS)[number]["key"];

export type PermissionDefinition = (typeof PERMISSIONS)[number];

export const PERMISSION_KEYS = PERMISSIONS.map((permission) => permission.key) as [
  PermissionKey,
  ...Array<PermissionKey>,
];

const permissionKeySet = new Set<string>(PERMISSION_KEYS);

export function isPermissionKey(value: string): value is PermissionKey {
  return permissionKeySet.has(value);
}

export const ALL_PERMISSIONS: ReadonlyArray<PermissionKey> = PERMISSION_KEYS;

export interface SystemRoleTemplate {
  key: string;
  name: string;
  description: string;
  permissions: ReadonlyArray<PermissionKey>;
}

/**
 * Templates de roles criados automaticamente em todo tenant novo.
 * `admin` é um role de sistema protegido: sempre possui todas as permissões e
 * não pode ser removido enquanto houver administradores no tenant.
 */
export const SYSTEM_ROLES: ReadonlyArray<SystemRoleTemplate> = [
  {
    key: "admin",
    name: "Administrador",
    description: "Administra usuários, permissões e configurações do tenant.",
    permissions: ALL_PERMISSIONS,
  },
  {
    key: "manager",
    name: "Gestor",
    description: "Gerencia professores, agendas e relatórios.",
    permissions: [
      "users.read",
      "roles.read",
      "settings.read",
      "audit.read",
      "teachers.read",
      "teachers.update",
      "agenda.read.self",
      "agenda.read.any",
      "agenda.manage.self",
      "agenda.manage.any",
      "reports.read",
    ],
  },
  {
    key: "secretary",
    name: "Secretária",
    description: "Apoia a operação de agenda e cadastro de professores.",
    permissions: [
      "users.read",
      "teachers.read",
      "teachers.update",
      "agenda.read.any",
      "agenda.manage.any",
      "reports.read",
    ],
  },
  {
    key: "member",
    name: "Membro",
    description: "Acessa as próprias informações e a própria agenda.",
    permissions: ["teachers.read", "agenda.read.self", "agenda.manage.self"],
  },
];
