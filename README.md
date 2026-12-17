# AgendaPro

Monorepo (pnpm + Vite+ `vp`) de um SaaS multi-tenant de gestão de agendas.

## Aplicações

| App            | Stack                             | Porta (dev) | Descrição                                                |
| -------------- | --------------------------------- | ----------- | -------------------------------------------------------- |
| `apps/api`     | NestJS + Drizzle ORM (PostgreSQL) | 3000        | Fronteira de regras de negócio, identidade e autorização |
| `apps/admin`   | React + Vite                      | 5174        | Painel privado do platform owner                         |
| `apps/web`     | React + Vite                      | 5173        | Aplicação dos usuários dos tenants                       |
| `apps/landing` | TanStack Start (SSR)              | 3001        | Site público                                             |

| Pacote               | Descrição                                        |
| -------------------- | ------------------------------------------------ |
| `packages/contracts` | Tipos compartilhados (ex.: `TenantId`)           |
| `packages/utils`     | Utilitários compartilhados (`@agenda-pro/utils`) |

## Setup

```bash
vp install
```

## Comandos

```bash
# Tudo: formatação/lint/tipos + testes + builds de todos os pacotes
vp run ready

# Desenvolvimento: todas as apps em paralelo (api, landing, web, admin)
vp run dev

# Por app, por exemplo:
vp run @agenda-pro/web#dev
vp run @agenda-pro/admin#build
vp run @agenda-pro/api#dev
```

Individualmente, dentro de `apps/<app>` (ou via `vp run <app>#<script>`):

- `dev` — servidor de desenvolvimento
- `build` — build de produção
- `test` — testes unitários (Vitest)

## API: banco de dados, RLS e scripts

Copie os arquivos `.env.example` de cada app (`apps/api`, `apps/web`,
`apps/admin`, `apps/landing`) para `.env` e preencha apenas localmente. Nenhum
segredo deve ser versionado.

A API sobe sem banco (não conecta na inicialização); a conexão Drizzle é criada
sob demanda. Use uma role PostgreSQL de aplicação sem privilégios de
superusuário nem `BYPASSRLS` — o isolamento multi-tenant depende de RLS forçada.
`GET /health` responde `{ "status": "ok", "service": "api" }` sem depender do banco.

```bash
vp run @agenda-pro/api#db:generate   # gera SQL a partir de src/database/schema.ts
vp run @agenda-pro/api#db:migrate    # aplica migrações versionadas no DATABASE_URL
vp run @agenda-pro/api#db:seed       # catálogo de permissões, níveis e classes (idempotente)
vp run @agenda-pro/api#bootstrap:owner # cria/promove o platform owner via variáveis BOOTSTRAP_OWNER_*
vp run @agenda-pro/api#db:rollback -- --steps 1          # simula reversão (dry-run)
vp run @agenda-pro/api#db:rollback -- --steps 1 --yes    # executa down SQL versionado
```

- Migrações iniciais: `0000` base, `0001` tenancy/RBAC/invites/audit e `0002`
  funções/políticas RLS. Down SQL em `apps/api/drizzle/rollback/*.down.sql`.
- `db:seed` pode ser executado repetidamente sem duplicar dados.
- O bootstrap do platform owner nunca grava credenciais no repositório; defina
  `BOOTSTRAP_OWNER_EMAIL`/`BOOTSTRAP_OWNER_PASSWORD` apenas no ambiente da
  execução (ou via `DATABASE_URL` e variáveis do shell).
- Decisão de resolução de tenant, RBAC e RLS documentada em
  `.guidelines/adr/ADR-002-resolucao-tenant-e-rls.md`.

### Testes de integração da API

Os testes de integração usam `TEST_DATABASE_URL` (PostgreSQL de teste
descartável). O teste cria/altera a role `agenda_pro_app_test`
(`NOSUPERUSER NOBYPASSRLS`), aplica migrações e valida isolamento entre tenants,
RBAC, convites, sessões e auditoria. Sem `TEST_DATABASE_URL`, apenas esses testes
são ignorados; os testes unitários continuam rodando.

```bash
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:55432/agenda_pro_test \
  pnpm --filter @agenda-pro/api test
```

## Autenticação e acesso

- Better Auth integrado ao NestJS em `/api/auth/*` (e-mail + senha, sessão por
  cookie). Não existe cadastro público.
- `apps/web` (porta 5173) é o app dos tenants: login, recuperação/redefinição de
  senha, aceite de convite, seleção de tenant quando há múltiplos vínculos,
  membros, roles/permissões, auditoria e configurações condicionadas às
  permissões efetivas retornadas por `/api/v1/me`.
- `apps/admin` (porta 5174) é exclusivo do platform owner: login, gestão de
  tenants (criar, editar, suspender, reativar, excluir) e auditoria global.
- A API é a fronteira de autorização (default-deny); a UI apenas reflete o que a
  API permite.

## Notas

- Use `pnpm` para dependências e `vp` para executar scripts/builds/checks
  (nunca `npm`/`yarn`). No Vite+, os binários `vite`/`vitest` do catálogo podem
  não existir como executáveis locais: prefira os built-ins `vp dev` / `vp build`.
- Contexto do produto e regras: veja `PROJECT_GUIDE.md` e `.guidelines/`.
