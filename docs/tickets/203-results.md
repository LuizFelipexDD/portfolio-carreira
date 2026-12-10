# 203 · Resultados ligados a Entregas
Marco: 2 · Rótulo: AFK · Bloqueado por: nada · Risco: sim

## Resultado para o usuário
Menu novo "Resultados". O usuário registra um Resultado (data, descrição do impacto, número ou métrica opcional) e escolhe uma ou mais Entregas ligadas. Vê a lista com as Entregas de cada um, edita e apaga. Apagados vão para a Lixeira.

## Critérios de aceite (Dado/Quando/Então)
1. Dado o formulário de Resultado, quando o usuário preenche data e descrição e salva, então o Resultado aparece na lista, mesmo sem Entrega ligada.
2. Quando ele salva sem data ou sem descrição, então vê aviso em português e nada é salvo.
3. Quando ele liga 2 Entregas, então a lista mostra as 2 no Resultado. Ao editar, pode ligar mais, tirar uma ou tirar todas.
4. Dado um Resultado ligado a uma Entrega, quando ele apaga a Entrega, então o Resultado continua na lista sem mostrar essa Entrega.
5. Quando ele restaura a Entrega da Lixeira, então a ligação com o Resultado volta.
6. Quando ele apaga um Resultado e confirma, então some da lista e aparece na Lixeira como "Resultado". Restaurar devolve igual, com as ligações.
7. Quando ele apaga uma Entrega ligada a Resultados, então a confirmação diz a quantidade ("ligada a N Resultados; eles continuam, sem mostrar esta Entrega"), com N vindo do core.
8. Dado um banco da versão do M1 com dados, quando o sistema liga com a versão nova, então nada se perde.

## Riscos e cuidados
Toca em dados reais do usuário? **Sim**: tabela nova de Resultados e de ligações (migração); tipo novo na Lixeira; apagar ou restaurar uma Entrega muda o que o Resultado mostra.
Em cópias de segurança? **Sim**: migração só depois da cópia (ADR 0007).
No Docker do usuário? Não. A IA grava algo? Não. Migração? Sim, só aditiva.
Toca em ticket aberto ao mesmo tempo? Sim, com 201 e 202: arquivos comuns e número da migração; e toca na Entrega (apagar, restaurar). Regras técnicas abaixo (Arquiteto).
Cuidados de tela (fixo, `docs/TEAM.md`): foco volta ao botão de origem ao fechar janela; Tab preso dentro da janela aberta (fundo inerte); foco e lista mantidos quando a API falha, com aviso em português; seletores de teste com `exact`; texto de erro em português, como em `docs/design/SYSTEM.md`; contas e constantes vêm do core.

Regras técnicas (Arquiteto; ADR 0002, 0007). **Começa depois que o 201 entrou na main; pode rodar junto com o 202** (worktree `.tmp/wt/203`). **Integra depois do 202.**
1. **Migração `0005-outcome.sql`, só aditiva** (número reservado). Tabelas `outcome (id INTEGER PRIMARY KEY, date TEXT NOT NULL, description TEXT NOT NULL, metric TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, deleted_at TEXT)` e `outcome_delivery (outcome_id INTEGER NOT NULL REFERENCES outcome (id) ON DELETE CASCADE, delivery_id INTEGER NOT NULL REFERENCES delivery (id) ON DELETE CASCADE, PRIMARY KEY (outcome_id, delivery_id))`, com índice em `delivery_id`. Nenhum `ALTER` em `delivery`.
2. **A ligação nunca some ao apagar ou restaurar** (ADR 0002). Apagar Entrega ou Resultado só marca `deleted_at`. O código da Entrega não muda (`deliveries.remove`, restaurar, `Deliveries.tsx`). A leitura das ligações junta com `delivery.deleted_at IS NULL`: a Entrega apagada some do Resultado e volta sozinha quando é restaurada.
3. **Editar não perde ligação escondida:** `update` recebe `deliveryIds` (as Entregas ativas que o usuário quer) e, numa transação só, mexe apenas nas ligações com Entregas ativas. Ligações com Entregas na Lixeira ficam. Sem isso, editar o Resultado enquanto a Entrega está na Lixeira quebraria o "restaurar traz de volta".
4. **Validação de `deliveryIds`:** opcional (padrão `[]`), inteiros positivos, repetidos viram um só; cada um precisa ser Entrega ativa. Senão, erro em português em `fields.deliveryIds` e nada é gravado.
5. **Leitura sem uma consulta por Resultado:** `list()` traz cada Resultado com `deliveries: [{ id, date, title }]` (só ativas, data mais recente primeiro), com no máximo 2 consultas.
6. **Lixeira:** linha `{ kind: "outcome", table: "outcome", title: "description" }`; rótulo "Resultado". Restaurar o Resultado traz as ligações (nunca saíram). No purge, apagar de vez uma Entrega ou um Resultado leva só as ligações dele (CASCADE), sem erro de chave estrangeira; o outro lado fica.
7. **Usa a base do 201** para lista, gaveta e rotas. O único código próprio é a ligação e o campo de escolha múltipla da gaveta, que lista só Entregas ativas.
8. **Script de ensaio:** acrescenta `outcome` a `NEW_KINDS` (cria 1 Resultado ligado a uma Entrega do ensaio).
9. **Integração:** depois do 202 entrar, traz a main para a branch, roda `npm ci`, `npm run check` e `npm run test:e2e`, tudo verde. Conflitos esperados só nas linhas de registro (core, rotas, menu, Lixeira, `api.ts`, `NEW_KINDS`): junte as duas linhas, não escolha uma.

**Como o Tester prova:**
- Migração: banco da versão 4 (helper do 201 mais `0003` e `0004`, com dados de todos os tipos). O servidor parte: cópia antes com `schemaVersion: 4`, `user_version` vira 5, linhas antigas idênticas.
- Caso-chave no core: Resultado ligado a A e B; apaga A (mostra só B); edita o Resultado com `deliveryIds: [B]`; restaura A; o Resultado mostra A e B.
- `deliveryIds` com Entrega na Lixeira ou inexistente: erro em português, nada gravado.
- Purge com relógio falso: Entrega ligada há 30 dias + 1 s sai, o Resultado fica sem ela, sem erro; Resultado purgado leva só as ligações dele. `PRAGMA foreign_key_check` vazio no fim.
- Restaurar o Resultado devolve as mesmas ligações. Tela: critérios 1 a 7 e cuidados de tela.
- Dados de teste só em `.tmp/`; os testes conferem que `backups/` não muda.

## Decisões já tomadas
`docs/specs/M2.md` (Decisões); `docs/PROJECT.md`; `docs/design/SYSTEM.md`.

## O que ler
docs/TEAM.md, este ticket, docs/specs/M2.md, docs/design/SYSTEM.md e o protótipo do Designer do M2 (quando existir). Técnicos: ADR 0002, 0007; `src/core/index.ts`, `src/core/trash.ts`, `src/server/app.ts`, `src/web/Deliveries.tsx`, `src/web/api.ts`, `src/web/App.tsx`.

## Onde testar (costuras)
Core (ligação, apagar e restaurar Entrega, migração), HTTP e tela (E2E_PORT da delegação).

## Fora de escopo
Competências; a IA ver Resultados; Resultado no Painel; criar Entrega de dentro do Resultado.
