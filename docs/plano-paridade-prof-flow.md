# Plano de paridade funcional — `prof-flow-manager` → AgendaPro

- **Estado:** Fase 0 implementada; Fases 1–9 pendentes
- **Data:** 2026-12-10 (plano); Fase 0 executada em 2026-12-16/17
- **Origem analisada:** `../prof-flow-manager` (somente referência de domínio)
- **Destino:** `../agenda-pro`
- **Tipo:** Análise e backlog com acompanhamento de execução (Fase 0 concluída; nenhuma funcionalidade das Fases 1–9 implementada)

## 1. Objetivo e método

Este documento traduz as funcionalidades, regras e dívidas técnicas do sistema legado
(`prof-flow-manager`, React + Supabase) em features e tasks implementáveis no AgendaPro
(monorepo `apps/api`, `apps/admin`, `apps/web`, `apps/landing`).

Foram inspecionados:

- `prof-flow-manager/src/**` (componentes, hooks, serviços, integração Supabase);
- `prof-flow-manager/supabase/setup.sql` e `supabase/migrations/**`;
- `prof-flow-manager/docs/**` (checklist, modelo de dados, roadmap, features, WhatsApp);
- `agenda-pro/apps/**`, `packages/**`, `.guidelines/**`, `README.md`.

Regra central: o legado **não é especificação atual**. Roles fixos, RLS permissiva,
acesso direto do frontend ao banco e atalhos de segurança devem ser redesenhados, não
copiados.

## 2. Diagnóstico rápido

### 2.1 Estado do legado (`prof-flow-manager`)

| Área | O que existe de fato | Observações |
| --- | --- | --- |
| Auth | Supabase Auth, login, logout, sessão, criação de usuário por admin | Sem recuperação de senha, confirmação de e-mail ou login social |
| Roles | `admin` e `teacher` fixos em `profiles.role` | Role vem de metadado do signup; não há RBAC por permissão |
| Professores | Listagem, criação/edição, exclusão via usuário, perfil próprio (edição simulada) | Campos: nome, e-mail, telefone, distrito, nível, certificação, desempenho, formação |
| Dados sensíveis | Endereço (admin), desempenho em sala (admin), treinamentos | Proteção principal via RLS/condicional de UI |
| Agenda | Grade semanal recorrente, criação em lote, status livre/com aluno/indisponível, conflito por sobreposição | Sem datas de aula; `student_name` é texto livre |
| Busca | Busca avançada por dias, faixas de horário, nível, certificação, desempenho, tipos de aula e formação | Função SQL complexa com cobertura contínua de intervalos |
| Listas especiais | `restricted`, `best`, `destrave_fale` com observação | UI diverge da documentação (férias/licença/afastamento) |
| Atividade | Último acesso à agenda e última atualização por professor | Usado em painel administrativo |
| LGPD | Consentimentos, exportação, anonimização, exclusão, DSAR, audit log | Serviço existe; aderência real precisa ser validada |
| Público | Página de alunos com professores disponíveis e horários livres | RPC `SECURITY DEFINER` + RLS pública |
| WhatsApp | Apenas documentação (arquitetura, guia, API) | Não implementado |
| Relatórios | Nenhum | Apenas painel de atividade |

### 2.2 Estado do destino (`agenda-pro`)

Estado após a execução da Fase 0:

- A API (NestJS + Drizzle + PostgreSQL) está configurada com Better Auth em
  `/api/auth/*`, sessão por cookie, resolução de tenant pela sessão (hints
  `X-Tenant-Id`/`X-Tenant-Slug` validados contra vínculos ativos), RBAC por
  permissões, RLS forçada com contexto transacional, auditoria, convites,
  memberships, configurações do tenant e administração de tenants pelo platform owner.
- `apps/web` implementa login/logout, recuperação/redefinição de senha, aceite de
  convite, seleção de tenant, membros, roles/permissões, configurações e auditoria,
  com navegação e rotas condicionadas às permissões efetivas da API.
- `apps/admin` é o painel exclusivo do platform owner: login/logout, listagem,
  criação, edição, suspensão, reativação e exclusão lógica de tenants, detalhe com
  uso/usuários e auditoria global.
- `apps/landing` permanece com a página inicial básica, sem integração pública.
- Migrações versionadas `0000`–`0002`, rollback, seeds idempotentes, bootstrap
  protegido do platform owner e `.env.example` por app estão implementados;
  decisão de tenancy/RLS/RBAC registrada em `.guidelines/adr/ADR-002-resolucao-tenant-e-rls.md`.
- Ainda não existem cadastros de professores, agenda, busca, listas especiais,
  LGPD, relatórios ou notificações (Fases 1–9).
