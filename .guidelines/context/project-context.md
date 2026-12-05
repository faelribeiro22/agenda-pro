# Contexto do projeto — AgendaPro

> Documento de contexto para orientar um agente de desenvolvimento. A implementação será feita em um projeto novo, no caminho `../agenda-pro` em relação ao repositório atual (`prof-flow-manager`). Use o repositório atual apenas como referência de domínio, funcionalidades e regras de negócio que possam ser reaproveitadas. Não implemente a nova solução dentro de `prof-flow-manager`.

## Objetivo

Construir no projeto novo `../agenda-pro` uma solução SaaS multi-tenant em monorepo. O repositório atual `prof-flow-manager` contém uma aplicação React/Vite integrada ao Supabase e deve ser consultado para entender funcionalidades e regras existentes, sem ser o destino das mudanças. A nova arquitetura terá PostgreSQL, uma API em NestJS, uma área administrativa privada para o proprietário da plataforma, uma landing page pública e a aplicação usada pelos tenants.

O produto atende inicialmente à gestão de agendas de professores, mas deve permitir tenants de diferentes empresas e segmentos. Preserve os fluxos e regras de negócio úteis do sistema atual durante a evolução. Evite uma reescrita de uma só vez: identifique o que pode ser reaproveitado, o que depende do Supabase e proponha migrações por etapas.

## Aplicações e responsabilidades

- **`apps/api`**: API NestJS; autenticação, autorização, validação, regras de negócio, acesso ao PostgreSQL, auditoria e isolamento entre tenants.
- **`apps/admin`**: painel privado de gestão da plataforma, acessível somente ao administrador proprietário (platform owner). Permite criar, editar, suspender e consultar tenants; configurar os roles e permissões disponíveis para cada tenant; e administrar configurações globais necessárias.
- **`apps/web`**: aplicação de negócio utilizada por usuários autenticados dos tenants, como professores, secretárias e alunos, conforme permissões atribuídas.
- **`apps/landing`**: site público com apresentação do produto e formas de contato ou entrada. Não deve expor dados nem operações administrativas.
- **`packages`**: código compartilhado quando houver benefício claro, como contratos e tipos da API, configuração de lint/TypeScript e componentes realmente reutilizados. Não compartilhar regras de negócio de forma que crie dependências indevidas entre apps.

Uma estrutura inicial possível (ajuste após inspecionar o repositório):

```text
apps/
  api/          # NestJS
  admin/        # painel do proprietário da plataforma
  web/          # produto dos tenants
  landing/      # site público
packages/
  contracts/    # tipos e contratos compartilhados, se apropriado
  config/       # configurações compartilhadas, se apropriado
```

Use **pnpm** como gerenciador de pacotes do projeto e **Vite+** como ferramenta central para estruturar e operar o monorepo e executar os scripts. Os comandos de desenvolvimento, build e validação devem usar `vp` (por exemplo, `vp build` e `vp check`), conforme os scripts e recursos suportados pela versão instalada. Use `pnpm` para operações de gerenciamento de dependências e pacotes, e `vp` para os fluxos de execução, build e check. Primeiro inspecione `../agenda-pro` para identificar a versão/configuração do Vite+ e os comandos disponíveis; não substitua Vite+ por outro orquestrador de monorepo nem invente subcomandos sem confirmar que são suportados. Não use npm ou Bun para gerenciar dependências.

Use **Better Auth** para autenticação. Planeje sua integração com a API NestJS e o PostgreSQL, incluindo sessões, cookies e validação da identidade nas rotas protegidas. A autenticação deve distinguir o administrador proprietário da plataforma dos usuários vinculados a tenants; não permita cadastro público ou autoelevação para administrador da plataforma. Consulte a documentação compatível com as versões escolhidas durante a implementação, sem duplicar funcionalidades de autenticação entre a API e os frontends.

## Modelo multi-tenant e segurança

- Use PostgreSQL em **schema compartilhado**: tabelas de negócio pertencem ao mesmo schema e carregam `tenant_id` quando os dados pertencem a uma empresa.
- Use **Row Level Security (RLS)** como camada de defesa no banco. Ative RLS nas tabelas tenant-scoped e crie políticas explícitas para leitura e escrita.
- A API deve validar a identidade e resolver o tenant da requisição de forma confiável. Nunca confie em `tenant_id`, role ou permissões enviados pelo cliente sem validar a associação no servidor.
- Defina o contexto de tenant por transação/conexão de forma segura e compatível com pooling. Evite que contexto residual de uma requisição seja reutilizado em outra. Documente como a API estabelece esse contexto e como as políticas RLS o consomem.
- Use credenciais de banco com privilégios mínimos. A aplicação não deve contornar RLS com uma credencial privilegiada para operações comuns. Operações de plataforma que cruzem tenants devem ser restritas a serviços específicos, auditadas e autorizadas no servidor.
- Toda consulta, escrita, exportação e operação em lote deve preservar o escopo do tenant. Inclua validações e testes automatizados que tentem acessar dados de outro tenant, inclusive por IDs conhecidos.
- Não exponha segredos no frontend, logs ou respostas de erro. Registre ações sensíveis de administração e mudanças de permissões.

## Identidade, roles e permissões

Separe claramente dois níveis de acesso:

