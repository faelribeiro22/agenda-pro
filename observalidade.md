Recomendação (em fases)
Fase 1 — Logging estruturado no backend (maior ROI imediato)

- pino como base: logs em JSON com campos padronizados (level, time, service, reqId, tenantId, message). Isso facilita agregação futura (Loki/ELK, Sentry, etc.).
- Request logging middleware (via pino-http ou middleware customizado no Nest) para capturar método, rota, status, duração e reqId.
- Injetar o logger no Nest (ex.: nestjs-pino ou override do Logger do Nest com pino) — respeitando a regra de lint que proíbe console.
- Redação de segredos: não gravar DATABASE_URL, tokens do Better Auth, etc.
- Melhorar o /health: manter o endpoint leve e adicionar uma verificação opcional de banco (a conexão Drizzle é criada sob demanda, então hoje o health não prova conectividade).
  Fase 2 — Tracing no backend
- OpenTelemetry SDK para Node: @opentelemetry/sdk-node + instrumentações de Express/HTTP e do driver pg (o código usa pg via Drizzle). Drizzle por si não tem instrumentation pronta, mas instrumentar o pg cobre a query.
- Exporter OTLP com endpoint configurável por env (OTEL_EXPORTER_OTLP_ENDPOINT), ou console no dev. Decidir o destino (self-hosted: Grafana Alloy / OpenTelemetry Collector vs SaaS tipo Datadog/Tempo) — isso depende da decisão de hospedagem, que está pendente no projeto.
- Propagar reqId entre logs e traces (contexto do request).
  Fase 3 — Frontend
- Sentry para apps/web e apps/admin (React): captureException, breadcrumbs, performance, source maps. Para apps/landing (TanStack Start SSR) também faz sentido: erros client-side e server-side.
- Web Vitals: medir com web-vitals e enviar ao mesmo backend (Sentry ou endpoint próprio).
- Testes: o Playwright já existe; adicionar reporters list + json/junit para CI.
  Fase 4 — Camada de testes/infra
- Playwright: configurar reporter: ["list", "json", "junit"].
- Vitest já tem reporters configuráveis via Vite+.
- Definir onde os dados vão (não inventar hospedagem — registrar a decisão em ADR, conforme o fluxo do projeto em .guidelines).
  Ordem sugerida

1. pino + request logging na API (visibilidade imediata).
2. OTel tracing no backend (requisições, erros, queries).
3. Sentry nos três frontends.
4. Reporters do Playwright para CI.
   Duas decisões abertas que afetam a arquitetura: (a) destino dos logs/traces (self-hosted vs SaaS) e (b) hospedagem/CI/CD. Seguindo as regras do projeto, essas viriam como ADR em .guidelines/adr/.
   Se quiser, posso começar pela Fase 1 — por exemplo, instalando o pino no apps/api e criando um logger estruturado com request logging.

   Decisão 1: destino dos logs/traces
   O objetivo é: onde os logs estruturados (pino/JSON) e os traces (OpenTelemetry) serão enviados? A boa notícia é que o design pode nascer agnóstico — o exporter só precisa de um endpoint configurável por env.
   Opção A — Self-hosted (mais controle, mais custo de operação)
   Exemplos concretos:

- Grafana Alloy (single binary, ~200 MB): recebe OTLP em :4318, exporta traces/logs/metrics. É o mais simples para começar.
- OpenTelemetry Collector (collector): mais flexível, permite pipelines separados:
- traces → Tempo (tempo:4318 OTLP)
- logs → Loki (loki:3100)
- metrics → Prometheus
- Docker Compose com Alloy + Loki + Tempo, ou uma stack completa (Grafana + Tempo + Loki) em um único repo.
  Exemplo de configuração no apps/api (padrão sugerido, igual ao que já usei):
  OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318 # dev, aponta para o Alloy
  Prós: dados no seu controle, sem custo por GB, ideal para SaaS com dados sensíveis (exigência de isolamento por tenant que o projeto menciona).
  Contras: você precisa operar o pipeline (métricas, retention, alertas).
  Opção B — SaaS (mais simples, menos controle)
  Exemplos concretos:
