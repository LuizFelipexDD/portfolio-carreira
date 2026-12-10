# 501 · Seta fixa e bonita, pontinhos à esquerda dela, animação fluida
Marco: 5 · Rótulo: AFK · Bloqueado por: 502 (já integrado antes) · Risco: não

## Resultado para o usuário
No PDI, o cartão que abre e fecha tem a seta sempre no mesmo canto (superior direito), mais bonita; só gira. Os 3 pontinhos ficam à esquerda dela. Abrir e fechar é uma animação suave.

Pedido do usuário (2026-12-10): "a seta troca de lugar e vai para esquerda, gostaria que ela permanecesse no mesmo lugar, e ai quando o card for expandido os 3 pontinhos fica a esquerda da seta. Gostaria também que essa seta fosse mais bonita. A animação do card expandindo está muito estatica, gostaria que fosse mais fluida."

## Critérios de aceite
1. Dado o cartão fechado ou aberto, então a seta está na mesma posição (mesma coluna e mesma altura), só girando 180°; o título não se mexe ao abrir.
2. Os 3 pontinhos ficam à esquerda da seta; o espaço deles fica reservado mesmo com o cartão fechado.
3. Seta bonita conforme `docs/design/M5-card.md` (desenho, tamanho, alvo de 44 px).
4. Abrir (≈260 ms) e fechar (≈200 ms) animam altura, opacidade e giro da seta, sem pulo. Com "reduzir movimento" ligado, abre e fecha na hora.
5. Acessibilidade: o miolo fechado não recebe foco por Tab; aberto, sim; `aria-expanded` e foco seguem as regras de `docs/design/M5-card.md` e do ticket 401.
6. Em 390 px: sem rolagem lateral, alvos de 44 px.
7. Nada muda no que o cartão faz (editar, excluir, mover, Lixeira).

## Riscos e cuidados
Só tela, sem dados, API, Docker, IA ou migração.
Toca em ticket aberto ao mesmo tempo (menu, testes de tela)? O 502 está sendo validado e já tem `CardMenu` generalizado: parta da main depois do merge do 502. O 503 (tema) vem depois deste e mexe em `styles.css`.
Cuidados de tela (fixo): foco volta ao botão de origem ao fechar janela; Tab preso dentro da janela aberta; foco e lista mantidos quando a API falha; seletores de teste com `exact`; texto de erro em português, como em `docs/design/SYSTEM.md`.
Testes de tela antigos que dependem do miolo desmontado quando fechado (401 etc.) precisam ser ajustados para "escondido e fora do Tab", **sem afrouxar** o que conferem.

## Decisões já tomadas (PM)
- Hoje só a Ação recolhe (o Objetivo não). Aplique o novo cabeçalho de 3 colunas ao cartão que abre e fecha (a Ação). O Objetivo não ganha seta nesta entrega, só mantém os pontinhos no mesmo lugar; se o usuário quiser que o Objetivo também recolha, entra no backlog.
- Desenho e animação: `docs/design/M5-card.md` e protótipo `docs/design/prototypes/M5/index.html`.

## O que ler
docs/TEAM.md, este ticket, docs/design/M5-card.md, docs/design/SYSTEM.md (seção 11), docs/design/tokens.css, `src/web/Pdi.tsx`, `src/web/CardMenu.tsx`, `src/web/styles.css` (regra `.pdi-chev` e vizinhas), testes `tests/e2e/401-*`.

## Onde testar (costuras)
Tela (E2E_PORT da delegação): posição da seta aberta/fechada (mesma caixa), pontinhos à esquerda, Tab no miolo fechado/aberto, teclado, 390 px, "reduzir movimento" (emulação do navegador).

## Fora de escopo
Recolher Objetivo; "Abrir/Recolher todos"; tema escuro.
