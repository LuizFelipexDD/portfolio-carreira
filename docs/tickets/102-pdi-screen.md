# 102 · Tela PDI: 3 blocos, objetivo e Ações
Marco: 1 · Rótulo: AFK · Bloqueado por: nada · Risco: sim

## Resultado para o usuário
Um item "PDI" na navegação abre a tela com 3 colunas: Curto prazo (até 6 meses), Médio prazo (6 a 18 meses) e Longo prazo (mais de 18 meses). Em cada bloco o usuário escreve um objetivo e adiciona Ações com "+ Nova Ação do PDI". Cada Ação tem título, prazo e situação (A fazer, Em andamento, Feita) e pode ser editada ou apagada. Cada bloco mostra a sua barra de progresso.

## Critérios de aceite (Dado/Quando/Então)
1. Dado um PDI vazio, quando o usuário abre a tela, então vê os 3 blocos com um convite para escrever o objetivo.
2. Quando ele escreve e salva o objetivo de um bloco, então o objetivo continua lá depois de recarregar a página e depois de desligar e ligar o sistema.
3. Quando ele cria uma Ação com título e prazo, então ela aparece no bloco, como A fazer, ordenada por prazo.
4. Quando ele cria uma Ação sem título ou sem prazo, então vê um aviso e nada é salvo.
5. Quando ele muda a situação para Feita, então a barra do bloco sobe: feitas ÷ total do bloco.
6. Quando ele edita uma Ação, então vê o valor novo. Quando ele apaga e confirma, então a Ação vai para a Lixeira (a mesma do ticket 101) e sai da conta da barra.
7. Uma Ação com o prazo vencido e não Feita aparece marcada como atrasada.
8. Num celular (390 px), os blocos aparecem um embaixo do outro.

## Riscos e cuidados
Dados novos no banco real do usuário (atualização da estrutura do banco). Regras técnicas (Arquiteto, ADR 0007):
1. **Migração `0002-pdi.sql`, só aditiva.** O arquivo `0001-delivery.sql` não muda.
   - `pdi`: `id`, `short_goal`, `medium_goal` e `long_goal` (texto, aceitam NULL), mais `created_at` e `updated_at`. A migração insere a única linha (PDI ativo = id 1).
   - `pdi_action`: `id`, `pdi_id` (FK para `pdi`), `term` (CHECK `short|medium|long`), `title` (NOT NULL), `due_date` (AAAA-MM-DD, aceita NULL; a obrigatoriedade fica na validação), `status` (CHECK `todo|doing|done`, padrão `todo`), `created_at`, `updated_at` e `deleted_at`, com índice em `(pdi_id, term, due_date) WHERE deleted_at IS NULL`.
   - Sem coluna de Competência: a ligação virá numa tabela de ligação (ADR 0002).
2. **Cópia antes de migrar, que corrige o M0** (hoje `openDatabase` migra antes da cópia):
   - na partida do servidor, com o banco na versão ≥ 1 e migração pendente, a cópia é feita antes, com `schemaVersion` antigo no manifest;
   - se essa cópia falhar, o servidor sai sem migrar;
   - cada arquivo roda numa transação `IMMEDIATE`, relendo `user_version`;
   - o MCP e o `backup.ts` não migram um banco com dados (o `seed.ts`, só de dev, pode).
3. **Apagar uma Ação** só preenche `deleted_at`. A barra e o checklist contam só as Ações sem `deleted_at`. A Ação entra na Lixeira registrando `pdi_action` em `src/core/trash.ts`, do 101 (ver "Paralelo com o 101" na spec).
4. **Contas no core, não na tela:**
   - progresso do bloco = feitas ÷ total do bloco; com 0 Ações, `null` (a tela mostra "—");
   - atrasada = `due_date` anterior a hoje, no fuso `TZ`, e situação diferente de Feita; vence hoje não é atrasada;
   - ordem por `due_date`, sem prazo por último, depois `id`.

**Como o Tester prova:**
- Costura core, numa pasta em `.tmp/`:
  - cria um banco só com a `0001` e 3 Entregas (uma delas na Lixeira);
  - abre com o código novo;
  - as 3 linhas de `delivery` continuam iguais, campo a campo;
  - `user_version` = 2;
  - existe 1 cópia com `schemaVersion: 1` e 3 Entregas dentro.
- Com a cópia forçada a falhar, `user_version` continua 1 e o banco não muda.
- Abrir pelo MCP um banco na versão 1 não migra.
- O teste confere que `backups/` não muda.

## Decisões já tomadas
`docs/specs/M1.md` (Decisões); `docs/GLOSSARY.md` (PDI, prazos, Ação do PDI); `docs/design/SYSTEM.md` (Bloco do PDI); protótipo C (tela PDI).

## O que ler
docs/TEAM.md, este ticket, docs/specs/M1.md, docs/design/SYSTEM.md e docs/design/prototypes/C/index.html (só a tela PDI). Técnicos: ADR 0007 (evolução do banco), `src/core/db.ts`, `src/core/backup.ts`, `src/core/index.ts`, `src/core/schemas.ts`, `src/core/migrations/0001-delivery.sql`, `src/server/app.ts`, `src/mcp/main.ts` e `src/cli/backup.ts` (só a abertura do banco), `src/web/App.tsx` e `src/web/api.ts`. Depois de integrar o 101: `src/core/trash.ts`.

## Onde testar (costuras)
Core, HTTP e tela (e2e na E2E_PORT da delegação).

## Fora de escopo
Competência ligada à Ação, histórico de planos, período do plano, Painel (ticket 103), a IA.
