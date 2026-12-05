# Diretrizes de engenharia — AgendaPro

Este diretório reúne contexto, regras e fluxos de trabalho do AgendaPro. O documento de produto é `.guidelines/context/project-context.md`; quando a documentação divergir do código, inspecione e descreva o estado real antes de decidir.

## Prioridade das regras

1. Segurança e privacidade
2. Isolamento multi-tenant e integridade dos dados
3. Arquitetura e regras de negócio
4. Qualidade e manutenção
5. Desempenho
6. Conveniência de implementação

## Estrutura

- `context/`: objetivo, domínio, stack e índice de leitura.
- `rules/`: limites arquiteturais, padrões gerais e checklists.
- `agents/`: responsabilidades por área.
- `workflows/`: fluxo de feature e padrões de comando.
- `templates/`: ADRs e especificações.

Os arquivos `.md.template` são modelos preenchidos com regras do projeto; permanecem com essa extensão para identificá-los como diretrizes editáveis.

## Princípios operacionais

- Ao finalizar implementação, revise o diff e registre um commit atômico no padrão Conventional Commits; confira o conteúdo staged e preserve mudanças alheias.

- Produto planejado não significa funcionalidade implementada.
- pnpm gerencia dependências; Vite+ (`vp`) opera scripts, builds e checks. Confirme versão e comandos no projeto.
- NestJS centraliza regras, autorização e acesso ao banco; frontends não acessam banco diretamente.
- PostgreSQL compartilhado, tenant_id e RLS são requisitos de arquitetura a implementar e validar.
- Mudanças de autorização, tenancy, autenticação ou modelo de dados exigem revisão de segurança e documentação.
