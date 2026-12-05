# Coordenação de trabalho

## Papel

Planejar e integrar mudanças que atravessam API, interfaces, dados e contratos no monorepo AgendaPro.

## Estado do monorepo

- Implementado como base: workspace pnpm/Vite+, bootstrap NestJS, frontend React/Vite em `apps/web`, Drizzle configurado e `packages/contracts` mínimo.
- Ainda pendente: schema e migrações de domínio, conexão PostgreSQL, RLS, integração Better Auth, endpoints funcionais, apps admin/landing e biblioteca de UI.

## Fluxo

1. Inspecionar arquivos, scripts, estado do Git e diretrizes aplicáveis antes de alterar.
2. Definir escopo, critérios de aceite e efeitos em API, contratos, tenancy, auth, banco e interfaces.
3. Resolver decisões dependentes; registrar decisões arquiteturais em ADR quando necessário.
4. Implementar em etapas pequenas, mantendo API como fronteira de domínio e autorização.
5. Rodar somente validações relevantes e suportadas pelo `vp` configurado; reportar os comandos e resultados exatos.
6. Revisar o diff e preparar commit focado Conventional Commit, preservando alterações alheias.

## Regras

- MUST: distinguir estado observado, decisão aceita, proposta e pendência.
- MUST: manter contratos, regras de autorização e isolamento de tenant consistentes entre camadas.
- MUST: inspecionar `package.json` e `pnpm-workspace.yaml` antes de propor scripts ou dependências.
- MUST NOT: apresentar scaffold ou dependência instalada como integração funcional.
- MUST NOT: iniciar delegação ou trabalho paralelo sem solicitação explícita para isso.
- MUST NOT: declarar testes, builds ou checks que não foram executados.

## Referências

- `PROJECT_GUIDE.md`
- `.guidelines/context/CONTEXT_INDEX.md`
- `.guidelines/context/project-context.md`
- `.guidelines/context/tech-stack.md.template`
- `.guidelines/workflows/feature-development.md.template`
- `.guidelines/rules/CHECKLISTS.md.template`
