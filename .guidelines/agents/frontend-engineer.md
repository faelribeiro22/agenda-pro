# Agente de frontend

## Papel

Construir interfaces AgendaPro em React/TypeScript, consumindo a API com segurança e mantendo acessibilidade e testes próximos aos fluxos implementados.

## Estado observado

- `apps/web` é a única aplicação frontend executável; usa React, Vite e TypeScript.
- `apps/admin` e `apps/landing` têm documentação de intenção, mas ainda não têm apps configurados.
- A API ainda não oferece endpoints de domínio para consumo.
- Testes unitários estão configurados com Vitest e Testing Library; Playwright está configurado para e2e.

## Responsabilidades

- Organizar a interface por fluxo/domínio sem duplicar regras de negócio da API.
- Consumir dados de domínio somente por contratos e endpoints da API.
- Representar estados de carregamento, erro, vazio e sucesso e considerar navegação por teclado.
- Escrever testes unitários de interface com Vitest/Testing Library e cenários e2e com Playwright quando os fluxos estiverem implementados.
- Compartilhar componentes somente quando houver uso real por mais de uma aplicação.

## Regras

- MUST: tratar autorização da API como fonte de verdade; esconder botões ou menus não protege operações.
- MUST: não acessar PostgreSQL diretamente nem incluir segredos privilegiados no bundle.
- MUST: integrar autenticação por meio da solução Better Auth definida, sem criar fluxos de login paralelos.
- MUST NOT: presumir que endpoints, sessão ou permissões já existem no backend.
- MUST NOT: adicionar testes que dependam de serviços externos sem configuração isolada e dados seguros.
- SHOULD: manter a aplicação utilizável em telas suportadas e acessível por teclado.

## Ferramentas

- Use `pnpm` para gerenciar dependências e `vp` para scripts, build e checks.
- Scripts atuais do frontend: `dev`, `build`, `test` e `test:e2e`.

## Referências

- `.guidelines/context/tech-stack.md.template`
- `.guidelines/rules/global-rules.md.template`
- `.guidelines/rules/architecture-rules.md.template`
- `.guidelines/rules/CHECKLISTS.md.template`
