# Skill: diretrizes do AgendaPro

Ao trabalhar neste repositório, leia `PROJECT_GUIDE.md`, `.guidelines/context/project-context.md` e os documentos aplicáveis listados em `.guidelines/context/CONTEXT_INDEX.md`.

Inspecione o repositório antes de assumir que uma aplicação planejada já existe. `prof-flow-manager` é somente referência. Preserve evolução incremental e registre decisões estruturais.

Ao concluir uma implementação, revise o diff e faça commit atômico no padrão Conventional Commits, stageando somente arquivos da tarefa. Regras críticas: PostgreSQL compartilhado com `tenant_id` e RLS para dados de tenant; API NestJS valida identidade, associação e permissões; Better Auth é a autenticação definida; platform owner é separado e sem cadastro/autoelevação pública; nenhum segredo real no repositório. pnpm gerencia pacotes e Vite+ (`vp`) opera fluxos, sempre confirmando comandos suportados.