- Conclusão: a fundação multi-tenant da Fase 0 está pronta e testada; a
  funcionalidade de produto das Fases 1–9 ainda precisa ser construída sobre essa base,
  usando o legado como mapa de domínio.

## 3. Regras de tradução do legado para o destino

| Legado | AgendaPro |
| --- | --- |
| `admin` / `teacher` fixos | Permissões estáveis (`agenda.read`, `teachers.update`, ...) associadas a roles por tenant |
| Supabase Auth | Better Auth na API, sessão por cookie, guardas e identidade validada no servidor |
| Frontend consulta Supabase | Frontend consome a API; nenhum acesso direto ao PostgreSQL |
| RLS por `auth.uid()` | RLS por `tenant_id` + contexto transacional definido pela API |
| `profiles` como fonte de role | `tenant_memberships` + roles/permissões por tenant |
| RPCs de busca no banco | Serviço de busca na API (SQL tipado quando necessário), sempre com `tenant_id` |
| Página pública com RLS `USING (true)` | Endpoint público com DTO mínimo, rate limit e dados não sensíveis |
| `student_name` em `schedules` | Decisão pendente: texto livre legado ou entidade `students` |
| Reset de senha para `123456` | Fluxo seguro de definição/redefinição de senha; nunca senha fixa |

## 4. Matriz de funcionalidades legadas

Legenda de decisão: **Portar** (mesma função), **Adaptar** (mesma intenção, novo desenho),
**Descartar** (não levar), **Futuro** (fora do MVP).

| # | Funcionalidade legada | Estado no legado | Decisão | Observação para o destino |
| --- | --- | --- | --- | --- |
| 1 | Login / logout / sessão | Implementado | Adaptar | Better Auth + cookie + expiração/renovação |
| 2 | Cadastro público | Implementado (professor) | Adaptar | Preferir convite por tenant; cadastro público só se decidido |
| 3 | Criação de usuário por admin | Implementado | Adaptar | Convite com token de uso único, sem senha definida pelo admin |
| 4 | Recuperação de senha | Ausente | Portar | Fluxo por e-mail, token de uso único e expiração |
| 5 | Confirmação de e-mail | Ausente | Portar | Verificação antes de ativar acesso, se exigido |
| 6 | Roles admin/professor | Implementado | Adaptar | Roles configuráveis por tenant + catálogo de permissões |
| 7 | Listagem de usuários do tenant | Implementado | Portar | Escopo por tenant, paginação e busca |
| 8 | Exclusão de usuário | Implementado | Adaptar | Soft delete/anonimização conforme LGPD e integridade |
| 9 | Reset de senha pelo admin | Implementado com senha fixa `123456` | Descartar | Substituir por reset seguro com troca obrigatória |
| 10 | CRUD de professores | Parcial/implementado | Portar | Modelo com `tenant_id`, vínculo com usuário e validação |
| 11 | Perfil próprio do professor | Simulado (não persiste) | Portar | Edição real com permissões `self` |
| 12 | Endereço do professor + ViaCEP | Implementado | Adaptar | Dado sensível; permissão dedicada e integração no servidor |
| 13 | Desempenho em sala | Implementado | Adaptar | Campo sensível; separar de dados gerais e restringir projeção |
| 14 | Formação acadêmica | Implementado | Portar | Busca textual e edição por permissão |
| 15 | Treinamentos do professor | Implementado | Portar | CRUD com data e conteúdo; admin gerencia, professor lê os seus |
| 16 | Catálogo de tipos de aula | Implementado | Portar | Catálogo por tenant (ou global com decisão) |
| 17 | Vínculo professor ↔ tipos de aula | Implementado | Portar | N:N com unicidade e transação |
| 18 | Lista/busca de professores | Implementado (busca simples) | Adaptar | Paginação, filtros e ordenação no servidor |
| 19 | Grade semanal de agenda | Implementado | Portar | Status e intervalos com minuto; UI responsiva |
| 20 | Criação em lote de horários | Implementado | Portar | Combinação dias × faixas com validação de conflito |
| 21 | Marcar/desmarcar aluno, indisponível | Implementado | Portar | Transições de status e nome do aluno validados |
| 22 | Validação de conflito de agenda | Implementado na aplicação | Portar + reforçar | Sobreposição no serviço e constraint no banco |
| 23 | Agenda própria e agenda de qualquer professor | Implementado | Adaptar | Permissões `agenda.read.self` e `agenda.read.any` |
| 24 | Aviso de professor restrito | Implementado | Portar | Reutilizar listas especiais como regra de alerta |
| 25 | Busca simples por dia/hora | Implementado | Portar | Filtros de nível e certificação |
| 26 | Busca avançada multi-dia/faixa | Implementado em SQL | Adaptar | Reimplementar com testes de cobertura contínua |
| 27 | Contagem de horários livres | Implementado | Portar | Contagem consistente com filtros |
| 28 | Bloqueio visual de professor restrito | Implementado | Portar | Badge e ação de ver agenda |
| 29 | Listas especiais (restricted/best/programa) | Implementado | Portar | Tipos configuráveis por tenant; integração com busca/agenda |
| 30 | Férias/licença/afastamento por período | Documentado, não implementado | Futuro | Exige decisão de modelo com datas |
| 31 | Painel de atividade do professor | Implementado | Portar | Último acesso e última alteração |
| 32 | Página pública de professores/horários | Implementado | Adaptar | DTO público mínimo, rate limit e opt-in de contato |
| 33 | LGPD: consentimento/exportação/exclusão | Parcial | Adaptar | Fluxo auditável, com aprovação e retenção definida |
| 34 | WhatsApp / notificações | Documentado | Futuro | Fora do MVP até decisão de provedor |
| 35 | Relatórios e analytics | Ausente | Futuro | Métricas de ocupação e pico |
| 36 | Upload de foto, paginação, filtros avançados | Ausente/parcial | Futuro | Não bloquear o MVP |

