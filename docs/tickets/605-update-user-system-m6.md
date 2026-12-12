# 605 · Atualizar o sistema no computador do usuário (Marco 6)
Marco: 6 · Trilha: completa · Rótulo: HITL · Bloqueado por: 601 a 604 (integrados) · Risco: sim (migração do banco real, Docker, cópias)

## Resultado para o usuário
O sistema real roda o Marco 6: Competências, Avaliações, anexos e a IA gravando. Os dados de antes continuam lá, e há cópia de segurança antes da migração.

## Critérios de aceite (Dado/Quando/Então)
1. Roteiro `docs/roteiro-605.md` (parta de `docs/roteiro-504.md`), em português simples, com a conferência de cada função nova e o passo de conectar o Claude com gravação. Termina com 3 perguntas de sim ou não.
2. Antes do "ok", o Tester ensaia num container, volume e imagem temporários (`m2-ensaio-605*`) a troca da versão atual (banco 6) para a main (banco novo): migração ok, dados e Lixeira mantidos, anexo guardado e aberto, cópia de segurança feita antes da migração.
3. No ensaio, a IA grava, edita, apaga e restaura por um cliente MCP (só dados de ensaio); a contagem do banco fecha.
4. Sistema real igual antes e depois do ensaio. Só depois do "ok" do usuário, ele roda `docker compose up -d --build`.

## Riscos e cuidados
(Arquiteto: regra técnica — igual ao 504, mais migração com cópia antes e ensaio de volta atrás.)

## O que ler
docs/TEAM.md, docs/tickets/504-update-user-system-m5.md, docs/roteiro-504.md, docs/ARCHITECTURE.md.

## Fora de escopo
Novas funções.
