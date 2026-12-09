# 103 · PDI no Painel: barra Curto/Médio/Longo e o que fazer
Marco: 1 · Rótulo: AFK · Bloqueado por: 102 · Risco: não

## Resultado para o usuário
No Painel, o contador "Progresso do PDI" vira uma barra deitada com o seletor Curto | Médio | Longo, que abre em Curto. Na lateral aparece o checklist "O que fazer", com as Ações ainda não feitas. A Ação marcada ali conta como Feita na hora.

## Critérios de aceite (Dado/Quando/Então)
1. Dadas 1 de 4 Ações do Curto prazo feitas, quando o usuário abre o Painel, então vê "25%" e a legenda "Progresso do PDI · curto prazo".
2. Quando ele troca para Médio ou Longo, então a barra mostra a conta só daquele bloco. Um bloco sem Ações mostra "—" e um convite para abrir o PDI.
3. O checklist mostra até 6 Ações não feitas, das mais próximas do prazo para as mais distantes, com a meta "Curto prazo · até dd/mm/aaaa". As atrasadas aparecem em destaque.
4. Quando ele marca uma Ação no checklist, então ela sai da lista, a barra sobe na hora e a tela PDI mostra essa Ação como Feita.
5. Sem nenhuma Ação, o checklist mostra um convite com link para a tela PDI.

## Riscos e cuidados
Não toca em dados novos além da situação da Ação, que já existe no ticket 102.

## Decisões já tomadas
`docs/specs/M1.md`; `docs/PROJECT.md` (barra deitada e seletor, abre em Curto); `docs/design/SYSTEM.md` (Contador Progresso do PDI e Checklist de Ações do PDI).

## O que ler
docs/TEAM.md, este ticket, docs/specs/M1.md e docs/design/SYSTEM.md. Técnicos: o módulo do PDI no core criado pelo 102 (progresso, atrasada e ordem já vêm de lá: não recalcular na tela), `src/server/app.ts` (rota `/api/dashboard`), `src/web/Panel.tsx` e `src/web/api.ts`.

## Onde testar (costuras)
HTTP e tela (e2e na E2E_PORT da delegação).

## Fora de escopo
Resumo mensal, Feedbacks recentes e contadores de Feedbacks e Cursos.
