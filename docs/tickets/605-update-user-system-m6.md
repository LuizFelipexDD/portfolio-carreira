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
Regra técnica (Arquiteto). Estimativa: ~2,5 h (roteiro e ensaio em paralelo), não precisa dividir.
- **Igual ao 504:** nomes `m2-ensaio-605*`, nunca `docker compose` nem o script de ensaio, porta `-p 127.0.0.1:35xx:3000 -e APP_PORT=35xx -e BACKUP_DIR=/data/backups`. Sistema real igual antes e depois (IDs do container e da imagem, volume, nº de arquivos e hash de `backups/`). Apagar todos os temporários.
- **Migração 6 → 9:** partir da main do M5 (`7279345`) com dados semeados pela API (os 6 tipos e 1 item na Lixeira) e trocar para a main do M6 no mesmo volume. A prova: há uma cópia antes com `schemaVersion: 6` no manifest, a versão nova é 9 e os dados e a Lixeira estão idênticos.
- **Volta atrás:** depois da migração, subir de novo a imagem do M5 no mesmo volume. Ela abre (banco mais novo é aceito, ADR 0007), mostra os dados e grava uma Entrega. Depois volta para a do M6.
- **Anexo:** enviar um PDF pela API, abrir (200, `inline`, `nosniff`) e conferir que a cópia seguinte tem `attachments/` com o mesmo sha256.
- **IA gravando:** `docker exec -i m2-ensaio-605 node src/mcp/main.ts` com um cliente MCP: criar, editar, apagar e restaurar uma Entrega. A contagem fecha, aparece `ia/<data>/` na pasta de cópias do volume temporário, e as cópias comuns continuam lá.
- **Roteiro:** o usuário passa a ter `backups/ia/`. Diga isso em 1 linha, e diga que as 30 cópias comuns não são afetadas. A reconexão do Claude não muda (mesmo comando).

## Como o Tester prova
Saídas em `.tmp/tester-605/`: IDs e hash do sistema real antes e depois; manifest da cópia antes (versão 6); `PRAGMA user_version` = 9; comparação JSON dos dados antes e depois; volta à imagem do M5 com health 200; sha256 do anexo igual na cópia; transcrição das 4 chamadas MCP e listagem de `ia/`.

## O que ler
docs/TEAM.md, docs/tickets/504-update-user-system-m5.md, docs/roteiro-504.md, docs/ARCHITECTURE.md, docs/adr/0007-evolucao-do-banco.md, 0009-anexos.md e 0010-ia-grava.md. Técnicos: `Dockerfile`, `compose.yaml`, `src/mcp/main.ts` e a saída do 504 em `.tmp/tester-504/` (se ainda existir).

## Fora de escopo
Novas funções.
