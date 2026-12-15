# Status

> Mantido pelo PM. Numa conversa nova, leia este arquivo e `docs/TEAM.md`.

## Tabela do Brief (funções essenciais)
| # | Função | Estado |
|---|---|---|
| 1 | Painel (contadores, mês a mês, Feedbacks recentes, checklist do PDI) | feito |
| 2a | Entregas (com o resultado), Feedbacks, Cursos: registrar, ver, editar, apagar | feito |
| 2b | PDI (Objetivos e Ações) | feito (sem histórico) |
| 2c a 2e | Competências, Avaliações, anexos (Certificado e documento da Avaliação) | feito |
| 2f | Entrega com todos os campos do Brief | feito |
| 3 | Marcar Ações do PDI no checklist | feito |
| 4 | MCP: ler tudo; criar, editar e apagar | feito |
| 5 | Restaurar uma cópia de segurança | feito |
| - | Histórico de PDIs | pendente (fora do M6) |
| - | Preparar 1:1 ou Avaliação (ideia 6, aprovada em 2026-12-14) | falta (Marco 8 em construção) |

- **Hoje:** Marco 7 e os ajustes 704, 705 e 706 do Feedback na main (Tester PASS em 2026-12-13 e 2026-12-14). Marco 8 (Preparar 1:1 ou Avaliação, `docs/specs/M8.md`) em construção desde 2026-12-14: 707, 801 (tela com Entregas e Feedbacks) e 802 (Cursos e Ações, com a data da Ação feita) na main; 803 (Copiar como texto) com o FullStack. A atualização do sistema real do M8 inclui uma mudança no banco (só acrescenta, com cópia antes): ensaio no fim do marco. Falta o usuário atualizar e responder às 3 perguntas de `docs/roteiro-703.md`.
- **Sistema real:** atualizado pelo usuário em 2026-12-13 para o Marco 7 (ainda sem 704/705; atualizar com `docker compose up -d --build`). Sem push.
- **Depois:** ideias em `docs/produto/M6.md` (recomendadas: 4, 1, 5), após umas 2 semanas de uso real. Retro: `docs/retro/M6.md`. Abrir conversa nova para o próximo marco.
- **Marcos 0 a 5:** fechados (retros e handoffs em `docs/retro/` e `docs/handoff-M*.md`).
- **Regras e ambiente:** `docs/TEAM.md`; `docs/ARCHITECTURE.md`, "Ambiente do usuário".
- **Pendências do usuário (sem pressa):** Lixeira 30 dias (confirmar); cópia em HD externo; IA ler PDFs.
- **Pendências do time:** `docs/BACKLOG.md`, "Sobras técnicas" e "Ideias futuras".
- **Riscos de produto:** desinstalar o Docker ou "limpar dados" nele apaga o volume, mas as cópias em `backups\` sobrevivem. Apagar a pasta do projeto apaga as cópias.

## Ciclo do Marco 7
701 e 702 feitos (1 retrabalho). 703: ensaio PASS, falta o usuário. Retro: `docs/retro/M7.md`.

## Ciclos do Marco 6 (tickets 001 a 504: feitos)
| Ticket | Retrabalhos | Estado |
|---|---|---|
| 601a | 0 | feito (main) |
| 601b | 1 | feito (main) |
| 602 | 1 | feito (main) |
| 603a/603b | 0 | feito (main) |
| 604a/604b | 0 (+1 ajuste pequeno no 604b) | feito (main) |
| 606 | 1 | feito (main) |
| 605 | 0 | substituído pelo 703 |
