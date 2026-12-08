# API

NestJS + Drizzle ORM sobre PostgreSQL. É a fronteira de regras de negócio,
identidade (Better Auth, integração planejada) e autorização: nenhum frontend
acessa o banco diretamente.

## Configuração

Copie `.env.example` para `.env` e ajuste `DATABASE_URL` / `PORT`. A aplicação
não conecta no banco na inicialização — `src/database/db.ts` cria o cliente
Drizzle sob demanda (`createDb(url)`).

## Scripts

```bash
vp run dev          # nest start --watch
vp run build        # nest build -> dist/
vp run start        # node dist/main.js
vp run test         # Vitest
vp run db:generate  # drizzle-kit generate (a partir de src/database/schema.ts)
vp run db:migrate   # drizzle-kit migrate (usa DATABASE_URL)
```

## Endpoints

- `GET /health` → `{ "status": "ok", "service": "api" }`

## Banco

`src/database/schema.ts` define as tabelas Drizzle (hoje: `tenants`, o
registro raiz de tenants). Tabelas tenant-scoped futuras devem carregar
`tenant_id` explícito e políticas RLS — veja
`.guidelines/rules/architecture-rules.md.template`. As migrações geradas ficam
em `drizzle/`.
