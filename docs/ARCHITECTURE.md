# Arquitetura · Portfólio de Carreira

> Mantido pelo Arquiteto. Curto de propósito: o porquê de cada escolha está nos ADRs (`docs/adr/`).

## Visão geral

Um único container (`app`) roda o servidor da tela. O servidor MCP roda dentro do mesmo container quando o Claude se conecta. Os dois usam o mesmo módulo de regras (`src/core`), que é o único a tocar no banco SQLite e nos anexos.

```mermaid
flowchart LR
  U[Navegador<br/>localhost:3210] -->|HTTP só 127.0.0.1| S[src/server<br/>Fastify + tela compilada]
  CC[Claude Code] -->|docker exec -i, stdio| M[src/mcp<br/>ferramentas da IA]
  CD[Claude Desktop] -->|docker exec -i, stdio| M
  S --> C[(src/core<br/>regras + Lixeira + Painel)]
  M --> C
  C --> V[(volume portfolio-data<br/>/data/portfolio.db<br/>/data/attachments)]
  C -->|backup diário| B[pasta do Windows<br/>BACKUP_DIR → /backups]
```

## Mapa de pastas (alvo do M0)

```
src/
  core/            módulo profundo: interface pública em index.ts (openPortfolio)
    migrations/    NNNN-slug.sql, aplicadas em ordem (PRAGMA user_version)
    schemas.ts     esquemas zod de cada tipo (usados pela tela e pela IA)
  server/          adaptador HTTP (Fastify): /api/*, serve dist/web, checagens de Host/Origin
  mcp/             adaptador MCP (stdio): main.ts e as ferramentas
  cli/             backup.ts, restore.ts, seed.ts
  web/             tela em React + Vite (segue docs/design/SYSTEM.md e o protótipo C)
tests/
  e2e/             Playwright com o Edge (channel msedge)
.githooks/         pre-commit → npm run check
Dockerfile · compose.yaml · .dockerignore · .env.example · README.md
```

Testes de regra, HTTP e MCP ficam ao lado do código (`*.test.ts`).

## Como rodar

| O quê | Comando | Onde |
|---|---|---|
| Subir para uso real | `docker compose up -d --build` e abrir http://localhost:3210 | Usuário (Docker) |
| Parar | `docker compose stop` | Usuário |
| Backup na hora | `docker exec portfolio-carreira node src/cli/backup.ts` | Usuário |
| Restaurar | `docker compose stop` · `docker compose run --rm app node src/cli/restore.ts /backups/<pasta>` · `docker compose up -d` | Usuário |
| Instalar dependências | `npm install` (também liga o gancho de pré-commit) | Time (Node 24 do Windows) |
| Desenvolver | `npm run dev` (dados em `./.data-dev/`) | Time |
| Checar tudo | `npm run check` (format, lint, tipos, testes) | Time e gancho |
| Teste de aceitação | `npm run test:e2e` | Time |
| Dados de exemplo | `npm run seed` (só em `./.data-dev/`; recusa o banco real) | Time |

Configuração em `.env` (copiar de `.env.example`): `APP_PORT=3210`, `TZ=America/Sao_Paulo`, `BACKUP_DIR=./backups`. Não há segredos.

## Regras do código

1. **Só `src/core` toca no banco e nos anexos.** `server` e `mcp` são adaptadores finos: validam a entrada com os esquemas do core, chamam o core e formatam a saída.
2. **A interface do core é pequena.** `openPortfolio({ dataDir })` devolve operações por tipo (`create`, `get`, `list`, `update`, `remove`, `restore`) mais `dashboard(year)` e `backup()`. Detalhes internos (SQL, nomes de tabela) não saem do core.
3. **Erros de validação** saem do core em português e com o campo: `{ code: "validation", fields: { title: "Escreva um título para a Entrega." } }`. A tela e a IA mostram a mesma mensagem.
4. **Apagar nunca apaga:** preenche `deleted_at` (Lixeira, 30 dias). A remoção definitiva é só a limpeza automática.
5. **Datas** do usuário em `AAAA-MM-DD`. Momentos do sistema em ISO UTC.
6. **Dados reais só no container.** Agentes do time nunca gravam no container `portfolio-carreira`, nunca criam `.mcp.json` no projeto e usam `./.data-dev/` ou banco em memória.
7. **Sem internet na tela:** sem CDN, fontes externas ou análises de uso.
8. Dependência nova ou serviço novo: só com ADR.

## Nomes no código

O código é em inglês (TEAM.md), mas cada nome corresponde a um termo do GLOSSARY. Use sempre esta tabela (sugestão ao PM: copiar a coluna para o GLOSSARY).

| Termo (GLOSSARY) | Nome no código | `kind` no MCP |
|---|---|---|
| Entrega | `Delivery` | `delivery` |
| Resultado | `Outcome` (evita conflito com o tipo `Result`) | `outcome` |
| Feedback · Elogio · Ponto de melhoria | `Feedback` · `praise` · `improvement` | `feedback` |
| Curso · Certificado | `Course` · `Certificate` | `course` |
| Competência (técnica, comportamental) | `Competency` (`technical`, `behavioral`) | `competency` |
| Ferramentas e linguagens | `tags` (= `Competency` técnica) | — |
| Evidência | `Evidence` | — |
| Avaliação | `Appraisal` | `appraisal` |
| PDI · Ação do PDI | `Pdi` · `PdiAction` | `pdi` · `pdi_action` |
| Curto / Médio / Longo prazo | `PdiTerm`: `short`, `medium`, `long` | — |
| Painel | `Dashboard` | — |
| Lixeira | `Trash` | — |
| Anexo | `Attachment` | — |

## Costuras de teste

| Costura | O que se testa ali | Como |
|---|---|---|
| Interface do `core` | Regras: validação, ordem, contagens do Painel, Lixeira, backup | Vitest, banco em memória ou pasta temporária |
| HTTP (`src/server`) | Contrato da API, Host/Origin, códigos de erro | Vitest + `app.inject()` do Fastify |
| MCP (`src/mcp`) | Ferramentas, esquemas, mensagens para a IA | Vitest + `InMemoryTransport` e `Client` do SDK |
| Tela de ponta a ponta | Histórias do usuário | Playwright com o Edge contra `npm run dev` |
| Docker | Sobe, grava, reinicia, os dados continuam | Roteiro manual (HITL) até haver Docker |

## Decisões-chave

- [0001 · Stack](adr/0001-stack.md): TypeScript em Node 24, Fastify, React com Vite, um container.
- [0002 · Banco e Lixeira](adr/0002-banco-sqlite-e-lixeira.md): SQLite (better-sqlite3), migrações SQL, apagar = marcar.
- [0003 · Dados, anexos e backup](adr/0003-dados-anexos-e-backup.md): volume do Docker, backup diário numa pasta do Windows, 30 cópias.
- [0004 · MCP e conexão do Claude](adr/0004-mcp-e-conexao-claude.md): stdio via `docker exec`, mesmo core, escopo de usuário no Claude Code.
- [0005 · Segurança local](adr/0005-seguranca-local.md): só 127.0.0.1, checagem de Host e Origin, sem login.
- [0006 · Qualidade e testes](adr/0006-qualidade-e-testes.md): Biome, tsc, Vitest, Playwright com Edge, gancho sem dependência.

## Pré-requisitos no computador do usuário

Verificado em 2026-12-09: Node 24.14, Git 2.53, Claude Code 2.1.337, Claude Desktop (Microsoft Store), WSL 2.6.3, virtualização ligada. Falta só o **Docker Desktop** (detalhes no retorno ao PM e em `docs/specs/proposta-tickets-M0-M2.md`).
