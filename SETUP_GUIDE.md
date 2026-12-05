# Guia de configuração e manutenção das diretrizes

Este repositório começou como boilerplate e suas diretrizes foram adaptadas ao AgendaPro. Os arquivos `.md.template` mantêm a convenção de templates, mas já contêm instruções específicas do projeto. Não é necessário renomeá-los para usar as regras.

## Primeira implementação do monorepo

O contexto do produto determina o uso de pnpm, Vite+ (`vp`), NestJS, PostgreSQL e Better Auth. Antes de estruturar apps ou escrever scripts, inspecione o estado do repositório de destino e a versão/configuração disponível do Vite+. Confirme os comandos e recursos suportados; não invente subcomandos. Use somente `pnpm` para gerenciamento de dependências e `vp` nos fluxos de execução, build e validação.

## Commits

Ao concluir implementação, revise o diff, faça stage apenas dos arquivos da tarefa e crie um commit atômico no padrão Conventional Commits (`tipo(escopo): descrição`). Não misture mudanças independentes nem inclua segredos. Confira o conteúdo staged; se não houver Git configurado ou existir impedimento técnico, registre essa limitação no relato.

## Manutenção da documentação

- Atualize `project-context.md` quando escopo ou regras de domínio mudarem.
- Atualize `tech-stack.md` quando uma tecnologia for escolhida ou implementada; mantenha explícito o que está pendente.
- Atualize regras e agentes conforme os padrões reais do código evoluírem.
- Use os modelos de ADR e especificação de feature para decisões e mudanças relevantes.
- Corrija links e referências ao adicionar ou mover documentos.
- Não marque uma tecnologia planejada como implementada sem evidência no repositório.

## Segurança e migração

Nunca inclua segredos reais. Bootstrap do platform owner deve ser documentado por procedimento protegido ou seed seguro sem credenciais versionadas. Migrações do Supabase devem ser incrementais, com inventário de dependências, estratégia, riscos e reversão antes de remover funcionalidades existentes.
