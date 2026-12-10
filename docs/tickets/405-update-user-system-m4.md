# 405 · Atualizar o sistema no computador do usuário (Marco 4)
Marco: 4 · Rótulo: HITL · Bloqueado por: 403, 404 (integrados) · Risco: sim

## Resultado para o usuário
O sistema do computador dele roda a versão nova: PDI mais limpo (401 e 402), Painel com mês a mês e Feedbacks recentes (403) e a IA lendo Feedbacks, Cursos, Resultados e PDI (404). Dados e cópias de antes continuam lá.

## Critérios de aceite
1. Roteiro `docs/roteiro-405.md`, em português simples, passo a passo, com o que ver em cada passo. Sem migração de banco nesta atualização; mesmo assim, a cópia de segurança do início do sistema continua sendo conferida.
2. Antes do "ok" do usuário, o Tester prova num container, volume e imagem de nome temporário (`m2-ensaio*`) que a main monta, liga e abre o Painel e o PDI novos, e que a IA (servidor MCP) lista os 5 tipos. Sistema real igual antes e depois.
3. O roteiro inclui como testar a IA de verdade: abrir o Claude e perguntar "o que preciso fazer esta semana?" (e uma pergunta sobre Feedbacks). Se o usuário já tem a conexão feita desde o ticket 004, o roteiro diz como reiniciar a conexão.
4. Só depois do "ok" do usuário alguém roda o `docker compose up -d --build` no sistema real, e é o usuário quem roda.

## Riscos e cuidados
Toca no Docker do usuário e nas cópias (atualização da imagem do sistema real). Nenhum agente mexe no container `portfolio-carreira`, no volume `portfolio-data` ou em `backups/`: o usuário executa o roteiro. O ensaio usa só nomes temporários. Regra técnica do ensaio e do roteiro: Arquiteto.

## O que ler
docs/TEAM.md, `docs/roteiro-303.md` (modelo), `docs/ARCHITECTURE.md` (seção "Ambiente do usuário"), README (conexão da IA), `docs/roteiro-004.md`.

## Fora de escopo
Novas funções; IA gravar.
