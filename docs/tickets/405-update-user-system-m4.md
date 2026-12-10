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

**Regra técnica (Arquiteto):**
- **Sem migração:** a main tem as migrações 0001 a 0006, e o sistema real já está na 6 (`backups/2026-12-10_182926`, `schemaVersion: 6`). O roteiro confere a cópia da partida com `schemaVersion: 6`.
- **Nunca `docker compose` no ensaio.** O compose deste projeto aponta para a imagem `portifoliocarreira-app`, o container `portfolio-carreira` e o volume `portfolio-data`, e rodá-lo sobrescreveria o sistema real. Use só `docker build -t m2-ensaio-405:tmp .` e `docker run -d --name m2-ensaio-405 -v m2-ensaio-405-data:/data -p 34xx:34xx -e APP_PORT=34xx -e BACKUP_DIR=/data/backups m2-ensaio-405:tmp`. No Git Bash, use `MSYS_NO_PATHCONV=1`. Não monte `backups/` nem nenhuma pasta do Windows.
- **Partida de M3 → main:** monte primeiro a versão `06c8351` (fim do M3, banco 6) e semeie pela API HTTP do M3: Entrega, Feedback, Curso concluído, Resultado ligado, Objetivo e Ação com `goalId`, e 1 item na Lixeira. **Não use `npm run rehearse:docker` para semear o PDI:** ele cria Ações no formato antigo e recebe 400 (está no backlog). Depois troque a imagem pela da main **no mesmo volume temporário**, sem apagá-lo.
- **Prova:** com a main ligada, `/api/health` responde 200; o Painel mostra "Seu ano, mês a mês" e "Feedbacks recentes"; o PDI mostra a Ação recolhida e o formulário só com Ação e Prazo; tudo o que foi semeado continua lá, e a Lixeira também; há uma cópia nova com `schemaVersion: 6`; e `docker exec -i m2-ensaio-405 node src/mcp/main.ts`, chamado por um cliente MCP em `.tmp/`, lista só `list_items` e responde aos 5 tipos sem o item da Lixeira.
- **Sistema real igual:** anote antes e depois o ID do container `portfolio-carreira`, o ID da imagem `portifoliocarreira-app`, o volume `portfolio-data` e o hash de `backups/`. No fim, apague o container, o volume e a imagem `m2-ensaio-405*`.
- **Antes do "ok":** o PM confere que `C:\PortifolioCarreira` está na `main`, no commit ensaiado, com `git status` sem código alterado. O `compose --build` do usuário monta o que estiver na pasta.

## O que ler
docs/TEAM.md, `docs/roteiro-303.md` (modelo), `docs/ARCHITECTURE.md` (seção "Ambiente do usuário"), README (conexão da IA), `docs/roteiro-004.md`.

## Fora de escopo
Novas funções; IA gravar.