## 5. Anti-padrões que NÃO devem ser portados

1. **Senha padrão fixa** (`admin_reset_user_password_to_default` → `123456`). Substituir
   por reset seguro com token, expiração e troca obrigatória.
2. **RLS pública irrestrita** (`USING (true)` em `teachers` e `schedules`) expondo e-mail,
   telefone, endereço e desempenho. Expor apenas DTO público mínimo.
3. **Role vindo do metadado do signup** e possibilidade de autoelevação para admin.
   Platform owner e roles de tenant devem ser definidos no servidor.
4. **Autorização apenas no frontend** (esconder menu/botão). Toda operação precisa de
   guarda e verificação de permissão na API.
5. **Criação automática de professor** ao abrir a agenda (`ensureTeacherProfileForUser`).
   Cadastro deve ser explícito e transacional.
6. **Dados sensíveis na mesma tabela/projeção** de dados gerais (desempenho, endereço).
   Separar acesso e resposta por permissão.
7. **Ausência de `tenant_id`** e de contexto transacional. Toda tabela de negócio e
   query precisam ser tenant-scoped.
8. **Conflito de agenda só por unicidade do início**. Garantir não sobreposição de
   intervalos no serviço e no banco.
9. **Frontend acoplado ao Supabase** (RPC, tabelas, `auth.uid()`). O destino conversa
   somente com a API.
10. **Mistura de estados de documentação** (níveis, tipos de lista, faixas horárias).
    O destino deve ter uma única fonte de verdade (`packages/contracts` + schema).

## 6. Backlog por fases

Prioridades: **P0** (bloqueia MVP), **P1** (MVP desejável), **P2** (evolução).
Tamanho: **P** (pequeno), **M** (médio), **G** (grande).

### Fase 0 — Fundação multi-tenant, identidade e RBAC (P0)

**Status (2026-12-17):** concluída, exceto a base de design system compartilhada.
Evidências e lista de artefatos na seção 12.

Objetivo: permitir que qualquer feature seja construída com isolamento, sessão e
autorização corretos.

#### F0.1 Modelo de tenancy e contexto transacional
- [x] Evoluir `tenants`: `slug`, `status` (`active`/`suspended`/`deleted`), timestamps e
      campos de contato/plano mínimos (`0001_safe_skaar`).
- [x] Criar `tenant_settings` para configurações por tenant.
- [x] Definir como a API resolve o tenant (subdomínio, path, sessão ou header assinado)
      e registrar a decisão em ADR (ADR-002: sessão + hints validados).
- [x] Implementar contexto por transação (`SET LOCAL app.tenant_id`) sem vazamento em pool.
- [x] Criar funções/helpers SQL de RLS e testes de isolamento com IDs conhecidos.
- [x] Criar policy-base para tabelas tenant-scoped e documentar o padrão.

**Aceite:** requisição autenticada do tenant A não lê/grava dados do tenant B, mesmo com
IDs válidos do tenant B; contexto não vaza entre requisições concorrentes.

#### F0.2 Better Auth e identidade
- [x] Configurar Better Auth na API (adapter Drizzle, segredo por ambiente, cookies).
- [x] Implementar login, logout, sessão, renovação e revogação.
- [x] Definir bootstrap seguro do platform owner (seed/configuração protegida, sem senha
      no repositório).
