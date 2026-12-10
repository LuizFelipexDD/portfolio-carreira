# 502 · Menu de 3 pontinhos em Entregas, Feedbacks, Resultados e Cursos
Marco: 5 · Rótulo: AFK · Bloqueado por: nada · Risco: não

## Resultado para o usuário
Em cada linha de Entrega, Feedback, Resultado e Curso, os botões "Editar" e "Apagar" são trocados por um menu de 3 pontinhos com "Editar" e "Excluir".

Pedido do usuário (2026-12-10): "Os botões de editar e apagar precisam ser trocados também pelos 3 pontinhos na aba de entregas, feedbacks, resultados e cursos."

## Critérios de aceite
1. Dado a lista de cada um dos 4 tipos, então não há botões "Editar" nem "Apagar" soltos: cada linha tem um botão de 3 pontinhos, no canto superior direito, com o menu "Editar" e "Excluir".
2. "Editar" abre a gaveta de edição e "Excluir" abre a confirmação, exatamente como hoje. Textos da confirmação, avisos e Lixeira não mudam (inclui o aviso de Entrega ligada a Resultados).
3. Menu como no PDI (ticket 401): abre com clique, Enter ou Espaço; setas navegam; Esc fecha e devolve o foco aos pontinhos; clique fora fecha; só um aberto por vez; não é cortado pela borda do cartão ou da lista.
4. Nome acessível do botão: "Opções da Entrega X", "Opções do Feedback X", "Opções do Resultado X", "Opções do Curso X".
5. Foco depois de editar, cancelar, excluir e falha da API segue as regras de `docs/TEAM.md` e do ticket 101 (excluir leva o foco ao controle seguinte; cancelar devolve aos pontinhos), sem o foco cair no body.
6. Em 390 px: sem rolagem lateral e alvos de 44 px.
7. A Lixeira não muda ("Restaurar" continua botão).

## Riscos e cuidados
Só tela; mesma lógica de apagar (vai para a Lixeira) e de editar. Não toca em dados, API, cópias, Docker, IA nem migração.
Cuidados de tela (fixo): foco volta ao botão de origem ao fechar janela; Tab preso dentro da janela aberta; foco e lista mantidos quando a API falha; seletores de teste com `exact`; texto de erro em português, como em `docs/design/SYSTEM.md`.
Toca em ticket aberto ao mesmo tempo (menu, testes de tela)? O 501 e o 503 só começam depois deste, em outras pastas. Neste ticket, generalize o `CardMenu` (hoje com textos do PDI) sem quebrar o PDI; o PDI continua com "Opções do Objetivo X" e "Opções da Ação X".
Testes de tela antigos que clicam em "Editar"/"Apagar" nessas telas (101, 201, 202, 203 e os de Tester) precisam abrir o menu antes, **sem afrouxar** o que conferem. Use helpers em `tests/e2e/pdi-compat.ts` ou um arquivo de helpers.

## Decisões já tomadas (PM)
- Sem Designer: segue o menu do 401 e `docs/design/SYSTEM.md`; atualize as seções das telas de registros.
- Texto "Excluir" no menu (igual ao PDI); o botão da confirmação continua como está hoje.

## O que ler
docs/TEAM.md, este ticket, docs/design/SYSTEM.md (seções de lista de registros e menu), `src/web/CardMenu.tsx`, `src/web/RecordList.tsx`, `src/web/Deliveries.tsx`, `src/web/ConfirmDelete.tsx`, `src/web/styles.css`, `tests/e2e/pdi-compat.ts` e os testes de tela `101-*`, `201-*`, `202-*`, `203-*`.

## Onde testar (costuras)
Tela (E2E_PORT da delegação): menu com mouse e teclado nos 4 tipos; editar; excluir; foco; falha da API; 390 px.

## Fora de escopo
Mudar dados ou API; mudar o PDI ou o Painel; Lixeira; tema.
