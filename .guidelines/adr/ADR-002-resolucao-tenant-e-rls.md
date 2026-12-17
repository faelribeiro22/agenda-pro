# ADR-002: Resolução de tenant, RBAC e isolamento com RLS

- **Status:** Aceita
- **Data:** 2026-12-16
- **Responsáveis:** AgendaPro

## Contexto

A Fase 0 exige uma fundação multi-tenant segura: o mesmo usuário pode ter
vínculos ativos em mais de um tenant, o proprietário da plataforma administra
todos os tenants, e nenhuma requisição pode ler ou gravar dados de outro
tenant, mesmo conhecendo IDs válidos. A autenticação é responsabilidade do
Better Auth; autorização e isolamento devem ser garantidos no servidor, com
defesa em profundidade no PostgreSQL via Row Level Security (RLS).

## Decisão

### 1. Resolução de tenant baseada em sessão

- A sessão é a fonte de identidade. O cliente nunca informa o tenant como
  autoridade: os headers opcionais `X-Tenant-Id` e `X-Tenant-Slug` são apenas
  dicas (hints), validadas contra vínculos `active` do usuário em tenants
  `active`.
- Com exatamente um vínculo ativo e nenhuma dica, o tenant é selecionado
  automaticamente.
- Com múltiplos vínculos ativos e nenhuma dica, o tenant resolvido é `null`:
  rotas que exigem tenant respondem `TENANT_REQUIRED` e a UI chama
  `GET /api/v1/me/tenants` para oferecer escolha.
- Dica apontando para tenant sem vínculo ativo, suspenso ou excluído retorna
  `403 TENANT_UNAVAILABLE` (sem revelar se o ID existe). Não há fallback
  silencioso para outro tenant.
- Rotas administrativas de plataforma (`@RequirePlatformOwner`) exigem que o
  usuário conste em `platform_owners`; roles de tenant nunca concedem acesso de
  plataforma.

### 2. Contexto transacional e RLS

- Cada requisição autenticada abre uma transação Drizzle e define o contexto
  com `set_config(chave, valor, true)` (escopo local da transação):
  - requisitos de tenant: `app.tenant_id` e `app.user_id`;
  - platform owner em rota administrativa: `app.is_platform = on` e
    `app.user_id`;
  - busca pública de convite por token: `app.invitation_token_hash` (hash
    SHA-256), sem leitura ampla de convites.
- As funções SQL `app_current_tenant_id()`, `app_current_user_id()`,
  `app_is_platform()` e `app_invitation_token_hash()` leem esses settings.
- Tabelas tenant-scoped (`tenants` em modo leitura por vínculo,
  `tenant_settings`, `tenant_roles`, `role_permissions`,
  `tenant_memberships`, `membership_roles`, `tenant_invitations`,
  `audit_logs`) têm `ENABLE` + `FORCE ROW LEVEL SECURITY` e políticas
  explícitas de leitura/escrita. `tenant_memberships` permite leitura dos
  próprios vínculos (`user_id = app_current_user_id()`) para resolver tenants.
- `audit_logs` tem leitura/insert restritos ao tenant do contexto; o platform
  owner enxerga tudo via `app_is_platform()`.
- Tabelas de catálogo (`permissions`, `levels`, `class_types`) são legíveis em
  qualquer contexto autenticado e graváveis apenas em contexto de plataforma.
- `platform_owners` só é legível para o próprio usuário ou para contexto de
  plataforma, e gravável apenas em contexto de plataforma.
- Tabelas do Better Auth (`user`, `session`, `account`, `verification`)
  permanecem globais, sem RLS, pois o fluxo de autenticação ocorre antes da
  resolução de tenant.
- Produção e testes de RLS devem usar uma role de aplicação PostgreSQL com
  `NOSUPERUSER NOBYPASSRLS` e apenas os privilégios necessários. O superusuário
  local ignora RLS e não é usado para validar isolamento.

### 3. RBAC por permissões

- O catálogo estável de permissões fica em `@agenda-pro/contracts` e é
  espelhado na tabela `permissions` (seeds idempotentes).
- Roles pertencem ao tenant; roles de sistema (`admin`, `manager`,
  `secretary`, `member`) são criadas na criação do tenant. `admin` é
  protegida: sempre possui todas as permissões e não pode ser removida.
