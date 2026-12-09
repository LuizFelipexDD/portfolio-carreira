# Status

> Mantido pelo PM, no máximo 30 linhas. Numa conversa nova, leia este arquivo e `docs/TEAM.md`.

- **Marco atual:** Marco 1 · PDI com atividades e Entregas editáveis (`docs/specs/M1.md`, tickets 101 a 104). A quebra foi enviada ao usuário e espera o "ok". Depois do "ok": Arquiteto (Riscos e cuidados de 101, 102 e 104, e se 101 e 102 podem correr juntos) e Designer (tela Lixeira, editar e apagar na lista, conferir a tela PDI), ao mesmo tempo.
- **Marco 0:** fechado em 2026-12-09, com o primeiro uso real confirmado. Retro em `docs/retro/M0.md`, handoff em `docs/handoff-M0.md`.
- **Main:** e103bdf, sem push. Os docs do fechamento do M0 e do início do M1 ainda não foram commitados.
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
