# 606 · Restaurar uma cópia de segurança
Marco: 6 · Trilha: completa · Rótulo: AFK · Bloqueado por: nada · Risco: sim (dados reais e cópias)

## Resultado para o usuário
Se a IA (ou ele) estragar algo, existe um comando único para voltar o sistema a uma cópia de `backups/`. Hoje a cópia existe, mas o comando de restaurar ainda não (achado do Arquiteto no M6: o `restore.ts` do ADR 0003 nunca foi feito). Com a IA gravando, esse é o paraquedas.

## Critérios de aceite (Dado/Quando/Então)
1. Dado uma pasta de cópia válida, quando roda o comando de restaurar (fluxo do ADR 0003: parar, restaurar, subir), então banco e anexos ficam como na cópia.
2. Dado qualquer restauração, então antes de substituir o sistema faz uma cópia do estado atual (nada se perde).
3. Dado uma pasta que não é cópia (sem banco ou manifesto) ou com versão de banco mais nova que a do programa, então recusa com mensagem clara em português e não muda nada.
4. Dado a restauração terminada, então o programa abre normalmente (migrações aplicadas se a cópia for mais antiga) e os anexos abrem (depois do 603).
5. O guia de uso (README) e o roteiro do 605 explicam o comando em até 5 passos para o usuário.

## Riscos e cuidados
Regra do ADR 0003 ("Para restaurar") e do TEAM.md: a prova só roda em pastas dentro de `.tmp/` e, no Docker, só em recursos `m2-ensaio-606*`. Nenhum agente roda o comando no volume `portfolio-data` nem em `backups/` reais. Estimativa: ~3 h.

**Contrato (Arquiteto, confirma o de `docs/specs/tests/606.md`):** `node src/cli/restore.ts <pasta>`, com `DATA_DIR` e `BACKUP_DIR` lidos como no `backup.ts`. Saída 0 em sucesso e 1 em recusa ou falha, com mensagem em português no stderr. Não migra: quem migra é o servidor, ao abrir. A lógica fica no core (`src/core/restore.ts`, `restoreBackup({ dataDir, backupDir, source, now })`) e a CLI é fina.

Ordem obrigatória (cada passo só começa se o anterior deu certo):
1. **Validar a cópia, sem tocar em nada:** `manifest.json` legível, `portfolio.db` que é SQLite com `integrity_check` ok, `user_version` e `schemaVersion` ≤ a última migração. Qualquer erro → recusa.
2. **Programa ligado:** abrir o banco atual com `busy_timeout = 0` e rodar `PRAGMA journal_mode = DELETE`. Se der `SQLITE_BUSY` ou não voltar `delete`, outro processo está com o banco aberto (servidor ou IA). Nesse caso recusa: "O sistema ainda está ligado. Pare com `docker compose stop` e rode de novo." Sem banco atual (volume novo), pula este passo e o 4.
3. **Preparar:** copiar banco e `attachments/` da cópia para `<DATA_DIR>/.restore-new/` e conferir de novo o `integrity_check`. A pasta da cópia nunca é alterada.
4. **Cópia do estado atual** com `backupDatabase`, levando `attachments/`. O 606 põe a cópia de anexos em `src/core/backup.ts`, e o 603 a reaproveita. A limpeza das 30 não apaga a pasta que está sendo restaurada. Se a cópia falhar → recusa, sem trocar nada.
5. **Trocar:** `attachments/` atual vai para `.restore-old/`, a nova entra no lugar, e o `portfolio.db` novo substitui o atual por `rename` (o banco nunca deixa de existir). Depois disso, apagar `.restore-new/` e `.restore-old/`.
6. **Falha no meio do passo 5:** desfazer os `rename` feitos (o anexo antigo volta), sair com 1 e dizer o nome da cópia do passo 4: "Nada foi trocado. Se algo parecer errado, restaure a cópia <nome>." Se nem o desfazer der certo, sair com 1 e a mesma frase (a cópia do passo 4 é o paraquedas).
7. **Sobras de uma restauração interrompida** (`.restore-new/` ou `.restore-old/` já existem): a `.restore-new` é apagada; com `.restore-old`, guarda essa sobra numa pasta própria dentro de `BACKUP_DIR` (a limpeza de cópias nunca a apaga), diz o nome e segue; se não conseguir guardar, recusa sem mudar nada. (Decisão do PM no retrabalho 1: o usuário nunca precisa mexer dentro do Docker, e nada é apagado.)

## Como o Tester prova
Os 19 casos de `src/cli/restore.acceptance.test.ts` continuam valendo sem mudança. Acrescentar:
- **Programa ligado:** o teste mantém uma conexão better-sqlite3 em WAL aberta no banco atual. Restaurar → saída 1, frase com "ligado", banco, anexos e `BACKUP_DIR` iguais.
- **Falha no meio:** no core, chamar `restoreBackup` com o `rename` injetado falhando na 2ª chamada → banco e anexos iguais aos de antes, a cópia do passo 4 existe e a mensagem cita o nome dela.
- **Cópia mais antiga com 30 na pasta:** restaurar a mais antiga funciona e ela continua na pasta.
- **Sobra `.restore-old/`** → guarda a sobra e segue; nada é apagado.

## O que ler
docs/TEAM.md, este ticket, docs/adr/0003-dados-anexos-e-backup.md, docs/ARCHITECTURE.md ("Comandos"), `src/cli/backup.ts`, `src/core/backup.ts`.

## Onde testar (costuras)
Core/CLI com pasta temporária em `.tmp/`: cópia válida, cópia inválida, cópia mais nova, anexos.

## Fora de escopo
Botão de restaurar na tela; restaurar item por item.