- [x] Implementar guarda de sessão e decorator de identidade.
- [x] Implementar recuperação/definição de senha e verificação de e-mail (se adotada).
      Recuperação/redefinição de senha e definição via convite implementadas; hook de
      verificação de e-mail apenas configurado no Better Auth (não é etapa obrigatória
      no fluxo de convite/bootstrap).
- [x] Bloquear cadastro público de platform owner e qualquer autoelevação.

**Aceite:** platform owner acessa `apps/admin`; usuário de tenant acessa `apps/web`;
sessão revogada perde acesso; nenhum fluxo permite virar platform owner.

#### F0.3 RBAC por permissões
- [x] Catálogo de permissões estáveis em `packages/contracts` (ex.: `teachers.read`,
      `teachers.update`, `agenda.manage.any`, `reports.read`).
- [x] Tabelas `tenant_roles`, `role_permissions`, `tenant_memberships`,
      `membership_roles`.
- [x] Endpoint de permissões efetivas do usuário.
- [x] Guarda/decorator de permissão na API e testes de autorização.
- [x] Invalidação previsível de cache/sessão ao alterar role/permissão.
- [x] Regras de integridade: primeiro admin do tenant, último admin, role em uso,
      permissão desconhecida.

**Aceite:** remover uma permissão entra em vigor sem manter acesso indefinido; roles de
tenant não concedem acesso ao painel global.

#### F0.4 Ciclo de vida de usuários do tenant
- [x] Convite de usuário (token de uso único, expiração, reenvio, cancelamento).
- [x] Listagem com busca, paginação e status.
- [x] Ativação, desativação, reativação e exclusão/anonimização.
- [x] Atribuição/remoção de roles.
- [x] Reset de senha seguro (sem senha fixa).
- [x] Auditoria de todas as ações administrativas.

#### F0.5 Administração de tenants (`apps/admin`)
- [x] CRUD de tenants: criar, editar, suspender, reativar, excluir (soft delete).
- [x] Detalhe do tenant com status, uso e usuários.
- [x] Impedir operação em tenant suspenso/excluído.
- [x] Auditoria de ações do platform owner.

#### F0.6 Padrões da API
- [x] Validação de entrada (DTO/Zod) na fronteira.
- [x] Envelope de erro consistente e sem vazamento de detalhes internos.
- [x] Documentação OpenAPI.
- [x] Paginação, ordenação e filtros padronizados.
- [x] Interceptor de auditoria e logging estruturado.
- [x] Rate limit nas rotas públicas/autenticadas sensíveis.

#### F0.7 Cascas de UI (`apps/web` e `apps/admin`)
- [x] Roteamento, layout autenticado, header/sidebar responsivos.
- [x] Contexto de sessão e permissões no frontend (apenas reflexo da API).
- [x] Tela de login/logout/recuperação.
- [x] Navegação condicionada por permissão.
- [ ] Base de design system compartilhada quando justificável (não implementada; cada
      app mantém CSS próprio e a decisão de design system segue pendente).

#### F0.8 Dados de referência e migrações
- [x] Estratégia de seeds idempotentes (níveis, tipos de aula padrão, roles iniciais).
- [x] Convenção de migrações versionadas e rollback.
- [x] `.env.example` por app, sem segredos.

### Fase 1 — Professores, dados sensíveis e catálogos (P0/P1)

#### F1.1 Modelo de professor
- [ ] `teachers` com `tenant_id`, vínculo 1:1 opcional com membership/usuário.
- [ ] Campos: nome, e-mail, telefone, distrito, nível, certificação, formação.
- [ ] Unicidade de e-mail por tenant (definir escopo).
- [ ] Soft delete e timestamps.

#### F1.2 CRUD administrativo de professores
- [ ] Criar professor com convite de acesso (ou sem acesso, se decidido).
- [ ] Editar, listar, buscar, paginar e excluir.
- [ ] Validação de e-mail, telefone e nível.
- [ ] Feedback de erro consistente na UI.

#### F1.3 Perfil próprio do professor
- [ ] Consultar e editar apenas os próprios dados permitidos.
- [ ] Não permitir alterar nível/certificação/desempenho sem permissão.

#### F1.4 Campos sensíveis
- [ ] Desempenho em sala com permissão dedicada e projeção separada.
- [ ] Endereço com permissão dedicada e projeção separada.
- [ ] Testes garantindo que respostas gerais não incluam campos sensíveis.

#### F1.5 Endereço + CEP
- [ ] CRUD de endereço por professor (1:1).
- [ ] Integração ViaCEP **no servidor** (evitar dependência direta do browser).
- [ ] Validação de CEP/UF e tratamento de indisponibilidade.

