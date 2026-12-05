# ADR-001: Drizzle ORM para persistência

- **Status:** Aceita
- **Data:** 2026-12-04
- **Responsáveis:** AgendaPro

## Contexto

O AgendaPro está iniciando sua estrutura de monorepo e precisa de acesso tipado ao PostgreSQL, com migrações versionadas. A API será a única fronteira de acesso aos dados. O banco usará schema compartilhado, `tenant_id` e RLS nas tabelas tenant-scoped.

## Decisão

Adotar Drizzle ORM e Drizzle Kit na API NestJS. Schemas e migrações ficam em `apps/api`; código de frontend não importa o ORM nem conecta ao banco. A adoção de Drizzle não substitui políticas RLS, escopo de tenant na aplicação, transações ou revisão de segurança.

## Alternativas consideradas

| Alternativa | Benefícios                                              | Custos e riscos                                                        |
| ----------- | ------------------------------------------------------- | ---------------------------------------------------------------------- |
| Drizzle ORM | Tipagem próxima ao SQL e suporte a PostgreSQL/migrações | Exige disciplina para políticas RLS e gestão de contexto por transação |
| Prisma      | Ecossistema amplo e schema declarativo                  | Abstração adicional sobre SQL e adaptação específica para RLS          |
| SQL direto  | Controle explícito                                      | Mais trabalho para manter tipos e camada de persistência               |

## Consequências

### Positivas

- Tipos do schema acompanham consultas PostgreSQL.
- Migrações são mantidas junto à API e podem ser revisadas.

### Custos, riscos e mitigação

- Drizzle não garante isolamento tenant: implementar e testar contexto transacional, políticas RLS e credenciais mínimas.
- A versão de Drizzle instalada deve ser fixada pelo lockfile e atualizada deliberadamente.

## Segurança e tenancy

Tabelas tenant-scoped devem conter `tenant_id`, ter RLS explícita e usar contexto isolado por transação/conexão compatível com pooling. A API valida a associação do usuário ao tenant; nunca confiar no identificador enviado pelo cliente.

## Migração e reversão

Ainda não há schema funcional para migrar. Criar migrações Drizzle incrementais e reversíveis quando os primeiros domínios forem implementados. Não remover dados nem dependências do Supabase nesta etapa.

## Referências

- `.guidelines/rules/architecture-rules.md.template`
- `.guidelines/context/tech-stack.md.template`
