# 0003 · Dados e anexos num volume do Docker, backup automático numa pasta do Windows
Estado: aceita · Reversível: sim

Contexto:
- Os dados ficam só no computador do usuário e sobrevivem a desligar o computador, parar o container e atualizar o sistema.
- Anexos (Certificados de Cursos, documento oficial da Avaliação) ficam guardados localmente.
- No Docker Desktop para Windows, uma pasta do Windows compartilhada com o container é lenta e não oferece as travas de arquivo que o SQLite em modo WAL usa. Fato conhecido da documentação e da comunidade; NÃO VERIFICADO aqui, porque o Docker não está instalado.
- Se o usuário desinstalar o Docker Desktop ou usar "limpar dados", os volumes do Docker somem.

Opções consideradas:
1. Tudo numa pasta do Windows compartilhada com o container. O usuário vê os arquivos, mas há risco de banco corrompido e de lentidão.
2. Tudo num volume nomeado do Docker, com backup automático para uma pasta do Windows. Banco seguro e uma cópia visível e fácil de levar para outro lugar.
3. Banco no volume e anexos numa pasta do Windows. Os anexos ficam visíveis, mas os dados se dividem em dois lugares e restaurar fica mais difícil.

Decisão e motivo:
- Opção 2. Guarda tudo num só lugar seguro e deixa uma cópia que sobrevive mesmo se o Docker for removido.
- **Volume** `portfolio-data`, montado em `/data` no container:
  - `/data/portfolio.db` é o banco.
  - `/data/attachments/<id>.<ext>` são os anexos. Os metadados (nome original, tipo, tamanho, sha256) ficam na tabela `attachment`.
  - Tipos aceitos: PDF, PNG, JPEG, WebP. Até 20 MB por arquivo. O arquivo é guardado com nome gerado, nunca com o nome enviado.
- **Backup**, gravado na pasta `BACKUP_DIR` do Windows, montada em `/backups`. Por padrão é `./backups` dentro de `C:\PortifolioCarreira`, fora do git:
  - Cada backup é uma pasta `AAAA-MM-DD_HHMMSS/` com `portfolio.db`, feito pela API de backup do SQLite (cópia consistente mesmo com o sistema em uso), mais `attachments/` e `manifest.json` (data, versão do banco, contagens por seção).
  - O backup roda na partida, a cada 24 h com o sistema ligado e antes de cada migração. Também dá para rodar na mão: `docker exec portfolio-carreira node src/cli/backup.ts`.
  - Ficam os 30 backups mais recentes; os mais antigos são apagados pelo próprio sistema.
  - Para restaurar: `docker compose stop`, depois `docker compose run --rm app node src/cli/restore.ts /backups/<pasta>`, depois `docker compose up -d`. Antes de substituir, o restore faz um backup do estado atual.
- Pasta como formato, não zip: o usuário abre no Explorador e copia para um HD externo sem programa extra.

Consequências:
- O usuário não vê os anexos soltos no Explorador; vê pela tela, ou dentro da pasta de backup.
- `BACKUP_DIR` não deve apontar para pasta sincronizada com a nuvem (OneDrive etc.), porque os dados sairiam do computador. Essa decisão é do usuário (pergunta ao PM).
- Se o usuário apagar a pasta do projeto, perde os backups. O banco continua no volume. Uma cópia num HD externo resolve; isso fica a critério do usuário.
- O ensaio de restauração é um ticket do M1 (ver `docs/ARCHITECTURE.md`).
