# Status

> Mantido pelo PM, no máximo 30 linhas. Numa conversa nova, leia este arquivo e `docs/TEAM.md`.

- **Marco atual:** Marco 1 · PDI com atividades e Entregas editáveis (`docs/specs/M1.md`, tickets 101 a 104). O usuário deu o "ok" em 2026-12-09. Arquiteto (ADR 0007, riscos) e Designer (protótipo C) PRONTO. Docs commitados: main 8eadece. Worktrees `.tmp/wt/101` (E2E 3301) e `.tmp/wt/102` (E2E 3302). 101 FEITO: na main em f315958 (1 retrabalho). 102: Reviewer APROVADO; retrabalho 1 PRONTO em ad6a011 (D-02 + sugestões 1, 3, 4 + textos). Em curso: tarefa de integração do 102 (rebase sobre a main, Ação na Lixeira, ConfirmDelete, rótulo por tipo, sugestão 2 do Reviewer); depois Reviewer e Tester conferem juntos. Depois: 103, e por fim 104.
- **Marco 0:** fechado em 2026-12-09, com o primeiro uso real confirmado. Retro em `docs/retro/M0.md`, handoff em `docs/handoff-M0.md`.
- **Main:** 101 integrado mais os docs do PM, sem push.
- **Fluxo v3 em vigor:** o usuário aprovou as 3 mudanças da retro e tirou o teto de delegações. Regras em `docs/TEAM.md`.
- **Consumo de referência:** o M0 gastou ~3 milhões de tokens em 4 tickets (~750 mil por ticket). Medir de novo no fechamento do M1.
- **Referência para o M1:** `docs/specs/proposta-tickets-M0-M2.md` (101–112), para reagrupar. Não detalhar o M2.
- **Detalhes técnicos do ambiente:** `docs/ARCHITECTURE.md`, seção "Ambiente do usuário".
- **Pendências do usuário (sem pressa):**
  - Lixeira de 30 dias (a confirmar);
  - cópia extra em HD externo ou pen drive (recomendado);
  - a IA ler PDFs (recomendado: só nome e data).
- **Pendências do time:**
  - Designer: 3 tokens novos, sombra da gaveta fechada, contraste S1.
  - Arquiteto: levantamento de arquitetura do M0 (opcional, pelo fluxo v3).
  - Futuro da IA: erros do SDK em inglês; o título da ferramenta usa "itens".
- **Riscos de produto:** desinstalar o Docker ou "limpar dados" nele apaga o volume, mas as cópias em `backups\` sobrevivem. Apagar a pasta do projeto apaga as cópias.

## Ciclos por ticket
| Ticket | Retrabalhos | Estado |
|---|---|---|
| 001 | 1 | feito |
| 002 | 0 | feito |
| 003 | 1 | feito |
| 004 | 0 | feito (uso real confirmado) |
| 101 | 1 | feito |
| 102 | 1 | retrabalho |