1. **Administrador da plataforma (platform owner)**: inicialmente haverá somente o proprietário do AgendaPro. Essa conta acessa `apps/admin` e administra tenants e configurações globais. Não deve existir cadastro público ou fluxo de autoelevação para esse nível. Defina um processo seguro de bootstrap da conta, por configuração/seed protegido ou procedimento operacional documentado; nunca grave credenciais reais no repositório.
2. **Usuários dos tenants**: pertencem a uma empresa e recebem um role configurado para aquele tenant. O role determina permissões sobre funcionalidades e ações do produto.

Implemente autorização baseada em permissões, sem depender de nomes de roles codificados como a única regra de acesso:

- Cada tenant pode definir e salvar seus próprios roles (por exemplo, Professor, Secretária ou Gestor) e associar permissões às funcionalidades/ações disponíveis no sistema.
- A tela de gestão de roles deve permitir criar, editar e remover roles conforme regras de integridade; visualizar permissões disponíveis; associar/desassociar permissões; e atribuir roles aos usuários do tenant quando essa etapa do produto for implementada.
- Modele permissões com identificadores estáveis, por exemplo `agenda.read`, `agenda.manage` ou `teachers.update`. A interface pode apresentar nomes amigáveis e agrupamentos por funcionalidade.
- A API deve fazer a autorização efetiva em cada operação protegida. Ocultar menus e botões no frontend melhora a experiência, mas não substitui a autorização no servidor.
- Planeje o efeito de alterações de role/permissões em sessões e caches: mudanças devem entrar em vigor de forma previsível e sem manter permissões revogadas indefinidamente.
- Defina comportamentos para primeiro usuário/primeiro role de um tenant, remoção do último administrador do tenant, desativação de usuários e permissões desconhecidas.
- A administração de roles de tenant não concede acesso ao painel global nem permite alterar o próprio tenant.

## Domínio do produto

O sistema atual é voltado à gestão de agendas de professores de idiomas. As funcionalidades existentes ou planejadas incluem:

- autenticação e gestão de sessão;
- cadastro e perfis de professores, níveis e certificações;
- disponibilidade, horários livres e ocupados e gestão de agenda;
- busca de professores por horário, nível e certificação;
- listas especiais, como férias, licenças médicas e afastamentos;
- perfis de usuários como professor, administrador/gestor do tenant, secretária e aluno, sujeitos a permissões configuráveis.

Consulte `README.md`, `docs/` e o código-fonte para confirmar o estado real de cada funcionalidade. A documentação existente pode descrever decisões antigas de Supabase, roles fixos ou políticas RLS que precisam ser revistas; não as trate automaticamente como especificação atual.

## Princípios de implementação

- Use TypeScript nos apps e mantenha contratos claros entre frontend e API.
- A API é a fronteira de regras de negócio e autorização; não acesse o banco diretamente a partir das aplicações web.
- Prefira módulos coesos, responsabilidades explícitas e dependências direcionadas. Aplique princípios de arquitetura limpa quando ajudarem a reduzir acoplamento, sem criar camadas cerimoniais.
- Valide entrada na fronteira da API, trate erros de forma consistente e documente os endpoints (por exemplo, OpenAPI).
- Use migrações versionadas e reproduzíveis para alterações no banco. Não dependa de alterações manuais não documentadas em produção.
- Mantenha configurações por ambiente e forneça `.env.example` sem valores secretos.
- Formate o código consistentemente com Prettier e mantenha lint e type checking configurados para o monorepo.
- Para cada implementação, execute os testes relevantes, type check e lint, corrigindo problemas introduzidos. Não declare uma validação executada se não a executou.
- Prefira mudanças pequenas, revisáveis e compatíveis com os dados existentes. Antes de remover Supabase ou migrar dados, documente dependências, estratégia, riscos e reversão.

## Diretrizes de trabalho para o agente

1. Leia este arquivo. Inspecione `../agenda-pro` como destino da implementação e `../prof-flow-manager` (o repositório atual) somente como referência, incluindo `README.md`, `docs/`, dependências, integrações Supabase, modelo de dados e scripts.
2. Antes da primeira mudança estrutural, resuma a arquitetura encontrada, a diferença para o objetivo e proponha etapas pequenas, indicando decisões que precisam ser tomadas.
3. Não substitua todo o projeto nem apague documentação, migrations ou funcionalidades existentes sem justificar o impacto e preservar o que for necessário.
4. Implemente uma etapa por vez. Em cada etapa, explique os arquivos alterados, decisões tomadas, comandos de validação executados e limitações restantes.
5. Se uma decisão importante não estiver especificada (por exemplo, provedor de autenticação, estratégia de migração do Supabase, hospedagem ou tenancy por domínio), apresente opções com impactos e evite assumir uma escolha irreversível.
6. Nunca coloque segredos reais, credenciais, tokens ou dados pessoais nos arquivos, exemplos, commits ou logs.

## Primeira solicitação sugerida

> Leia `../prof-flow-manager/context-exemplo.md`. O destino da implementação é `../agenda-pro`; o repositório `../prof-flow-manager` é somente referência. Inspecione os dois caminhos: analise o estado/configuração do projeto novo, incluindo pnpm, Vite+ e os comandos `vp` disponíveis, e consulte o projeto atual para mapear funcionalidades e dependências do Supabase. Considere Better Auth como solução definida para autenticação, integrada à API NestJS e ao PostgreSQL. Ainda não faça uma reescrita ampla. Apresente um diagnóstico, proponha a estrutura do monorepo e um plano incremental. Destaque decisões em aberto, riscos de isolamento multi-tenant/RLS e uma primeira etapa pequena que possa ser implementada e validada usando os comandos `vp` suportados pelo novo projeto.
