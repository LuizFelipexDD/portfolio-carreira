# 201 · Feedbacks completos e contador no Painel
Marco: 2 · Rótulo: AFK · Bloqueado por: nada · Risco: sim

## Resultado para o usuário
Menu novo "Feedbacks". O usuário registra um Feedback (data, de quem veio, contexto, o que foi dito, Elogio ou Ponto de melhoria), vê a lista (mais recente primeiro), edita e apaga. O Painel mostra o número de Feedbacks no lugar do "—". Apagados vão para a Lixeira e voltam por 30 dias.
Além disso, o projeto ganha um script guardado de ensaio no Docker (nomes temporários `m2-ensaio*`), que o 204 vai usar.

## Critérios de aceite (Dado/Quando/Então)
1. Dado o formulário de Feedback, quando o usuário preenche data e "o que foi dito" e salva, então o Feedback aparece no topo da lista (ou na posição da data) e o contador do Painel sobe.
2. Quando ele salva sem data ou sem "o que foi dito", então vê aviso em português e nada é salvo.
3. Quando ele não escolhe o tipo, então o Feedback fica como Elogio. Quando escolhe Ponto de melhoria, a lista mostra o tipo certo.
4. Quando ele edita e salva, então a lista mostra o valor novo.
5. Quando ele apaga e confirma, então o Feedback some da lista e do contador e aparece na Lixeira como "Feedback". Cancelar não muda nada.
6. Quando ele restaura da Lixeira, então o Feedback volta igual, para a lista e para o contador.
7. Dado um banco da versão do M1 com dados, quando o sistema liga com a versão nova, então nada se perde (migração com cópia antes).
8. Dado o script de ensaio, quando rodado, então sobe e derruba um container e um volume `m2-ensaio*` sem tocar em `portfolio-carreira`, `portfolio-data` ou `backups/`.

## Riscos e cuidados
Toca em dados reais do usuário? **Sim**: tabela nova de Feedbacks no banco real (migração) e tipo novo na Lixeira (apagar de vez após 30 dias).
Em cópias de segurança? **Sim**: migração só depois da cópia (ADR 0007).
No Docker do usuário? **Sim, só o script de ensaio**: usa apenas nomes `m2-ensaio*`; nunca o container, o volume ou `backups/` reais.
A IA grava algo? Não. Migração? Sim, só aditiva.
Toca em ticket aberto ao mesmo tempo? Sim, com 202 e 203: `core/index.ts`, `server/app.ts`, `web/App.tsx`, `web/api.ts`, `trash.ts`, Painel e número da migração. Regras técnicas abaixo (Arquiteto).
Cuidados de tela (fixo, `docs/TEAM.md`): foco volta ao botão de origem ao fechar janela; Tab preso dentro da janela aberta (fundo inerte); foco e lista mantidos quando a API falha, com aviso em português; seletores de teste com `exact`; texto de erro em português, como em `docs/design/SYSTEM.md`; contas e constantes vêm do core.

