# 602 · Avaliações
Marco: 6 · Trilha: completa · Rótulo: AFK · Bloqueado por: Designer e Arquiteto do M6 · Risco: sim (migração)

## Resultado para o usuário
Uma tela "Avaliações" para registrar cada ciclo de avaliação formal (ex.: "Avaliação 2026-S1"): período, nota ou conceito final, pontos fortes, pontos a melhorar e resumo. Aparece também no Painel e vai para a Lixeira ao apagar. O anexo vem no 603.

## Critérios de aceite (Dado/Quando/Então)
1. Dado a tela vazia, quando registra "Avaliação 2026-S1" com período, conceito e textos, então aparece na lista (mais recente primeiro) e persiste. Só o ciclo é obrigatório.
2. Dado uma Avaliação, quando edita qualquer campo, então a mudança persiste. Dois ciclos com o mesmo nome são permitidos, com aviso.
3. Dado apagar, então vai para a Lixeira (30 dias) e restaurar a traz de volta, no menu de 3 pontinhos como as outras listas.
4. Dado o Painel, então mostra a última Avaliação (ciclo e conceito) num cartão; sem Avaliação, o cartão convida a registrar.
5. Dado o "Novo registro", então Avaliação é mais um tipo na gaveta, igual aos outros.
6. Dados antigos continuam iguais depois da migração.
7. Textos em português e termos do glossário.

## Riscos e cuidados
Regra técnica (Arquiteto, ADR 0008). Estimativa: ~2,5 h, não precisa dividir.
- **Migração `0008-appraisal.sql`, só aditiva:** uma tabela `appraisal` (`cycle` obrigatório, `period_start`, `period_end`, `grade`, `strengths`, `improvements`, `summary`, mais os momentos do sistema e `deleted_at`) e um índice. Nada nas tabelas antigas.
- **Tipo simples:** use `defineRecordKind` (`records.ts`), `registerRecordRoutes` (`/api/appraisals`) e 1 linha no `TRASHABLE` (título `cycle`). Sem rota nem SQL próprios, só a configuração. Ciclo até 200 caracteres; textos até 5.000; "Até" antes de "De" é erro de validação no core.
- **Ordem no core:** `COALESCE(period_end, period_start, substr(created_at,1,10)) DESC, id DESC`. O Painel usa o 1º dessa lista: `dashboard()` ganha `lastAppraisal` (ciclo e conceito, ou null), contado só no core.
- O aviso de ciclo repetido é só da tela; o core aceita.
- **Paralelo com o 601:** mesmos arquivos em comum (`index.ts`, `trash.ts`, `app.ts`, menu, "Novo registro", Lixeira). Linha nova no fim de cada lista. **Integra depois do 601.** Se ficar pronto antes, espera ou renumera o arquivo para 0007 antes do merge (o 601 vira 0008). O PM decide na hora; os dois nunca entram com o mesmo número.
- Testes de migração antigos: comparar com a última versão (o 601 cria o ajudante; se o 602 entrar antes, cria ele).
- Dados de teste só em memória ou `.tmp/`.

## Como o Tester prova
1. **Migração:** banco do M5 (versão 6, ou 7 se o 601 já entrou) com dados → `appraisal` existe, as linhas antigas ficam idênticas e o manifest da cópia antes tem a versão anterior.
2. **Ordem:** 3 Avaliações (só Até, só De, sem datas) saem na ordem da regra; empate pelo id maior.
3. Só o ciclo é obrigatório; "Até" antes de "De" dá 400 com a frase do Designer; dois ciclos iguais gravam.
4. **Lixeira:** apagar → some da lista e do `lastAppraisal`; restaurar volta; o purge de +31 dias apaga.
5. `dashboard()` sem Avaliação → `lastAppraisal: null`.

## Cuidados de tela
Os de `docs/TEAM.md` + `docs/design/M6-*.md`. Tema escuro, foco, menu de 3 pontinhos.

## O que ler
docs/TEAM.md, este ticket, docs/design/M6.md, docs/ARCHITECTURE.md, docs/GLOSSARY.md, docs/adr/0008-competencias-e-avaliacoes.md. Técnicos: `src/core/records.ts`, `course.ts` (modelo de tipo simples), `trash.ts`, `index.ts`, `panel.ts`, `src/server/records.ts`, `app.ts` e `src/server/migration-0006.acceptance.test.ts`.

## Onde testar (costuras)
Core, API HTTP, tela (lista, gaveta, Painel, Lixeira).

## Fora de escopo
Anexo (603); gráficos de notas; IA gravar (604).

## Divisão (PM)
Sem divisão. Roda em paralelo com o 601a; o 601 entra primeiro na main e o 602 faz rebase (Arquiteto).
