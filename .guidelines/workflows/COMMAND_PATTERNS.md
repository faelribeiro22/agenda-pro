# Padrões de comandos

O repositório pode ainda não conter workspace ou Vite+ configurado. Primeiro inspecione `package.json`, arquivos de workspace, instalação e versão de `vp`; use somente comandos confirmados.

## Dependências e pacotes

- Use `pnpm` para instalar e gerenciar dependências.
- Não use `npm` ou `bun` como gerenciadores.

## Execução, build e checks

- Use `vp` para desenvolvimento, build e validações.
- Exemplos conceituais: `vp build`, `vp check` — execute apenas se suportados pela versão/configuração encontrada e se os scripts necessários existirem.
- Inspecione scripts antes de executar; não invente `vp` subcommands.

## Antes de reportar

- Informe o comando exato executado e seu resultado.
- Diferencie check não executado de check com falha.
- Não afirme testes, lint, typecheck ou build sem execução real.
