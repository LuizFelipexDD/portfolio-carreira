# 302 · PDI com vários Objetivos por prazo
Marco: 3 · Rótulo: AFK · Bloqueado por: 301 · Risco: sim

## Resultado para o usuário
A tela PDI deixa de ter um Objetivo por prazo. Em Curto, Médio e Longo o usuário cria vários Objetivos e, debaixo de cada um, as suas Ações. Cada Ação mostra a que Objetivo pertence. Cada Objetivo tem a sua barra; a barra do prazo soma todos. O Painel (barra e checklist) acompanha e mostra o Objetivo de cada Ação. O desenho vem do Designer (protótipo do M3).

## Critérios de aceite (Dado/Quando/Então)
1. Dado o PDI de hoje (1 Objetivo por prazo, com Ações), quando o sistema liga com a versão nova, então cada Objetivo antigo aparece como primeiro Objetivo do seu prazo, com as mesmas Ações, na mesma situação e no mesmo prazo.
2. Quando o usuário cria um segundo Objetivo no Curto prazo, então ele aparece na lista do prazo e continua lá depois de recarregar a página e de reiniciar o sistema.
3. Quando ele cria uma Ação, então escolhe o Objetivo dela e ela aparece debaixo dele, marcada com o nome do Objetivo. Sem Objetivo não dá para criar Ação (o botão explica o motivo).
4. Quando ele marca Ações como Feitas, então a barra do Objetivo e a barra do prazo sobem; a do prazo conta todas as Ações de todos os Objetivos daquele prazo.
5. Quando ele edita o texto de um Objetivo, então vê o valor novo. Texto vazio ou com mais de 500 caracteres: aviso em português e nada é salvo.
6. Quando ele apaga um Objetivo, a confirmação diz "N Ações vão junto". Ao confirmar, Objetivo e Ações somem das listas, saem da conta das barras e aparecem na Lixeira. Restaurar traz o Objetivo com as Ações de volta.
7. No Painel, o checklist "O que fazer" mostra de qual Objetivo é cada Ação, e a barra do prazo bate com a da tela PDI.
8. Prazo com Ações e sem Objetivo (caso do banco antigo) mostra o Objetivo "Sem objetivo definido", que pode ser renomeado.
9. Quando ele edita uma Ação e troca o Objetivo por outro do mesmo prazo, então ela aparece debaixo do novo Objetivo e as barras dos dois se ajustam. A lista de Objetivos da edição mostra só os do prazo dela.
10. Num celular (390 px), Objetivos e Ações aparecem um embaixo do outro, sem rolagem lateral.

## Riscos e cuidados
Toca em dados reais do usuário? **Sim**: o PDI existente muda de formato (Objetivos viram linhas; Ações ganham ligação com o Objetivo). Em cópias? **Sim**: migração só depois da cópia (ADR 0007). No Docker do usuário? Não aqui (é o 303). A IA grava algo? Não. Migração? **Sim**, e precisa manter tudo que existe.
Toca em ticket aberto ao mesmo tempo? Mesmas telas do 301: este ticket começa depois dele estar na main.
Cuidados de tela (fixo): foco volta ao botão de origem ao fechar janela; Tab preso dentro da janela aberta; foco e lista mantidos quando a API falha; seletores de teste com `exact`; texto de erro em português, como em `docs/design/SYSTEM.md`.
Itens que o PM exige como produto: nada do que existe hoje se perde; cópia antes de migrar; apagar nunca apaga de vez (Lixeira, 30 dias); contas ficam no core.

