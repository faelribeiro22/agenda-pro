# Guia do projeto AgendaPro

Este é o ponto de entrada para pessoas e agentes que trabalham no AgendaPro.

## Antes de implementar

1. Leia `.guidelines/context/project-context.md` e `.guidelines/context/tech-stack.md`.
2. Inspecione o repositório para separar o que existe do que está planejado.
3. Leia as regras de arquitetura e globais e o workflow correspondente.
4. Para decisões estruturais, registre opções, impactos e decisão em um ADR.
5. Faça mudanças pequenas e revisáveis e valide com os comandos `vp` disponíveis no projeto.

## Produto

AgendaPro é um SaaS multi-tenant para gestão de agendas. O domínio inicial é a gestão de professores de idiomas, com espaço para diferentes segmentos. O sistema atual `prof-flow-manager` é somente referência para funcionalidades e regras de negócio; não é o destino das mudanças.

## Aplicações planejadas

`apps/api` (NestJS), `apps/admin` (proprietário da plataforma), `apps/web` (usuários dos tenants) e `apps/landing` (site público), além de `packages/` compartilhados quando justificados. Veja `.guidelines/rules/architecture-rules.md`.

## Ordem de leitura

1. `.guidelines/README.md`
2. `.guidelines/context/project-context.md`
3. `.guidelines/context/tech-stack.md`
4. `.guidelines/rules/architecture-rules.md`
5. `.guidelines/rules/global-rules.md`
6. `.guidelines/workflows/feature-development.md`
7. Arquivo de agente adequado em `.guidelines/agents/`
8. `.guidelines/rules/CHECKLISTS.md`

O índice por tipo de tarefa está em `.guidelines/context/CONTEXT_INDEX.md`.

## Regras essenciais

- Segurança, isolamento entre tenants e autorização no servidor são requisitos de produto.
- A API é a fronteira de regras de negócio; frontends não acessam PostgreSQL diretamente.
- Better Auth é a solução definida para autenticação. Não criar autenticação duplicada nos frontends.
- Use pnpm para pacotes e `vp` para execução, build e checks; confirme os comandos suportados antes de usá-los.
- Não invente hospedagem, ORM ou estratégia de migração sem decisão documentada.
- Nunca grave segredos, credenciais reais ou dados pessoais no repositório.
- Não declare testes ou validações que não foram executados.
- Ao concluir uma implementação, revise o diff e crie um commit atômico seguindo Conventional Commits; não inclua alterações alheias nem segredos.