- A autorização é default-deny: toda rota exige `@Public()`, ou sessão válida
  com `@RequireTenant()`/`@RequirePermission(...)`/`@RequirePlatformOwner()`.
- Permissões efetivas são cacheadas em memória por `tenantId:membershipId` com
  TTL curto (15s) e invalidação explícita em mutações de RBAC, membros e
  convites. `tenant_settings.rbac_version` é incrementado para observabilidade.
- Desativação/exclusão de membro e suspensão/exclusão de tenant revogam
  sessões relevantes; `cookieCache` do Better Auth fica desabilitado para que a
  revogação tenha efeito imediato.

### 4. Convites e ciclo de vida

- Tokens de convite têm 32 bytes aleatórios (base64url); apenas o hash SHA-256
  é persistido. São de uso único, expiram em 7 dias e um novo envio revoga o
  anterior.
- Aceite é público com rate limit; cria usuário via adaptador interno do Better
  Auth com `emailVerified: true` ou vincula usuário existente sem alterar sua
  senha. As regras de último administrador e de role em uso são validadas no
  servidor.

## Alternativas consideradas

| Alternativa                                                        | Benefícios                                        | Custos e riscos                                                                                       |
| ------------------------------------------------------------------ | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Tenant obrigatório por path/slug em toda URL                       | Explícito e simples de cachear                    | URLs mudam por tenant; autenticação e seleção ficam acopladas ao roteamento; risco de confiar no path |
| Header de tenant tratado como autoridade                           | Implementação mínima                              | Vulnerável a troca de ID (IDOR); rejeitada                                                            |
| Apenas filtros na aplicação                                        | Menos infraestrutura de banco                     | Um erro de query vaza dados entre tenants; defesa única                                               |
| RLS com `SET` de sessão no pool                                    | Menos overhead de `set_config`                    | Settings vazam entre requisições que reutilizam conexão; rejeitada                                    |
| RLS com `set_config(..., true)` em transação + filtro na aplicação | Isolamento por transação e defesa em profundidade | Exige abrir transação por requisição e role sem BYPASSRLS                                             |

## Consequências

### Positivas

- Testes de integração validam que a role de aplicação não enxerga nem grava
  dados de outro tenant, inclusive com IDs conhecidos.
- O contexto transacional não vaza para a próxima requisição na mesma conexão
  do pool.
- Autorização centralizada no `AccessGuard` e refletida nas UIs apenas para
  conveniência.

### Custos, riscos e mitigação

- Toda rota autenticada abre uma transação; consultas dentro do handler devem
  usar a transação do contexto (`TenantContextService.getTransaction()`),
  evitando `Promise.all` no mesmo client.
- `set_config` é transacional: serviços que precisam de contexto fora de uma
  requisição HTTP usam os runners explícitos (`runWithTenant`, `runAsPlatform`,
  `runWithUser`, `runWithInvitationToken`).
- Roles PostgreSQL precisam ser provisionadas sem `SUPERUSER`/`BYPASSRLS`; o
  `.env.example` documenta a URL de conexão sem credenciais reais.
- Rollback de migração é manual por script idempotente revisado
  (`db:rollback -- --steps N --yes`), removendo também os registros aplicados
  em `drizzle.__drizzle_migrations`.

## Segurança e tenancy

- Toda autorização é validada na API; frontends apenas escondem/desabilitam
  ações conforme `/api/v1/me`.
- Nenhum cadastro público é exposto: contas nascem por bootstrap protegido do
  platform owner ou por convite de tenant.
- Segredos e credenciais não são versionados; cada app possui `.env.example`
  sem valores.
- Ações relevantes gravam auditoria com ator, tenant, request ID, IP e user
  agent.

## Migração e reversão

- Migrações Drizzle versionadas: `0001_safe_skaar` (schema base com backfill de
  slug), `0002_rls_tenant_isolation` (funções e políticas RLS).
- Down SQL correspondente em `apps/api/drizzle/rollback/*.down.sql`; o script
  `db:rollback` remove as migrações aplicadas em ordem reversa. Em produção, o
  rollback deve ser revisado e testado em branch/backup antes de executar.

## Referências

- `.guidelines/context/project-context.md`
- `.guidelines/rules/architecture-rules.md.template`
- `.guidelines/adr/ADR-001-drizzle-orm.md`
- `apps/api/src/auth/access.guard.ts`
- `apps/api/src/database/tenant-context.ts`
- `apps/api/src/database/schema.ts`
