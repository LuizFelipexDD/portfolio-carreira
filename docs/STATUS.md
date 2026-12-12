# Status

> Mantido pelo PM. Numa conversa nova, leia este arquivo e `docs/TEAM.md`.

## Tabela do Brief (funções essenciais)
| # | Função | Estado |
|---|---|---|
| 1 | Painel (contadores, mês a mês, Feedbacks recentes, checklist do PDI) | feito |
| 2a | Entregas, Resultados, Feedbacks, Cursos: registrar, ver, editar, apagar | feito (Curso sem Certificado) |
| 2b | PDI (Objetivos e Ações) | feito (sem histórico) |
| 2c | Competências | feito |
| 2d | Avaliações | feito (sem documento anexo) |
| 2e | Anexos (Certificado, documento da Avaliação) | parcial: guardar e copiar prontos; falta a tela (603b) |
| 3 | Marcar Ações do PDI no checklist | feito |
| 4 | MCP: ler tudo | feito |
| 4 | MCP: criar, editar e apagar | parcial: Entrega, Feedback, Curso e Avaliação prontos; faltam Resultado, Competência e PDI (604b) |
| 2f | Entrega com todos os campos do Brief (o que foi feito, valor, desafios, como resolvi) | feito |
| 5 | Restaurar uma cópia de segurança | feito (606) |
| - | Histórico de PDIs | pendente (fora do M6) |

- **Hoje:** 601a, 601b, 602, 603a, 604a e 606 na main. Em andamento: 603b (tela de anexos) e testes do 604b; 3 testes de tela antigos falhando (301, 402, 501) em diagnóstico. Depois: 605 (atualizar o sistema real).
- **Plano:** Marco 6 aberto em 2026-12-12 (`docs/specs/M6.md`): 601a a 606 planejados (8 partes mais o 605; o Arquiteto mediu 601, 603 e 604 acima de 3 h); Designer e Arquiteto primeiro. Antes, Marco 5 fechado em 2026-12-10 (`docs/specs/M5.md`): 501 a 504 feitos; o usuário atualizou o sistema real pelo `docs/roteiro-504.md` e confirmou que está tudo funcionando. Sem marco aberto: o usuário vai usar e trazer melhorias. Próximo marco sugerido: IA gravar (com Lixeira). Retro: `docs/retro/M5.md`.
- **Antes:** Marco 4 (`docs/specs/M4.md`): 403 e 404 na main; 405: roteiro `docs/roteiro-405.md` e ensaio no Docker temporário prontos (PASS); espera o "ok" do usuário, que executa o roteiro. Os ajustes 401 e 402 também só chegam ao sistema real no 405.
- **Marco 3:** fechado em 2026-12-10; usuário confirmou o uso real (retro `docs/retro/M3.md`).
- **Marcos 0 a 2:** fechados (retros e handoffs em `docs/retro/` e `docs/handoff-M*.md`).
- **Main:** Marcos 0 a 5 completos mais 601a, 601b, 602, 603a, 604a e 606, sem push. O sistema real roda o Marco 5.
- **Fluxo v3 em vigor:** o usuário aprovou as 3 mudanças da retro e tirou o teto de delegações. Regras em `docs/TEAM.md`.
- **Consumo de referência:** o M0 gastou ~3 milhões de tokens em 4 tickets (~750 mil por ticket).
- **Detalhes técnicos do ambiente:** `docs/ARCHITECTURE.md`, seção "Ambiente do usuário".
- **Pendências do usuário (sem pressa):** Lixeira 30 dias (confirmar); cópia em HD externo; IA ler PDFs (só nome e data).
- **Pendências do time (sobras do M2, em `docs/BACKLOG.md`):** limite de tempo na contagem ao apagar Entrega (`api.ts:23`); D-02 (trocar de tela durante a espera).
- **Pendências do time (antigas):** Designer (3 tokens, sombra gaveta, contraste S1); Arquiteto (arquitetura M0 opcional); IA (erros SDK e "itens").
- **Riscos de produto:** desinstalar o Docker ou "limpar dados" nele apaga o volume, mas as cópias em `backups\` sobrevivem. Apagar a pasta do projeto apaga as cópias.

## Ciclos por ticket
| Ticket | Retrabalhos | Estado |
|---|---|---|
| 001–004 | 2 (M0) | feito (uso real confirmado) |
| 101–104 | 2 (M1) | feito (uso real confirmado) |
| 201 | 1 | feito (main) |
| 202 | 0 | feito (main) |
| 203 | 2 | feito (main) |
| 204 | 0 | feito (uso real confirmado) |
| 301 | 0 | feito (main) |
| 302 | 1 | feito (main) |
| 303 | 0 | feito (uso real confirmado) |
| 401 | 0 | feito (main) |
| 402 | 0 | feito (main) |
| 403 | 0 | feito (main) |
| 404 | 0 | feito (main) |
| 405 | 0 | substituído pelo 504 |
| 501 | 0 | feito (main) |
| 502 | 1 | feito (main) |
| 503 | 0 | feito (main) |
| 504 | 0 | feito (uso real confirmado) |
| 601a | 0 | feito (main) |
| 601b | 1 | feito (main) |
| 602 | 1 | feito (main) |
| 603a/603b | 0 | 603a feito (main); 603b em construção |
| 604a/604b | 0 | 604a feito (main); 604b com testes a escrever |
| 606 | 1 | feito (main) |
| 605 | 0 | planejado (M6) |
