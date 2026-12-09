# 0006 · Circuito de qualidade: Biome, tsc, Vitest, Playwright com o Edge, gancho de pré-commit sem dependência
Estado: aceita · Reversível: sim

Contexto:
- O circuito de feedback dos agentes precisa rodar rápido neste computador, sem instalar nada fora do projeto.
- Node 24 já existe no computador. O Docker ainda não. O Microsoft Edge já está instalado (é do Windows e o Designer usou para as capturas).
- Baixar os navegadores do Playwright grava fora da pasta do projeto, e isso é porta sem volta.

Opções consideradas:
- Formatação e lint: ESLint + Prettier (mais popular, 2 ferramentas e vários plugins) ou Biome (1 ferramenta, 1 dependência, com regras de React e de hooks).
- Testes de tela: Playwright com navegador baixado, Playwright com o Edge já instalado (`channel: "msedge"`) ou só testes sem navegador.
- Gancho de commit: husky, ou uma pasta `.githooks/` com `git config core.hooksPath`, sem dependência.

Decisão e motivo:
- **Biome** formata e faz lint com uma dependência e uma configuração. **tsc --noEmit** (modo `strict`) checa os tipos de servidor, MCP e tela.
- **Vitest** para os testes de regra, HTTP e MCP. **Playwright** com `channel: "msedge"`, usando o Edge do computador, para o teste de aceitação da tela: assim nenhum navegador é baixado.
- **Gancho** em `.githooks/pre-commit` roda `npm run check` (format, lint, tipos e testes rápidos). O `npm install` liga o gancho pelo script `prepare` (`git config core.hooksPath .githooks`).
- Scripts fixos no `package.json`: `dev`, `build`, `start`, `format`, `lint`, `typecheck`, `test`, `test:e2e`, `check`, `seed`.
- **Dependências só de dev** (cobertas por este ADR, achado do Reviewer no ticket 001): `typescript`, `@types/*` (node, react, react-dom, better-sqlite3), `vite`, `vitest`, `@playwright/test` e `@biomejs/biome`. Servem só para checar, montar e testar; não entram na imagem (`npm ci --omit=dev`). Um `@types/*` novo para uma dependência já aceita não precisa de ADR.

Consequências:
- Os testes nunca tocam nos dados reais: usam banco em memória ou pasta temporária. A cópia de desenvolvimento usa `./.data-dev/` (fora do git).
- O teste ponta a ponta no Docker (subir, gravar, reiniciar, conferir) só roda depois que o usuário instalar o Docker. Até lá, ele fica como NÃO VERIFICADO no M0.
- Se um erro se repetir sem ser pego, acrescenta-se uma regra no Biome ou um teste na costura certa.
