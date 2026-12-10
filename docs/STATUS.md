# Status

> Mantido pelo PM, no máximo 30 linhas. Numa conversa nova, leia este arquivo e `docs/TEAM.md`.

- **Marco atual:** nenhum aberto. O **Marco 2** (Feedbacks, Cursos e Resultados; tickets 201–204) fechou em 2026-12-10, com a atualização real no Docker confirmada pelo usuário. Retro em `docs/retro/M2.md`, handoff em `docs/handoff-M2.md`. Próximo marco: a definir com o usuário numa conversa nova.
- **Marco 1:** fechado em 2026-12-09 (tickets 101–104 integrados e atualização real no Docker confirmada). Retro em `docs/retro/M1.md`, handoff em `docs/handoff-M1.md`.
- **Marco 0:** fechado em 2026-12-09. Retro em `docs/retro/M0.md`, handoff em `docs/handoff-M0.md`.
- **Main:** Marcos 0, 1 e 2 completos (`docs/specs/M2.md`), sem push. O sistema real roda a main do fim do M2, banco na versão 5.
- **Fluxo v3 em vigor:** o usuário aprovou as 3 mudanças da retro e tirou o teto de delegações. Regras em `docs/TEAM.md`.
- **Consumo de referência:** o M0 gastou ~3 milhões de tokens em 4 tickets (~750 mil por ticket). Medir de novo no fechamento do M1.
- **Referência antiga:** `docs/specs/proposta-tickets-M0-M2.md`. Os tickets do M2 de hoje seguem `docs/specs/M2.md`.
- **Detalhes técnicos do ambiente:** `docs/ARCHITECTURE.md`, seção "Ambiente do usuário".
- **Pendências do usuário (sem pressa):** Lixeira 30 dias (confirmar); cópia em HD externo; IA ler PDFs (só nome e data).
- **Pendências do time (sobras do M2, em `docs/BACKLOG.md`):** limite de tempo na contagem ao apagar Entrega (`api.ts:23`); D-02 (trocar de tela durante a espera).
- **Pendências do time (antigas):** Designer (3 tokens, sombra gaveta, contraste S1); Arquiteto (arquitetura M0 opcional); IA (erros SDK e "itens").
- **Riscos de produto:** desinstalar o Docker ou "limpar dados" nele apaga o volume, mas as cópias em `backups\` sobrevivem. Apagar a pasta do projeto apaga as cópias.

## Ciclos por ticket
| Ticket | Retrabalhos | Estado |
|---|---|---|
| 001–004 | 2 (M0) | feito (uso real confirmado) |
| 101 | 1 | feito |
| 102 | 1 | feito |
| 103 | 0 | feito |
| 104 | 0 | feito (uso real confirmado) |
| 201 | 1 | feito (main) |
| 202 | 0 | feito (main) |
| 203 | 2 | feito (main) |
| 204 | 0 | feito (uso real confirmado) |
