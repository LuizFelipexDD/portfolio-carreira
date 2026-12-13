# 701 · Feedback com título e nova ordem; Certificado à vista
Marco: 7 · Trilha: completa · Rótulo: AFK · Bloqueado por: nada

## Resultado para o usuário
Lê o Feedback na ordem que pediu, pode dar um título a ele e acha o anexo do Curso sem procurar.

## Critérios de aceite (Dado/Quando/Então)
1. Dado um Feedback com título, quando abro a lista, então vejo nesta ordem (na tela e na leitura por teclado/leitor): Elogio ou Ponto de melhoria; título; como foi a conversa (contexto e o que foi dito); de quem; data.
2. Dado um Feedback antigo (sem título), então não aparece linha de título nem texto inventado, e o resto segue a ordem.
3. Quando crio ou edito um Feedback, então há o campo "Título" (opcional, até 120 letras), logo depois do tipo; dá para apagar o título.
4. Os Feedbacks recentes do Painel seguem a mesma ordem.
5. Pela IA, crio e edito Feedback com título, e a leitura devolve o título.
6. Competências do Feedback continuam visíveis, antes de "de quem".
7. No formulário de Curso (novo e editar), o campo "Certificado" aparece sem abrir "Quer contar mais?"; anexar, abrir, trocar e remover continuam iguais.

## Riscos e cuidados (só na trilha completa; regra técnica do Arquiteto)

- **Migração `0010-feedback-title.sql`** (número reservado para o 701; o 702 usa 0011): só `ALTER TABLE feedback ADD COLUMN title TEXT`. Sem `DROP`, sem `UPDATE` em linha antiga, e Feedback antigo fica com `title` NULL (ADR 0007). Roda numa transação, com a cópia antes já feita por `openPortfolioForServer`. Rodar de novo não faz nada, porque o `user_version` é relido.
- **Título no core** (`feedback.ts`): é aparado, e vazio vira NULL. O limite é de 120 letras visíveis (`visibleLength`), com a frase em português. `null` na edição apaga o título.
- **Ordem:** a ordem de leitura sai do DOM (o leitor e o Tab seguem a ordem do HTML). Nada de reordenar com CSS `order` ou `flex-direction: reverse`. Sem título, não sai nenhum elemento vazio.
- **Painel:** `RecentFeedback` ganha `title` e o contexto. A conta continua no core (`panel.ts`), e a tela só mostra.
- **IA:** `create_item` e `update_item` com kind feedback aceitam `title`. O `list_items` mostra o título logo depois do tipo. A descrição dos campos em `writes.ts` cita `title`. A cópia da IA (ADR 0010) continua antes de gravar.
- **Certificado:** só tela. Tirar `extra: true` do anexo em `courseUi.tsx`. A rota, o tipo de arquivo e o tamanho não mudam (ADR 0009).
- **Troca no sistema real (M5, banco 6, direto para o M7):** o servidor faz uma cópia antes e aplica 0007 a 0011 em ordem, uma transação por arquivo. Se falhar no meio, o banco fica na última versão inteira e a próxima partida continua de onde parou. A prova no Docker é a mesma do 702 e fica para o ensaio do fim do marco.
- **Restaurar cópia antiga** (banco 6 a 9): a restauração não migra, e o servidor migra ao abrir. O Feedback antigo volta sem título.
- Dados de teste só em `.tmp/` ou em memória. Nunca Docker real, `portfolio-data`, `backups/` ou a porta 3210.

## Cuidados de tela
Os de docs/TEAM.md. Sem tela nova; seguir docs/design/SYSTEM.md.

## O que ler

- docs/specs/M7.md e este ticket
- docs/adr/0007-evolucao-do-banco.md (só "Decisão")
- src/core/migrations/0003-feedback.sql
- src/core/feedback.ts, src/core/records.ts, src/core/panel.ts
- src/server/migration-0009.acceptance.test.ts (modelo do teste de migração)
- src/web/feedbackUi.tsx, src/web/courseUi.tsx, src/web/Panel.tsx
- src/mcp/writes.ts e src/mcp/server.ts (só o kind feedback)
- docs/design/SYSTEM.md (só as seções de lista e formulário)

## Onde testar

- **Migração (core, pasta em `.tmp/`):** `src/server/migration-0010.acceptance.test.ts`. Parte de um banco na versão 9 com Feedbacks, inclusive um na Lixeira e um com Competência. Depois de abrir, todos os campos antigos ficam iguais, `title` vem NULL, a cópia antes tem `schemaVersion: 9`, e abrir de novo não muda nada. Um 2º caso parte do banco 6 e chega à versão final.
- **Core:** `src/core/feedback.acceptance.test.ts`. Título com 120 letras passa e com 121 é recusado em português. Espaços viram NULL, e `null` apaga.
- **Painel (core):** `panel.acceptance.test.ts`. O Feedback recente traz `title`.
- **IA:** `src/mcp/ai-writes-m7.acceptance.test.ts`. Criar e editar com `title`, e `list_items` com o título depois do tipo.
- **Tela:** `tests/e2e/701-*.spec.ts`. A ordem na lista e no Painel é conferida pela ordem do DOM e pelo Tab. Sem título, não aparece linha. Campo "Título" logo depois do tipo. O "Certificado" aparece no Curso novo e no editar sem abrir "Quer contar mais?", e anexar, abrir, trocar e remover continuam funcionando.

## Fora de escopo
Mudar a ordem dos campos do formulário além do "Título"; filtros.