Regras técnicas (Arquiteto; ADR 0002, 0007). **Começa com o 301 na main.**
1. **Migração `0006-pdi-goal.sql`, só aditiva** (hoje o banco está na 5). `CREATE TABLE pdi_goal (id INTEGER PRIMARY KEY, pdi_id INTEGER NOT NULL REFERENCES pdi (id), term TEXT NOT NULL CHECK (term IN ('short','medium','long')), text TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT)`; `ALTER TABLE pdi_action ADD COLUMN goal_id INTEGER REFERENCES pdi_goal (id) ON DELETE CASCADE`; índices em `pdi_goal (pdi_id, term)` e `pdi_action (goal_id)`. As colunas `pdi.short_goal`, `medium_goal` e `long_goal` ficam no banco e deixam de ser lidas e gravadas (nada de DROP).
2. **Conversão dentro da mesma migração (SQL, na mesma transação):** para cada prazo, se o texto antigo, depois de `TRIM`, não está vazio, ele vira um Objetivo; se está vazio e o prazo tem **qualquer** Ação (inclusive na Lixeira), nasce o Objetivo "Sem objetivo definido"; prazo sem texto e sem Ações não ganha Objetivo. Depois, `UPDATE pdi_action SET goal_id = <Objetivo do prazo>` em todas as Ações, inclusive as da Lixeira. `created_at` e `updated_at` do Objetivo vêm de `pdi.updated_at`. Nenhuma coluna antiga da Ação muda. Fim esperado: nenhuma Ação com `goal_id` NULL.
3. **`pdi_action.term` continua preenchido** e é sempre igual ao `term` do Objetivo: na criação, vem do Objetivo; o prazo do Objetivo nunca muda (editar só troca o texto); mover Ação de Objetivo só vale entre Objetivos do **mesmo prazo** (na edição da Ação, `goalId` novo do mesmo `term`; outro prazo dá erro em português), então `term` nunca muda (decisão do PM, 2026-12-10). Isso mantém a Lixeira e a ordem de hoje e faz a imagem do M2 continuar abrindo o banco novo e mostrando todas as Ações (caminho de volta).
4. **Objetivo:** texto obrigatório, aparado, de 1 a 500 caracteres visíveis (`visibleLength`), mensagens em português. Ação: `goalId` obrigatório e de um Objetivo ativo, senão `fields.goalId` = "Escolha o Objetivo da Ação." e nada é gravado. Título (até 200) e prazo seguem como hoje.
5. **Apagar Objetivo**, numa transação: grava o mesmo `deleted_at` no Objetivo e nas Ações dele que estão ativas. **Restaurar** limpa o `deleted_at` do Objetivo e só das Ações com `deleted_at` **igual** ao dele; as Ações apagadas antes continuam na Lixeira.
6. **Lixeira:** `pdi_goal` entra em `TRASHABLE` (título `text`, rótulo "Objetivo do PDI · <prazo>"). As Ações levadas junto não aparecem soltas na Lixeira (a listagem esconde Ação cujo Objetivo está na Lixeira). Restaurar uma Ação com o Objetivo na Lixeira dá 409, com a mensagem "Restaure primeiro o Objetivo desta Ação.". Purge: igual ao 101; Objetivo purgado leva as Ações dele (CASCADE), e nunca existe Ação ativa com Objetivo apagado.
7. **Contas no core:** cada Objetivo traz `progress`, `done` e `total` das suas Ações ativas; o prazo traz as mesmas contas somando todas as Ações ativas dos Objetivos ativos (como hoje: `progress` null sem Ações). "Atrasada" não muda. Ordem: Objetivos por `id`; Ações como hoje (prazo, sem prazo por último, `id`).
8. **API:** `GET /api/pdi` → `{ blocks: [{ term, progress, done?, total?, goals: [{ id, text, progress, done?, total?, actions }] }] }`, e cada Ação ganha `goalId`. Novas: `POST /api/pdi/goals` `{ term, text }` (201), `PUT /api/pdi/goals/:id` `{ text }`, `DELETE /api/pdi/goals/:id` (204). Sai o `PUT /api/pdi/goals/:term`. `POST /api/pdi/actions` recebe `{ goalId, title, dueDate }`. Tudo atrás do gancho do ADR 0005; id inválido ou na Lixeira dá 404 em português. A confirmação de apagar usa o `total` do Objetivo (sem rota nova).
9. **Painel:** `dashboard.pdi.blocks` mantém o formato; cada item de `todo` ganha `goalId` e `goalText`. Cada gravação do PDI chama o mesmo aviso de mudança do 301.
10. **MCP não muda** (a IA não vê o PDI). `backup.ts` e o `manifest.json` não mudam.
11. **Script de ensaio (`scripts/docker-rehearsal.ts`):** na versão antiga, grava também um Objetivo num prazo e uma Ação num prazo sem Objetivo. A comparação do PDI depois da troca deixa de ser igual byte a byte: confere que cada texto antigo virou o 1º Objetivo do prazo, que o prazo só com Ações ganhou "Sem objetivo definido" e que cada Ação tem os mesmos `id`, título, prazo, situação e `term`. Acrescenta: criar 1 Objetivo e 1 Ação nele na versão nova. No caminho de volta, `GET /api/pdi` da imagem antiga responde 200 com as mesmas Ações.

**Como o Tester prova:**
- Migração (core, `.tmp/`): `old-database.ts` passa a aceitar a versão 5, com o PDI preenchido assim: Curto com texto e 3 Ações (1 Feita, 1 atrasada, 1 na Lixeira); Médio sem texto e com 1 Ação; Longo com texto e sem Ações; mais um texto só com espaços em outro caso. O servidor parte: cópia antes com `schemaVersion: 5`, `user_version` vira 6, todas as linhas antigas idênticas campo a campo (as colunas antigas do `pdi` inclusive), Objetivos como na regra 2 e nenhuma Ação sem `goal_id`. Com a cópia forçada a falhar, o banco fica na 5.
- Core: 2 Objetivos no mesmo prazo somam na barra do prazo; Objetivo vazio ou com 501 caracteres é recusado; Ação sem `goalId` ou com Objetivo apagado é recusada; apagar Objetivo com 2 Ações ativas e 1 já na Lixeira, e depois restaurar, volta só as 2; restaurar a Ação levada junto dá 409; purge com relógio falso (30 dias + 1 s sai com as Ações; 29 dias e 23 h fica); `PRAGMA foreign_key_check` vazio.
- HTTP: rotas novas recusam Host e Origin errados; o `PUT /api/pdi/goals/short` antigo dá 404. Painel: `todo` traz `goalText` e as barras batem com `GET /api/pdi`.
- Caminho de volta (core, `.tmp/`): o banco na 6 aberto pelo código do fim do M2 (worktree em `.tmp/`) lista as mesmas Ações.
- Tela: critérios 1 a 9 e cuidados de tela. Dados só em `.tmp/`; os testes conferem que `backups/` não muda.

## Decisões já tomadas
`docs/specs/M3.md` (Decisões); `docs/specs/M1.md`; `docs/design/SYSTEM.md`; protótipo do Designer do M3.

## O que ler
docs/TEAM.md, este ticket, docs/specs/M3.md, docs/specs/M1.md, docs/tickets/102-pdi-screen.md e 103-pdi-on-dashboard.md, docs/design/SYSTEM.md, ADR 0002 e 0007. Técnicos: `src/core/pdi.ts`, `src/core/trash.ts`, `src/server/app.ts`, `src/web/Pdi.tsx`, `src/web/Panel.tsx`, `src/web/api.ts`.

## Onde testar (costuras)
Core (migração com dados antigos, Objetivos, Ações, Lixeira, progresso), HTTP e tela (E2E_PORT da delegação).

## Fora de escopo
Vários PDIs separados; histórico de PDIs; mover Ação para Objetivo de outro prazo; reordenar Objetivos; a IA ver o PDI.