- Grafana Cloud: usa Alloy ou collector como agente; você não opera nada, paga por uso.
- Datadog: instalar Datadog Agent no host ou usar Datadog SaaS.
- Sentry (para erros/performance): já recomendado para os frontends; pode receber eventos de erro de todos os apps.
- Axiom / Logtail / Tempo Cloud: similares ao Grafana Cloud.
  Exemplo de configuração no apps/api:
  OTEL_EXPORTER_OTLP_ENDPOINT=https://ingest.sentry.io/<project>
  Prós: zero operação, rápido para começar.
  Contras: vendor lock-in, custo por volume, dados fora do seu controle.
  Opção C — Híbrida (recomendada como default)
- Dev/CI: console (já que o projeto tem regra no-console: allow error) ou SaaS trial.
- Produção: self-hosted (Alloy + Tempo/Loki) ou SaaS, escolhido depois.
- Implementação: o endpoint vem de env (OTEL_EXPORTER_OTLP_ENDPOINT), então trocar de destino é só mudar a variável.
  Sugestão prática: Partir com o exporter console (ou SaaS trial) e designar o endpoint via env. Assim a Fase 2 (OTel) pode ser feita sem decisão bloqueante, e a decisão de destino vira um passo de infraestrutura depois.
  Decisão 2: hospedagem / CI/CD
  O projeto ainda não definiu hospedagem nem CI/CD (aparece que seria GitHub, já que há .github). Exemplos concretos por app, considerando a stack real:
  App Stack atual Opções de deploy Observação
  apps/web, apps/admin React + Vite Vercel, Cloudflare Pages/Workers, Fly.io As duas são triviais (build estático + SPA).
  apps/landing TanStack Start (SSR) Vercel (tem adapter oficial), Netlify, Cloudflare TanStack Start tem adapters documentados para Vercel/Netlify.
  apps/api NestJS + Express + pg Railway, Render, Fly.io, AWS (ECS/EKS), ou mesmo Vercel se usar serverless functions Não roda nativamente em Workers/Pages (usa pg/Node). Railway/Render são os mais rápidos para começar.
  PostgreSQL Postgres via Drizzle Neon, Supabase, AWS RDS, self-hosted Neon/Supabase são compatíveis com Drizzle/pg e resolvem a pendência "estratégia de migração de dados e Supabase".
  Exemplo de pipeline (GitHub Actions), respeitando a política do projeto (vp check, testes, builds):
  jobs:
  build:
  runs-on: ubuntu-latest
  steps: - uses: actions/checkout@v4 - uses: pnpm/action-setup@v4 - uses: actions/setup-node@v4
  with: { node-version: 22 } - run: pnpm install --frozen-lockfile - run: vp check - run: vp run -r test - run: vp run -r build
  deploy:
  needs: build
  if: github.ref == 'refs/heads/main'
  steps: - run: vercel deploy --prod # ou wrangler/ railway CLI, conforme a decisão
  env:
  VERCEL_TOKEN: ${{ secrets.VERCEL_TOKEN }}
  Prós/Consdas por opção:
- Vercel/Netlify/Cloudflare: zero ops, ótimos para frontends e landing.
- Railway/Render/Fly/AWS: mais controle, necessário para a API com pg.
- GitHub Actions: simples, já há .github; secrets para tokens de deploy (Vercel, Railway, etc.).
  Sugestão prática: decidir primeiro a API (onde há mais restrição), pois define o Postgres e o pipeline de deploy; os frontends podem ir para Vercel/Cloudflare sem atrito.
  Resumo

1. Destino dos logs/traces: desenhar com endpoint via env; começar com console no dev; escolher depois entre self-hosted (Alloy + Tempo/Loki) e SaaS (Grafana Cloud/Sentry/Datadog). Registre a escolha em ADR.
2. Hospedagem/CI/CD: decidir a API primeiro (Railway/Render/Fly/AWS + Neon/Supabase), e usar GitHub Actions com vp check + testes + builds a cada PR.
   Quer que eu comece implementando alguma dessas partes (por exemplo, o logger pino + request logging na API, já que é o primeiro passo da Fase 1)?
