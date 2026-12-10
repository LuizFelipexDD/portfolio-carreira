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
9. Num celular (390 px), Objetivos e Ações aparecem um embaixo do outro, sem rolagem lateral.

## Riscos e cuidados
Toca em dados reais do usuário? **Sim**: o PDI existente muda de formato (Objetivos viram linhas; Ações ganham ligação com o Objetivo). Em cópias? **Sim**: migração só depois da cópia (ADR 0007). No Docker do usuário? Não aqui (é o 303). A IA grava algo? Não. Migração? **Sim**, e precisa manter tudo que existe.
Toca em ticket aberto ao mesmo tempo? Mesmas telas do 301: este ticket começa depois dele estar na main.
Cuidados de tela (fixo): foco volta ao botão de origem ao fechar janela; Tab preso dentro da janela aberta; foco e lista mantidos quando a API falha; seletores de teste com `exact`; texto de erro em português, como em `docs/design/SYSTEM.md`.
**Regras técnicas: o Arquiteto escreve aqui** (modelo de dados e migração, Lixeira do Objetivo com as Ações, contas de progresso no core, mudanças na API e no Painel, limites, como o Tester prova a migração com dados antigos). Itens que o PM exige como produto: nada do que existe hoje se perde; cópia antes de migrar; apagar nunca apaga de vez (Lixeira, 30 dias); contas ficam no core.

## Decisões já tomadas
`docs/specs/M3.md` (Decisões); `docs/specs/M1.md`; `docs/design/SYSTEM.md`; protótipo do Designer do M3.

## O que ler
docs/TEAM.md, este ticket, docs/specs/M3.md, docs/specs/M1.md, docs/tickets/102-pdi-screen.md e 103-pdi-on-dashboard.md, docs/design/SYSTEM.md, ADR 0002 e 0007. Técnicos: `src/core/pdi.ts`, `src/core/trash.ts`, `src/server/app.ts`, `src/web/Pdi.tsx`, `src/web/Panel.tsx`, `src/web/api.ts`.

## Onde testar (costuras)
Core (migração com dados antigos, Objetivos, Ações, Lixeira, progresso), HTTP e tela (E2E_PORT da delegação).

## Fora de escopo
Vários PDIs separados; histórico de PDIs; mover Ação entre Objetivos (salvo decisão do Designer); reordenar Objetivos; a IA ver o PDI.
