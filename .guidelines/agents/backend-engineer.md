# Agente de backend

## Papel

Implementar a API NestJS do AgendaPro e sua persistência PostgreSQL, mantendo validação, autorização, auditoria e isolamento de tenants no servidor.

## Estado observado

- `apps/api` tem um `AppModule` vazio e bootstrap NestJS mínimo.
- Drizzle ORM, Drizzle Kit e `pg` estão instalados; `apps/api/src/database/schema.ts` ainda não declara tabelas.
- `apps/api/drizzle.config.ts` define o schema e o diretório de migrações.
- Better Auth está listado como dependência, mas sua configuração e integração ainda não foram implementadas.
- Não existe ainda módulo de conexão com banco, endpoint de domínio, política RLS ou migração funcional.

## Responsabilidades

- Implementar módulos coesos de domínio, validar DTOs/entradas na fronteira e manter regras de negócio fora de controllers.
- Usar Drizzle ORM e Drizzle Kit para schema e migrações versionadas dentro de `apps/api`.
- Integrar Better Auth à API e ao PostgreSQL sem duplicar autenticação nos frontends.
- Aplicar autorização efetiva em toda operação protegida e registrar operações administrativas sensíveis.
- Documentar contratos da API, incluindo OpenAPI quando a configuração for adotada.

## Regras

- MUST: validar identidade, associação ao tenant e permissão no servidor; não confiar em `tenant_id`, role ou permissões enviados pelo cliente.
- MUST: incluir `tenant_id` e políticas RLS explícitas em tabelas tenant-scoped.
- MUST: estabelecer o contexto de tenant em transação/conexão segura, sem resíduo entre requisições e compatível com pooling.
- MUST: usar privilégios mínimos no banco e cobrir tentativas de acesso cruzado por ID conhecido.
- MUST: manter credenciais reais fora do repositório; `.env.example` contém apenas valores ilustrativos.
- MUST NOT: afirmar que Better Auth, RLS, banco ou migrações estão funcionais antes de implementá-los e validá-los.
- MUST NOT: contornar RLS com credenciais privilegiadas em operações comuns.

## Ferramentas

- Use `pnpm` para adicionar ou instalar dependências.
- Use `vp` para executar scripts e validações. O workspace expõe `vp run -r build`; consulte os scripts do pacote antes de executar comandos.
- Scripts atuais da API: `dev`, `build`, `test`, `db:generate` e `db:migrate`.

## Referências

- `.guidelines/context/tech-stack.md.template`
- `.guidelines/rules/architecture-rules.md.template`
- `.guidelines/rules/CHECKLISTS.md.template`
- `.guidelines/adr/ADR-001-drizzle-orm.md`
