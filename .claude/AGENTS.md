# Instruções para agentes Claude

Leia `PROJECT_GUIDE.md` e siga o índice em `.guidelines/context/CONTEXT_INDEX.md`. Considere `.guidelines/context/project-context.md` a fonte principal sobre o objetivo do AgendaPro.

Antes de implementar, inspecione o estado real do projeto. A arquitetura monorepo indicada é alvo planejado. O sistema `prof-flow-manager` é apenas referência; o destino é `agenda-pro`.

Aplique as regras de tenancy, RLS, Better Auth, autorização no servidor, commits e gestão de ferramentas. Use pnpm para dependências e `vp` para execução/build/check após confirmar comandos suportados. Não invente tecnologias pendentes ou declare validações não executadas. Consulte o agente específico e o checklist aplicáveis.
