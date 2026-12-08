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

## API: banco de dados

Copie `apps/api/.env.example` para `apps/api/.env` e ajuste `DATABASE_URL`. A API
sobe sem banco (não conecta na inicialização); a conexão Drizzle é criada sob
demanda. Migrações:

```bash
vp run @agenda-pro/api#db:generate   # gera SQL a partir de src/database/schema.ts
vp run @agenda-pro/api#db:migrate    # aplica no PostgreSQL de DATABASE_URL
```

`GET /health` responde `{ "status": "ok", "service": "api" }` sem depender do banco.

## Notas

- Use `pnpm` para dependências e `vp` para executar scripts/builds/checks
  (nunca `npm`/`yarn`). No Vite+, os binários `vite`/`vitest` do catálogo podem
  não existir como executáveis locais: prefira os built-ins `vp dev` / `vp build`.
- Contexto do produto e regras: veja `PROJECT_GUIDE.md` e `.guidelines/`.
