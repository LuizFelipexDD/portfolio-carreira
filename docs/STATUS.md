# Status

> Mantido pelo PM, no máximo 30 linhas. Numa conversa nova, leia este arquivo e `docs/TEAM.md`.

- **Marco atual:** **Marco 3** (ajustes de uso e PDI com vários Objetivos; spec `docs/specs/M3.md`). 301 e 302 integrados na main (142aada). Falta o 303: ensaio Docker final (Tester), `docs/roteiro-303.md` (Arquiteto), ok explícito do usuário e atualização real. Depois, fechar com relatório, retro `docs/retro/M3.md` e handoff.
- **Marco 2:** fechado em 2026-12-10 (retro `docs/retro/M2.md`, handoff `docs/handoff-M2.md`).
- **Marco 1:** fechado em 2026-12-09 (tickets 101–104 integrados e atualização real no Docker confirmada). Retro em `docs/retro/M1.md`, handoff em `docs/handoff-M1.md`.
- **Marco 0:** fechado em 2026-12-09. Retro em `docs/retro/M0.md`, handoff em `docs/handoff-M0.md`.
- **Main:** Marcos 0, 1 e 2 completos, mais 301 e 302 do M3, sem push. O sistema real ainda roda a main do fim do M2 (83650a2), banco na versão 5; o M3 traz a versão 6.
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
| 301 | 0 | feito (main) |
| 302 | 1 | feito (main) |
