# AgendaPro

SaaS multi-tenant para gestão de agendas, começando por professores de idiomas. O produto está em fase inicial; este repositório contém documentação e diretrizes de desenvolvimento, não uma aplicação funcional.

## Visão do produto

O AgendaPro será composto por uma API NestJS, um painel privado para o proprietário da plataforma, uma aplicação para usuários de cada empresa cliente e um site público. O domínio inicial inclui perfis de professores, níveis e certificações, disponibilidade e agenda, busca por horários e listas de férias, licenças e afastamentos.

A solução deve permitir a evolução para empresas e segmentos diferentes. Usuários do tenant terão roles e permissões configuráveis. O proprietário da plataforma terá acesso separado para administrar tenants e configurações globais.

## Arquitetura pretendida

- `apps/api`: API NestJS, regras de negócio, autorização, auditoria e acesso ao PostgreSQL.
- `apps/admin`: administração privada da plataforma.
- `apps/web`: aplicação dos usuários dos tenants.
- `apps/landing`: site público.
- `packages/`: contratos, configurações e componentes compartilhados somente quando houver benefício claro.

PostgreSQL será usado em schema compartilhado com `tenant_id` nos dados tenant-scoped e Row Level Security (RLS) como defesa adicional. Better Auth é a solução definida para autenticação. Estas decisões descrevem o destino arquitetural; confirme o estado real do código antes de considerar algo implementado.

## Ferramentas e convenções

Use pnpm para gerenciar dependências e pacotes. Use Vite+ (`vp`) para os fluxos de execução, build e validação. Antes de definir comandos, inspecione a versão instalada e os scripts existentes. Não use npm ou Bun como gerenciador, nem substitua Vite+ por outro orquestrador.

## Diretrizes

Leia [PROJECT_GUIDE.md](PROJECT_GUIDE.md) e o contexto em `.guidelines/context/project-context.md`. Regras detalhadas ficam em `.guidelines/`. Nunca coloque credenciais ou dados pessoais reais no repositório. Faça a migração do sistema Supabase de forma incremental, preservando regras de negócio úteis e documentando riscos e reversão.

## Commits

Ao concluir uma implementação, revise o diff e registre as mudanças em um commit pequeno e focado, seguindo Conventional Commits (`tipo(escopo): descrição`, por exemplo `feat(agenda): adiciona consulta de disponibilidade`). Use um tipo adequado (`feat`, `fix`, `docs`, `refactor`, `test`, `build`, `ci`, `chore`), descreva a mudança no imperativo e evite commits que misturem assuntos. Confira os arquivos staged antes de confirmar; não inclua segredos ou alterações preexistentes sem relação com a tarefa.

## Estado atual

A estrutura do monorepo e os aplicativos ainda precisam ser implementados. Consulte `.guidelines/context/tech-stack.md` para escolhas confirmadas e pendentes e registre decisões arquiteturais relevantes em ADRs.