#### F1.6 Treinamentos
- [ ] CRUD de treinamentos por professor (nome, data, conteúdo).
- [ ] Admin gerencia; professor lê os seus.

#### F1.7 Tipos de aula
- [ ] Catálogo por tenant (ou global, conforme decisão) com CRUD.
- [ ] Vínculo N:N professor ↔ tipo de aula com unicidade.
- [ ] Atualização transacional do conjunto de tipos do professor.

#### F1.8 Lista de professores
- [ ] Busca por nome/e-mail, filtros (nível, certificação, tipo de aula) e paginação.
- [ ] Badges de nível, certificado e restrito.

### Fase 2 — Agenda (P0, núcleo do produto)

#### F2.1 Modelo de agenda
- [ ] Definir se a agenda é **semana recorrente** (legado) ou **sessões datadas**.
      Registrar decisão em ADR antes de implementar.
- [ ] `schedules` com `tenant_id`, professor, dia, início/fim com minutos, status.
- [ ] Status: `free`, `booked`, `unavailable` (nomes finais em contrato).
- [ ] Consistência: fim > início; faixa permitida; nome do aluno obrigatório quando ocupado.
- [ ] Constraint de não sobreposição por professor/dia (exclusão por intervalo).

#### F2.2 Consulta de agenda
- [ ] Endpoint para agenda própria (`agenda.read.self`).
- [ ] Endpoint para agenda de qualquer professor (`agenda.read.any`).
- [ ] Ordenação por dia/início e agrupamento para a grade.

#### F2.3 Criação e edição
- [ ] Criar horário único e em lote (dias × faixas).
- [ ] Validar conflito entre os novos horários e com os existentes, incluindo livres.
- [ ] Editar status, horário e nome do aluno.
- [ ] Excluir horário com confirmação e auditoria.

#### F2.4 Operações de status
- [ ] Marcar como ocupado com nome do aluno.
- [ ] Liberar horário (limpar aluno).
- [ ] Marcar como indisponível.
- [ ] Rejeitar transições inválidas no servidor.

#### F2.5 Grade semanal (UI)
- [ ] Colunas por dia, cartões por intervalo, cores por status.
- [ ] Modal de edição com status e aluno.
- [ ] Modal de criação em lote com resumo e validação.
- [ ] Responsividade (mobile/tablet/desktop).
- [ ] Estado vazio e estados de erro/carregamento.

#### F2.6 Aviso de restrição
- [ ] Ao marcar aluno, alertar se o professor estiver em lista restritiva.
- [ ] Exibir motivo/observação para quem tem permissão.

#### F2.7 Atividade
- [ ] Registrar último acesso à agenda.
- [ ] Expor última alteração por professor.
- [ ] Painel administrativo de atividade com filtros e status (ativo/recente/ausente/inativo).

#### F2.8 Ferramentas futuras (P2)
- [ ] Copiar agenda de um dia para outro.
- [ ] Templates semanais.
- [ ] Importar/exportar agenda.
- [ ] Histórico de alterações.

### Fase 3 — Busca de disponibilidade (P0/P1)

#### F3.1 Busca simples
- [ ] Filtro por dia e horário com status livre.
- [ ] Filtros de nível e certificação.

#### F3.2 Busca avançada
- [ ] Múltiplos dias e múltiplas faixas de horário.
- [ ] Semântica de cobertura contínua (legado): o professor precisa cobrir toda a faixa
      solicitada com horários livres, em cada dia selecionado.
- [ ] Filtros de desempenho (somente quem tem permissão), tipos de aula e formação.
- [ ] Contagem de horários livres coerente com os filtros.
- [ ] Testes de casos: dia único, vários dias, faixa parcial, faixa contígua, sem resultado.

#### F3.3 Resultados e UI
- [ ] Cards com nome, nível, certificação, formação, distrito (se permitido) e contagem.
- [ ] Badge de professor restrito e ação “ver agenda” conforme permissão.
- [ ] Estados de carregamento, vazio e erro.

#### F3.4 Página pública de disponibilidade
- [ ] Endpoint público com DTO mínimo (sem e-mail, telefone, endereço ou desempenho,
      salvo opt-in explícito).
- [ ] Rate limit e cache.
- [ ] Página em `apps/landing` ou rota pública de `apps/web` (decidir).
- [ ] Contato/WhatsApp como link, sem expor dados sensíveis.

#### F3.5 Performance
- [ ] Índices para `tenant_id`, professor, dia, status e intervalos.
- [ ] Limite de resultados e paginação.
- [ ] Medir consultas com volume representativo.

### Fase 4 — Listas especiais (P1)

