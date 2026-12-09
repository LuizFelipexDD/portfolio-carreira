# Marco 0 · Primeira Entrega de ponta a ponta (tracer bullet)

## Problema
Antes de construir tudo, o time precisa provar que a base funciona no computador do usuário (em Docker, restrição fixa) e que o caminho tela → dados salvos → Painel → IA está de pé.

## Solução
A fatia mais fina do Portfólio de Carreira, no visual da variante C (`docs/design/prototypes/C/index.html` e `docs/design/SYSTEM.md`):
- O usuário sobe o sistema com um comando e abre no navegador.
- Registra uma Entrega pelo botão "+ Registrar" (data e título obrigatórios).
- Vê a Entrega numa lista e o contador "Entregas" do Painel aumenta.
- A Entrega continua lá depois de fechar e abrir de novo.
- A IA (Claude Code) consegue listar as Entregas via MCP.

## Histórias de usuário
1. Como usuário, quero registrar uma Entrega só com data e título, em menos de 2 minutos, para não deixar de registrar.
2. Como usuário, quero ver minhas Entregas numa lista, da mais recente para a mais antiga.
3. Como usuário, quero que o Painel mostre quantas Entregas registrei.
4. Como usuário, quero que meus dados continuem salvos depois de desligar o computador.
5. Como usuário, quero perguntar à IA "quais são minhas entregas?" e ela responder com os meus dados.

## Decisões de implementação (o Arquiteto preenche)
Base: `docs/ARCHITECTURE.md` e ADRs 0001 a 0006.

1. **Fundação.** Um `package.json` (Node 24, `"type": "module"`), TypeScript `strict` com `erasableSyntaxOnly` (o servidor roda `.ts` direto), Biome, Vitest, Playwright (`channel: "msedge"`), `.githooks/pre-commit` → `npm run check`. Acrescentar ao `.gitignore`: `backups/`, `.data-dev/`, `test-results/`, `playwright-report/`. Atualizar `.env.example` com `APP_PORT=3210`, `TZ=America/Sao_Paulo`, `BACKUP_DIR=./backups`.
2. **Docker.** `Dockerfile` em etapas sobre `node:24-bookworm-slim` (instala dependências e compila a tela; a imagem final leva `src/`, `dist/web` e as dependências de produção). `compose.yaml` com um serviço `app`, `container_name: portfolio-carreira`, `ports: "127.0.0.1:${APP_PORT:-3210}:3000"`, volume nomeado `portfolio-data:/data`, `${BACKUP_DIR:-./backups}:/backups`, `restart: unless-stopped` e `healthcheck` em `/api/health`. README com o comando único: `docker compose up -d --build`.
3. **Core (`src/core`).** `openPortfolio({ dataDir })` abre `dataDir/portfolio.db` (WAL, `busy_timeout=5000`, `foreign_keys=ON`) e aplica as migrações. Migração `0001-delivery.sql`, tabela `delivery`: `id INTEGER PRIMARY KEY`, `date TEXT NOT NULL` (AAAA-MM-DD), `title TEXT NOT NULL`, `what_was_done`, `value_delivered`, `challenges`, `how_solved` (TEXT, opcionais, já no banco para o M1), `created_at`, `updated_at`, `deleted_at`. Interface do M0: `deliveries.create(input)`, `deliveries.list({ year? })` (ordem `date` desc, depois `id` desc, sem itens com `deleted_at`) e `dashboard(year)` → `{ counters: { deliveries } }`.
4. **Validação.** Esquema zod `DeliveryInput` no core: `title` com 1 a 200 caracteres após tirar espaços ("Escreva um título para a Entrega."), `date` como data válida AAAA-MM-DD ("Escolha a data da Entrega."). O formato do erro segue a regra 3 do ARCHITECTURE.
5. **HTTP (`src/server`).** `GET /api/health` → `{ ok: true }`. `POST /api/deliveries` → 201 com a Entrega, ou 400 com `fields`. `GET /api/deliveries?year=` → lista. `GET /api/dashboard?year=` → contadores (ano padrão: o atual, no fuso `TZ`). Checagens de Host e Origin do ADR 0005. Serve `dist/web` em `/`.
6. **Tela (`src/web`).** No visual da C: cabeçalho com "+ Registrar", Painel com o contador "Entregas registradas em <ano>" (os outros 3 contadores aparecem como "—", sem dado falso) e a lista de Entregas abaixo, ou em `#entregas`. A gaveta só com "O que você entregou?" (título, foco inicial) e "Quando?" (hoje por padrão), Salvar e Ctrl+Enter, erro em texto e o aviso "Entrega “X” salva em Ns". Os campos opcionais, o seletor de tipo e o relógio ficam para o M1. Depois de salvar e ao voltar o foco à janela, a tela busca os dados de novo.
7. **MCP (`src/mcp/main.ts`).** Servidor stdio do SDK oficial, nome `portfolio`, com uma ferramenta `list_items` (`kind: "delivery"`, `year?` opcional). Devolve as Entregas em JSON e também em texto curto em português. Abre o mesmo `/data` do servidor.
8. **Backup (estratégia do M0).** `src/cli/backup.ts` e `core.backup(backupDir)`: pasta `AAAA-MM-DD_HHMMSS/` com `portfolio.db` (API de backup do SQLite) e `manifest.json`. Roda na partida do servidor e antes de migrações. Mantém 30 cópias. O backup a cada 24 h, os anexos e o restore entram no M1 (ADR 0003).
9. **Seed.** `npm run seed` grava 5 Entregas com "(exemplo)" no título, só em `./.data-dev/`. Recusa rodar se `dataDir` for `/data`.
10. **Conexão do Claude Code (para o README).** `claude mcp add --scope user --transport stdio portfolio -- docker exec -i portfolio-carreira node src/mcp/main.ts`. Nada de `.mcp.json` no projeto.

