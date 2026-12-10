# Backlog

> Mantido pelo PM. Só o marco atual tem tickets; as ideias futuras ficam numa linha cada. Os Marcos 0 e 1 foram fechados em 2026-12-09 e o Marco 2 em 2026-12-10.

## Marco 3 · Ajustes de uso e PDI com vários Objetivos · PROPOSTO (espera o ok do usuário)
Pedidos do usuário em 2026-12-10 (palavras dele resumidas):
- Ao marcar uma Ação como Feita ou criar um Objetivo no PDI, o Painel só atualiza depois de recarregar a página; ele quer automático (Feedbacks e Cursos já atualizam).
- O botão "+ Registrar" é feio; quer trocar.
- Quer mais de um Objetivo no PDI, cada um com as suas Ações; a tela do PDI precisa mudar.
- Em Cursos, ao clicar no campo do nome, o título "Situação" logo abaixo fica marrom; incomoda.
Quebra proposta: 301 ajustes rápidos (Painel automático, "Situação" sem marrom, novo botão) · 302 PDI com vários Objetivos por prazo, com o Painel somando tudo (risco: migra dados reais) · 303 atualizar o seu sistema (HITL).

## Marco 2 · Feedbacks, Resultados e Cursos (spec `docs/specs/M2.md`) · FECHADO
| Ticket | Título | Rótulo | Risco | Bloqueado por | Estado |
|---|---|---|---|---|---|
| 201 | Feedbacks completos, contador e script de ensaio Docker (cria a base comum) | AFK | sim | nada | feito (main) |
| 202 | Cursos completos, contador "Cursos concluídos" e 2 acertos do M1 | AFK | sim | 201 (integrado) | feito (main) |
| 203 | Resultados ligados a Entregas | AFK | sim | 201 (integrado) | feito (main) |
| 204 | Atualizar o sistema no computador do usuário | HITL | sim | 201, 202, 203 | feito (uso real confirmado) |

## Marco 1 · PDI com atividades e Entregas editáveis (spec `docs/specs/M1.md`) · FECHADO
| Ticket | Título | Rótulo | Risco | Bloqueado por | Estado |
|---|---|---|---|---|---|
| 101 | Editar e apagar Entrega, com a Lixeira | AFK | sim | nada | feito (main f315958) |
| 102 | Tela PDI: 3 blocos, objetivo e Ações | AFK | sim | nada | feito (main 71006ab) |
| 103 | PDI no Painel: barra Curto/Médio/Longo e o que fazer | AFK | não | 102 | feito (main e64e2c1) |
| 104 | Atualizar o sistema no computador do usuário | HITL | sim | 101, 102, 103 | feito (uso real confirmado) |

## Ideias futuras
- Sobras do M2 (não bloqueiam): limite de tempo de 2 s só na contagem de Resultados ao apagar Entrega (`src/web/api.ts:23`; sem ele, se o servidor travar, o teclado fica preso até apertar Esc); D-02 do Tester (trocar de tela durante a espera mostra a confirmação na outra tela; teste `test.fail` em `tests/e2e/203-r2-tester.e2e.ts`).
- Pequenas melhorias do M1: centralizar formatação de data/prazo e recarregar lista com foco se o checklist falhar.
- Marco 2, aprovado pelo usuário na retro do M1: o primeiro ticket de risco inclui um script de ensaio Docker guardado no projeto (caminho do Docker, porta, pasta de cópias e limpeza prontos; só nomes temporários `m2-ensaio*`).
- A IA lê o PDI e as Ações ("o que eu preciso fazer esta semana?").
- Competências, com a Ação do PDI ligada a uma Competência.
- Avaliações e anexos (certificados, documentos).
- Resumo mensal e Feedbacks recentes no Painel.
- Histórico de PDIs antigos.
- A IA registra, edita e apaga, usando a Lixeira.
- Backup a cada 24 h e restaurar uma cópia.
- Referência antiga: `docs/specs/proposta-tickets-M0-M2.md`.