#### F4.1 Modelo e tipos
- [ ] `special_lists` com `tenant_id`, professor, tipo, observação e timestamps.
- [ ] Tipos configuráveis por tenant; decidir se `restricted`, `best`, `programa` e
      férias/licença continuam juntos ou em modelos distintos.
- [ ] Unicidade professor + tipo quando fizer sentido.

#### F4.2 CRUD
- [ ] Adicionar, editar observação e remover professor da lista.
- [ ] Listar por tipo com busca e contagem.
- [ ] Auditoria de inclusão/remoção.

#### F4.3 Integrações
- [ ] Badge “bloqueado” em professores e busca.
- [ ] Alerta ao agendar aluno para professor restrito.
- [ ] Regra explícita: lista restritiva **alerta** ou **bloqueia**? (decisão pendente)

#### F4.4 Listas por período (P2)
- [ ] Férias, licença médica e afastamento com data inicial/final.
- [ ] Filtro “ativo hoje” e impacto na busca/agenda.
- [ ] Validação de datas e sobreposição.

### Fase 5 — Perfil, segurança e privacidade (P1)

#### F5.1 Segurança da conta
- [ ] Alterar senha (com senha atual).
- [ ] Encerrar outras sessões.
- [ ] Política de senha e mensagens de erro.

#### F5.2 LGPD — consentimentos
- [ ] Registrar consentimentos com versão do termo, data, IP/user-agent quando aplicável.
- [ ] Revogação e histórico.
- [ ] Tela de privacidade.

#### F5.3 LGPD — exportação
- [ ] Exportar dados do titular em formato legível (JSON/CSV).
- [ ] Excluir dados de terceiros (ex.: nomes de alunos) conforme decisão.
- [ ] Auditar a exportação.

#### F5.4 LGPD — exclusão/anonimização/DSAR
- [ ] Solicitação de exclusão com status e aprovação.
- [ ] Anonimização preservando integridade referencial.
- [ ] Exclusão definitiva com retenção legal definida.
- [ ] Prazo, responsável e trilha de auditoria.

#### F5.5 Auditoria
- [ ] Consulta de logs por platform owner e por admin do tenant (escopo permitido).
- [ ] Filtros por usuário, ação, entidade e período.
- [ ] Dados sensíveis mascarados.

### Fase 6 — Relatórios e analytics (P2)

- [ ] F6.1 Painel de ocupação por professor/período.
- [ ] F6.2 Horários de pico e taxa de ocupação.
- [ ] F6.3 Professores mais ocupados e ociosos.
- [ ] F6.4 Exportação CSV/PDF.
- [ ] F6.5 Definição formal das métricas (janela, fuso, denominador).

### Fase 7 — Notificações e WhatsApp (P2/Futuro)

- [ ] F7.1 Notificações por e-mail (confirmação, lembrete, cancelamento).
- [ ] F7.2 Decisão de provedor WhatsApp (API oficial vs alternativas) e conformidade.
- [ ] F7.3 Modelo de templates, outbox, tentativas, status e webhooks.
- [ ] F7.4 Preferências e opt-in do titular.
- [ ] F7.5 Painel de métricas de entrega.

### Fase 8 — Migração de dados do Supabase (P2, transversal)

- [ ] F8.1 Inventário de tabelas, volumes e campos sensíveis.
- [ ] F8.2 Mapeamento legado → destino, incluindo tenant inicial único.
- [ ] F8.3 Exportação e transformação (profiles, teachers, schedules, listas, tipos,
      treinamentos, endereços, consentimentos, auditoria).
- [ ] F8.4 Identidade: Supabase Auth → Better Auth (definir estratégia de senha/convite).
- [ ] F8.5 Dry-run, reconciliação de contagens e relatório de divergências.
- [ ] F8.6 Cutover, janela de congelamento e rollback documentado.

**Aceite:** nenhum dado fica sem tenant; usuários migrados conseguem entrar por fluxo
seguro; totais reconciliados; rollback testado.

### Fase 9 — Qualidade, segurança e operação (transversal)

- [ ] F9.1 Pirâmide de testes: unitários, integração e e2e dos fluxos críticos.
- [ ] F9.2 Testes de isolamento entre tenants em toda feature.
- [ ] F9.3 CI/CD com `vp check`, testes e build.
- [ ] F9.4 Observabilidade: logs estruturados, métricas, tracing e alertas.
- [ ] F9.5 Backup, restauração e retenção.
- [ ] F9.6 Revisão de segurança (OWASP, rate limit, headers, segredos).
- [ ] F9.7 Teste de carga da busca e da agenda.
- [ ] F9.8 Documentação de operação e ADRs.

