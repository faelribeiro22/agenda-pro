# Stack tecnológico do AgendaPro

Este documento diferencia decisões já definidas de tecnologias ainda pendentes. Não inferir versões ou componentes ausentes no repositório.

## Definido pelo contexto do produto

- Linguagem: TypeScript nos aplicativos.
- API: NestJS.
- Banco: PostgreSQL, schema compartilhado e RLS nas tabelas tenant-scoped.
- ORM e migrações: Drizzle ORM e Drizzle Kit na API.
- Autenticação: Better Auth, integrado à API e ao PostgreSQL.
- Pacotes: pnpm.
- Execução, build e validação: Vite+ (`vp`), versão 1.9.0 neste workspace.
- Testes frontend: Vitest e Testing Library para unitários; Playwright para e2e.
- Frontends: React com Vite para `apps/web` e `apps/admin`; TanStack Start (SSR) para `apps/landing`. Os três estão implementados e validados (`vp check`, testes e builds).
- Roteamento dos frontends: React Router DOM (`react-router-dom`) em `apps/web` e `apps/admin`.
- Validação de entrada e contratos: Zod na API e `@agenda-pro/contracts` como pacote workspace compilado para tipos/permissões compartilhados.
- Documentação da API: Swagger/OpenAPI via `@nestjs/swagger`.
- E-mail transacional: Nodemailer (SMTP configurado por ambiente).
- Seleção de tenant: baseada na sessão com hints opcionais `X-Tenant-Id`/`X-Tenant-Slug` validados contra vínculos ativos; contexto RLS por transação via `set_config(..., true)`. Ver `.guidelines/adr/ADR-002-resolucao-tenant-e-rls.md`.

## A decidir ou confirmar antes da implementação

- Versões exatas de Node.js, pnpm e dependências; o lockfile fixa as resoluções deste workspace.
- Biblioteca de UI/design system definitiva (a Fase 0 usa CSS próprio simples).
- Hospedagem, CI/CD, observabilidade, logging centralizado e gestão de segredos.
- Estratégia de domínios/subdomínios próprios por tenant (a Fase 0 não depende de subdomínios).
- Estratégia de migração de dados e funcionalidades do Supabase.

Registre decisões relevantes em `.guidelines/templates/adr.md.template` preenchido como ADR no local definido pelo repositório quando essa estrutura existir.

## Política de ferramentas

Use pnpm para adicionar, remover ou instalar pacotes. Use `vp` para scripts de desenvolvimento, build e checks, respeitando os recursos suportados pela versão instalada. Inspecione `package.json`, workspace e configuração do Vite+ antes de propor comandos. Não use npm ou Bun para gerenciamento, nem adote outro orquestrador de monorepo.
