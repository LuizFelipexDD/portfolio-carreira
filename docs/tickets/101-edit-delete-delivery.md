# 101 · Editar e apagar Entrega, com a Lixeira
Marco: 1 · Rótulo: AFK · Bloqueado por: nada · Risco: sim

## Resultado para o usuário
Na lista de Entregas, cada Entrega tem "Editar" e "Apagar". Editar abre a mesma gaveta do registro já preenchida. Apagar pede confirmação e manda a Entrega para a Lixeira. Na tela Lixeira, o usuário vê o que apagou e pode restaurar. Depois de 30 dias na Lixeira, o item sai de vez sozinho.

## Critérios de aceite (Dado/Quando/Então)
1. Dada uma Entrega, quando o usuário edita o título e a data e salva, então a lista e o contador mostram o valor novo.
2. Quando ele edita e deixa o título vazio, então vê o mesmo aviso do registro e nada muda.
3. Quando ele apaga e confirma, então a Entrega some da lista e do contador e aparece na Lixeira com a data em que foi apagada.
4. Quando ele cancela a confirmação, então nada muda.
5. Quando ele restaura um item da Lixeira, então a Entrega volta para a lista e para o contador, igual estava.
6. Dado um item há mais de 30 dias na Lixeira, quando o sistema liga, então o item sai de vez. Os itens com menos de 30 dias ficam.
7. A IA continua não vendo os itens que estão na Lixeira.

## Riscos e cuidados
Toca em dados reais (apagar e apagar de vez). Regras técnicas (Arquiteto, ADR 0002):
1. **Sem migração neste ticket:** `delivery.deleted_at` já existe. Nenhum `.sql` novo.
2. **Lixeira genérica no core** (`src/core/trash.ts`): uma lista de tipos que podem ir para a Lixeira, `{ kind, table }`, e três operações para todos: `list()`, `restore(kind, id)` e `purge(now)`. O 101 registra só `delivery`; o 102 acrescenta `pdi_action` com uma linha. A Lixeira lista o título, o tipo e o `deleted_at`, do mais novo para o mais antigo.
3. **Apagar só marca:** `UPDATE … SET deleted_at` com `WHERE deleted_at IS NULL`. Nenhum `DELETE FROM` fora de `purge`.
4. **Apagar de vez só em `purge`**, com `DELETE … WHERE deleted_at IS NOT NULL AND deleted_at <= <agora − 30 dias>`, usando `TRASH_RETENTION_DAYS = 30` e o mesmo formato ISO UTC de `toISOString()`. O relógio é injetável.
5. **Quando o purge roda:** só no servidor, na partida, **depois** de a cópia da partida dar certo. Se a cópia falhou, o purge não roda naquela partida, para que o item apagado de vez sempre exista em pelo menos uma cópia. MCP e CLI nunca rodam purge.
6. **Item na Lixeira é só leitura:** editar ou apagar um item com `deleted_at` dá 404. Restaurar limpa só `deleted_at` (e `updated_at`); os outros campos voltam iguais.
7. **HTTP:** `PUT /api/deliveries/:id`, `DELETE /api/deliveries/:id`, `GET /api/trash` e `POST /api/trash/:kind/:id/restore`. Passam pelo gancho do ADR 0005 sem afrouxá-lo: a tela envia Origin, `Content-Type: application/json` e corpo `{}` no DELETE. Id inexistente dá 404 com mensagem em português.

**Como o Tester prova:**
- Core, com relógio falso: um item com 30 dias + 1 s sai; com 29 dias e 23 h fica; os itens fora da Lixeira não mudam.
- Purge sem cópia: com a cópia da partida forçada a falhar, nada é apagado de vez.
- Restaurar devolve a linha idêntica, exceto `updated_at`; editar um item na Lixeira dá 404.
- MCP: depois de apagar, `list_items` não traz a Entrega.
- Dados de teste só em `.tmp/`; o teste confere que `backups/` não muda.

## Decisões já tomadas
`docs/specs/M1.md` (Decisões); `docs/PROJECT.md` (Lixeira de 30 dias); `docs/design/SYSTEM.md`.

## O que ler
docs/TEAM.md, este ticket, docs/specs/M1.md, docs/design/SYSTEM.md e o protótipo do Designer para a Lixeira, quando ele existir. Técnicos: ADR 0002 (Lixeira), ADR 0005 (Host e Origin), `src/core/index.ts`, `src/server/app.ts`, `src/web/Deliveries.tsx`, `src/web/RecordDrawer.tsx`, `src/web/api.ts`, `src/web/App.tsx` e `src/mcp/server.ts` (só o filtro de `list_items`).

## Onde testar (costuras)
Core, HTTP e tela (e2e na E2E_PORT da delegação).

## Fora de escopo
Lixeira de outros tipos de item, além de Entrega e Ação do PDI; esvaziar a Lixeira na mão; a IA apagar.