## 7. Ordem recomendada de entrega (caminho crítico do MVP)

1. F0.1 tenancy + contexto + testes de isolamento.
2. F0.2 Better Auth + bootstrap do platform owner.
3. F0.3 RBAC + F0.4 usuários do tenant.
4. F0.5 administração de tenants + F0.6 padrões de API + F0.7 cascas de UI.
5. F1 professores/catálogos (com dados sensíveis separados).
6. F2 agenda (modelo, conflito, status, grade).
7. F3 busca (simples, avançada, pública).
8. F4 listas especiais + integração.
9. F5 segurança/LGPD.
10. F6 relatórios, F7 notificações, F8 migração e F9 hardening conforme prioridade.

Cada etapa deve ser um conjunto pequeno de PRs revisáveis, com migração versionada,
testes de isolamento e atualização de contratos.

## 8. Decisões pendentes (bloqueiam ou mudam o desenho)

| ID | Decisão | Impacto | Recomendação |
| --- | --- | --- | --- |
| D-01 | Agenda semanal recorrente **ou** sessões datadas com aluno | Alto: modelo, busca, conflito, relatórios | Decidir antes da F2; legado é semanal recorrente |
| D-02 | Existência de entidade `students` | Alto: agendamento, LGPD, relatórios | Modelar aluno se houver histórico/contato; senão manter texto com validação |
| D-03 | Seleção de tenant (subdomínio, path, sessão) | Alto: auth, cookies, links, SEO | **Resolvida no ADR-002:** seleção pela sessão com hints `X-Tenant-Id`/`X-Tenant-Slug` validados contra vínculos ativos; subdomínios ficam para evolução futura |
| D-04 | Cadastro público vs convite | Médio: onboarding e segurança | Convite para tenants; público apenas para landing |
| D-05 | Lista restritiva alerta ou bloqueia | Médio: regra de negócio | Alerta no MVP; bloqueio configurável depois |
| D-06 | Tipos de aula globais ou por tenant | Médio: catálogo e seeds | Por tenant, com seed padrão |
| D-07 | Fuso horário e definição de semana | Médio: agenda e relatórios | Fixar `America/Sao_Paulo` no MVP e documentar. `tenant_settings.timezone` já nasce com `America/Sao_Paulo`; definição formal da semana permanece pendente para a F2 |
| D-08 | Uso de desempenho em sala | Médio: dado sensível e LGPD | Manter apenas se houver finalidade e permissão clara |
| D-09 | Dados públicos de professores | Alto: privacidade | Somente nome, nível, certificação, formação e horários; contato opt-in |
| D-10 | Provedor de e-mail e WhatsApp | Médio: notificações | E-mail no MVP; WhatsApp após decisão de provedor |
| D-11 | Estratégia de migração de senhas Supabase | Alto: cutover | Convite/reset obrigatório; não migrar hash sem validação |
| D-12 | Retenção e exclusão LGPD | Alto: jurídico | Definir prazos e responsáveis antes da F5 |

## 9. Mapa de roles legados → permissões sugeridas

| Legado | Permissões iniciais sugeridas |
| --- | --- |
| `admin` (gestor do tenant) | `users.*`, `roles.*`, `teachers.*`, `teachers.sensitive.*`, `lesson_types.*`, `agenda.read.any`, `agenda.manage.any`, `special_lists.*`, `search.teachers`, `reports.read`, `audit.read` |
| `teacher` (professor) | `teachers.profile.read.self`, `teachers.profile.update.self`, `agenda.read.self`, `agenda.manage.self`, `search.teachers`, `special_lists.read` (se aplicável) |
| Platform owner | `tenants.*`, `platform_settings.*`, `audit.read.any`; **não** acessa dados de negócio sem impersonação auditada |

Permissões devem ser validadas na API em toda operação; a UI apenas reflete o resultado.

## 10. Definition of Done por feature

- [ ] Contrato/tipos atualizados em `packages/contracts`.
- [ ] Migração Drizzle versionada e reproduzível.
- [ ] `tenant_id` e RLS aplicados quando a tabela for tenant-scoped.
- [ ] Autorização por permissão no servidor, com teste de negação.
- [ ] Teste de isolamento entre tenants (inclusive por ID conhecido).
- [ ] Validação de entrada e erros consistentes.
- [ ] Auditoria para ações sensíveis.
- [ ] Testes unitários/integração/e2e aplicáveis.
- [ ] `vp check` e testes executados e reportados.
- [ ] Documentação/ADR atualizados quando houver decisão estrutural.
- [ ] Sem segredos, dados pessoais reais ou senhas fixas.

## 11. Fora de escopo deste plano