Regras técnicas (Arquiteto; ADR 0002, 0005, 0007). **Roda sozinho, antes de 202 e 203** (ele cria a base que os dois usam):
1. **Migração `0003-feedback.sql`, só aditiva.** Números reservados no M2: 201 = 0003, 202 = 0004, 203 = 0005. Tabela `feedback (id INTEGER PRIMARY KEY, date TEXT NOT NULL, giver TEXT, context TEXT CHECK (context IN ('one_on_one','appraisal','informal')), said TEXT NOT NULL, type TEXT NOT NULL DEFAULT 'praise' CHECK (type IN ('praise','improvement')), created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT)` e índice em `date` com `WHERE deleted_at IS NULL`. Nenhum `ALTER` em `delivery`, `pdi` ou `pdi_action`.
2. **Teste de sequência:** um teste do core confere que os arquivos de migração vão de 0001 a N, sem buraco nem número repetido. Protege 202 e 203, que rodam em paralelo.
3. **Base reutilizável para tipos simples** (202 e 203 só configuram). Core: `src/core/records.ts`, `defineRecordKind({ table, columns, schema, orderBy })` devolve `create`, `list`, `update`, `remove`, `count`, com as mesmas regras da Entrega: apagar só marca (`WHERE deleted_at IS NULL`), editar ou apagar item na Lixeira devolve null (404), erros do zod em português por campo, ordem `date DESC, id DESC`. Nomes de tabela e coluna só de constantes do código. HTTP: um registrador genérico `/api/<plural>` (GET, POST, PUT `/:id`, DELETE `/:id`), atrás do gancho do ADR 0005 sem afrouxá-lo. Tela: uma lista e uma gaveta genéricas guiadas por uma lista de campos (texto, texto longo, data, escolha, número), com os cuidados de tela feitos uma vez só. **Entrega e PDI não mudam** (`RecordDrawer.tsx`, `Deliveries.tsx`, `Pdi.tsx` intactos).
4. **Lixeira:** uma linha em `TRASHABLE`: `{ kind: "feedback", table: "feedback", title: "said" }`. O campo novo `title` diz qual coluna vira o título (Entrega e Ação do PDI usam `title`). Regras 3 a 6 do ticket 101 valem iguais: `DELETE` só no `purge`, purge só no servidor e só depois da cópia da partida. Rótulo "Feedback".
5. **Painel:** `dashboard(year)` ganha `counters.feedbacks`, contado no core (só sem `deleted_at`), sem filtro de ano (decisão do PM). A tela só mostra o número.
6. **MCP e backup não mudam:** `list_items` segue só com Entregas; `backup.ts` e o `manifest.json` ficam iguais (o roteiro do 204 lê `schemaVersion`).
7. **Script de ensaio Docker `scripts/docker-rehearsal.ts`** (Node 24, sem dependência nova; `npm run rehearse:docker -- --from <ref> --to <ref>`; fora do `npm run check`):
   a. Todo nome vem do prefixo fixo `m2-ensaio`: container `m2-ensaio-app`, volume `m2-ensaio-data`, imagens `m2-ensaio-from` e `m2-ensaio-to`, worktrees `.tmp/wt/m2-ensaio-from` e `-to` (`git worktree add --detach`). O script recusa nome sem o prefixo, nunca chama `docker compose` e nunca cita `portfolio-carreira`, `portfolio-data` ou `backups/`.
   b. Antes: para com mensagem se o Docker estiver fechado, se a porta 3399 estiver ocupada ou se já houver recurso `m2-ensaio*` (`--cleanup-only` limpa só esses). Tira uma "foto": `docker ps -a`, `docker volume ls`, `docker images` (nomes e IDs) e a lista de `backups/` (nome, tamanho, data).
   c. Sobe `from` no volume, `-p 127.0.0.1:3399:3000 -e APP_PORT=3399 -e BACKUP_DIR=/data/backups` (cópias dentro do volume: nenhuma pasta do Windows montada, sem a janela Filesharing). Grava pela API, com Host e Origin `localhost:3399`: 2 Entregas, 1 Ação do PDI e 1 Entrega na Lixeira. Guarda as respostas dos GET.
   d. Troca para `to` (`docker build --no-cache`) no mesmo volume e confere: log com "Cópia feita antes de atualizar o banco"; `manifest.json` dessa cópia com o `schemaVersion` antigo; GET de antes idênticos, Lixeira inclusa; para cada tipo novo da lista `NEW_KINDS` do script, a rota responde 200 e aceita 1 item; contadores novos são números. O 201 põe `feedback` nessa lista; 202 e 203 acrescentam uma linha cada.
   e. Caminho de volta (ADR 0007): sobe `from` de novo sobre o volume migrado; `GET /api/deliveries` continua igual.
   f. Limpeza num `finally`, mesmo com erro: remove container, volume, imagens e worktrees `m2-ensaio*` e roda `git worktree prune`. Tira a foto de novo e falha se ela diferir da primeira ou se sobrar algo `m2-ensaio*`.
   g. Relatório em `.tmp/m2-ensaio/report.md`; sai com código 0 só se tudo passou.

**Como o Tester prova:**
- Migração: helper novo `src/testing/v2-database.ts` monta, em `.tmp/`, um banco da versão 2 (só com `0001` e `0002` .sql) com Entregas, PDI com Ação e um item na Lixeira. O servidor parte: cópia antes com `schemaVersion: 2`, `user_version` vira 3, linhas antigas idênticas campo a campo. Com a cópia forçada a falhar, o banco fica na 2 e sem a tabela `feedback`.
- Core: obrigatórios com mensagem em português; tipo padrão Elogio; contexto fora da lista recusado; ordem por data; editar ou apagar item na Lixeira dá 404; restaurar devolve a linha idêntica, exceto `updated_at`; purge com relógio falso (30 dias + 1 s sai, 29 dias e 23 h fica); contador ignora a Lixeira.
- HTTP: rotas novas recusam Host e Origin errados como as da Entrega. MCP: `list_items` igual ao do M1.
- Tela: critérios 1 a 6 e cuidados de tela, na E2E_PORT.
- Script: roda uma vez com `--from 951be29 --to <HEAD do 201>`; relatório em `docs/specs/tests/201.md`, com a foto de antes igual à de depois. Testes conferem que `backups/` não muda.

## Decisões já tomadas
`docs/specs/M2.md` (Decisões); `docs/PROJECT.md`; `docs/design/SYSTEM.md`.

## O que ler
docs/TEAM.md, este ticket, docs/specs/M2.md, docs/design/SYSTEM.md e o protótipo do Designer do M2 (quando existir). Técnicos: ADR 0002, 0005, 0007; `src/core/index.ts`, `src/core/trash.ts`, `src/server/app.ts`, `src/web/Deliveries.tsx`, `src/web/RecordDrawer.tsx`, `src/web/Dashboard.tsx`, `src/web/api.ts`, `src/web/App.tsx`; `docs/roteiro-104.md` e `docs/specs/tests/104.md` (como o ensaio foi feito à mão).

## Onde testar (costuras)
Core (migração sobre banco da versão do M1, Lixeira), HTTP e tela (E2E_PORT da delegação). Script de ensaio: rodado uma vez pelo Tester, com limpeza provada.

## Fora de escopo
Competências citadas no Feedback; "Feedbacks recentes" no Painel; a IA ver Feedbacks; anexos.
