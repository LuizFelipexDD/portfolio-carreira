# Status

> Mantido pelo PM, no máximo 30 linhas. Numa conversa nova, leia este arquivo e `docs/TEAM.md`.

- **Marco atual:** Marco 1 · PDI com atividades e Entregas editáveis (`docs/specs/M1.md`, tickets 101 a 104). 101 FEITO (`f315958`), 102 FEITO (`71006ab`), 103 FEITO (`e64e2c1`, 1 sugestão e 1 defeito baixo anotados para depois). 104: ensaio e rascunho de `docs/roteiro-104.md` prontos em `.tmp/wt/104` (`6b99a31`). Em curso: Reviewer e Tester validam o 104 antes de integrar e pedir o "ok" ao usuário para a porta sem volta.
- **Marco 0:** fechado em 2026-12-09, com o primeiro uso real confirmado. Retro em `docs/retro/M0.md`, handoff em `docs/handoff-M0.md`.
- **Main:** 101, 102 e 103 integrados (`e64e2c1`), sem push.
- **Fluxo v3 em vigor:** o usuário aprovou as 3 mudanças da retro e tirou o teto de delegações. Regras em `docs/TEAM.md`.
- **Consumo de referência:** o M0 gastou ~3 milhões de tokens em 4 tickets (~750 mil por ticket). Medir de novo no fechamento do M1.
- **Referência para o M1:** `docs/specs/proposta-tickets-M0-M2.md` (101–112), para reagrupar. Não detalhar o M2.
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
| 104 | 0 | revisão e teste |