- Reescrever ou apagar o legado.
- Migrar dados antes de definir tenancy, identidade e modelo de agenda.
- Implementar WhatsApp, relatórios ou notificações antes do núcleo de agenda/busca.
- Copiar políticas RLS, roles fixos ou atalhos de autenticação do legado.

## 12. Registro de execução — Fase 0 (2026-12-16/17)

### Contratos e dados de referência
- `packages/contracts` passou a expor catálogo estável de permissões, templates de roles
  de sistema (`admin`, `manager`, `secretary`, `member`), tipos de identidade, tenant,
  convite, paginação, erro, settings e `PermissionKey`, com build próprio.
- `db:seed` idempotente cobre permissões, níveis, tipos de aula, configurações e roles
  de sistema; `bootstrap:owner` cria/promove o platform owner via variáveis de ambiente,
  sem credenciais no repositório.

### Banco, tenancy, RLS e auditoria
- Schema Drizzle com Better Auth (`user`, `session`, `account`, `verification`),
  `tenants` ampliado, `tenant_settings`, `platform_owners`, `permissions`, `tenant_roles`,
  `role_permissions`, `tenant_memberships`, `tenant_invitations`, `membership_roles`,
  `audit_logs`, `levels` e `class_types`.
- Migrações `0000`–`0002` com down SQL em `apps/api/drizzle/rollback/` e script
  `db:rollback` (dry-run e execução confirmada com `--yes`).
- RLS forçada e funções SQL (`app_current_tenant_id`, `app_current_user_id`,
  `app_is_platform`, `app_invitation_token_hash`); contexto por transação via
  `set_config(..., true)` sem vazamento no pool.
- `audit_logs` com interceptor de ações administrativas, registro transacional e
  consulta paginada/filtrada por tenant e por platform owner.

### API, autenticação e RBAC
- Better Auth integrado ao NestJS em `/api/auth/*`, com cookies, CORS de origens
  permitidas, `disableSignUp`, recuperação/redefinição de senha por e-mail (Nodemailer),
  expiração de token, revogação de sessões e `cookieCache` desabilitado.
- `AccessGuard` global default-deny com `@Public`, `@RequireTenant`,
  `@RequirePermission` e `@RequirePlatformOwner`; identidade e permissões efetivas em
  `/api/v1/me` e `/api/v1/me/permissions`, com seleção de tenant em `/api/v1/me/tenants`.
- Endpoints de roles/permissões, convites/membros (convite, reenvio, cancelamento,
  ativação, desativação, reativação, troca de roles, exclusão com anonimização),
  configurações do tenant, auditoria e administração de tenants (criar, listar, detalhar,
  editar, suspender, reativar, excluir) implementados na API.
- Cache de permissões com TTL curto e invalidação explícita, `rbac_version`, regras de
  último admin/role em uso/permissão desconhecida/admin protegido e revogação de sessões
  em desativação, suspensão, exclusão e reset de senha.
- Padrões da API: validação Zod, envelope de erro com `requestId`, Swagger/OpenAPI em
  `/docs`, paginação/ordenação/filtros, rate limit global e específico para auth/convites,
  logger JSON estruturado com redação de segredos e log de requisições.
- Testes: `apps/api/test/rls.integration.test.ts` (isolamento entre tenants por ID
  conhecido, RLS direta, contexto transacional, RBAC/cache, convites, múltiplos tenants,
  suspensão/exclusão, auditoria e convite público) e teste unitário de health.

### Frontends e documentação
- `apps/web`: React Router, layout autenticado, login/logout, recuperação/redefinição de
  senha, aceite de convite, seleção de tenant, membros, roles/permissões, configurações,
  auditoria e navegação/rotas condicionadas por permissão.
- `apps/admin`: React Router, layout autenticado, login/logout, gestão de tenants com
  criação/edição/suspensão/reativação/exclusão, detalhe com uso/usuários e auditoria
  global.
- Testes de UI em `apps/web` e `apps/admin` atualizados; `.env.example` criado para
  `apps/api`, `apps/web`, `apps/admin` e `apps/landing`.
- `README.md`, `.guidelines/context/tech-stack.md` e
  `.guidelines/adr/ADR-002-resolucao-tenant-e-rls.md` atualizados com o desenho e os
  comandos da fase.

### Ainda pendente
- Fases 1–9 (professores, catálogos por tenant, agenda, busca, listas especiais, LGPD,
  relatórios, notificações/WhatsApp e migração de dados).
- Base de design system compartilhada entre os frontends.
- Verificação de e-mail como fluxo obrigatório (hook configurado, não adotado no MVP).
- Observabilidade externa/tracing, hospedagem, CI/CD e decisões de infraestrutura.
