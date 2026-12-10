# Mudanças nos agentes e nas skills para o Marco 2 (2026-12-09)

Instruções em `~/OpenBot/Agents/<agente>/AGENTS.md`. As versões antigas (fluxo v2) estão em `AGENTS.v2.bak.md`, ao lado de cada uma. Descrições para colar no app: `docs/retro/descricoes-v3.md`.

## Fluxo v3 (todos)
- Um pedido do usuário cobre o marco inteiro, sem "continuar". Não há teto próprio de delegações.
- Por ticket: FullStack (código e testes juntos) → Reviewer e Tester ao mesmo tempo → no máximo 2 retrabalhos, com os achados numa lista só.
- Ticket de risco (dados reais, cópias, Docker, IA gravando, migração): o PM marca, o Arquiteto escreve "Riscos e cuidados", o Tester escreve os testes antes do código e o Reviewer confere.
- Paralelismo: uma worktree em `.tmp/wt/NNN` e uma `E2E_PORT` por ticket ativo. Na validação, o Reviewer não commita.
- Cada agente lê só o `TEAM.md`, o ticket e a lista "O que ler". Relatórios de até 15 linhas, em português. O Docker é testado só no fim do marco, com nomes temporários.

## Por agente
| Agente | Papel no v3 | Skill que usa |
|---|---|---|
| PM | Planeja só o próximo marco (2 a 5 tickets, 1 a 3 h); não revisa código; confere os vereditos; decide as dúvidas de produto; retro com tokens por ticket | `grilling`, só na entrevista |
| Arquiteto | Dono do lado técnico: regras de risco, `ARCHITECTURE.md`, falhas técnicas sem dono; não escreve tickets; ADR só para decisão difícil de desfazer | nenhuma |
| Designer | Só com tela nova; estende o `SYSTEM.md`; 1 protótipo simples, quando houver escolha | `design-taste-frontend` só se o PM pedir um visual novo |
| FullStack | Testes junto com o código; decide o que é pequeno e reversível; nunca encerra com comando rodando | `senior-frontend` (ticket com tela), `mcp-builder` (só servidor MCP novo), `diagnosing-bugs` (bug difícil) |
| Reviewer | Revisa junto com o Tester; até 40 linhas; não commita | `vulnerability-scanner` quando o diff mexe em MCP que grava, HTTP ou acesso, anexos ou conteúdo de fora que chega à IA |
| Tester | Valida junto com o Reviewer; testes antes só em ticket de risco; teste de tela só em ticket com tela | `diagnosing-bugs` (bug) |

## Skills que não entram no fluxo
- Só rodam por comando digitado: `grill-me`, `to-spec`, `to-tickets`, `handoff`, `setup-matt-pocock-skills`, `implement`.
- Repetem o que já está nas instruções ou não combinam com o projeto: `tdd`, `e2e-testing-patterns`, `code-review` (abre subagentes e estoura o limite da revisão) e `senior-backend` (Express, Postgres e GraphQL).

## Pendências do usuário no app
1. Colar as descrições de `docs/retro/descricoes-v3.md`.
2. Habilitar a `diagnosing-bugs` no FullStack.
3. Opcional: desabilitar as skills que não entram no fluxo.
4. Modelos sugeridos: PM no Sonnet 5.5 (alto); Arquiteto e Reviewer no Opus 5.5 (médio); FullStack no Sonnet 5.5 (médio); Tester e Designer no Sonnet 5.5 (baixo).

## Como conferir no Marco 2
- O painel mostra a `senior-frontend` em ticket com tela, a `vulnerability-scanner` quando a IA grava dados e a `diagnosing-bugs` em bug difícil.
- A retro (`docs/retro/PROMPT-retro.md`) compara os tokens por ticket com os ~750 mil do Marco 0.