## Decisões de teste (o Arquiteto preenche)
Uma costura por ticket. Os testes passam pela interface pública, nunca pelo SQL nem por funções internas. Nenhum teste toca no volume real.

| História | Costura | Teste de aceitação |
|---|---|---|
| 1 · Registrar só com data e título | Tela (Playwright + Edge, contra `npm run dev` com pasta temporária) | Clicar "+ Registrar", digitar o título, salvar com a data de hoje: o aviso aparece e a Entrega surge na lista. Salvar sem título mostra "Escreva um título para a Entrega." e não grava. |
| 2 · Lista da mais recente para a mais antiga | Core (Vitest, banco em memória) | Criar Entregas de 2026-03-01, 2026-11-20 e 2026-11-20: `list()` devolve as de 20/11 primeiro (entre elas, a criada por último vem antes) e a de 01/03 por último. Uma com `deleted_at` não aparece. |
| 3 · Contador do Painel | HTTP (`app.inject`) | Ao fazer `POST` de 2 Entregas em 2026 e 1 em 2025, `GET /api/dashboard?year=2026` retorna `deliveries: 2`. Validação: `POST` sem título → 400 com `fields.title`. Segurança: `Host: evil.com` → 403; `POST` com `Origin` de outro site → 403. |
| 4 · Continua salvo depois de desligar | Core (pasta temporária) + roteiro Docker (HITL) | Abrir o core, criar, fechar, abrir de novo na mesma pasta: a Entrega continua lá. No Docker (depois da instalação): `docker compose up -d`, registrar, `docker compose down` (sem `-v`), `up -d` de novo e conferir. |
| 5 · IA lista as Entregas | MCP (Vitest + `InMemoryTransport` + `Client`) + conexão real (HITL) | Criar 2 Entregas pelo core; `listTools` mostra `list_items`; `callTool list_items {kind:"delivery"}` devolve as 2 com título e data. No real: Claude Code com o servidor ligado responde "quais são minhas entregas?" com a Entrega registrada pela tela. |
| Backup | Core (pasta temporária) | `backup()` cria a pasta com `portfolio.db` que abre e tem as mesmas Entregas. Com 31 backups, o mais antigo é removido. |

- Circuito: `npm run check` (Biome, `tsc --noEmit`, Vitest) no gancho de pré-commit. `npm run test:e2e` fica fora do gancho por ser mais lento; o Tester roda antes do PASS.
- O que só se verifica com o usuário (HITL): o roteiro Docker da história 4 e a conexão real da história 5. Enquanto o Docker não estiver instalado, ficam NÃO VERIFICADO no relatório.

## Fora de escopo
Demais seções (Resultados, Feedbacks, Cursos, Competências, Avaliações, PDI, Lixeira), resumo mensal, anexos, editar e apagar, criação pela IA. Entram nos marcos seguintes.

## Notas
- Marcos previstos depois deste (a detalhar): M1 · todas as seções e o Painel completo; M2 · IA via MCP completa (ler, criar, editar, apagar com Lixeira) no Claude Code e no Claude Desktop.
- Docker não está instalado neste computador: instalar é porta sem volta e passo do usuário (roteiro do PM).
