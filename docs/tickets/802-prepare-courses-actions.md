# 802 · Preparar 1:1: Cursos concluídos e Ações feitas
Marco: 8 · Trilha: completa (a Ação passa a guardar quando foi feita) · Rótulo: AFK · Bloqueado por: 801 (só a parte de tela)

## Resultado para o usuário
Na tela "Preparar 1:1", no mesmo período, aparecem também os Cursos concluídos e as Ações do PDI feitas.

## Critérios de aceite (Dado/Quando/Então)
1. Cursos com situação "concluído" e data de conclusão dentro do período, com nome, plataforma e data. Curso concluído sem data de conclusão não entra, e a tela diz quantos ficaram de fora por isso.
2. Ações do PDI marcadas como feitas dentro do período, com a Ação, o Objetivo, o bloco (Curto, Médio ou Longo prazo) e "feita em dd/mm/aaaa". Ação feita sem data (marcada antes da atualização) não entra, e a tela diz quantas ficaram de fora por isso.
3. Cada grupo mostra quantos itens tem; grupo vazio diz isso em uma frase.
4. Itens na Lixeira não aparecem. A tela não grava nada.

## Riscos e cuidados (trilha completa, confirmada pelo Arquiteto em 2026-12-14)
Hoje a Ação só guarda a situação (`status`). O `updated_at` muda a cada edição e não serve como "feita em". O Curso já guarda "Quando concluiu?" (`completed_on`, opcional): a parte dos Cursos não muda dados guardados.
1. **Migração `0012-pdi-action-done-on.sql`** (número reservado para o 802): só `ALTER TABLE pdi_action ADD COLUMN done_on TEXT`. Sem `DROP`, `RENAME`, `UPDATE`, índice ou `CHECK`: um `CHECK` ligando `status` e `done_on` quebraria a versão antiga no caminho de volta. Roda pelo caminho de sempre: cópia antes por `openPortfolioForServer`, transação, `user_version` 12 (ADR 0007).
2. **Ações já feitas ficam com `done_on` NULL.** Nada de preencher com `updated_at` ou `created_at`: seria uma data inventada. No "Preparar 1:1" elas não entram, e o core devolve quantas Ações feitas sem data ficaram de fora (mesma regra do Curso sem data).
3. **Só o core grava a data**, em `patchAction`, com o relógio `today()` do core (AAAA-MM-DD no fuso `TZ`): passou de não feita para `done` → data de hoje; saiu de `done` → NULL; continuou `done` (editar título ou prazo de Ação feita, ou mandar `status: done` de novo) → a data fica como está, mesmo NULL. Criar, apagar e restaurar da Lixeira não mexem na data.
4. **Ninguém escreve a data direto:** `doneOn` fica fora do `ActionPatch` e da lista de campos de `pdi_action` em `src/mcp/writes.ts`. A tela e a IA só leem.
5. **IA:** marcar como feita pelo `update_item` passa pelo mesmo core e grava a mesma data, depois da cópia própria da IA (ADR 0010). `list_items` não precisa mudar.
6. **Leitura do período:** `status = 'done' AND done_on BETWEEN from AND to`, com Ação e Objetivo fora da Lixeira. Exigir `done` cobre a volta à versão antiga, que muda a situação sem limpar a data.
7. **Restaurar cópia:** cópia de antes do M8 (versão 11 ou menor) continua aceita; ao subir, a 0012 roda de novo e as Ações feitas voltam sem data. Cópia do M8 no programa antigo continua recusada ("versão mais nova"), sem código novo.
8. **Dados de teste** só em `.tmp/` ou em memória. Nada em `backups/`, `portfolio-data` ou na porta 3210.

**Como o Tester prova (testes escritos antes do código):**
- Migração: banco na versão 11 (migrações até a 0011, em `.tmp/` ou memória) com Ações feitas, a fazer e na Lixeira → abrir com `openPortfolioForServer` → há cópia na versão 11 antes; `user_version` 12; só a coluna nova a mais; linhas e colunas antigas iguais; `done_on` NULL em todas; abrir de novo não muda nada; o SQL não tem `DROP`, `RENAME`, `UPDATE` nem `CHECK`.
- Core com `today` fixo: as 3 transições da regra 3; editar o título de Ação feita sem data continua sem data; mandar `doneOn` pela API e pelo `update_item` não muda a data.
- Volta à versão antiga simulada: Ação com `status` 'todo' e `done_on` preenchido não entra no período.
- Restaurar uma cópia na versão 11 depois do M8: sobe, migra, nada se perde, Ações feitas sem data.
- Fim do marco: ensaio de atualização no Docker do M7 e do M5 para o M8 (nomes temporários), porque não está confirmado em que versão está o sistema real.

## Cuidados de tela
Os de docs/TEAM.md e os do 801.

## O que ler
- docs/specs/M8.md, docs/design/M8.md, docs/tickets/801-prepare-screen-deliveries-feedbacks.md
- o código das telas Cursos e PDI

## Onde testar
Tela "Preparar 1:1": Curso concluído dentro e fora do período, sem data; Ação feita dentro e fora do período, Ação não feita.

## Fora de escopo
Copiar texto (803), Histórico de PDIs, Competências do período.
