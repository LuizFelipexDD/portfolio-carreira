# 0001 · Stack: TypeScript em Node 24, Fastify, React com Vite, um único container
Estado: aceita · Reversível: sim (custo alto depois do M1)

Contexto:
- Projeto pessoal, 1 usuário, uso só local. O usuário delegou a escolha: "priorizando o que for mais simples de rodar aqui".
- Restrição fixa: "Gostaria de rodar em docker." A IA é "Claude code e claude desktop" via MCP.
- Fatos do computador (verificados em 2026-12-09): Windows 11 Home (build 26300), 16 GB de RAM, Node v24.14.0, npm 11.11.0, Git 2.53 e Claude Code 2.1.337 já instalados. Docker não instalado.
- O SDK oficial de MCP mais usado é o de TypeScript. O protótipo escolhido (C) é HTML e JavaScript.

Opções consideradas:
1. TypeScript de ponta a ponta (Node 24 + Fastify + React/Vite). Uma linguagem, um SDK de MCP oficial, o time já domina.
2. Python (FastAPI + FastMCP) com interface em HTML e htmx. Simples no servidor, mas são duas linguagens e a tela do protótipo C tem bastante interação (gaveta, etiquetas, seletores).
3. HTML e JavaScript puros, sem framework na tela. Menos dependências, mas 7 seções com formulários viram código repetido difícil de testar.

Decisão e motivo:
- Opção 1. Uma só linguagem para tela, servidor e MCP, com checagem de tipos em tudo e as regras escritas uma vez só.
- **Node 24 LTS** roda TypeScript direto (`node arquivo.ts`, testado neste computador em 2026-12-09), então o servidor não tem etapa de build. Use só sintaxe "apagável" (`erasableSyntaxOnly`: sem `enum`, sem `namespace`).
- **Fastify 5** para a API HTTP e para servir a tela já compilada. **React 19 + Vite** para a tela; o Vite só compila a parte da tela.
- **zod** valida os dados. O SDK de MCP já depende dele, então a mesma regra serve à tela e à IA.
- **Um pacote só** (um `package.json`), sem monorepo. **Um container só** (`app`), uma porta só.
- Sem biblioteca de rotas nem de estado no M0: rotas por `#hash`, como no protótipo. Só se adiciona com ADR.

Consequências:
- Dependências de execução previstas: fastify, @fastify/static, @fastify/multipart (M1, anexos), better-sqlite3 (ADR 0002), @modelcontextprotocol/sdk, zod, react, react-dom. Qualquer outra precisa de ADR.
- Imagem Docker baseada em `node:24-bookworm-slim`. As dependências são instaladas dentro do container, nunca copiadas do Windows (`.dockerignore` com `node_modules`).
- O time desenvolve e testa com o Node que já existe no computador. O usuário roda pelo Docker. Os dois usam o mesmo Node 24.
