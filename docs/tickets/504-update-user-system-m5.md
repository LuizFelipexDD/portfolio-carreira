# 504 · Atualizar o sistema no computador do usuário (Marcos 4 e 5)
Marco: 5 · Rótulo: HITL · Bloqueado por: 501, 502, 503 (integrados) · Risco: sim
Substitui o 405: o usuário ainda não atualizou, então uma só atualização leva tudo (401 a 404 e 501 a 503).

## Resultado para o usuário
O sistema do computador dele roda a versão nova: PDI mais limpo (401, 402), Painel mês a mês e Feedbacks recentes (403), IA lendo tudo (404), menu de 3 pontinhos nas listas (502), seta fixa e animação fluida (501) e tema claro/escuro (503). Dados e cópias de antes continuam lá.

## Critérios de aceite
1. Roteiro `docs/roteiro-504.md` (parta de `docs/roteiro-405.md`, que fica marcado como substituído), em português simples, com o que ver em cada passo, incluindo o botão de tema e o menu de 3 pontinhos nas listas. Sem migração de banco; a cópia de segurança do início continua sendo conferida.
2. Antes do "ok" do usuário, o Tester prova num container, volume e imagem de nome temporário (`m2-ensaio*`) que a main monta e liga, que o arquivo do tema (`/theme.js`) é entregue, que o Painel, o PDI e as listas novas aparecem, que a escolha de tema se mantém ao recarregar e que a IA (servidor MCP) lista os 5 tipos. Sistema real igual antes e depois.
3. Só depois do "ok" do usuário ele roda o `docker compose up -d --build`; ele é quem roda.

## Riscos e cuidados
Toca no Docker do usuário e nas cópias. Nenhum agente mexe no container `portfolio-carreira`, no volume `portfolio-data` nem em `backups/`. Regra técnica do ensaio e do roteiro: igual à do ticket 405 (nunca `docker compose` no ensaio; só `docker build`/`docker run` com nomes temporários; partida em `06c8351` e troca para a main no mesmo volume); acrescente o que o 503 mudou (o build agora copia a pasta pública com o script de tema). Arquiteto.

**Regra técnica (Arquiteto):**
- **Sem migração:** a main tem só as migrações 0001 a 0006, e o sistema real já está na 6 (`backups/2026-12-10_182926`). O roteiro confere a cópia da partida com `schemaVersion: 6`.
- **Nunca `docker compose` no ensaio:** o compose aponta para `portifoliocarreira-app`, `portfolio-carreira` e `portfolio-data` e sobrescreveria o sistema real. Só `docker build -t m2-ensaio-504:<tag> .` e `docker run -d --name m2-ensaio-504 -v m2-ensaio-504-data:/data -p 127.0.0.1:35xx:3000 -e APP_PORT=35xx -e BACKUP_DIR=/data/backups m2-ensaio-504:<tag>`. O servidor escuta 3000 dentro do container (`LISTEN_PORT`); `APP_PORT` é só a porta de fora, para a checagem de Origin. No Git Bash, `MSYS_NO_PATHCONV=1`. Sem montar `backups/` nem pasta do Windows. Porta diferente da do Tester, se ele ensaiar ao mesmo tempo.
- **Partida M3 → main:** monte `06c8351` (tag `m3`), semeie pela API HTTP do M3 (Entrega, Feedback, Curso concluído, Resultado ligado, Objetivo, Ação com `goalId` e 1 item na Lixeira; não use `rehearse:docker` para o PDI). Pare e apague só o container, e ligue a imagem da main (tag `main`) **no mesmo volume** `m2-ensaio-504-data`.
- **O que o 503 mudou no build:** `src/web/public/theme.js` é copiado pelo Vite (`publicDir: "public"`) para `dist/web/theme.js`; o Dockerfile já leva `src/web` inteiro para o estágio de build, sem linha nova. Prova: `docker exec m2-ensaio-504 ls dist/web/theme.js` existe; `GET /theme.js` responde 200 com `Content-Type` JavaScript; o `index.html` servido tem `<script src="/theme.js">` antes do CSS e nenhum script inline; o cabeçalho `Content-Security-Policy` segue sem `unsafe-inline`; no navegador, escolher Escuro e recarregar mantém `data-theme="dark"` no `<html>` sem erro de CSP no console.
- **Prova do resto:** `/api/health` 200; Painel com "Seu ano, mês a mês" e "Feedbacks recentes"; Ação recolhida com a seta no mesmo canto ao abrir; 3 pontinhos (Editar, Excluir) no PDI e nas 4 listas; tudo o que foi semeado e a Lixeira continuam; cópia nova com `schemaVersion: 6`; `docker exec -i m2-ensaio-504 node src/mcp/main.ts`, por um cliente MCP em `.tmp/`, lista só `list_items` e responde aos 5 tipos sem o item da Lixeira.
- **Sistema real igual:** antes e depois, anote o ID do container `portfolio-carreira`, o ID da imagem `portifoliocarreira-app`, o volume `portfolio-data` e o hash de `backups/` (os IDs mudaram entre ensaios anteriores: compare só dentro deste ensaio). No fim, apague container, volume e imagens `m2-ensaio-504*`.
- **Antes do "ok":** o PM confere que `C:\PortifolioCarreira` está na `main`, no commit ensaiado, com `git status` sem código alterado. O `compose --build` do usuário monta o que estiver na pasta.

## O que ler
docs/TEAM.md, `docs/tickets/405-update-user-system-m4.md`, `docs/roteiro-405.md`, `docs/ARCHITECTURE.md` ("Ambiente do usuário"), `docs/design/M5-theme.md`.

## Fora de escopo
Novas funções; IA gravar.
