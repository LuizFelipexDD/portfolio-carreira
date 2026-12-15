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

## Mapa de pastas

```
src/
  core/            módulo profundo: interface pública em index.ts (openPortfolio)
    migrations/    NNNN-slug.sql, aplicadas em ordem (PRAGMA user_version)
    schemas.ts     esquemas zod de cada tipo (usados pela tela e pela IA)
  server/          adaptador HTTP (Fastify): /api/*, serve dist/web, checagens de Host/Origin
  mcp/             adaptador MCP (stdio): main.ts e as ferramentas
  cli/             backup.ts, seed.ts (restore.ts: planejado)
  web/             tela em React + Vite (segue docs/design/SYSTEM.md e o protótipo C)
  testing/         bancos de versões antigas para testar migração (v1, v2...)
scripts/           docker-rehearsal.ts: ensaio de atualização no Docker, só nomes m2-ensaio* (ticket 201)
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
| Restaurar | planejado: `restore.ts` ainda não existe | — |
| Instalar dependências | `npm install` (também liga o gancho de pré-commit) | Time (Node 24 do Windows) |
| Desenvolver | `npm run dev` (dados em `./.data-dev/`) | Time |
| Checar tudo | `npm run check` (format, lint, tipos, testes) | Time e gancho |
| Teste de aceitação | `npm run test:e2e` | Time |
| Dados de exemplo | `npm run seed` (só em `./.data-dev/`; recusa o banco real) | Time |
| Ensaio de atualização | `npm run rehearse:docker -- --from <ref> --to <ref>` (relatório em `.tmp/m2-ensaio/`) | Tester, fim do marco |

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
9. **Tipos simples** (Feedback, Curso; Resultado até o M6, no M7 vira campo da Entrega, planejado, ADR 0011) usam a base `src/core/records.ts` + rotas e tela genéricas; cada tipo novo entra com configuração e uma linha em `TRASHABLE`. Migração: um número por ticket, reservado no marco e integrado em ordem (M6: 601 = 0007, 602 = 0008, 603 = 0009; ADR 0008; M7: 701 = 0010, 702 = 0011; M8, planejado: 802 = 0012, `pdi_action.done_on`).
10. **IA (MCP) só lê, por uma ferramenta:** `list_items` com `kind` = `delivery | feedback | course | outcome | pdi`, montada por uma tabela `kind → listar + formatar` em `src/mcp` sobre os `list`/`get` do core. Até 100 itens ou 30.000 caracteres, com `truncated` e `total`. Substitui, para leitura, a lista de ferramentas planejada no ADR 0004; ferramentas de escrita só em marco próprio (ticket 404). **Planejado no M6 (ADR 0010):** `create_item`, `update_item`, `delete_item` e `restore_item` por `kind`, com cópia própria em `backups/ia/` (1 por hora, 10 guardadas), sem apagar de verdade e sem anexos.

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
| Docker | Atualiza de uma versão para outra sem perder nada | `scripts/docker-rehearsal.ts` (nomes temporários) e roteiro HITL do usuário |

## Decisões-chave

- [0001 · Stack](adr/0001-stack.md): TypeScript em Node 24, Fastify, React com Vite, um container. [0002 · Banco e Lixeira](adr/0002-banco-sqlite-e-lixeira.md): SQLite (better-sqlite3), migrações SQL, apagar = marcar.
- [0003 · Dados, anexos e backup](adr/0003-dados-anexos-e-backup.md): volume do Docker, backup diário numa pasta do Windows, 30 cópias.
- [0004 · MCP e conexão do Claude](adr/0004-mcp-e-conexao-claude.md): stdio via `docker exec`, mesmo core, escopo de usuário no Claude Code.
- [0005 · Segurança local](adr/0005-seguranca-local.md): só 127.0.0.1, checagem de Host e Origin, sem login (anexos abrem `inline`, ADR 0009). [0006 · Qualidade e testes](adr/0006-qualidade-e-testes.md): Biome, tsc, Vitest, Playwright com Edge.
- [0007 · Evolução do banco](adr/0007-evolucao-do-banco.md): migrações só aditivas, cópia obrigatória antes, só o servidor migra.
- [0008 · Competências e Avaliações](adr/0008-competencias-e-avaliacoes.md) · [0009 · Anexos](adr/0009-anexos.md) · [0010 · IA grava](adr/0010-ia-grava.md): M6, planejados. [0011 · Resultado na Entrega](adr/0011-resultado-na-entrega.md): M7, planejado.

## Ambiente do usuário

> Estado técnico do computador do usuário, mantido pelo Arquiteto. O `STATUS.md` só aponta para cá. Conferido em 2026-12-10 (fim do M5).

- **Computador:** Windows 11 Home, 16 GB, WSL 2.6.3, virtualização ligada. Node 24.14, Git 2.53, Claude Code 2.1.337, Claude Desktop (Microsoft Store).
- **Docker:** Docker Desktop 29.10.1, Compose v5.8.1, em `%LOCALAPPDATA%\Programs\DockerDesktop\resources\bin` (no PATH do usuário). Abre sozinho com o Windows (entrada Run do usuário). Contexto `desktop-linux`.
- **Sistema real:** container `portfolio-carreira`, volume `portfolio-data`, cópias em `C:\PortifolioCarreira\backups`, endereço http://localhost:3210. Claude Code conectado pelo MCP `portfolio` (escopo de usuário). Roda a main do fim do M5 (código de `b4b58d9`, igual em `7279345`; a tela inclui `/theme.js` em `dist/web`), banco na versão 6 (Entregas, PDI com Objetivos, Feedbacks, Cursos, Resultados). Atualizado pelo usuário pelo `docs/roteiro-504.md` em 2026-12-10, que confirmou tudo funcionando; a versão 6 vem do `manifest.json` das cópias (desde `2026-12-10_182926`), não foi lida no banco. Agentes nunca mexem nesses nomes nem rodam compose up neles (TEAM.md, "Docker").
- **Problemas conhecidos:**
  - Janela "Docker Desktop - Filesharing": na 1ª vez que uma pasta do Windows é montada, o Docker pergunta se pode usá-la, e o comando fica parado, sem mensagem, até alguém clicar Yes. Pasta já liberada não pergunta de novo. Testes com `/backups` montado: reaproveite uma pasta em `.tmp/` já liberada.
  - Reabrir o Docker Desktop religa o container que estava lá e ele faz uma cópia comum. Numa atualização, a cópia de antes da migração é a que tem a hora de depois do `compose up` (ex.: 154545 foi a religada, 154627 a de antes da migração).
  - Docker fechado (`failed to connect to the docker API`) ou motor parado ("missing shared directory", causa não investigada): abrir ou reiniciar o Docker Desktop e esperar "Engine running".
  - Ensaio em outra porta: passe `-e APP_PORT=<porta>` (senão a checagem de Origin recusa) e `-e BACKUP_DIR=/data/backups` (cópias no volume, sem Filesharing). No Git Bash, `MSYS_NO_PATHCONV=1` evita que `/data/...` vire caminho do Windows.
  - Escrita simultânea pela tela e pela IA no mesmo banco: não testada (WAL, `busy_timeout` 5000). Hoje a IA só lê; o 604 prova com dois processos.
