# Backlog

> Mantido pelo PM. Só o marco atual tem tickets; as ideias futuras ficam numa linha cada. O Marco 0 (tickets 001 a 004) e o Marco 1 (tickets 101 a 104) foram fechados em 2026-12-09.

## Marco 2 · Feedbacks, Resultados e Cursos (spec `docs/specs/M2.md`) · EM CONSTRUÇÃO
| Ticket | Título | Rótulo | Risco | Bloqueado por | Estado |
|---|---|---|---|---|---|
| 201 | Feedbacks completos, contador e script de ensaio Docker (cria a base comum) | AFK | sim | nada | feito (main) |
| 202 | Cursos completos, contador "Cursos concluídos" e 2 acertos do M1 | AFK | sim | 201 (integrado) | em construção (.tmp/wt/202, porta 3302) |
| 203 | Resultados ligados a Entregas | AFK | sim | 201 (integrado) | testes prontos; depois do 202 |
| 204 | Atualizar o sistema no computador do usuário | HITL | sim | 201, 202, 203 | aguarda |

## Marco 1 · PDI com atividades e Entregas editáveis (spec `docs/specs/M1.md`) · FECHADO
| Ticket | Título | Rótulo | Risco | Bloqueado por | Estado |
|---|---|---|---|---|---|
| 101 | Editar e apagar Entrega, com a Lixeira | AFK | sim | nada | feito (main f315958) |
| 102 | Tela PDI: 3 blocos, objetivo e Ações | AFK | sim | nada | feito (main 71006ab) |
| 103 | PDI no Painel: barra Curto/Médio/Longo e o que fazer | AFK | não | 102 | feito (main e64e2c1) |
| 104 | Atualizar o sistema no computador do usuário | HITL | sim | 101, 102, 103 | feito (uso real confirmado) |

## Ideias futuras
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
