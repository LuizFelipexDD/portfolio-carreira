# Status

> Mantido pelo PM, no máximo 30 linhas. Numa conversa nova, leia este arquivo e `docs/TEAM.md`.

- **Marco atual:** Marco 2 · Feedbacks, Resultados e Cursos (spec `docs/specs/M2.md`, tickets 201–204). Planejado em 2026-12-09; regras de risco (Arquiteto) e protótipo (Designer, `docs/design/prototypes/M2/index.html`) prontos; falta o ok do usuário na quebra. Ordem: 201 sozinho, depois 202 e 203 juntos, depois 204.
- **Marco 1:** fechado em 2026-12-09 (tickets 101–104 integrados e atualização real no Docker confirmada). Retro em `docs/retro/M1.md`, handoff em `docs/handoff-M1.md`.
- **Marco 0:** fechado em 2026-12-09. Retro em `docs/retro/M0.md`, handoff em `docs/handoff-M0.md`.
- **Main:** Marcos 0 e 1 completos (`docs/specs/M1.md`), sem push.
- **Fluxo v3 em vigor:** o usuário aprovou as 3 mudanças da retro e tirou o teto de delegações. Regras em `docs/TEAM.md`.
- **Consumo de referência:** o M0 gastou ~3 milhões de tokens em 4 tickets (~750 mil por ticket). Medir de novo no fechamento do M1.
- **Referência antiga:** `docs/specs/proposta-tickets-M0-M2.md`. Os tickets do M2 de hoje seguem `docs/specs/M2.md`.
- **Detalhes técnicos do ambiente:** `docs/ARCHITECTURE.md`, seção "Ambiente do usuário".
- **Pendências do usuário (sem pressa):** Lixeira 30 dias (confirmar); cópia em HD externo; IA ler PDFs (só nome e data).
- **Pendências do time:** Designer (3 tokens, sombra gaveta, contraste S1); Arquiteto (arquitetura M0 opcional); IA (erros SDK e "itens").
- **Riscos de produto:** desinstalar o Docker ou "limpar dados" nele apaga o volume, mas as cópias em `backups\` sobrevivem. Apagar a pasta do projeto apaga as cópias.

## Ciclos por ticket
| Ticket | Retrabalhos | Estado |
|---|---|---|
| 001–004 | 2 (M0) | feito (uso real confirmado) |
| 101 | 1 | feito |
| 102 | 1 | feito |
| 103 | 0 | feito |
| 104 | 0 | feito (uso real confirmado) |
| 201–204 | – | planejado (M2) |
